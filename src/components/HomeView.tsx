import { ArrowLeft, BookOpen, Megaphone, ShieldCheck, Users } from 'lucide-react';
import { PublicSchoolPayload, TabId } from '../types/school';
import { SchoolImage } from './SchoolImage';

interface HomeViewProps {
  data: PublicSchoolPayload;
  onNavigate: (tab: TabId) => void;
}

export function HomeView({ data, onNavigate }: HomeViewProps) {
  const visibleIds = new Set(data.tabs.filter((t) => t.visible).map((t) => t.id));
  const { siteContent } = data;

  return (
    <div className="space-y-10">
      {/* Urgent Announcement Banner */}
      {siteContent.urgentBannerEnabled && siteContent.urgentBannerText.trim() && (
        <div
          role="region"
          aria-label="إعلان هام"
          className="rounded-xl border border-amber-300 dark:border-amber-700/60 bg-amber-50 dark:bg-amber-950/50 px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm text-amber-950 dark:text-amber-100"
        >
          <div className="flex items-start sm:items-center gap-2.5">
            <Megaphone
              className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5 sm:mt-0"
              aria-hidden="true"
            />
            <p className="font-bold leading-relaxed">{siteContent.urgentBannerText}</p>
          </div>
          {visibleIds.has('news') && (
            <button
              type="button"
              onClick={() => onNavigate('news')}
              className="text-xs font-extrabold text-amber-900 dark:text-amber-300 underline shrink-0 self-start sm:self-center cursor-pointer"
            >
              التفاصيل في الأخبار
            </button>
          )}
        </div>
      )}

      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-900 text-white">
        <SchoolImage
          src={siteContent.heroImage}
          alt={siteContent.heroTitle || data.schoolName}
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/92 via-slate-900/80 to-slate-900/65" />

        <div className="relative z-10 px-6 py-16 md:px-12 md:py-24 max-w-4xl">
          <p className="text-sm font-medium text-amber-300 mb-3">
            {siteContent.heroBadge}
          </p>
          <h2 className="text-3xl md:text-5xl font-extrabold leading-tight text-white mb-4">
            {siteContent.heroTitle || data.schoolName}
          </h2>
          <p className="text-base md:text-lg text-slate-200 max-w-2xl leading-relaxed mb-8">
            {siteContent.heroSubtitle}
          </p>

          <div className="flex flex-wrap items-center gap-3">
            {visibleIds.has('student') && (
              <button
                type="button"
                onClick={() => onNavigate('student')}
                className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-400 transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>بوابة دخول الطالب</span>
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
            {visibleIds.has('teacher') && (
              <button
                type="button"
                onClick={() => onNavigate('teacher')}
                className="inline-flex items-center gap-2 rounded-lg bg-teal-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-teal-500 transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>بوابة دخول المعلم</span>
              </button>
            )}
            {visibleIds.has('activities') && (
              <button
                type="button"
                onClick={() => onNavigate('activities')}
                className="inline-flex items-center gap-2 rounded-lg border border-white/40 bg-white/10 px-5 py-2.5 text-sm font-bold text-white hover:bg-white/20 transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>أنشطة المدرسة</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* School Metrics Strip */}
      <section aria-label="إحصائيات المدرسة" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
            إجمالي الطلاب
          </p>
          <p className="text-3xl font-extrabold text-blue-900 dark:text-blue-300 font-mono-tabular">
            {data.stats.studentsCount}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
            هيئة التدريس
          </p>
          <p className="text-3xl font-extrabold text-teal-700 dark:text-teal-400 font-mono-tabular">
            {data.stats.teachersCount}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
            الأنشطة المدرسية
          </p>
          <p className="text-3xl font-extrabold text-blue-900 dark:text-blue-300 font-mono-tabular">
            {data.stats.activitiesCount}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
            الأخبار التعليمية
          </p>
          <p className="text-3xl font-extrabold text-amber-600 dark:text-amber-400 font-mono-tabular">
            {data.stats.newsCount}
          </p>
        </div>
      </section>

      {/* Secondary Grades 1, 2, 3 */}
      <section className="space-y-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div>
            <h3 className="text-2xl font-extrabold text-slate-900 dark:text-white">
              {siteContent.gradesSectionTitle}
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              {siteContent.gradesSectionSubtitle}
            </p>
          </div>
          {visibleIds.has('about') && (
            <button
              type="button"
              onClick={() => onNavigate('about')}
              className="text-sm font-bold text-blue-800 dark:text-blue-400 hover:underline self-start md:self-auto cursor-pointer"
            >
              التعرف على مرافق المدرسة
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {siteContent.gradeCards.map((card) => (
            <article
              key={card.id}
              className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95"
            >
              <div className="aspect-[4/3] w-full overflow-hidden bg-slate-100 dark:bg-slate-800">
                <SchoolImage
                  src={card.image}
                  alt={card.title}
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="p-5 space-y-2">
                <p className="text-xs font-medium text-teal-700 dark:text-teal-400">
                  {card.kicker}
                </p>
                <h4 className="text-lg font-bold text-slate-900 dark:text-white">
                  {card.title}
                </h4>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {card.description}
                </p>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Portals & Governance Summary */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 p-6 space-y-2">
          <Users className="w-6 h-6 text-blue-800 dark:text-blue-400" aria-hidden="true" />
          <h4 className="text-base font-bold text-slate-900 dark:text-white">
            بوابة الطالب وبيان القيد
          </h4>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            دخول الطالب بالكود والرقم القومي وكلمة السر الخاصة لعرض كامل بياناته من الإكسيل وطباعة بيان القيد.
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 p-6 space-y-2">
          <BookOpen className="w-6 h-6 text-teal-700 dark:text-teal-400" aria-hidden="true" />
          <h4 className="text-base font-bold text-slate-900 dark:text-white">
            بوابة المعلمين الموثقة
          </h4>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            عرض وطباعة صحيفة الحالة الوظيفية ومفردات المرتب، وتحديث التقييمات والملاحظات للطلاب.
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 p-6 space-y-2">
          <ShieldCheck className="w-6 h-6 text-amber-600 dark:text-amber-400" aria-hidden="true" />
          <h4 className="text-base font-bold text-slate-900 dark:text-white">
            إدارة شاملة واستعلام مركزي
          </h4>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            استعلام فوري عن أي طالب أو معلم، اعتماد تغييرات كلمات السر، وصندوق رسائل أولياء الأمور.
          </p>
        </div>
      </section>
    </div>
  );
}
