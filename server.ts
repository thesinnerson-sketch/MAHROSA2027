import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { NextFunction, Request, Response } from 'express';
import {
  createDefaultSchedules,
  createDefaultSiteContent,
  createInitialSchoolDatabase,
} from './src/data/seedData.ts';
import {
  ActivityItem,
  ActivityLogEntry,
  AdminRole,
  AdminStatePayload,
  ContactMessage,
  DailyAttendanceRecord,
  DailyBackupInfo,
  GradeSchedule,
  MonthlyExamRecord,
  NewsItem,
  PublicSchoolPayload,
  SchoolDatabase,
  SiteContentConfig,
  StudentRecord,
  SubAdminAccount,
  TabConfig,
  TeacherRecord,
  TeacherSharedFile,
} from './src/types/school.ts';
import {
  authenticatePortalUser,
  computeAttendancePercentage,
  findPersonByCodeOrNid,
  sanitizeDailyAttendanceRecord,
  sanitizeMonthlyExamRecord,
  sanitizeTabConfigs,
  sanitizeTeacherSharedFile,
  sanitizeUploadedDocument,
  upsertDailyAttendanceRecord,
  upsertMonthlyExamRecord,
} from './src/utils/schoolLogic.ts';

const PORT = 3000;
const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'school-db.json');
const SYNC_COPY_FILE = path.join(DATA_DIR, 'school-sync-copy.json');
const BACKUPS_DIR = path.join(DATA_DIR, 'daily-backups');

interface AdminSession {
  username: string;
  displayName: string;
  role: AdminRole;
}

const activeAdminSessions = new Map<string, AdminSession>();

function hashPassword(plain: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plain, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

function verifyPasswordHash(plain: string, storedHash?: string): boolean {
  if (!storedHash || !storedHash.startsWith('scrypt$')) return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3) return false;
  const [, salt, expectedHex] = parts;
  const derivedBuf = crypto.scryptSync(plain, salt, 64);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (derivedBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(derivedBuf, expectedBuf);
}

function ensureDataDirectories(): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(BACKUPS_DIR, { recursive: true });
}

function getTodayDateString(): string {
  return new Date().toISOString().slice(0, 10);
}

function sanitizeStudentExtraFieldsForTeacher(
  extraFields?: Record<string, string>
): Record<string, string> {
  if (!extraFields) return {};
  const result: Record<string, string> = {};
  for (const [k, v] of Object.entries(extraFields)) {
    const lower = k.toLowerCase();
    if (
      k.includes('قومي') ||
      k.includes('قومى') ||
      k.includes('كلمة السر') ||
      lower.includes('nid') ||
      lower.includes('national') ||
      lower.includes('password')
    ) {
      continue;
    }
    result[k] = v;
  }
  return result;
}

function buildTeacherStudentsSummary(students: StudentRecord[]) {
  return students.map((s) => ({
    code: s.code,
    name: s.name,
    grade: s.grade,
    track: s.track,
    score: s.score,
    attendance: s.attendance,
    notes: s.notes,
    extraFields: sanitizeStudentExtraFieldsForTeacher(s.extraFields),
    monthlyExams: s.monthlyExams || [],
    dailyAttendance: s.dailyAttendance || [],
  }));
}

function loadDatabase(): SchoolDatabase {
  ensureDataDirectories();
  if (!fs.existsSync(DB_FILE)) {
    const initial = createInitialSchoolDatabase();
    const plain = initial.adminAuth.password || 'admin123';
    initial.adminAuth = {
      username: initial.adminAuth.username,
      passwordHash: hashPassword(plain),
    };
    persistDatabase(initial);
    return initial;
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as SchoolDatabase;
    const seed = createInitialSchoolDatabase();

    // Migrate legacy plaintext admin password to scrypt hash automatically
    if (!parsed.adminAuth?.passwordHash) {
      const legacyPass = parsed.adminAuth?.password || 'admin123';
      parsed.adminAuth = {
        username: parsed.adminAuth?.username || 'admin',
        passwordHash: hashPassword(legacyPass),
      };
    } else if (parsed.adminAuth.password) {
      delete parsed.adminAuth.password;
    }

    if (!parsed.siteContent) {
      parsed.siteContent = createDefaultSiteContent();
    } else {
      const defaults = createDefaultSiteContent();
      parsed.siteContent = { ...defaults, ...parsed.siteContent };
    }
    if (!Array.isArray(parsed.schedules) || parsed.schedules.length === 0) {
      parsed.schedules = createDefaultSchedules();
    }
    if (!Array.isArray(parsed.contactMessages)) {
      parsed.contactMessages = seed.contactMessages;
    }
    if (!Array.isArray(parsed.subAdmins)) {
      parsed.subAdmins = [];
    }

    const seedStudentsByCode = new Map(
      seed.students.map((s) => [s.code, s.extraFields])
    );
    const seedTeachersByCode = new Map(
      seed.teachers.map((t) => [t.code, t.extraFields])
    );

    parsed.students = (parsed.students || []).map((s) => {
      const seedExtra = seedStudentsByCode.get(s.code);
      const mergedExtra =
        s.extraFields && Object.keys(s.extraFields).length > 0
          ? { ...(seedExtra || {}), ...s.extraFields }
          : seedExtra || {
              'كود الطالب': s.code,
              'الرقم القومي': s.nid,
              'الاسم': s.name,
              'الصف': s.grade,
              'الشعبة': s.track,
              'الدرجات': s.score,
              'الحضور': s.attendance,
              ...(s.notes ? { 'ملاحظات': s.notes } : {}),
            };
      return {
        ...s,
        password: s.password || '',
        pendingPasswordChange: s.pendingPasswordChange || null,
        extraFields: mergedExtra,
        monthlyExams: Array.isArray(s.monthlyExams)
          ? s.monthlyExams
              .map((item) => sanitizeMonthlyExamRecord(item))
              .filter((item): item is MonthlyExamRecord => item !== null)
          : [],
        dailyAttendance: Array.isArray(s.dailyAttendance)
          ? s.dailyAttendance
              .map((item) => sanitizeDailyAttendanceRecord(item))
              .filter((item): item is DailyAttendanceRecord => item !== null)
              .sort((a, b) => b.date.localeCompare(a.date))
          : [],
      };
    });

    parsed.teachers = (parsed.teachers || []).map((t) => {
      const seedExtra = seedTeachersByCode.get(t.code);
      const mergedExtra =
        t.extraFields && Object.keys(t.extraFields).length > 0
          ? { ...(seedExtra || {}), ...t.extraFields }
          : seedExtra || {
              'كود المعلم': t.code,
              'الرقم القومي': t.nid,
              'الاسم': t.name,
              'المادة': t.subject,
              'الصفوف': t.grades,
              'الهاتف': t.phone,
            };
      return {
        ...t,
        password: t.password || '',
        pendingPasswordChange: t.pendingPasswordChange || null,
        statusSheetDoc: sanitizeUploadedDocument(t.statusSheetDoc),
        salarySlipDoc: sanitizeUploadedDocument(t.salarySlipDoc),
        extraFields: mergedExtra,
      };
    });

    parsed.teacherSharedFiles = Array.isArray(parsed.teacherSharedFiles)
      ? parsed.teacherSharedFiles
          .map((item) => sanitizeTeacherSharedFile(item))
          .filter((item): item is TeacherSharedFile => item !== null)
      : [];

    return parsed;
  } catch {
    const initial = createInitialSchoolDatabase();
    initial.adminAuth = {
      username: initial.adminAuth.username,
      passwordHash: hashPassword(initial.adminAuth.password || 'admin123'),
    };
    persistDatabase(initial);
    return initial;
  }
}

function persistDatabase(db: SchoolDatabase): void {
  ensureDataDirectories();
  const today = getTodayDateString();
  db.lastUpdated = new Date().toLocaleString('ar-EG');
  db.lastDailyBackupDate = today;

  const serialized = JSON.stringify(db, null, 2);
  fs.writeFileSync(DB_FILE, serialized, 'utf-8');
  fs.writeFileSync(SYNC_COPY_FILE, serialized, 'utf-8');

  const dailyFile = path.join(BACKUPS_DIR, `${today}.json`);
  fs.writeFileSync(dailyFile, serialized, 'utf-8');
}

function appendLog(
  db: SchoolDatabase,
  actor: string,
  role: ActivityLogEntry['role'],
  action: string,
  details: string
): void {
  const entry: ActivityLogEntry = {
    id: `log-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    time: new Date().toLocaleString('ar-EG'),
    actor,
    role,
    action,
    details,
  };
  db.logs.unshift(entry);
  if (db.logs.length > 500) {
    db.logs = db.logs.slice(0, 500);
  }
}

function listDailyBackups(): DailyBackupInfo[] {
  ensureDataDirectories();
  const files = fs
    .readdirSync(BACKUPS_DIR)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .reverse();

  return files.map((filename) => {
    const full = path.join(BACKUPS_DIR, filename);
    const stats = fs.statSync(full);
    return {
      date: filename.replace('.json', ''),
      filename,
      sizeBytes: stats.size,
      updatedAt: stats.mtime.toLocaleString('ar-EG'),
    };
  });
}

function toPublicPayload(db: SchoolDatabase): PublicSchoolPayload {
  return {
    schoolName: db.schoolName,
    logo: db.logo,
    lastUpdated: db.lastUpdated,
    tabs: db.tabs,
    siteContent: db.siteContent,
    schedules: db.schedules,
    activities: db.activities,
    news: db.news,
    stats: {
      studentsCount: db.students.length,
      teachersCount: db.teachers.length,
      activitiesCount: db.activities.length,
      newsCount: db.news.length,
    },
  };
}

function toAdminPayload(
  db: SchoolDatabase,
  session: AdminSession
): AdminStatePayload {
  const canViewPeople =
    session.role === 'super' || session.role === 'students_staff';

  return {
    schoolName: db.schoolName,
    logo: db.logo,
    adminUsername: db.adminAuth.username,
    currentAdminRole: session.role,
    currentAdminName: session.displayName,
    subAdmins:
      session.role === 'super'
        ? db.subAdmins.map(({ passwordHash: _hash, ...rest }) => rest)
        : [],
    lastUpdated: db.lastUpdated,
    lastDailyBackupDate: db.lastDailyBackupDate,
    tabs: db.tabs,
    siteContent: db.siteContent,
    schedules: db.schedules,
    contactMessages: canViewPeople ? db.contactMessages : [],
    students: canViewPeople ? db.students : [],
    teachers: canViewPeople ? db.teachers : [],
    teacherSharedFiles: canViewPeople ? db.teacherSharedFiles || [] : [],
    activities: db.activities,
    news: db.news,
    logs: session.role === 'super' ? db.logs : db.logs.slice(0, 50),
    dailyBackups: session.role === 'super' ? listDailyBackups() : [],
    syncCopyUpdatedAt:
      session.role === 'super' && fs.existsSync(SYNC_COPY_FILE)
        ? fs.statSync(SYNC_COPY_FILE).mtime.toLocaleString('ar-EG')
        : db.lastUpdated,
    syncCopySizeBytes:
      session.role === 'super' && fs.existsSync(SYNC_COPY_FILE)
        ? fs.statSync(SYNC_COPY_FILE).size
        : 0,
  };
}

interface AuthenticatedRequest extends Request {
  adminSession?: AdminSession;
}

function requireAdminAuth(allowedRoles?: AdminRole[]) {
  return (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ): void => {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : '';
    const session = token ? activeAdminSessions.get(token) : undefined;
    if (!session) {
      res.status(401).json({ error: 'يرجى تسجيل الدخول كمسؤول للموقع.' });
      return;
    }
    if (allowedRoles && !allowedRoles.includes(session.role)) {
      res.status(403).json({ error: 'ليس لديك صلاحية تنفيذ هذا الإجراء.' });
      return;
    }
    req.adminSession = session;
    next();
  };
}

async function startServer(): Promise<void> {
  let db = loadDatabase();
  persistDatabase(db);

  const app = express();
  app.use(express.json({ limit: '60mb' }));

  // Public school state (never leaks passwords or NIDs)
  app.get('/api/public', (_req, res) => {
    db = loadDatabase();
    res.json(toPublicPayload(db));
  });

  // Student login (code + nid + personal password set on first login)
  app.post('/api/student/login', (req, res) => {
    const code = String(req.body?.code || '').trim();
    const nid = String(req.body?.nid || '').trim();
    const password = String(req.body?.password || '').trim();
    if (!code || !nid || !password) {
      res.status(400).json({
        error: 'يرجى إدخال كود الطالب والرقم القومي وكلمة السر الخاصة.',
      });
      return;
    }

    db = loadDatabase();
    const authResult = authenticatePortalUser(db.students, code, nid, password);

    if (authResult.status === 'invalid_credentials') {
      appendLog(
        db,
        'زائر (طالب)',
        'student',
        'محاولة دخول فاشلة',
        `كود الطالب المدخل: ${code}`
      );
      persistDatabase(db);
      res.status(401).json({
        error:
          'بيانات الدخول غير مطابقة لملف الطلاب المعتمد. تأكد من كود الطالب والرقم القومي.',
      });
      return;
    }

    if (authResult.status === 'password_too_short') {
      res.status(400).json({
        error:
          'هذه أول مرة لتسجيل دخولك؛ يرجى إدخال كلمة سر خاصة لا تقل عن 4 أحرف في الخانة الثالثة لحفظها.',
      });
      return;
    }

    if (authResult.status === 'wrong_password') {
      appendLog(
        db,
        `طالب (${code})`,
        'student',
        'كلمة سر خاطئة',
        'إدخال كلمة سر غير مطابقة لكلمة السر المسجلة'
      );
      persistDatabase(db);
      res.status(401).json({
        error:
          'كلمة السر الخاصة غير صحيحة. يمكنك مراجعة مسؤول الموقع لاسترجاعها أو الموافقة على تغييرها.',
      });
      return;
    }

    const firstTimeSetup = authResult.status === 'first_login_set';
    if (firstTimeSetup) {
      const idx = db.students.findIndex((s) => s.code === authResult.record.code);
      if (idx >= 0) {
        db.students[idx] = authResult.record;
      }
      appendLog(
        db,
        `طالب: ${authResult.record.name}`,
        'student',
        'تعيين كلمة سر الطالب لأول مرة',
        `الكود: ${authResult.record.code} · ${authResult.record.grade}`
      );
    } else {
      appendLog(
        db,
        `طالب: ${authResult.record.name}`,
        'student',
        'تسجيل دخول بوابة الطالب',
        `الكود: ${authResult.record.code} · ${authResult.record.grade}`
      );
    }

    persistDatabase(db);
    const { password: _hiddenPass, pendingPasswordChange, ...safeStudent } =
      authResult.record;
    res.json({
      student: {
        ...safeStudent,
        pendingPasswordChange: pendingPasswordChange
          ? { requestedAt: pendingPasswordChange.requestedAt }
          : null,
      },
      firstTimeSetup,
    });
  });

  // Student requests password change (requires Admin approval before taking effect)
  app.post('/api/student/request-password-change', (req, res) => {
    const code = String(req.body?.code || '').trim();
    const nid = String(req.body?.nid || '').trim();
    const currentPassword = String(req.body?.currentPassword || '').trim();
    const newPassword = String(req.body?.newPassword || '').trim();

    if (!code || !nid || !currentPassword || newPassword.length < 4) {
      res.status(400).json({
        error: 'يرجى إدخال كلمة السر الحالية وكلمة سر جديدة لا تقل عن 4 أحرف.',
      });
      return;
    }

    db = loadDatabase();
    const authResult = authenticatePortalUser(
      db.students,
      code,
      nid,
      currentPassword
    );
    if (authResult.status !== 'authenticated') {
      res.status(401).json({ error: 'كلمة السر الحالية غير صحيحة.' });
      return;
    }

    const idx = db.students.findIndex((s) => s.code === authResult.record.code);
    if (idx < 0) {
      res.status(404).json({ error: 'سجل الطالب غير موجود.' });
      return;
    }

    const pending = {
      requestedPassword: newPassword,
      requestedAt: new Date().toLocaleString('ar-EG'),
    };
    db.students[idx].pendingPasswordChange = pending;
    appendLog(
      db,
      `طالب: ${db.students[idx].name}`,
      'student',
      'طلب تغيير كلمة السر (معلق)',
      `الكود: ${db.students[idx].code} · بانتظار موافقة مسؤول الموقع`
    );
    persistDatabase(db);
    res.json({
      ok: true,
      pendingPasswordChange: { requestedAt: pending.requestedAt },
    });
  });

  // Teacher login (code + nid + personal password set on first login)
  app.post('/api/teacher/login', (req, res) => {
    const code = String(req.body?.code || '').trim();
    const nid = String(req.body?.nid || '').trim();
    const password = String(req.body?.password || '').trim();
    if (!code || !nid || !password) {
      res.status(400).json({
        error: 'يرجى إدخال كود المعلم والرقم القومي وكلمة السر الخاصة.',
      });
      return;
    }

    db = loadDatabase();
    const authResult = authenticatePortalUser(db.teachers, code, nid, password);

    if (authResult.status === 'invalid_credentials') {
      appendLog(
        db,
        'زائر (معلم)',
        'teacher',
        'محاولة دخول فاشلة',
        `كود المعلم المدخل: ${code}`
      );
      persistDatabase(db);
      res.status(401).json({
        error:
          'بيانات المعلم غير مطابقة لملف المعلمين المعتمد. تأكد من كود المعلم والرقم القومي.',
      });
      return;
    }

    if (authResult.status === 'password_too_short') {
      res.status(400).json({
        error:
          'هذه أول مرة لتسجيل دخولك؛ يرجى إدخال كلمة سر خاصة لا تقل عن 4 أحرف في الخانة الثالثة لحفظها.',
      });
      return;
    }

    if (authResult.status === 'wrong_password') {
      appendLog(
        db,
        `معلم (${code})`,
        'teacher',
        'كلمة سر خاطئة',
        'إدخال كلمة سر غير مطابقة لكلمة السر المسجلة'
      );
      persistDatabase(db);
      res.status(401).json({
        error:
          'كلمة السر الخاصة غير صحيحة. يمكنك مراجعة مسؤول الموقع لاسترجاعها أو الموافقة على تغييرها.',
      });
      return;
    }

    const firstTimeSetup = authResult.status === 'first_login_set';
    if (firstTimeSetup) {
      const idx = db.teachers.findIndex((t) => t.code === authResult.record.code);
      if (idx >= 0) {
        db.teachers[idx] = authResult.record;
      }
      appendLog(
        db,
        `معلم: ${authResult.record.name}`,
        'teacher',
        'تعيين كلمة سر المعلم لأول مرة',
        `الكود: ${authResult.record.code} · مادة ${authResult.record.subject}`
      );
    } else {
      appendLog(
        db,
        `معلم: ${authResult.record.name}`,
        'teacher',
        'تسجيل دخول بوابة المعلم',
        `الكود: ${authResult.record.code} · مادة ${authResult.record.subject}`
      );
    }

    persistDatabase(db);

    const studentsSummary = buildTeacherStudentsSummary(db.students);

    const { password: _hiddenPass, pendingPasswordChange, ...safeTeacher } =
      authResult.record;
    res.json({
      teacher: {
        ...safeTeacher,
        pendingPasswordChange: pendingPasswordChange
          ? { requestedAt: pendingPasswordChange.requestedAt }
          : null,
      },
      firstTimeSetup,
      students: studentsSummary,
      sharedFiles: db.teacherSharedFiles || [],
    });
  });

  // Teacher requests password change (requires Admin approval before taking effect)
  app.post('/api/teacher/request-password-change', (req, res) => {
    const code = String(req.body?.code || '').trim();
    const nid = String(req.body?.nid || '').trim();
    const currentPassword = String(req.body?.currentPassword || '').trim();
    const newPassword = String(req.body?.newPassword || '').trim();

    if (!code || !nid || !currentPassword || newPassword.length < 4) {
      res.status(400).json({
        error: 'يرجى إدخال كلمة السر الحالية وكلمة سر جديدة لا تقل عن 4 أحرف.',
      });
      return;
    }

    db = loadDatabase();
    const authResult = authenticatePortalUser(
      db.teachers,
      code,
      nid,
      currentPassword
    );
    if (authResult.status !== 'authenticated') {
      res.status(401).json({ error: 'كلمة السر الحالية غير صحيحة.' });
      return;
    }

    const idx = db.teachers.findIndex((t) => t.code === authResult.record.code);
    if (idx < 0) {
      res.status(404).json({ error: 'سجل المعلم غير موجود.' });
      return;
    }

    const pending = {
      requestedPassword: newPassword,
      requestedAt: new Date().toLocaleString('ar-EG'),
    };
    db.teachers[idx].pendingPasswordChange = pending;
    appendLog(
      db,
      `معلم: ${db.teachers[idx].name}`,
      'teacher',
      'طلب تغيير كلمة السر (معلق)',
      `الكود: ${db.teachers[idx].code} · بانتظار موافقة مسؤول الموقع`
    );
    persistDatabase(db);
    res.json({
      ok: true,
      pendingPasswordChange: { requestedAt: pending.requestedAt },
    });
  });

  // Teacher updates student score/notes from Teacher Portal
  app.put('/api/teacher/update-student', (req, res) => {
    const teacherCode = String(req.body?.teacherCode || '').trim();
    const teacherNid = String(req.body?.teacherNid || '').trim();
    const teacherPassword = String(req.body?.teacherPassword || '').trim();
    const studentCode = String(req.body?.studentCode || '').trim();
    const nextScore = String(req.body?.score || '').trim();
    const nextNotes = String(req.body?.notes || '').trim();

    db = loadDatabase();
    const authResult = authenticatePortalUser(
      db.teachers,
      teacherCode,
      teacherNid,
      teacherPassword
    );
    if (authResult.status !== 'authenticated') {
      res.status(401).json({ error: 'جلسة المعلم غير صالحة لتعديل بيانات الطالب.' });
      return;
    }

    const stIdx = db.students.findIndex((s) => s.code === studentCode);
    if (stIdx < 0) {
      res.status(404).json({ error: 'لم يتم العثور على الطالب المطلوب.' });
      return;
    }

    const student = db.students[stIdx];
    const updatedScore = nextScore || student.score;
    db.students[stIdx] = {
      ...student,
      score: updatedScore,
      notes: nextNotes,
      extraFields: {
        ...(student.extraFields || {}),
        'الدرجات': updatedScore,
        ...(nextNotes ? { 'ملاحظات': nextNotes } : {}),
      },
    };

    appendLog(
      db,
      `معلم: ${authResult.record.name}`,
      'teacher',
      'تحديث تقييم وملاحظات طالب',
      `الطالب: ${student.name} (${student.code}) · التقدير: ${updatedScore}`
    );
    persistDatabase(db);

    const studentsSummary = buildTeacherStudentsSummary(db.students);

    res.json({ ok: true, students: studentsSummary });
  });

  // Teacher batch records Monthly Exam scores for a class/grade
  app.post('/api/teacher/monthly-exams', (req, res) => {
    const teacherCode = String(req.body?.teacherCode || '').trim();
    const teacherNid = String(req.body?.teacherNid || '').trim();
    const teacherPassword = String(req.body?.teacherPassword || '').trim();
    const month = String(req.body?.month || '').trim().slice(0, 40);
    const subject = String(req.body?.subject || '').trim().slice(0, 80);
    const maxScore = Number(req.body?.maxScore);
    const entries = req.body?.entries as
      | Array<{ studentCode?: string; score?: number | string; notes?: string }>
      | undefined;

    if (!month || !subject || !Number.isFinite(maxScore) || maxScore <= 0) {
      res.status(400).json({
        error: 'يرجى تحديد الشهر والمادة والدرجة العظمى للاختبار بشكل صحيح.',
      });
      return;
    }

    if (!Array.isArray(entries) || entries.length === 0) {
      res.status(400).json({ error: 'لا توجد درجات طلاب لإرسالها.' });
      return;
    }

    db = loadDatabase();
    const authResult = authenticatePortalUser(
      db.teachers,
      teacherCode,
      teacherNid,
      teacherPassword
    );
    if (authResult.status !== 'authenticated') {
      res.status(401).json({
        error: 'جلسة المعلم غير صالحة لحفظ درجات الاختبارات الشهرية.',
      });
      return;
    }

    const teacher = authResult.record;
    const nowLabel = new Date().toLocaleDateString('ar-EG');
    let savedCount = 0;

    for (const item of entries) {
      if (!item || typeof item !== 'object') continue;
      const stCode = String(item.studentCode || '').trim();
      const rawScore = item.score;
      if (rawScore === '' || rawScore === null || rawScore === undefined) {
        continue;
      }
      const numericScore = Number(rawScore);
      if (
        !Number.isFinite(numericScore) ||
        numericScore < 0 ||
        numericScore > maxScore
      ) {
        res.status(400).json({
          error: `درجة الطالب (${stCode}) غير صالحة؛ يجب أن تكون بين 0 و ${maxScore}.`,
        });
        return;
      }

      const stIdx = db.students.findIndex((s) => s.code === stCode);
      if (stIdx < 0) continue;

      const sanitized = sanitizeMonthlyExamRecord({
        id: `exam-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        month,
        subject,
        score: numericScore,
        maxScore,
        notes: item.notes,
        teacherName: teacher.name,
        recordedAt: nowLabel,
      });
      if (!sanitized) continue;

      db.students[stIdx].monthlyExams = upsertMonthlyExamRecord(
        db.students[stIdx].monthlyExams || [],
        sanitized
      );
      savedCount++;
    }

    if (savedCount === 0) {
      res.status(400).json({
        error: 'يرجى إدخال درجة واحدة على الأقل قبل الحفظ.',
      });
      return;
    }

    appendLog(
      db,
      `معلم: ${teacher.name}`,
      'teacher',
      'رصد درجات الاختبارات الشهرية',
      `الشهر: ${month} · المادة: ${subject} · الدرجة العظمى: ${maxScore} · طلاب مرصودون: ${savedCount}`
    );
    persistDatabase(db);

    res.json({
      ok: true,
      savedCount,
      students: buildTeacherStudentsSummary(db.students),
    });
  });

  // Teacher batch records Daily Attendance for a class/grade
  app.post('/api/teacher/daily-attendance', (req, res) => {
    const teacherCode = String(req.body?.teacherCode || '').trim();
    const teacherNid = String(req.body?.teacherNid || '').trim();
    const teacherPassword = String(req.body?.teacherPassword || '').trim();
    const date = String(req.body?.date || '').trim();
    const entries = req.body?.entries as
      | Array<{ studentCode?: string; status?: string; notes?: string }>
      | undefined;

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      res.status(400).json({ error: 'يرجى اختيار تاريخ صحيح بصيغة YYYY-MM-DD.' });
      return;
    }

    if (!Array.isArray(entries) || entries.length === 0) {
      res.status(400).json({ error: 'لا توجد حالات حضور طلاب لحفظها.' });
      return;
    }

    db = loadDatabase();
    const authResult = authenticatePortalUser(
      db.teachers,
      teacherCode,
      teacherNid,
      teacherPassword
    );
    if (authResult.status !== 'authenticated') {
      res.status(401).json({
        error: 'جلسة المعلم غير صالحة لتسجيل الحضور والغياب اليومي.',
      });
      return;
    }

    const teacher = authResult.record;
    let savedCount = 0;

    for (const item of entries) {
      if (!item || typeof item !== 'object') continue;
      const stCode = String(item.studentCode || '').trim();
      const stIdx = db.students.findIndex((s) => s.code === stCode);
      if (stIdx < 0) continue;

      const sanitized = sanitizeDailyAttendanceRecord({
        date,
        status: item.status,
        notes: item.notes,
        recordedBy: teacher.name,
      });
      if (!sanitized) continue;

      const student = db.students[stIdx];
      const nextLog = upsertDailyAttendanceRecord(
        student.dailyAttendance || [],
        sanitized
      );
      const nextRate = computeAttendancePercentage(nextLog, student.attendance);
      const nextExtra = { ...(student.extraFields || {}) };
      if ('نسبة الحضور' in nextExtra) {
        nextExtra['نسبة الحضور'] = nextRate;
      } else {
        nextExtra['الحضور'] = nextRate;
      }

      db.students[stIdx] = {
        ...student,
        attendance: nextRate,
        extraFields: nextExtra,
        dailyAttendance: nextLog,
      };
      savedCount++;
    }

    if (savedCount === 0) {
      res.status(400).json({ error: 'تعذر حفظ أي حالة حضور صالحة.' });
      return;
    }

    appendLog(
      db,
      `معلم: ${teacher.name}`,
      'teacher',
      'تسجيل الحضور والغياب اليومي',
      `التاريخ: ${date} · عدد الطلاب المسجلين: ${savedCount}`
    );
    persistDatabase(db);

    res.json({
      ok: true,
      savedCount,
      students: buildTeacherStudentsSummary(db.students),
    });
  });

  // Public contact message submission -> saves to Inbox + Activity Log
  app.post('/api/contact', (req, res) => {
    const name = String(req.body?.name || '').trim();
    const phone = String(req.body?.phone || '').trim();
    const message = String(req.body?.message || '').trim();
    if (!name || !phone || !message) {
      res.status(400).json({ error: 'يرجى استكمال الاسم والهاتف والرسالة.' });
      return;
    }

    db = loadDatabase();
    const newMsg: ContactMessage = {
      id: `msg-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      time: new Date().toLocaleString('ar-EG'),
      name,
      phone,
      message,
      status: 'جديدة',
    };
    db.contactMessages.unshift(newMsg);

    appendLog(
      db,
      `زائر: ${name}`,
      'visitor',
      'رسالة تواصل جديدة',
      `الهاتف: ${phone} · الرسالة: ${message}`
    );
    persistDatabase(db);
    res.json({ ok: true });
  });

  // Admin & Sub-Admin Login (verified via scrypt hashes)
  app.post('/api/admin/login', (req, res) => {
    const username = String(req.body?.username || '').trim();
    const password = String(req.body?.password || '').trim();

    db = loadDatabase();

    let session: AdminSession | null = null;

    if (
      username === db.adminAuth.username &&
      verifyPasswordHash(password, db.adminAuth.passwordHash)
    ) {
      session = {
        username: db.adminAuth.username,
        displayName: 'مسؤول الموقع الرئيسي',
        role: 'super',
      };
    } else {
      const matchedSub = db.subAdmins.find(
        (sub) =>
          sub.username === username &&
          verifyPasswordHash(password, sub.passwordHash)
      );
      if (matchedSub) {
        session = {
          username: matchedSub.username,
          displayName: matchedSub.displayName,
          role: matchedSub.role,
        };
      }
    }

    if (!session) {
      appendLog(
        db,
        `مجهول (${username || 'فارغ'})`,
        'admin',
        'محاولة دخول فاشلة للإدارة',
        'اسم مستخدم أو كلمة مرور خاطئة'
      );
      persistDatabase(db);
      res.status(401).json({ error: 'اسم المستخدم أو كلمة المرور غير صحيحة.' });
      return;
    }

    const token = crypto.randomBytes(24).toString('hex');
    activeAdminSessions.set(token, session);
    appendLog(
      db,
      `${session.displayName} (${session.username})`,
      'admin',
      'تسجيل دخول لوحة الإدارة',
      `تم فتح جلسة الإدارة بنجاح (${session.role})`
    );
    persistDatabase(db);

    res.json({
      token,
      adminState: toAdminPayload(db, session),
      publicState: toPublicPayload(db),
    });
  });

  app.post('/api/admin/logout', requireAdminAuth(), (req, res) => {
    const token = (req.headers.authorization || '').slice(7).trim();
    activeAdminSessions.delete(token);
    res.json({ ok: true });
  });

  app.get(
    '/api/admin/state',
    requireAdminAuth(),
    (req: AuthenticatedRequest, res) => {
      db = loadDatabase();
      res.json(toAdminPayload(db, req.adminSession!));
    }
  );

  // Admin Unified Lookup by Code OR National ID (returns full data + password)
  app.post(
    '/api/admin/lookup',
    requireAdminAuth(['super', 'students_staff']),
    (req: AuthenticatedRequest, res) => {
      const query = String(req.body?.query || '').trim();
      if (!query) {
        res.status(400).json({ error: 'يرجى إدخال الكود أو الرقم القومي للاستعلام.' });
        return;
      }
      db = loadDatabase();
      const found = findPersonByCodeOrNid(db.students, db.teachers, query);
      appendLog(
        db,
        req.adminSession!.displayName,
        'admin',
        'استعلام إداري شامل',
        `البحث عن: ${query} · طلاب: ${found.students.length} · معلمون: ${found.teachers.length}`
      );
      persistDatabase(db);
      res.json(found);
    }
  );

  // Admin Approval / Rejection of Student or Teacher Password Change Request
  app.post(
    '/api/admin/approve-password',
    requireAdminAuth(['super', 'students_staff']),
    (req: AuthenticatedRequest, res) => {
      const kind = req.body?.kind as 'student' | 'teacher';
      const code = String(req.body?.code || '').trim();
      const approve = Boolean(req.body?.approve);

      db = loadDatabase();
      if (kind === 'student') {
        const idx = db.students.findIndex((s) => s.code === code);
        if (idx < 0 || !db.students[idx].pendingPasswordChange) {
          res.status(404).json({ error: 'لا يوجد طلب تغيير كلمة سر معلق لهذا الطالب.' });
          return;
        }
        const student = db.students[idx];
        const reqPass = student.pendingPasswordChange!.requestedPassword;
        if (approve) {
          student.password = reqPass;
        }
        student.pendingPasswordChange = null;
        appendLog(
          db,
          req.adminSession!.displayName,
          'admin',
          approve ? 'الموافقة على تغيير كلمة سر طالب' : 'رفض طلب تغيير كلمة سر طالب',
          `الطالب: ${student.name} (${student.code})`
        );
      } else {
        const idx = db.teachers.findIndex((t) => t.code === code);
        if (idx < 0 || !db.teachers[idx].pendingPasswordChange) {
          res.status(404).json({ error: 'لا يوجد طلب تغيير كلمة سر معلق لهذا المعلم.' });
          return;
        }
        const teacher = db.teachers[idx];
        const reqPass = teacher.pendingPasswordChange!.requestedPassword;
        if (approve) {
          teacher.password = reqPass;
        }
        teacher.pendingPasswordChange = null;
        appendLog(
          db,
          req.adminSession!.displayName,
          'admin',
          approve ? 'الموافقة على تغيير كلمة سر معلم' : 'رفض طلب تغيير كلمة سر معلم',
          `المعلم: ${teacher.name} (${teacher.code})`
        );
      }

      persistDatabase(db);
      res.json({
        adminState: toAdminPayload(db, req.adminSession!),
        publicState: toPublicPayload(db),
      });
    }
  );

  app.put(
    '/api/admin/students',
    requireAdminAuth(['super', 'students_staff']),
    (req: AuthenticatedRequest, res) => {
      const students = req.body?.students as StudentRecord[] | undefined;
      const summary = String(req.body?.logDetails || 'تحديث بيانات الطلاب');
      if (!Array.isArray(students)) {
        res.status(400).json({ error: 'صيغة بيانات الطلاب غير صالحة.' });
        return;
      }
      db = loadDatabase();
      const existingByCode = new Map(db.students.map((s) => [s.code, s]));
      db.students = students.map((s) => {
        const prev = existingByCode.get(s.code);
        return {
          ...s,
          monthlyExams:
            s.monthlyExams !== undefined
              ? s.monthlyExams
                  .map((item) => sanitizeMonthlyExamRecord(item))
                  .filter((item): item is MonthlyExamRecord => item !== null)
              : prev?.monthlyExams ?? [],
          dailyAttendance:
            s.dailyAttendance !== undefined
              ? s.dailyAttendance
                  .map((item) => sanitizeDailyAttendanceRecord(item))
                  .filter((item): item is DailyAttendanceRecord => item !== null)
                  .sort((a, b) => b.date.localeCompare(a.date))
              : prev?.dailyAttendance ?? [],
        };
      });
      appendLog(
        db,
        req.adminSession!.displayName,
        'admin',
        'تحديث سجل الطلاب',
        summary
      );
      persistDatabase(db);
      res.json({
        adminState: toAdminPayload(db, req.adminSession!),
        publicState: toPublicPayload(db),
      });
    }
  );

  app.put(
    '/api/admin/teachers',
    requireAdminAuth(['super', 'students_staff']),
    (req: AuthenticatedRequest, res) => {
      const teachers = req.body?.teachers as TeacherRecord[] | undefined;
      const summary = String(req.body?.logDetails || 'تحديث بيانات المعلمين');
      if (!Array.isArray(teachers)) {
        res.status(400).json({ error: 'صيغة بيانات المعلمين غير صالحة.' });
        return;
      }
      db = loadDatabase();
      const existingByCode = new Map(db.teachers.map((t) => [t.code, t]));
      db.teachers = teachers.map((t) => {
        const prev = existingByCode.get(t.code);
        return {
          ...t,
          statusSheetDoc:
            t.statusSheetDoc === null
              ? null
              : t.statusSheetDoc !== undefined
              ? sanitizeUploadedDocument(t.statusSheetDoc)
              : prev?.statusSheetDoc ?? null,
          salarySlipDoc:
            t.salarySlipDoc === null
              ? null
              : t.salarySlipDoc !== undefined
              ? sanitizeUploadedDocument(t.salarySlipDoc)
              : prev?.salarySlipDoc ?? null,
        };
      });
      appendLog(
        db,
        req.adminSession!.displayName,
        'admin',
        'تحديث سجل المعلمين',
        summary
      );
      persistDatabase(db);
      res.json({
        adminState: toAdminPayload(db, req.adminSession!),
        publicState: toPublicPayload(db),
      });
    }
  );

  // Upload or remove individual Status Sheet / Salary Slip for a single teacher
  app.put(
    '/api/admin/teachers/:code/documents',
    requireAdminAuth(['super', 'students_staff']),
    (req: AuthenticatedRequest, res) => {
      const teacherCode = String(req.params.code || '').trim();
      const kind = req.body?.kind as 'statusSheet' | 'salarySlip';
      const rawDoc = req.body?.document;

      if (kind !== 'statusSheet' && kind !== 'salarySlip') {
        res.status(400).json({ error: 'نوع المستند غير صالح.' });
        return;
      }

      db = loadDatabase();
      const idx = db.teachers.findIndex((t) => t.code.trim() === teacherCode);
      if (idx < 0) {
        res.status(404).json({ error: 'لم يتم العثور على المعلم المطلوب.' });
        return;
      }

      const teacher = db.teachers[idx];
      if (rawDoc === null) {
        if (kind === 'statusSheet') {
          teacher.statusSheetDoc = null;
        } else {
          teacher.salarySlipDoc = null;
        }
        appendLog(
          db,
          req.adminSession!.displayName,
          'admin',
          kind === 'statusSheet'
            ? 'إزالة صحيفة الحالة الفردية للمعلم'
            : 'إزالة مفردات المرتب الفردية للمعلم',
          `المعلم: ${teacher.name} (${teacher.code})`
        );
      } else {
        const sanitized = sanitizeUploadedDocument(rawDoc);
        if (!sanitized) {
          res.status(400).json({
            error:
              'صيغة الملف غير مدعومة أو تجاوز الحجم المسموح (PDF أو صورة PNG/JPG/WEBP حتى 4 ميجابايت).',
          });
          return;
        }
        if (kind === 'statusSheet') {
          teacher.statusSheetDoc = sanitized;
        } else {
          teacher.salarySlipDoc = sanitized;
        }
        appendLog(
          db,
          req.adminSession!.displayName,
          'admin',
          kind === 'statusSheet'
            ? 'رفع صحيفة حالة فردية للمعلم'
            : 'رفع مفردات مرتب فردية للمعلم',
          `المعلم: ${teacher.name} (${teacher.code}) · الملف: ${sanitized.fileName}`
        );
      }

      persistDatabase(db);
      res.json({
        adminState: toAdminPayload(db, req.adminSession!),
        publicState: toPublicPayload(db),
      });
    }
  );

  // Bulk distribute Status Sheets & Salary Slips from a single combined file matched by teacher name
  app.post(
    '/api/admin/teachers/bulk-documents',
    requireAdminAuth(['super', 'students_staff']),
    (req: AuthenticatedRequest, res) => {
      const rawItems = req.body?.items as
        | Array<{
            teacherCode?: string;
            kind?: 'statusSheet' | 'salarySlip';
            document?: unknown;
            extraFields?: Record<string, string>;
          }>
        | undefined;
      const sourceFileName = String(
        req.body?.sourceFileName || 'ملف مجمع'
      ).slice(0, 140);

      if (!Array.isArray(rawItems) || rawItems.length === 0) {
        res.status(400).json({
          error: 'لا توجد مستندات مطابقة لاعتمادها وتوزيعها على المعلمين.',
        });
        return;
      }

      db = loadDatabase();
      const updatedCodes = new Set<string>();
      let statusCount = 0;
      let salaryCount = 0;

      for (const entry of rawItems) {
        if (!entry || typeof entry !== 'object') continue;
        const teacherCode = String(entry.teacherCode || '').trim();
        const kind = entry.kind;
        if (
          !teacherCode ||
          (kind !== 'statusSheet' && kind !== 'salarySlip')
        ) {
          continue;
        }
        const idx = db.teachers.findIndex(
          (t) => t.code.trim() === teacherCode
        );
        if (idx < 0) continue;

        const teacher = db.teachers[idx];
        let applied = false;

        if (entry.document) {
          const sanitized = sanitizeUploadedDocument(entry.document);
          if (sanitized) {
            if (kind === 'statusSheet') {
              teacher.statusSheetDoc = sanitized;
              statusCount++;
            } else {
              teacher.salarySlipDoc = sanitized;
              salaryCount++;
            }
            applied = true;
          }
        }

        if (entry.extraFields && typeof entry.extraFields === 'object') {
          const cleanExtra: Record<string, string> = {};
          for (const [k, v] of Object.entries(entry.extraFields)) {
            const key = String(k || '').trim().slice(0, 80);
            const lower = key.toLowerCase();
            if (
              !key ||
              lower.includes('password') ||
              key.includes('كلمة السر') ||
              key.includes('كلمة المرور')
            ) {
              continue;
            }
            const val = String(v ?? '').trim().slice(0, 300);
            if (val !== '') {
              cleanExtra[key] = val;
            }
          }
          if (Object.keys(cleanExtra).length > 0) {
            teacher.extraFields = {
              ...(teacher.extraFields || {}),
              ...cleanExtra,
            };
            if (kind === 'statusSheet') statusCount++;
            else salaryCount++;
            applied = true;
          }
        }

        if (applied) {
          updatedCodes.add(teacher.code);
        }
      }

      if (updatedCodes.size === 0) {
        res.status(400).json({
          error:
            'تعذر تطبيق أي مستند على سجلات المعلمين. تأكد من اختيار المعلم وصلاحية الملفات.',
        });
        return;
      }

      appendLog(
        db,
        req.adminSession!.displayName,
        'admin',
        'توزيع جماعي لصحف الحالة ومفردات المرتب حسب الاسم',
        `الملف: ${sourceFileName} · معلمون محدثون: ${updatedCodes.size} · صحف حالة: ${statusCount} · مفردات مرتب: ${salaryCount}`
      );
      persistDatabase(db);
      res.json({
        ok: true,
        updatedTeachersCount: updatedCodes.size,
        statusCount,
        salaryCount,
        adminState: toAdminPayload(db, req.adminSession!),
        publicState: toPublicPayload(db),
      });
    }
  );

  // Admin upload & deletion of shared teacher files (grade lists, term work sheets, etc.)
  app.post(
    '/api/admin/teacher-shared-files',
    requireAdminAuth(['super', 'students_staff', 'content_editor']),
    (req: AuthenticatedRequest, res) => {
      db = loadDatabase();
      const id = `tf-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
      const sanitized = sanitizeTeacherSharedFile({
        ...(req.body || {}),
        id,
        uploadedAt: new Date().toLocaleString('ar-EG'),
        uploadedBy: req.adminSession!.displayName,
      });

      if (!sanitized) {
        res.status(400).json({
          error:
            'يرجى إدخال عنوان الملف واختيار ملف صالح (PDF أو Excel أو CSV أو صورة PNG/JPG/WEBP حتى 5 ميجابايت).',
        });
        return;
      }

      db.teacherSharedFiles = [sanitized, ...(db.teacherSharedFiles || [])];
      appendLog(
        db,
        req.adminSession!.displayName,
        'admin',
        'رفع ملف إضافي للمعلمين',
        `${sanitized.category}: ${sanitized.title} (${sanitized.gradeScope}${
          sanitized.classScope ? ` · فصل ${sanitized.classScope}` : ''
        })`
      );
      persistDatabase(db);
      res.json({
        adminState: toAdminPayload(db, req.adminSession!),
        publicState: toPublicPayload(db),
      });
    }
  );

  app.delete(
    '/api/admin/teacher-shared-files/:id',
    requireAdminAuth(['super', 'students_staff', 'content_editor']),
    (req: AuthenticatedRequest, res) => {
      const id = String(req.params.id || '').trim();
      db = loadDatabase();
      const target = (db.teacherSharedFiles || []).find((f) => f.id === id);
      if (!target) {
        res.status(404).json({ error: 'الملف غير موجود.' });
        return;
      }
      db.teacherSharedFiles = (db.teacherSharedFiles || []).filter(
        (f) => f.id !== id
      );
      appendLog(
        db,
        req.adminSession!.displayName,
        'admin',
        'حذف ملف إضافي من بوابة المعلم',
        `${target.category}: ${target.title}`
      );
      persistDatabase(db);
      res.json({
        adminState: toAdminPayload(db, req.adminSession!),
        publicState: toPublicPayload(db),
      });
    }
  );

  app.post(
    '/api/admin/bulk-import',
    requireAdminAuth(['super', 'students_staff']),
    (req: AuthenticatedRequest, res) => {
      const students = req.body?.students as StudentRecord[] | undefined;
      const teachers = req.body?.teachers as TeacherRecord[] | undefined;
      const fileName = String(req.body?.fileName || 'ملف إكسيل');
      const importedStudents = Number(req.body?.importedStudents || 0);
      const importedTeachers = Number(req.body?.importedTeachers || 0);

      if (!Array.isArray(students) || !Array.isArray(teachers)) {
        res.status(400).json({ error: 'بيانات الاستيراد غير مكتملة.' });
        return;
      }

      db = loadDatabase();
      db.students = students;
      db.teachers = teachers;
      appendLog(
        db,
        req.adminSession!.displayName,
        'admin',
        'استيراد بيانات من ملف Excel',
        `الملف: ${fileName} · طلاب مستوردون: ${importedStudents} · معلمون مستوردون: ${importedTeachers}`
      );
      persistDatabase(db);
      res.json({
        adminState: toAdminPayload(db, req.adminSession!),
        publicState: toPublicPayload(db),
      });
    }
  );

  app.put(
    '/api/admin/contact-messages/:id',
    requireAdminAuth(['super', 'students_staff']),
    (req: AuthenticatedRequest, res) => {
      const id = String(req.params.id || '');
      const status = req.body?.status as ContactMessage['status'];
      const adminReply = String(req.body?.adminReply || '').trim();
      db = loadDatabase();
      const idx = db.contactMessages.findIndex((m) => m.id === id);
      if (idx < 0) {
        res.status(404).json({ error: 'الرسالة غير موجودة.' });
        return;
      }
      const allowedStatuses: ContactMessage['status'][] = [
        'جديدة',
        'قيد المتابعة',
        'تم الرد',
      ];
      if (status && allowedStatuses.includes(status)) {
        db.contactMessages[idx].status = status;
      }
      db.contactMessages[idx].adminReply = adminReply;
      appendLog(
        db,
        req.adminSession!.displayName,
        'admin',
        'تحديث حالة رسالة تواصل',
        `رسالة: ${db.contactMessages[idx].name} · الحالة: ${db.contactMessages[idx].status}`
      );
      persistDatabase(db);
      res.json({
        adminState: toAdminPayload(db, req.adminSession!),
        publicState: toPublicPayload(db),
      });
    }
  );

  app.put(
    '/api/admin/schedules',
    requireAdminAuth(['super', 'content_editor']),
    (req: AuthenticatedRequest, res) => {
      const schedules = req.body?.schedules as GradeSchedule[] | undefined;
      if (!Array.isArray(schedules)) {
        res.status(400).json({ error: 'صيغة الجداول الدراسية غير صالحة.' });
        return;
      }
      db = loadDatabase();
      db.schedules = schedules;
      appendLog(
        db,
        req.adminSession!.displayName,
        'admin',
        'تحديث الجداول الدراسية وجداول الامتحانات',
        'تم حفظ جداول الصفوف الأول والثاني والثالث الثانوي'
      );
      persistDatabase(db);
      res.json({
        adminState: toAdminPayload(db, req.adminSession!),
        publicState: toPublicPayload(db),
      });
    }
  );

  app.put(
    '/api/admin/tabs',
    requireAdminAuth(['super']),
    (req: AuthenticatedRequest, res) => {
      const tabs = req.body?.tabs as TabConfig[] | undefined;
      if (!Array.isArray(tabs)) {
        res.status(400).json({ error: 'إعدادات التبويبات غير صالحة.' });
        return;
      }
      db = loadDatabase();
      db.tabs = sanitizeTabConfigs(tabs);
      appendLog(
        db,
        req.adminSession!.displayName,
        'admin',
        'تعديل تبويبات الموقع',
        'تم تحديث أسماء وحالة إظهار تبويبات الموقع'
      );
      persistDatabase(db);
      res.json({
        adminState: toAdminPayload(db, req.adminSession!),
        publicState: toPublicPayload(db),
      });
    }
  );

  app.put(
    '/api/admin/content',
    requireAdminAuth(['super', 'content_editor']),
    (req: AuthenticatedRequest, res) => {
      const activities = req.body?.activities as ActivityItem[] | undefined;
      const news = req.body?.news as NewsItem[] | undefined;
      const summary = String(req.body?.logDetails || 'تحديث الأنشطة والأخبار');
      db = loadDatabase();
      if (Array.isArray(activities)) db.activities = activities;
      if (Array.isArray(news)) db.news = news;
      appendLog(
        db,
        req.adminSession!.displayName,
        'admin',
        'تحديث محتوى الموقع',
        summary
      );
      persistDatabase(db);
      res.json({
        adminState: toAdminPayload(db, req.adminSession!),
        publicState: toPublicPayload(db),
      });
    }
  );

  app.put(
    '/api/admin/site-content',
    requireAdminAuth(['super', 'content_editor']),
    (req: AuthenticatedRequest, res) => {
      const incoming = req.body?.siteContent as SiteContentConfig | undefined;
      if (!incoming || typeof incoming !== 'object') {
        res.status(400).json({ error: 'بيانات عناصر الموقع غير صالحة.' });
        return;
      }
      db = loadDatabase();
      db.siteContent = incoming;
      appendLog(
        db,
        req.adminSession!.displayName,
        'admin',
        'تعديل نصوص وعناصر الموقع',
        'تم تحديث نصوص وصور عناصر الموقع الرئيسية'
      );
      persistDatabase(db);
      res.json({
        adminState: toAdminPayload(db, req.adminSession!),
        publicState: toPublicPayload(db),
      });
    }
  );

  app.put(
    '/api/admin/branding',
    requireAdminAuth(['super']),
    (req: AuthenticatedRequest, res) => {
      db = loadDatabase();
      if (typeof req.body?.schoolName === 'string' && req.body.schoolName.trim()) {
        db.schoolName = req.body.schoolName.trim();
      }
      if (typeof req.body?.logo === 'string' && req.body.logo.trim()) {
        db.logo = req.body.logo.trim();
      }
      if (
        typeof req.body?.adminUsername === 'string' &&
        req.body.adminUsername.trim()
      ) {
        db.adminAuth.username = req.body.adminUsername.trim();
      }
      if (
        typeof req.body?.adminPassword === 'string' &&
        req.body.adminPassword.trim()
      ) {
        db.adminAuth.passwordHash = hashPassword(req.body.adminPassword.trim());
        delete db.adminAuth.password;
      }
      appendLog(
        db,
        req.adminSession!.displayName,
        'admin',
        'تحديث الهوية والشعار والإعدادات',
        `المدرسة: ${db.schoolName}`
      );
      persistDatabase(db);
      res.json({
        adminState: toAdminPayload(db, req.adminSession!),
        publicState: toPublicPayload(db),
      });
    }
  );

  // Sub-admin accounts management (Super Admin only)
  app.post(
    '/api/admin/subadmins',
    requireAdminAuth(['super']),
    (req: AuthenticatedRequest, res) => {
      const username = String(req.body?.username || '').trim();
      const displayName = String(req.body?.displayName || '').trim();
      const role = req.body?.role as AdminRole;
      const password = String(req.body?.password || '').trim();

      if (!username || !displayName || !password || password.length < 4) {
        res.status(400).json({
          error: 'يرجى استكمال اسم المستخدم والاسم الظاهر وكلمة مرور (4 أحرف على الأقل).',
        });
        return;
      }

      db = loadDatabase();
      if (
        username === db.adminAuth.username ||
        db.subAdmins.some((s) => s.username === username)
      ) {
        res.status(400).json({ error: 'اسم المستخدم مسجل بالفعل.' });
        return;
      }

      const sub: SubAdminAccount = {
        id: `sub-${Date.now()}`,
        username,
        displayName,
        role:
          role === 'students_staff' || role === 'content_editor'
            ? role
            : 'students_staff',
        passwordHash: hashPassword(password),
        createdAt: new Date().toLocaleDateString('ar-EG'),
      };
      db.subAdmins.push(sub);
      appendLog(
        db,
        req.adminSession!.displayName,
        'admin',
        'إضافة مشرف فرعي',
        `المستخدم: ${username} (${displayName}) · الصلاحية: ${sub.role}`
      );
      persistDatabase(db);
      res.json({
        adminState: toAdminPayload(db, req.adminSession!),
        publicState: toPublicPayload(db),
      });
    }
  );

  app.delete(
    '/api/admin/subadmins/:id',
    requireAdminAuth(['super']),
    (req: AuthenticatedRequest, res) => {
      const id = String(req.params.id || '');
      db = loadDatabase();
      const target = db.subAdmins.find((s) => s.id === id);
      db.subAdmins = db.subAdmins.filter((s) => s.id !== id);
      appendLog(
        db,
        req.adminSession!.displayName,
        'admin',
        'حذف مشرف فرعي',
        `المستخدم: ${target?.username || id}`
      );
      persistDatabase(db);
      res.json({
        adminState: toAdminPayload(db, req.adminSession!),
        publicState: toPublicPayload(db),
      });
    }
  );

  app.post(
    '/api/admin/backup-now',
    requireAdminAuth(['super']),
    (req: AuthenticatedRequest, res) => {
      db = loadDatabase();
      appendLog(
        db,
        req.adminSession!.displayName,
        'admin',
        'نسخة احتياطية يومية',
        `تم حفظ نسخة محدثة بتاريخ ${getTodayDateString()}`
      );
      persistDatabase(db);
      res.json({
        adminState: toAdminPayload(db, req.adminSession!),
        publicState: toPublicPayload(db),
      });
    }
  );

  app.get('/api/admin/backups/:date', requireAdminAuth(['super']), (req, res) => {
    const safeDate = String(req.params.date || '').replace(/[^0-9-]/g, '');
    const targetFile = path.join(BACKUPS_DIR, `${safeDate}.json`);
    const resolved = path.resolve(targetFile);
    if (!resolved.startsWith(BACKUPS_DIR + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).json({ error: 'ملف النسخة الاحتياطية غير موجود.' });
      return;
    }
    res.download(resolved, `Mahrousa_School_Daily_${safeDate}.json`);
  });

  // Download single canonical live sync copy for Drive / device storage
  app.get('/api/admin/sync-copy', requireAdminAuth(['super']), (_req, res) => {
    db = loadDatabase();
    if (!fs.existsSync(SYNC_COPY_FILE)) {
      persistDatabase(db);
    }
    const resolved = path.resolve(SYNC_COPY_FILE);
    if (!resolved.startsWith(DATA_DIR + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).json({ error: 'تعذر تجهيز النسخة الموحدة.' });
      return;
    }
    res.download(resolved, 'Mahrousa_School_Sync_Copy.json');
  });

  // Restore saved JSON copy from Drive / device without redeploying
  app.post(
    '/api/admin/restore-backup',
    requireAdminAuth(['super']),
    (req: AuthenticatedRequest, res) => {
      const incoming = req.body?.snapshot as Partial<SchoolDatabase> | undefined;
      if (
        !incoming ||
        typeof incoming !== 'object' ||
        !Array.isArray(incoming.students) ||
        !Array.isArray(incoming.teachers) ||
        !Array.isArray(incoming.activities) ||
        !Array.isArray(incoming.news) ||
        !Array.isArray(incoming.tabs)
      ) {
        res.status(400).json({
          error:
            'ملف النسخة الاحتياطية غير صالح أو ينقصه الجداول الأساسية للمدرسة.',
        });
        return;
      }

      db = loadDatabase();
      const seed = createInitialSchoolDatabase();

      let nextAdminAuth = db.adminAuth;
      if (
        incoming.adminAuth &&
        typeof incoming.adminAuth.username === 'string' &&
        incoming.adminAuth.username.trim()
      ) {
        const nextHash =
          typeof incoming.adminAuth.passwordHash === 'string' &&
          incoming.adminAuth.passwordHash.startsWith('scrypt$')
            ? incoming.adminAuth.passwordHash
            : typeof incoming.adminAuth.password === 'string' &&
              incoming.adminAuth.password.trim()
            ? hashPassword(incoming.adminAuth.password.trim())
            : db.adminAuth.passwordHash;
        nextAdminAuth = {
          username: incoming.adminAuth.username.trim(),
          passwordHash: nextHash,
        };
      }

      const safeSubAdmins: SubAdminAccount[] = Array.isArray(incoming.subAdmins)
        ? incoming.subAdmins
            .filter(
              (sub): sub is SubAdminAccount =>
                Boolean(
                  sub &&
                    typeof sub.id === 'string' &&
                    typeof sub.username === 'string' &&
                    typeof sub.displayName === 'string' &&
                    typeof sub.passwordHash === 'string' &&
                    sub.passwordHash.startsWith('scrypt$') &&
                    (sub.role === 'super' ||
                      sub.role === 'students_staff' ||
                      sub.role === 'content_editor')
                )
            )
        : db.subAdmins;

      const safeTeachers: TeacherRecord[] = incoming.teachers.map((t) => ({
        ...t,
        code: String(t.code || '').trim(),
        nid: String(t.nid || '').trim(),
        name: String(t.name || '').trim(),
        subject: String(t.subject || '-').trim(),
        grades: String(t.grades || '-').trim(),
        phone: String(t.phone || '-').trim(),
        password: String(t.password || ''),
        pendingPasswordChange: t.pendingPasswordChange || null,
        statusSheetDoc: sanitizeUploadedDocument(t.statusSheetDoc),
        salarySlipDoc: sanitizeUploadedDocument(t.salarySlipDoc),
        extraFields: t.extraFields && typeof t.extraFields === 'object' ? t.extraFields : {},
      }));

      const safeStudents: StudentRecord[] = incoming.students.map((s) => ({
        ...s,
        code: String(s.code || '').trim(),
        nid: String(s.nid || '').trim(),
        name: String(s.name || '').trim(),
        track: String(s.track || 'عام').trim(),
        score: String(s.score || '-').trim(),
        attendance: String(s.attendance || '-').trim(),
        notes: String(s.notes || ''),
        password: String(s.password || ''),
        pendingPasswordChange: s.pendingPasswordChange || null,
        extraFields: s.extraFields && typeof s.extraFields === 'object' ? s.extraFields : {},
        monthlyExams: Array.isArray(s.monthlyExams)
          ? s.monthlyExams
              .map((item) => sanitizeMonthlyExamRecord(item))
              .filter((item): item is MonthlyExamRecord => item !== null)
          : [],
        dailyAttendance: Array.isArray(s.dailyAttendance)
          ? s.dailyAttendance
              .map((item) => sanitizeDailyAttendanceRecord(item))
              .filter((item): item is DailyAttendanceRecord => item !== null)
              .sort((a, b) => b.date.localeCompare(a.date))
          : [],
      }));

      const restoredDb: SchoolDatabase = {
        schoolName:
          typeof incoming.schoolName === 'string' && incoming.schoolName.trim()
            ? incoming.schoolName.trim()
            : db.schoolName,
        logo:
          typeof incoming.logo === 'string' && incoming.logo.trim()
            ? incoming.logo.trim()
            : db.logo,
        adminAuth: nextAdminAuth,
        subAdmins: safeSubAdmins,
        lastUpdated: new Date().toLocaleString('ar-EG'),
        lastDailyBackupDate: getTodayDateString(),
        tabs: sanitizeTabConfigs(incoming.tabs),
        siteContent: {
          ...createDefaultSiteContent(),
          ...(incoming.siteContent && typeof incoming.siteContent === 'object'
            ? incoming.siteContent
            : {}),
        },
        schedules:
          Array.isArray(incoming.schedules) && incoming.schedules.length > 0
            ? incoming.schedules
            : createDefaultSchedules(),
        contactMessages: Array.isArray(incoming.contactMessages)
          ? incoming.contactMessages
          : seed.contactMessages,
        students: safeStudents,
        teachers: safeTeachers,
        teacherSharedFiles: Array.isArray(incoming.teacherSharedFiles)
          ? incoming.teacherSharedFiles
              .map((item) => sanitizeTeacherSharedFile(item))
              .filter((item): item is TeacherSharedFile => item !== null)
          : [],
        activities: incoming.activities,
        news: incoming.news,
        logs: Array.isArray(incoming.logs) ? incoming.logs.slice(0, 500) : db.logs,
      };

      appendLog(
        restoredDb,
        req.adminSession!.displayName,
        'admin',
        'استعادة نسخة محفوظة مباشرة دون إعادة نشر',
        `تم تحميل بيانات ${restoredDb.students.length} طالب و ${restoredDb.teachers.length} معلم`
      );
      db = restoredDb;
      persistDatabase(db);

      res.json({
        adminState: toAdminPayload(db, req.adminSession!),
        publicState: toPublicPayload(db),
      });
    }
  );

  app.delete(
    '/api/admin/logs',
    requireAdminAuth(['super']),
    (req: AuthenticatedRequest, res) => {
      db = loadDatabase();
      db.logs = [];
      appendLog(
        db,
        req.adminSession!.displayName,
        'admin',
        'مسح سجل الأنشطة',
        'تم بدء سجل تقارير جديد'
      );
      persistDatabase(db);
      res.json({
        adminState: toAdminPayload(db, req.adminSession!),
        publicState: toPublicPayload(db),
      });
    }
  );

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Al-Mahrousa School server running on port ${PORT}`);
  });
}

startServer();
