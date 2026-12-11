import { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import { Download, FileSpreadsheet, FileText, Printer, X } from 'lucide-react';
import {
  StudentRecord,
  TeacherRecord,
  TeacherSharedFile,
  TeacherUploadedDocument,
} from '../types/school';
import {
  buildEnrollmentEntries,
  buildSalaryBreakdown,
  buildStatusSheetEntries,
  computeAttendanceSummary,
  getStudentClassroom,
} from '../utils/schoolLogic';

interface DocumentShellProps {
  title: string;
  subtitle: string;
  schoolName: string;
  schoolLogo: string;
  onClose: () => void;
  uploadedDoc?: TeacherUploadedDocument | null;
  showingUploaded?: boolean;
  onToggleUploaded?: (useUploaded: boolean) => void;
  children: React.ReactNode;
}

function PrintableDocumentShell({
  title,
  subtitle,
  schoolName,
  schoolLogo,
  onClose,
  uploadedDoc,
  showingUploaded,
  onToggleUploaded,
  children,
}: DocumentShellProps) {
  const issueDate = new Date().toLocaleDateString('ar-EG', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/70 p-3 sm:p-6"
    >
      <div className="w-full max-w-3xl max-h-[92vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-700 bg-white text-slate-900 shadow-2xl overflow-hidden">
        {/* Action Toolbar (hidden when printing) */}
        <div className="no-print shrink-0 flex flex-wrap items-center justify-between gap-2 bg-slate-100 px-5 py-3 border-b border-slate-200">
          <p className="text-sm font-extrabold text-slate-900">{title}</p>
          <div className="flex flex-wrap items-center gap-2">
            {uploadedDoc && onToggleUploaded && (
              <div className="inline-flex rounded-lg border border-slate-300 bg-white p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => onToggleUploaded(true)}
                  className={`rounded-md px-2.5 py-1 font-bold cursor-pointer ${
                    showingUploaded
                      ? 'bg-teal-700 text-white'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  الملف المرفوع
                </button>
                <button
                  type="button"
                  onClick={() => onToggleUploaded(false)}
                  className={`rounded-md px-2.5 py-1 font-bold cursor-pointer ${
                    !showingUploaded
                      ? 'bg-blue-900 text-white'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  النموذج المنسق
                </button>
              </div>
            )}

            {uploadedDoc && (
              <a
                href={uploadedDoc.dataUrl}
                download={uploadedDoc.fileName}
                className="inline-flex items-center gap-1.5 rounded-lg border border-teal-600 bg-teal-50 px-3 py-2 text-xs font-bold text-teal-900 hover:bg-teal-100"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>تحميل الملف</span>
              </a>
            )}

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-900 px-4 py-2 text-xs font-bold text-white hover:bg-blue-800 cursor-pointer"
            >
              <Printer className="w-4 h-4" aria-hidden="true" />
              <span>طباعة المستند</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق المعاينة"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
              <span>إغلاق</span>
            </button>
          </div>
        </div>

        {/* Printable Document Canvas */}
        <div className="printable-document-area relative overflow-y-auto p-6 sm:p-10 bg-white text-slate-900 space-y-6">
          {/* Document Watermark */}
          <div
            aria-hidden="true"
            className="pointer-events-none select-none absolute inset-0 flex items-center justify-center opacity-[0.06]"
          >
            <img
              src={schoolLogo}
              alt=""
              className="w-64 h-64 object-contain grayscale"
            />
          </div>

          {/* Official Letterhead */}
          <div className="relative z-10 flex items-center justify-between gap-4 border-b-2 border-slate-800 pb-4">
            <div className="space-y-1 text-right">
              <p className="text-xs font-bold text-slate-600">
                وزارة التربية والتعليم والتعليم الفني
              </p>
              <h2 className="text-lg sm:text-xl font-extrabold text-blue-950">
                {schoolName}
              </h2>
              <p className="text-xs text-slate-600">
                تاريخ الإصدار: <span className="font-mono-tabular">{issueDate}</span>
              </p>
            </div>
            <img
              src={schoolLogo}
              alt={schoolName}
              className="w-16 h-16 rounded-xl object-cover border border-slate-300 shrink-0"
            />
          </div>

          <div className="relative z-10 text-center space-y-1">
            <h3 className="text-xl font-extrabold text-slate-950 underline underline-offset-8">
              {title}
            </h3>
            <p className="text-xs text-slate-600 pt-1">{subtitle}</p>
          </div>

          <div className="relative z-10">{children}</div>

          {/* Official Signature Footer */}
          <div className="relative z-10 grid grid-cols-3 gap-4 pt-8 text-center text-xs font-bold text-slate-800 border-t border-slate-300">
            <div>
              <p className="mb-6">الموظف المختص</p>
              <p className="text-slate-400">........................</p>
            </div>
            <div>
              <p className="mb-6">ختم شعار المدرسة</p>
              <p className="text-slate-400">........................</p>
            </div>
            <div>
              <p className="mb-6">يعتمد · مدير المدرسة</p>
              <p className="text-slate-400">........................</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function UploadedDocumentPreview({
  doc,
  teacherName,
  docLabel,
}: {
  doc: TeacherUploadedDocument;
  teacherName: string;
  docLabel: string;
}) {
  const isPdf = doc.mimeType === 'application/pdf';
  return (
    <div className="space-y-3">
      <div className="no-print flex flex-wrap items-center justify-between gap-2 rounded-lg border border-teal-200 bg-teal-50 px-3.5 py-2 text-xs text-teal-900">
        <div className="flex items-center gap-2">
          <FileText className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>
            <strong>المستند الرسمي المرفوع:</strong> {doc.fileName} · بتاريخ{' '}
            <span className="font-mono-tabular">{doc.uploadedAt}</span>
          </span>
        </div>
        <a
          href={doc.dataUrl}
          download={doc.fileName}
          className="font-bold underline hover:text-teal-700"
        >
          تحميل النسخة الأصلية
        </a>
      </div>

      {isPdf ? (
        <div className="space-y-2">
          <embed
            src={doc.dataUrl}
            type="application/pdf"
            className="w-full h-[62vh] rounded-lg border border-slate-300 bg-slate-50"
          />
          <p className="no-print text-xs text-slate-600 text-center">
            في حال عدم ظهور معاينة ملف PDF مباشرة على متصفحك، اضغط{' '}
            <a
              href={doc.dataUrl}
              download={doc.fileName}
              className="font-bold text-blue-900 underline"
            >
              هنا لتحميل الملف ({doc.fileName})
            </a>{' '}
            وطباعته.
          </p>
        </div>
      ) : (
        <div className="rounded-lg border border-slate-300 bg-slate-50 p-2">
          <img
            src={doc.dataUrl}
            alt={`${docLabel} - ${teacherName}`}
            className="w-full h-auto max-h-[75vh] object-contain mx-auto rounded"
          />
        </div>
      )}
    </div>
  );
}

export function StudentEnrollmentModal({
  student,
  schoolName,
  schoolLogo,
  onClose,
}: {
  student: StudentRecord;
  schoolName: string;
  schoolLogo: string;
  onClose: () => void;
}) {
  const rows = buildEnrollmentEntries(student);
  const duplicatedKeys = new Set([
    'الاسم',
    'اسم الطالب',
    'كود الطالب',
    'الرقم القومي',
    'الرقم القومى',
    'الصف',
    'الصف الدراسي',
    'الشعبة',
    'الفصل',
    'رقم الجلوس',
    'اللغة الثانية',
    'تاريخ الميلاد',
    'حالة القيد',
    'الحضور',
    'نسبة الحضور',
    'الدرجات',
    'التقدير',
  ]);
  const extraKeys = Object.entries(student.extraFields || {}).filter(
    ([k]) =>
      !duplicatedKeys.has(k.trim()) &&
      !rows.some((r) => r.label.includes(k) || k.includes(r.label)) &&
      !k.toLowerCase().includes('password') &&
      !k.includes('كلمة السر')
  );

  return (
    <PrintableDocumentShell
      title="بيان قيد طالب رسمي"
      subtitle={`تشهد إدارة ${schoolName} بأن الطالب الموضحة بياناته أدناه مقيد بالسجلات المدرسية المعتمدة`}
      schoolName={schoolName}
      schoolLogo={schoolLogo}
      onClose={onClose}
    >
      <div className="overflow-hidden rounded-lg border border-slate-300">
        <table className="w-full text-sm text-right border-collapse">
          <tbody className="divide-y divide-slate-300">
            {rows.map((row) => (
              <tr key={row.label}>
                <th className="w-48 bg-slate-100 px-4 py-2.5 font-bold text-slate-800 border-l border-slate-300">
                  {row.label}
                </th>
                <td className="px-4 py-2.5 font-medium text-slate-950 font-mono-tabular">
                  {row.label.includes('الفصل') ||
                  /^\d+\s*\/\s*\d+$/.test(String(row.value || '').trim()) ? (
                    <span dir="ltr" className="inline-block">
                      {row.value}
                    </span>
                  ) : (
                    row.value
                  )}
                </td>
              </tr>
            ))}
            {extraKeys.map(([k, v]) => (
              <tr key={k}>
                <th className="w-48 bg-slate-100 px-4 py-2.5 font-bold text-slate-800 border-l border-slate-300">
                  {k}
                </th>
                <td className="px-4 py-2.5 font-medium text-slate-950 font-mono-tabular">
                  {k.includes('الفصل') ||
                  /^\d+\s*\/\s*\d+$/.test(String(v || '').trim()) ? (
                    <span dir="ltr" className="inline-block">
                      {v}
                    </span>
                  ) : (
                    v
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-slate-700 leading-relaxed pt-2">
        أُعطي هذا البيان بناءً على طلب الطالب/ولي الأمر من واقع بيانات ملف الإكسيل المعتمد
        لتقديمه إلى من يهمه الأمر دون أدنى مسؤولية على المدرسة خارج حدود القيد.
      </p>
    </PrintableDocumentShell>
  );
}

export function StudentGradesAndAttendanceModal({
  student,
  schoolName,
  schoolLogo,
  onClose,
}: {
  student: StudentRecord;
  schoolName: string;
  schoolLogo: string;
  onClose: () => void;
}) {
  const exams = student.monthlyExams || [];
  const attendanceLog = student.dailyAttendance || [];
  const attendanceStats = computeAttendanceSummary(
    attendanceLog,
    student.attendance
  );
  const classroom = getStudentClassroom(student);

  return (
    <PrintableDocumentShell
      title="بيان درجات الاختبارات الشهرية وسجل الحضور"
      subtitle={`تقرير متابعة الأداء الشهري والانضباط اليومي في ${schoolName}`}
      schoolName={schoolName}
      schoolLogo={schoolLogo}
      onClose={onClose}
    >
      <div className="space-y-5">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-lg border border-slate-300 bg-slate-50 p-3.5 text-xs">
          <div>
            <span className="text-slate-500 block">اسم الطالب</span>
            <strong className="text-slate-950">{student.name}</strong>
          </div>
          <div>
            <span className="text-slate-500 block">كود الطالب</span>
            <strong className="font-mono-tabular text-slate-950">
              {student.code}
            </strong>
          </div>
          <div>
            <span className="text-slate-500 block">الصف والفصل</span>
            <strong className="text-slate-950">
              {student.grade}
              {classroom && (
                <>
                  {' · '}
                  <span dir="ltr" className="inline-block font-mono-tabular">
                    {classroom}
                  </span>
                </>
              )}
            </strong>
          </div>
          <div>
            <span className="text-slate-500 block">نسبة الحضور المعتمدة</span>
            <strong className="font-mono-tabular text-teal-800">
              {attendanceStats.rateLabel}
            </strong>
          </div>
        </div>

        <div className="space-y-2">
          <h4 className="text-sm font-extrabold text-slate-900">
            أولاً: درجات الاختبارات الشهرية ({exams.length})
          </h4>
          {exams.length === 0 ? (
            <p className="rounded-lg border border-slate-300 bg-slate-50 p-3 text-xs text-slate-600">
              لم يتم رصد درجات اختبارات شهرية مسجلة حتى الآن.
            </p>
          ) : (
            <div className="overflow-hidden rounded-lg border border-slate-300">
              <table className="w-full text-xs sm:text-sm text-right border-collapse">
                <thead className="bg-slate-200 text-slate-900">
                  <tr>
                    <th className="px-3 py-2 font-bold border-l border-slate-300">
                      الشهر
                    </th>
                    <th className="px-3 py-2 font-bold border-l border-slate-300">
                      المادة
                    </th>
                    <th className="px-3 py-2 font-bold border-l border-slate-300">
                      الدرجة
                    </th>
                    <th className="px-3 py-2 font-bold border-l border-slate-300">
                      المعلم
                    </th>
                    <th className="px-3 py-2 font-bold">ملاحظات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-300">
                  {exams.map((ex) => (
                    <tr key={ex.id}>
                      <td className="px-3 py-2 border-l border-slate-300 font-bold">
                        {ex.month}
                      </td>
                      <td className="px-3 py-2 border-l border-slate-300">
                        {ex.subject}
                      </td>
                      <td className="px-3 py-2 border-l border-slate-300 font-mono-tabular font-bold">
                        <span dir="ltr" className="inline-block">
                          {ex.score} / {ex.maxScore}
                        </span>
                      </td>
                      <td className="px-3 py-2 border-l border-slate-300">
                        {ex.teacherName}
                      </td>
                      <td className="px-3 py-2">{ex.notes || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="space-y-2">
          <h4 className="text-sm font-extrabold text-slate-900">
            ثانياً: ملخص وسجل الحضور والغياب اليومي ({attendanceStats.totalDays} يوم)
          </h4>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            <div className="rounded border border-slate-300 bg-slate-50 px-3 py-2">
              <span className="text-slate-600 block">أيام الحضور</span>
              <strong className="font-mono-tabular text-emerald-800">
                {attendanceStats.presentDays}
              </strong>
            </div>
            <div className="rounded border border-slate-300 bg-slate-50 px-3 py-2">
              <span className="text-slate-600 block">أيام التأخير</span>
              <strong className="font-mono-tabular text-amber-800">
                {attendanceStats.lateDays}
              </strong>
            </div>
            <div className="rounded border border-slate-300 bg-slate-50 px-3 py-2">
              <span className="text-slate-600 block">غياب بعذر</span>
              <strong className="font-mono-tabular text-sky-800">
                {attendanceStats.excusedDays}
              </strong>
            </div>
            <div className="rounded border border-slate-300 bg-slate-50 px-3 py-2">
              <span className="text-slate-600 block">غياب بدون عذر</span>
              <strong className="font-mono-tabular text-red-800">
                {attendanceStats.absentDays}
              </strong>
            </div>
          </div>

          {attendanceLog.length === 0 ? (
            <p className="rounded-lg border border-slate-300 bg-slate-50 p-3 text-xs text-slate-600">
              لم يتم تسجيل أيام حضور يومي بعد.
            </p>
          ) : (
            <div className="overflow-hidden rounded-lg border border-slate-300">
              <table className="w-full text-xs sm:text-sm text-right border-collapse">
                <thead className="bg-slate-200 text-slate-900">
                  <tr>
                    <th className="px-3 py-2 font-bold border-l border-slate-300">
                      التاريخ
                    </th>
                    <th className="px-3 py-2 font-bold border-l border-slate-300">
                      الحالة
                    </th>
                    <th className="px-3 py-2 font-bold border-l border-slate-300">
                      سُجل بواسطة
                    </th>
                    <th className="px-3 py-2 font-bold">ملاحظات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-300">
                  {attendanceLog.map((att) => (
                    <tr key={att.date}>
                      <td className="px-3 py-2 border-l border-slate-300 font-mono-tabular">
                        {att.date}
                      </td>
                      <td className="px-3 py-2 border-l border-slate-300 font-bold">
                        {att.status}
                      </td>
                      <td className="px-3 py-2 border-l border-slate-300">
                        {att.recordedBy}
                      </td>
                      <td className="px-3 py-2">{att.notes || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </PrintableDocumentShell>
  );
}

export function TeacherStatusModal({
  teacher,
  schoolName,
  schoolLogo,
  onClose,
}: {
  teacher: TeacherRecord;
  schoolName: string;
  schoolLogo: string;
  onClose: () => void;
}) {
  const uploadedDoc = teacher.statusSheetDoc || null;
  const [showingUploaded, setShowingUploaded] = useState(Boolean(uploadedDoc));
  const rows = buildStatusSheetEntries(teacher);
  const salaryOrHiddenKeys = new Set([
    'الاسم',
    'اسم المعلم',
    'كود المعلم',
    'الرقم القومي',
    'الرقم القومى',
    'المادة',
    'التخصص',
    'الدرجة الوظيفية',
    'المؤهل',
    'تاريخ التعيين',
    'تاريخ الميلاد',
    'الصفوف',
    'الصفوف المسندة',
    'نصاب الحصص',
    'حالة العمل',
    'الهاتف',
    'رقم الهاتف',
    'الأجر الأساسي',
    'الأساسي',
    'الأجر المكمل والحوافز',
    'الحوافز',
    'بدل المعلم والاعتماد',
    'بدل المعلم',
    'إجمالي المستحق',
    'إجمالي الاستقطاعات',
    'الاستقطاعات',
    'صافي المرتب',
  ]);
  const extraStatusRows = Object.entries(teacher.extraFields || {}).filter(
    ([k, v]) =>
      v &&
      !salaryOrHiddenKeys.has(k.trim()) &&
      !k.toLowerCase().includes('password') &&
      !k.includes('كلمة السر') &&
      !k.includes('مرتب') &&
      !k.includes('أجر') &&
      !k.includes('استقطاع') &&
      !k.includes('مستحق') &&
      !k.includes('بدل')
  );

  return (
    <PrintableDocumentShell
      title="صحيفة الحالة الوظيفية للمعلم"
      subtitle={`بيان حالة موثق من واقع ملفات شؤون العاملين بـ ${schoolName} — المعلم: ${teacher.name} (${teacher.code})`}
      schoolName={schoolName}
      schoolLogo={schoolLogo}
      onClose={onClose}
      uploadedDoc={uploadedDoc}
      showingUploaded={showingUploaded}
      onToggleUploaded={setShowingUploaded}
    >
      {showingUploaded && uploadedDoc ? (
        <UploadedDocumentPreview
          doc={uploadedDoc}
          teacherName={teacher.name}
          docLabel="صحيفة الحالة الوظيفية"
        />
      ) : (
        <div className="overflow-hidden rounded-lg border border-slate-300">
          <table className="w-full text-sm text-right border-collapse">
            <tbody className="divide-y divide-slate-300">
              {rows.map((row) => (
                <tr key={row.label}>
                  <th className="w-52 bg-slate-100 px-4 py-2.5 font-bold text-slate-800 border-l border-slate-300">
                    {row.label}
                  </th>
                  <td className="px-4 py-2.5 font-medium text-slate-950 font-mono-tabular">
                    {row.value}
                  </td>
                </tr>
              ))}
              {extraStatusRows.map(([k, v]) => (
                <tr key={k}>
                  <th className="w-52 bg-slate-100 px-4 py-2.5 font-bold text-slate-800 border-l border-slate-300">
                    {k}
                  </th>
                  <td className="px-4 py-2.5 font-medium text-slate-950 font-mono-tabular">
                    {v}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </PrintableDocumentShell>
  );
}

export function TeacherSalaryModal({
  teacher,
  schoolName,
  schoolLogo,
  onClose,
}: {
  teacher: TeacherRecord;
  schoolName: string;
  schoolLogo: string;
  onClose: () => void;
}) {
  const uploadedDoc = teacher.salarySlipDoc || null;
  const [showingUploaded, setShowingUploaded] = useState(Boolean(uploadedDoc));
  const salaryRows = buildSalaryBreakdown(teacher);
  const standardSalaryOrBioKeys = new Set([
    'الاسم',
    'اسم المعلم',
    'كود المعلم',
    'الرقم القومي',
    'الرقم القومى',
    'المادة',
    'التخصص',
    'الصفوف',
    'الصفوف المسندة',
    'الهاتف',
    'رقم الهاتف',
    'الدرجة الوظيفية',
    'المؤهل',
    'تاريخ التعيين',
    'تاريخ الميلاد',
    'حالة العمل',
    'نصاب الحصص',
    'الأجر الأساسي',
    'الأساسي',
    'الأجر المكمل والحوافز',
    'الحوافز',
    'بدل المعلم والاعتماد',
    'بدل المعلم',
    'إجمالي المستحق',
    'إجمالي الاستقطاعات',
    'الاستقطاعات',
    'صافي المرتب',
  ]);
  const extraFinancialRows = Object.entries(teacher.extraFields || {}).filter(
    ([k, v]) =>
      v &&
      !standardSalaryOrBioKeys.has(k.trim()) &&
      !k.toLowerCase().includes('password') &&
      !k.includes('كلمة السر') &&
      (k.includes('مرتب') ||
        k.includes('أجر') ||
        k.includes('اجر') ||
        k.includes('بدل') ||
        k.includes('حافز') ||
        k.includes('حوافز') ||
        k.includes('علاوة') ||
        k.includes('مكافأة') ||
        k.includes('خصم') ||
        k.includes('استقطاع') ||
        k.includes('تأمين') ||
        k.includes('ضرائب') ||
        k.includes('صافي') ||
        k.includes('مستحق'))
  );

  return (
    <PrintableDocumentShell
      title="بيان مفردات المرتب الشهري"
      subtitle={`مفردات المرتب والمستحقات المالية للمعلم من واقع السجلات المعتمدة في ${schoolName} — المعلم: ${teacher.name} (${teacher.code})`}
      schoolName={schoolName}
      schoolLogo={schoolLogo}
      onClose={onClose}
      uploadedDoc={uploadedDoc}
      showingUploaded={showingUploaded}
      onToggleUploaded={setShowingUploaded}
    >
      {showingUploaded && uploadedDoc ? (
        <UploadedDocumentPreview
          doc={uploadedDoc}
          teacherName={teacher.name}
          docLabel="مفردات المرتب الشهري"
        />
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-lg border border-slate-300 bg-slate-50 p-3.5 text-xs mb-4">
            <div>
              <span className="text-slate-500 block">اسم المعلم</span>
              <strong className="text-slate-950">{teacher.name}</strong>
            </div>
            <div>
              <span className="text-slate-500 block">كود المعلم</span>
              <strong className="font-mono-tabular text-slate-950">
                {teacher.code}
              </strong>
            </div>
            <div>
              <span className="text-slate-500 block">المادة / الدرجة</span>
              <strong className="text-slate-950">
                {teacher.subject} ·{' '}
                {teacher.extraFields?.['الدرجة الوظيفية'] || 'معلم'}
              </strong>
            </div>
          </div>

          <div className="overflow-hidden rounded-lg border border-slate-300">
            <table className="w-full text-sm text-right border-collapse">
              <thead className="bg-slate-200 text-slate-900">
                <tr>
                  <th className="px-4 py-2.5 font-bold border-l border-slate-300">
                    البند المالي
                  </th>
                  <th className="px-4 py-2.5 font-bold">القيمة المستحقة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-300">
                {salaryRows.map((row) => (
                  <tr
                    key={row.label}
                    className={row.highlight ? 'bg-slate-100 font-bold' : ''}
                  >
                    <td className="px-4 py-2.5 border-l border-slate-300 text-slate-900">
                      {row.label}
                    </td>
                    <td className="px-4 py-2.5 font-mono-tabular text-slate-950">
                      {row.value}
                    </td>
                  </tr>
                ))}
                {extraFinancialRows.map(([k, v]) => (
                  <tr key={k}>
                    <td className="px-4 py-2.5 border-l border-slate-300 text-slate-900">
                      {k}
                    </td>
                    <td className="px-4 py-2.5 font-mono-tabular text-slate-950">
                      {v}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </PrintableDocumentShell>
  );
}

interface ParsedSheetPreview {
  name: string;
  rows: string[][];
}

function parseSharedSpreadsheet(file: TeacherSharedFile): {
  sheets: ParsedSheetPreview[];
  error?: string;
} {
  try {
    const commaIdx = file.dataUrl.indexOf(',');
    const base64 = commaIdx >= 0 ? file.dataUrl.slice(commaIdx + 1) : '';
    if (!base64) return { sheets: [], error: 'بيانات الملف غير مكتملة.' };

    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }

    const isCsv =
      file.mimeType.includes('csv') ||
      file.fileName.toLowerCase().endsWith('.csv');

    const workbook = isCsv
      ? XLSX.read(new TextDecoder('utf-8').decode(bytes), { type: 'string' })
      : XLSX.read(bytes, { type: 'array' });

    const sheets: ParsedSheetPreview[] = workbook.SheetNames.map((name) => {
      const sheet = workbook.Sheets[name];
      const rawRows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
        header: 1,
        defval: '',
      });
      const rows = rawRows
        .slice(0, 250)
        .map((r) => (Array.isArray(r) ? r.map((cell) => String(cell ?? '')) : []));
      return { name, rows };
    });

    return { sheets };
  } catch {
    return {
      sheets: [],
      error: 'تعذر عرض جدول الإكسيل مباشرة؛ يمكنك تحميل الملف وفتحه على جهازك.',
    };
  }
}

export function SharedFilePreviewModal({
  file,
  schoolName,
  schoolLogo,
  onClose,
}: {
  file: TeacherSharedFile;
  schoolName: string;
  schoolLogo: string;
  onClose: () => void;
}) {
  const isPdf = file.mimeType === 'application/pdf';
  const isSpreadsheet =
    file.mimeType.includes('spreadsheetml') ||
    file.mimeType.includes('ms-excel') ||
    file.mimeType.includes('csv');

  const parsedSpreadsheet = useMemo(() => {
    if (!isSpreadsheet) return null;
    return parseSharedSpreadsheet(file);
  }, [file, isSpreadsheet]);

  const [activeSheetIdx, setActiveSheetIdx] = useState(0);
  const currentSheet =
    parsedSpreadsheet?.sheets[activeSheetIdx] || parsedSpreadsheet?.sheets[0];

  return (
    <PrintableDocumentShell
      title={`${file.category}: ${file.title}`}
      subtitle={`مستند رسمي للمعلمين في ${schoolName} · النطاق: ${file.gradeScope}${
        file.classScope ? ` · الفصل: \u2066${file.classScope}\u2069` : ''
      }`}
      schoolName={schoolName}
      schoolLogo={schoolLogo}
      onClose={onClose}
      uploadedDoc={{
        fileName: file.fileName,
        mimeType: file.mimeType,
        dataUrl: file.dataUrl,
        uploadedAt: file.uploadedAt,
      }}
    >
      <div className="space-y-4">
        <div className="no-print flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-700">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded bg-blue-900 px-2 py-0.5 font-bold text-white">
              {file.category}
            </span>
            <span className="rounded border border-slate-300 bg-white px-2 py-0.5 font-bold text-slate-800">
              الصف: {file.gradeScope}
            </span>
            {file.classScope && (
              <span className="rounded border border-teal-300 bg-teal-50 px-2 py-0.5 font-bold text-teal-900">
                الفصل:{' '}
                <span dir="ltr" className="inline-block font-mono-tabular">
                  {file.classScope}
                </span>
              </span>
            )}
            <span className="font-mono-tabular text-slate-600">
              {file.fileName}
            </span>
          </div>
          <span className="font-mono-tabular text-slate-500">
            رفع بواسطة: {file.uploadedBy} · {file.uploadedAt}
          </span>
        </div>

        {file.notes && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-950">
            <strong>ملاحظات الإدارة:</strong> {file.notes}
          </div>
        )}

        {isSpreadsheet ? (
          parsedSpreadsheet?.error ? (
            <div className="rounded-lg border border-slate-300 bg-slate-50 p-6 text-center space-y-2 text-sm text-slate-700">
              <FileSpreadsheet className="w-8 h-8 mx-auto text-teal-700" aria-hidden="true" />
              <p>{parsedSpreadsheet.error}</p>
              <a
                href={file.dataUrl}
                download={file.fileName}
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-bold text-white"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>تحميل الملف ({file.fileName})</span>
              </a>
            </div>
          ) : (
            <div className="space-y-3">
              {parsedSpreadsheet && parsedSpreadsheet.sheets.length > 1 && (
                <div className="no-print flex flex-wrap items-center gap-1.5">
                  {parsedSpreadsheet.sheets.map((s, idx) => (
                    <button
                      key={s.name}
                      type="button"
                      onClick={() => setActiveSheetIdx(idx)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
                        idx === activeSheetIdx
                          ? 'bg-teal-700 text-white'
                          : 'border border-slate-300 bg-white text-slate-700'
                      }`}
                    >
                      {s.name}
                    </button>
                  ))}
                </div>
              )}

              {currentSheet && currentSheet.rows.length > 0 ? (
                <div className="overflow-x-auto rounded-lg border border-slate-300">
                  <table className="w-full text-xs sm:text-sm text-right border-collapse">
                    <thead className="bg-slate-200 text-slate-900">
                      <tr>
                        {currentSheet.rows[0].map((header, idx) => (
                          <th
                            key={`h-${idx}`}
                            className="px-3 py-2 font-bold border-l border-slate-300 last:border-l-0 whitespace-nowrap"
                          >
                            {header || `عمود ${idx + 1}`}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-300">
                      {currentSheet.rows.slice(1).map((row, rIdx) => (
                        <tr key={`r-${rIdx}`} className="even:bg-slate-50">
                          {currentSheet.rows[0].map((_, cIdx) => (
                            <td
                              key={`c-${rIdx}-${cIdx}`}
                              dir="auto"
                              className="px-3 py-2 border-l border-slate-300 last:border-l-0 font-mono-tabular text-slate-900"
                            >
                              {row[cIdx] ?? ''}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-sm text-slate-600 text-center py-4">
                  لا توجد صفوف للعرض في ورقة العمل.
                </p>
              )}
            </div>
          )
        ) : isPdf ? (
          <div className="space-y-2">
            <embed
              src={file.dataUrl}
              type="application/pdf"
              className="w-full h-[60vh] rounded-lg border border-slate-300 bg-slate-50"
            />
            <p className="no-print text-xs text-slate-600 text-center">
              في حال عدم ظهور معاينة ملف PDF مباشرة على متصفحك، اضغط{' '}
              <a
                href={file.dataUrl}
                download={file.fileName}
                className="font-bold text-blue-900 underline"
              >
                هنا لتحميل الملف ({file.fileName})
              </a>{' '}
              وطباعته.
            </p>
          </div>
        ) : (
          <div className="rounded-lg border border-slate-300 bg-slate-50 p-2">
            <img
              src={file.dataUrl}
              alt={file.title}
              className="w-full h-auto max-h-[72vh] object-contain mx-auto rounded"
            />
          </div>
        )}
      </div>
    </PrintableDocumentShell>
  );
}

