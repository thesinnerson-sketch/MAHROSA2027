import { FormEvent, useEffect, useState } from 'react';
import {
  CalendarCheck,
  CheckCheck,
  ClipboardCheck,
  Save,
} from 'lucide-react';
import {
  DailyAttendanceStatus,
  TeacherRecord,
  TeacherStudentSummary,
} from '../types/school';
import { getStudentClassroom, normalizeArabicName } from '../utils/schoolLogic';

const EXAM_MONTH_OPTIONS = [
  'أكتوبر',
  'نوفمبر',
  'ديسمبر',
  'فبراير',
  'مارس',
  'أبريل',
  'تقييم إضافي',
];

const ATTENDANCE_STATUSES: DailyAttendanceStatus[] = [
  'حاضر',
  'غائب',
  'متأخر',
  'بعذر',
];

interface TeacherClassroomTrackerProps {
  mode: 'exams' | 'attendance';
  teacher: TeacherRecord;
  teacherPassword: string;
  students: TeacherStudentSummary[];
  gradeFilter: string;
  classFilter: string;
  onStudentsUpdated: (nextStudents: TeacherStudentSummary[]) => void;
}

export function TeacherClassroomTracker({
  mode,
  teacher,
  teacherPassword,
  students,
  gradeFilter,
  classFilter,
  onStudentsUpdated,
}: TeacherClassroomTrackerProps) {
  // Monthly exams state
  const [examMonth, setExamMonth] = useState('نوفمبر');
  const [examSubject, setExamSubject] = useState(teacher.subject || 'المادة');
  const [examMaxScore, setExamMaxScore] = useState('20');
  const [examScores, setExamScores] = useState<Record<string, string>>({});
  const [examNotes, setExamNotes] = useState<Record<string, string>>({});
  const [savingExams, setSavingExams] = useState(false);

  // Daily attendance state
  const [attendanceDate, setAttendanceDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [attendanceStatuses, setAttendanceStatuses] = useState<
    Record<string, DailyAttendanceStatus>
  >({});
  const [attendanceNotes, setAttendanceNotes] = useState<Record<string, string>>(
    {}
  );
  const [savingAttendance, setSavingAttendance] = useState(false);

  // Feedback banner
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Sync existing monthly exam entries whenever month/subject/students change
  useEffect(() => {
    const normMonth = normalizeArabicName(examMonth);
    const normSub = normalizeArabicName(examSubject);
    const nextScores: Record<string, string> = {};
    const nextNotes: Record<string, string> = {};

    for (const s of students) {
      const existing = (s.monthlyExams || []).find(
        (ex) =>
          normalizeArabicName(ex.month) === normMonth &&
          normalizeArabicName(ex.subject) === normSub
      );
      nextScores[s.code] = existing ? String(existing.score) : '';
      nextNotes[s.code] = existing?.notes || '';
    }
    setExamScores(nextScores);
    setExamNotes(nextNotes);
  }, [examMonth, examSubject, students]);

  // Sync existing daily attendance entries whenever date/students change
  useEffect(() => {
    const nextStatuses: Record<string, DailyAttendanceStatus> = {};
    const nextNotes: Record<string, string> = {};

    for (const s of students) {
      const existing = (s.dailyAttendance || []).find(
        (rec) => rec.date === attendanceDate
      );
      nextStatuses[s.code] = existing ? existing.status : 'حاضر';
      nextNotes[s.code] = existing?.notes || '';
    }
    setAttendanceStatuses(nextStatuses);
    setAttendanceNotes(nextNotes);
  }, [attendanceDate, students]);

  async function handleSaveMonthlyExams(e: FormEvent) {
    e.preventDefault();
    setFeedback(null);

    const parsedMax = Number(examMaxScore);
    if (!Number.isFinite(parsedMax) || parsedMax <= 0) {
      setFeedback({
        type: 'error',
        text: 'يرجى إدخال درجة نهائية عظمى أكبر من صفر.',
      });
      return;
    }

    const entries = students
      .filter((s) => {
        const val = examScores[s.code];
        return val !== undefined && val !== '';
      })
      .map((s) => ({
        studentCode: s.code,
        score: examScores[s.code],
        notes: (examNotes[s.code] || '').trim(),
      }));

    if (entries.length === 0) {
      setFeedback({
        type: 'error',
        text: 'أدخل درجة طالب واحد على الأقل من القائمة قبل الحفظ.',
      });
      return;
    }

    setSavingExams(true);
    try {
      const res = await fetch('/api/teacher/monthly-exams', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          teacherCode: teacher.code,
          teacherNid: teacher.nid,
          teacherPassword,
          month: examMonth,
          subject: examSubject.trim(),
          maxScore: parsedMax,
          entries,
        }),
      });
      const payload = await res.json();
      if (!res.ok) {
        setFeedback({
          type: 'error',
          text: payload.error || 'تعذر حفظ درجات الاختبار الشهري.',
        });
        return;
      }

      onStudentsUpdated(payload.students || []);
      setFeedback({
        type: 'success',
        text: `تم رصد وحفظ درجات ${payload.savedCount} طالب لاختبار شهر ${examMonth} (${examSubject.trim()}) وستظهر فوراً في بوابة الطالب.`,
      });
    } catch {
      setFeedback({
        type: 'error',
        text: 'حدث خطأ في الاتصال بالخادم أثناء حفظ الدرجات.',
      });
    } finally {
      setSavingExams(false);
    }
  }

  async function handleSaveDailyAttendance(e: FormEvent) {
    e.preventDefault();
    setFeedback(null);

    if (students.length === 0) {
      setFeedback({
        type: 'error',
        text: 'لا يوجد طلاب في النطاق المحدد لتسجيل الحضور.',
      });
      return;
    }

    const entries = students.map((s) => ({
      studentCode: s.code,
      status: attendanceStatuses[s.code] || 'حاضر',
      notes: (attendanceNotes[s.code] || '').trim(),
    }));

    setSavingAttendance(true);
    try {
      const res = await fetch('/api/teacher/daily-attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          teacherCode: teacher.code,
          teacherNid: teacher.nid,
          teacherPassword,
          date: attendanceDate,
          entries,
        }),
      });
      const payload = await res.json();
      if (!res.ok) {
        setFeedback({
          type: 'error',
          text: payload.error || 'تعذر حفظ كشف الحضور والغياب اليومي.',
        });
        return;
      }

      onStudentsUpdated(payload.students || []);
      setFeedback({
        type: 'success',
        text: `تم تسجيل الحضور اليومي لعدد ${payload.savedCount} طالب بتاريخ ${attendanceDate} وتحديث نسب الحضور تلقائياً.`,
      });
    } catch {
      setFeedback({
        type: 'error',
        text: 'حدث خطأ في الاتصال بالخادم أثناء حفظ الحضور.',
      });
    } finally {
      setSavingAttendance(false);
    }
  }

  function handleMarkAllPresent() {
    const next: Record<string, DailyAttendanceStatus> = {};
    for (const s of students) {
      next[s.code] = 'حاضر';
    }
    setAttendanceStatuses(next);
  }

  const scopeLabel = `${
    gradeFilter === 'الكل' ? 'جميع الصفوف' : gradeFilter
  }${classFilter === 'الكل' ? '' : ` · فصل \u2066${classFilter}\u2069`}`;

  const attendanceCounts = students.reduce(
    (acc, s) => {
      const st = attendanceStatuses[s.code] || 'حاضر';
      acc[st] = (acc[st] || 0) + 1;
      return acc;
    },
    { حاضر: 0, غائب: 0, متأخر: 0, بعذر: 0 } as Record<
      DailyAttendanceStatus,
      number
    >
  );

  if (mode === 'exams') {
    return (
      <form
        onSubmit={handleSaveMonthlyExams}
        className="rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/40 dark:bg-slate-800/40 p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-blue-200/80 dark:border-slate-700 pb-4">
          <div className="flex items-start gap-2.5">
            <ClipboardCheck
              className="w-5 h-5 text-blue-900 dark:text-amber-400 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div>
              <h4 className="text-base font-extrabold text-slate-900 dark:text-white">
                رصد درجات الاختبارات الشهرية
              </h4>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                النطاق الحالي: <strong>{scopeLabel}</strong> ({students.length} طالب)
              </p>
            </div>
          </div>

          <button
            type="submit"
            disabled={savingExams || students.length === 0}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-900 dark:bg-blue-700 px-4 py-2 text-xs sm:text-sm font-bold text-white hover:bg-blue-800 dark:hover:bg-blue-600 disabled:opacity-60 cursor-pointer shrink-0"
          >
            <Save className="w-4 h-4" aria-hidden="true" />
            <span>
              {savingExams ? 'جاري حفظ الدرجات...' : 'حفظ درجات الشهر للفصل'}
            </span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label
              htmlFor="exam-month-select"
              className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
            >
              شهر التقييم
            </label>
            <select
              id="exam-month-select"
              value={examMonth}
              onChange={(e) => {
                setExamMonth(e.target.value);
                setFeedback(null);
              }}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white px-3 py-2 text-sm"
            >
              {EXAM_MONTH_OPTIONS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="exam-subject-input"
              className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
            >
              المادة الدراسية
            </label>
            <input
              id="exam-subject-input"
              type="text"
              required
              value={examSubject}
              onChange={(e) => {
                setExamSubject(e.target.value);
                setFeedback(null);
              }}
              placeholder="مثال: الرياضيات"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label
              htmlFor="exam-max-input"
              className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
            >
              النهاية العظمى للاختبار
            </label>
            <input
              id="exam-max-input"
              type="number"
              min={1}
              max={500}
              required
              value={examMaxScore}
              onChange={(e) => setExamMaxScore(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white px-3 py-2 text-sm font-mono-tabular"
            />
          </div>
        </div>

        {feedback && (
          <div
            role="status"
            className={`rounded-lg border px-4 py-3 text-xs sm:text-sm font-bold ${
              feedback.type === 'success'
                ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300'
                : 'border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/50 text-red-800 dark:text-red-300'
            }`}
          >
            {feedback.text}
          </div>
        )}

        <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
          <table className="w-full text-sm text-right border-collapse">
            <thead className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
              <tr>
                <th className="py-2.5 px-3 font-bold">الكود</th>
                <th className="py-2.5 px-3 font-bold">اسم الطالب</th>
                <th className="py-2.5 px-3 font-bold">الفصل</th>
                <th className="py-2.5 px-3 font-bold">
                  الدرجة (من {examMaxScore || '20'})
                </th>
                <th className="py-2.5 px-3 font-bold">ملاحظات الاختبار</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {students.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="py-6 text-center text-slate-500 dark:text-slate-400 text-xs"
                  >
                    لا يوجد طلاب ضمن التصفية الحالية.
                  </td>
                </tr>
              ) : (
                students.map((s) => (
                  <tr
                    key={`exam-row-${s.code}`}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40"
                  >
                    <td className="py-2 px-3 font-mono-tabular font-bold text-blue-900 dark:text-blue-300">
                      {s.code}
                    </td>
                    <td className="py-2 px-3 font-bold text-slate-900 dark:text-white">
                      {s.name}
                    </td>
                    <td className="py-2 px-3 font-mono-tabular text-teal-800 dark:text-teal-300">
                      <span dir="ltr" className="inline-block">
                        {getStudentClassroom(s) || '-'}
                      </span>
                    </td>
                    <td className="py-2 px-3">
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min={0}
                          max={Number(examMaxScore) || 500}
                          step="0.5"
                          aria-label={`درجة ${s.name} في ${examSubject} شهر ${examMonth}`}
                          value={examScores[s.code] ?? ''}
                          onChange={(e) =>
                            setExamScores((prev) => ({
                              ...prev,
                              [s.code]: e.target.value,
                            }))
                          }
                          placeholder="--"
                          className="w-24 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white px-2.5 py-1.5 text-sm font-mono-tabular focus:border-blue-600 focus:outline-none"
                        />
                        <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
                          من {examMaxScore || '20'}
                        </span>
                      </div>
                    </td>
                    <td className="py-2 px-3">
                      <input
                        type="text"
                        aria-label={`ملاحظة درجة ${s.name}`}
                        value={examNotes[s.code] ?? ''}
                        onChange={(e) =>
                          setExamNotes((prev) => ({
                            ...prev,
                            [s.code]: e.target.value,
                          }))
                        }
                        placeholder="اختياري (مثال: أداء متميز)"
                        className="w-full min-w-[160px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white px-2.5 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
                      />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </form>
    );
  }

  return (
    <form
      onSubmit={handleSaveDailyAttendance}
      className="rounded-xl border border-teal-200 dark:border-teal-900/60 bg-teal-50/40 dark:bg-slate-800/40 p-4 sm:p-5 space-y-4"
    >
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-teal-200/80 dark:border-slate-700 pb-4">
        <div className="flex items-start gap-2.5">
          <CalendarCheck
            className="w-5 h-5 text-teal-800 dark:text-teal-400 shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <div>
            <h4 className="text-base font-extrabold text-slate-900 dark:text-white">
              تسجيل الحضور والغياب اليومي للفصل
            </h4>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              النطاق الحالي: <strong>{scopeLabel}</strong> ({students.length} طالب) ·
              يتم تحديث نسبة الحضور الإجمالية تلقائياً عند الحفظ.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleMarkAllPresent}
            className="inline-flex items-center gap-1.5 rounded-lg border border-teal-300 dark:border-teal-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-bold text-teal-800 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/40 cursor-pointer"
          >
            <CheckCheck className="w-4 h-4" aria-hidden="true" />
            <span>تحديد الكل حاضر</span>
          </button>
          <button
            type="submit"
            disabled={savingAttendance || students.length === 0}
            className="inline-flex items-center gap-2 rounded-lg bg-teal-700 dark:bg-teal-600 px-4 py-2 text-xs sm:text-sm font-bold text-white hover:bg-teal-600 dark:hover:bg-teal-500 disabled:opacity-60 cursor-pointer"
          >
            <Save className="w-4 h-4" aria-hidden="true" />
            <span>
              {savingAttendance ? 'جاري حفظ الكشف...' : 'حفظ كشف الحضور اليومي'}
            </span>
          </button>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <label
            htmlFor="attendance-date-input"
            className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
          >
            تاريخ اليوم الدراسي
          </label>
          <input
            id="attendance-date-input"
            type="date"
            required
            value={attendanceDate}
            onChange={(e) => {
              setAttendanceDate(e.target.value);
              setFeedback(null);
            }}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white px-3 py-2 text-sm font-mono-tabular"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
          <span className="rounded border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 px-2.5 py-1 text-emerald-800 dark:text-emerald-300">
            حاضر: <span className="font-mono-tabular">{attendanceCounts['حاضر']}</span>
          </span>
          <span className="rounded border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/50 px-2.5 py-1 text-red-800 dark:text-red-300">
            غائب: <span className="font-mono-tabular">{attendanceCounts['غائب']}</span>
          </span>
          <span className="rounded border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/50 px-2.5 py-1 text-amber-800 dark:text-amber-300">
            متأخر: <span className="font-mono-tabular">{attendanceCounts['متأخر']}</span>
          </span>
          <span className="rounded border border-sky-300 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/50 px-2.5 py-1 text-sky-800 dark:text-sky-300">
            بعذر: <span className="font-mono-tabular">{attendanceCounts['بعذر']}</span>
          </span>
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className={`rounded-lg border px-4 py-3 text-xs sm:text-sm font-bold ${
            feedback.type === 'success'
              ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300'
              : 'border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/50 text-red-800 dark:text-red-300'
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
        <table className="w-full text-sm text-right border-collapse">
          <thead className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
            <tr>
              <th className="py-2.5 px-3 font-bold">الكود</th>
              <th className="py-2.5 px-3 font-bold">اسم الطالب</th>
              <th className="py-2.5 px-3 font-bold">الفصل</th>
              <th className="py-2.5 px-3 font-bold">نسبة الحضور</th>
              <th className="py-2.5 px-3 font-bold">حالة اليوم</th>
              <th className="py-2.5 px-3 font-bold">ملاحظة</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
            {students.length === 0 ? (
              <tr>
                <td
                  colSpan={6}
                  className="py-6 text-center text-slate-500 dark:text-slate-400 text-xs"
                >
                  لا يوجد طلاب ضمن التصفية الحالية.
                </td>
              </tr>
            ) : (
              students.map((s) => {
                const currentStatus = attendanceStatuses[s.code] || 'حاضر';
                const alreadySavedForDate = (s.dailyAttendance || []).some(
                  (rec) => rec.date === attendanceDate
                );
                return (
                  <tr
                    key={`att-row-${s.code}`}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40"
                  >
                    <td className="py-2 px-3 font-mono-tabular font-bold text-blue-900 dark:text-blue-300">
                      {s.code}
                    </td>
                    <td className="py-2 px-3">
                      <span className="font-bold text-slate-900 dark:text-white">
                        {s.name}
                      </span>
                      {alreadySavedForDate && (
                        <span className="mr-2 inline-block rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold text-slate-600 dark:text-slate-300">
                          مرصود مسبقاً
                        </span>
                      )}
                    </td>
                    <td className="py-2 px-3 font-mono-tabular text-teal-800 dark:text-teal-300">
                      <span dir="ltr" className="inline-block">
                        {getStudentClassroom(s) || '-'}
                      </span>
                    </td>
                    <td className="py-2 px-3 font-mono-tabular font-bold text-slate-800 dark:text-slate-200">
                      {s.attendance || '-'}
                    </td>
                    <td className="py-2 px-3">
                      <div
                        role="group"
                        aria-label={`حالة حضور ${s.name}`}
                        className="inline-flex flex-wrap gap-1"
                      >
                        {ATTENDANCE_STATUSES.map((statusOption) => {
                          const active = currentStatus === statusOption;
                          const activeColor =
                            statusOption === 'حاضر'
                              ? 'bg-emerald-700 text-white border-emerald-700'
                              : statusOption === 'غائب'
                              ? 'bg-red-700 text-white border-red-700'
                              : statusOption === 'متأخر'
                              ? 'bg-amber-600 text-white border-amber-600'
                              : 'bg-sky-700 text-white border-sky-700';
                          return (
                            <button
                              key={statusOption}
                              type="button"
                              aria-pressed={active}
                              onClick={() =>
                                setAttendanceStatuses((prev) => ({
                                  ...prev,
                                  [s.code]: statusOption,
                                }))
                              }
                              className={`rounded-md border px-2.5 py-1 text-xs font-bold cursor-pointer transition-colors ${
                                active
                                  ? activeColor
                                  : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
                              }`}
                            >
                              {statusOption}
                            </button>
                          );
                        })}
                      </div>
                    </td>
                    <td className="py-2 px-3">
                      <input
                        type="text"
                        aria-label={`ملاحظة حضور ${s.name}`}
                        value={attendanceNotes[s.code] ?? ''}
                        onChange={(e) =>
                          setAttendanceNotes((prev) => ({
                            ...prev,
                            [s.code]: e.target.value,
                          }))
                        }
                        placeholder="اختياري..."
                        className="w-full min-w-[130px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white px-2.5 py-1.5 text-xs focus:border-teal-600 focus:outline-none"
                      />
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </form>
  );
}
