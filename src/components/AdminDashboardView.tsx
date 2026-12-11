import { ChangeEvent, FormEvent, useRef, useState } from 'react';
import {
  Activity,
  Calendar,
  CheckCircle2,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  FileUp,
  FolderOpen,
  FolderSync,
  ImagePlus,
  LayoutTemplate,
  Lock,
  LogOut,
  Pencil,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Shield,
  Sliders,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { createDefaultSiteContent, SCHOOL_IMAGES } from '../data/seedData';
import {
  ActivityCategory,
  ActivityItem,
  AdminRole,
  AdminStatePayload,
  NewsItem,
  PublicSchoolPayload,
  SecondaryGrade,
  SiteContentConfig,
  StudentRecord,
  TabConfig,
  TeacherRecord,
  TeacherSharedFile,
  TeacherSharedFileCategory,
} from '../types/school';
import {
  downloadExcelTemplateFile,
  exportLogsWorkbook,
  exportSchoolWorkbook,
  parseExcelWorkbookFile,
} from '../utils/excelClient';
import {
  readUploadedDocumentFile,
  readUploadedImageAsDataUrl,
  readUploadedTeacherSharedFile,
} from '../utils/imageUpload';
import {
  extractClassroomOptions,
  filterAndSortStudentsByGradeAndClass,
  getStudentClassroom,
} from '../utils/schoolLogic';
import { AdminInboxAndSchedules } from './AdminInboxAndSchedules';
import { AdminLookupAndPasswords } from './AdminLookupAndPasswords';
import { BulkTeacherDocsPanel } from './BulkTeacherDocsPanel';
import {
  SharedFilePreviewModal,
  StudentEnrollmentModal,
  TeacherSalaryModal,
  TeacherStatusModal,
} from './PrintableDocuments';
import { SchoolImage } from './SchoolImage';

interface AdminDashboardViewProps {
  token: string | null;
  adminState: AdminStatePayload | null;
  onTokenChange: (token: string | null) => void;
  onAdminStateChange: (state: AdminStatePayload | null) => void;
  onPublicDataSync: (publicData: PublicSchoolPayload) => void;
}

type AdminSection =
  | 'lookup'
  | 'students'
  | 'teachers'
  | 'excel'
  | 'inboxSchedules'
  | 'tabs'
  | 'siteContent'
  | 'content'
  | 'branding'
  | 'reports';

export function AdminDashboardView({
  token,
  adminState,
  onTokenChange,
  onAdminStateChange,
  onPublicDataSync,
}: AdminDashboardViewProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);

  const [activeSubtab, setActiveSubtab] = useState<AdminSection>(() =>
    adminState?.currentAdminRole === 'content_editor' ? 'content' : 'lookup'
  );
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Student CRUD state
  const [gradeFilter, setGradeFilter] = useState('الكل');
  const [studentClassFilter, setStudentClassFilter] = useState('الكل');
  const [studentQuery, setStudentQuery] = useState('');
  const [editingStudentIdx, setEditingStudentIdx] = useState<number | null>(null);
  const [showStudentForm, setShowStudentForm] = useState(false);
  const [stForm, setStForm] = useState<StudentRecord>({
    code: '',
    nid: '',
    name: '',
    grade: 'الصف الأول الثانوي',
    track: 'عام',
    score: '',
    attendance: '',
    notes: '',
    password: '',
  });
  const [confirmDeleteStudentCode, setConfirmDeleteStudentCode] = useState<
    string | null
  >(null);

  // Teacher CRUD state
  const [teacherQuery, setTeacherQuery] = useState('');
  const [editingTeacherIdx, setEditingTeacherIdx] = useState<number | null>(null);
  const [showTeacherForm, setShowTeacherForm] = useState(false);
  const [trForm, setTrForm] = useState<TeacherRecord>({
    code: '',
    nid: '',
    name: '',
    subject: '',
    grades: '',
    phone: '',
    password: '',
  });
  const [confirmDeleteTeacherCode, setConfirmDeleteTeacherCode] = useState<
    string | null
  >(null);

  // Shared teacher files (year-work sheets, classroom lists, etc.)
  const [sharedTitle, setSharedTitle] = useState('');
  const [sharedCategory, setSharedCategory] =
    useState<TeacherSharedFileCategory>('كشوف أعمال السنة');
  const [sharedGradeScope, setSharedGradeScope] = useState('الكل');
  const [sharedClassScope, setSharedClassScope] = useState('');
  const [sharedNotes, setSharedNotes] = useState('');
  const [sharedPickedFile, setSharedPickedFile] = useState<File | null>(null);
  const sharedFileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadingSharedFile, setUploadingSharedFile] = useState(false);
  const [previewSharedFile, setPreviewSharedFile] =
    useState<TeacherSharedFile | null>(null);

  // Optional direct File System Access handle to overwrite exact Drive/device copy
  const [linkedSyncHandle, setLinkedSyncHandle] = useState<{
    createWritable(): Promise<{
      write(data: string): Promise<void>;
      close(): Promise<void>;
    }>;
  } | null>(null);

  // Row print preview & individual teacher documents modals inside Admin tab
  const [rowPrintStudent, setRowPrintStudent] = useState<StudentRecord | null>(null);
  const [rowStatusTeacher, setRowStatusTeacher] = useState<TeacherRecord | null>(null);
  const [rowSalaryTeacher, setRowSalaryTeacher] = useState<TeacherRecord | null>(null);
  const [docModalTeacherCode, setDocModalTeacherCode] = useState<string | null>(null);
  const [uploadingTeacherDocKind, setUploadingTeacherDocKind] = useState<
    'statusSheet' | 'salarySlip' | null
  >(null);
  const [restoringBackup, setRestoringBackup] = useState(false);

  // Excel import state
  const [excelType, setExcelType] = useState<'students' | 'teachers' | 'both'>(
    'students'
  );
  const [excelMode, setExcelMode] = useState<'merge' | 'replace'>('merge');
  const [excelFile, setExcelFile] = useState<File | null>(null);
  const [importingExcel, setImportingExcel] = useState(false);

  // Tabs editor state
  const [draftTabs, setDraftTabs] = useState<TabConfig[]>(
    () => adminState?.tabs || []
  );

  // Site Content full editor state
  const [draftSiteContent, setDraftSiteContent] = useState<SiteContentConfig>(
    () => adminState?.siteContent || createDefaultSiteContent()
  );

  // Activities & News editor state
  const [editingActivityId, setEditingActivityId] = useState<string | null>(null);
  const [actTitle, setActTitle] = useState('');
  const [actCat, setActCat] = useState<ActivityCategory>('علمية');
  const [actImage, setActImage] = useState<string>(SCHOOL_IMAGES.scienceLab);
  const [actGallery, setActGallery] = useState<string[]>([]);
  const [actDesc, setActDesc] = useState('');

  const [editingNewsId, setEditingNewsId] = useState<string | null>(null);
  const [newsTitle, setNewsTitle] = useState('');
  const [newsTag, setNewsTag] = useState('أخبار تعليمية');
  const [newsImage, setNewsImage] = useState<string>(SCHOOL_IMAGES.classroom);
  const [newsDesc, setNewsDesc] = useState('');
  const [newsPinned, setNewsPinned] = useState(false);

  // Branding & Credentials state
  const [brandName, setBrandName] = useState(() => adminState?.schoolName || '');
  const [brandLogo, setBrandLogo] = useState(() => adminState?.logo || '');
  const [newAdminUser, setNewAdminUser] = useState(
    () => adminState?.adminUsername || ''
  );
  const [newAdminPass, setNewAdminPass] = useState('');

  // Sub-admin accounts form
  const [subUser, setSubUser] = useState('');
  const [subDisplayName, setSubDisplayName] = useState('');
  const [subRole, setSubRole] = useState<AdminRole>('students_staff');
  const [subPassword, setSubPassword] = useState('');

  function syncStates(
    nextAdmin: AdminStatePayload,
    nextPublic?: PublicSchoolPayload
  ) {
    onAdminStateChange(nextAdmin);
    setDraftTabs(nextAdmin.tabs);
    setDraftSiteContent(nextAdmin.siteContent || createDefaultSiteContent());
    setBrandName(nextAdmin.schoolName);
    setBrandLogo(nextAdmin.logo);
    setNewAdminUser(nextAdmin.adminUsername);
    if (nextPublic) {
      onPublicDataSync(nextPublic);
    }
  }

  async function handleAdminLogin(e: FormEvent) {
    e.preventDefault();
    setLoginError('');
    setLoggingIn(true);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: username.trim(),
          password: password.trim(),
        }),
      });
      const payload = await res.json();
      if (!res.ok) {
        setLoginError(payload.error || 'بيانات الدخول غير صحيحة.');
        return;
      }
      onTokenChange(payload.token);
      syncStates(payload.adminState, payload.publicState);
      if (payload.adminState?.currentAdminRole === 'content_editor') {
        setActiveSubtab('content');
      } else {
        setActiveSubtab('lookup');
      }
      setPassword('');
    } catch {
      setLoginError('حدث خطأ في الاتصال بالخادم.');
    } finally {
      setLoggingIn(false);
    }
  }

  async function handleAdminLogout() {
    if (token) {
      await fetch('/api/admin/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {});
    }
    onTokenChange(null);
    onAdminStateChange(null);
    setFeedback(null);
  }

  async function authedRequest(
    url: string,
    method: 'PUT' | 'POST' | 'DELETE',
    body?: unknown
  ) {
    if (!token) return null;
    const res = await fetch(url, {
      method,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const payload = await res.json();
    if (!res.ok) {
      throw new Error(payload.error || 'فشل تنفيذ العملية.');
    }
    return payload;
  }

  async function handleImageUpload(
    e: ChangeEvent<HTMLInputElement>,
    onLoad: (dataUrl: string) => void
  ) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await readUploadedImageAsDataUrl(file);
      onLoad(dataUrl);
    } catch {
      setFeedback({ type: 'error', text: 'تعذر قراءة ملف الصورة المختار.' });
    }
  }

  async function handleMultipleGalleryUpload(e: ChangeEvent<HTMLInputElement>) {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    try {
      const loaded: string[] = [];
      for (const file of Array.from(files).slice(0, 6)) {
        const dataUrl = await readUploadedImageAsDataUrl(file);
        loaded.push(dataUrl);
      }
      setActGallery((prev) => Array.from(new Set([...prev, ...loaded])));
    } catch {
      setFeedback({ type: 'error', text: 'تعذر قراءة بعض صور الألبوم.' });
    }
  }

  // Student handlers
  function openNewStudentForm() {
    setEditingStudentIdx(null);
    setStForm({
      code: '',
      nid: '',
      name: '',
      grade: 'الصف الأول الثانوي',
      track: 'عام',
      score: '',
      attendance: '',
      notes: '',
      password: '',
    });
    setShowStudentForm(true);
  }

  function openEditStudentForm(student: StudentRecord) {
    if (!adminState) return;
    const idx = adminState.students.findIndex((s) => s.code === student.code);
    setEditingStudentIdx(idx >= 0 ? idx : null);
    setStForm({ ...student, password: student.password || '' });
    setShowStudentForm(true);
  }

  async function handleSaveStudent(e: FormEvent) {
    e.preventDefault();
    if (!adminState) return;
    setFeedback(null);
    const code = stForm.code.trim();
    const nid = stForm.nid.trim();
    const name = stForm.name.trim();
    const track = stForm.track.trim() || 'عام';
    const score = stForm.score.trim() || '-';
    const attendance = stForm.attendance.trim() || '-';
    const notes = stForm.notes.trim();
    const pass = (stForm.password || '').trim();

    const cleanStudent: StudentRecord = {
      ...stForm,
      code,
      nid,
      name,
      track,
      score,
      attendance,
      notes,
      password: pass,
      extraFields: {
        ...(stForm.extraFields || {}),
        'كود الطالب': code,
        'الرقم القومي': nid,
        'الاسم': name,
        'الصف': stForm.grade,
        'الشعبة': track,
        'الدرجات': score,
        'الحضور': attendance,
        ...(notes ? { 'ملاحظات': notes } : {}),
      },
    };
    const nextStudents = [...adminState.students];
    if (editingStudentIdx !== null && editingStudentIdx >= 0) {
      nextStudents[editingStudentIdx] = cleanStudent;
    } else {
      nextStudents.push(cleanStudent);
    }

    try {
      const payload = await authedRequest('/api/admin/students', 'PUT', {
        students: nextStudents,
        logDetails:
          editingStudentIdx !== null
            ? `تعديل الطالب ${cleanStudent.name} (${cleanStudent.code})`
            : `إضافة الطالب ${cleanStudent.name} (${cleanStudent.code})`,
      });
      if (payload) {
        syncStates(payload.adminState, payload.publicState);
        setShowStudentForm(false);
        setFeedback({ type: 'success', text: 'تم حفظ بيانات الطالب وتحديث الموقع.' });
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'فشل الحفظ',
      });
    }
  }

  async function handleDeleteStudent(code: string) {
    if (!adminState) return;
    const target = adminState.students.find((s) => s.code === code);
    const nextStudents = adminState.students.filter((s) => s.code !== code);
    try {
      const payload = await authedRequest('/api/admin/students', 'PUT', {
        students: nextStudents,
        logDetails: `حذف الطالب ${target?.name || code}`,
      });
      if (payload) {
        syncStates(payload.adminState, payload.publicState);
        setConfirmDeleteStudentCode(null);
        setFeedback({ type: 'success', text: 'تم حذف الطالب بنجاح.' });
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'فشل الحذف',
      });
    }
  }

  // Teacher handlers
  function openNewTeacherForm() {
    setEditingTeacherIdx(null);
    setTrForm({
      code: '',
      nid: '',
      name: '',
      subject: '',
      grades: '',
      phone: '',
      password: '',
    });
    setShowTeacherForm(true);
  }

  function openEditTeacherForm(teacher: TeacherRecord) {
    if (!adminState) return;
    const idx = adminState.teachers.findIndex((t) => t.code === teacher.code);
    setEditingTeacherIdx(idx >= 0 ? idx : null);
    setTrForm({ ...teacher, password: teacher.password || '' });
    setShowTeacherForm(true);
  }

  async function handleSaveTeacher(e: FormEvent) {
    e.preventDefault();
    if (!adminState) return;
    setFeedback(null);
    const code = trForm.code.trim();
    const nid = trForm.nid.trim();
    const name = trForm.name.trim();
    const subject = trForm.subject.trim() || '-';
    const grades = trForm.grades.trim() || 'المرحلة الثانوية';
    const phone = trForm.phone.trim() || '-';
    const pass = (trForm.password || '').trim();

    const cleanTeacher: TeacherRecord = {
      ...trForm,
      code,
      nid,
      name,
      subject,
      grades,
      phone,
      password: pass,
      extraFields: {
        ...(trForm.extraFields || {}),
        'كود المعلم': code,
        'الرقم القومي': nid,
        'الاسم': name,
        'المادة': subject,
        'الصفوف': grades,
        'الهاتف': phone,
      },
    };
    const nextTeachers = [...adminState.teachers];
    if (editingTeacherIdx !== null && editingTeacherIdx >= 0) {
      nextTeachers[editingTeacherIdx] = cleanTeacher;
    } else {
      nextTeachers.push(cleanTeacher);
    }

    try {
      const payload = await authedRequest('/api/admin/teachers', 'PUT', {
        teachers: nextTeachers,
        logDetails:
          editingTeacherIdx !== null
            ? `تعديل المعلم ${cleanTeacher.name} (${cleanTeacher.code})`
            : `إضافة المعلم ${cleanTeacher.name} (${cleanTeacher.code})`,
      });
      if (payload) {
        syncStates(payload.adminState, payload.publicState);
        setShowTeacherForm(false);
        setFeedback({ type: 'success', text: 'تم حفظ بيانات المعلم وتحديث الموقع.' });
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'فشل الحفظ',
      });
    }
  }

  async function handleDeleteTeacher(code: string) {
    if (!adminState) return;
    const target = adminState.teachers.find((t) => t.code === code);
    const nextTeachers = adminState.teachers.filter((t) => t.code !== code);
    try {
      const payload = await authedRequest('/api/admin/teachers', 'PUT', {
        teachers: nextTeachers,
        logDetails: `حذف المعلم ${target?.name || code}`,
      });
      if (payload) {
        syncStates(payload.adminState, payload.publicState);
        setConfirmDeleteTeacherCode(null);
        setFeedback({ type: 'success', text: 'تم حذف المعلم بنجاح.' });
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'فشل الحذف',
      });
    }
  }

  async function handleUploadIndividualTeacherDoc(
    teacherCode: string,
    kind: 'statusSheet' | 'salarySlip',
    e: ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setFeedback(null);
    setUploadingTeacherDocKind(kind);
    try {
      const docPayload = await readUploadedDocumentFile(file);
      const payload = await authedRequest(
        `/api/admin/teachers/${encodeURIComponent(teacherCode)}/documents`,
        'PUT',
        { kind, document: docPayload }
      );
      if (payload) {
        syncStates(payload.adminState, payload.publicState);
        setFeedback({
          type: 'success',
          text:
            kind === 'statusSheet'
              ? `تم رفع وحفظ صحيفة الحالة الفردية للمعلم (${teacherCode}) بنجاح دون الحاجة لإعادة النشر.`
              : `تم رفع وحفظ مفردات المرتب الفردية للمعلم (${teacherCode}) بنجاح دون الحاجة لإعادة النشر.`,
        });
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'تعذر رفع المستند للمعلم.',
      });
    } finally {
      setUploadingTeacherDocKind(null);
    }
  }

  async function handleUploadSharedTeacherFile(e: FormEvent) {
    e.preventDefault();
    if (!sharedTitle.trim() || !sharedPickedFile) {
      setFeedback({
        type: 'error',
        text: 'يرجى كتابة عنوان الملف واختيار ملف للرفع (PDF أو Excel أو CSV أو صورة).',
      });
      return;
    }

    setFeedback(null);
    setUploadingSharedFile(true);
    try {
      const parsedFile = await readUploadedTeacherSharedFile(sharedPickedFile);
      const payload = await authedRequest(
        '/api/admin/teacher-shared-files',
        'POST',
        {
          title: sharedTitle.trim(),
          category: sharedCategory,
          gradeScope: sharedGradeScope,
          classScope: sharedClassScope.trim() || undefined,
          notes: sharedNotes.trim() || undefined,
          fileName: parsedFile.fileName,
          mimeType: parsedFile.mimeType,
          dataUrl: parsedFile.dataUrl,
        }
      );
      if (payload) {
        syncStates(payload.adminState, payload.publicState);
        setSharedTitle('');
        setSharedClassScope('');
        setSharedNotes('');
        setSharedPickedFile(null);
        if (sharedFileInputRef.current) {
          sharedFileInputRef.current.value = '';
        }
        setFeedback({
          type: 'success',
          text: 'تم رفع الملف ونشره مباشرة في بوابة المعلم وتحديث النسخة الموحدة دون إعادة نشر.',
        });
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'تعذر رفع الملف الإضافي للمعلمين.',
      });
    } finally {
      setUploadingSharedFile(false);
    }
  }

  async function handleDeleteSharedTeacherFile(id: string) {
    setFeedback(null);
    try {
      const payload = await authedRequest(
        `/api/admin/teacher-shared-files/${encodeURIComponent(id)}`,
        'DELETE'
      );
      if (payload) {
        syncStates(payload.adminState, payload.publicState);
        setFeedback({
          type: 'success',
          text: 'تم حذف الملف الإضافي من بوابة المعلم.',
        });
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'تعذر حذف الملف.',
      });
    }
  }

  async function handleRemoveIndividualTeacherDoc(
    teacherCode: string,
    kind: 'statusSheet' | 'salarySlip'
  ) {
    setFeedback(null);
    setUploadingTeacherDocKind(kind);
    try {
      const payload = await authedRequest(
        `/api/admin/teachers/${encodeURIComponent(teacherCode)}/documents`,
        'PUT',
        { kind, document: null }
      );
      if (payload) {
        syncStates(payload.adminState, payload.publicState);
        setFeedback({
          type: 'success',
          text:
            kind === 'statusSheet'
              ? 'تمت إزالة ملف صحيفة الحالة المرفوع والعودة للنموذج المنسق التلقائي.'
              : 'تمت إزالة ملف مفردات المرتب المرفوع والعودة للنموذج المنسق التلقائي.',
        });
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'تعذر إزالة المستند.',
      });
    } finally {
      setUploadingTeacherDocKind(null);
    }
  }

  // Excel import handler
  async function handleExcelImport(e: FormEvent) {
    e.preventDefault();
    if (!adminState || !excelFile) {
      setFeedback({ type: 'error', text: 'يرجى اختيار ملف إكسيل أولاً.' });
      return;
    }
    setImportingExcel(true);
    setFeedback(null);
    try {
      const parsed = await parseExcelWorkbookFile(
        excelFile,
        excelType,
        excelMode,
        adminState.students,
        adminState.teachers
      );
      const payload = await authedRequest('/api/admin/bulk-import', 'POST', {
        students: parsed.students,
        teachers: parsed.teachers,
        fileName: excelFile.name,
        importedStudents: parsed.importedStudents,
        importedTeachers: parsed.importedTeachers,
      });
      if (payload) {
        syncStates(payload.adminState, payload.publicState);
        setExcelFile(null);
        setFeedback({
          type: 'success',
          text: `تم الاستيراد بنجاح: ${parsed.importedStudents} طالب و ${parsed.importedTeachers} معلم مع تجميع كافة أعمدة ملف الإكسيل.`,
        });
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'تعذر قراءة ملف الإكسيل. تأكد من تنسيق الأعمدة.',
      });
    } finally {
      setImportingExcel(false);
    }
  }

  // Tabs settings handler
  async function handleSaveTabs() {
    setFeedback(null);
    try {
      const payload = await authedRequest('/api/admin/tabs', 'PUT', {
        tabs: draftTabs,
      });
      if (payload) {
        syncStates(payload.adminState, payload.publicState);
        setFeedback({
          type: 'success',
          text: 'تم تحديث إعدادات التبويبات وتطبيقها على جميع زوار الموقع.',
        });
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'فشل تحديث التبويبات',
      });
    }
  }

  // Site Content full editor handler
  async function handleSaveSiteContent(e: FormEvent) {
    e.preventDefault();
    setFeedback(null);
    try {
      const payload = await authedRequest('/api/admin/site-content', 'PUT', {
        siteContent: draftSiteContent,
      });
      if (payload) {
        syncStates(payload.adminState, payload.publicState);
        setFeedback({
          type: 'success',
          text: 'تم حفظ وتطبيق جميع تعديلات نصوص وصور عناصر الموقع بنجاح.',
        });
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'فشل حفظ عناصر الموقع',
      });
    }
  }

  // Activities & News handlers
  function startEditActivity(item: ActivityItem) {
    setEditingActivityId(item.id);
    setActTitle(item.title);
    setActCat(item.category);
    setActImage(item.image);
    setActGallery(item.galleryImages || []);
    setActDesc(item.desc);
  }

  function resetActivityForm() {
    setEditingActivityId(null);
    setActTitle('');
    setActCat('علمية');
    setActImage(SCHOOL_IMAGES.scienceLab);
    setActGallery([]);
    setActDesc('');
  }

  async function handleSaveActivity(e: FormEvent) {
    e.preventDefault();
    if (!adminState || !actTitle.trim() || !actDesc.trim()) return;
    setFeedback(null);

    try {
      let nextActivities: ActivityItem[];
      let logDetails: string;
      const cleanGallery = Array.from(
        new Set([actImage || SCHOOL_IMAGES.scienceLab, ...actGallery])
      );

      if (editingActivityId) {
        nextActivities = adminState.activities.map((a) =>
          a.id === editingActivityId
            ? {
                ...a,
                title: actTitle.trim(),
                category: actCat,
                image: actImage || SCHOOL_IMAGES.scienceLab,
                galleryImages: cleanGallery,
                desc: actDesc.trim(),
              }
            : a
        );
        logDetails = `تعديل نشاط: ${actTitle.trim()}`;
      } else {
        const newItem: ActivityItem = {
          id: `act-${Date.now()}`,
          title: actTitle.trim(),
          category: actCat,
          image: actImage || SCHOOL_IMAGES.scienceLab,
          galleryImages: cleanGallery,
          desc: actDesc.trim(),
        };
        nextActivities = [newItem, ...adminState.activities];
        logDetails = `إضافة نشاط: ${newItem.title}`;
      }

      const payload = await authedRequest('/api/admin/content', 'PUT', {
        activities: nextActivities,
        logDetails,
      });
      if (payload) {
        syncStates(payload.adminState, payload.publicState);
        resetActivityForm();
        setFeedback({
          type: 'success',
          text: editingActivityId
            ? 'تم تعديل النشاط وألبوم صوره في صفحة أنشطة المدرسة.'
            : 'تم نشر النشاط الجديد مع الصور في صفحة أنشطة المدرسة.',
        });
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'فشل حفظ النشاط',
      });
    }
  }

  async function handleDeleteActivity(id: string) {
    if (!adminState) return;
    const target = adminState.activities.find((a) => a.id === id);
    const nextActivities = adminState.activities.filter((a) => a.id !== id);
    const payload = await authedRequest('/api/admin/content', 'PUT', {
      activities: nextActivities,
      logDetails: `حذف نشاط: ${target?.title || id}`,
    });
    if (payload) {
      syncStates(payload.adminState, payload.publicState);
      if (editingActivityId === id) resetActivityForm();
      setFeedback({ type: 'success', text: 'تم حذف النشاط.' });
    }
  }

  function startEditNews(item: NewsItem) {
    setEditingNewsId(item.id);
    setNewsTitle(item.title);
    setNewsTag(item.tag);
    setNewsImage(item.image);
    setNewsDesc(item.desc);
    setNewsPinned(Boolean(item.pinned));
  }

  function resetNewsForm() {
    setEditingNewsId(null);
    setNewsTitle('');
    setNewsTag('أخبار تعليمية');
    setNewsImage(SCHOOL_IMAGES.classroom);
    setNewsDesc('');
    setNewsPinned(false);
  }

  async function handleSaveNews(e: FormEvent) {
    e.preventDefault();
    if (!adminState || !newsTitle.trim() || !newsDesc.trim()) return;
    setFeedback(null);

    try {
      let nextNews: NewsItem[];
      let logDetails: string;
      if (editingNewsId) {
        nextNews = adminState.news.map((n) =>
          n.id === editingNewsId
            ? {
                ...n,
                title: newsTitle.trim(),
                tag: newsTag.trim() || 'أخبار تعليمية',
                image: newsImage || SCHOOL_IMAGES.classroom,
                desc: newsDesc.trim(),
                pinned: newsPinned,
              }
            : n
        );
        logDetails = `تعديل خبر تعليمي: ${newsTitle.trim()}`;
      } else {
        const newItem: NewsItem = {
          id: `news-${Date.now()}`,
          title: newsTitle.trim(),
          tag: newsTag.trim() || 'أخبار تعليمية',
          date: new Date().toISOString().slice(0, 10).replace(/-/g, '/'),
          image: newsImage || SCHOOL_IMAGES.classroom,
          desc: newsDesc.trim(),
          pinned: newsPinned,
        };
        nextNews = [newItem, ...adminState.news];
        logDetails = `نشر خبر تعليمي: ${newItem.title}`;
      }

      const payload = await authedRequest('/api/admin/content', 'PUT', {
        news: nextNews,
        logDetails,
      });
      if (payload) {
        syncStates(payload.adminState, payload.publicState);
        resetNewsForm();
        setFeedback({
          type: 'success',
          text: editingNewsId
            ? 'تم تعديل الخبر التعليمي وصورته بنجاح.'
            : 'تم نشر الخبر التعليمي مع الصورة بنجاح.',
        });
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'فشل حفظ الخبر',
      });
    }
  }

  async function handleDeleteNews(id: string) {
    if (!adminState) return;
    const target = adminState.news.find((n) => n.id === id);
    const nextNews = adminState.news.filter((n) => n.id !== id);
    const payload = await authedRequest('/api/admin/content', 'PUT', {
      news: nextNews,
      logDetails: `حذف خبر: ${target?.title || id}`,
    });
    if (payload) {
      syncStates(payload.adminState, payload.publicState);
      if (editingNewsId === id) resetNewsForm();
      setFeedback({ type: 'success', text: 'تم حذف الخبر.' });
    }
  }

  // Branding & Credentials handler
  async function handleSaveBranding(e: FormEvent) {
    e.preventDefault();
    setFeedback(null);
    try {
      const payload = await authedRequest('/api/admin/branding', 'PUT', {
        schoolName: brandName.trim(),
        logo: brandLogo,
        adminUsername: newAdminUser.trim(),
        adminPassword: newAdminPass.trim() || undefined,
      });
      if (payload) {
        syncStates(payload.adminState, payload.publicState);
        setNewAdminPass('');
        setFeedback({
          type: 'success',
          text: 'تم حفظ شعار المدرسة وإعدادات الإدارة بنجاح.',
        });
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'فشل حفظ الإعدادات',
      });
    }
  }

  async function handleAddSubAdmin(e: FormEvent) {
    e.preventDefault();
    setFeedback(null);
    try {
      const payload = await authedRequest('/api/admin/subadmins', 'POST', {
        username: subUser.trim(),
        displayName: subDisplayName.trim(),
        role: subRole,
        password: subPassword.trim(),
      });
      if (payload) {
        syncStates(payload.adminState, payload.publicState);
        setSubUser('');
        setSubDisplayName('');
        setSubPassword('');
        setFeedback({ type: 'success', text: 'تم إضافة حساب المشرف الفرعي وتشفير كلمة مروره.' });
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'فشل إضافة المشرف',
      });
    }
  }

  async function handleDeleteSubAdmin(id: string) {
    setFeedback(null);
    try {
      const payload = await authedRequest(`/api/admin/subadmins/${id}`, 'DELETE');
      if (payload) {
        syncStates(payload.adminState, payload.publicState);
        setFeedback({ type: 'success', text: 'تم حذف حساب المشرف الفرعي.' });
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'فشل حذف المشرف',
      });
    }
  }

  async function handleCreateDailyBackupNow() {
    setFeedback(null);
    try {
      const payload = await authedRequest('/api/admin/backup-now', 'POST');
      if (payload) {
        syncStates(payload.adminState, payload.publicState);
        setFeedback({
          type: 'success',
          text: 'تم حفظ النسخة الاحتياطية اليومية المحدثة على الخادم.',
        });
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'فشل إنشاء النسخة',
      });
    }
  }

  async function handleDownloadDailySnapshot(date: string) {
    if (!token) return;
    const res = await fetch(`/api/admin/backups/${date}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Mahrousa_School_Daily_${date}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleDownloadSyncCopy() {
    if (!token) return;
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/sync-copy', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        setFeedback({ type: 'error', text: 'تعذر تنزيل النسخة الموحدة.' });
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'Mahrousa_School_Sync_Copy.json';
      a.click();
      URL.revokeObjectURL(url);
      setFeedback({
        type: 'success',
        text: 'تم تنزيل نفس النسخة الموحدة المحدثة (Mahrousa_School_Sync_Copy.json) لحفظها أو استبدالها في مجلد Drive دون الحاجة لإعادة النشر.',
      });
    } catch {
      setFeedback({ type: 'error', text: 'حدث خطأ أثناء تنزيل النسخة الموحدة.' });
    }
  }

  async function handleWriteSameDriveFile() {
    if (!token) return;
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/sync-copy', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        setFeedback({ type: 'error', text: 'تعذر جلب النسخة الموحدة.' });
        return;
      }
      const snapshotText = await res.text();
      const win = window as unknown as {
        showSaveFilePicker?: (opts?: unknown) => Promise<{
          createWritable(): Promise<{
            write(data: string): Promise<void>;
            close(): Promise<void>;
          }>;
        }>;
      };

      if (typeof win.showSaveFilePicker === 'function') {
        let handle = linkedSyncHandle;
        if (!handle) {
          handle = await win.showSaveFilePicker({
            suggestedName: 'Mahrousa_School_Sync_Copy.json',
            types: [
              {
                description: 'School Sync Copy JSON',
                accept: { 'application/json': ['.json'] },
              },
            ],
          });
          setLinkedSyncHandle(handle);
        }
        const writable = await handle.createWritable();
        await writable.write(snapshotText);
        await writable.close();
        setFeedback({
          type: 'success',
          text: 'تم تحديث الكتابة مباشرة على نفس ملف النسخة المربوط (Drive المحلي / الجهاز) دون إنشاء نسخ مكررة ودون إعادة نشر.',
        });
        return;
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      // Fall back cleanly to direct download in restricted iframes or browsers without File System Access
    }
    await handleDownloadSyncCopy();
  }

  async function handleRestoreBackupFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setFeedback(null);
    setRestoringBackup(true);
    try {
      const text = await file.text();
      const parsedSnapshot = JSON.parse(text);
      const payload = await authedRequest('/api/admin/restore-backup', 'POST', {
        snapshot: parsedSnapshot,
      });
      if (payload) {
        syncStates(payload.adminState, payload.publicState);
        setFeedback({
          type: 'success',
          text: 'تمت استعادة وتطبيق النسخة المحفوظة على الموقع فوراً دون الحاجة لإعادة نشر التطبيق.',
        });
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'تعذر استعادة الملف. تأكد من اختيار ملف JSON خاص بنسخة المدرسة.',
      });
    } finally {
      setRestoringBackup(false);
    }
  }

  async function handleClearLogs() {
    const payload = await authedRequest('/api/admin/logs', 'DELETE');
    if (payload) {
      syncStates(payload.adminState, payload.publicState);
      setFeedback({ type: 'success', text: 'تم مسح سجل الأنشطة وبدء سجل جديد.' });
    }
  }

  const inputClass =
    'w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 px-3 py-2 text-sm focus:border-blue-600 dark:focus:border-amber-400 focus:outline-none';

  // Login Gate
  if (!token || !adminState) {
    return (
      <div className="max-w-lg mx-auto overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95">
        <div className="aspect-[16/7] w-full overflow-hidden bg-slate-100 dark:bg-slate-800">
          <SchoolImage
            src={SCHOOL_IMAGES.scienceLab}
            alt="إدارة الموقع"
            className="h-full w-full object-cover"
          />
        </div>
        <div className="p-6 md:p-8 space-y-5">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-700 dark:text-amber-400 mb-1">
              <Lock className="w-3.5 h-3.5" aria-hidden="true" />
              <span>صلاحية مسؤول الموقع والمشرفين</span>
            </p>
            <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">
              تسجيل دخول إدارة الموقع
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
              الاستعلام الشامل عن الطلاب والمعلمين، إدارة كلمات السر والموافقات، استيراد
              Excel، وصندوق الرسائل والجداول.
            </p>
          </div>

          <form onSubmit={handleAdminLogin} className="space-y-4">
            <div>
              <label
                htmlFor="admin-username"
                className="block text-sm font-bold text-slate-800 dark:text-slate-200 mb-1.5"
              >
                اسم المستخدم
              </label>
              <input
                id="admin-username"
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="admin"
                className={inputClass}
              />
            </div>

            <div>
              <label
                htmlFor="admin-password"
                className="block text-sm font-bold text-slate-800 dark:text-slate-200 mb-1.5"
              >
                كلمة المرور
              </label>
              <input
                id="admin-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className={inputClass}
              />
            </div>

            {loginError && (
              <div
                role="alert"
                className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/60 px-4 py-3 text-sm font-medium text-red-800 dark:text-red-300"
              >
                {loginError}
              </div>
            )}

            <button
              type="submit"
              disabled={loggingIn}
              className="w-full rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-60 transition-colors cursor-pointer"
            >
              {loggingIn ? 'جاري الدخول...' : 'دخول لوحة الإدارة'}
            </button>
          </form>

          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 p-3.5 text-xs text-slate-600 dark:text-slate-300">
            <strong>بيانات الدخول الافتراضية:</strong> المستخدم{' '}
            <span className="font-mono-tabular font-bold">admin</span> · كلمة المرور{' '}
            <span className="font-mono-tabular font-bold">admin123</span>
          </div>
        </div>
      </div>
    );
  }

  const role = adminState.currentAdminRole;
  const isSuper = role === 'super';
  const canPeople = role === 'super' || role === 'students_staff';
  const canContent = role === 'super' || role === 'content_editor';

  const allSubtabs: {
    id: AdminSection;
    label: string;
    icon: typeof Users;
    allowed: boolean;
  }[] = [
    {
      id: 'lookup',
      label: 'الاستعلام وكلمات السر',
      icon: Search,
      allowed: canPeople,
    },
    {
      id: 'students',
      label: 'الطلاب (1 و 2 و 3)',
      icon: Users,
      allowed: canPeople,
    },
    { id: 'teachers', label: 'المعلمون', icon: Users, allowed: canPeople },
    {
      id: 'excel',
      label: 'استيراد Excel',
      icon: FileSpreadsheet,
      allowed: canPeople,
    },
    {
      id: 'inboxSchedules',
      label: 'الرسائل والجداول',
      icon: Calendar,
      allowed: canPeople || canContent,
    },
    { id: 'tabs', label: 'التحكم بالتبويبات', icon: Sliders, allowed: isSuper },
    {
      id: 'siteContent',
      label: 'عناصر ونصوص الموقع',
      icon: LayoutTemplate,
      allowed: canContent,
    },
    {
      id: 'content',
      label: 'الأنشطة والأخبار',
      icon: Activity,
      allowed: canContent,
    },
    {
      id: 'branding',
      label: 'الشعار والمشرفون والنسخ',
      icon: RefreshCw,
      allowed: isSuper,
    },
    {
      id: 'reports',
      label: 'تقارير المستخدمين',
      icon: FileSpreadsheet,
      allowed: isSuper,
    },
  ];

  const subtabs = allSubtabs.filter((t) => t.allowed);

  const studentClassOptions = extractClassroomOptions(
    adminState.students,
    gradeFilter
  );
  const activeStudentClassFilter =
    studentClassFilter === 'الكل' ||
    studentClassOptions.includes(studentClassFilter)
      ? studentClassFilter
      : 'الكل';

  const filteredStudents = filterAndSortStudentsByGradeAndClass(
    adminState.students,
    gradeFilter,
    activeStudentClassFilter,
    studentQuery
  );
  const tq = teacherQuery.trim().toLowerCase();
  const filteredTeachers = adminState.teachers.filter(
    (t) =>
      !tq ||
      t.name.toLowerCase().includes(tq) ||
      t.code.toLowerCase().includes(tq) ||
      t.nid.includes(tq) ||
      t.subject.toLowerCase().includes(tq)
  );

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 overflow-hidden">
      {/* Admin Top Header */}
      <div className="bg-slate-900 dark:bg-slate-950 text-white px-6 py-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-800">
        <div>
          <h2 className="text-xl font-extrabold">{adminState.schoolName}</h2>
          <p className="text-xs text-slate-300 mt-1">
            {adminState.currentAdminName} · آخر حفظ: {adminState.lastUpdated} · آخر نسخة يومية:{' '}
            <span className="font-mono-tabular">{adminState.lastDailyBackupDate}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canPeople && (
            <button
              type="button"
              onClick={() =>
                exportSchoolWorkbook(
                  adminState.students,
                  adminState.teachers,
                  adminState.logs
                )
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>تصدير Excel شامل</span>
            </button>
          )}
          {isSuper && (
            <button
              type="button"
              onClick={handleCreateDailyBackupNow}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-teal-500 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>تحديث النسخة اليومية</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleAdminLogout}
            className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-red-500 cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span>خروج</span>
          </button>
        </div>
      </div>

      {/* Sub-navigation */}
      <div
        role="tablist"
        aria-label="أقسام لوحة الإدارة"
        className="flex flex-wrap items-center gap-1.5 bg-slate-100 dark:bg-slate-800/70 px-4 py-3 border-b border-slate-200 dark:border-slate-800"
      >
        {subtabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeSubtab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setActiveSubtab(tab.id);
                setFeedback(null);
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-blue-900 dark:bg-amber-500 text-white dark:text-slate-950'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      <div className="p-6 space-y-6">
        {feedback && (
          <div
            role="status"
            className={`rounded-lg border px-4 py-3 text-sm font-medium ${
              feedback.type === 'success'
                ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                : 'border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/60 text-red-800 dark:text-red-300'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {/* 0. Unified Code/NID Lookup & Password Approvals */}
        {activeSubtab === 'lookup' && canPeople && (
          <AdminLookupAndPasswords
            adminState={adminState}
            token={token}
            onSync={syncStates}
            onFeedback={setFeedback}
          />
        )}

        {/* 1. Students Management */}
        {activeSubtab === 'students' && canPeople && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="تصفية الطلاب حسب الصف"
                  value={gradeFilter}
                  onChange={(e) => {
                    const nextGrade = e.target.value;
                    setGradeFilter(nextGrade);
                    const nextClasses = extractClassroomOptions(
                      adminState.students,
                      nextGrade
                    );
                    if (
                      studentClassFilter !== 'الكل' &&
                      !nextClasses.includes(studentClassFilter)
                    ) {
                      setStudentClassFilter('الكل');
                    }
                  }}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                >
                  <option value="الكل">جميع الصفوف (1 و 2 و 3)</option>
                  <option value="الصف الأول الثانوي">الصف الأول الثانوي</option>
                  <option value="الصف الثاني الثانوي">الصف الثاني الثانوي</option>
                  <option value="الصف الثالث الثانوي">الصف الثالث الثانوي</option>
                </select>
                <select
                  aria-label="اختيار الفصل للطلاب"
                  value={activeStudentClassFilter}
                  onChange={(e) => setStudentClassFilter(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                >
                  <option value="الكل">
                    جميع الفصول ({studentClassOptions.length})
                  </option>
                  {studentClassOptions.map((cls) => (
                    <option key={cls} value={cls}>
                      {`فصل \u2066${cls}\u2069`}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  aria-label="بحث في الطلاب"
                  value={studentQuery}
                  onChange={(e) => setStudentQuery(e.target.value)}
                  placeholder="بحث بالاسم أو الكود أو القومي أو الفصل..."
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 px-3 py-2 text-sm w-60"
                />
              </div>

              <button
                type="button"
                onClick={openNewStudentForm}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-900 dark:bg-blue-700 px-4 py-2 text-sm font-bold text-white hover:bg-blue-800 dark:hover:bg-blue-600 cursor-pointer"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>إضافة طالب جديد</span>
              </button>
            </div>

            {showStudentForm && (
              <form
                onSubmit={handleSaveStudent}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 p-5 space-y-4"
              >
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {editingStudentIdx !== null
                    ? `تعديل بيانات الطالب: ${stForm.name}`
                    : 'إضافة طالب جديد'}
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                  <div>
                    <label
                      htmlFor="st-code"
                      className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      كود الطالب *
                    </label>
                    <input
                      id="st-code"
                      required
                      value={stForm.code}
                      onChange={(e) =>
                        setStForm({ ...stForm, code: e.target.value })
                      }
                      className={`${inputClass} font-mono-tabular`}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="st-nid"
                      className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      الرقم القومي *
                    </label>
                    <input
                      id="st-nid"
                      required
                      value={stForm.nid}
                      onChange={(e) => setStForm({ ...stForm, nid: e.target.value })}
                      className={`${inputClass} font-mono-tabular`}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="st-name"
                      className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      اسم الطالب *
                    </label>
                    <input
                      id="st-name"
                      required
                      value={stForm.name}
                      onChange={(e) =>
                        setStForm({ ...stForm, name: e.target.value })
                      }
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="st-grade"
                      className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      الصف الدراسي
                    </label>
                    <select
                      id="st-grade"
                      value={stForm.grade}
                      onChange={(e) =>
                        setStForm({
                          ...stForm,
                          grade: e.target.value as SecondaryGrade,
                        })
                      }
                      className={inputClass}
                    >
                      <option value="الصف الأول الثانوي">الصف الأول الثانوي</option>
                      <option value="الصف الثاني الثانوي">الصف الثاني الثانوي</option>
                      <option value="الصف الثالث الثانوي">الصف الثالث الثانوي</option>
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="st-track"
                      className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      الشعبة
                    </label>
                    <input
                      id="st-track"
                      value={stForm.track}
                      onChange={(e) =>
                        setStForm({ ...stForm, track: e.target.value })
                      }
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="st-score"
                      className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      الدرجات / التقدير
                    </label>
                    <input
                      id="st-score"
                      value={stForm.score}
                      onChange={(e) =>
                        setStForm({ ...stForm, score: e.target.value })
                      }
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="st-att"
                      className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      الحضور
                    </label>
                    <input
                      id="st-att"
                      value={stForm.attendance}
                      onChange={(e) =>
                        setStForm({ ...stForm, attendance: e.target.value })
                      }
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="st-pass"
                      className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      كلمة السر الخاصة
                    </label>
                    <input
                      id="st-pass"
                      value={stForm.password || ''}
                      onChange={(e) =>
                        setStForm({ ...stForm, password: e.target.value })
                      }
                      placeholder="تُعيّن عند أول دخول أو هنا"
                      className={`${inputClass} font-mono-tabular`}
                    />
                  </div>
                  <div className="md:col-span-4">
                    <label
                      htmlFor="st-notes"
                      className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      ملاحظات
                    </label>
                    <input
                      id="st-notes"
                      value={stForm.notes}
                      onChange={(e) =>
                        setStForm({ ...stForm, notes: e.target.value })
                      }
                      className={inputClass}
                    />
                  </div>
                  <div className="md:col-span-4 pt-3 border-t border-slate-200 dark:border-slate-700 grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <p className="sm:col-span-4 text-xs font-bold text-blue-900 dark:text-amber-400">
                      حقول بيان القيد الإضافية (تُعرض في بوابة الطالب وبيان القيد الرسمي)
                    </p>
                    {[
                      'الفصل',
                      'رقم الجلوس',
                      'تاريخ الميلاد',
                      'اللغة الثانية',
                      'حالة القيد',
                      'العنوان',
                      'هاتف ولي الأمر',
                    ].map((fieldKey) => (
                      <div key={fieldKey}>
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                          {fieldKey}
                        </label>
                        <input
                          type="text"
                          value={stForm.extraFields?.[fieldKey] || ''}
                          onChange={(e) =>
                            setStForm({
                              ...stForm,
                              extraFields: {
                                ...(stForm.extraFields || {}),
                                [fieldKey]: e.target.value,
                              },
                            })
                          }
                          className={inputClass}
                        />
                      </div>
                    ))}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    className="rounded-lg bg-blue-900 dark:bg-blue-700 px-4 py-2 text-xs font-bold text-white hover:bg-blue-800 cursor-pointer"
                  >
                    حفظ الطالب
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowStudentForm(false)}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    إلغاء
                  </button>
                </div>
              </form>
            )}

            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
              <table className="w-full text-sm text-right border-collapse">
                <thead className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                  <tr>
                    <th className="py-3 px-3 font-bold">الكود</th>
                    <th className="py-3 px-3 font-bold">الرقم القومي</th>
                    <th className="py-3 px-3 font-bold">اسم الطالب</th>
                    <th className="py-3 px-3 font-bold">الصف</th>
                    <th className="py-3 px-3 font-bold">الفصل</th>
                    <th className="py-3 px-3 font-bold">التقدير</th>
                    <th className="py-3 px-3 font-bold">كلمة السر</th>
                    <th className="py-3 px-3 font-bold">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {filteredStudents.length === 0 ? (
                    <tr>
                      <td
                        colSpan={8}
                        className="py-8 text-center text-slate-500 dark:text-slate-400"
                      >
                        لا توجد بيانات طلاب مطابقة.
                      </td>
                    </tr>
                  ) : (
                    filteredStudents.map((s) => (
                      <tr
                        key={s.code}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/50"
                      >
                        <td className="py-2.5 px-3 font-mono-tabular font-bold text-blue-900 dark:text-blue-300">
                          {s.code}
                        </td>
                        <td className="py-2.5 px-3 font-mono-tabular">{s.nid}</td>
                        <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-white">
                          {s.name}
                        </td>
                        <td className="py-2.5 px-3">{s.grade}</td>
                        <td className="py-2.5 px-3 font-mono-tabular font-bold text-teal-800 dark:text-teal-300">
                          <span dir="ltr" className="inline-block">
                            {getStudentClassroom(s) || '-'}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 font-mono-tabular">{s.score}</td>
                        <td className="py-2.5 px-3 font-mono-tabular font-bold text-amber-700 dark:text-amber-400">
                          {s.password || '-'}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setRowPrintStudent(s)}
                              aria-label={`بيان قيد ${s.name}`}
                              className="inline-flex items-center gap-1 rounded bg-blue-900 dark:bg-blue-700 px-2.5 py-1 text-xs font-bold text-white hover:bg-blue-800 cursor-pointer"
                            >
                              <Printer className="w-3 h-3" aria-hidden="true" />
                              <span>بيان قيد</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditStudentForm(s)}
                              aria-label={`تعديل ${s.name}`}
                              className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                            >
                              تعديل
                            </button>
                            {confirmDeleteStudentCode === s.code ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteStudent(s.code)}
                                  className="rounded bg-red-600 px-2.5 py-1 text-xs font-bold text-white cursor-pointer"
                                >
                                  تأكيد الحذف
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteStudentCode(null)}
                                  className="rounded border border-slate-300 dark:border-slate-700 px-2 py-1 text-xs cursor-pointer"
                                >
                                  إلغاء
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteStudentCode(s.code)}
                                aria-label={`حذف ${s.name}`}
                                className="rounded border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/50 px-2.5 py-1 text-xs font-bold text-red-700 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-900/60 cursor-pointer"
                              >
                                حذف
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 2. Teachers Management */}
        {activeSubtab === 'teachers' && canPeople && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <input
                type="text"
                aria-label="بحث في المعلمين"
                value={teacherQuery}
                onChange={(e) => setTeacherQuery(e.target.value)}
                placeholder="بحث عن معلم بالاسم أو الكود أو المادة..."
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 px-3 py-2 text-sm w-72"
              />
              <button
                type="button"
                onClick={openNewTeacherForm}
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 dark:bg-teal-600 px-4 py-2 text-sm font-bold text-white hover:bg-teal-600 dark:hover:bg-teal-500 cursor-pointer"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>إضافة معلم جديد</span>
              </button>
            </div>

            {showTeacherForm && (
              <form
                onSubmit={handleSaveTeacher}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 p-5 space-y-4"
              >
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {editingTeacherIdx !== null
                    ? `تعديل بيانات المعلم: ${trForm.name}`
                    : 'إضافة معلم جديد'}
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label
                      htmlFor="tr-code"
                      className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      كود المعلم *
                    </label>
                    <input
                      id="tr-code"
                      required
                      value={trForm.code}
                      onChange={(e) =>
                        setTrForm({ ...trForm, code: e.target.value })
                      }
                      className={`${inputClass} font-mono-tabular`}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="tr-nid"
                      className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      الرقم القومي *
                    </label>
                    <input
                      id="tr-nid"
                      required
                      value={trForm.nid}
                      onChange={(e) => setTrForm({ ...trForm, nid: e.target.value })}
                      className={`${inputClass} font-mono-tabular`}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="tr-name"
                      className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      اسم المعلم *
                    </label>
                    <input
                      id="tr-name"
                      required
                      value={trForm.name}
                      onChange={(e) =>
                        setTrForm({ ...trForm, name: e.target.value })
                      }
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="tr-subject"
                      className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      المادة
                    </label>
                    <input
                      id="tr-subject"
                      value={trForm.subject}
                      onChange={(e) =>
                        setTrForm({ ...trForm, subject: e.target.value })
                      }
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="tr-grades"
                      className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      الصفوف المسندة
                    </label>
                    <input
                      id="tr-grades"
                      value={trForm.grades}
                      onChange={(e) =>
                        setTrForm({ ...trForm, grades: e.target.value })
                      }
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="tr-phone"
                      className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      الهاتف
                    </label>
                    <input
                      id="tr-phone"
                      value={trForm.phone}
                      onChange={(e) =>
                        setTrForm({ ...trForm, phone: e.target.value })
                      }
                      className={`${inputClass} font-mono-tabular`}
                    />
                  </div>
                  <div className="md:col-span-3">
                    <label
                      htmlFor="tr-pass"
                      className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      كلمة السر الخاصة
                    </label>
                    <input
                      id="tr-pass"
                      value={trForm.password || ''}
                      onChange={(e) =>
                        setTrForm({ ...trForm, password: e.target.value })
                      }
                      placeholder="تُعيّن عند أول دخول أو هنا"
                      className={`${inputClass} font-mono-tabular`}
                    />
                  </div>
                  <div className="md:col-span-3 pt-3 border-t border-slate-200 dark:border-slate-700 grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <p className="sm:col-span-3 text-xs font-bold text-teal-700 dark:text-amber-400">
                      بيانات صحيفة الحالة ومفردات المرتب (تُعرض للمعلم وعند الطباعة)
                    </p>
                    {[
                      'الدرجة الوظيفية',
                      'المؤهل',
                      'تاريخ التعيين',
                      'تاريخ الميلاد',
                      'حالة العمل',
                      'نصاب الحصص',
                      'الأجر الأساسي',
                      'الأجر المكمل والحوافز',
                      'بدل المعلم والاعتماد',
                      'إجمالي المستحق',
                      'إجمالي الاستقطاعات',
                      'صافي المرتب',
                    ].map((fieldKey) => (
                      <div key={fieldKey}>
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                          {fieldKey}
                        </label>
                        <input
                          type="text"
                          value={trForm.extraFields?.[fieldKey] || ''}
                          onChange={(e) =>
                            setTrForm({
                              ...trForm,
                              extraFields: {
                                ...(trForm.extraFields || {}),
                                [fieldKey]: e.target.value,
                              },
                            })
                          }
                          className={inputClass}
                        />
                      </div>
                    ))}
                  </div>
                  <div className="md:col-span-3 pt-3 border-t border-slate-200 dark:border-slate-700 grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="rounded-lg border border-dashed border-blue-300 dark:border-blue-800 bg-white dark:bg-slate-900 p-3 space-y-2">
                      <p className="text-xs font-bold text-slate-900 dark:text-white">
                        ملف صحيفة الحالة الفردية للمعلم (اختياري — صورة أو PDF)
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="inline-flex items-center gap-1.5 rounded border border-blue-300 dark:border-blue-700 bg-blue-50 dark:bg-blue-950/50 px-3 py-1.5 text-xs font-bold text-blue-900 dark:text-blue-200 cursor-pointer">
                          <FileUp className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>
                            {trForm.statusSheetDoc ? 'استبدال الملف' : 'رفع صحيفة الحالة'}
                          </span>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp,application/pdf"
                            className="hidden"
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              e.target.value = '';
                              if (!file) return;
                              try {
                                const doc = await readUploadedDocumentFile(file);
                                setTrForm((prev) => ({ ...prev, statusSheetDoc: doc }));
                              } catch (err) {
                                setFeedback({
                                  type: 'error',
                                  text:
                                    err instanceof Error
                                      ? err.message
                                      : 'تعذر قراءة الملف.',
                                });
                              }
                            }}
                          />
                        </label>
                        {trForm.statusSheetDoc && (
                          <>
                            <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                              {trForm.statusSheetDoc.fileName}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setTrForm((prev) => ({ ...prev, statusSheetDoc: null }))
                              }
                              className="text-[11px] font-bold text-red-700 dark:text-red-400 underline cursor-pointer"
                            >
                              إزالة
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="rounded-lg border border-dashed border-teal-300 dark:border-teal-800 bg-white dark:bg-slate-900 p-3 space-y-2">
                      <p className="text-xs font-bold text-slate-900 dark:text-white">
                        ملف مفردات المرتب الفردية للمعلم (اختياري — صورة أو PDF)
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="inline-flex items-center gap-1.5 rounded border border-teal-300 dark:border-teal-700 bg-teal-50 dark:bg-teal-950/50 px-3 py-1.5 text-xs font-bold text-teal-900 dark:text-teal-200 cursor-pointer">
                          <FileUp className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>
                            {trForm.salarySlipDoc ? 'استبدال الملف' : 'رفع مفردات المرتب'}
                          </span>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp,application/pdf"
                            className="hidden"
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              e.target.value = '';
                              if (!file) return;
                              try {
                                const doc = await readUploadedDocumentFile(file);
                                setTrForm((prev) => ({ ...prev, salarySlipDoc: doc }));
                              } catch (err) {
                                setFeedback({
                                  type: 'error',
                                  text:
                                    err instanceof Error
                                      ? err.message
                                      : 'تعذر قراءة الملف.',
                                });
                              }
                            }}
                          />
                        </label>
                        {trForm.salarySlipDoc && (
                          <>
                            <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                              {trForm.salarySlipDoc.fileName}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setTrForm((prev) => ({ ...prev, salarySlipDoc: null }))
                              }
                              className="text-[11px] font-bold text-red-700 dark:text-red-400 underline cursor-pointer"
                            >
                              إزالة
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    className="rounded-lg bg-teal-700 dark:bg-teal-600 px-4 py-2 text-xs font-bold text-white hover:bg-teal-600 cursor-pointer"
                  >
                    حفظ المعلم
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowTeacherForm(false)}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    إلغاء
                  </button>
                </div>
              </form>
            )}

            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
              <table className="w-full text-sm text-right border-collapse">
                <thead className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                  <tr>
                    <th className="py-3 px-3 font-bold">الكود</th>
                    <th className="py-3 px-3 font-bold">الرقم القومي</th>
                    <th className="py-3 px-3 font-bold">الاسم</th>
                    <th className="py-3 px-3 font-bold">المادة</th>
                    <th className="py-3 px-3 font-bold">كلمة السر</th>
                    <th className="py-3 px-3 font-bold">المستندات الفردية</th>
                    <th className="py-3 px-3 font-bold">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {filteredTeachers.map((t) => (
                    <tr
                      key={t.code}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/50"
                    >
                      <td className="py-2.5 px-3 font-mono-tabular font-bold text-teal-700 dark:text-teal-400">
                        {t.code}
                      </td>
                      <td className="py-2.5 px-3 font-mono-tabular">{t.nid}</td>
                      <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-white">
                        {t.name}
                      </td>
                      <td className="py-2.5 px-3">{t.subject}</td>
                      <td className="py-2.5 px-3 font-mono-tabular font-bold text-amber-700 dark:text-amber-400">
                        {t.password || '-'}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                          <span
                            className={`rounded px-2 py-0.5 ${
                              t.statusSheetDoc
                                ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-300'
                                : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                            }`}
                          >
                            الحالة: {t.statusSheetDoc ? 'ملف مرفوع' : 'تلقائي'}
                          </span>
                          <span
                            className={`rounded px-2 py-0.5 ${
                              t.salarySlipDoc
                                ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-300'
                                : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                            }`}
                          >
                            المرتب: {t.salarySlipDoc ? 'ملف مرفوع' : 'تلقائي'}
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setDocModalTeacherCode(t.code)}
                            aria-label={`رفع مستندات ${t.name}`}
                            className="inline-flex items-center gap-1 rounded bg-amber-500 px-2.5 py-1 text-xs font-bold text-slate-950 hover:bg-amber-400 cursor-pointer"
                          >
                            <FileUp className="w-3 h-3" aria-hidden="true" />
                            <span>رفع مستندات المعلم</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setRowStatusTeacher(t)}
                            aria-label={`صحيفة حالة ${t.name}`}
                            className="inline-flex items-center gap-1 rounded bg-blue-900 dark:bg-blue-700 px-2.5 py-1 text-xs font-bold text-white hover:bg-blue-800 cursor-pointer"
                          >
                            <FileText className="w-3 h-3" aria-hidden="true" />
                            <span>صحيفة الحالة</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setRowSalaryTeacher(t)}
                            aria-label={`مفردات مرتب ${t.name}`}
                            className="inline-flex items-center gap-1 rounded bg-teal-700 dark:bg-teal-600 px-2.5 py-1 text-xs font-bold text-white hover:bg-teal-600 cursor-pointer"
                          >
                            <Printer className="w-3 h-3" aria-hidden="true" />
                            <span>مفردات المرتب</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditTeacherForm(t)}
                            aria-label={`تعديل ${t.name}`}
                            className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                          >
                            تعديل
                          </button>
                          {confirmDeleteTeacherCode === t.code ? (
                            <>
                              <button
                                type="button"
                                onClick={() => handleDeleteTeacher(t.code)}
                                className="rounded bg-red-600 px-2.5 py-1 text-xs font-bold text-white cursor-pointer"
                              >
                                تأكيد الحذف
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteTeacherCode(null)}
                                className="rounded border border-slate-300 dark:border-slate-700 px-2 py-1 text-xs cursor-pointer"
                              >
                                إلغاء
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteTeacherCode(t.code)}
                              aria-label={`حذف ${t.name}`}
                              className="rounded border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/50 px-2.5 py-1 text-xs font-bold text-red-700 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-900/60 cursor-pointer"
                            >
                              حذف
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Bulk Upload Status Sheets & Salary Slips from a Single Bundle File (Matched by Name) */}
            <BulkTeacherDocsPanel
              teachers={adminState.teachers}
              token={token}
              onSync={syncStates}
              onFeedback={setFeedback}
            />

            {/* Admin Shared Teacher Files Manager (Year-Work Sheets & Class Lists) */}
            <div className="rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/40 dark:bg-slate-800/40 p-5 space-y-5">
              <div className="flex items-start gap-2.5">
                <FolderOpen
                  className="w-5 h-5 text-blue-900 dark:text-amber-400 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div>
                  <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                    رفع ملفات إضافية تظهر في بوابة المعلم (كشوف أعمال السنة وقوائم الفصول)
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                    ارفع ملفات Excel أو CSV أو PDF أو صور ليتمكن جميع المعلمين من استعراضها وطباعتها وتحميلها فوراً من تبويب المعلم وتُحفظ في نفس النسخة الموحدة دون إعادة نشر.
                  </p>
                </div>
              </div>

              <form
                onSubmit={handleUploadSharedTeacherFile}
                className="grid grid-cols-1 md:grid-cols-3 gap-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4"
              >
                <div>
                  <label
                    htmlFor="shared-file-title"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    عنوان الملف / الكشف *
                  </label>
                  <input
                    id="shared-file-title"
                    type="text"
                    required
                    value={sharedTitle}
                    onChange={(e) => setSharedTitle(e.target.value)}
                    placeholder="مثال: كشف أعمال السنة - الصف الأول 1 / 1"
                    className={inputClass}
                  />
                </div>

                <div>
                  <label
                    htmlFor="shared-file-category"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    التصنيف
                  </label>
                  <select
                    id="shared-file-category"
                    value={sharedCategory}
                    onChange={(e) =>
                      setSharedCategory(
                        e.target.value as TeacherSharedFileCategory
                      )
                    }
                    className={inputClass}
                  >
                    <option value="كشوف أعمال السنة">كشوف أعمال السنة</option>
                    <option value="قوائم الفصول">قوائم الفصول</option>
                    <option value="جداول وتوزيعات">جداول وتوزيعات</option>
                    <option value="ملفات وتوجيهات إضافية">ملفات وتوجيهات إضافية</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="shared-file-grade"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    الصف الدراسي المختص
                  </label>
                  <select
                    id="shared-file-grade"
                    value={sharedGradeScope}
                    onChange={(e) => setSharedGradeScope(e.target.value)}
                    className={inputClass}
                  >
                    <option value="الكل">جميع الصفوف</option>
                    <option value="الصف الأول الثانوي">الصف الأول الثانوي</option>
                    <option value="الصف الثاني الثانوي">الصف الثاني الثانوي</option>
                    <option value="الصف الثالث الثانوي">الصف الثالث الثانوي</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="shared-file-class"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    الفصل (اختياري)
                  </label>
                  <input
                    id="shared-file-class"
                    type="text"
                    value={sharedClassScope}
                    onChange={(e) => setSharedClassScope(e.target.value)}
                    placeholder="مثال: 1 / 2"
                    className={inputClass}
                  />
                </div>

                <div>
                  <label
                    htmlFor="shared-file-notes"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    ملاحظات للمعلمين (اختياري)
                  </label>
                  <input
                    id="shared-file-notes"
                    type="text"
                    value={sharedNotes}
                    onChange={(e) => setSharedNotes(e.target.value)}
                    placeholder="تعليمات الرصد أو المراجعة..."
                    className={inputClass}
                  />
                </div>

                <div>
                  <label
                    htmlFor="shared-file-input"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    اختيار الملف (PDF / Excel / CSV / صورة) *
                  </label>
                  <input
                    id="shared-file-input"
                    ref={sharedFileInputRef}
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg,.webp,.xlsx,.xls,.csv"
                    onChange={(e) =>
                      setSharedPickedFile(e.target.files?.[0] || null)
                    }
                    className={inputClass}
                  />
                </div>

                <div className="md:col-span-3 flex items-center justify-between flex-wrap gap-2 pt-1">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    {sharedPickedFile
                      ? `الملف المحدد: ${sharedPickedFile.name}`
                      : 'الحد الأقصى لحجم الملف 5 ميجابايت.'}
                  </span>
                  <button
                    type="submit"
                    disabled={uploadingSharedFile}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-900 dark:bg-blue-700 px-5 py-2 text-xs font-bold text-white hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
                  >
                    <FileUp className="w-4 h-4" aria-hidden="true" />
                    <span>
                      {uploadingSharedFile
                        ? 'جاري الرفع والحفظ...'
                        : 'رفع ونشر الملف في بوابة المعلم'}
                    </span>
                  </button>
                </div>
              </form>

              <div className="space-y-2">
                <p className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  الملفات المرفوعة حالياً في بوابة المعلم ({(adminState.teacherSharedFiles || []).length})
                </p>
                {(adminState.teacherSharedFiles || []).length === 0 ? (
                  <p className="rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-white/70 dark:bg-slate-900/50 px-4 py-4 text-center text-xs text-slate-500 dark:text-slate-400">
                    لم يتم رفع ملفات إضافية بعد.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {(adminState.teacherSharedFiles || []).map((file) => (
                      <div
                        key={file.id}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3.5 flex flex-col justify-between gap-2.5"
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                            <span className="rounded bg-blue-900 dark:bg-blue-700 px-2 py-0.5 text-white">
                              {file.category}
                            </span>
                            <span className="rounded border border-slate-300 dark:border-slate-700 px-2 py-0.5 text-slate-700 dark:text-slate-200">
                              {file.gradeScope}
                            </span>
                            {file.classScope && (
                              <span className="rounded border border-teal-300 dark:border-teal-700 bg-teal-50 dark:bg-teal-950/60 px-2 py-0.5 text-teal-900 dark:text-teal-300">
                                فصل:{' '}
                                <span dir="ltr" className="inline-block font-mono-tabular">
                                  {file.classScope}
                                </span>
                              </span>
                            )}
                          </div>
                          <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                            {file.title}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular">
                            {file.fileName} · {file.uploadedAt}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setPreviewSharedFile(file)}
                            className="inline-flex items-center gap-1 rounded border border-blue-300 dark:border-blue-700 px-2.5 py-1 text-xs font-bold text-blue-900 dark:text-blue-200 hover:bg-blue-50 dark:hover:bg-blue-950/40 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>معاينة</span>
                          </button>
                          <a
                            href={file.dataUrl}
                            download={file.fileName}
                            className="inline-flex items-center gap-1 rounded border border-teal-300 dark:border-teal-700 px-2.5 py-1 text-xs font-bold text-teal-800 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/40"
                          >
                            <Download className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>تحميل</span>
                          </a>
                          <button
                            type="button"
                            onClick={() => handleDeleteSharedTeacherFile(file.id)}
                            aria-label={`حذف ملف ${file.title}`}
                            className="inline-flex items-center gap-1 rounded border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-2.5 py-1 text-xs font-bold text-red-700 dark:text-red-300 hover:bg-red-100 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>حذف</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* 3. Excel Bulk Import */}
        {activeSubtab === 'excel' && canPeople && (
          <div className="space-y-6">
            <div className="rounded-xl border border-dashed border-teal-500 dark:border-teal-600 bg-teal-50/40 dark:bg-teal-950/20 p-6 space-y-5">
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  رفع ملف إكسيل شامل (.xlsx / .xls / .csv)
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                  يستخرج النظام بيانات طلاب الصف الأول والثاني والثالث وبيانات المعلمين مع تجميع{' '}
                  <strong>جميع أعمدة ملف الإكسيل</strong> لبيان القيد وصحيفة الحالة ومفردات المرتب.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => downloadExcelTemplateFile('students')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-bold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>تحميل نموذج الطلاب</span>
                </button>
                <button
                  type="button"
                  onClick={() => downloadExcelTemplateFile('teachers')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-bold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>تحميل نموذج المعلمين</span>
                </button>
                <button
                  type="button"
                  onClick={() => downloadExcelTemplateFile('both')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-bold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>تحميل النموذج الشامل (الطلاب + المعلمين)</span>
                </button>
              </div>

              <form
                onSubmit={handleExcelImport}
                className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end"
              >
                <div>
                  <label
                    htmlFor="excel-type"
                    className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1.5"
                  >
                    محتوى ملف الإكسيل
                  </label>
                  <select
                    id="excel-type"
                    value={excelType}
                    onChange={(e) =>
                      setExcelType(
                        e.target.value as 'students' | 'teachers' | 'both'
                      )
                    }
                    className={inputClass}
                  >
                    <option value="students">ملف بيانات الطلاب (الصف 1 و 2 و 3)</option>
                    <option value="teachers">ملف بيانات المعلمين</option>
                    <option value="both">ملف شامل (ورقة الطلاب + ورقة المعلمين)</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="excel-mode"
                    className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1.5"
                  >
                    طريقة التحديث
                  </label>
                  <select
                    id="excel-mode"
                    value={excelMode}
                    onChange={(e) =>
                      setExcelMode(e.target.value as 'merge' | 'replace')
                    }
                    className={inputClass}
                  >
                    <option value="merge">دمج وتحديث السجلات الحالية</option>
                    <option value="replace">استبدال البيانات السابقة بالكامل</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="excel-file"
                    className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1.5"
                  >
                    اختر ملف الإكسيل
                  </label>
                  <input
                    id="excel-file"
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    onChange={(e) => setExcelFile(e.target.files?.[0] || null)}
                    className={inputClass}
                  />
                </div>

                <div className="md:col-span-3">
                  <button
                    type="submit"
                    disabled={importingExcel}
                    className="inline-flex items-center gap-2 rounded-lg bg-teal-700 dark:bg-teal-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-teal-600 disabled:opacity-60 cursor-pointer"
                  >
                    <Upload className="w-4 h-4" aria-hidden="true" />
                    <span>
                      {importingExcel
                        ? 'جاري استيراد البيانات...'
                        : 'استيراد وحفظ البيانات الآن'}
                    </span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* 4. Contact Inbox & Grade Schedules */}
        {activeSubtab === 'inboxSchedules' && (canPeople || canContent) && (
          <AdminInboxAndSchedules
            adminState={adminState}
            token={token}
            canViewInbox={canPeople}
            canEditSchedules={canContent}
            onSync={syncStates}
            onFeedback={setFeedback}
          />
        )}

        {/* 5. Tabs Control */}
        {activeSubtab === 'tabs' && isSuper && (
          <div className="space-y-4">
            <div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                التحكم الكامل في جميع تبويبات الموقع
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                المسؤول فقط يمكنه إظهار أو إخفاء أي تبويب وتعديل مسماه الظاهر للزوار.
              </p>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
              <table className="w-full text-sm text-right border-collapse">
                <thead className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                  <tr>
                    <th className="py-3 px-4 font-bold">المعرف</th>
                    <th className="py-3 px-4 font-bold">الاسم الظاهر في القائمة</th>
                    <th className="py-3 px-4 font-bold">حالة الظهور</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {draftTabs.map((tab, idx) => (
                    <tr key={tab.id}>
                      <td className="py-3 px-4 font-mono-tabular text-xs text-slate-500 dark:text-slate-400">
                        {tab.id}
                      </td>
                      <td className="py-3 px-4">
                        <input
                          type="text"
                          aria-label={`اسم التبويب ${tab.id}`}
                          value={tab.label}
                          onChange={(e) => {
                            const copy = [...draftTabs];
                            copy[idx] = { ...tab, label: e.target.value };
                            setDraftTabs(copy);
                          }}
                          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 px-3 py-1.5 text-sm w-56"
                        />
                      </td>
                      <td className="py-3 px-4">
                        {tab.locked ? (
                          <span className="text-xs font-bold text-amber-700 dark:text-amber-400">
                            دائم (للمسؤول)
                          </span>
                        ) : (
                          <label className="inline-flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={tab.visible}
                              onChange={(e) => {
                                const copy = [...draftTabs];
                                copy[idx] = { ...tab, visible: e.target.checked };
                                setDraftTabs(copy);
                              }}
                              className="w-4 h-4 accent-blue-900 dark:accent-amber-500"
                            />
                            <span>ظاهر للزوار</span>
                          </label>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <button
              type="button"
              onClick={handleSaveTabs}
              className="rounded-lg bg-blue-900 dark:bg-blue-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-blue-800 cursor-pointer"
            >
              حفظ وتطبيق إعدادات التبويبات
            </button>
          </div>
        )}

        {/* 6. Full Site Elements & Text Editor */}
        {activeSubtab === 'siteContent' && canContent && (
          <form onSubmit={handleSaveSiteContent} className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  تعديل كافة نصوص وصور عناصر الموقع
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  تحكم في شريط الإعلان العاجل، الواجهة الرئيسية، المراحل الدراسية، صفحة عن المدرسة والمرافق، وبيانات التواصل والتذييل.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDraftSiteContent(createDefaultSiteContent())}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                >
                  استعادة النصوص الافتراضية
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-blue-900 dark:bg-amber-500 px-5 py-2 text-sm font-bold text-white dark:text-slate-950 hover:bg-blue-800 dark:hover:bg-amber-400 cursor-pointer"
                >
                  حفظ جميع عناصر الموقع
                </button>
              </div>
            </div>

            {/* Top Clock/Date Bar & Global School Watermark Editor */}
            <div className="rounded-xl border border-blue-200 dark:border-blue-800/60 bg-blue-50/50 dark:bg-blue-950/20 p-5 space-y-4">
              <h4 className="text-base font-bold text-slate-900 dark:text-white">
                شريط الوقت والتاريخ أعلى الموقع والعلامة المائية للشعار بكل الصفحات
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4">
                  <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draftSiteContent.clockBarEnabled !== false}
                      onChange={(e) =>
                        setDraftSiteContent({
                          ...draftSiteContent,
                          clockBarEnabled: e.target.checked,
                        })
                      }
                      className="w-4 h-4 accent-blue-900 dark:accent-amber-500"
                    />
                    <span>عرض الوقت والتاريخ أعلى الموقع</span>
                  </label>
                  <input
                    type="text"
                    aria-label="النص المرافق للوقت والتاريخ"
                    value={draftSiteContent.clockBarTagline || ''}
                    onChange={(e) =>
                      setDraftSiteContent({
                        ...draftSiteContent,
                        clockBarTagline: e.target.value,
                      })
                    }
                    placeholder="البوابة الإلكترونية الرسمية"
                    className={inputClass}
                  />
                </div>

                <div className="space-y-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4">
                  <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draftSiteContent.watermarkEnabled !== false}
                      onChange={(e) =>
                        setDraftSiteContent({
                          ...draftSiteContent,
                          watermarkEnabled: e.target.checked,
                        })
                      }
                      className="w-4 h-4 accent-blue-900 dark:accent-amber-500"
                    />
                    <span>تفعيل شعار المدرسة كعلامة مائية في كل صفحات الموقع</span>
                  </label>
                  <select
                    aria-label="درجة وضوح العلامة المائية"
                    value={draftSiteContent.watermarkOpacity || 'medium'}
                    onChange={(e) =>
                      setDraftSiteContent({
                        ...draftSiteContent,
                        watermarkOpacity: e.target.value as 'light' | 'medium' | 'strong',
                      })
                    }
                    className={inputClass}
                  >
                    <option value="light">شفافية خفيفة جداً</option>
                    <option value="medium">شفافية متوسطة (موصى بها)</option>
                    <option value="strong">شفافية واضحة</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Urgent Banner Editor */}
            <div className="rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/50 dark:bg-amber-950/20 p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-base font-bold text-slate-900 dark:text-white">
                  شريط التنبيهات والإعلانات العاجلة (أعلى الرئيسية)
                </h4>
                <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draftSiteContent.urgentBannerEnabled}
                    onChange={(e) =>
                      setDraftSiteContent({
                        ...draftSiteContent,
                        urgentBannerEnabled: e.target.checked,
                      })
                    }
                    className="w-4 h-4 accent-amber-600"
                  />
                  <span>تفعيل الشريط</span>
                </label>
              </div>
              <input
                type="text"
                aria-label="نص الإعلان العاجل"
                value={draftSiteContent.urgentBannerText}
                onChange={(e) =>
                  setDraftSiteContent({
                    ...draftSiteContent,
                    urgentBannerText: e.target.value,
                  })
                }
                className={inputClass}
              />
            </div>

            {/* Hero Section Editor */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-5 space-y-4">
              <h4 className="text-base font-bold text-slate-900 dark:text-white">
                1. الواجهة الرئيسية (Hero)
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="sc-hero-badge"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    السطر التعريفي العلوي
                  </label>
                  <input
                    id="sc-hero-badge"
                    type="text"
                    value={draftSiteContent.heroBadge}
                    onChange={(e) =>
                      setDraftSiteContent({
                        ...draftSiteContent,
                        heroBadge: e.target.value,
                      })
                    }
                    className={inputClass}
                  />
                </div>
                <div>
                  <label
                    htmlFor="sc-hero-title"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    العنوان الرئيسي للصفحة
                  </label>
                  <input
                    id="sc-hero-title"
                    type="text"
                    value={draftSiteContent.heroTitle}
                    onChange={(e) =>
                      setDraftSiteContent({
                        ...draftSiteContent,
                        heroTitle: e.target.value,
                      })
                    }
                    className={inputClass}
                  />
                </div>
                <div className="md:col-span-2">
                  <label
                    htmlFor="sc-hero-sub"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    الوصف الرئيسي
                  </label>
                  <textarea
                    id="sc-hero-sub"
                    rows={2}
                    value={draftSiteContent.heroSubtitle}
                    onChange={(e) =>
                      setDraftSiteContent({
                        ...draftSiteContent,
                        heroSubtitle: e.target.value,
                      })
                    }
                    className={inputClass}
                  />
                </div>
                <div className="md:col-span-2 flex flex-wrap items-center gap-4">
                  <img
                    src={draftSiteContent.heroImage}
                    alt="صورة الواجهة الرئيسية"
                    className="w-28 h-16 rounded-lg object-cover border border-slate-300 dark:border-slate-700"
                  />
                  <label className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-bold text-slate-800 dark:text-slate-100 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-700">
                    <ImagePlus className="w-4 h-4" aria-hidden="true" />
                    <span>تغيير صورة الواجهة الرئيسية</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) =>
                        handleImageUpload(e, (url) =>
                          setDraftSiteContent((prev) => ({
                            ...prev,
                            heroImage: url,
                          }))
                        )
                      }
                    />
                  </label>
                </div>
              </div>
            </div>

            {/* Grades Cards Editor */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-5 space-y-4">
              <h4 className="text-base font-bold text-slate-900 dark:text-white">
                2. قسم المراحل والشُعب الدراسية
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="sc-grades-title"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    عنوان قسم المراحل
                  </label>
                  <input
                    id="sc-grades-title"
                    type="text"
                    value={draftSiteContent.gradesSectionTitle}
                    onChange={(e) =>
                      setDraftSiteContent({
                        ...draftSiteContent,
                        gradesSectionTitle: e.target.value,
                      })
                    }
                    className={inputClass}
                  />
                </div>
                <div>
                  <label
                    htmlFor="sc-grades-sub"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    وصف قسم المراحل
                  </label>
                  <input
                    id="sc-grades-sub"
                    type="text"
                    value={draftSiteContent.gradesSectionSubtitle}
                    onChange={(e) =>
                      setDraftSiteContent({
                        ...draftSiteContent,
                        gradesSectionSubtitle: e.target.value,
                      })
                    }
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                {draftSiteContent.gradeCards.map((card, idx) => (
                  <div
                    key={card.id}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 space-y-3"
                  >
                    <p className="text-xs font-extrabold text-blue-900 dark:text-amber-400">
                      بطاقة: {card.id}
                    </p>
                    <input
                      type="text"
                      aria-label={`وسم ${card.id}`}
                      value={card.kicker}
                      onChange={(e) => {
                        const copy = [...draftSiteContent.gradeCards];
                        copy[idx] = { ...card, kicker: e.target.value };
                        setDraftSiteContent({ ...draftSiteContent, gradeCards: copy });
                      }}
                      placeholder="الوسم التعريفي"
                      className={inputClass}
                    />
                    <input
                      type="text"
                      aria-label={`عنوان ${card.id}`}
                      value={card.title}
                      onChange={(e) => {
                        const copy = [...draftSiteContent.gradeCards];
                        copy[idx] = { ...card, title: e.target.value };
                        setDraftSiteContent({ ...draftSiteContent, gradeCards: copy });
                      }}
                      placeholder="العنوان"
                      className={inputClass}
                    />
                    <textarea
                      rows={3}
                      aria-label={`وصف ${card.id}`}
                      value={card.description}
                      onChange={(e) => {
                        const copy = [...draftSiteContent.gradeCards];
                        copy[idx] = { ...card, description: e.target.value };
                        setDraftSiteContent({ ...draftSiteContent, gradeCards: copy });
                      }}
                      className={inputClass}
                    />
                    <div className="flex items-center gap-3">
                      <img
                        src={card.image}
                        alt={card.title}
                        className="w-16 h-12 rounded object-cover border border-slate-200 dark:border-slate-700"
                      />
                      <label className="inline-flex items-center gap-1.5 rounded border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-xs font-bold cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800">
                        <ImagePlus className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>رفع صورة</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) =>
                            handleImageUpload(e, (url) => {
                              setDraftSiteContent((prev) => {
                                const copy = [...prev.gradeCards];
                                copy[idx] = { ...copy[idx], image: url };
                                return { ...prev, gradeCards: copy };
                              });
                            })
                          }
                        />
                      </label>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* About & Facilities Editor */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-5 space-y-4">
              <h4 className="text-base font-bold text-slate-900 dark:text-white">
                3. صفحة عن المدرسة والمرافق التعليمية
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="sc-about-sub"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    الوصف الفرعي لصفحة عن المدرسة
                  </label>
                  <input
                    id="sc-about-sub"
                    type="text"
                    value={draftSiteContent.aboutSubtitle}
                    onChange={(e) =>
                      setDraftSiteContent({
                        ...draftSiteContent,
                        aboutSubtitle: e.target.value,
                      })
                    }
                    className={inputClass}
                  />
                </div>
                <div>
                  <label
                    htmlFor="sc-about-vision-title"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    عنوان الرسالة والرؤية
                  </label>
                  <input
                    id="sc-about-vision-title"
                    type="text"
                    value={draftSiteContent.aboutVisionTitle}
                    onChange={(e) =>
                      setDraftSiteContent({
                        ...draftSiteContent,
                        aboutVisionTitle: e.target.value,
                      })
                    }
                    className={inputClass}
                  />
                </div>
                <div className="md:col-span-2">
                  <label
                    htmlFor="sc-about-vision-body"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    نص الرسالة والرؤية
                  </label>
                  <textarea
                    id="sc-about-vision-body"
                    rows={2}
                    value={draftSiteContent.aboutVisionBody}
                    onChange={(e) =>
                      setDraftSiteContent({
                        ...draftSiteContent,
                        aboutVisionBody: e.target.value,
                      })
                    }
                    className={inputClass}
                  />
                </div>
                <div className="md:col-span-2 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      نقاط تميز المدرسة
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setDraftSiteContent({
                          ...draftSiteContent,
                          aboutHighlights: [
                            ...draftSiteContent.aboutHighlights,
                            'ميزة تعليمية جديدة',
                          ],
                        })
                      }
                      className="text-xs font-bold text-blue-900 dark:text-amber-400 cursor-pointer"
                    >
                      + إضافة نقطة
                    </button>
                  </div>
                  {draftSiteContent.aboutHighlights.map((hl, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        type="text"
                        aria-label={`نقطة تميز ${idx + 1}`}
                        value={hl}
                        onChange={(e) => {
                          const copy = [...draftSiteContent.aboutHighlights];
                          copy[idx] = e.target.value;
                          setDraftSiteContent({
                            ...draftSiteContent,
                            aboutHighlights: copy,
                          });
                        }}
                        className={inputClass}
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setDraftSiteContent({
                            ...draftSiteContent,
                            aboutHighlights: draftSiteContent.aboutHighlights.filter(
                              (_, i) => i !== idx
                            ),
                          })
                        }
                        aria-label="حذف النقطة"
                        className="rounded border border-red-200 dark:border-red-900/60 px-2.5 py-2 text-xs text-red-700 dark:text-red-300 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>

                <div className="md:col-span-2 flex flex-wrap items-center gap-4">
                  <img
                    src={draftSiteContent.aboutImage}
                    alt="صورة صفحة عن المدرسة"
                    className="w-28 h-16 rounded-lg object-cover border border-slate-300 dark:border-slate-700"
                  />
                  <label className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-bold text-slate-800 dark:text-slate-100 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-700">
                    <ImagePlus className="w-4 h-4" aria-hidden="true" />
                    <span>تغيير صورة عن المدرسة</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) =>
                        handleImageUpload(e, (url) =>
                          setDraftSiteContent((prev) => ({
                            ...prev,
                            aboutImage: url,
                          }))
                        )
                      }
                    />
                  </label>
                </div>
              </div>

              <div className="space-y-3 pt-3 border-t border-slate-200 dark:border-slate-700">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    المرافق التعليمية ({draftSiteContent.facilities.length})
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setDraftSiteContent({
                        ...draftSiteContent,
                        facilities: [
                          ...draftSiteContent.facilities,
                          {
                            id: `fac-${Date.now()}`,
                            title: 'مرفق تعليمي جديد',
                            category: 'تجهيزات حديثة',
                            image: SCHOOL_IMAGES.classroom,
                            desc: 'وصف المرفق التعليمي.',
                          },
                        ],
                      })
                    }
                    className="text-xs font-bold text-teal-700 dark:text-teal-400 cursor-pointer"
                  >
                    + إضافة مرفق
                  </button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {draftSiteContent.facilities.map((fac, idx) => (
                    <div
                      key={fac.id}
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 space-y-2"
                    >
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          aria-label={`اسم المرفق ${idx + 1}`}
                          value={fac.title}
                          onChange={(e) => {
                            const copy = [...draftSiteContent.facilities];
                            copy[idx] = { ...fac, title: e.target.value };
                            setDraftSiteContent({
                              ...draftSiteContent,
                              facilities: copy,
                            });
                          }}
                          className={inputClass}
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setDraftSiteContent({
                              ...draftSiteContent,
                              facilities: draftSiteContent.facilities.filter(
                                (_, i) => i !== idx
                              ),
                            })
                          }
                          aria-label={`حذف ${fac.title}`}
                          className="rounded border border-red-200 dark:border-red-900/60 p-2 text-red-700 dark:text-red-300 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                      <input
                        type="text"
                        aria-label={`تصنيف المرفق ${idx + 1}`}
                        value={fac.category}
                        onChange={(e) => {
                          const copy = [...draftSiteContent.facilities];
                          copy[idx] = { ...fac, category: e.target.value };
                          setDraftSiteContent({
                            ...draftSiteContent,
                            facilities: copy,
                          });
                        }}
                        className={inputClass}
                      />
                      <textarea
                        rows={2}
                        aria-label={`وصف المرفق ${idx + 1}`}
                        value={fac.desc}
                        onChange={(e) => {
                          const copy = [...draftSiteContent.facilities];
                          copy[idx] = { ...fac, desc: e.target.value };
                          setDraftSiteContent({
                            ...draftSiteContent,
                            facilities: copy,
                          });
                        }}
                        className={inputClass}
                      />
                      <div className="flex items-center gap-3">
                        <img
                          src={fac.image}
                          alt={fac.title}
                          className="w-16 h-12 rounded object-cover border border-slate-200 dark:border-slate-700"
                        />
                        <label className="inline-flex items-center gap-1.5 rounded border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-xs font-bold cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800">
                          <ImagePlus className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>رفع صورة</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) =>
                              handleImageUpload(e, (url) => {
                                setDraftSiteContent((prev) => {
                                  const copy = [...prev.facilities];
                                  copy[idx] = { ...copy[idx], image: url };
                                  return { ...prev, facilities: copy };
                                });
                              })
                            }
                          />
                        </label>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Contact & Footer Editor */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-5 space-y-4">
              <h4 className="text-base font-bold text-slate-900 dark:text-white">
                4. بيانات التواصل والتذييل (Footer)
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="md:col-span-2">
                  <label
                    htmlFor="sc-contact-sub"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    وصف صفحة تواصل معنا
                  </label>
                  <input
                    id="sc-contact-sub"
                    type="text"
                    value={draftSiteContent.contactSubtitle}
                    onChange={(e) =>
                      setDraftSiteContent({
                        ...draftSiteContent,
                        contactSubtitle: e.target.value,
                      })
                    }
                    className={inputClass}
                  />
                </div>
                <div>
                  <label
                    htmlFor="sc-contact-addr"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    العنوان
                  </label>
                  <input
                    id="sc-contact-addr"
                    type="text"
                    value={draftSiteContent.contactAddress}
                    onChange={(e) =>
                      setDraftSiteContent({
                        ...draftSiteContent,
                        contactAddress: e.target.value,
                      })
                    }
                    className={inputClass}
                  />
                </div>
                <div>
                  <label
                    htmlFor="sc-contact-hours"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    مواعيد العمل
                  </label>
                  <input
                    id="sc-contact-hours"
                    type="text"
                    value={draftSiteContent.contactHours}
                    onChange={(e) =>
                      setDraftSiteContent({
                        ...draftSiteContent,
                        contactHours: e.target.value,
                      })
                    }
                    className={inputClass}
                  />
                </div>
                <div>
                  <label
                    htmlFor="sc-contact-phone"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    رقم الهاتف
                  </label>
                  <input
                    id="sc-contact-phone"
                    type="text"
                    value={draftSiteContent.contactPhone}
                    onChange={(e) =>
                      setDraftSiteContent({
                        ...draftSiteContent,
                        contactPhone: e.target.value,
                      })
                    }
                    className={`${inputClass} font-mono-tabular`}
                  />
                </div>
                <div>
                  <label
                    htmlFor="sc-contact-email"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    البريد الإلكتروني
                  </label>
                  <input
                    id="sc-contact-email"
                    type="text"
                    value={draftSiteContent.contactEmail}
                    onChange={(e) =>
                      setDraftSiteContent({
                        ...draftSiteContent,
                        contactEmail: e.target.value,
                      })
                    }
                    className={inputClass}
                  />
                </div>
                <div className="md:col-span-2">
                  <label
                    htmlFor="sc-footer-tag"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    نص حقوق التذييل السفلي
                  </label>
                  <input
                    id="sc-footer-tag"
                    type="text"
                    value={draftSiteContent.footerTagline}
                    onChange={(e) =>
                      setDraftSiteContent({
                        ...draftSiteContent,
                        footerTagline: e.target.value,
                      })
                    }
                    className={inputClass}
                  />
                </div>
                <div className="md:col-span-2 flex flex-wrap items-center gap-4">
                  <img
                    src={draftSiteContent.contactImage}
                    alt="صورة صفحة التواصل"
                    className="w-28 h-16 rounded-lg object-cover border border-slate-300 dark:border-slate-700"
                  />
                  <label className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-bold text-slate-800 dark:text-slate-100 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-700">
                    <ImagePlus className="w-4 h-4" aria-hidden="true" />
                    <span>تغيير صورة صفحة التواصل</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) =>
                        handleImageUpload(e, (url) =>
                          setDraftSiteContent((prev) => ({
                            ...prev,
                            contactImage: url,
                          }))
                        )
                      }
                    />
                  </label>
                </div>
              </div>
            </div>

            <button
              type="submit"
              className="rounded-lg bg-blue-900 dark:bg-amber-500 px-6 py-2.5 text-sm font-bold text-white dark:text-slate-950 hover:bg-blue-800 dark:hover:bg-amber-400 cursor-pointer"
            >
              حفظ وتطبيق جميع تعديلات الموقع
            </button>
          </form>
        )}

        {/* 7. Activities (Multi-image Gallery) & Educational News (Pinned + Upload) */}
        {activeSubtab === 'content' && canContent && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Activities Manager */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {editingActivityId
                    ? 'تعديل نشاط مدرسي'
                    : 'إضافة ونشر نشاط مدرسي جديد'}
                </h3>
                {editingActivityId && (
                  <button
                    type="button"
                    onClick={resetActivityForm}
                    className="text-xs font-bold text-slate-600 dark:text-slate-300 underline cursor-pointer"
                  >
                    إلغاء التعديل
                  </button>
                )}
              </div>

              <form onSubmit={handleSaveActivity} className="space-y-3">
                <input
                  type="text"
                  required
                  aria-label="عنوان النشاط"
                  value={actTitle}
                  onChange={(e) => setActTitle(e.target.value)}
                  placeholder="عنوان النشاط"
                  className={inputClass}
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <select
                    aria-label="تصنيف النشاط"
                    value={actCat}
                    onChange={(e) =>
                      setActCat(e.target.value as ActivityCategory)
                    }
                    className={inputClass}
                  >
                    <option value="علمية">علمية</option>
                    <option value="رياضية">رياضية</option>
                    <option value="تكنولوجية">تكنولوجية</option>
                    <option value="ثقافية">ثقافية</option>
                  </select>
                  <select
                    aria-label="اختيار صورة جاهزة للنشاط"
                    value={actImage.startsWith('data:') ? 'custom' : actImage}
                    onChange={(e) => {
                      if (e.target.value !== 'custom') setActImage(e.target.value);
                    }}
                    className={inputClass}
                  >
                    {actImage.startsWith('data:') && (
                      <option value="custom">صورة مرفوعة من الجهاز</option>
                    )}
                    <option value={SCHOOL_IMAGES.scienceLab}>صورة معمل العلوم</option>
                    <option value={SCHOOL_IMAGES.roboticsLab}>صورة معمل الروبوت</option>
                    <option value={SCHOOL_IMAGES.sportsCourt}>صورة الملاعب الرياضية</option>
                    <option value={SCHOOL_IMAGES.library}>صورة المكتبة الثقافية</option>
                  </select>
                </div>

                <div className="space-y-2 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 p-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <img
                      src={actImage}
                      alt="معاينة صورة النشاط"
                      className="w-16 h-12 rounded object-cover border border-slate-200 dark:border-slate-700"
                    />
                    <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-bold text-slate-800 dark:text-slate-100 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-700">
                      <ImagePlus className="w-4 h-4" aria-hidden="true" />
                      <span>رفع صورة الغلاف</span>
                      <input
                        id="activity-image-upload"
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleImageUpload(e, setActImage)}
                      />
                    </label>

                    <label className="inline-flex items-center gap-1.5 rounded-lg border border-teal-300 dark:border-teal-700 bg-teal-50 dark:bg-teal-950/40 px-3 py-1.5 text-xs font-bold text-teal-900 dark:text-teal-300 cursor-pointer">
                      <ImagePlus className="w-4 h-4" aria-hidden="true" />
                      <span>إضافة صور للألبوم (متعدد)</span>
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        className="hidden"
                        onChange={handleMultipleGalleryUpload}
                      />
                    </label>
                  </div>

                  {actGallery.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 pt-2">
                      {actGallery.map((gImg, idx) => (
                        <div key={`gal-${idx}`} className="relative">
                          <img
                            src={gImg}
                            alt={`صورة ألبوم ${idx + 1}`}
                            className="w-12 h-9 rounded object-cover border border-slate-300 dark:border-slate-600"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setActGallery((prev) =>
                                prev.filter((_, i) => i !== idx)
                              )
                            }
                            aria-label="إزالة من الألبوم"
                            className="absolute -top-1 -left-1 bg-red-600 text-white rounded-full w-4 h-4 text-[10px] leading-none flex items-center justify-center cursor-pointer"
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <textarea
                  rows={2}
                  required
                  aria-label="وصف النشاط"
                  value={actDesc}
                  onChange={(e) => setActDesc(e.target.value)}
                  placeholder="وصف النشاط..."
                  className={inputClass}
                />
                <button
                  type="submit"
                  className="rounded-lg bg-blue-900 dark:bg-blue-700 px-4 py-2 text-xs font-bold text-white hover:bg-blue-800 cursor-pointer"
                >
                  {editingActivityId ? 'حفظ تعديل النشاط' : 'نشر النشاط'}
                </button>
              </form>

              <div className="space-y-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                {adminState.activities.map((a) => (
                  <div
                    key={a.id}
                    className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 px-3 py-2 text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <img
                        src={a.image}
                        alt={a.title}
                        className="w-10 h-8 rounded object-cover shrink-0 border border-slate-200 dark:border-slate-700"
                      />
                      <span className="truncate">
                        <strong className="text-slate-900 dark:text-white">
                          {a.title}
                        </strong>{' '}
                        · {a.category}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => startEditActivity(a)}
                        aria-label={`تعديل نشاط ${a.title}`}
                        className="text-blue-800 dark:text-blue-300 hover:underline font-bold cursor-pointer inline-flex items-center gap-1"
                      >
                        <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>تعديل</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteActivity(a.id)}
                        aria-label={`حذف نشاط ${a.title}`}
                        className="text-red-700 dark:text-red-400 hover:text-red-900 font-bold cursor-pointer inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>حذف</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Educational News Manager */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {editingNewsId
                    ? 'تعديل الخبر التعليمي'
                    : 'إضافة ونشر خبر تعليمي جديد'}
                </h3>
                {editingNewsId && (
                  <button
                    type="button"
                    onClick={resetNewsForm}
                    className="text-xs font-bold text-slate-600 dark:text-slate-300 underline cursor-pointer"
                  >
                    إلغاء التعديل
                  </button>
                )}
              </div>

              <form onSubmit={handleSaveNews} className="space-y-3">
                <input
                  type="text"
                  required
                  aria-label="عنوان الخبر"
                  value={newsTitle}
                  onChange={(e) => setNewsTitle(e.target.value)}
                  placeholder="عنوان الخبر التعليمي"
                  className={inputClass}
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    aria-label="تصنيف الخبر"
                    value={newsTag}
                    onChange={(e) => setNewsTag(e.target.value)}
                    placeholder="التصنيف"
                    className={inputClass}
                  />
                  <select
                    aria-label="اختيار صورة جاهزة للخبر"
                    value={newsImage.startsWith('data:') ? 'custom' : newsImage}
                    onChange={(e) => {
                      if (e.target.value !== 'custom') setNewsImage(e.target.value);
                    }}
                    className={inputClass}
                  >
                    {newsImage.startsWith('data:') && (
                      <option value="custom">صورة مرفوعة من الجهاز</option>
                    )}
                    <option value={SCHOOL_IMAGES.classroom}>صورة الفصل الدراسي</option>
                    <option value={SCHOOL_IMAGES.campus}>صورة مبنى المدرسة</option>
                    <option value={SCHOOL_IMAGES.roboticsLab}>صورة معمل الحاسب</option>
                    <option value={SCHOOL_IMAGES.library}>صورة المكتبة</option>
                  </select>
                </div>

                <div className="flex flex-wrap items-center gap-3 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 p-3">
                  <img
                    src={newsImage}
                    alt="معاينة صورة الخبر"
                    className="w-16 h-12 rounded object-cover border border-slate-200 dark:border-slate-700"
                  />
                  <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-bold text-slate-800 dark:text-slate-100 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-700">
                    <ImagePlus className="w-4 h-4" aria-hidden="true" />
                    <span>رفع صورة للخبر من جهازك</span>
                    <input
                      id="news-image-upload"
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleImageUpload(e, setNewsImage)}
                    />
                  </label>
                </div>

                <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newsPinned}
                    onChange={(e) => setNewsPinned(e.target.checked)}
                    className="w-4 h-4 accent-amber-600"
                  />
                  <span>تثبيت الخبر في مقدمة الأخبار التعليمية</span>
                </label>

                <textarea
                  rows={2}
                  required
                  aria-label="تفاصيل الخبر"
                  value={newsDesc}
                  onChange={(e) => setNewsDesc(e.target.value)}
                  placeholder="تفاصيل الخبر التعليمي..."
                  className={inputClass}
                />
                <button
                  type="submit"
                  className="rounded-lg bg-teal-700 dark:bg-teal-600 px-4 py-2 text-xs font-bold text-white hover:bg-teal-600 cursor-pointer"
                >
                  {editingNewsId ? 'حفظ تعديل الخبر' : 'نشر الخبر'}
                </button>
              </form>

              <div className="space-y-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                {adminState.news.map((n) => (
                  <div
                    key={n.id}
                    className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 px-3 py-2 text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <img
                        src={n.image}
                        alt={n.title}
                        className="w-10 h-8 rounded object-cover shrink-0 border border-slate-200 dark:border-slate-700"
                      />
                      <span className="truncate">
                        {n.pinned && (
                          <span className="text-amber-600 dark:text-amber-400 font-bold ml-1">
                            [مثبت]
                          </span>
                        )}
                        <strong className="text-slate-900 dark:text-white">
                          {n.title}
                        </strong>{' '}
                        · {n.date}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => startEditNews(n)}
                        aria-label={`تعديل خبر ${n.title}`}
                        className="text-blue-800 dark:text-blue-300 hover:underline font-bold cursor-pointer inline-flex items-center gap-1"
                      >
                        <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>تعديل</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteNews(n.id)}
                        aria-label={`حذف خبر ${n.title}`}
                        className="text-red-700 dark:text-red-400 hover:text-red-900 font-bold cursor-pointer inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>حذف</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* 8. Branding, Sub-Admins & Daily Backups */}
        {activeSubtab === 'branding' && isSuper && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <form
                onSubmit={handleSaveBranding}
                className="rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-4"
              >
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  شعار المدرسة (العلامة المائية) وبيانات المسؤول الرئيسي
                </h3>
                <div>
                  <label
                    htmlFor="brand-school-name"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    اسم المدرسة
                  </label>
                  <input
                    id="brand-school-name"
                    type="text"
                    required
                    value={brandName}
                    onChange={(e) => setBrandName(e.target.value)}
                    className={inputClass}
                  />
                </div>

                <div>
                  <label
                    htmlFor="brand-logo-file"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    رفع شعار المدرسة (يظهر في الشريط العلوي وكعلامة مائية بكل الصفحات)
                  </label>
                  <input
                    id="brand-logo-file"
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleImageUpload(e, setBrandLogo)}
                    className={inputClass}
                  />
                  {brandLogo && (
                    <img
                      src={brandLogo}
                      alt="معاينة الشعار"
                      className="mt-3 w-20 h-20 rounded-xl object-cover border border-slate-200 dark:border-slate-700"
                    />
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <div>
                    <label
                      htmlFor="new-admin-user"
                      className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      اسم مستخدم الإدارة
                    </label>
                    <input
                      id="new-admin-user"
                      type="text"
                      required
                      value={newAdminUser}
                      onChange={(e) => setNewAdminUser(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="new-admin-pass"
                      className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      كلمة مرور جديدة (مشفرة بالخادم)
                    </label>
                    <input
                      id="new-admin-pass"
                      type="password"
                      value={newAdminPass}
                      onChange={(e) => setNewAdminPass(e.target.value)}
                      placeholder="اتركها فارغة للإبقاء"
                      className={inputClass}
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="rounded-lg bg-blue-900 dark:bg-blue-700 px-5 py-2 text-sm font-bold text-white hover:bg-blue-800 cursor-pointer"
                >
                  حفظ الشعار والإعدادات
                </button>
              </form>

              <div className="space-y-4">
                {/* Unified Live Sync Copy + Instant Restore (Drive / Device without Redeploy) */}
                <div className="rounded-xl border border-teal-200 dark:border-teal-800/70 bg-teal-50/50 dark:bg-teal-950/20 p-5 space-y-3">
                  <div className="flex items-start gap-2.5">
                    <FolderSync
                      className="w-5 h-5 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <div className="space-y-1">
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">
                        النسخة الموحدة الدائمة والمزامنة المباشرة (Drive / الجهاز دون إعادة نشر)
                      </h3>
                      <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                        جميع التعديلات التي تجريها (بما في ذلك صحف الحالة ومفردات المرتب الفردية لكل معلم) تُحفظ فوراً على الموقع وتُحدّث في نفس ملف النسخة الموحدة{' '}
                        <span className="font-mono-tabular font-bold">
                          Mahrousa_School_Sync_Copy.json
                        </span>{' '}
                        دون الحاجة لإعادة نشر التطبيق.
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        آخر تحديث للنسخة الموحدة:{' '}
                        <span className="font-mono-tabular font-bold">
                          {adminState.syncCopyUpdatedAt || adminState.lastUpdated}
                        </span>
                        {adminState.syncCopySizeBytes ? (
                          <>
                            {' · '}
                            <span className="font-mono-tabular">
                              {Math.ceil(adminState.syncCopySizeBytes / 1024)} KB
                            </span>
                          </>
                        ) : null}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={handleWriteSameDriveFile}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-900 dark:bg-blue-700 px-4 py-2 text-xs font-bold text-white hover:bg-blue-800 cursor-pointer"
                    >
                      <FolderSync className="w-4 h-4" aria-hidden="true" />
                      <span>
                        {linkedSyncHandle
                          ? 'تحديث نفس ملف النسخة المربوط الآن'
                          : 'ربط والتحديث على نفس ملف النسخة (Drive / الجهاز)'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={handleDownloadSyncCopy}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 dark:bg-teal-600 px-4 py-2 text-xs font-bold text-white hover:bg-teal-600 cursor-pointer"
                    >
                      <Download className="w-4 h-4" aria-hidden="true" />
                      <span>تنزيل نفس النسخة الموحدة للـ Drive</span>
                    </button>

                    <label className="inline-flex items-center gap-1.5 rounded-lg border border-blue-300 dark:border-blue-700 bg-white dark:bg-slate-900 px-4 py-2 text-xs font-bold text-blue-900 dark:text-blue-200 hover:bg-blue-50 dark:hover:bg-slate-800 cursor-pointer">
                      <Upload className="w-4 h-4" aria-hidden="true" />
                      <span>
                        {restoringBackup
                          ? 'جاري استعادة النسخة...'
                          : 'استعادة وتطبيق نسخة محفوظة من Drive / الجهاز'}
                      </span>
                      <input
                        id="restore-backup-input"
                        type="file"
                        accept=".json,application/json"
                        disabled={restoringBackup}
                        onChange={handleRestoreBackupFile}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">
                        سجل النسخ الاحتياطية اليومية التلقائية
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        يتم حفظ نسخة محدثة على الخادم تلقائياً مع كل تعديل، ويمكنك تحميلها
                        بصيغة JSON أو Excel في أي وقت.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleCreateDailyBackupNow}
                      className="rounded-lg bg-teal-700 dark:bg-teal-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-teal-600 cursor-pointer shrink-0"
                    >
                      حفظ نسخة الآن
                    </button>
                  </div>

                  <div className="space-y-2">
                    {adminState.dailyBackups.map((b) => (
                      <div
                        key={b.date}
                        className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 px-3.5 py-2.5 text-xs"
                      >
                        <div>
                          <p className="font-bold text-slate-900 dark:text-white font-mono-tabular">
                            {b.date}
                          </p>
                          <p className="text-slate-500 dark:text-slate-400">
                            آخر تحديث: {b.updatedAt} ·{' '}
                            <span className="font-mono-tabular">
                              {Math.ceil(b.sizeBytes / 1024)} KB
                            </span>
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDownloadDailySnapshot(b.date)}
                          className="inline-flex items-center gap-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 font-bold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>تنزيل</span>
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Sub-Admin Accounts Management */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-4">
              <div className="flex items-center gap-2">
                <Shield
                  className="w-4 h-4 text-amber-600 dark:text-amber-400"
                  aria-hidden="true"
                />
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    إدارة حسابات المشرفين الفرعيين والصلاحيات
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    أضف مشرفين بصلاحيات محددة (شؤون الطلاب والمعلمين أو منسق الأخبار والأنشطة) مع تشفير كلمات المرور.
                  </p>
                </div>
              </div>

              <form
                onSubmit={handleAddSubAdmin}
                className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
              >
                <div>
                  <label
                    htmlFor="sub-username"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    اسم المستخدم *
                  </label>
                  <input
                    id="sub-username"
                    required
                    value={subUser}
                    onChange={(e) => setSubUser(e.target.value)}
                    placeholder="staff1"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label
                    htmlFor="sub-name"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    الاسم الظاهر *
                  </label>
                  <input
                    id="sub-name"
                    required
                    value={subDisplayName}
                    onChange={(e) => setSubDisplayName(e.target.value)}
                    placeholder="مشرف شؤون الطلبة"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label
                    htmlFor="sub-role"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    الصلاحية
                  </label>
                  <select
                    id="sub-role"
                    value={subRole}
                    onChange={(e) => setSubRole(e.target.value as AdminRole)}
                    className={inputClass}
                  >
                    <option value="students_staff">مشرف شؤون الطلاب والمعلمين</option>
                    <option value="content_editor">منسق الأخبار والأنشطة والجداول</option>
                  </select>
                </div>
                <div className="flex gap-2 items-end">
                  <div className="flex-1">
                    <label
                      htmlFor="sub-pass"
                      className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      كلمة المرور *
                    </label>
                    <input
                      id="sub-pass"
                      type="password"
                      required
                      minLength={4}
                      value={subPassword}
                      onChange={(e) => setSubPassword(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <button
                    type="submit"
                    className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-bold text-white hover:bg-teal-600 cursor-pointer shrink-0"
                  >
                    إضافة
                  </button>
                </div>
              </form>

              {adminState.subAdmins.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                  {adminState.subAdmins.map((sub) => (
                    <div
                      key={sub.id}
                      className="flex items-center justify-between rounded-lg bg-slate-50 dark:bg-slate-800/60 px-3.5 py-2 text-xs"
                    >
                      <span>
                        <strong className="text-slate-900 dark:text-white">
                          {sub.displayName}
                        </strong>{' '}
                        (<span className="font-mono-tabular">{sub.username}</span>) ·{' '}
                        {sub.role === 'students_staff'
                          ? 'شؤون الطلاب والمعلمين'
                          : 'منسق الأخبار والأنشطة'}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDeleteSubAdmin(sub.id)}
                        className="text-red-700 dark:text-red-400 font-bold cursor-pointer"
                      >
                        حذف
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* 9. Activity Reports */}
        {activeSubtab === 'reports' && isSuper && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  تقرير جميع الأنشطة التي تمت على الموقع ({adminState.logs.length})
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  يتابع دخول الطلاب والمعلمين، محاولات الدخول، رفع ملفات الإكسيل، وتعديلات
                  الإدارة.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => exportLogsWorkbook(adminState.logs)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 dark:bg-teal-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-teal-600 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>تصدير التقرير Excel</span>
                </button>
                <button
                  type="button"
                  onClick={handleClearLogs}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/50 px-3.5 py-2 text-xs font-bold text-red-700 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-900/60 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>مسح السجل</span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
              <table className="w-full text-sm text-right border-collapse">
                <thead className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                  <tr>
                    <th className="py-3 px-3 font-bold">الوقت والتاريخ</th>
                    <th className="py-3 px-3 font-bold">المستخدم</th>
                    <th className="py-3 px-3 font-bold">الإجراء</th>
                    <th className="py-3 px-3 font-bold">التفاصيل</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {adminState.logs.map((l) => (
                    <tr
                      key={l.id}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/50"
                    >
                      <td className="py-2.5 px-3 font-mono-tabular text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {l.time}
                      </td>
                      <td className="py-2.5 px-3 font-bold text-slate-900 dark:text-white">
                        {l.actor}
                      </td>
                      <td className="py-2.5 px-3 text-blue-900 dark:text-blue-300 font-medium">
                        {l.action}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">
                        {l.details}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Individual Teacher Documents Upload Modal */}
      {(() => {
        const docModalTeacher = docModalTeacherCode
          ? adminState.teachers.find((t) => t.code === docModalTeacherCode) || null
          : null;
        if (!docModalTeacher) return null;
        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`مستندات المعلم ${docModalTeacher.name}`}
            className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/70 p-4"
          >
            <div className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
              <div className="flex items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 px-6 py-4 bg-slate-50 dark:bg-slate-950">
                <div>
                  <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                    المستندات الفردية للمعلم: {docModalTeacher.name}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    الكود:{' '}
                    <span className="font-mono-tabular font-bold">
                      {docModalTeacher.code}
                    </span>{' '}
                    · المادة: {docModalTeacher.subject} (تُحفظ مباشرة لهذا المعلم فقط دون إعادة نشر)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDocModalTeacherCode(null)}
                  aria-label="إغلاق نافذة المستندات"
                  className="rounded-lg border border-slate-300 dark:border-slate-700 p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              <div className="p-6 overflow-y-auto space-y-5">
                {/* Status Sheet Upload Card */}
                <div className="rounded-xl border border-blue-200 dark:border-blue-800/70 bg-blue-50/50 dark:bg-blue-950/20 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
                        1. صحيفة الحالة الوظيفية الفردية
                      </h4>
                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        ارفع ملف PDF أو صورة (PNG / JPG / WEBP) لصحيفة حالة هذا المعلم منفرداً.
                      </p>
                    </div>
                    {docModalTeacher.statusSheetDoc && (
                      <span className="inline-flex items-center gap-1 rounded bg-emerald-100 dark:bg-emerald-950 px-2.5 py-1 text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>مرفوع حالياً</span>
                      </span>
                    )}
                  </div>

                  {docModalTeacher.statusSheetDoc ? (
                    <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-bold text-slate-900 dark:text-white">
                          {docModalTeacher.statusSheetDoc.fileName}
                        </p>
                        <p className="text-slate-500 dark:text-slate-400">
                          تاريخ الرفع:{' '}
                          <span className="font-mono-tabular">
                            {docModalTeacher.statusSheetDoc.uploadedAt}
                          </span>
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setRowStatusTeacher(docModalTeacher)}
                        className="rounded border border-blue-300 dark:border-blue-700 px-3 py-1 font-bold text-blue-900 dark:text-blue-200 hover:bg-blue-50 dark:hover:bg-blue-950 cursor-pointer"
                      >
                        معاينة وطباعة
                      </button>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      لا يوجد ملف فردي مرفوع حالياً (يظهر للمعلم النموذج المنسق التلقائي).
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 rounded-lg bg-blue-900 dark:bg-blue-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-blue-800 cursor-pointer">
                      <FileUp className="w-4 h-4" aria-hidden="true" />
                      <span>
                        {uploadingTeacherDocKind === 'statusSheet'
                          ? 'جاري الرفع والحفظ...'
                          : docModalTeacher.statusSheetDoc
                          ? 'استبدال ملف صحيفة الحالة'
                          : 'رفع صحيفة الحالة للمعلم'}
                      </span>
                      <input
                        id="teacher-status-doc-upload"
                        type="file"
                        accept="image/png,image/jpeg,image/webp,application/pdf"
                        disabled={uploadingTeacherDocKind !== null}
                        onChange={(e) =>
                          handleUploadIndividualTeacherDoc(
                            docModalTeacher.code,
                            'statusSheet',
                            e
                          )
                        }
                        className="hidden"
                      />
                    </label>
                    {docModalTeacher.statusSheetDoc && (
                      <button
                        type="button"
                        disabled={uploadingTeacherDocKind !== null}
                        onClick={() =>
                          handleRemoveIndividualTeacherDoc(
                            docModalTeacher.code,
                            'statusSheet'
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/50 px-3 py-2 text-xs font-bold text-red-700 dark:text-red-300 hover:bg-red-100 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>حذف الملف</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Salary Slip Upload Card */}
                <div className="rounded-xl border border-teal-200 dark:border-teal-800/70 bg-teal-50/50 dark:bg-teal-950/20 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
                        2. مفردات المرتب الشهري الفردية
                      </h4>
                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        ارفع ملف PDF أو صورة (PNG / JPG / WEBP) لمفردات مرتب هذا المعلم منفرداً.
                      </p>
                    </div>
                    {docModalTeacher.salarySlipDoc && (
                      <span className="inline-flex items-center gap-1 rounded bg-emerald-100 dark:bg-emerald-950 px-2.5 py-1 text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>مرفوع حالياً</span>
                      </span>
                    )}
                  </div>

                  {docModalTeacher.salarySlipDoc ? (
                    <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-bold text-slate-900 dark:text-white">
                          {docModalTeacher.salarySlipDoc.fileName}
                        </p>
                        <p className="text-slate-500 dark:text-slate-400">
                          تاريخ الرفع:{' '}
                          <span className="font-mono-tabular">
                            {docModalTeacher.salarySlipDoc.uploadedAt}
                          </span>
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setRowSalaryTeacher(docModalTeacher)}
                        className="rounded border border-teal-300 dark:border-teal-700 px-3 py-1 font-bold text-teal-900 dark:text-teal-200 hover:bg-teal-50 dark:hover:bg-teal-950 cursor-pointer"
                      >
                        معاينة وطباعة
                      </button>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      لا يوجد ملف فردي مرفوع حالياً (يظهر للمعلم النموذج المنسق التلقائي).
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 dark:bg-teal-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-teal-600 cursor-pointer">
                      <FileUp className="w-4 h-4" aria-hidden="true" />
                      <span>
                        {uploadingTeacherDocKind === 'salarySlip'
                          ? 'جاري الرفع والحفظ...'
                          : docModalTeacher.salarySlipDoc
                          ? 'استبدال ملف مفردات المرتب'
                          : 'رفع مفردات المرتب للمعلم'}
                      </span>
                      <input
                        id="teacher-salary-doc-upload"
                        type="file"
                        accept="image/png,image/jpeg,image/webp,application/pdf"
                        disabled={uploadingTeacherDocKind !== null}
                        onChange={(e) =>
                          handleUploadIndividualTeacherDoc(
                            docModalTeacher.code,
                            'salarySlip',
                            e
                          )
                        }
                        className="hidden"
                      />
                    </label>
                    {docModalTeacher.salarySlipDoc && (
                      <button
                        type="button"
                        disabled={uploadingTeacherDocKind !== null}
                        onClick={() =>
                          handleRemoveIndividualTeacherDoc(
                            docModalTeacher.code,
                            'salarySlip'
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/50 px-3 py-2 text-xs font-bold text-red-700 dark:text-red-300 hover:bg-red-100 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>حذف الملف</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Row Print Modals inside Admin Dashboard */}
      {rowPrintStudent && (
        <StudentEnrollmentModal
          student={rowPrintStudent}
          schoolName={adminState.schoolName}
          schoolLogo={adminState.logo}
          onClose={() => setRowPrintStudent(null)}
        />
      )}
      {rowStatusTeacher && (
        <TeacherStatusModal
          teacher={rowStatusTeacher}
          schoolName={adminState.schoolName}
          schoolLogo={adminState.logo}
          onClose={() => setRowStatusTeacher(null)}
        />
      )}
      {rowSalaryTeacher && (
        <TeacherSalaryModal
          teacher={rowSalaryTeacher}
          schoolName={adminState.schoolName}
          schoolLogo={adminState.logo}
          onClose={() => setRowSalaryTeacher(null)}
        />
      )}
      {previewSharedFile && (
        <SharedFilePreviewModal
          file={previewSharedFile}
          schoolName={adminState.schoolName}
          schoolLogo={adminState.logo}
          onClose={() => setPreviewSharedFile(null)}
        />
      )}
    </div>
  );
}
