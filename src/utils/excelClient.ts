import * as XLSX from 'xlsx';
import {
  ActivityLogEntry,
  StudentRecord,
  TeacherRecord,
} from '../types/school';
import {
  parseStudentsFromRows,
  parseTeachersFromRows,
} from './schoolLogic';

export interface ExcelParseOutcome {
  students: StudentRecord[];
  teachers: TeacherRecord[];
  importedStudents: number;
  importedTeachers: number;
}

export async function parseExcelWorkbookFile(
  file: File,
  targetType: 'students' | 'teachers' | 'both',
  mode: 'merge' | 'replace',
  currentStudents: StudentRecord[],
  currentTeachers: TeacherRecord[]
): Promise<ExcelParseOutcome> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });

  let nextStudents = [...currentStudents];
  let nextTeachers = [...currentTeachers];
  let importedStudents = 0;
  let importedTeachers = 0;

  if (targetType === 'students') {
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
      raw: true,
      defval: '',
    });
    const res = parseStudentsFromRows(rows, mode, nextStudents);
    nextStudents = res.students;
    importedStudents = res.importedCount;
  } else if (targetType === 'teachers') {
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
      raw: true,
      defval: '',
    });
    const res = parseTeachersFromRows(rows, mode, nextTeachers);
    nextTeachers = res.teachers;
    importedTeachers = res.importedCount;
  } else {
    for (const sheetName of workbook.SheetNames) {
      const sheet = workbook.Sheets[sheetName];
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
        raw: true,
        defval: '',
      });
      const lower = sheetName.toLowerCase();
      if (sheetName.includes('معلم') || lower.includes('teacher')) {
        const res = parseTeachersFromRows(rows, mode, nextTeachers);
        nextTeachers = res.teachers;
        importedTeachers += res.importedCount;
      } else {
        const res = parseStudentsFromRows(rows, mode, nextStudents);
        nextStudents = res.students;
        importedStudents += res.importedCount;
      }
    }
  }

  return {
    students: nextStudents,
    teachers: nextTeachers,
    importedStudents,
    importedTeachers,
  };
}

export function downloadExcelTemplateFile(
  type: 'students' | 'teachers' | 'both'
): void {
  const wb = XLSX.utils.book_new();

  if (type === 'students' || type === 'both') {
    const wsStudents = XLSX.utils.json_to_sheet([
      {
        'كود الطالب': '1003',
        'الرقم القومي': '30902021234567',
        'الاسم': 'نور الدين طارق',
        'الصف': 'الصف الأول الثانوي',
        'الشعبة': 'عام',
        'الدرجات': '94%',
        'الحضور': '98%',
        'ملاحظات': 'منتظم',
      },
      {
        'كود الطالب': '2003',
        'الرقم القومي': '30804041234567',
        'الاسم': 'مريم أشرف',
        'الصف': 'الصف الثاني الثانوي',
        'الشعبة': 'أدبي',
        'الدرجات': '91%',
        'الحضور': '96%',
        'ملاحظات': '',
      },
      {
        'كود الطالب': '3003',
        'الرقم القومي': '30706061234567',
        'الاسم': 'عمر خالد',
        'الصف': 'الصف الثالث الثانوي',
        'الشعبة': 'علمي علوم',
        'الدرجات': '96%',
        'الحضور': '99%',
        'ملاحظات': 'متفوق',
      },
    ]);
    XLSX.utils.book_append_sheet(wb, wsStudents, 'الطلاب');
  }

  if (type === 'teachers' || type === 'both') {
    const wsTeachers = XLSX.utils.json_to_sheet([
      {
        'كود المعلم': 'T204',
        'الرقم القومي': '28408081234567',
        'الاسم': 'أ. مصطفى كامل',
        'المادة': 'الكيمياء',
        'الصفوف': 'الصف الأول والثاني والثالث',
        'الهاتف': '01055555555',
      },
    ]);
    XLSX.utils.book_append_sheet(wb, wsTeachers, 'المعلمين');
  }

  const filename =
    type === 'students'
      ? 'نموذج_بيانات_الطلاب_المحروسة.xlsx'
      : type === 'teachers'
        ? 'نموذج_بيانات_المعلمين_المحروسة.xlsx'
        : 'نموذج_بيانات_المدرسة_الشامل.xlsx';

  XLSX.writeFile(wb, filename);
}

export function exportSchoolWorkbook(
  students: StudentRecord[],
  teachers: TeacherRecord[],
  logs: ActivityLogEntry[]
): void {
  const wb = XLSX.utils.book_new();
  const stSheet = XLSX.utils.json_to_sheet(
    students.map((s) => ({
      ...(s.extraFields || {}),
      'كود الطالب': s.code,
      'الرقم القومي': s.nid,
      'الاسم': s.name,
      'الصف': s.grade,
      'الشعبة': s.track,
      'الدرجات': s.score,
      'الحضور': s.attendance,
      'ملاحظات': s.notes,
    }))
  );
  const trSheet = XLSX.utils.json_to_sheet(
    teachers.map((t) => ({
      ...(t.extraFields || {}),
      'كود المعلم': t.code,
      'الرقم القومي': t.nid,
      'الاسم': t.name,
      'المادة': t.subject,
      'الصفوف': t.grades,
      'الهاتف': t.phone,
    }))
  );
  const logSheet = XLSX.utils.json_to_sheet(
    logs.map((l) => ({
      'الوقت': l.time,
      'المستخدم': l.actor,
      'الصفة': l.role,
      'الإجراء': l.action,
      'التفاصيل': l.details,
    }))
  );

  XLSX.utils.book_append_sheet(wb, stSheet, 'الطلاب');
  XLSX.utils.book_append_sheet(wb, trSheet, 'المعلمين');
  XLSX.utils.book_append_sheet(wb, logSheet, 'تقرير_الأنشطة');

  const today = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `نسخة_مدرسة_المحروسة_${today}.xlsx`);
}

export function exportLogsWorkbook(logs: ActivityLogEntry[]): void {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(
    logs.map((l) => ({
      'الوقت': l.time,
      'المستخدم': l.actor,
      'الصفة': l.role,
      'الإجراء': l.action,
      'التفاصيل': l.details,
    }))
  );
  XLSX.utils.book_append_sheet(wb, ws, 'تقرير_الأنشطة');
  const today = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `تقرير_انشطة_المحروسة_${today}.xlsx`);
}
