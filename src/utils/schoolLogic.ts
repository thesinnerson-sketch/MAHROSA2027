import {
  DailyAttendanceRecord,
  DailyAttendanceStatus,
  MonthlyExamRecord,
  SecondaryGrade,
  StudentRecord,
  TabConfig,
  TeacherRecord,
  TeacherSharedFile,
  TeacherSharedFileCategory,
  TeacherUploadedDocument,
} from '../types/school';

export function cleanNumericString(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return '';
    return value.toLocaleString('en-US', { useGrouping: false }).trim();
  }
  const str = String(value).trim();
  if (/^\d+(\.\d+)?[eE][+-]?\d+$/.test(str)) {
    const num = Number(str);
    if (Number.isFinite(num)) {
      return num.toLocaleString('en-US', { useGrouping: false }).trim();
    }
  }
  return str;
}

export function normalizeGradeLabel(value: unknown): SecondaryGrade {
  const text = String(value || '').trim();
  if (
    text.includes('ثالث') ||
    text.includes('الثالث') ||
    text === '3' ||
    text.toLowerCase() === 'grade 3' ||
    text.toLowerCase() === 'g3'
  ) {
    return 'الصف الثالث الثانوي';
  }
  if (
    text.includes('ثان') ||
    text.includes('الثاني') ||
    text.includes('الثانى') ||
    text === '2' ||
    text.toLowerCase() === 'grade 2' ||
    text.toLowerCase() === 'g2'
  ) {
    return 'الصف الثاني الثانوي';
  }
  return 'الصف الأول الثانوي';
}

export function extractCellByKeys(
  row: Record<string, unknown>,
  keys: string[]
): string {
  const entries = Object.entries(row);
  for (const [rawKey, rawVal] of entries) {
    const normalizedKey = rawKey.trim().toLowerCase();
    if (keys.some((k) => normalizedKey === k.toLowerCase())) {
      return cleanNumericString(rawVal);
    }
  }
  for (const [rawKey, rawVal] of entries) {
    const normalizedKey = rawKey.trim().toLowerCase();
    if (keys.some((k) => normalizedKey.includes(k.toLowerCase()))) {
      return cleanNumericString(rawVal);
    }
  }
  return '';
}

export function collectAllRowFields(
  row: Record<string, unknown>
): Record<string, string> {
  const collected: Record<string, string> = {};
  for (const [rawKey, rawVal] of Object.entries(row)) {
    const key = rawKey.trim();
    if (!key || key.startsWith('__EMPTY')) continue;
    const cleanedVal = cleanNumericString(rawVal);
    if (cleanedVal !== '') {
      collected[key] = cleanedVal;
    }
  }
  return collected;
}

export function parseStudentsFromRows(
  rows: Record<string, unknown>[],
  mode: 'merge' | 'replace',
  existing: StudentRecord[]
): { students: StudentRecord[]; importedCount: number } {
  const parsed: StudentRecord[] = [];

  for (const row of rows) {
    const code = extractCellByKeys(row, [
      'كود الطالب',
      'كود',
      'الكود',
      'student_code',
      'student code',
      'code',
    ]);
    const nid = extractCellByKeys(row, [
      'الرقم القومي',
      'الرقم القومى',
      'قومي',
      'قومى',
      'national_id',
      'national id',
      'nid',
    ]);
    const name = extractCellByKeys(row, [
      'اسم الطالب',
      'الاسم',
      'student_name',
      'name',
    ]);

    if (!code || !nid || !name) continue;

    const extraFields = collectAllRowFields(row);
    const rowPassword = extractCellByKeys(row, [
      'كلمة السر',
      'كلمة المرور',
      'password',
    ]);

    parsed.push({
      code,
      nid,
      name,
      grade: normalizeGradeLabel(
        extractCellByKeys(row, ['الصف الدراسي', 'الصف', 'المرحلة', 'grade'])
      ),
      track:
        extractCellByKeys(row, ['الشعبة', 'التخصص', 'track', 'section']) ||
        'عام',
      score:
        extractCellByKeys(row, [
          'الدرجات',
          'المجموع',
          'التقدير',
          'score',
          'result',
        ]) || '-',
      attendance:
        extractCellByKeys(row, ['نسبة الحضور', 'الحضور', 'attendance']) || '-',
      notes: extractCellByKeys(row, ['ملاحظات', 'notes']) || '',
      password: rowPassword || '',
      pendingPasswordChange: null,
      extraFields,
      monthlyExams: [],
      dailyAttendance: [],
    });
  }

  if (mode === 'replace') {
    return { students: parsed, importedCount: parsed.length };
  }

  const merged = [...existing];
  for (const item of parsed) {
    const idx = merged.findIndex((s) => s.code === item.code);
    if (idx >= 0) {
      merged[idx] = {
        ...item,
        password: item.password || merged[idx].password || '',
        pendingPasswordChange: merged[idx].pendingPasswordChange || null,
        extraFields: {
          ...(merged[idx].extraFields || {}),
          ...(item.extraFields || {}),
        },
        monthlyExams: merged[idx].monthlyExams ?? [],
        dailyAttendance: merged[idx].dailyAttendance ?? [],
      };
    } else {
      merged.push(item);
    }
  }

  return { students: merged, importedCount: parsed.length };
}

export function parseTeachersFromRows(
  rows: Record<string, unknown>[],
  mode: 'merge' | 'replace',
  existing: TeacherRecord[]
): { teachers: TeacherRecord[]; importedCount: number } {
  const parsed: TeacherRecord[] = [];

  for (const row of rows) {
    const code = extractCellByKeys(row, [
      'كود المعلم',
      'كود',
      'الكود',
      'teacher_code',
      'teacher code',
      'code',
    ]);
    const nid = extractCellByKeys(row, [
      'الرقم القومي',
      'الرقم القومى',
      'قومي',
      'قومى',
      'national_id',
      'national id',
      'nid',
    ]);
    const name = extractCellByKeys(row, [
      'اسم المعلم',
      'الاسم',
      'teacher_name',
      'name',
    ]);

    if (!code || !nid || !name) continue;

    const extraFields = collectAllRowFields(row);
    const rowPassword = extractCellByKeys(row, [
      'كلمة السر',
      'كلمة المرور',
      'password',
    ]);

    parsed.push({
      code,
      nid,
      name,
      subject:
        extractCellByKeys(row, ['المادة', 'المادة الدراسية', 'التخصص', 'subject']) ||
        '-',
      grades:
        extractCellByKeys(row, ['الصفوف', 'الصفوف المسندة', 'الصف', 'grades']) ||
        'المرحلة الثانوية',
      phone:
        extractCellByKeys(row, ['رقم الهاتف', 'الهاتف', 'الموبايل', 'phone']) ||
        '-',
      password: rowPassword || '',
      pendingPasswordChange: null,
      extraFields,
    });
  }

  if (mode === 'replace') {
    return { teachers: parsed, importedCount: parsed.length };
  }

  const merged = [...existing];
  for (const item of parsed) {
    const idx = merged.findIndex((t) => t.code === item.code);
    if (idx >= 0) {
      merged[idx] = {
        ...item,
        password: item.password || merged[idx].password || '',
        pendingPasswordChange: merged[idx].pendingPasswordChange || null,
        statusSheetDoc: merged[idx].statusSheetDoc ?? null,
        salarySlipDoc: merged[idx].salarySlipDoc ?? null,
        extraFields: {
          ...(merged[idx].extraFields || {}),
          ...(item.extraFields || {}),
        },
      };
    } else {
      merged.push(item);
    }
  }

  return { teachers: merged, importedCount: parsed.length };
}

export function verifyStudentCredentials(
  students: StudentRecord[],
  code: string,
  nid: string
): StudentRecord | null {
  const cleanCode = code.trim();
  const cleanNid = nid.trim();
  if (!cleanCode || !cleanNid) return null;
  return (
    students.find(
      (s) => s.code.trim() === cleanCode && s.nid.trim() === cleanNid
    ) ?? null
  );
}

export function verifyTeacherCredentials(
  teachers: TeacherRecord[],
  code: string,
  nid: string
): TeacherRecord | null {
  const cleanCode = code.trim();
  const cleanNid = nid.trim();
  if (!cleanCode || !cleanNid) return null;
  return (
    teachers.find(
      (t) => t.code.trim() === cleanCode && t.nid.trim() === cleanNid
    ) ?? null
  );
}

export type PortalAuthResult<T> =
  | { status: 'invalid_credentials' }
  | { status: 'password_too_short' }
  | { status: 'wrong_password' }
  | { status: 'first_login_set'; record: T }
  | { status: 'authenticated'; record: T };

export function authenticatePortalUser<
  T extends { code: string; nid: string; password?: string }
>(
  records: T[],
  code: string,
  nid: string,
  passwordInput: string
): PortalAuthResult<T> {
  const cleanCode = code.trim();
  const cleanNid = nid.trim();
  const cleanPass = passwordInput.trim();
  if (!cleanCode || !cleanNid) return { status: 'invalid_credentials' };

  const matched = records.find(
    (r) => r.code.trim() === cleanCode && r.nid.trim() === cleanNid
  );
  if (!matched) {
    return { status: 'invalid_credentials' };
  }

  const savedPass = (matched.password || '').trim();
  if (!savedPass) {
    if (cleanPass.length < 4) {
      return { status: 'password_too_short' };
    }
    return {
      status: 'first_login_set',
      record: { ...matched, password: cleanPass },
    };
  }

  if (cleanPass !== savedPass) {
    return { status: 'wrong_password' };
  }

  return { status: 'authenticated', record: matched };
}

export function findPersonByCodeOrNid(
  students: StudentRecord[],
  teachers: TeacherRecord[],
  query: string
): { students: StudentRecord[]; teachers: TeacherRecord[] } {
  const q = query.trim();
  if (!q) return { students: [], teachers: [] };
  return {
    students: students.filter(
      (s) => s.code.trim() === q || s.nid.trim() === q
    ),
    teachers: teachers.filter(
      (t) => t.code.trim() === q || t.nid.trim() === q
    ),
  };
}

export function buildSalaryBreakdown(
  teacher: TeacherRecord
): { label: string; value: string; highlight?: boolean }[] {
  const extra = teacher.extraFields || {};
  const basic = extra['الأجر الأساسي'] || extra['الأساسي'] || '4850 ج.م';
  const incentives =
    extra['الأجر المكمل والحوافز'] || extra['الحوافز'] || '3400 ج.م';
  const allowance =
    extra['بدل المعلم والاعتماد'] || extra['بدل المعلم'] || '1650 ج.م';
  const gross = extra['إجمالي المستحق'] || '9900 ج.م';
  const deductions = extra['إجمالي الاستقطاعات'] || extra['الاستقطاعات'] || '1240 ج.م';
  const net = extra['صافي المرتب'] || '8660 ج.م';

  return [
    { label: 'الأجر الأساسي', value: basic },
    { label: 'الأجر المكمل والحوافز', value: incentives },
    { label: 'بدل المعلم والاعتماد', value: allowance },
    { label: 'إجمالي المستحق', value: gross, highlight: true },
    { label: 'إجمالي الاستقطاعات (تأمينات وضرائب)', value: deductions },
    { label: 'صافي المرتب المستحق للصرف', value: net, highlight: true },
  ];
}

export function buildStatusSheetEntries(
  teacher: TeacherRecord
): { label: string; value: string }[] {
  const extra = teacher.extraFields || {};
  const defaults: { label: string; value: string }[] = [
    { label: 'الاسم رباعي', value: teacher.name },
    { label: 'كود المعلم', value: teacher.code },
    { label: 'الرقم القومي', value: teacher.nid },
    { label: 'التخصص / المادة', value: teacher.subject },
    { label: 'الدرجة الوظيفية', value: extra['الدرجة الوظيفية'] || 'معلم أول' },
    { label: 'المؤهل الدراسي', value: extra['المؤهل'] || 'مؤهل عالٍ تربوي' },
    { label: 'تاريخ التعيين', value: extra['تاريخ التعيين'] || 'غير محدد' },
    { label: 'تاريخ الميلاد', value: extra['تاريخ الميلاد'] || 'غير محدد' },
    { label: 'الصفوف المسندة', value: teacher.grades },
    { label: 'نصاب الحصص الأسبوعي', value: extra['نصاب الحصص'] || '18 حصة' },
    { label: 'حالة العمل الحالية', value: extra['حالة العمل'] || 'على رأس العمل' },
    { label: 'رقم الهاتف', value: teacher.phone },
  ];
  return defaults;
}

export function buildEnrollmentEntries(
  student: StudentRecord
): { label: string; value: string }[] {
  const extra = student.extraFields || {};
  return [
    { label: 'اسم الطالب رباعي', value: student.name },
    { label: 'كود الطالب', value: student.code },
    { label: 'الرقم القومي', value: student.nid },
    { label: 'الصف الدراسي المقيد به', value: student.grade },
    { label: 'الشعبة الدراسية', value: student.track },
    { label: 'الفصل', value: extra['الفصل'] || '-' },
    { label: 'رقم الجلوس', value: extra['رقم الجلوس'] || '-' },
    { label: 'اللغة الأجنبية الثانية', value: extra['اللغة الثانية'] || '-' },
    { label: 'تاريخ الميلاد', value: extra['تاريخ الميلاد'] || '-' },
    { label: 'حالة القيد', value: extra['حالة القيد'] || 'مقيد ومنتظم بالمدرسة' },
    { label: 'نسبة الحضور', value: student.attendance || '-' },
    { label: 'التقدير العام / الدرجات', value: student.score || '-' },
  ];
}

export function getStudentClassroom(student: {
  extraFields?: Record<string, string>;
}): string {
  const extra = student.extraFields;
  if (!extra) return '';
  for (const [k, v] of Object.entries(extra)) {
    const key = k.trim().toLowerCase();
    if (
      key === 'الفصل' ||
      key === 'فصل' ||
      key === 'classroom' ||
      key === 'class' ||
      key.includes('الفصل')
    ) {
      const val = String(v || '').trim();
      if (val) return val;
    }
  }
  return '';
}

export function extractClassroomOptions(
  students: { grade: string; extraFields?: Record<string, string> }[],
  gradeFilter: string
): string[] {
  const set = new Set<string>();
  for (const s of students) {
    if (gradeFilter !== 'الكل' && s.grade !== gradeFilter) continue;
    const cls = getStudentClassroom(s);
    if (cls) set.add(cls);
  }
  return Array.from(set).sort((a, b) =>
    a.localeCompare(b, 'ar-EG', { numeric: true })
  );
}

const GRADE_SORT_ORDER: Record<string, number> = {
  'الصف الأول الثانوي': 1,
  'الصف الثاني الثانوي': 2,
  'الصف الثالث الثانوي': 3,
};

export function filterAndSortStudentsByGradeAndClass<
  T extends {
    grade: string;
    name: string;
    code: string;
    track: string;
    nid?: string;
    extraFields?: Record<string, string>;
  }
>(
  students: T[],
  gradeFilter: string,
  classFilter: string,
  searchQuery: string
): T[] {
  const q = searchQuery.trim().toLowerCase();
  const filtered = students.filter((s) => {
    const gradeMatch = gradeFilter === 'الكل' || s.grade === gradeFilter;
    const cls = getStudentClassroom(s);
    const classMatch = classFilter === 'الكل' || cls === classFilter;
    const textMatch =
      !q ||
      s.name.toLowerCase().includes(q) ||
      s.code.toLowerCase().includes(q) ||
      (s.nid ? s.nid.includes(q) : false) ||
      s.track.toLowerCase().includes(q) ||
      cls.toLowerCase().includes(q);
    return gradeMatch && classMatch && textMatch;
  });

  return filtered.sort((a, b) => {
    const gA = GRADE_SORT_ORDER[a.grade] ?? 99;
    const gB = GRADE_SORT_ORDER[b.grade] ?? 99;
    if (gA !== gB) return gA - gB;
    const cA = getStudentClassroom(a);
    const cB = getStudentClassroom(b);
    const cCmp = cA.localeCompare(cB, 'ar-EG', { numeric: true });
    if (cCmp !== 0) return cCmp;
    return a.name.localeCompare(b.name, 'ar-EG');
  });
}

export function filterStudents(
  students: StudentRecord[],
  gradeFilter: string,
  searchQuery: string,
  classFilter = 'الكل'
): StudentRecord[] {
  return filterAndSortStudentsByGradeAndClass(
    students,
    gradeFilter,
    classFilter,
    searchQuery
  );
}

export function sanitizeTabConfigs(tabs: TabConfig[]): TabConfig[] {
  return tabs.map((tab) => ({
    ...tab,
    label: tab.label.trim() || tab.id,
    visible: tab.locked ? true : Boolean(tab.visible),
  }));
}

const SAFE_DOC_DATA_URL_RE =
  /^data:(image\/(?:png|jpeg|jpg|webp)|application\/pdf);base64,[A-Za-z0-9+/=]+$/i;

const SAFE_SHARED_FILE_DATA_URL_RE =
  /^data:(image\/(?:png|jpeg|jpg|webp)|application\/pdf|application\/vnd\.openxmlformats-officedocument\.spreadsheetml\.sheet|application\/vnd\.ms-excel|text\/csv|application\/csv);base64,[A-Za-z0-9+/=]+$/i;

const ALLOWED_SHARED_CATEGORIES = new Set<TeacherSharedFileCategory>([
  'كشوف أعمال السنة',
  'قوائم الفصول',
  'جداول وتوزيعات',
  'ملفات وتوجيهات إضافية',
]);

export function sanitizeUploadedDocument(
  doc: unknown
): TeacherUploadedDocument | null {
  if (!doc || typeof doc !== 'object') return null;
  const candidate = doc as Partial<TeacherUploadedDocument>;
  const dataUrl = typeof candidate.dataUrl === 'string' ? candidate.dataUrl.trim() : '';
  if (!dataUrl || dataUrl.length > 6 * 1024 * 1024) return null;
  const match = dataUrl.match(SAFE_DOC_DATA_URL_RE);
  if (!match) return null;

  const fileName =
    typeof candidate.fileName === 'string' && candidate.fileName.trim()
      ? candidate.fileName.trim().slice(0, 120)
      : match[1].toLowerCase() === 'application/pdf'
      ? 'document.pdf'
      : 'document.png';

  const uploadedAt =
    typeof candidate.uploadedAt === 'string' && candidate.uploadedAt.trim()
      ? candidate.uploadedAt.trim().slice(0, 60)
      : new Date().toLocaleString('ar-EG');

  return {
    fileName,
    mimeType: match[1].toLowerCase(),
    dataUrl,
    uploadedAt,
  };
}

export function sanitizeTeacherSharedFile(
  raw: unknown
): TeacherSharedFile | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Partial<TeacherSharedFile>;
  const title = typeof item.title === 'string' ? item.title.trim().slice(0, 140) : '';
  const dataUrl = typeof item.dataUrl === 'string' ? item.dataUrl.trim() : '';
  if (!title || !dataUrl || dataUrl.length > 7.5 * 1024 * 1024) return null;
  const match = dataUrl.match(SAFE_SHARED_FILE_DATA_URL_RE);
  if (!match) return null;

  const category: TeacherSharedFileCategory = ALLOWED_SHARED_CATEGORIES.has(
    item.category as TeacherSharedFileCategory
  )
    ? (item.category as TeacherSharedFileCategory)
    : 'ملفات وتوجيهات إضافية';

  const fileName =
    typeof item.fileName === 'string' && item.fileName.trim()
      ? item.fileName.trim().slice(0, 140)
      : 'school-file';

  return {
    id:
      typeof item.id === 'string' && item.id.trim()
        ? item.id.trim().slice(0, 60)
        : `tf-${Date.now()}`,
    title,
    category,
    gradeScope:
      typeof item.gradeScope === 'string' && item.gradeScope.trim()
        ? item.gradeScope.trim().slice(0, 60)
        : 'الكل',
    classScope:
      typeof item.classScope === 'string' && item.classScope.trim()
        ? item.classScope.trim().slice(0, 40)
        : undefined,
    notes:
      typeof item.notes === 'string' && item.notes.trim()
        ? item.notes.trim().slice(0, 300)
        : undefined,
    fileName,
    mimeType: match[1].toLowerCase(),
    dataUrl,
    uploadedAt:
      typeof item.uploadedAt === 'string' && item.uploadedAt.trim()
        ? item.uploadedAt.trim().slice(0, 60)
        : new Date().toLocaleString('ar-EG'),
    uploadedBy:
      typeof item.uploadedBy === 'string' && item.uploadedBy.trim()
        ? item.uploadedBy.trim().slice(0, 80)
        : 'إدارة المدرسة',
  };
}

const ARABIC_TITLE_TOKENS = new Set([
  'ا',
  'أ',
  'د',
  'م',
  'استاذ',
  'استاذه',
  'الاستاذ',
  'الاستاذه',
  'معلم',
  'معلمه',
  'المعلم',
  'المعلمه',
  'دكتور',
  'دكتوره',
  'الدكتور',
  'الدكتوره',
  'mr',
  'mrs',
  'ms',
  'dr',
  'prof',
]);

export function normalizeArabicName(input: string): string {
  const nfkc = String(input || '').normalize('NFKC');
  const stripped = nfkc
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/[._\-/|\\()[\]{}:،,;؛"'`~!@#$%^&*+=?؟]+/g, ' ')
    .toLowerCase();

  const tokens = stripped
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length > 0 && !ARABIC_TITLE_TOKENS.has(t));

  return tokens.join(' ');
}

export function matchTeacherByName<T extends { code: string; name: string }>(
  teachers: T[],
  candidateText: string,
  extraHint = ''
): T | null {
  const combinedNorm = normalizeArabicName(`${candidateText} ${extraHint}`);
  if (!combinedNorm) return null;

  const combinedCompact = combinedNorm.replace(/\s+/g, '');
  const candidateTokens = new Set(combinedNorm.split(' ').filter(Boolean));
  const reversedCompact = combinedNorm
    .split(' ')
    .filter(Boolean)
    .reverse()
    .join('');

  let bestTeacher: T | null = null;
  let bestScore = 0;
  let tied = false;

  for (const teacher of teachers) {
    const teacherNorm = normalizeArabicName(teacher.name);
    if (!teacherNorm) continue;
    const teacherCompact = teacherNorm.replace(/\s+/g, '');
    const teacherTokens = teacherNorm.split(' ').filter(Boolean);

    let score = 0;
    if (combinedNorm === teacherNorm) {
      score = 1000 + teacherNorm.length;
    } else if (
      teacherNorm.length >= 4 &&
      (` ${combinedNorm} `.includes(` ${teacherNorm} `) ||
        combinedNorm.includes(teacherNorm))
    ) {
      score = 600 + teacherNorm.length;
    } else if (
      teacherCompact.length >= 6 &&
      (combinedCompact.includes(teacherCompact) ||
        reversedCompact.includes(teacherCompact))
    ) {
      score = 500 + teacherCompact.length;
    } else if (
      teacherTokens.length >= 2 &&
      teacherTokens.every(
        (tok) => candidateTokens.has(tok) || combinedCompact.includes(tok)
      )
    ) {
      score = 350 + teacherTokens.length * 20;
    } else if (teacherTokens.length >= 3) {
      const matchedTokens = teacherTokens.filter(
        (tok) => tok.length >= 2 && candidateTokens.has(tok)
      );
      if (matchedTokens.length >= 2) {
        score = 150 + matchedTokens.length * 15;
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestTeacher = teacher;
      tied = false;
    } else if (score > 0 && score === bestScore) {
      tied = true;
    }
  }

  return bestScore > 0 && !tied ? bestTeacher : null;
}

export function detectTeacherDocKind(
  textAndFileName: string,
  fallbackKind: 'statusSheet' | 'salarySlip' = 'statusSheet'
): 'statusSheet' | 'salarySlip' {
  const norm = normalizeArabicName(textAndFileName);
  const salaryHits = [
    'مفردات',
    'المرتب',
    'مرتب',
    'الاساسي',
    'الحوافز',
    'المكمل',
    'بدل المعلم',
    'استقطاعات',
    'المستحق',
    'صافي',
    'راتب',
    'salary',
    'payslip',
  ].filter((kw) => norm.includes(normalizeArabicName(kw))).length;

  const statusHits = [
    'صحيفه',
    'الحاله',
    'الاكاديميه',
    'الوظيفيه',
    'الدرجه الوظيفيه',
    'تاريخ التعيين',
    'المؤهل',
    'بيان حاله',
    'status',
  ].filter((kw) => norm.includes(normalizeArabicName(kw))).length;

  if (salaryHits > statusHits) return 'salarySlip';
  if (statusHits > salaryHits) return 'statusSheet';
  return fallbackKind;
}

const ALLOWED_ATTENDANCE_STATUSES = new Set<DailyAttendanceStatus>([
  'حاضر',
  'غائب',
  'متأخر',
  'بعذر',
]);

export function sanitizeMonthlyExamRecord(
  raw: unknown
): MonthlyExamRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Partial<MonthlyExamRecord>;
  const month =
    typeof item.month === 'string' ? item.month.trim().slice(0, 40) : '';
  const subject =
    typeof item.subject === 'string' ? item.subject.trim().slice(0, 80) : '';
  const score = Number(item.score);
  const maxScore = Number(item.maxScore);
  if (
    !month ||
    !subject ||
    !Number.isFinite(score) ||
    score < 0 ||
    !Number.isFinite(maxScore) ||
    maxScore <= 0 ||
    score > maxScore
  ) {
    return null;
  }

  return {
    id:
      typeof item.id === 'string' && item.id.trim()
        ? item.id.trim().slice(0, 80)
        : `exam-${Date.now()}`,
    month,
    subject,
    score: Math.round(score * 100) / 100,
    maxScore: Math.round(maxScore * 100) / 100,
    notes:
      typeof item.notes === 'string' && item.notes.trim()
        ? item.notes.trim().slice(0, 200)
        : undefined,
    teacherName:
      typeof item.teacherName === 'string' && item.teacherName.trim()
        ? item.teacherName.trim().slice(0, 80)
        : 'معلم الفصل',
    recordedAt:
      typeof item.recordedAt === 'string' && item.recordedAt.trim()
        ? item.recordedAt.trim().slice(0, 60)
        : new Date().toLocaleDateString('ar-EG'),
  };
}

export function sanitizeDailyAttendanceRecord(
  raw: unknown
): DailyAttendanceRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Partial<DailyAttendanceRecord>;
  const date = typeof item.date === 'string' ? item.date.trim() : '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  if (!ALLOWED_ATTENDANCE_STATUSES.has(item.status as DailyAttendanceStatus)) {
    return null;
  }

  return {
    date,
    status: item.status as DailyAttendanceStatus,
    notes:
      typeof item.notes === 'string' && item.notes.trim()
        ? item.notes.trim().slice(0, 200)
        : undefined,
    recordedBy:
      typeof item.recordedBy === 'string' && item.recordedBy.trim()
        ? item.recordedBy.trim().slice(0, 80)
        : 'معلم الفصل',
  };
}

export function upsertMonthlyExamRecord(
  existing: MonthlyExamRecord[],
  incoming: MonthlyExamRecord
): MonthlyExamRecord[] {
  const targetMonth = normalizeArabicName(incoming.month);
  const targetSubject = normalizeArabicName(incoming.subject);
  const filtered = existing.filter(
    (rec) =>
      !(
        normalizeArabicName(rec.month) === targetMonth &&
        normalizeArabicName(rec.subject) === targetSubject
      )
  );
  return [incoming, ...filtered];
}

export function upsertDailyAttendanceRecord(
  existing: DailyAttendanceRecord[],
  incoming: DailyAttendanceRecord
): DailyAttendanceRecord[] {
  const filtered = existing.filter((rec) => rec.date !== incoming.date);
  return [incoming, ...filtered].sort((a, b) => b.date.localeCompare(a.date));
}

export interface AttendanceSummaryStats {
  totalDays: number;
  presentDays: number;
  lateDays: number;
  excusedDays: number;
  absentDays: number;
  rateLabel: string;
}

export function computeAttendanceSummary(
  records: DailyAttendanceRecord[] = [],
  fallback = '-'
): AttendanceSummaryStats {
  if (!records || records.length === 0) {
    return {
      totalDays: 0,
      presentDays: 0,
      lateDays: 0,
      excusedDays: 0,
      absentDays: 0,
      rateLabel: fallback || '-',
    };
  }

  let presentDays = 0;
  let lateDays = 0;
  let excusedDays = 0;
  let absentDays = 0;

  for (const r of records) {
    if (r.status === 'حاضر') presentDays++;
    else if (r.status === 'متأخر') lateDays++;
    else if (r.status === 'بعذر') excusedDays++;
    else if (r.status === 'غائب') absentDays++;
  }

  const totalDays = records.length;
  const attendedDays = presentDays + lateDays;
  const pct = Math.round((attendedDays / totalDays) * 100);

  return {
    totalDays,
    presentDays,
    lateDays,
    excusedDays,
    absentDays,
    rateLabel: `${pct}%`,
  };
}

export function computeAttendancePercentage(
  records: DailyAttendanceRecord[] = [],
  fallback = '-'
): string {
  return computeAttendanceSummary(records, fallback).rateLabel;
}
