import { FormEvent, useState } from 'react';
import {
  CalendarCheck,
  ClipboardCheck,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  KeyRound,
  LogOut,
  Printer,
  Search,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { SCHOOL_IMAGES } from '../data/seedData';
import {
  TeacherRecord,
  TeacherSharedFile,
  TeacherSharedFileCategory,
  TeacherStudentSummary,
} from '../types/school';
import {
  extractClassroomOptions,
  filterAndSortStudentsByGradeAndClass,
  getStudentClassroom,
} from '../utils/schoolLogic';
import {
  SharedFilePreviewModal,
  TeacherSalaryModal,
  TeacherStatusModal,
} from './PrintableDocuments';
import { SchoolImage } from './SchoolImage';
import { TeacherClassroomTracker } from './TeacherClassroomTracker';

interface TeacherPortalViewProps {
  schoolName: string;
  schoolLogo: string;
}

export function TeacherPortalView({
  schoolName,
  schoolLogo,
}: TeacherPortalViewProps) {
  const [code, setCode] = useState('');
  const [nid, setNid] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [setupNotice, setSetupNotice] = useState('');
  const [teacher, setTeacher] = useState<TeacherRecord | null>(null);
  const [activePassword, setActivePassword] = useState('');
  const [students, setStudents] = useState<TeacherStudentSummary[]>([]);
  const [sharedFiles, setSharedFiles] = useState<TeacherSharedFile[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [gradeFilter, setGradeFilter] = useState('الكل');
  const [classFilter, setClassFilter] = useState('الكل');
  const [fileCategoryFilter, setFileCategoryFilter] = useState<
    'الكل' | TeacherSharedFileCategory
  >('الكل');
  const [workspaceMode, setWorkspaceMode] = useState<
    'roster' | 'exams' | 'attendance'
  >('roster');

  // Official Print Modals
  const [showStatusModal, setShowStatusModal] = useState(false);
  const [showSalaryModal, setShowSalaryModal] = useState(false);
  const [previewSharedFile, setPreviewSharedFile] =
    useState<TeacherSharedFile | null>(null);

  // Change Password Request
  const [showChangePass, setShowChangePass] = useState(false);
  const [requestedNewPass, setRequestedNewPass] = useState('');
  const [passChangeStatus, setPassChangeStatus] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [requestingPass, setRequestingPass] = useState(false);

  // Student Detail + Evaluation Editor Modal
  const [selectedStudent, setSelectedStudent] =
    useState<TeacherStudentSummary | null>(null);
  const [editScore, setEditScore] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [savingStudentEval, setSavingStudentEval] = useState(false);
  const [evalMessage, setEvalMessage] = useState('');

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setSetupNotice('');
    setLoading(true);

    try {
      const res = await fetch('/api/teacher/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: code.trim(),
          nid: nid.trim(),
          password: passwordInput.trim(),
        }),
      });
      const payload = await res.json();
      if (!res.ok) {
        setError(payload.error || 'تعذر التحقق من بيانات المعلم.');
        return;
      }
      setTeacher(payload.teacher);
      setActivePassword(passwordInput.trim());
      setStudents(payload.students || []);
      setSharedFiles(payload.sharedFiles || []);
      if (payload.firstTimeSetup) {
        setSetupNotice(
          'تم حفظ كلمة السر الخاصة بك بنجاح لأول مرة. احتفظ بها لتسجيل الدخول مستقبلاً.'
        );
      }
    } catch {
      setError('حدث خطأ في الاتصال بالخادم. حاول مرة أخرى.');
    } finally {
      setLoading(false);
    }
  }

  async function handleRequestPasswordChange(e: FormEvent) {
    e.preventDefault();
    if (!teacher) return;
    setPassChangeStatus(null);
    setRequestingPass(true);

    try {
      const res = await fetch('/api/teacher/request-password-change', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: teacher.code,
          nid: teacher.nid,
          currentPassword: activePassword,
          newPassword: requestedNewPass.trim(),
        }),
      });
      const payload = await res.json();
      if (!res.ok) {
        setPassChangeStatus({
          type: 'error',
          text: payload.error || 'تعذر إرسال طلب تغيير كلمة السر.',
        });
        return;
      }
      setTeacher({
        ...teacher,
        pendingPasswordChange: payload.pendingPasswordChange,
      });
      setRequestedNewPass('');
      setShowChangePass(false);
      setPassChangeStatus({
        type: 'success',
        text: 'تم إرسال طلب تغيير كلمة السر إلى مسؤول الموقع، ولن تتغير كلمة السر إلا بعد موافقة المسؤول.',
      });
    } catch {
      setPassChangeStatus({
        type: 'error',
        text: 'حدث خطأ أثناء إرسال الطلب.',
      });
    } finally {
      setRequestingPass(false);
    }
  }

  function openStudentModal(s: TeacherStudentSummary) {
    setSelectedStudent(s);
    setEditScore(s.score);
    setEditNotes(s.notes);
    setEvalMessage('');
  }

  async function handleSaveStudentEvaluation(e: FormEvent) {
    e.preventDefault();
    if (!teacher || !selectedStudent) return;
    setSavingStudentEval(true);
    setEvalMessage('');

    try {
      const res = await fetch('/api/teacher/update-student', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          teacherCode: teacher.code,
          teacherNid: teacher.nid,
          teacherPassword: activePassword,
          studentCode: selectedStudent.code,
          score: editScore.trim(),
          notes: editNotes.trim(),
        }),
      });
      const payload = await res.json();
      if (!res.ok) {
        setEvalMessage(payload.error || 'تعذر حفظ التقييم.');
        return;
      }
      const nextList: TeacherStudentSummary[] = payload.students || [];
      setStudents(nextList);
      const updated = nextList.find((item) => item.code === selectedStudent.code);
      if (updated) setSelectedStudent(updated);
      setEvalMessage('تم حفظ التقييم والملاحظات وتسجيلها في تقارير المدرسة.');
    } catch {
      setEvalMessage('حدث خطأ في الاتصال بالخادم.');
    } finally {
      setSavingStudentEval(false);
    }
  }

  function handleLogout() {
    setTeacher(null);
    setActivePassword('');
    setStudents([]);
    setSharedFiles([]);
    setCode('');
    setNid('');
    setPasswordInput('');
    setError('');
    setSetupNotice('');
    setSearchQuery('');
    setGradeFilter('الكل');
    setClassFilter('الكل');
    setFileCategoryFilter('الكل');
    setWorkspaceMode('roster');
    setShowChangePass(false);
    setPassChangeStatus(null);
    setShowStatusModal(false);
    setShowSalaryModal(false);
    setPreviewSharedFile(null);
    setSelectedStudent(null);
  }

  if (teacher) {
    const classroomOptions = extractClassroomOptions(students, gradeFilter);
    const activeClassFilter =
      classFilter === 'الكل' || classroomOptions.includes(classFilter)
        ? classFilter
        : 'الكل';

    const filteredStudents = filterAndSortStudentsByGradeAndClass(
      students,
      gradeFilter,
      activeClassFilter,
      searchQuery
    );

    const visibleSharedFiles = sharedFiles.filter(
      (f) =>
        fileCategoryFilter === 'الكل' || f.category === fileCategoryFilter
    );

    const teacherExcelEntries = Object.entries(
      teacher.extraFields && Object.keys(teacher.extraFields).length > 0
        ? teacher.extraFields
        : {
            'كود المعلم': teacher.code,
            'الرقم القومي': teacher.nid,
            'الاسم': teacher.name,
            'المادة': teacher.subject,
            'الصفوف': teacher.grades,
            'الهاتف': teacher.phone,
          }
    );

    return (
      <div className="space-y-6">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 p-6 md:p-8 space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
            <div>
              <p className="inline-flex items-center gap-1.5 text-xs font-bold text-teal-700 dark:text-teal-400 mb-1">
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                <span>بوابة هيئة التدريس الموثقة</span>
              </p>
              <h2 className="text-2xl font-extrabold text-slate-900 dark:text-white">
                {teacher.name}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 mt-0.5">
                <span className="font-mono-tabular">كود المعلم: {teacher.code}</span>
                <span className="mx-2" aria-hidden="true">·</span>
                <span>المادة: {teacher.subject}</span>
                <span className="mx-2" aria-hidden="true">·</span>
                <span>الصفوف: {teacher.grades}</span>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowStatusModal(true)}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-900 dark:bg-blue-700 px-4 py-2 text-xs font-bold text-white hover:bg-blue-800 dark:hover:bg-blue-600 cursor-pointer"
              >
                <FileText className="w-4 h-4" aria-hidden="true" />
                <span>عرض صحيفة الحالة</span>
                {teacher.statusSheetDoc && (
                  <span className="rounded bg-white/20 px-1.5 py-0.5 text-[10px]">
                    ملف مرفوع
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setShowSalaryModal(true)}
                className="inline-flex items-center gap-2 rounded-lg bg-teal-700 dark:bg-teal-600 px-4 py-2 text-xs font-bold text-white hover:bg-teal-600 dark:hover:bg-teal-500 cursor-pointer"
              >
                <Printer className="w-4 h-4" aria-hidden="true" />
                <span>طباعة مفردات المرتب</span>
                {teacher.salarySlipDoc && (
                  <span className="rounded bg-white/20 px-1.5 py-0.5 text-[10px]">
                    ملف مرفوع
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowChangePass((prev) => !prev);
                  setPassChangeStatus(null);
                }}
                className="inline-flex items-center gap-2 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/50 px-4 py-2 text-xs font-bold text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/50 cursor-pointer"
              >
                <KeyRound className="w-4 h-4" aria-hidden="true" />
                <span>تغيير كلمة السر</span>
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-2 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/50 px-4 py-2 text-xs font-bold text-red-700 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-900/60 cursor-pointer"
              >
                <LogOut className="w-4 h-4" aria-hidden="true" />
                <span>تسجيل الخروج</span>
              </button>
            </div>
          </div>

          {setupNotice && (
            <div
              role="status"
              className="rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 px-4 py-3 text-sm font-medium text-emerald-800 dark:text-emerald-300"
            >
              {setupNotice}
            </div>
          )}

          {teacher.pendingPasswordChange && (
            <div
              role="status"
              className="rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-4 py-3 text-xs font-bold text-amber-900 dark:text-amber-200"
            >
              لديك طلب معلق لتغيير كلمة السر بتاريخ{' '}
              <span className="font-mono-tabular">
                {teacher.pendingPasswordChange.requestedAt}
              </span>{' '}
              — بانتظار موافقة مسؤول الموقع قبل تفعيله.
            </div>
          )}

          {passChangeStatus && (
            <div
              role="status"
              className={`rounded-lg border px-4 py-3 text-sm font-medium ${
                passChangeStatus.type === 'success'
                  ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300'
                  : 'border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/50 text-red-800 dark:text-red-300'
              }`}
            >
              {passChangeStatus.text}
            </div>
          )}

          {showChangePass && (
            <form
              onSubmit={handleRequestPasswordChange}
              className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/60 dark:bg-slate-800/70 p-4 space-y-3"
            >
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                طلب تعديل كلمة السر (يتم التغيير بعد إذن مسؤول الموقع)
              </h3>
              <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
                <div className="flex-1">
                  <label
                    htmlFor="teacher-new-pass"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    كلمة السر الجديدة المطلوبة (4 أحرف على الأقل)
                  </label>
                  <input
                    id="teacher-new-pass"
                    type="password"
                    required
                    minLength={4}
                    value={requestedNewPass}
                    onChange={(e) => setRequestedNewPass(e.target.value)}
                    placeholder="أدخل كلمة السر الجديدة"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white px-3 py-2 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={requestingPass}
                  className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400 cursor-pointer shrink-0"
                >
                  {requestingPass ? 'جاري الإرسال...' : 'إرسال الطلب للمسؤول'}
                </button>
              </div>
            </form>
          )}

          {/* Complete Teacher Excel Record */}
          <div className="space-y-3 pb-4 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <FileSpreadsheet
                className="w-4 h-4 text-teal-700 dark:text-teal-400"
                aria-hidden="true"
              />
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                جميع البيانات المسجلة للمعلم من ملف الإكسيل ({teacherExcelEntries.length} حقل)
              </h3>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {teacherExcelEntries.map(([fieldKey, fieldValue]) => (
                <div
                  key={fieldKey}
                  className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 px-4 py-3"
                >
                  <p className="text-xs font-bold text-slate-500 dark:text-slate-400 mb-0.5">
                    {fieldKey}
                  </p>
                  <p className="text-sm font-bold text-slate-900 dark:text-slate-100 font-mono-tabular break-words">
                    {fieldValue || '-'}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Shared Files & Class Lists Uploaded by School Admin */}
          <div className="space-y-4 pb-5 border-b border-slate-200 dark:border-slate-800">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <FolderOpen
                  className="w-5 h-5 text-blue-900 dark:text-amber-400 shrink-0"
                  aria-hidden="true"
                />
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    الملفات والكشوف المدرسية الإضافية ({visibleSharedFiles.length})
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    كشوف أعمال السنة، قوائم الفصول، والجداول والتوزيعات المرفوعة من مسؤول الموقع.
                  </p>
                </div>
              </div>

              <select
                aria-label="تصفية الملفات الإضافية حسب النوع"
                value={fileCategoryFilter}
                onChange={(e) =>
                  setFileCategoryFilter(
                    e.target.value as 'الكل' | TeacherSharedFileCategory
                  )
                }
                className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs sm:text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                <option value="الكل">جميع الملفات والكشوف</option>
                <option value="كشوف أعمال السنة">كشوف أعمال السنة</option>
                <option value="قوائم الفصول">قوائم الفصول</option>
                <option value="جداول وتوزيعات">جداول وتوزيعات</option>
                <option value="ملفات وتوجيهات إضافية">ملفات وتوجيهات إضافية</option>
              </select>
            </div>

            {visibleSharedFiles.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 px-4 py-5 text-center text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                لا توجد ملفات أو كشوف مرفوعة حالياً ضمن هذا التصنيف.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {visibleSharedFiles.map((file) => (
                  <div
                    key={file.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                        <span className="rounded bg-blue-900 dark:bg-blue-700 px-2 py-0.5 text-white">
                          {file.category}
                        </span>
                        <span className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-0.5 text-slate-700 dark:text-slate-200">
                          {file.gradeScope}
                        </span>
                        {file.classScope && (
                          <span className="rounded border border-teal-300 dark:border-teal-700 bg-teal-50 dark:bg-teal-950/60 px-2 py-0.5 text-teal-900 dark:text-teal-300">
                            فصل:{' '}
                            <span dir="ltr" className="inline-block font-mono-tabular">
                              {file.classScope}
                            </span>
                          </span>
                        )}
                      </div>
                      <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
                        {file.title}
                      </h4>
                      {file.notes && (
                        <p className="text-xs text-slate-600 dark:text-slate-300">
                          {file.notes}
                        </p>
                      )}
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular">
                        {file.fileName} · {file.uploadedAt}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setPreviewSharedFile(file)}
                        aria-label={`معاينة وطباعة ${file.title}`}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-blue-900 dark:bg-blue-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-blue-800 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>معاينة وطباعة</span>
                      </button>
                      <a
                        href={file.dataUrl}
                        download={file.fileName}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-teal-300 dark:border-teal-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-bold text-teal-800 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/40"
                      >
                        <Download className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>تحميل</span>
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                قائمة طلاب المدرسة ({filteredStudents.length})
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                مرتبة حسب الصف الدراسي ثم الفصل؛ اختر الصف والفصل أو ابحث عن طالب لتحديث التقدير أو الملاحظات.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="تصفية حسب الصف الدراسي"
                value={gradeFilter}
                onChange={(e) => {
                  const nextGrade = e.target.value;
                  setGradeFilter(nextGrade);
                  const nextClasses = extractClassroomOptions(students, nextGrade);
                  if (classFilter !== 'الكل' && !nextClasses.includes(classFilter)) {
                    setClassFilter('الكل');
                  }
                }}
                className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                <option value="الكل">جميع الصفوف</option>
                <option value="الصف الأول الثانوي">الصف الأول الثانوي</option>
                <option value="الصف الثاني الثانوي">الصف الثاني الثانوي</option>
                <option value="الصف الثالث الثانوي">الصف الثالث الثانوي</option>
              </select>
              <select
                aria-label="اختيار الفصل"
                value={activeClassFilter}
                onChange={(e) => setClassFilter(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                <option value="الكل">جميع الفصول ({classroomOptions.length})</option>
                {classroomOptions.map((cls) => (
                  <option key={cls} value={cls}>
                    {`فصل \u2066${cls}\u2069`}
                  </option>
                ))}
              </select>
              <div className="relative">
                <Search
                  className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  aria-label="بحث عن طالب"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="بحث بالاسم أو الكود أو الفصل..."
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 pr-9 pl-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => setWorkspaceMode('roster')}
              className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs sm:text-sm font-bold cursor-pointer transition-colors ${
                workspaceMode === 'roster'
                  ? 'border-blue-900 bg-blue-900 text-white dark:border-amber-500 dark:bg-amber-500 dark:text-slate-950'
                  : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
              }`}
            >
              <Users className="w-4 h-4" aria-hidden="true" />
              <span>قائمة الطلاب والتقييم العام</span>
            </button>
            <button
              type="button"
              onClick={() => setWorkspaceMode('exams')}
              className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs sm:text-sm font-bold cursor-pointer transition-colors ${
                workspaceMode === 'exams'
                  ? 'border-blue-900 bg-blue-900 text-white dark:border-amber-500 dark:bg-amber-500 dark:text-slate-950'
                  : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
              }`}
            >
              <ClipboardCheck className="w-4 h-4" aria-hidden="true" />
              <span>رصد الاختبارات الشهرية</span>
            </button>
            <button
              type="button"
              onClick={() => setWorkspaceMode('attendance')}
              className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs sm:text-sm font-bold cursor-pointer transition-colors ${
                workspaceMode === 'attendance'
                  ? 'border-teal-700 bg-teal-700 text-white dark:border-teal-500 dark:bg-teal-600'
                  : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
              }`}
            >
              <CalendarCheck className="w-4 h-4" aria-hidden="true" />
              <span>تسجيل الحضور والغياب اليومي</span>
            </button>
          </div>

          {workspaceMode === 'exams' || workspaceMode === 'attendance' ? (
            <TeacherClassroomTracker
              mode={workspaceMode}
              teacher={teacher}
              teacherPassword={activePassword}
              students={filteredStudents}
              gradeFilter={gradeFilter}
              classFilter={activeClassFilter}
              onStudentsUpdated={(nextStudents) => setStudents(nextStudents)}
            />
          ) : (
            <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
              <table className="w-full text-sm text-right border-collapse">
                <thead className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                  <tr>
                    <th className="py-3 px-4 font-bold">الكود</th>
                    <th className="py-3 px-4 font-bold">اسم الطالب</th>
                    <th className="py-3 px-4 font-bold">الصف الدراسي</th>
                    <th className="py-3 px-4 font-bold">الفصل</th>
                    <th className="py-3 px-4 font-bold">الشعبة</th>
                    <th className="py-3 px-4 font-bold">التقدير</th>
                    <th className="py-3 px-4 font-bold">الحضور</th>
                    <th className="py-3 px-4 font-bold">التفاصيل والتقييم</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800 bg-white dark:bg-slate-900">
                  {filteredStudents.length === 0 ? (
                    <tr>
                      <td
                        colSpan={8}
                        className="py-8 text-center text-slate-500 dark:text-slate-400"
                      >
                        لا توجد نتائج مطابقة للبحث.
                      </td>
                    </tr>
                  ) : (
                    filteredStudents.map((s) => (
                      <tr
                        key={s.code}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/50"
                      >
                        <td className="py-2.5 px-4 font-mono-tabular font-semibold text-blue-900 dark:text-blue-300">
                          {s.code}
                        </td>
                        <td className="py-2.5 px-4 font-bold text-slate-900 dark:text-white">
                          <button
                            type="button"
                            onClick={() => openStudentModal(s)}
                            className="text-right hover:underline text-blue-900 dark:text-blue-300 cursor-pointer"
                          >
                            {s.name}
                          </button>
                        </td>
                        <td className="py-2.5 px-4 text-slate-700 dark:text-slate-300">
                          {s.grade}
                        </td>
                        <td className="py-2.5 px-4 font-mono-tabular font-bold text-teal-800 dark:text-teal-300">
                          <span dir="ltr" className="inline-block">
                            {getStudentClassroom(s) || '-'}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-slate-700 dark:text-slate-300">
                          {s.track}
                        </td>
                        <td className="py-2.5 px-4 font-mono-tabular text-slate-800 dark:text-slate-200">
                          {s.score}
                        </td>
                        <td className="py-2.5 px-4 font-mono-tabular text-slate-800 dark:text-slate-200">
                          {s.attendance}
                        </td>
                        <td className="py-2.5 px-4">
                          <button
                            type="button"
                            onClick={() => openStudentModal(s)}
                            className="rounded border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-xs font-bold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            عرض / تقييم
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Printable Status Sheet Modal */}
        {showStatusModal && (
          <TeacherStatusModal
            teacher={teacher}
            schoolName={schoolName}
            schoolLogo={schoolLogo}
            onClose={() => setShowStatusModal(false)}
          />
        )}

        {/* Printable Salary Slip Modal */}
        {showSalaryModal && (
          <TeacherSalaryModal
            teacher={teacher}
            schoolName={schoolName}
            schoolLogo={schoolLogo}
            onClose={() => setShowSalaryModal(false)}
          />
        )}

        {/* Shared File Preview Modal */}
        {previewSharedFile && (
          <SharedFilePreviewModal
            file={previewSharedFile}
            schoolName={schoolName}
            schoolLogo={schoolLogo}
            onClose={() => setPreviewSharedFile(null)}
          />
        )}

        {/* Student Details & Evaluation Modal */}
        {selectedStudent && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`ملف الطالب ${selectedStudent.name}`}
            className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/70 p-4 overflow-y-auto"
          >
            <div className="w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 space-y-5 my-auto">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
                <div>
                  <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                    {selectedStudent.name}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    كود: <span className="font-mono-tabular">{selectedStudent.code}</span> ·{' '}
                    {selectedStudent.grade}
                    {getStudentClassroom(selectedStudent) && (
                      <>
                        {' · فصل '}
                        <span dir="ltr" className="inline-block font-mono-tabular">
                          {getStudentClassroom(selectedStudent)}
                        </span>
                      </>
                    )}{' '}
                    · {selectedStudent.track}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedStudent(null)}
                  aria-label="إغلاق نافذة الطالب"
                  className="rounded-lg border border-slate-300 dark:border-slate-700 p-1.5 text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              {selectedStudent.extraFields && (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {Object.entries(selectedStudent.extraFields).map(([k, v]) => (
                    <div
                      key={k}
                      className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 px-3 py-2"
                    >
                      <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                        {k}
                      </p>
                      <p className="text-xs font-bold text-slate-900 dark:text-white font-mono-tabular">
                        {k.includes('الفصل') ||
                        /^\d+\s*\/\s*\d+$/.test(String(v || '').trim()) ? (
                          <span dir="ltr" className="inline-block">
                            {v}
                          </span>
                        ) : (
                          v
                        )}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              {((selectedStudent.monthlyExams?.length || 0) > 0 ||
                (selectedStudent.dailyAttendance?.length || 0) > 0) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 p-3 space-y-1.5">
                    <p className="text-xs font-extrabold text-blue-900 dark:text-blue-300">
                      أحدث الاختبارات الشهرية ({selectedStudent.monthlyExams?.length || 0})
                    </p>
                    {selectedStudent.monthlyExams &&
                    selectedStudent.monthlyExams.length > 0 ? (
                      <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-200">
                        {selectedStudent.monthlyExams.slice(0, 4).map((ex) => (
                          <li
                            key={ex.id}
                            className="flex items-center justify-between gap-2"
                          >
                            <span>
                              {ex.month} · {ex.subject}
                            </span>
                            <span
                              dir="ltr"
                              className="font-mono-tabular font-bold text-teal-700 dark:text-teal-400"
                            >
                              {ex.score} / {ex.maxScore}
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-[11px] text-slate-500">لا توجد درجات مسجلة بعد.</p>
                    )}
                  </div>

                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 p-3 space-y-1.5">
                    <p className="text-xs font-extrabold text-teal-800 dark:text-teal-300">
                      سجل الحضور الأخير ({selectedStudent.dailyAttendance?.length || 0} يوم)
                    </p>
                    {selectedStudent.dailyAttendance &&
                    selectedStudent.dailyAttendance.length > 0 ? (
                      <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-200">
                        {selectedStudent.dailyAttendance.slice(0, 4).map((att) => (
                          <li
                            key={att.date}
                            className="flex items-center justify-between gap-2"
                          >
                            <span className="font-mono-tabular">{att.date}</span>
                            <span className="font-bold">{att.status}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-[11px] text-slate-500">لا يوجد حضور يومي مسجل بعد.</p>
                    )}
                  </div>
                </div>
              )}

              <form
                onSubmit={handleSaveStudentEvaluation}
                className="space-y-3 pt-3 border-t border-slate-200 dark:border-slate-800"
              >
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                  تحديث التقدير والملاحظات التربوية للطالب
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label
                      htmlFor="eval-score"
                      className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      التقدير / الدرجات
                    </label>
                    <input
                      id="eval-score"
                      type="text"
                      value={editScore}
                      onChange={(e) => setEditScore(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white px-3 py-2 text-sm font-mono-tabular"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="eval-notes"
                      className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      ملاحظات المعلم
                    </label>
                    <input
                      id="eval-notes"
                      type="text"
                      value={editNotes}
                      onChange={(e) => setEditNotes(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white px-3 py-2 text-sm"
                    />
                  </div>
                </div>
                {evalMessage && (
                  <p className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
                    {evalMessage}
                  </p>
                )}
                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    disabled={savingStudentEval}
                    className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-bold text-white hover:bg-teal-600 cursor-pointer"
                  >
                    {savingStudentEval ? 'جاري الحفظ...' : 'حفظ التقييم والملاحظات'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedStudent(null)}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    إغلاق
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="max-w-lg mx-auto overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95">
      <div className="aspect-[16/7] w-full overflow-hidden bg-slate-100 dark:bg-slate-800">
        <SchoolImage
          src={SCHOOL_IMAGES.roboticsLab}
          alt="بوابة دخول المعلمين"
          className="h-full w-full object-cover"
        />
      </div>

      <div className="p-6 md:p-8 space-y-5">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">
            بوابة دخول المعلمين
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
            أدخل كود المعلم والرقم القومي وكلمة السر الخاصة بك لعرض بياناتك وصحيفة الحالة ومفردات المرتب.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="teacher-code"
              className="block text-sm font-bold text-slate-800 dark:text-slate-200 mb-1.5"
            >
              كود المعلم
            </label>
            <input
              id="teacher-code"
              type="text"
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="مثال: T201"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white px-3.5 py-2.5 text-sm font-mono-tabular focus:border-teal-600 dark:focus:border-amber-400 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="teacher-nid"
              className="block text-sm font-bold text-slate-800 dark:text-slate-200 mb-1.5"
            >
              الرقم القومي للمعلم
            </label>
            <input
              id="teacher-nid"
              type="text"
              required
              value={nid}
              onChange={(e) => setNid(e.target.value)}
              placeholder="أدخل الرقم القومي"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white px-3.5 py-2.5 text-sm font-mono-tabular focus:border-teal-600 dark:focus:border-amber-400 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="teacher-password"
              className="block text-sm font-bold text-slate-800 dark:text-slate-200 mb-1.5"
            >
              كلمة السر الخاصة
            </label>
            <input
              id="teacher-password"
              type="password"
              required
              minLength={4}
              value={passwordInput}
              onChange={(e) => setPasswordInput(e.target.value)}
              placeholder="أدخل كلمة السر الخاصة بك"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white px-3.5 py-2.5 text-sm focus:border-teal-600 dark:focus:border-amber-400 focus:outline-none"
            />
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              لأول مرة فقط: أدخل كلمة سر جديدة (4 أحرف فأكثر) ليتم حفظها لحسابك تلقائياً.
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/60 px-4 py-3 text-sm font-medium text-red-800 dark:text-red-300"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-teal-700 dark:bg-teal-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-teal-600 dark:hover:bg-teal-500 disabled:opacity-60 transition-colors cursor-pointer"
          >
            {loading ? 'جاري التحقق...' : 'دخول المعلم'}
          </button>
        </form>

        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 p-3.5 text-xs text-slate-600 dark:text-slate-300">
          <strong>بيانات تجريبية سريعة:</strong> كود{' '}
          <span className="font-mono-tabular font-bold">T201</span> · الرقم القومي{' '}
          <span className="font-mono-tabular font-bold">28505121234567</span> (عيّن كلمة سر في الخانة الثالثة عند أول دخول)
        </div>
      </div>
    </div>
  );
}
