import { SiteContentConfig } from '../types/school';
import { SchoolImage } from './SchoolImage';

interface AboutViewProps {
  schoolName: string;
  siteContent: SiteContentConfig;
}

export function AboutView({ schoolName, siteContent }: AboutViewProps) {
  return (
    <div className="space-y-10">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-4">
        <h2 className="text-2xl md:text-3xl font-extrabold text-slate-900 dark:text-white">
          عن {schoolName}
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          {siteContent.aboutSubtitle}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-stretch">
        <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <SchoolImage
            src={siteContent.aboutImage}
            alt={schoolName}
            className="h-72 lg:h-full w-full object-cover"
          />
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 md:p-8 flex flex-col justify-center space-y-5">
          <h3 className="text-xl font-bold text-blue-900 dark:text-blue-300">
            {siteContent.aboutVisionTitle}
          </h3>
          <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
            {siteContent.aboutVisionBody}
          </p>
          <ul className="space-y-3 text-sm text-slate-700 dark:text-slate-300">
            {siteContent.aboutHighlights.map((item, idx) => (
              <li
                key={idx}
                className="border-b border-slate-100 dark:border-slate-800 pb-2 last:border-b-0"
              >
                {item}
              </li>
            ))}
          </ul>
        </div>
      </div>

      <section className="space-y-5">
        <h3 className="text-xl font-extrabold text-slate-900 dark:text-white">
          مرافق المدرسة والمعامل
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {siteContent.facilities.map((item) => (
            <article
              key={item.id}
              className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
            >
              <div className="aspect-[4/3] w-full overflow-hidden bg-slate-100 dark:bg-slate-800">
                <SchoolImage
                  src={item.image}
                  alt={item.title}
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="p-5 space-y-1.5">
                <p className="text-xs font-medium text-teal-700 dark:text-teal-400">
                  {item.category}
                </p>
                <h4 className="text-base font-bold text-slate-900 dark:text-white">
                  {item.title}
                </h4>
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  {item.desc}
                </p>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
