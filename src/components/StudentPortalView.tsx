import { FormEvent, useState } from 'react';
import {
  Calendar,
  CalendarCheck,
  ClipboardCheck,
  FileSpreadsheet,
  KeyRound,
  LogOut,
  Printer,
  UserCheck,
} from 'lucide-react';
import { SCHOOL_IMAGES } from '../data/seedData';
import { GradeSchedule, StudentRecord } from '../types/school';
import { computeAttendanceSummary } from '../utils/schoolLogic';
import {
  StudentEnrollmentModal,
  StudentGradesAndAttendanceModal,
} from './PrintableDocuments';
import { SchoolImage } from './SchoolImage';

interface StudentPortalViewProps {
  schoolName: string;
  schoolLogo: string;
  schedules: GradeSchedule[];
}

export function StudentPortalView({
  schoolName,
  schoolLogo,
  schedules,
}: StudentPortalViewProps) {
  const [code, setCode] = useState('');
  const [nid, setNid] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [setupNotice, setSetupNotice] = useState('');
  const [student, setStudent] = useState<StudentRecord | null>(null);
  const [activePassword, setActivePassword] = useState('');

  // Print Modals
  const [showEnrollmentDoc, setShowEnrollmentDoc] = useState(false);
  const [showGradesReportModal, setShowGradesReportModal] = useState(false);
  const [examMonthFilter, setExamMonthFilter] = useState('الكل');

  // Change Password Request Form
  const [showChangePass, setShowChangePass] = useState(false);
  const [requestedNewPass, setRequestedNewPass] = useState('');
  const [passChangeStatus, setPassChangeStatus] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [requestingPass, setRequestingPass] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setSetupNotice('');
    setLoading(true);

    try {
      const res = await fetch('/api/student/login', {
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
        setError(payload.error || 'تعذر التحقق من بيانات الطالب.');
        return;
      }
      setStudent(payload.student);
      setActivePassword(passwordInput.trim());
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
    if (!student) return;
    setPassChangeStatus(null);
    setRequestingPass(true);
    try {
      const res = await fetch('/api/student/request-password-change', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: student.code,
          nid: student.nid,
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
      setStudent({
        ...student,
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

  function handleLogout() {
    setStudent(null);
    setActivePassword('');
    setCode('');
    setNid('');
    setPasswordInput('');
    setError('');
    setSetupNotice('');
    setShowChangePass(false);
    setPassChangeStatus(null);
    setShowEnrollmentDoc(false);
    setShowGradesReportModal(false);
    setExamMonthFilter('الكل');
  }

  if (student) {
    const extraEntries = Object.entries(
      student.extraFields && Object.keys(student.extraFields).length > 0
        ? student.extraFields
        : {
            'كود الطالب': student.code,
            'الرقم القومي': student.nid,
            'الاسم': student.name,
            'الصف الدراسي': student.grade,
            'الشعبة': student.track,
            'التقدير / الدرجات': student.score,
            'نسبة الحضور': student.attendance,
            ...(student.notes ? { 'ملاحظات': student.notes } : {}),
          }
    );
    const gradeSchedule = schedules.find((s) => s.grade === student.grade);

    return (
      <div className="space-y-6">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 p-6 md:p-8 space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
            <div>
              <p className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-400 mb-1">
                <UserCheck className="w-4 h-4" aria-hidden="true" />
                <span>بيانات الطالب موثقة من ملف المدرسة</span>
              </p>
              <h2 className="text-2xl font-extrabold text-slate-900 dark:text-white">
                {student.name}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 mt-0.5">
                <span className="font-mono-tabular">الرقم القومي: {student.nid}</span>
                <span className="mx-2" aria-hidden="true">·</span>
                <span>الشعبة: {student.track}</span>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowEnrollmentDoc(true)}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-900 dark:bg-blue-700 px-4 py-2 text-xs font-bold text-white hover:bg-blue-800 dark:hover:bg-blue-600 cursor-pointer"
              >
                <Printer className="w-4 h-4" aria-hidden="true" />
                <span>طباعة بيان قيد الطالب</span>
              </button>
              <button
                type="button"
                onClick={() => setShowGradesReportModal(true)}
                className="inline-flex items-center gap-2 rounded-lg bg-teal-700 dark:bg-teal-600 px-4 py-2 text-xs font-bold text-white hover:bg-teal-600 dark:hover:bg-teal-500 cursor-pointer"
              >
                <ClipboardCheck className="w-4 h-4" aria-hidden="true" />
                <span>طباعة بيان الدرجات والحضور</span>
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

          {student.pendingPasswordChange && (
            <div
              role="status"
              className="rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-4 py-3 text-xs font-bold text-amber-900 dark:text-amber-200"
            >
              لديك طلب معلق لتغيير كلمة السر بتاريخ{' '}
              <span className="font-mono-tabular">
                {student.pendingPasswordChange.requestedAt}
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
                    htmlFor="student-new-pass"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    كلمة السر الجديدة المطلوبة (4 أحرف على الأقل)
                  </label>
                  <input
                    id="student-new-pass"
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

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/70 p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">كود الطالب</p>
              <p className="text-xl font-bold text-blue-900 dark:text-blue-300 font-mono-tabular">
                {student.code}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/70 p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">الصف الدراسي</p>
              <p className="text-base font-bold text-slate-900 dark:text-white">
                {student.grade}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/70 p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">
                التقدير / الدرجات
              </p>
              <p className="text-xl font-bold text-teal-700 dark:text-teal-400 font-mono-tabular">
                {student.score || '-'}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/70 p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">نسبة الحضور</p>
              <p className="text-xl font-bold text-blue-900 dark:text-blue-300 font-mono-tabular">
                {student.attendance || '-'}
              </p>
            </div>
          </div>

          <div className="rounded-lg border border-blue-200 dark:border-blue-900/60 bg-blue-50/70 dark:bg-blue-950/40 p-4 text-sm text-slate-800 dark:text-slate-200">
            <strong className="text-blue-950 dark:text-blue-300">ملاحظات شؤون الطلبة: </strong>
            <span>{student.notes || 'لا توجد ملاحظات إضافية.'}</span>
          </div>

          {/* Monthly Exam Scores Section */}
          {(() => {
            const monthlyExams = student.monthlyExams || [];
            const examMonths = Array.from(
              new Set(monthlyExams.map((e) => e.month))
            );
            const activeMonthFilter =
              examMonthFilter === 'الكل' || examMonths.includes(examMonthFilter)
                ? examMonthFilter
                : 'الكل';
            const visibleExams = monthlyExams.filter(
              (e) =>
                activeMonthFilter === 'الكل' || e.month === activeMonthFilter
            );
            const attendanceLog = student.dailyAttendance || [];
            const attendanceStats = computeAttendanceSummary(
              attendanceLog,
              student.attendance
            );

            return (
              <div className="space-y-6 pt-2 border-t border-slate-200 dark:border-slate-800">
                <div className="space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <ClipboardCheck
                        className="w-4 h-4 text-blue-900 dark:text-amber-400"
                        aria-hidden="true"
                      />
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">
                        نتائج الاختبارات الشهرية ({visibleExams.length})
                      </h3>
                    </div>

                    {examMonths.length > 0 && (
                      <select
                        aria-label="تصفية الاختبارات الشهرية حسب الشهر"
                        value={activeMonthFilter}
                        onChange={(e) => setExamMonthFilter(e.target.value)}
                        className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 px-3 py-1.5 text-xs"
                      >
                        <option value="الكل">جميع الشهور ({monthlyExams.length})</option>
                        {examMonths.map((m) => (
                          <option key={m} value={m}>
                            شهر {m}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  {visibleExams.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 px-4 py-4 text-xs text-slate-500 dark:text-slate-400 text-center">
                      لم يتم رصد درجات اختبارات شهرية من المعلمين حتى الآن.
                    </div>
                  ) : (
                    <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                      <table className="w-full text-xs sm:text-sm text-right border-collapse">
                        <thead className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                          <tr>
                            <th className="py-2.5 px-3 font-bold">الشهر</th>
                            <th className="py-2.5 px-3 font-bold">المادة</th>
                            <th className="py-2.5 px-3 font-bold">الدرجة</th>
                            <th className="py-2.5 px-3 font-bold">النسبة</th>
                            <th className="py-2.5 px-3 font-bold">ملاحظات المعلم</th>
                            <th className="py-2.5 px-3 font-bold">المعلم وتاريخ الرصد</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 dark:divide-slate-800 bg-white dark:bg-slate-900">
                          {visibleExams.map((ex) => {
                            const pct =
                              ex.maxScore > 0
                                ? Math.round((ex.score / ex.maxScore) * 100)
                                : 0;
                            return (
                              <tr key={ex.id}>
                                <td className="py-2.5 px-3 font-bold text-blue-900 dark:text-blue-300">
                                  {ex.month}
                                </td>
                                <td className="py-2.5 px-3 font-bold text-slate-900 dark:text-white">
                                  {ex.subject}
                                </td>
                                <td className="py-2.5 px-3 font-mono-tabular font-extrabold text-teal-700 dark:text-teal-400">
                                  <span dir="ltr" className="inline-block">
                                    {ex.score} / {ex.maxScore}
                                  </span>
                                </td>
                                <td className="py-2.5 px-3 font-mono-tabular text-slate-700 dark:text-slate-300">
                                  {pct}%
                                </td>
                                <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300">
                                  {ex.notes || '-'}
                                </td>
                                <td className="py-2.5 px-3 text-xs text-slate-500 dark:text-slate-400">
                                  {ex.teacherName} ·{' '}
                                  <span className="font-mono-tabular">
                                    {ex.recordedAt}
                                  </span>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Daily Attendance Log & Summary */}
                <div className="space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <CalendarCheck
                        className="w-4 h-4 text-teal-700 dark:text-teal-400"
                        aria-hidden="true"
                      />
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">
                        سجل الحضور والغياب اليومي ({attendanceStats.totalDays} يوم)
                      </h3>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                      <span className="rounded border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 px-2 py-0.5 text-emerald-800 dark:text-emerald-300">
                        حضور: <span className="font-mono-tabular">{attendanceStats.presentDays}</span>
                      </span>
                      <span className="rounded border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/50 px-2 py-0.5 text-amber-800 dark:text-amber-300">
                        تأخير: <span className="font-mono-tabular">{attendanceStats.lateDays}</span>
                      </span>
                      <span className="rounded border border-sky-300 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/50 px-2 py-0.5 text-sky-800 dark:text-sky-300">
                        بعذر: <span className="font-mono-tabular">{attendanceStats.excusedDays}</span>
                      </span>
                      <span className="rounded border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/50 px-2 py-0.5 text-red-800 dark:text-red-300">
                        غياب: <span className="font-mono-tabular">{attendanceStats.absentDays}</span>
                      </span>
                    </div>
                  </div>

                  {attendanceLog.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 px-4 py-4 text-xs text-slate-500 dark:text-slate-400 text-center">
                      لم يتم تسجيل أيام حضور يومي للطالب حتى الآن.
                    </div>
                  ) : (
                    <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                      <table className="w-full text-xs sm:text-sm text-right border-collapse">
                        <thead className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                          <tr>
                            <th className="py-2.5 px-3 font-bold">التاريخ</th>
                            <th className="py-2.5 px-3 font-bold">حالة الحضور</th>
                            <th className="py-2.5 px-3 font-bold">ملاحظات</th>
                            <th className="py-2.5 px-3 font-bold">سُجل بواسطة</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 dark:divide-slate-800 bg-white dark:bg-slate-900">
                          {attendanceLog.map((att) => {
                            const statusStyle =
                              att.status === 'حاضر'
                                ? 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300'
                                : att.status === 'غائب'
                                ? 'bg-red-100 dark:bg-red-950/70 text-red-800 dark:text-red-300'
                                : att.status === 'متأخر'
                                ? 'bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300'
                                : 'bg-sky-100 dark:bg-sky-950/70 text-sky-800 dark:text-sky-300';
                            return (
                              <tr key={att.date}>
                                <td className="py-2 px-3 font-mono-tabular font-bold text-slate-900 dark:text-white">
                                  {att.date}
                                </td>
                                <td className="py-2 px-3">
                                  <span
                                    className={`inline-block rounded px-2 py-0.5 text-xs font-bold ${statusStyle}`}
                                  >
                                    {att.status}
                                  </span>
                                </td>
                                <td className="py-2 px-3 text-slate-700 dark:text-slate-300">
                                  {att.notes || '-'}
                                </td>
                                <td className="py-2 px-3 text-xs text-slate-500 dark:text-slate-400">
                                  {att.recordedBy}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            );
          })()}

          {/* Complete Excel Record Display */}
          <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <FileSpreadsheet
                className="w-4 h-4 text-teal-700 dark:text-teal-400"
                aria-hidden="true"
              />
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                جميع البيانات المسجلة من ملف الإكسيل ({extraEntries.length} حقل)
              </h3>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {extraEntries.map(([fieldKey, fieldValue]) => (
                <div
                  key={fieldKey}
                  className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 px-4 py-3"
                >
                  <p className="text-xs font-bold text-slate-500 dark:text-slate-400 mb-0.5">
                    {fieldKey}
                  </p>
                  <p className="text-sm font-bold text-slate-900 dark:text-slate-100 font-mono-tabular break-words">
                    {fieldKey.includes('الفصل') ||
                    /^\d+\s*\/\s*\d+$/.test(String(fieldValue || '').trim()) ? (
                      <span dir="ltr" className="inline-block">
                        {fieldValue || '-'}
                      </span>
                    ) : (
                      fieldValue || '-'
                    )}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Class & Exam Schedules for Student's Grade */}
          {gradeSchedule && (
            <div className="space-y-4 pt-4 border-t border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Calendar
                  className="w-4 h-4 text-blue-900 dark:text-amber-400"
                  aria-hidden="true"
                />
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  الجداول الدراسية وجداول الامتحانات ({student.grade})
                </h3>
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                  <div className="bg-slate-100 dark:bg-slate-800 px-4 py-2.5 text-xs font-bold text-slate-900 dark:text-white">
                    {gradeSchedule.classScheduleTitle}
                  </div>
                  <table className="w-full text-xs text-right border-collapse">
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      {gradeSchedule.classScheduleRows.map((row) => (
                        <tr key={row.id}>
                          <td className="px-3 py-2 font-bold text-blue-900 dark:text-blue-300 whitespace-nowrap">
                            {row.dayOrDate}
                          </td>
                          <td className="px-3 py-2 text-slate-800 dark:text-slate-200">
                            {row.subject}
                          </td>
                          <td className="px-3 py-2 font-mono-tabular text-slate-600 dark:text-slate-400 whitespace-nowrap">
                            {row.time}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                  <div className="bg-slate-100 dark:bg-slate-800 px-4 py-2.5 text-xs font-bold text-slate-900 dark:text-white">
                    {gradeSchedule.examScheduleTitle}
                  </div>
                  <table className="w-full text-xs text-right border-collapse">
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      {gradeSchedule.examScheduleRows.map((row) => (
                        <tr key={row.id}>
                          <td className="px-3 py-2 font-bold text-teal-700 dark:text-teal-400 whitespace-nowrap">
                            {row.dayOrDate}
                          </td>
                          <td className="px-3 py-2 text-slate-800 dark:text-slate-200">
                            {row.subject}
                          </td>
                          <td className="px-3 py-2 font-mono-tabular text-slate-600 dark:text-slate-400 whitespace-nowrap">
                            {row.time}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>

        {showEnrollmentDoc && (
          <StudentEnrollmentModal
            student={student}
            schoolName={schoolName}
            schoolLogo={schoolLogo}
            onClose={() => setShowEnrollmentDoc(false)}
          />
        )}

        {showGradesReportModal && (
          <StudentGradesAndAttendanceModal
            student={student}
            schoolName={schoolName}
            schoolLogo={schoolLogo}
            onClose={() => setShowGradesReportModal(false)}
          />
        )}
      </div>
    );
  }

  return (
    <div className="max-w-lg mx-auto overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95">
      <div className="aspect-[16/7] w-full overflow-hidden bg-slate-100 dark:bg-slate-800">
        <SchoolImage
          src={SCHOOL_IMAGES.classroom}
          alt="بوابة دخول الطلاب"
          className="h-full w-full object-cover"
        />
      </div>

      <div className="p-6 md:p-8 space-y-5">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">
            بوابة دخول الطلاب
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
            أدخل كود الطالب والرقم القومي وكلمة السر الخاصة بك لعرض جميع بياناتك وطباعة بيان القيد.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="student-code"
              className="block text-sm font-bold text-slate-800 dark:text-slate-200 mb-1.5"
            >
              كود الطالب
            </label>
            <input
              id="student-code"
              type="text"
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="مثال: 1001"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white px-3.5 py-2.5 text-sm font-mono-tabular focus:border-blue-600 dark:focus:border-amber-400 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="student-nid"
              className="block text-sm font-bold text-slate-800 dark:text-slate-200 mb-1.5"
            >
              الرقم القومي (14 رقم)
            </label>
            <input
              id="student-nid"
              type="text"
              required
              value={nid}
              onChange={(e) => setNid(e.target.value)}
              placeholder="أدخل الرقم القومي للطالب"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white px-3.5 py-2.5 text-sm font-mono-tabular focus:border-blue-600 dark:focus:border-amber-400 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="student-password"
              className="block text-sm font-bold text-slate-800 dark:text-slate-200 mb-1.5"
            >
              كلمة السر الخاصة
            </label>
            <input
              id="student-password"
              type="password"
              required
              minLength={4}
              value={passwordInput}
              onChange={(e) => setPasswordInput(e.target.value)}
              placeholder="أدخل كلمة السر الخاصة بك"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white px-3.5 py-2.5 text-sm focus:border-blue-600 dark:focus:border-amber-400 focus:outline-none"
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
            className="w-full rounded-lg bg-blue-900 dark:bg-blue-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-800 dark:hover:bg-blue-600 disabled:opacity-60 transition-colors cursor-pointer"
          >
            {loading ? 'جاري التحقق...' : 'دخول الطالب'}
          </button>
        </form>

        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 p-3.5 text-xs text-slate-600 dark:text-slate-300">
          <strong>بيانات تجريبية سريعة:</strong> كود{' '}
          <span className="font-mono-tabular font-bold">1001</span> · الرقم القومي{' '}
          <span className="font-mono-tabular font-bold">30901011234567</span> (عيّن كلمة سر في الخانة الثالثة عند أول دخول)
        </div>
      </div>
    </div>
  );
}
