import { useState } from 'react';
import { Images } from 'lucide-react';
import { ActivityItem } from '../types/school';
import { SchoolImage } from './SchoolImage';

interface ActivitiesViewProps {
  activities: ActivityItem[];
}

const CATEGORIES = ['الكل', 'علمية', 'رياضية', 'تكنولوجية', 'ثقافية'] as const;

export function ActivitiesView({ activities }: ActivitiesViewProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>('الكل');
  const [activeImageByAct, setActiveImageByAct] = useState<Record<string, string>>({});

  const filtered =
    selectedCategory === 'الكل'
      ? activities
      : activities.filter((a) => a.category === selectedCategory);

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div>
          <h2 className="text-2xl md:text-3xl font-extrabold text-slate-900 dark:text-white">
            صفحة أنشطة المدرسة
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            متاحة لجميع زوار الموقع لمتابعة الفعاليات العلمية والرياضية والتكنولوجية والثقافية.
          </p>
        </div>

        <div
          role="group"
          aria-label="تصفية الأنشطة"
          className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 dark:bg-slate-800 p-1"
        >
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-3.5 py-1.5 text-xs font-bold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                selectedCategory === cat
                  ? 'bg-white dark:bg-slate-700 text-blue-900 dark:text-white shadow-sm'
                  : 'text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center text-slate-500 dark:text-slate-400">
          لا توجد أنشطة منشورة في هذا التصنيف حالياً.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {filtered.map((act) => {
            const gallery =
              act.galleryImages && act.galleryImages.length > 0
                ? Array.from(new Set([act.image, ...act.galleryImages]))
                : [act.image];
            const currentImg = activeImageByAct[act.id] || gallery[0];

            return (
              <article
                key={act.id}
                className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95"
              >
                <div className="aspect-[16/10] w-full overflow-hidden bg-slate-100 dark:bg-slate-800">
                  <SchoolImage
                    src={currentImg}
                    alt={act.title}
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="p-6 space-y-3">
                  <div className="flex items-center justify-between gap-2 text-xs font-medium text-teal-700 dark:text-teal-400">
                    <span>نشاط مدرسي · {act.category}</span>
                    {gallery.length > 1 && (
                      <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
                        <Images className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{gallery.length} صور</span>
                      </span>
                    )}
                  </div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                    {act.title}
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {act.desc}
                  </p>

                  {gallery.length > 1 && (
                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                      {gallery.map((imgSrc, idx) => (
                        <button
                          key={`${act.id}-thumb-${idx}`}
                          type="button"
                          onClick={() =>
                            setActiveImageByAct((prev) => ({
                              ...prev,
                              [act.id]: imgSrc,
                            }))
                          }
                          aria-label={`عرض الصورة ${idx + 1} لنشاط ${act.title}`}
                          className={`w-14 h-10 rounded overflow-hidden border-2 cursor-pointer transition-opacity ${
                            currentImg === imgSrc
                              ? 'border-blue-900 dark:border-amber-400 opacity-100'
                              : 'border-transparent opacity-70 hover:opacity-100'
                          }`}
                        >
                          <SchoolImage
                            src={imgSrc}
                            alt={`${act.title} ${idx + 1}`}
                            className="w-full h-full object-cover"
                          />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
