import { useState } from 'react';
import { Pin, Search } from 'lucide-react';
import { NewsItem } from '../types/school';
import { SchoolImage } from './SchoolImage';

interface NewsViewProps {
  news: NewsItem[];
}

export function NewsView({ news }: NewsViewProps) {
  const [query, setQuery] = useState('');
  const [selectedTag, setSelectedTag] = useState('الكل');

  const uniqueTags = ['الكل', ...Array.from(new Set(news.map((n) => n.tag)))];
  const q = query.trim().toLowerCase();

  const sortedAndFiltered = [...news]
    .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)))
    .filter((item) => {
      const matchTag = selectedTag === 'الكل' || item.tag === selectedTag;
      const matchQuery =
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.desc.toLowerCase().includes(q) ||
        item.tag.toLowerCase().includes(q);
      return matchTag && matchQuery;
    });

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div>
          <h2 className="text-2xl md:text-3xl font-extrabold text-slate-900 dark:text-white">
            الأخبار التعليمية
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            أحدث البيانات الرسمية، مواعيد الامتحانات، والقرارات التعليمية بالمدرسة.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="تصفية الأخبار حسب التصنيف"
            value={selectedTag}
            onChange={(e) => setSelectedTag(e.target.value)}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 px-3 py-2 text-sm"
          >
            {uniqueTags.map((tag) => (
              <option key={tag} value={tag}>
                {tag === 'الكل' ? 'جميع التصنيفات' : tag}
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
              aria-label="بحث في الأخبار التعليمية"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="بحث في الأخبار..."
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 pr-9 pl-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>
        </div>
      </div>

      {sortedAndFiltered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center text-slate-500 dark:text-slate-400">
          لا توجد أخبار تعليمية مطابقة للبحث حالياً.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {sortedAndFiltered.map((item) => (
            <article
              key={item.id}
              className={`overflow-hidden rounded-xl border bg-white/95 dark:bg-slate-900/95 flex flex-col ${
                item.pinned
                  ? 'border-amber-400 dark:border-amber-600'
                  : 'border-slate-200 dark:border-slate-800'
              }`}
            >
              <div className="aspect-[4/3] w-full overflow-hidden bg-slate-100 dark:bg-slate-800">
                <SchoolImage
                  src={item.image}
                  alt={item.title}
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="p-5 flex-1 flex flex-col space-y-2">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  {item.pinned && (
                    <span className="inline-flex items-center gap-1 font-bold text-amber-700 dark:text-amber-400">
                      <Pin className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>خبر مثبت</span>
                    </span>
                  )}
                  {item.pinned && <span aria-hidden="true">·</span>}
                  <span className="font-medium text-blue-800 dark:text-blue-400">
                    {item.tag}
                  </span>
                  <span aria-hidden="true">·</span>
                  <time className="font-mono-tabular">{item.date}</time>
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {item.title}
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {item.desc}
                </p>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
