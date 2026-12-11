import JSZip from 'jszip';
import { PDFDocument } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import * as XLSX from 'xlsx';
import { TeacherRecord, TeacherUploadedDocument } from '../types/school';
import {
  collectAllRowFields,
  detectTeacherDocKind,
  extractCellByKeys,
  matchTeacherByName,
} from './schoolLogic';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export type BulkDocKindMode = 'statusSheet' | 'salarySlip' | 'auto';

export interface ExtractedTeacherBundleItem {
  id: string;
  label: string;
  detectedKind: 'statusSheet' | 'salarySlip';
  matchedTeacherCode: string;
  matchedMethod: 'auto_name' | 'unmatched';
  extractedSnippet: string;
  document?: TeacherUploadedDocument;
  extraFields?: Record<string, string>;
}

export interface ParsedBulkBundleResult {
  sourceFormat: 'pdf' | 'zip' | 'excel';
  sourceFileName: string;
  items: ExtractedTeacherBundleItem[];
}

function uint8ArrayToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function getMimeFromFilename(fileName: string): string | null {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  return null;
}

function resolveKind(
  mode: BulkDocKindMode,
  textAndName: string
): 'statusSheet' | 'salarySlip' {
  if (mode === 'statusSheet' || mode === 'salarySlip') return mode;
  return detectTeacherDocKind(textAndName, 'statusSheet');
}

async function extractPdfPageTexts(bytes: Uint8Array): Promise<string[]> {
  try {
    const loadingTask = pdfjsLib.getDocument({
      data: bytes.slice(0),
      useSystemFonts: true,
    });
    const pdf = await loadingTask.promise;
    const pageTexts: string[] = [];
    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      try {
        const page = await pdf.getPage(pageNum);
        const content = await page.getTextContent();
        const strings = content.items
          .map((item) => ('str' in item ? item.str : ''))
          .filter(Boolean);
        pageTexts.push(strings.join(' ').replace(/\s+/g, ' ').trim());
      } catch {
        pageTexts.push('');
      }
    }
    await pdf.cleanup().catch(() => {});
    return pageTexts;
  } catch {
    return [];
  }
}

async function splitPdfIntoTeacherItems(
  bytes: Uint8Array,
  sourceName: string,
  teachers: TeacherRecord[],
  mode: BulkDocKindMode,
  idPrefix: string
): Promise<ExtractedTeacherBundleItem[]> {
  const srcDoc = await PDFDocument.load(bytes);
  const pageCount = srcDoc.getPageCount();
  if (pageCount === 0) {
    throw new Error('ملف PDF المختار لا يحتوي على صفحات.');
  }

  const pageTexts = await extractPdfPageTexts(bytes);
  const nowStr = new Date().toLocaleString('ar-EG');
  const items: ExtractedTeacherBundleItem[] = [];

  for (let i = 0; i < pageCount; i++) {
    const singleDoc = await PDFDocument.create();
    const [copied] = await singleDoc.copyPages(srcDoc, [i]);
    singleDoc.addPage(copied);
    const outBytes = await singleDoc.save();
    const dataUrl = `data:application/pdf;base64,${uint8ArrayToBase64(outBytes)}`;

    const pageText = pageTexts[i] || '';
    const matched = matchTeacherByName(teachers, pageText);
    const detectedKind = resolveKind(mode, `${sourceName} ${pageText}`);
    const kindSuffix = detectedKind === 'salarySlip' ? 'salary' : 'status';
    const baseTeacherTag = matched
      ? matched.code
      : `page-${i + 1}`;
    const fileName = `${baseTeacherTag}-${kindSuffix}.pdf`.slice(0, 120);

    items.push({
      id: `${idPrefix}-p${i + 1}`,
      label: `صفحة ${i + 1} من ${pageCount}`,
      detectedKind,
      matchedTeacherCode: matched ? matched.code : '',
      matchedMethod: matched ? 'auto_name' : 'unmatched',
      extractedSnippet: pageText
        ? pageText.slice(0, 140)
        : 'صفحة مصورة (بدون نص قابل للنسخ) — اختر المعلم يدوياً إذا لزم',
      document: {
        fileName,
        mimeType: 'application/pdf',
        dataUrl,
        uploadedAt: nowStr,
      },
    });
  }

  return items;
}

async function parseZipBundle(
  file: File,
  teachers: TeacherRecord[],
  mode: BulkDocKindMode
): Promise<ExtractedTeacherBundleItem[]> {
  const buf = await file.arrayBuffer();
  const zip = await JSZip.loadAsync(buf);
  const nowStr = new Date().toLocaleString('ar-EG');
  const items: ExtractedTeacherBundleItem[] = [];

  const entries = Object.values(zip.files).filter(
    (entry) =>
      !entry.dir &&
      !entry.name.startsWith('__MACOSX/') &&
      !entry.name.split('/').pop()?.startsWith('._')
  );

  let idx = 0;
  for (const entry of entries) {
    const shortName = entry.name.split('/').pop() || entry.name;
    const mimeType = getMimeFromFilename(shortName);
    if (!mimeType) continue;

    idx++;
    const rawBytes = await entry.async('uint8array');
    if (rawBytes.byteLength > 4 * 1024 * 1024 && mimeType !== 'application/pdf') {
      continue;
    }

    const baseNameWithoutExt = shortName.replace(/\.[^.]+$/, '');

    if (mimeType === 'application/pdf') {
      // Check if file name itself matches a teacher; if multi-page & unmatched by filename, split pages!
      const nameMatched = matchTeacherByName(teachers, baseNameWithoutExt);
      let pageTexts: string[] = [];
      try {
        const srcDoc = await PDFDocument.load(rawBytes);
        const pages = srcDoc.getPageCount();
        if (!nameMatched && pages > 1) {
          const splitItems = await splitPdfIntoTeacherItems(
            rawBytes,
            shortName,
            teachers,
            mode,
            `zip-${idx}`
          );
          items.push(...splitItems);
          continue;
        }
        pageTexts = await extractPdfPageTexts(rawBytes);
      } catch {
        // Keep single PDF entry even if PDF text inspection fails
      }

      const fullText = pageTexts.join(' ');
      const matched = nameMatched || matchTeacherByName(teachers, fullText, baseNameWithoutExt);
      const detectedKind = resolveKind(mode, `${shortName} ${fullText}`);

      items.push({
        id: `zip-${idx}`,
        label: shortName,
        detectedKind,
        matchedTeacherCode: matched ? matched.code : '',
        matchedMethod: matched ? 'auto_name' : 'unmatched',
        extractedSnippet: fullText
          ? fullText.slice(0, 140)
          : `اسم الملف: ${baseNameWithoutExt}`,
        document: {
          fileName: shortName.slice(0, 120),
          mimeType: 'application/pdf',
          dataUrl: `data:application/pdf;base64,${uint8ArrayToBase64(rawBytes)}`,
          uploadedAt: nowStr,
        },
      });
      continue;
    }

    // Image entry inside ZIP
    const matched = matchTeacherByName(teachers, baseNameWithoutExt);
    const detectedKind = resolveKind(mode, shortName);
    items.push({
      id: `zip-${idx}`,
      label: shortName,
      detectedKind,
      matchedTeacherCode: matched ? matched.code : '',
      matchedMethod: matched ? 'auto_name' : 'unmatched',
      extractedSnippet: `صورة مستخرجة من الأرشيف: ${shortName}`,
      document: {
        fileName: shortName.slice(0, 120),
        mimeType,
        dataUrl: `data:${mimeType};base64,${uint8ArrayToBase64(rawBytes)}`,
        uploadedAt: nowStr,
      },
    });
  }

  if (items.length === 0) {
    throw new Error(
      'لم يتم العثور على ملفات PDF أو صور صالحة داخل الملف المضغوط (.zip).'
    );
  }

  return items;
}

async function parseExcelBundle(
  file: File,
  teachers: TeacherRecord[],
  mode: BulkDocKindMode
): Promise<ExtractedTeacherBundleItem[]> {
  const lower = file.name.toLowerCase();
  const isCsv = lower.endsWith('.csv');
  const workbook = isCsv
    ? XLSX.read(new TextDecoder('utf-8').decode(await file.arrayBuffer()), {
        type: 'string',
      })
    : XLSX.read(await file.arrayBuffer(), { type: 'array' });

  const items: ExtractedTeacherBundleItem[] = [];
  let rowCounter = 0;

  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
      defval: '',
    });

    for (const row of rows) {
      const fields = collectAllRowFields(row);
      if (Object.keys(fields).length === 0) continue;

      rowCounter++;
      const nameCandidate =
        extractCellByKeys(row, [
          'اسم المعلم',
          'الاسم',
          'الاسم رباعي',
          'اسم الموظف',
          'teacher_name',
          'name',
        ]) ||
        Object.values(fields).join(' ');

      const matched = matchTeacherByName(
        teachers,
        nameCandidate,
        sheetName
      );

      const headerAndSheet = `${file.name} ${sheetName} ${Object.keys(fields).join(' ')}`;
      const detectedKind = resolveKind(mode, headerAndSheet);
      const displayName =
        extractCellByKeys(row, ['اسم المعلم', 'الاسم', 'الاسم رباعي', 'name']) ||
        `صف ${rowCounter} (${sheetName})`;

      items.push({
        id: `xls-${rowCounter}`,
        label: displayName,
        detectedKind,
        matchedTeacherCode: matched ? matched.code : '',
        matchedMethod: matched ? 'auto_name' : 'unmatched',
        extractedSnippet: Object.entries(fields)
          .slice(0, 4)
          .map(([k, v]) => `${k}: ${v}`)
          .join(' · '),
        extraFields: fields,
      });
    }
  }

  if (items.length === 0) {
    throw new Error('لم يتم العثور على صفوف بيانات صالحة في ملف الإكسيل.');
  }

  return items;
}

export async function parseBulkTeacherBundleFile(
  file: File,
  teachers: TeacherRecord[],
  mode: BulkDocKindMode
): Promise<ParsedBulkBundleResult> {
  const maxBytes = 40 * 1024 * 1024;
  if (file.size > maxBytes) {
    throw new Error('حجم الملف المجمع كبير جداً (الحد الأقصى 40 ميجابايت).');
  }

  const lower = file.name.toLowerCase();
  if (lower.endsWith('.pdf') || file.type === 'application/pdf') {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const items = await splitPdfIntoTeacherItems(
      bytes,
      file.name,
      teachers,
      mode,
      'pdf'
    );
    return {
      sourceFormat: 'pdf',
      sourceFileName: file.name,
      items,
    };
  }

  if (lower.endsWith('.zip') || file.type === 'application/zip') {
    const items = await parseZipBundle(file, teachers, mode);
    return {
      sourceFormat: 'zip',
      sourceFileName: file.name,
      items,
    };
  }

  if (
    lower.endsWith('.xlsx') ||
    lower.endsWith('.xls') ||
    lower.endsWith('.csv')
  ) {
    const items = await parseExcelBundle(file, teachers, mode);
    return {
      sourceFormat: 'excel',
      sourceFileName: file.name,
      items,
    };
  }

  throw new Error(
    'يرجى اختيار ملف واحد مجمع بصيغة PDF (متعدد الصفحات) أو ZIP (مضغوط) أو Excel / CSV.'
  );
}

export interface BulkDistributionItemPayload {
  teacherCode: string;
  kind: 'statusSheet' | 'salarySlip';
  document?: TeacherUploadedDocument;
  extraFields?: Record<string, string>;
}

function base64DataUrlToUint8Array(dataUrl: string): Uint8Array {
  const commaIdx = dataUrl.indexOf(',');
  const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : '';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function prepareBulkDistributionPayload(
  items: ExtractedTeacherBundleItem[]
): Promise<BulkDistributionItemPayload[]> {
  const grouped = new Map<string, ExtractedTeacherBundleItem[]>();
  for (const item of items) {
    if (!item.matchedTeacherCode) continue;
    const key = `${item.matchedTeacherCode}::${item.detectedKind}`;
    const list = grouped.get(key) || [];
    list.push(item);
    grouped.set(key, list);
  }

  const payload: BulkDistributionItemPayload[] = [];
  for (const [, group] of grouped.entries()) {
    const first = group[0];
    const teacherCode = first.matchedTeacherCode;
    const kind = first.detectedKind;

    const pdfItems = group.filter(
      (g) => g.document && g.document.mimeType === 'application/pdf'
    );
    const otherDocItems = group.filter(
      (g) => g.document && g.document.mimeType !== 'application/pdf'
    );
    const mergedExtra: Record<string, string> = {};
    for (const g of group) {
      if (g.extraFields) {
        Object.assign(mergedExtra, g.extraFields);
      }
    }

    let finalDoc: TeacherUploadedDocument | undefined;
    if (pdfItems.length > 1) {
      const mergedPdf = await PDFDocument.create();
      for (const pdfItem of pdfItems) {
        if (!pdfItem.document) continue;
        const src = await PDFDocument.load(
          base64DataUrlToUint8Array(pdfItem.document.dataUrl)
        );
        const copiedPages = await mergedPdf.copyPages(src, src.getPageIndices());
        for (const p of copiedPages) {
          mergedPdf.addPage(p);
        }
      }
      const outBytes = await mergedPdf.save();
      finalDoc = {
        fileName: pdfItems[0].document!.fileName,
        mimeType: 'application/pdf',
        dataUrl: `data:application/pdf;base64,${uint8ArrayToBase64(outBytes)}`,
        uploadedAt: new Date().toLocaleString('ar-EG'),
      };
    } else if (pdfItems.length === 1) {
      finalDoc = pdfItems[0].document;
    } else if (otherDocItems.length > 0) {
      finalDoc = otherDocItems[otherDocItems.length - 1].document;
    }

    payload.push({
      teacherCode,
      kind,
      ...(finalDoc ? { document: finalDoc } : {}),
      ...(Object.keys(mergedExtra).length > 0 ? { extraFields: mergedExtra } : {}),
    });
  }

  return payload;
}

