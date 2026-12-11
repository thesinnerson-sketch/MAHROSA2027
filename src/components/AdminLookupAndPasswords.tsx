import { FormEvent, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  FileText,
  KeyRound,
  Printer,
  Search,
  XCircle,
} from 'lucide-react';
import { AdminStatePayload, StudentRecord, TeacherRecord } from '../types/school';
import {
  StudentEnrollmentModal,
  StudentGradesAndAttendanceModal,
  TeacherSalaryModal,
  TeacherStatusModal,
} from './PrintableDocuments';

interface AdminLookupAndPasswordsProps {
  adminState: AdminStatePayload;
  token: string;
  onSync: (nextAdmin: AdminStatePayload, nextPublic: any) => void;
  onFeedback: (msg: { type: 'success' | 'error'; text: string } | null) => void;
}

export function AdminLookupAndPasswords({
  adminState,
  token,
  onSync,
  onFeedback,
}: AdminLookupAndPasswordsProps) {
  const [lookupQuery, setLookupQuery] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupResult, setLookupResult] = useState<{
    students: StudentRecord[];
    teachers: TeacherRecord[];
    searched: boolean;
  }>({ students: [], teachers: [], searched: false });

  const [printStudent, setPrintStudent] = useState<StudentRecord | null>(null);
  const [printStudentGrades, setPrintStudentGrades] =
    useState<StudentRecord | null>(null);
  const [statusTeacher, setStatusTeacher] = useState<TeacherRecord | null>(null);
  const [salaryTeacher, setSalaryTeacher] = useState<TeacherRecord | null>(null);
  const [directoryQuery, setDirectoryQuery] = useState('');

  async function handleLookup(e: FormEvent) {
    e.preventDefault();
    const q = lookupQuery.trim();
    if (!q) return;
    setLookupLoading(true);
    onFeedback(null);
    try {
      const res = await fetch('/api/admin/lookup', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ query: q }),
      });
      const payload = await res.json();
      if (!res.ok) {
        onFeedback({ type: 'error', text: payload.error || 'تعذر تنفيذ الاستعلام.' });
        return;
      }
      setLookupResult({
        students: payload.students || [],
        teachers: payload.teachers || [],
        searched: true,
      });
    } catch {
      onFeedback({ type: 'error', text: 'حدث خطأ في الاتصال بالخادم.' });
    } finally {
      setLookupLoading(false);
    }
  }

  async function handlePasswordApproval(
    kind: 'student' | 'teacher',
    code: string,
    approve: boolean
  ) {
    onFeedback(null);
    try {
      const res = await fetch('/api/admin/approve-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ kind, code, approve }),
      });
      const payload = await res.json();
      if (!res.ok) {
        onFeedback({ type: 'error', text: payload.error || 'تعذر تنفيذ الإجراء.' });
        return;
      }
      onSync(payload.adminState, payload.publicState);
      onFeedback({
        type: 'success',
        text: approve
          ? 'تمت الموافقة وتحديث كلمة السر بنجاح.'
          : 'تم رفض طلب تغيير كلمة السر وإبقاؤها كما هي.',
      });
    } catch {
      onFeedback({ type: 'error', text: 'تعذر تنفيذ الطلب.' });
    }
  }

  const pendingStudents = adminState.students.filter((s) => s.pendingPasswordChange);
  const pendingTeachers = adminState.teachers.filter((t) => t.pendingPasswordChange);
  const dq = directoryQuery.trim().toLowerCase();
  const filteredTeachersDir = adminState.teachers.filter(
    (t) =>
      !dq ||
      t.name.toLowerCase().includes(dq) ||
      t.code.toLowerCase().includes(dq) ||
      t.nid.includes(dq)
  );
  const filteredStudentsDir = adminState.students.filter(
    (s) =>
      !dq ||
      s.name.toLowerCase().includes(dq) ||
      s.code.toLowerCase().includes(dq) ||
      s.nid.includes(dq)
  );

  return (
    <div className="space-y-8">
      {/* 1. Unified Person Lookup by Code or National ID */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-5 space-y-4">
        <div>
          <h3 className="text-lg font-bold text-slate-900 dark:text-white">
            الاستعلام الإداري الشامل (طالب أو معلم)
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
            أدخل الكود أو الرقم القومي لعرض جميع البيانات المسجلة، كلمة السر، وخيارات الطباعة الرسمية.
          </p>
        </div>

        <form onSubmit={handleLookup} className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search
              className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              id="admin-lookup-input"
              type="text"
              required
              value={lookupQuery}
              onChange={(e) => setLookupQuery(e.target.value)}
              placeholder="أدخل الكود (مثال: 1001 أو T201) أو الرقم القومي (14 رقم)..."
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white pr-9 pl-3 py-2.5 text-sm font-mono-tabular focus:border-blue-600 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={lookupLoading}
            className="rounded-lg bg-blue-900 dark:bg-amber-500 px-5 py-2.5 text-sm font-bold text-white dark:text-slate-950 hover:bg-blue-800 dark:hover:bg-amber-400 cursor-pointer shrink-0"
          >
            {lookupLoading ? 'جاري البحث...' : 'استعلام فوري'}
          </button>
        </form>

        {lookupResult.searched &&
          lookupResult.students.length === 0 &&
          lookupResult.teachers.length === 0 && (
            <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 text-sm text-slate-600 dark:text-slate-300">
              لم يتم العثور على طالب أو معلم مطابق لهذا الكود أو الرقم القومي.
            </div>
          )}

        {/* Matched Teachers */}
        {lookupResult.teachers.map((teacher) => (
          <div
            key={`lookup-tr-${teacher.code}`}
            className="rounded-xl border border-teal-200 dark:border-teal-800 bg-white dark:bg-slate-900 p-5 space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <span className="text-xs font-extrabold text-teal-700 dark:text-teal-400">
                  نتيجة الاستعلام · معلم
                </span>
                <h4 className="text-lg font-extrabold text-slate-900 dark:text-white">
                  {teacher.name}
                </h4>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  كود: <span className="font-mono-tabular font-bold">{teacher.code}</span> · الرقم القومي:{' '}
                  <span className="font-mono-tabular font-bold">{teacher.nid}</span> · كلمة السر:{' '}
                  <span className="font-mono-tabular font-bold text-amber-700 dark:text-amber-400">
                    {teacher.password || 'لم تُعيّن بعد'}
                  </span>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setStatusTeacher(teacher)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-900 dark:bg-blue-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-blue-800 cursor-pointer"
                >
                  <FileText className="w-4 h-4" aria-hidden="true" />
                  <span>عرض صحيفة الحالة</span>
                  {teacher.statusSheetDoc && (
                    <span className="rounded bg-white/20 px-1.5 py-0.5 text-[10px]">
                      مرفوع
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setSalaryTeacher(teacher)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 dark:bg-teal-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-teal-600 cursor-pointer"
                >
                  <Printer className="w-4 h-4" aria-hidden="true" />
                  <span>طباعة مفردات المرتب</span>
                  {teacher.salarySlipDoc && (
                    <span className="rounded bg-white/20 px-1.5 py-0.5 text-[10px]">
                      مرفوع
                    </span>
                  )}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {Object.entries(teacher.extraFields || {}).map(([k, v]) => (
                <div
                  key={k}
                  className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 px-3 py-2"
                >
                  <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                    {k}
                  </p>
                  <p className="text-xs font-bold text-slate-900 dark:text-slate-100 font-mono-tabular">
                    {v}
                  </p>
                </div>
              ))}
            </div>
          </div>
        ))}

        {/* Matched Students */}
        {lookupResult.students.map((student) => (
          <div
            key={`lookup-st-${student.code}`}
            className="rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-slate-900 p-5 space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <span className="text-xs font-extrabold text-blue-800 dark:text-blue-400">
                  نتيجة الاستعلام · طالب
                </span>
                <h4 className="text-lg font-extrabold text-slate-900 dark:text-white">
                  {student.name}
                </h4>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  كود: <span className="font-mono-tabular font-bold">{student.code}</span> · الرقم القومي:{' '}
                  <span className="font-mono-tabular font-bold">{student.nid}</span> · كلمة السر:{' '}
                  <span className="font-mono-tabular font-bold text-amber-700 dark:text-amber-400">
                    {student.password || 'لم تُعيّن بعد'}
                  </span>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 self-start">
                <button
                  type="button"
                  onClick={() => setPrintStudent(student)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-900 dark:bg-blue-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-blue-800 cursor-pointer"
                >
                  <Printer className="w-4 h-4" aria-hidden="true" />
                  <span>طباعة بيان قيد الطالب</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPrintStudentGrades(student)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 dark:bg-teal-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-teal-600 cursor-pointer"
                >
                  <ClipboardCheck className="w-4 h-4" aria-hidden="true" />
                  <span>بيان الدرجات والحضور</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {Object.entries(student.extraFields || {}).map(([k, v]) => (
                <div
                  key={k}
                  className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 px-3 py-2"
                >
                  <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                    {k}
                  </p>
                  <p className="text-xs font-bold text-slate-900 dark:text-slate-100 font-mono-tabular">
                    {v}
                  </p>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* 2. Pending Password Change Requests */}
      <div className="rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/40 dark:bg-amber-950/20 p-5 space-y-4">
        <div className="flex items-center gap-2">
          <KeyRound className="w-4 h-4 text-amber-700 dark:text-amber-400" aria-hidden="true" />
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            طلبات تغيير كلمة السر المعلقة ({pendingStudents.length + pendingTeachers.length})
          </h3>
        </div>

        {pendingStudents.length === 0 && pendingTeachers.length === 0 ? (
          <p className="text-xs text-slate-600 dark:text-slate-300">
            لا توجد طلبات تغيير كلمة سر معلقة حالياً.
          </p>
        ) : (
          <div className="space-y-2.5">
            {pendingStudents.map((s) => (
              <div
                key={`req-st-${s.code}`}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3.5 text-xs"
              >
                <div>
                  <p className="font-bold text-slate-900 dark:text-white">
                    طالب: {s.name} ({s.code})
                  </p>
                  <p className="text-slate-600 dark:text-slate-300 mt-0.5">
                    كلمة السر الحالية:{' '}
                    <span className="font-mono-tabular font-bold">{s.password || '-'}</span> ·
                    المطلوبة:{' '}
                    <span className="font-mono-tabular font-bold text-amber-700 dark:text-amber-400">
                      {s.pendingPasswordChange?.requestedPassword}
                    </span>{' '}
                    · {s.pendingPasswordChange?.requestedAt}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handlePasswordApproval('student', s.code, true)}
                    className="inline-flex items-center gap-1 rounded bg-emerald-700 px-3 py-1.5 font-bold text-white hover:bg-emerald-600 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>موافقة وتغيير</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePasswordApproval('student', s.code, false)}
                    className="inline-flex items-center gap-1 rounded border border-red-300 dark:border-red-800 px-3 py-1.5 font-bold text-red-700 dark:text-red-300 cursor-pointer"
                  >
                    <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>رفض</span>
                  </button>
                </div>
              </div>
            ))}

            {pendingTeachers.map((t) => (
              <div
                key={`req-tr-${t.code}`}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3.5 text-xs"
              >
                <div>
                  <p className="font-bold text-slate-900 dark:text-white">
                    معلم: {t.name} ({t.code})
                  </p>
                  <p className="text-slate-600 dark:text-slate-300 mt-0.5">
                    كلمة السر الحالية:{' '}
                    <span className="font-mono-tabular font-bold">{t.password || '-'}</span> ·
                    المطلوبة:{' '}
                    <span className="font-mono-tabular font-bold text-amber-700 dark:text-amber-400">
                      {t.pendingPasswordChange?.requestedPassword}
                    </span>{' '}
                    · {t.pendingPasswordChange?.requestedAt}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handlePasswordApproval('teacher', t.code, true)}
                    className="inline-flex items-center gap-1 rounded bg-emerald-700 px-3 py-1.5 font-bold text-white hover:bg-emerald-600 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>موافقة وتغيير</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePasswordApproval('teacher', t.code, false)}
                    className="inline-flex items-center gap-1 rounded border border-red-300 dark:border-red-800 px-3 py-1.5 font-bold text-red-700 dark:text-red-300 cursor-pointer"
                  >
                    <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>رفض</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 3. Admin-only Passwords Directory */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            كلمات سر الطلاب والمعلمين (مرئية لمسؤول الموقع فقط)
          </h3>
          <input
            type="text"
            aria-label="تصفية سجل كلمات السر"
            value={directoryQuery}
            onChange={(e) => setDirectoryQuery(e.target.value)}
            placeholder="تصفية بالاسم أو الكود أو القومي..."
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white px-3 py-1.5 text-xs w-64"
          />
        </div>
        <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
          <table className="w-full text-xs text-right border-collapse">
            <thead className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
              <tr>
                <th className="py-2.5 px-3 font-bold">الصفة</th>
                <th className="py-2.5 px-3 font-bold">الكود</th>
                <th className="py-2.5 px-3 font-bold">الاسم</th>
                <th className="py-2.5 px-3 font-bold">الرقم القومي</th>
                <th className="py-2.5 px-3 font-bold">كلمة السر المسجلة</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {filteredTeachersDir.map((t) => (
                <tr key={`pwd-tr-${t.code}`}>
                  <td className="py-2 px-3 font-bold text-teal-700 dark:text-teal-400">
                    معلم
                  </td>
                  <td className="py-2 px-3 font-mono-tabular">{t.code}</td>
                  <td className="py-2 px-3 font-medium text-slate-900 dark:text-white">
                    {t.name}
                  </td>
                  <td className="py-2 px-3 font-mono-tabular">{t.nid}</td>
                  <td className="py-2 px-3 font-mono-tabular font-bold text-amber-700 dark:text-amber-400">
                    {t.password || 'لم تُعيّن (أول دخول)'}
                  </td>
                </tr>
              ))}
              {filteredStudentsDir.map((s) => (
                <tr key={`pwd-st-${s.code}`}>
                  <td className="py-2 px-3 font-bold text-blue-800 dark:text-blue-400">
                    طالب
                  </td>
                  <td className="py-2 px-3 font-mono-tabular">{s.code}</td>
                  <td className="py-2 px-3 font-medium text-slate-900 dark:text-white">
                    {s.name}
                  </td>
                  <td className="py-2 px-3 font-mono-tabular">{s.nid}</td>
                  <td className="py-2 px-3 font-mono-tabular font-bold text-amber-700 dark:text-amber-400">
                    {s.password || 'لم تُعيّن (أول دخول)'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Print Preview Modals triggered from Admin Lookup */}
      {printStudent && (
        <StudentEnrollmentModal
          student={printStudent}
          schoolName={adminState.schoolName}
          schoolLogo={adminState.logo}
          onClose={() => setPrintStudent(null)}
        />
      )}
      {printStudentGrades && (
        <StudentGradesAndAttendanceModal
          student={printStudentGrades}
          schoolName={adminState.schoolName}
          schoolLogo={adminState.logo}
          onClose={() => setPrintStudentGrades(null)}
        />
      )}
      {statusTeacher && (
        <TeacherStatusModal
          teacher={statusTeacher}
          schoolName={adminState.schoolName}
          schoolLogo={adminState.logo}
          onClose={() => setStatusTeacher(null)}
        />
      )}
      {salaryTeacher && (
        <TeacherSalaryModal
          teacher={salaryTeacher}
          schoolName={adminState.schoolName}
          schoolLogo={adminState.logo}
          onClose={() => setSalaryTeacher(null)}
        />
      )}
    </div>
  );
}
