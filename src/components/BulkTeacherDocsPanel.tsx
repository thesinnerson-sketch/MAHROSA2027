import { ChangeEvent, useRef, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  FileArchive,
  FileSpreadsheet,
  FileText,
  FileUp,
  Layers,
  X,
} from 'lucide-react';
import {
  AdminStatePayload,
  PublicSchoolPayload,
  TeacherRecord,
} from '../types/school';
import {
  BulkDocKindMode,
  ExtractedTeacherBundleItem,
  parseBulkTeacherBundleFile,
  prepareBulkDistributionPayload,
} from '../utils/bulkTeacherDocs';

interface BulkTeacherDocsPanelProps {
  teachers: TeacherRecord[];
  token: string;
  onSync: (adminState: AdminStatePayload, publicState?: PublicSchoolPayload) => void;
  onFeedback: (msg: { type: 'success' | 'error'; text: string } | null) => void;
}

export function BulkTeacherDocsPanel({
  teachers,
  token,
  onSync,
  onFeedback,
}: BulkTeacherDocsPanelProps) {
  const [kindMode, setKindMode] = useState<BulkDocKindMode>('auto');
  const [parsing, setParsing] = useState(false);
  const [applying, setApplying] = useState(false);
  const [sourceFileName, setSourceFileName] = useState('');
  const [sourceFormat, setSourceFormat] = useState<'pdf' | 'zip' | 'excel' | null>(
    null
  );
  const [items, setItems] = useState<ExtractedTeacherBundleItem[]>([]);
  const [previewItem, setPreviewItem] =
    useState<ExtractedTeacherBundleItem | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  async function handleBundleSelect(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    onFeedback(null);
    setParsing(true);
    try {
      const result = await parseBulkTeacherBundleFile(file, teachers, kindMode);
      setSourceFileName(result.sourceFileName);
      setSourceFormat(result.sourceFormat);
      setItems(result.items);

      const autoMatchedCount = result.items.filter(
        (it) => it.matchedTeacherCode !== ''
      ).length;
      if (autoMatchedCount === 0) {
        onFeedback({
          type: 'error',
          text: `تم استخراج ${result.items.length} عنصر من "${result.sourceFileName}"، ولم يتم التعرف تلقائياً على أسماء المعلمين — يمكنك اختيار اسم كل معلم يدوياً من القائمة أدناه قبل الاعتماد.`,
        });
      }
    } catch (err) {
      onFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'تعذر قراءة الملف المجمع. تأكد من صيغة الملف.',
      });
    } finally {
      setParsing(false);
    }
  }

  function updateItemTeacher(itemId: string, teacherCode: string) {
    setItems((prev) =>
      prev.map((it) => (it.id === itemId ? { ...it, matchedTeacherCode: teacherCode } : it))
    );
  }

  function updateItemKind(itemId: string, kind: 'statusSheet' | 'salarySlip') {
    setItems((prev) =>
      prev.map((it) => (it.id === itemId ? { ...it, detectedKind: kind } : it))
    );
  }

  function clearQueue() {
    setItems([]);
    setSourceFileName('');
    setSourceFormat(null);
    setPreviewItem(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }

  async function handleConfirmDistribution() {
    const readyItems = items.filter((it) => it.matchedTeacherCode);
    if (readyItems.length === 0) {
      onFeedback({
        type: 'error',
        text: 'يرجى تحديد معلم واحد على الأقل من القائمة قبل حفظ التوزيع.',
      });
      return;
    }

    onFeedback(null);
    setApplying(true);
    try {
      const payloadItems = await prepareBulkDistributionPayload(readyItems);
      const res = await fetch('/api/admin/teachers/bulk-documents', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          sourceFileName,
          items: payloadItems,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'تعذر حفظ التوزيع الجماعي.');
      }

      onSync(data.adminState, data.publicState);
      clearQueue();
      onFeedback({
        type: 'success',
        text: `تم توزيع وحفظ المستندات حسب الاسم بنجاح لـ ${data.updatedTeachersCount} معلم (${data.statusCount} صحيفة حالة، ${data.salaryCount} مفردات مرتب) وتحديث النسخة الموحدة دون إعادة نشر.`,
      });
    } catch (err) {
      onFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'حدث خطأ أثناء حفظ المستندات الموزعة.',
      });
    } finally {
      setApplying(false);
    }
  }

  const autoMatchedCount = items.filter((i) => i.matchedTeacherCode !== '').length;
  const unmatchedCount = items.length - autoMatchedCount;

  return (
    <div className="rounded-xl border border-teal-200 dark:border-teal-800/70 bg-teal-50/40 dark:bg-slate-800/40 p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <Layers
            className="w-5 h-5 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <div>
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
              الرفع الجماعي لصحف الحالة ومفردات المرتب من ملف واحد (توزيع تلقائي حسب الاسم)
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
              اختر ملفاً واحداً يحتوي على مستندات جميع المعلمين — <strong>ملف PDF متعدد الصفحات</strong> أو{' '}
              <strong>ملف مضغوط (.zip)</strong> أو <strong>ملف Excel / CSV</strong> — وسيتم فصل كل مستند ومطابقته تلقائياً باسم المعلم ووضعه في حسابه مباشرة.
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4">
        <div>
          <label
            htmlFor="bulk-doc-kind-mode"
            className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
          >
            نوع المستندات داخل الملف المجمع
          </label>
          <select
            id="bulk-doc-kind-mode"
            value={kindMode}
            onChange={(e) => setKindMode(e.target.value as BulkDocKindMode)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 px-3 py-2 text-sm"
          >
            <option value="auto">
              تلقائي (يتعرف على صحف الحالة ومفردات المرتب معاً)
            </option>
            <option value="statusSheet">صحف الحالة لجميع المعلمين</option>
            <option value="salarySlip">مفردات المرتب لجميع المعلمين</option>
          </select>
        </div>

        <div className="md:col-span-2 flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-2 rounded-lg bg-teal-700 dark:bg-teal-600 px-4 py-2 text-xs sm:text-sm font-bold text-white hover:bg-teal-600 cursor-pointer">
            <FileUp className="w-4 h-4" aria-hidden="true" />
            <span>
              {parsing
                ? 'جاري تحليل الملف واستخراج المعلمين...'
                : 'اختيار ملف واحد مجمع (PDF / ZIP / Excel)'}
            </span>
            <input
              id="bulk-teacher-bundle-input"
              ref={fileInputRef}
              type="file"
              accept=".pdf,.zip,.xlsx,.xls,.csv"
              disabled={parsing || applying}
              onChange={handleBundleSelect}
              className="hidden"
            />
          </label>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            يدعم فصل صفحات PDF تلقائياً أو استخراج ملفات ZIP أو صفوف Excel بالاسم.
          </span>
        </div>
      </div>

      {items.length > 0 && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 dark:bg-slate-800 px-2.5 py-1 font-bold text-slate-800 dark:text-slate-200">
                {sourceFormat === 'zip' ? (
                  <FileArchive className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
                ) : sourceFormat === 'excel' ? (
                  <FileSpreadsheet className="w-3.5 h-3.5 text-teal-600" aria-hidden="true" />
                ) : (
                  <FileText className="w-3.5 h-3.5 text-blue-700" aria-hidden="true" />
                )}
                <span>{sourceFileName}</span>
              </span>
              <span className="rounded-md bg-emerald-100 dark:bg-emerald-950/60 px-2.5 py-1 font-bold text-emerald-900 dark:text-emerald-300">
                مطابق وجاهز: {autoMatchedCount}
              </span>
              {unmatchedCount > 0 && (
                <span className="rounded-md bg-amber-100 dark:bg-amber-950/60 px-2.5 py-1 font-bold text-amber-900 dark:text-amber-300">
                  بدون مطابقة تلقائية: {unmatchedCount}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={applying || autoMatchedCount === 0}
                onClick={handleConfirmDistribution}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-900 dark:bg-blue-700 px-4 py-2 text-xs font-bold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                <span>
                  {applying
                    ? 'جاري الحفظ والتوزيع...'
                    : `اعتماد وتوزيع (${autoMatchedCount}) على المعلمين`}
                </span>
              </button>
              <button
                type="button"
                disabled={applying}
                onClick={clearQueue}
                className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                إلغاء
              </button>
            </div>
          </div>

          <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
            <table className="w-full text-xs sm:text-sm text-right border-collapse">
              <thead className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                <tr>
                  <th className="py-2.5 px-3 font-bold">العنصر المستخرج</th>
                  <th className="py-2.5 px-3 font-bold">نوع المستند</th>
                  <th className="py-2.5 px-3 font-bold">المعلم المخصص (حسب الاسم)</th>
                  <th className="py-2.5 px-3 font-bold">معاينة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {items.map((item) => {
                  const isMatched = item.matchedTeacherCode !== '';
                  return (
                    <tr
                      key={item.id}
                      className={
                        isMatched
                          ? 'bg-white dark:bg-slate-900'
                          : 'bg-amber-50/40 dark:bg-amber-950/20'
                      }
                    >
                      <td className="py-2.5 px-3">
                        <p className="font-bold text-slate-900 dark:text-white">
                          {item.label}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1 max-w-xs">
                          {item.extractedSnippet}
                        </p>
                      </td>
                      <td className="py-2.5 px-3">
                        <select
                          aria-label={`نوع المستند للعنصر ${item.label}`}
                          value={item.detectedKind}
                          onChange={(e) =>
                            updateItemKind(
                              item.id,
                              e.target.value as 'statusSheet' | 'salarySlip'
                            )
                          }
                          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 px-2.5 py-1.5 text-xs font-bold"
                        >
                          <option value="statusSheet">صحيفة الحالة</option>
                          <option value="salarySlip">مفردات المرتب</option>
                        </select>
                      </td>
                      <td className="py-2.5 px-3">
                        <select
                          aria-label={`المعلم للعنصر ${item.label}`}
                          value={item.matchedTeacherCode}
                          onChange={(e) =>
                            updateItemTeacher(item.id, e.target.value)
                          }
                          className={`w-full min-w-48 rounded-lg border px-2.5 py-1.5 text-xs font-bold ${
                            isMatched
                              ? 'border-emerald-300 dark:border-emerald-700 bg-emerald-50/60 dark:bg-emerald-950/30 text-emerald-950 dark:text-emerald-200'
                              : 'border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          <option value="">-- تجاهل / اختر المعلم يدوياً --</option>
                          {teachers.map((t) => (
                            <option key={t.code} value={t.code}>
                              {t.name} ({t.code})
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2.5 px-3">
                        {item.document ? (
                          <button
                            type="button"
                            onClick={() => setPreviewItem(item)}
                            className="inline-flex items-center gap-1 rounded border border-blue-300 dark:border-blue-700 px-2.5 py-1 text-xs font-bold text-blue-900 dark:text-blue-200 hover:bg-blue-50 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>عرض</span>
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-500">
                            بيانات جدول
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {previewItem?.document && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`معاينة ${previewItem.label}`}
          className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/70 p-4"
        >
          <div className="w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-5 py-3">
              <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                {previewItem.label} —{' '}
                {previewItem.detectedKind === 'salarySlip'
                  ? 'مفردات المرتب'
                  : 'صحيفة الحالة'}
              </p>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                aria-label="إغلاق معاينة العنصر"
                className="rounded-lg border border-slate-300 dark:border-slate-700 p-1.5 text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <div className="p-4">
              {previewItem.document.mimeType === 'application/pdf' ? (
                <embed
                  src={previewItem.document.dataUrl}
                  type="application/pdf"
                  className="w-full h-[65vh] rounded-lg border border-slate-300"
                />
              ) : (
                <img
                  src={previewItem.document.dataUrl}
                  alt={previewItem.label}
                  className="w-full max-h-[65vh] object-contain mx-auto rounded-lg"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
