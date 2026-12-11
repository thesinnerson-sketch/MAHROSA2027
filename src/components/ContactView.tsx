import { FormEvent, useState } from 'react';
import { Clock, Mail, MapPin, Phone } from 'lucide-react';
import { SiteContentConfig } from '../types/school';
import { SchoolImage } from './SchoolImage';

interface ContactViewProps {
  schoolName: string;
  siteContent: SiteContentConfig;
}

export function ContactView({ schoolName, siteContent }: ContactViewProps) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [message, setMessage] = useState('');
  const [status, setStatus] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setStatus(null);
    setSubmitting(true);

    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          phone: phone.trim(),
          message: message.trim(),
        }),
      });
      const payload = await res.json();
      if (!res.ok) {
        setStatus({
          type: 'error',
          text: payload.error || 'يرجى التحقق من البيانات المدخلة.',
        });
        return;
      }
      setStatus({
        type: 'success',
        text: 'تم استلام رسالتك بنجاح وتسجيلها في تقارير إدارة المدرسة.',
      });
      setName('');
      setPhone('');
      setMessage('');
    } catch {
      setStatus({
        type: 'error',
        text: 'تعذر إرسال الرسالة حالياً. حاول مرة أخرى.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-8">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-4">
        <h2 className="text-2xl md:text-3xl font-extrabold text-slate-900 dark:text-white">
          تواصل مع إدارة المدرسة
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          {siteContent.contactSubtitle}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-stretch">
        <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col">
          <div className="aspect-[16/9] w-full overflow-hidden bg-slate-100 dark:bg-slate-800">
            <SchoolImage
              src={siteContent.contactImage}
              alt={schoolName}
              className="h-full w-full object-cover"
            />
          </div>
          <div className="p-6 space-y-4 text-sm text-slate-700 dark:text-slate-300">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              {schoolName}
            </h3>
            <div className="flex items-center gap-3">
              <MapPin
                className="w-4 h-4 text-blue-800 dark:text-blue-400 shrink-0"
                aria-hidden="true"
              />
              <span>{siteContent.contactAddress}</span>
            </div>
            <div className="flex items-center gap-3">
              <Clock
                className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0"
                aria-hidden="true"
              />
              <span>{siteContent.contactHours}</span>
            </div>
            <div className="flex items-center gap-3">
              <Phone
                className="w-4 h-4 text-blue-800 dark:text-blue-400 shrink-0"
                aria-hidden="true"
              />
              <span dir="ltr" className="font-mono-tabular">
                {siteContent.contactPhone}
              </span>
            </div>
            <div className="flex items-center gap-3">
              <Mail
                className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0"
                aria-hidden="true"
              />
              <span>{siteContent.contactEmail}</span>
            </div>
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 md:p-8 space-y-4"
        >
          <h3 className="text-lg font-bold text-slate-900 dark:text-white">
            إرسال استفسار أو رسالة
          </h3>

          <div>
            <label
              htmlFor="contact-name"
              className="block text-sm font-bold text-slate-800 dark:text-slate-200 mb-1.5"
            >
              الاسم الكامل (الطالب / ولي الأمر)
            </label>
            <input
              id="contact-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="أدخل الاسم الكامل"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 px-3.5 py-2.5 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="contact-phone"
              className="block text-sm font-bold text-slate-800 dark:text-slate-200 mb-1.5"
            >
              رقم الهاتف
            </label>
            <input
              id="contact-phone"
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="01xxxxxxxxx"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 px-3.5 py-2.5 text-sm font-mono-tabular focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="contact-msg"
              className="block text-sm font-bold text-slate-800 dark:text-slate-200 mb-1.5"
            >
              تفاصيل الرسالة
            </label>
            <textarea
              id="contact-msg"
              rows={4}
              required
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="اكتب رسالتك أو استفسارك هنا..."
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 px-3.5 py-2.5 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>

          {status && (
            <div
              role="status"
              className={`rounded-lg border px-4 py-3 text-sm font-medium ${
                status.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : 'border-red-200 bg-red-50 text-red-800 dark:border-red-800 dark:bg-red-950/60 dark:text-red-300'
              }`}
            >
              {status.text}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-blue-900 dark:bg-blue-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-800 dark:hover:bg-blue-600 disabled:opacity-60 transition-colors cursor-pointer"
          >
            {submitting ? 'جاري الإرسال...' : 'إرسال الرسالة'}
          </button>
        </form>
      </div>
    </div>
  );
}
