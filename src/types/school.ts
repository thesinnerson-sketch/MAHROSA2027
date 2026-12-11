export type SecondaryGrade =
  | 'الصف الأول الثانوي'
  | 'الصف الثاني الثانوي'
  | 'الصف الثالث الثانوي';

export type ActivityCategory = 'علمية' | 'رياضية' | 'تكنولوجية' | 'ثقافية';

export type AdminRole = 'super' | 'students_staff' | 'content_editor';

export type TabId =
  | 'home'
  | 'about'
  | 'activities'
  | 'news'
  | 'student'
  | 'teacher'
  | 'contact'
  | 'admin';

export interface TabConfig {
  id: TabId;
  label: string;
  visible: boolean;
  locked?: boolean;
}

export interface PendingPasswordChange {
  requestedPassword: string;
  requestedAt: string;
}

export type DailyAttendanceStatus = 'حاضر' | 'غائب' | 'متأخر' | 'بعذر';

export interface MonthlyExamRecord {
  id: string;
  month: string;
  subject: string;
  score: number;
  maxScore: number;
  notes?: string;
  teacherName: string;
  recordedAt: string;
}

export interface DailyAttendanceRecord {
  date: string;
  status: DailyAttendanceStatus;
  notes?: string;
  recordedBy: string;
}

export interface StudentRecord {
  code: string;
  nid: string;
  name: string;
  grade: SecondaryGrade;
  track: string;
  score: string;
  attendance: string;
  notes: string;
  password?: string;
  pendingPasswordChange?: PendingPasswordChange | null;
  extraFields?: Record<string, string>;
  monthlyExams?: MonthlyExamRecord[];
  dailyAttendance?: DailyAttendanceRecord[];
}

export interface TeacherStudentSummary {
  code: string;
  name: string;
  grade: string;
  track: string;
  score: string;
  attendance: string;
  notes: string;
  extraFields?: Record<string, string>;
  monthlyExams?: MonthlyExamRecord[];
  dailyAttendance?: DailyAttendanceRecord[];
}

export interface TeacherUploadedDocument {
  fileName: string;
  mimeType: string;
  dataUrl: string;
  uploadedAt: string;
}

export type TeacherSharedFileCategory =
  | 'كشوف أعمال السنة'
  | 'قوائم الفصول'
  | 'جداول وتوزيعات'
  | 'ملفات وتوجيهات إضافية';

export interface TeacherSharedFile {
  id: string;
  title: string;
  category: TeacherSharedFileCategory;
  gradeScope: string;
  classScope?: string;
  notes?: string;
  fileName: string;
  mimeType: string;
  dataUrl: string;
  uploadedAt: string;
  uploadedBy: string;
}

export interface TeacherRecord {
  code: string;
  nid: string;
  name: string;
  subject: string;
  grades: string;
  phone: string;
  password?: string;
  pendingPasswordChange?: PendingPasswordChange | null;
  statusSheetDoc?: TeacherUploadedDocument | null;
  salarySlipDoc?: TeacherUploadedDocument | null;
  extraFields?: Record<string, string>;
}

export interface ActivityItem {
  id: string;
  title: string;
  category: ActivityCategory;
  image: string;
  galleryImages?: string[];
  desc: string;
}

export interface NewsItem {
  id: string;
  title: string;
  tag: string;
  date: string;
  image: string;
  desc: string;
  pinned?: boolean;
}

export interface GradeCardConfig {
  id: SecondaryGrade;
  kicker: string;
  title: string;
  description: string;
  image: string;
}

export interface FacilityItemConfig {
  id: string;
  title: string;
  category: string;
  image: string;
  desc: string;
}

export interface ScheduleRow {
  id: string;
  dayOrDate: string;
  subject: string;
  time: string;
  notes: string;
}

export interface GradeSchedule {
  grade: SecondaryGrade;
  classScheduleTitle: string;
  classScheduleRows: ScheduleRow[];
  examScheduleTitle: string;
  examScheduleRows: ScheduleRow[];
  updatedAt: string;
}

export interface ContactMessage {
  id: string;
  time: string;
  name: string;
  phone: string;
  message: string;
  status: 'جديدة' | 'قيد المتابعة' | 'تم الرد';
  adminReply?: string;
}

export interface SubAdminAccount {
  id: string;
  username: string;
  displayName: string;
  role: AdminRole;
  passwordHash: string;
  createdAt: string;
}

export type SubAdminPublic = Omit<SubAdminAccount, 'passwordHash'>;

export interface SiteContentConfig {
  clockBarEnabled: boolean;
  clockBarTagline: string;
  watermarkEnabled: boolean;
  watermarkOpacity: 'light' | 'medium' | 'strong';
  urgentBannerEnabled: boolean;
  urgentBannerText: string;
  heroBadge: string;
  heroTitle: string;
  heroSubtitle: string;
  heroImage: string;
  gradesSectionTitle: string;
  gradesSectionSubtitle: string;
  gradeCards: GradeCardConfig[];
  aboutSubtitle: string;
  aboutVisionTitle: string;
  aboutVisionBody: string;
  aboutHighlights: string[];
  aboutImage: string;
  facilities: FacilityItemConfig[];
  contactSubtitle: string;
  contactAddress: string;
  contactHours: string;
  contactPhone: string;
  contactEmail: string;
  contactImage: string;
  footerTagline: string;
}

export interface ActivityLogEntry {
  id: string;
  time: string;
  actor: string;
  role: 'admin' | 'student' | 'teacher' | 'visitor' | 'system';
  action: string;
  details: string;
}

export interface SchoolDatabase {
  schoolName: string;
  logo: string;
  adminAuth: {
    username: string;
    passwordHash?: string;
    password?: string;
  };
  subAdmins: SubAdminAccount[];
  lastUpdated: string;
  lastDailyBackupDate: string;
  tabs: TabConfig[];
  siteContent: SiteContentConfig;
  schedules: GradeSchedule[];
  contactMessages: ContactMessage[];
  students: StudentRecord[];
  teachers: TeacherRecord[];
  teacherSharedFiles?: TeacherSharedFile[];
  activities: ActivityItem[];
  news: NewsItem[];
  logs: ActivityLogEntry[];
}

export interface PublicSchoolPayload {
  schoolName: string;
  logo: string;
  lastUpdated: string;
  tabs: TabConfig[];
  siteContent: SiteContentConfig;
  schedules: GradeSchedule[];
  activities: ActivityItem[];
  news: NewsItem[];
  stats: {
    studentsCount: number;
    teachersCount: number;
    activitiesCount: number;
    newsCount: number;
  };
}

export interface DailyBackupInfo {
  date: string;
  filename: string;
  sizeBytes: number;
  updatedAt: string;
}

export interface AdminStatePayload {
  schoolName: string;
  logo: string;
  adminUsername: string;
  currentAdminRole: AdminRole;
  currentAdminName: string;
  subAdmins: SubAdminPublic[];
  lastUpdated: string;
  lastDailyBackupDate: string;
  tabs: TabConfig[];
  siteContent: SiteContentConfig;
  schedules: GradeSchedule[];
  contactMessages: ContactMessage[];
  students: StudentRecord[];
  teachers: TeacherRecord[];
  teacherSharedFiles: TeacherSharedFile[];
  activities: ActivityItem[];
  news: NewsItem[];
  logs: ActivityLogEntry[];
  dailyBackups: DailyBackupInfo[];
  syncCopyUpdatedAt?: string;
  syncCopySizeBytes?: number;
}
