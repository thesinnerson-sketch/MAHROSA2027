import { useEffect, useState } from 'react';
import { CalendarClock, Menu, Moon, Sun, X } from 'lucide-react';
import { AboutView } from './components/AboutView';
import { ActivitiesView } from './components/ActivitiesView';
import { AdminDashboardView } from './components/AdminDashboardView';
import { ContactView } from './components/ContactView';
import { HomeView } from './components/HomeView';
import { NewsView } from './components/NewsView';
import { StudentPortalView } from './components/StudentPortalView';
import { TeacherPortalView } from './components/TeacherPortalView';
import { createInitialSchoolDatabase } from './data/seedData';
import { AdminStatePayload, PublicSchoolPayload, TabId } from './types/school';

function getFallbackPublicState(): PublicSchoolPayload {
  const initial = createInitialSchoolDatabase();
  return {
    schoolName: initial.schoolName,
    logo: initial.logo,
    lastUpdated: initial.lastUpdated,
    tabs: initial.tabs,
    siteContent: initial.siteContent,
    schedules: initial.schedules,
    activities: initial.activities,
    news: initial.news,
    stats: {
      studentsCount: initial.students.length,
      teachersCount: initial.teachers.length,
      activitiesCount: initial.activities.length,
      newsCount: initial.news.length,
    },
  };
}

function formatArabicDateTime(now: Date): { dateStr: string; timeStr: string } {
  const dateStr = new Intl.DateTimeFormat('ar-EG', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(now);
  const timeStr = new Intl.DateTimeFormat('ar-EG', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(now);
  return { dateStr, timeStr };
}

export default function App() {
  const [publicData, setPublicData] = useState<PublicSchoolPayload>(
    getFallbackPublicState
  );
  const [activeTab, setActiveTab] = useState<TabId>('home');
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminState, setAdminState] = useState<AdminStatePayload | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [now, setNow] = useState<Date>(() => new Date());
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('mahrousa_theme') === 'dark';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      localStorage.setItem('mahrousa_theme', darkMode ? 'dark' : 'light');
    } catch {
      // Ignore storage errors in restricted contexts
    }
  }, [darkMode]);

  useEffect(() => {
    let active = true;
    fetch('/api/public')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: PublicSchoolPayload | null) => {
        if (active && data) {
          setPublicData(data);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    document.title = publicData.schoolName;
  }, [publicData.schoolName]);

  const visiblePublicTabs = publicData.tabs.filter(
    (t) => t.visible && !t.locked
  );
  const adminTab = publicData.tabs.find((t) => t.id === 'admin');
  const { dateStr, timeStr } = formatArabicDateTime(now);

  function handleNavigate(tabId: TabId) {
    const target = publicData.tabs.find((t) => t.id === tabId);
    if (target && !target.visible && !target.locked) {
      setActiveTab('home');
    } else {
      setActiveTab(tabId);
    }
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  const clockEnabled = publicData.siteContent.clockBarEnabled !== false;
  const watermarkEnabled = publicData.siteContent.watermarkEnabled !== false;
  const watermarkOpacityClass =
    publicData.siteContent.watermarkOpacity === 'strong'
      ? 'opacity-[0.085] dark:opacity-[0.1]'
      : publicData.siteContent.watermarkOpacity === 'light'
        ? 'opacity-[0.03] dark:opacity-[0.045]'
        : 'opacity-[0.05] dark:opacity-[0.065]';

  return (
    <div className="relative min-h-screen flex flex-col bg-slate-50 text-slate-800 dark:bg-slate-950 dark:text-slate-100 transition-colors duration-200 overflow-x-hidden">
      {/* Persistent School Logo Watermark across all pages */}
      {watermarkEnabled && (
        <div
          aria-hidden="true"
          className="pointer-events-none select-none fixed inset-0 z-20 flex items-center justify-center"
        >
          <img
            src={publicData.logo}
            alt=""
            className={`w-72 h-72 sm:w-96 sm:h-96 object-contain grayscale ${watermarkOpacityClass}`}
          />
        </div>
      )}

      {/* Live Date & Time Top Utility Bar */}
      {clockEnabled && (
        <div className="relative z-30 bg-blue-950 dark:bg-slate-900 border-b border-blue-900/60 dark:border-slate-800 text-slate-100 text-xs">
          <div className="mx-auto max-w-7xl px-3 sm:px-6 lg:px-8 py-1.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CalendarClock
                className="w-3.5 h-3.5 text-amber-400 shrink-0"
                aria-hidden="true"
              />
              <span data-testid="live-date">{dateStr}</span>
              <span className="text-slate-400" aria-hidden="true">·</span>
              <span data-testid="live-time" className="font-mono-tabular text-amber-300 font-bold">
                {timeStr}
              </span>
            </div>
            <span className="hidden sm:inline text-slate-300 truncate">
              {publicData.schoolName} —{' '}
              {publicData.siteContent.clockBarTagline || 'البوابة الإلكترونية الرسمية'}
            </span>
          </div>
        </div>
      )}

      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-40 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur">
        <div className="mx-auto max-w-7xl px-3 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2 sm:gap-4">
          {/* Brand wordmark + logo */}
          <button
            type="button"
            onClick={() => handleNavigate('home')}
            className="flex items-center gap-2 sm:gap-3 min-w-0 lg:shrink-0 cursor-pointer text-right"
          >
            <img
              src={publicData.logo}
              alt={publicData.schoolName}
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
            />
            <span className="font-display text-sm sm:text-lg font-extrabold text-blue-950 dark:text-white truncate">
              {publicData.schoolName}
            </span>
          </button>

          {/* Navigation Links */}
          <nav
            aria-label="التنقل الرئيسي"
            className="hidden lg:flex items-center gap-4 text-sm font-bold text-slate-700 dark:text-slate-200"
          >
            {visiblePublicTabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleNavigate(tab.id)}
                className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === tab.id
                    ? 'border-blue-900 text-blue-900 dark:border-amber-400 dark:text-amber-400'
                    : 'border-transparent hover:text-blue-800 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </nav>

          {/* Dark Mode Toggle + Admin CTA + Mobile Drawer Trigger */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setDarkMode((prev) => !prev)}
              aria-label={darkMode ? 'تفعيل الوضع الفاتح' : 'تفعيل الوضع الداكن'}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 px-3 py-2 text-xs font-bold text-slate-800 dark:text-slate-100 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {darkMode ? (
                <>
                  <Sun className="w-4 h-4 text-amber-400" aria-hidden="true" />
                  <span className="hidden sm:inline">الوضع الفاتح</span>
                </>
              ) : (
                <>
                  <Moon className="w-4 h-4 text-blue-900" aria-hidden="true" />
                  <span className="hidden sm:inline">الوضع الداكن</span>
                </>
              )}
            </button>

            {adminTab && (
              <button
                type="button"
                onClick={() => handleNavigate('admin')}
                className={`hidden sm:inline-flex rounded-lg px-4 py-2 text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === 'admin'
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-blue-900 text-white hover:bg-blue-800 dark:bg-blue-700 dark:hover:bg-blue-600'
                }`}
              >
                {adminTab.label}
              </button>
            )}

            <button
              type="button"
              aria-label={mobileMenuOpen ? 'إغلاق القائمة' : 'فتح القائمة'}
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="lg:hidden inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 p-2 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              {mobileMenuOpen ? (
                <X className="w-5 h-5" aria-hidden="true" />
              ) : (
                <Menu className="w-5 h-5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <nav
            aria-label="قائمة الجوال"
            className="lg:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 space-y-1"
          >
            {publicData.tabs
              .filter((t) => t.visible || t.locked)
              .map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleNavigate(tab.id)}
                  className={`block w-full text-right rounded-lg px-3 py-2.5 text-sm font-bold cursor-pointer ${
                    activeTab === tab.id
                      ? 'bg-blue-50 text-blue-900 dark:bg-slate-800 dark:text-amber-400'
                      : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
          </nav>
        )}
      </header>

      {/* Main Content */}
      <main className="relative flex-1 mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-8 md:py-10">
        {activeTab === 'home' && (
          <HomeView data={publicData} onNavigate={handleNavigate} />
        )}
        {activeTab === 'about' && (
          <AboutView
            schoolName={publicData.schoolName}
            siteContent={publicData.siteContent}
          />
        )}
        {activeTab === 'activities' && (
          <ActivitiesView activities={publicData.activities} />
        )}
        {activeTab === 'news' && <NewsView news={publicData.news} />}
        {activeTab === 'student' && (
          <StudentPortalView
            schoolName={publicData.schoolName}
            schoolLogo={publicData.logo}
            schedules={publicData.schedules}
          />
        )}
        {activeTab === 'teacher' && (
          <TeacherPortalView
            schoolName={publicData.schoolName}
            schoolLogo={publicData.logo}
          />
        )}
        {activeTab === 'contact' && (
          <ContactView
            schoolName={publicData.schoolName}
            siteContent={publicData.siteContent}
          />
        )}
        {activeTab === 'admin' && (
          <AdminDashboardView
            token={adminToken}
            adminState={adminState}
            onTokenChange={setAdminToken}
            onAdminStateChange={setAdminState}
            onPublicDataSync={(nextPublic) => setPublicData(nextPublic)}
          />
        )}
      </main>

      {/* Quiet Footer */}
      <footer className="relative border-t border-slate-200 dark:border-slate-800 bg-slate-900 dark:bg-slate-950 text-slate-300 mt-12">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 text-sm">
          <div>
            <p className="font-display font-bold text-white text-base">
              {publicData.schoolName}
            </p>
            <p className="text-xs text-slate-400 mt-1">
              {publicData.siteContent.footerTagline} · آخر تحديث للبيانات:{' '}
              {publicData.lastUpdated}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs">
            {publicData.tabs
              .filter((t) => t.visible || t.locked)
              .map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleNavigate(tab.id)}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  {tab.label}
                </button>
              ))}
          </div>
        </div>
      </footer>
    </div>
  );
}
