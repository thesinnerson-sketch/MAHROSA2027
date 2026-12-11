import { TeacherUploadedDocument } from '../types/school';

const ALLOWED_DOCUMENT_IMAGE_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
]);

const ALLOWED_SPREADSHEET_MIME_MAP: Record<string, string> = {
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.xls': 'application/vnd.ms-excel',
  '.csv': 'text/csv',
};

export async function readUploadedImageAsDataUrl(
  file: File,
  maxDimension = 1200
): Promise<string> {
  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('تعذر قراءة الصورة.'));
      }
    };
    reader.onerror = () => reject(new Error('تعذر قراءة ملف الصورة.'));
    reader.readAsDataURL(file);
  });

  // Preserve small PNG/SVG logos directly if <= 300KB
  if (file.size <= 300 * 1024) {
    return rawDataUrl;
  }

  return new Promise<string>((resolve) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(rawDataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      resolve(canvas.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => resolve(rawDataUrl);
    img.src = rawDataUrl;
  });
}

function readRawFileAsDataUrl(file: File): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('تعذر قراءة الملف.'));
      }
    };
    reader.onerror = () => reject(new Error('تعذر قراءة الملف.'));
    reader.readAsDataURL(file);
  });
}

export async function readUploadedDocumentFile(
  file: File
): Promise<TeacherUploadedDocument> {
  const maxBytes = 4 * 1024 * 1024;
  if (file.size > maxBytes) {
    throw new Error('حجم الملف كبير جداً (الحد الأقصى 4 ميجابايت للمستند الواحد).');
  }

  const lowerName = file.name.toLowerCase();
  const isPdf =
    file.type === 'application/pdf' || lowerName.endsWith('.pdf');
  const isAllowedImage =
    ALLOWED_DOCUMENT_IMAGE_TYPES.has(file.type.toLowerCase()) ||
    /\.(png|jpe?g|webp)$/i.test(lowerName);

  if (!isPdf && !isAllowedImage) {
    throw new Error(
      'صيغة الملف غير مدعومة. يرجى اختيار ملف PDF أو صورة (PNG / JPG / WEBP).'
    );
  }

  if (isPdf) {
    const dataUrl = await readRawFileAsDataUrl(file);
    if (!dataUrl.startsWith('data:application/pdf;base64,')) {
      throw new Error('ملف PDF المختار غير صالح.');
    }

    return {
      fileName: file.name.slice(0, 120),
      mimeType: 'application/pdf',
      dataUrl,
      uploadedAt: new Date().toLocaleString('ar-EG'),
    };
  }

  const imageDataUrl = await readUploadedImageAsDataUrl(file, 1600);
  const mimeMatch = imageDataUrl.match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,/i);
  if (!mimeMatch) {
    throw new Error('صيغة الصورة المختارة غير مدعومة.');
  }

  return {
    fileName: file.name.slice(0, 120),
    mimeType: mimeMatch[1].toLowerCase(),
    dataUrl: imageDataUrl,
    uploadedAt: new Date().toLocaleString('ar-EG'),
  };
}

export async function readUploadedTeacherSharedFile(
  file: File
): Promise<{ fileName: string; mimeType: string; dataUrl: string }> {
  const maxBytes = 5 * 1024 * 1024;
  if (file.size > maxBytes) {
    throw new Error('حجم الملف كبير جداً (الحد الأقصى 5 ميجابايت للملف الواحد).');
  }

  const lowerName = file.name.toLowerCase();
  const matchedExt = Object.keys(ALLOWED_SPREADSHEET_MIME_MAP).find((ext) =>
    lowerName.endsWith(ext)
  );
  const isSpreadsheet =
    Boolean(matchedExt) ||
    file.type ===
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
    file.type === 'application/vnd.ms-excel' ||
    file.type === 'text/csv' ||
    file.type === 'application/csv';

  if (isSpreadsheet) {
    const raw = await readRawFileAsDataUrl(file);
    const targetMime =
      (matchedExt && ALLOWED_SPREADSHEET_MIME_MAP[matchedExt]) ||
      (file.type && Object.values(ALLOWED_SPREADSHEET_MIME_MAP).includes(file.type)
        ? file.type
        : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    const commaIdx = raw.indexOf(',');
    if (commaIdx < 0) {
      throw new Error('تعذر قراءة ملف الإكسيل/CSV.');
    }
    const base64Part = raw.slice(commaIdx + 1);
    return {
      fileName: file.name.slice(0, 140),
      mimeType: targetMime,
      dataUrl: `data:${targetMime};base64,${base64Part}`,
    };
  }

  const doc = await readUploadedDocumentFile(file);
  return {
    fileName: doc.fileName,
    mimeType: doc.mimeType,
    dataUrl: doc.dataUrl,
  };
}
