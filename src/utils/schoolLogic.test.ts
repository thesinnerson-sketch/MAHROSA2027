import test from 'node:test';
import assert from 'node:assert/strict';
import {
  authenticatePortalUser,
  buildEnrollmentEntries,
  buildSalaryBreakdown,
  buildStatusSheetEntries,
  cleanNumericString,
  collectAllRowFields,
  computeAttendancePercentage,
  computeAttendanceSummary,
  detectTeacherDocKind,
  extractClassroomOptions,
  filterAndSortStudentsByGradeAndClass,
  filterStudents,
  findPersonByCodeOrNid,
  getStudentClassroom,
  matchTeacherByName,
  normalizeArabicName,
  normalizeGradeLabel,
  parseStudentsFromRows,
  parseTeachersFromRows,
  sanitizeDailyAttendanceRecord,
  sanitizeMonthlyExamRecord,
  sanitizeTabConfigs,
  sanitizeTeacherSharedFile,
  sanitizeUploadedDocument,
  upsertDailyAttendanceRecord,
  upsertMonthlyExamRecord,
  verifyStudentCredentials,
  verifyTeacherCredentials,
} from './schoolLogic';
import {
  StudentRecord,
  TabConfig,
  TeacherRecord,
  TeacherUploadedDocument,
} from '../types/school';

test('cleanNumericString preserves 14-digit national IDs accurately', () => {
  assert.equal(cleanNumericString(30901011234567), '30901011234567');
  assert.equal(cleanNumericString(' 28505121234567 '), '28505121234567');
});

test('normalizeGradeLabel maps Arabic and numeric inputs to canonical grades', () => {
  assert.equal(normalizeGradeLabel('1'), 'الصف الأول الثانوي');
  assert.equal(normalizeGradeLabel('الصف الثاني'), 'الصف الثاني الثانوي');
  assert.equal(normalizeGradeLabel('ثالثة ثانوي'), 'الصف الثالث الثانوي');
});

test('collectAllRowFields captures every Excel column and skips empty placeholder headers', () => {
  const collected = collectAllRowFields({
    'كود الطالب': 1001,
    'الفصل': '1 / 2',
    'رقم الجلوس': 412,
    '__EMPTY': 'ignore',
    'فارغ': '',
  });
  assert.deepEqual(collected, {
    'كود الطالب': '1001',
    'الفصل': '1 / 2',
    'رقم الجلوس': '412',
  });
});

test('parseStudentsFromRows merges updates, preserves existing passwords, and collects custom Excel columns', () => {
  const existing: StudentRecord[] = [
    {
      code: '1001',
      nid: '30901011234567',
      name: 'طالب قديم',
      grade: 'الصف الأول الثانوي',
      track: 'عام',
      score: '80%',
      attendance: '90%',
      notes: '',
      password: 'mySecretPass',
    },
  ];

  const excelRows = [
    {
      'كود الطالب': '1001',
      'الرقم القومي': 30901011234567,
      'الاسم': 'أحمد محمد علي',
      'الصف': 'الصف الأول الثانوي',
      'الشعبة': 'عام',
      'الدرجات': '95%',
      'الحضور': '98%',
      'الفصل': '1 / 3',
      'رقم الجلوس': 1055,
      'هاتف ولي الأمر': '01099887766',
    },
    {
      'كود الطالب': '3005',
      'الرقم القومي': '30701011234599',
      'الاسم': 'نوران عادل',
      'الصف': '3',
      'الشعبة': 'علمي علوم',
    },
  ];

  const result = parseStudentsFromRows(excelRows, 'merge', existing);
  assert.equal(result.importedCount, 2);
  assert.equal(result.students.length, 2);
  assert.equal(result.students[0].name, 'أحمد محمد علي');
  assert.equal(result.students[0].password, 'mySecretPass');
  assert.equal(result.students[0].extraFields?.['الفصل'], '1 / 3');
  assert.equal(result.students[0].extraFields?.['رقم الجلوس'], '1055');
  assert.equal(result.students[0].extraFields?.['هاتف ولي الأمر'], '01099887766');
  assert.equal(result.students[1].grade, 'الصف الثالث الثانوي');
});

test('parseTeachersFromRows replaces teacher list and collects all custom Excel columns', () => {
  const existing: TeacherRecord[] = [
    {
      code: 'T100',
      nid: '28001011234567',
      name: 'معلم قديم',
      subject: 'تاريخ',
      grades: 'الأول',
      phone: '0100',
    },
  ];

  const excelRows = [
    {
      'كود المعلم': 'T201',
      'الرقم القومي': '28505121234567',
      'الاسم': 'أ. خالد عبد الرحمن',
      'المادة': 'الرياضيات',
      'الصفوف': 'الثاني والثالث',
      'الهاتف': '01012345678',
      'الدرجة الوظيفية': 'معلم أول أ',
      'صافي المرتب': '8660 ج.م',
    },
  ];

  const result = parseTeachersFromRows(excelRows, 'replace', existing);
  assert.equal(result.importedCount, 1);
  assert.equal(result.teachers.length, 1);
  assert.equal(result.teachers[0].code, 'T201');
  assert.equal(result.teachers[0].extraFields?.['الدرجة الوظيفية'], 'معلم أول أ');
  assert.equal(result.teachers[0].extraFields?.['صافي المرتب'], '8660 ج.م');
});

test('authenticatePortalUser sets password only on first login and verifies on subsequent logins', () => {
  const students: StudentRecord[] = [
    {
      code: '1001',
      nid: '30901011234567',
      name: 'أحمد محمد',
      grade: 'الصف الأول الثانوي',
      track: 'عام',
      score: '90%',
      attendance: '95%',
      notes: '',
      password: '',
    },
  ];

  // Too short on first login
  const shortRes = authenticatePortalUser(students, '1001', '30901011234567', '12');
  assert.equal(shortRes.status, 'password_too_short');

  // First login sets password
  const firstRes = authenticatePortalUser(students, '1001', '30901011234567', 'stud1234');
  assert.equal(firstRes.status, 'first_login_set');
  if (firstRes.status === 'first_login_set') {
    students[0] = firstRes.record;
  }

  // Wrong password on second login fails
  const wrongRes = authenticatePortalUser(students, '1001', '30901011234567', 'otherpass');
  assert.equal(wrongRes.status, 'wrong_password');

  // Correct password succeeds
  const okRes = authenticatePortalUser(students, '1001', '30901011234567', 'stud1234');
  assert.equal(okRes.status, 'authenticated');
});

test('findPersonByCodeOrNid locates both students and teachers by code or NID', () => {
  const students: StudentRecord[] = [
    {
      code: '1001',
      nid: '30901011234567',
      name: 'أحمد محمد',
      grade: 'الصف الأول الثانوي',
      track: 'عام',
      score: '90%',
      attendance: '95%',
      notes: '',
    },
  ];
  const teachers: TeacherRecord[] = [
    {
      code: 'T201',
      nid: '28505121234567',
      name: 'أ. خالد',
      subject: 'رياضيات',
      grades: 'الثاني',
      phone: '010',
    },
  ];

  assert.equal(findPersonByCodeOrNid(students, teachers, '30901011234567').students.length, 1);
  assert.equal(findPersonByCodeOrNid(students, teachers, 'T201').teachers.length, 1);
  assert.equal(findPersonByCodeOrNid(students, teachers, '9999').students.length, 0);
});

test('salary, status sheet, and enrollment document builders return structured entries', () => {
  const teacher: TeacherRecord = {
    code: 'T201',
    nid: '28505121234567',
    name: 'أ. خالد',
    subject: 'الرياضيات',
    grades: 'الثاني',
    phone: '010',
    extraFields: { 'صافي المرتب': '9200 ج.م', 'الدرجة الوظيفية': 'معلم خبير' },
  };
  const student: StudentRecord = {
    code: '1001',
    nid: '30901011234567',
    name: 'أحمد علي',
    grade: 'الصف الأول الثانوي',
    track: 'عام',
    score: '92%',
    attendance: '97%',
    notes: '',
    extraFields: { 'رقم الجلوس': '1045' },
  };

  assert.ok(buildSalaryBreakdown(teacher).some((row) => row.value === '9200 ج.م'));
  assert.ok(buildStatusSheetEntries(teacher).some((row) => row.value === 'معلم خبير'));
  assert.ok(buildEnrollmentEntries(student).some((row) => row.value === '1045'));
});

test('verifyStudentCredentials and verifyTeacherCredentials enforce exact code + NID matching', () => {
  const students: StudentRecord[] = [
    {
      code: '1001',
      nid: '30901011234567',
      name: 'أحمد محمد',
      grade: 'الصف الأول الثانوي',
      track: 'عام',
      score: '90%',
      attendance: '95%',
      notes: '',
    },
  ];
  const teachers: TeacherRecord[] = [
    {
      code: 'T201',
      nid: '28505121234567',
      name: 'أ. خالد',
      subject: 'رياضيات',
      grades: 'الثاني',
      phone: '010',
    },
  ];

  assert.equal(verifyStudentCredentials(students, '1001', '30901011234567')?.name, 'أحمد محمد');
  assert.equal(verifyStudentCredentials(students, '1001', 'wrong'), null);
  assert.equal(verifyTeacherCredentials(teachers, 'T201', '28505121234567')?.name, 'أ. خالد');
  assert.equal(verifyTeacherCredentials(teachers, 'T201', ''), null);
});

test('filterStudents and sanitizeTabConfigs behave accurately', () => {
  const students: StudentRecord[] = [
    {
      code: '1001',
      nid: '309',
      name: 'أحمد علي',
      grade: 'الصف الأول الثانوي',
      track: 'عام',
      score: '90%',
      attendance: '95%',
      notes: '',
    },
    {
      code: '2001',
      nid: '308',
      name: 'سارة حسن',
      grade: 'الصف الثاني الثانوي',
      track: 'علمي',
      score: '95%',
      attendance: '99%',
      notes: '',
    },
  ];
  const tabs: TabConfig[] = [
    { id: 'home', label: ' الرئيسية ', visible: true, locked: false },
    { id: 'admin', label: 'إدارة الموقع', visible: false, locked: true },
  ];

  assert.equal(filterStudents(students, 'الصف الثاني الثانوي', '').length, 1);
  assert.equal(filterStudents(students, 'الكل', 'أحمد').length, 1);
  const cleaned = sanitizeTabConfigs(tabs);
  assert.equal(cleaned[0].label, 'الرئيسية');
  assert.equal(cleaned[1].visible, true);
});

test('parseTeachersFromRows merge preserves individual uploaded teacher documents and sanitizeUploadedDocument filters unsafe payloads', () => {
  const docStatus: TeacherUploadedDocument = {
    fileName: 'status-t201.png',
    mimeType: 'image/png',
    dataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
    uploadedAt: '2026-12-10',
  };
  const docSalary: TeacherUploadedDocument = {
    fileName: 'salary-t201.pdf',
    mimeType: 'application/pdf',
    dataUrl: 'data:application/pdf;base64,JVBERi0xLjQK',
    uploadedAt: '2026-12-10',
  };

  const existing: TeacherRecord[] = [
    {
      code: 'T201',
      nid: '28505121234567',
      name: 'أ. خالد',
      subject: 'رياضيات',
      grades: 'الثاني',
      phone: '010',
      password: 'keepMe',
      statusSheetDoc: docStatus,
      salarySlipDoc: docSalary,
    },
  ];

  const merged = parseTeachersFromRows(
    [
      {
        'كود المعلم': 'T201',
        'الرقم القومي': '28505121234567',
        'الاسم': 'أ. خالد عبد الرحمن',
        'المادة': 'الرياضيات',
      },
    ],
    'merge',
    existing
  );

  assert.equal(merged.teachers[0].password, 'keepMe');
  assert.equal(merged.teachers[0].statusSheetDoc?.fileName, 'status-t201.png');
  assert.equal(merged.teachers[0].salarySlipDoc?.fileName, 'salary-t201.pdf');

  assert.ok(sanitizeUploadedDocument(docStatus));
  assert.ok(sanitizeUploadedDocument(docSalary));
  assert.equal(
    sanitizeUploadedDocument({
      fileName: 'xss.svg',
      mimeType: 'image/svg+xml',
      dataUrl: 'data:image/svg+xml;base64,PHN2Zz4=',
    }),
    null
  );
  assert.equal(
    sanitizeUploadedDocument({
      fileName: 'bad.html',
      mimeType: 'text/html',
      dataUrl: 'data:text/html;base64,PHNjcmlwdD4=',
    }),
    null
  );
});

test('extractClassroomOptions and filterAndSortStudentsByGradeAndClass filter and order by grade then classroom', () => {
  const sampleStudents: StudentRecord[] = [
    {
      code: '3001',
      nid: '307',
      name: 'يوسف',
      grade: 'الصف الثالث الثانوي',
      track: 'علمي',
      score: '95%',
      attendance: '96%',
      notes: '',
      extraFields: { 'الفصل': '3 / 2' },
    },
    {
      code: '1001',
      nid: '309',
      name: 'أحمد',
      grade: 'الصف الأول الثانوي',
      track: 'عام',
      score: '92%',
      attendance: '97%',
      notes: '',
      extraFields: { 'الفصل': '1 / 2' },
    },
    {
      code: '1002',
      nid: '3092',
      name: 'ملك',
      grade: 'الصف الأول الثانوي',
      track: 'عام',
      score: '94%',
      attendance: '98%',
      notes: '',
      extraFields: { 'الفصل': '1 / 1' },
    },
  ];

  assert.equal(getStudentClassroom(sampleStudents[0]), '3 / 2');
  assert.deepEqual(
    extractClassroomOptions(sampleStudents, 'الصف الأول الثانوي'),
    ['1 / 1', '1 / 2']
  );

  const sortedAll = filterAndSortStudentsByGradeAndClass(
    sampleStudents,
    'الكل',
    'الكل',
    ''
  );
  assert.deepEqual(
    sortedAll.map((s) => s.code),
    ['1002', '1001', '3001']
  );

  const onlyClass12 = filterAndSortStudentsByGradeAndClass(
    sampleStudents,
    'الصف الأول الثانوي',
    '1 / 2',
    ''
  );
  assert.deepEqual(
    onlyClass12.map((s) => s.code),
    ['1001']
  );
});

test('sanitizeTeacherSharedFile validates spreadsheets, PDFs, and images and rejects unsafe types', () => {
  const validXlsx = sanitizeTeacherSharedFile({
    id: 'file-1',
    title: 'كشوف أعمال السنة - أولى ثانوي',
    category: 'كشوف أعمال السنة',
    gradeScope: 'الصف الأول الثانوي',
    classScope: '1 / 1',
    fileName: 'term-grades.xlsx',
    mimeType:
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    dataUrl:
      'data:application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;base64,UEsDBBQAAAAIA',
    uploadedAt: '2026-12-10',
    uploadedBy: 'admin',
  });
  assert.ok(validXlsx);
  assert.equal(validXlsx?.category, 'كشوف أعمال السنة');
  assert.equal(validXlsx?.classScope, '1 / 1');

  const validPdf = sanitizeTeacherSharedFile({
    title: 'قائمة الفصل 2 / 1',
    category: 'قوائم الفصول',
    gradeScope: 'الصف الثاني الثانوي',
    fileName: 'class-2-1.pdf',
    mimeType: 'application/pdf',
    dataUrl: 'data:application/pdf;base64,JVBERi0xLjQK',
  });
  assert.ok(validPdf);

  const rejectedSvg = sanitizeTeacherSharedFile({
    title: 'ملف غير آمن',
    category: 'ملفات وتوجيهات إضافية',
    gradeScope: 'الكل',
    fileName: 'bad.svg',
    mimeType: 'image/svg+xml',
    dataUrl: 'data:image/svg+xml;base64,PHN2Zz4=',
  });
  assert.equal(rejectedSvg, null);
});

test('matchTeacherByName matches Arabic names across hamza/taa/yaa variants, titles, and spacing', () => {
  const sampleTeachers: TeacherRecord[] = [
    {
      code: 'T201',
      nid: '28505121234567',
      name: 'أ. خالد عبد الرحمن',
      subject: 'الرياضيات',
      grades: 'الثاني والثالث',
      phone: '0101',
    },
    {
      code: 'T202',
      nid: '28811031234567',
      name: 'أ. منى السيد أحمد',
      subject: 'الكيمياء',
      grades: 'الأول',
      phone: '0102',
    },
    {
      code: 'T203',
      nid: '28402191234561',
      name: 'أ. طارق حسن محمود',
      subject: 'اللغة العربية',
      grades: 'الثالث',
      phone: '0103',
    },
  ];

  assert.equal(
    normalizeArabicName('الأستاذة منى السيد أحمد'),
    'مني السيد احمد'
  );
  assert.equal(
    matchTeacherByName(sampleTeachers, 'صحيفة حالة المعلم: خالد عبدالرحمن - كود وظيفي')?.code,
    'T201'
  );
  assert.equal(
    matchTeacherByName(sampleTeachers, 'مفردات مرتب الاستاذة مني السيد احمد.pdf')?.code,
    'T202'
  );
  assert.equal(
    matchTeacherByName(sampleTeachers, 'طارق حسن محمود - بيان حالة')?.code,
    'T203'
  );
  assert.equal(
    matchTeacherByName(sampleTeachers, 'صفحة فارغة غير معروفة'),
    null
  );

  assert.equal(
    detectTeacherDocKind('بيان مفردات المرتب والأجر الأساسي وصافي المستحق'),
    'salarySlip'
  );
  assert.equal(
    detectTeacherDocKind('صحيفة الحالة الوظيفية والأكاديمية للمعلم وتاريخ التعيين'),
    'statusSheet'
  );
});

test('monthly exam records validate bounds, upsert by month+subject, and preserve on Excel merge', () => {
  assert.equal(
    sanitizeMonthlyExamRecord({
      month: 'نوفمبر',
      subject: 'الرياضيات',
      score: 25,
      maxScore: 20,
    }),
    null
  );
  const valid = sanitizeMonthlyExamRecord({
    id: 'ex-1',
    month: 'نوفمبر',
    subject: 'الرياضيات',
    score: 18,
    maxScore: 20,
    notes: 'أداء متميز',
    teacherName: 'أ. خالد عبد الرحمن',
    recordedAt: '2026-12-10',
  });
  assert.ok(valid);
  assert.equal(valid?.score, 18);

  const updated = sanitizeMonthlyExamRecord({
    id: 'ex-2',
    month: 'نوفمبر',
    subject: 'الرياضيات',
    score: 19,
    maxScore: 20,
    teacherName: 'أ. خالد عبد الرحمن',
    recordedAt: '2026-12-11',
  })!;
  const afterUpsert = upsertMonthlyExamRecord([valid!], updated);
  assert.equal(afterUpsert.length, 1);
  assert.equal(afterUpsert[0].score, 19);

  const merged = parseStudentsFromRows(
    [
      {
        'كود الطالب': '1001',
        'الرقم القومي': '30901011234567',
        'الاسم': 'أحمد محمد علي',
      },
    ],
    'merge',
    [
      {
        code: '1001',
        nid: '30901011234567',
        name: 'أحمد محمد علي',
        grade: 'الصف الأول الثانوي',
        track: 'عام',
        score: '92%',
        attendance: '100%',
        notes: '',
        monthlyExams: afterUpsert,
      },
    ]
  );
  assert.equal(merged.students[0].monthlyExams?.length, 1);
  assert.equal(merged.students[0].monthlyExams?.[0].score, 19);
});

test('daily attendance records sanitize dates/statuses, upsert newest-first, and compute rate accurately', () => {
  assert.equal(
    sanitizeDailyAttendanceRecord({ date: 'bad-date', status: 'حاضر' }),
    null
  );
  assert.equal(
    sanitizeDailyAttendanceRecord({ date: '2026-12-10', status: 'غير معروف' }),
    null
  );

  const d1 = sanitizeDailyAttendanceRecord({
    date: '2026-12-08',
    status: 'حاضر',
    recordedBy: 'أ. خالد عبد الرحمن',
  })!;
  const d2 = sanitizeDailyAttendanceRecord({
    date: '2026-12-10',
    status: 'غائب',
    notes: 'غياب بدون عذر',
    recordedBy: 'أ. خالد عبد الرحمن',
  })!;
  const d3 = sanitizeDailyAttendanceRecord({
    date: '2026-12-09',
    status: 'متأخر',
    recordedBy: 'أ. خالد عبد الرحمن',
  })!;
  const d4 = sanitizeDailyAttendanceRecord({
    date: '2026-12-07',
    status: 'بعذر',
    notes: 'إذن مرضي',
    recordedBy: 'أ. خالد عبد الرحمن',
  })!;

  let list = upsertDailyAttendanceRecord([], d1);
  list = upsertDailyAttendanceRecord(list, d2);
  list = upsertDailyAttendanceRecord(list, d3);
  list = upsertDailyAttendanceRecord(list, d4);

  assert.deepEqual(
    list.map((r) => r.date),
    ['2026-12-10', '2026-12-09', '2026-12-08', '2026-12-07']
  );

  const stats = computeAttendanceSummary(list);
  assert.equal(stats.totalDays, 4);
  assert.equal(stats.presentDays, 1);
  assert.equal(stats.lateDays, 1);
  assert.equal(stats.excusedDays, 1);
  assert.equal(stats.absentDays, 1);
  assert.equal(stats.rateLabel, '50%');
  assert.equal(computeAttendancePercentage([], '97%'), '97%');
});



