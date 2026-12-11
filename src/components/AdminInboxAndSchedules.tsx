import { useState } from 'react';
import { Calendar, Inbox, Plus, Trash2 } from 'lucide-react';
import {
  AdminStatePayload,
  ContactMessage,
  GradeSchedule,
  SecondaryGrade,
} from '../types/school';

interface AdminInboxAndSchedulesProps {
  adminState: AdminStatePayload;
  token: string;
  canViewInbox: boolean;
  canEditSchedules: boolean;
  onSync: (nextAdmin: AdminStatePayload, nextPublic: any) => void;
  onFeedback: (msg: { type: 'success' | 'error'; text: string } | null) => void;
}

export function AdminInboxAndSchedules({
  adminState,
  token,
  canViewInbox,
  canEditSchedules,
  onSync,
  onFeedback,
}: AdminInboxAndSchedulesProps) {
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [statusDrafts, setStatusDrafts] = useState<
    Record<string, ContactMessage['status']>
  >({});

  const [selectedGrade, setSelectedGrade] =
    useState<SecondaryGrade>('الصف الأول الثانوي');
  const [draftSchedules, setDraftSchedules] = useState<GradeSchedule[]>(
    adminState.schedules
  );

  async function handleUpdateMessage(msg: ContactMessage) {
    onFeedback(null);
    const nextStatus = statusDrafts[msg.id] || msg.status;
    const nextReply =
      replyDrafts[msg.id] !== undefined
        ? replyDrafts[msg.id]
        : msg.adminReply || '';
    try {
      const res = await fetch(`/api/admin/contact-messages/${msg.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status: nextStatus, adminReply: nextReply }),
      });
      const payload = await res.json();
      if (!res.ok) {
        onFeedback({ type: 'error', text: payload.error || 'تعذر التحديث.' });
        return;
      }
      onSync(payload.adminState, payload.publicState);
      onFeedback({ type: 'success', text: 'تم تحديث حالة رسالة التواصل بنجاح.' });
    } catch {
      onFeedback({ type: 'error', text: 'حدث خطأ في الاتصال بالخادم.' });
    }
  }

  async function handleSaveSchedules() {
    onFeedback(null);
    try {
      const res = await fetch('/api/admin/schedules', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ schedules: draftSchedules }),
      });
      const payload = await res.json();
      if (!res.ok) {
        onFeedback({ type: 'error', text: payload.error || 'تعذر حفظ الجداول.' });
        return;
      }
      onSync(payload.adminState, payload.publicState);
      onFeedback({
        type: 'success',
        text: 'تم حفظ الجداول الدراسية وجداول الامتحانات في بوابة الطالب.',
      });
    } catch {
      onFeedback({ type: 'error', text: 'حدث خطأ في الاتصال بالخادم.' });
    }
  }

  const activeScheduleIdx = draftSchedules.findIndex(
    (s) => s.grade === selectedGrade
  );
  const activeSchedule =
    activeScheduleIdx >= 0 ? draftSchedules[activeScheduleIdx] : null;

  function updateActiveSchedule(updated: GradeSchedule) {
    setDraftSchedules((prev) =>
      prev.map((item, i) => (i === activeScheduleIdx ? updated : item))
    );
  }

  return (
    <div className="space-y-8">
      {/* 1. Contact Messages Inbox */}
      {canViewInbox && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Inbox className="w-5 h-5 text-blue-900 dark:text-blue-400" aria-hidden="true" />
            <div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                صندوق وارد رسائل أولياء الأمور والطلاب ({adminState.contactMessages.length})
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                متابعة استفسارات صفحة تواصل معنا وتسجيل الرد الإداري وحالة كل رسالة.
              </p>
            </div>
          </div>

          {adminState.contactMessages.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              لا توجد رسائل واردة حتى الآن.
            </p>
          ) : (
            <div className="space-y-3">
              {adminState.contactMessages.map((msg) => (
                <div
                  key={msg.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="space-y-0.5">
                      <p className="font-extrabold text-slate-900 dark:text-white text-sm">
                        {msg.name}
                      </p>
                      <p className="text-slate-600 dark:text-slate-300 font-mono-tabular">
                        {msg.phone} · {msg.time}
                      </p>
                    </div>
                    <select
                      aria-label={`حالة رسالة ${msg.name}`}
                      value={statusDrafts[msg.id] || msg.status}
                      onChange={(e) =>
                        setStatusDrafts({
                          ...statusDrafts,
                          [msg.id]: e.target.value as ContactMessage['status'],
                        })
                      }
                      className="rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white px-3 py-1.5 text-xs font-bold"
                    >
                      <option value="جديدة">جديدة</option>
                      <option value="قيد المتابعة">قيد المتابعة</option>
                      <option value="تم الرد">تم الرد</option>
                    </select>
                  </div>

                  <p className="text-sm text-slate-800 dark:text-slate-200 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-700 p-3">
                    {msg.message}
                  </p>

                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      aria-label={`ملاحظة أو رد الإدارة على ${msg.name}`}
                      value={
                        replyDrafts[msg.id] !== undefined
                          ? replyDrafts[msg.id]
                          : msg.adminReply || ''
                      }
                      onChange={(e) =>
                        setReplyDrafts({ ...replyDrafts, [msg.id]: e.target.value })
                      }
                      placeholder="اكتب ملاحظة المتابعة أو الرد الإداري..."
                      className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white px-3 py-2 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => handleUpdateMessage(msg)}
                      className="rounded-lg bg-blue-900 dark:bg-blue-700 px-4 py-2 text-xs font-bold text-white hover:bg-blue-800 cursor-pointer shrink-0"
                    >
                      حفظ الحالة والرد
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 2. Grade Class & Exam Schedules Editor */}
      {canEditSchedules && activeSchedule && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Calendar
                className="w-5 h-5 text-teal-700 dark:text-teal-400"
                aria-hidden="true"
              />
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  إدارة الجداول الدراسية وجداول الامتحانات
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  تظهر مباشرة للطلاب داخل بوابة الطالب حسب الصف الدراسي.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <select
                aria-label="اختيار الصف الدراسي للجدول"
                value={selectedGrade}
                onChange={(e) =>
                  setSelectedGrade(e.target.value as SecondaryGrade)
                }
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white px-3 py-2 text-xs font-bold"
              >
                <option value="الصف الأول الثانوي">الصف الأول الثانوي</option>
                <option value="الصف الثاني الثانوي">الصف الثاني الثانوي</option>
                <option value="الصف الثالث الثانوي">الصف الثالث الثانوي</option>
              </select>
              <button
                type="button"
                onClick={handleSaveSchedules}
                className="rounded-lg bg-teal-700 dark:bg-teal-600 px-4 py-2 text-xs font-bold text-white hover:bg-teal-600 cursor-pointer"
              >
                حفظ الجداول
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Class Schedule */}
            <div className="space-y-3 rounded-lg border border-slate-200 dark:border-slate-700 p-4">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                  جدول الحصص الأسبوعي
                </h4>
                <button
                  type="button"
                  onClick={() =>
                    updateActiveSchedule({
                      ...activeSchedule,
                      classScheduleRows: [
                        ...activeSchedule.classScheduleRows,
                        {
                          id: `c-${Date.now()}`,
                          dayOrDate: 'يوم جديد',
                          subject: 'المواد الدراسية',
                          time: '8:00 ص - 1:30 م',
                          notes: '',
                        },
                      ],
                    })
                  }
                  className="inline-flex items-center gap-1 text-xs font-bold text-blue-900 dark:text-amber-400 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>إضافة صف</span>
                </button>
              </div>
              {activeSchedule.classScheduleRows.map((row, idx) => (
                <div
                  key={row.id}
                  className="grid grid-cols-12 gap-2 items-center bg-slate-50 dark:bg-slate-800/50 p-2 rounded-lg"
                >
                  <input
                    type="text"
                    value={row.dayOrDate}
                    onChange={(e) => {
                      const rows = [...activeSchedule.classScheduleRows];
                      rows[idx] = { ...row, dayOrDate: e.target.value };
                      updateActiveSchedule({
                        ...activeSchedule,
                        classScheduleRows: rows,
                      });
                    }}
                    placeholder="اليوم"
                    className="col-span-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 text-xs"
                  />
                  <input
                    type="text"
                    value={row.subject}
                    onChange={(e) => {
                      const rows = [...activeSchedule.classScheduleRows];
                      rows[idx] = { ...row, subject: e.target.value };
                      updateActiveSchedule({
                        ...activeSchedule,
                        classScheduleRows: rows,
                      });
                    }}
                    placeholder="المواد"
                    className="col-span-5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 text-xs"
                  />
                  <input
                    type="text"
                    value={row.time}
                    onChange={(e) => {
                      const rows = [...activeSchedule.classScheduleRows];
                      rows[idx] = { ...row, time: e.target.value };
                      updateActiveSchedule({
                        ...activeSchedule,
                        classScheduleRows: rows,
                      });
                    }}
                    placeholder="الموعد"
                    className="col-span-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    aria-label="حذف صف من جدول الحصص"
                    onClick={() =>
                      updateActiveSchedule({
                        ...activeSchedule,
                        classScheduleRows: activeSchedule.classScheduleRows.filter(
                          (_, i) => i !== idx
                        ),
                      })
                    }
                    className="col-span-1 text-red-600 dark:text-red-400 flex justify-center cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>

            {/* Exam Schedule */}
            <div className="space-y-3 rounded-lg border border-slate-200 dark:border-slate-700 p-4">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                  جدول الامتحانات والتقييمات
                </h4>
                <button
                  type="button"
                  onClick={() =>
                    updateActiveSchedule({
                      ...activeSchedule,
                      examScheduleRows: [
                        ...activeSchedule.examScheduleRows,
                        {
                          id: `e-${Date.now()}`,
                          dayOrDate: 'تاريخ جديد',
                          subject: 'اسم المادة',
                          time: '9:00 ص - 11:00 ص',
                          notes: '',
                        },
                      ],
                    })
                  }
                  className="inline-flex items-center gap-1 text-xs font-bold text-teal-700 dark:text-teal-400 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>إضافة امتحان</span>
                </button>
              </div>
              {activeSchedule.examScheduleRows.map((row, idx) => (
                <div
                  key={row.id}
                  className="grid grid-cols-12 gap-2 items-center bg-slate-50 dark:bg-slate-800/50 p-2 rounded-lg"
                >
                  <input
                    type="text"
                    value={row.dayOrDate}
                    onChange={(e) => {
                      const rows = [...activeSchedule.examScheduleRows];
                      rows[idx] = { ...row, dayOrDate: e.target.value };
                      updateActiveSchedule({
                        ...activeSchedule,
                        examScheduleRows: rows,
                      });
                    }}
                    placeholder="التاريخ"
                    className="col-span-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 text-xs"
                  />
                  <input
                    type="text"
                    value={row.subject}
                    onChange={(e) => {
                      const rows = [...activeSchedule.examScheduleRows];
                      rows[idx] = { ...row, subject: e.target.value };
                      updateActiveSchedule({
                        ...activeSchedule,
                        examScheduleRows: rows,
                      });
                    }}
                    placeholder="المادة"
                    className="col-span-5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 text-xs"
                  />
                  <input
                    type="text"
                    value={row.time}
                    onChange={(e) => {
                      const rows = [...activeSchedule.examScheduleRows];
                      rows[idx] = { ...row, time: e.target.value };
                      updateActiveSchedule({
                        ...activeSchedule,
                        examScheduleRows: rows,
                      });
                    }}
                    placeholder="الوقت"
                    className="col-span-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    aria-label="حذف صف من جدول الامتحانات"
                    onClick={() =>
                      updateActiveSchedule({
                        ...activeSchedule,
                        examScheduleRows: activeSchedule.examScheduleRows.filter(
                          (_, i) => i !== idx
                        ),
                      })
                    }
                    className="col-span-1 text-red-600 dark:text-red-400 flex justify-center cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
