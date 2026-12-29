import React, { useState, useEffect, useMemo } from "react";
import { 
  Users, Search, Plus, Edit2, Calendar, DollarSign, BookOpen, 
  Trash2, X, Check, AlertTriangle, TrendingUp, Info, User, 
  Phone, Mail, FileText, ChevronRight, Award, Shield, 
  MapPin, Clock, Book, AlertCircle, RefreshCw, MessageSquare, UserPlus
} from "lucide-react";
import { Button } from "./ui/button";
import { Card, CardContent } from "./ui/card";
import { doc, setDoc, updateDoc, deleteDoc, collection, arrayUnion, arrayRemove, onSnapshot } from "firebase/firestore";
import { db } from "../lib/firebase";
import { toast } from "sonner";
import { StudentScheduleBoard } from "./StudentScheduleBoard";
import {
  getImoRegisteredBadgeInfo,
  getImoRegisteredOrigin,
  getStudentEnrollmentLabel,
  isStudentEnrolled,
  isStudentPayingIMO,
  type ImoRegisteredOrigin,
} from "../lib/studentEnrollment";
import { isInsanosUserRecord } from "../lib/insanosAccess";
import {
  SCHOOL_HOUR_RANGES,
  isGborgesOwnerEmail,
  isGborgesUserRecord,
} from "../lib/gborgesAccess";
import { isSystemAdminEmail, normalizeEmail } from "../lib/adminAccess";
import { MultiCoursePicker } from "./MultiCoursePicker";
import {
  IMO_COURSE_PRESETS,
  formatCoursesSummary,
  parseCoursesList,
  sanitizeCoursesList,
  studentHasCourse,
} from "../lib/studentCourses";
import { DueMonthPicker } from "./DueMonthPicker";
import {
  buildDueDateIso,
  formatMonthLabel,
  getDefaultNextMonthKey,
  isValidMonthKey,
  resolveEffectiveFirstDueMonth,
} from "../lib/billingSchedule";
import {
  type AttendanceStatus,
  countAttendanceValue,
  getAttendanceCellPresentation,
} from "../lib/attendanceUtils";
import {
  encodeSlotStudentEntry,
  hasRecurringStudentInSlotEntries,
} from "../lib/scheduleSlotEntries";

interface StudentManagementProps {
  usersList: any[];
  currentUser: {
    uid: string;
    email: string;
    name?: string;
    role?: string;
    teacher?: string;
  };
  isAdmin: boolean;
  onClose: () => void;
  onOpenChat?: (studentId: string) => void;
  onRefreshUsers?: () => Promise<void> | void;
  isRefreshingUsers?: boolean;
}

export function StudentManagement({ usersList, currentUser, isAdmin, onClose, onOpenChat, onRefreshUsers, isRefreshingUsers }: StudentManagementProps) {
  // Navigation & UI States
  const [activeTab, setActiveTab] = useState<'directory' | 'statistics'>('directory');
  const [selectedStudent, setSelectedStudent] = useState<any | null>(null);
  
  // Real-time schedules & diagnostic teacher applications (admin only)
  const [scheduleSlots, setScheduleSlots] = useState<Record<string, any>>({});
  const [teacherApplications, setTeacherApplications] = useState<any[]>([]);
  const isRonanOwner = isGborgesOwnerEmail(currentUser?.email);
  
  useEffect(() => {
    const schedulesCol = collection(db, "schedules");
    const unsubscribe = onSnapshot(schedulesCol, (snapshot) => {
      const data: Record<string, any> = {};
      snapshot.forEach((doc) => {
        data[doc.id] = doc.data();
      });
      setScheduleSlots(data);
    }, (error) => {
      console.error("Erro ao carregar schedules no StudentManagement:", error);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!isAdmin) {
      setTeacherApplications([]);
      return;
    }
    const appsCol = collection(db, "teacher_applications");
    const unsubscribe = onSnapshot(
      appsCol,
      (snapshot) => {
        const list: any[] = [];
        snapshot.forEach((d) => {
          list.push({ id: d.id, ...d.data() });
        });
        setTeacherApplications(list);
      },
      (err) => {
        console.warn("Erro ao carregar teacher_applications:", err);
      }
    );
    return () => unsubscribe();
  }, [isAdmin]);

  // Modals
  const [showAddModal, setShowAddModal] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [sheetTab, setSheetTab] = useState<'profile' | 'attendance' | 'financial' | 'books' | 'schedule'>('profile');
  
  // Search & Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [enrollmentTypeFilter, setEnrollmentTypeFilter] = useState<'all' | 'enrolled' | 'registered_only' | 'registered_gborges' | 'registered_insanos' | 'registered_mellodias'>('all');
  const [instrumentFilter, setInstrumentFilter] = useState("Todos");
  const [statusFilter, setStatusFilter] = useState("Todos");
  const [modalityFilter, setModalityFilter] = useState("Todos");
  const [levelFilter, setLevelFilter] = useState("Todos");
  const [teacherFilter, setTeacherFilter] = useState("Todos");

  // Form states (For adding/editing a student)
  const [formData, setFormData] = useState({
    id: "",
    name: "",
    email: "",
    role: "student",
    // Personal Checklists
    birthDate: "",
    cpf: "",
    phone: "",
    whatsapp: "",
    address: "",
    guardianName: "",
    photoUrl: "",
    // Academic fields
    courses: ["Violão"] as string[],
    instrument: "Violão",
    contractedCourse: "Curso de Performance Prática",
    level: "Iniciante",
    teacher: "", // Removed default value to require explicit choice from user
    enrollmentDate: new Date().toISOString().substring(0, 10),
    enrollmentStatus: "Ativa",
    imoRegisteredOrigin: "standard" as ImoRegisteredOrigin,
    modality: "Online",
    learningObjectives: "",
    pedagogicalNotes: "",
    // Scheduling integration options
    scheduleDay: "",
    scheduleHour: "",
    // Financial settings
    tuitionValue: 150,
    dueDay: 10,
    firstDueMonth: getDefaultNextMonthKey(),
    paymentMethod: "Pix",
    monthlyPaymentStatus: "paid",
    purchasedBooks: [] as string[]
  });

  // Unique list of study books available in the system
  const systemBooks = [
    { id: "musicalizacao", title: "Musicalização na Educação Infantil" },
    { id: "teoria", title: "Teoria Musical: Método e Evolução" },
    { id: "guitarra1", title: "Guitarra Master - Nível 1" },
    { id: "guitarra2", title: "Guitarra Master - Nível 2" },
    { id: "guitarra3", title: "Guitarra Master - Nível 3" },
    { id: "guitarra4", title: "Guitarra Master - Nível 4" },
    { id: "teclado", title: "Apostila de Teclado (Teoria + Prática)" },
    { id: "edicaolimitada", title: "Método de Cordas Populares (Violão e Guitarra)" },
    { id: "baixo", title: "Apostila de Baixo Elétrico (Método e Evolução)" },
    { id: "ukulele", title: "Apostila de Ukulele" }
  ];

  // Helper: Calculate Age based on Birth Date
  const calculateAge = (birthDateStr: string) => {
    if (!birthDateStr) return "N/A";
    const birthDate = new Date(birthDateStr);
    const difference = Date.now() - birthDate.getTime();
    const ageDate = new Date(difference);
    const age = Math.abs(ageDate.getUTCFullYear() - 1970);
    return isNaN(age) ? "N/A" : `${age} anos`;
  };

  // Helper: Format ISO date string to a beautiful local format (e.g. DD/MM/YYYY)
  const formatDate = (dateStr: any) => {
    if (!dateStr) return "N/A";
    try {
      const date = new Date(dateStr);
      if (isNaN(date.getTime())) return "N/A";
      return date.toLocaleDateString('pt-BR');
    } catch {
      return "N/A";
    }
  };

  // Filter student accounts from the shared users list
  const students = useMemo(() => {
    return usersList.filter(user => {
      const roleLower = (user.role || "").toLowerCase().trim();
      if (roleLower === 'teacher' || roleLower === 'admin' || roleLower === 'secretaria') return false;
      if (isSystemAdminEmail(user.email)) return false;
      if (isInsanosUserRecord(user) || isGborgesUserRecord(user)) return false;
      const isStudent = roleLower === 'student' || !roleLower || Boolean(user.instrument) || Boolean(user.level);
      if (!isStudent) return false;

      // Admins see both enrolled students and registered-only users (clearly separated)
      if (isAdmin) return true;

      // Teachers see ONLY genuinely enrolled students assigned to them
      if (!isStudentEnrolled(user)) return false;

      const studentTeacherRaw = (user.teacher || "").trim();
      const studentTeacherId = user.teacherId || "";
      const currentTeacherId = currentUser?.uid || "";
      const currentTeacherName = (currentUser?.name || "").trim();

      if (studentTeacherId && currentTeacherId && studentTeacherId === currentTeacherId) {
        return true;
      }

      if (studentTeacherRaw && currentTeacherName) {
        const sTeacherLower = studentTeacherRaw.toLowerCase();
        const cTeacherLower = currentTeacherName.toLowerCase();
        
        const simplify = (n: string) => n.replace(/^(prof\.|professor\b|profª\b|professora\b)/i, "").trim().toLowerCase();
        const sTeacherSimp = simplify(sTeacherLower);
        const cTeacherSimp = simplify(cTeacherLower);

        if (sTeacherSimp.includes("ronan") && cTeacherSimp.includes("ronan")) {
          return true;
        }

        return (
          sTeacherSimp === cTeacherSimp ||
          sTeacherLower.includes(cTeacherSimp) ||
          cTeacherLower.includes(sTeacherSimp) ||
          sTeacherSimp.includes(cTeacherSimp) ||
          cTeacherSimp.includes(sTeacherSimp)
        );
      }

      return false;
    });
  }, [usersList, isAdmin, currentUser]);

  const enrolledStudents = useMemo(() => students.filter(isStudentEnrolled), [students]);
  const registeredOnlyStudents = useMemo(() => students.filter(s => !isStudentEnrolled(s)), [students]);

  const availableCourseFilterOptions = useMemo(() => {
    const collected: string[] = [...IMO_COURSE_PRESETS];
    students.forEach((student) => {
      collected.push(...parseCoursesList(student.courses, student.instrument, ""));
    });
    return sanitizeCoursesList(collected, 100);
  }, [students]);

  // Apply filters in real-time
  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return students.filter(student => {
      const enrolled = isStudentEnrolled(student);
      const regOrigin = getImoRegisteredOrigin(student);
      if (enrollmentTypeFilter === 'enrolled' && !enrolled) return false;
      if (enrollmentTypeFilter === 'registered_only' && enrolled) return false;
      if (enrollmentTypeFilter === 'registered_gborges' && (enrolled || regOrigin !== 'gborges')) return false;
      if (enrollmentTypeFilter === 'registered_insanos' && (enrolled || regOrigin !== 'insanos')) return false;
      if (enrollmentTypeFilter === 'registered_mellodias' && (enrolled || regOrigin !== 'mellodias')) return false;

      const courseText = parseCoursesList(student.courses, student.instrument, "").join(" ").toLowerCase();
      const matchesSearch = !q ||
        (student.name || "").toLowerCase().includes(q) ||
        (student.email || "").toLowerCase().includes(q) ||
        (student.cpf || "").includes(searchQuery) ||
        courseText.includes(q);

      const matchesInst = studentHasCourse(student, instrumentFilter);
      const effectiveStatus = getStudentEnrollmentLabel(student);
      const matchesStatus = statusFilter === "Todos" || effectiveStatus === statusFilter;
      const matchesModality = modalityFilter === "Todos" || (student.modality || "Online") === modalityFilter;
      const matchesLevel = levelFilter === "Todos" || (student.level || "Iniciante") === levelFilter;
      const matchesTeacher = teacherFilter === "Todos" || (student.teacher || "Prof. Ronan Barbosa") === teacherFilter;

      return matchesSearch && matchesInst && matchesStatus && matchesModality && matchesLevel && matchesTeacher;
    });
  }, [students, enrollmentTypeFilter, searchQuery, instrumentFilter, statusFilter, modalityFilter, levelFilter, teacherFilter]);

  // Cross-area diagnostic search (helps admins spot if a student accidentally registered in another area)
  const crossAreaMatches = useMemo(() => {
    if (!isAdmin) return [];
    const q = searchQuery.trim().toLowerCase();
    if (q.length < 2) return [];

    const matches: Array<{ id: string; name: string; email: string; area: string; detail: string }> = [];

    usersList.forEach((u) => {
      const uName = (u.name || "").toLowerCase();
      const uEmail = (u.email || "").toLowerCase();
      if (!uName.includes(q) && !uEmail.includes(q)) return;

      const roleLower = (u.role || "").toLowerCase().trim();
      if (isInsanosUserRecord(u)) {
        if (isAdmin) {
          matches.push({
            id: `insanos_${u.id || u.uid}`,
            name: u.name || "Sem Nome",
            email: u.email || "",
            area: "Aba Insanos MC / Lokas MC",
            detail:
              u.insanosApprovalStatus === "approved"
                ? "Membro Insanos Aprovado (gerenciado na aba Insanos)"
                : "Aguardando aprovação na aba Insanos",
          });
        }
        return;
      }

      if (isGborgesUserRecord(u)) {
        if (isRonanOwner) {
          matches.push({
            id: `gborges_${u.id || u.uid}`,
            name: u.name || "Sem Nome",
            email: u.email || "",
            area: "Aba Gborges",
            detail: "Cadastro exclusivo da Escola Gborges",
          });
        }
        return;
      }

      if (roleLower === "teacher") {
        matches.push({
          id: `teacher_${u.id || u.uid}`,
          name: u.name || "Sem Nome",
          email: u.email || "",
          area: "Professor Cadastrado (Aba Professores)",
          detail: "Conta registrada com perfil de Professor",
        });
      }
    });

    teacherApplications.forEach((app) => {
      const aName = (app.name || "").toLowerCase();
      const aEmail = (app.email || "").toLowerCase();
      if (!aName.includes(q) && !aEmail.includes(q)) return;
      matches.push({
        id: `app_${app.id}`,
        name: app.name || "Candidato",
        email: app.email || "",
        area: "Candidatura a Professor (Tela de Login)",
        detail: "Preencheu o formulário 'Quer ser Professor na IMO?'",
      });
    });

    return matches;
  }, [isAdmin, isRonanOwner, searchQuery, usersList, teacherApplications]);

  // Unique list of teachers from the usersList (Request 4)
  const registeredTeachers = useMemo(() => {
    if (!isAdmin && currentUser?.name) {
      return [currentUser.name];
    }
    const list = usersList
       .filter(u => u.role === 'teacher' || u.role === 'admin')
       .map(u => u.name || "")
       .filter(name => name.trim().length > 0);
     
     // Always include Prof. Ronan Barbosa as default if not already in the list
     if (!list.includes("Prof. Ronan Barbosa") && !list.includes("Ronan Barbosa")) {
       list.unshift("Prof. Ronan Barbosa");
     }
     return Array.from(new Set(list));
  }, [usersList, isAdmin, currentUser]);

  // Statistics Computations (STRICTLY calculated over genuinely enrolled IMO students, never registered-only accounts)
  const stats = useMemo(() => {
    const total = enrolledStudents.length;
    const registeredOnlyCount = registeredOnlyStudents.length;
    const registeredGborgesCount = registeredOnlyStudents.filter(s => getImoRegisteredOrigin(s) === "gborges").length;
    const registeredInsanosCount = registeredOnlyStudents.filter(s => getImoRegisteredOrigin(s) === "insanos").length;
    const registeredMellodiasCount = registeredOnlyStudents.filter(s => getImoRegisteredOrigin(s) === "mellodias").length;
    const payingCount = enrolledStudents.filter(isStudentPayingIMO).length;
    const active = enrolledStudents.filter(s => (s.enrollmentStatus || "Ativa") === "Ativa").length;
    const paused = enrolledStudents.filter(s => s.enrollmentStatus === "Pausada").length;
    const ended = enrolledStudents.filter(s => s.enrollmentStatus === "Encerrada").length;

    let totalRevenue = 0;
    let pendingCount = 0;
    
    enrolledStudents.forEach(s => {
      if ((s.enrollmentStatus || "Ativa") === "Ativa") {
        const val = typeof s.tuitionValue === "number" ? s.tuitionValue : (Number(s.tuitionValue) || 150);
        totalRevenue += val;
      }
      
      const history = s.paymentHistory || [];
      const hasPending = history.some((p: any) => p.status === 'pendente' || p.status === 'atrasado');
      if (hasPending || s.monthlyPaymentStatus === 'pending' || s.monthlyPaymentStatus === 'overdue') {
        pendingCount++;
      }
    });

    const instrumentsDistribution: { [key: string]: number } = {};
    enrolledStudents.forEach(s => {
      const courseList = parseCoursesList(s.courses, s.instrument, "Violão");
      courseList.forEach(inst => {
        instrumentsDistribution[inst] = (instrumentsDistribution[inst] || 0) + 1;
      });
    });

    let totalAttendancePercent = 0;
    let studentsWithAttendanceCount = 0;

    enrolledStudents.forEach(s => {
      const record = s.attendanceRecord || {};
      let totalLessons = 0;
      let attendedLessons = 0;
      Object.values(record).forEach((val: any) => {
        const c = countAttendanceValue(val);
        totalLessons += c.totalLessons;
        attendedLessons += c.presences + c.makeups;
      });
      if (totalLessons > 0) {
        const rate = (attendedLessons / totalLessons) * 100;
        totalAttendancePercent += rate;
        studentsWithAttendanceCount++;
      }
    });

    const averageAttendance = studentsWithAttendanceCount > 0 
      ? Math.round(totalAttendancePercent / studentsWithAttendanceCount)
      : 85;

    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    const newEnrollments = enrolledStudents.filter(s => {
      const date = s.enrollmentDate ? new Date(s.enrollmentDate) : new Date(s.createdAt || Date.now());
      return date >= thirtyDaysAgo;
    }).length;

    return {
      total,
      registeredOnlyCount,
      registeredGborgesCount,
      registeredInsanosCount,
      registeredMellodiasCount,
      payingCount,
      active,
      paused,
      ended,
      totalRevenue,
      pendingCount,
      instrumentsDistribution,
      averageAttendance,
      newEnrollments
    };
  }, [enrolledStudents, registeredOnlyStudents]);

  // Open Add modal with default parameters
  const handleOpenAddModal = () => {
    if (!isAdmin) {
      toast.error("Apenas administradores podem cadastrar novos alunos.");
      return;
    }
    setIsEditing(false);
    setFormData({
      id: "",
      name: "",
      email: "",
      role: "student",
      birthDate: "",
      cpf: "",
      phone: "",
      whatsapp: "",
      address: "",
      guardianName: "",
      photoUrl: "",
      courses: ["Violão"],
      instrument: "Violão",
      contractedCourse: "Curso de Performance Prática",
      level: "Iniciante",
      teacher: "", // Must choose manually
      enrollmentDate: new Date().toISOString().substring(0, 10),
      enrollmentStatus: "Ativa",
      imoRegisteredOrigin: "standard",
      modality: "Online",
      learningObjectives: "",
      pedagogicalNotes: "",
      scheduleDay: "",
      scheduleHour: "",
      tuitionValue: 150,
      dueDay: 10,
      firstDueMonth: getDefaultNextMonthKey(),
      paymentMethod: "Pix",
      monthlyPaymentStatus: "paid",
      purchasedBooks: []
    });
    setShowAddModal(true);
  };

  const handleOpenQuickPreRegister = (prefillEmail = "") => {
    if (!isAdmin) {
      toast.error("Apenas administradores podem cadastrar novos alunos.");
      return;
    }
    setIsEditing(false);
    setFormData({
      id: "",
      name: "",
      email: prefillEmail.trim().toLowerCase(),
      role: "student",
      birthDate: "",
      cpf: "",
      phone: "",
      whatsapp: "",
      address: "",
      guardianName: "",
      photoUrl: "",
      courses: ["Violão"],
      instrument: "Violão",
      contractedCourse: "Curso de Performance Prática",
      level: "Iniciante",
      teacher: "",
      enrollmentDate: "",
      enrollmentStatus: "Não Matriculado",
      imoRegisteredOrigin: "standard",
      modality: "Online",
      learningObjectives: "",
      pedagogicalNotes: "",
      scheduleDay: "",
      scheduleHour: "",
      tuitionValue: 0,
      dueDay: 10,
      firstDueMonth: getDefaultNextMonthKey(),
      paymentMethod: "Pix",
      monthlyPaymentStatus: "not_enrolled",
      purchasedBooks: []
    });
    setShowAddModal(true);
  };

  // Open Edit student form
  const handleOpenEditModal = (student: any, forceEnroll = false) => {
    if (!isAdmin) {
      toast.error("Apenas administradores podem editar o cadastro de alunos.");
      return;
    }
    setIsEditing(true);
    const currentlyEnrolled = isStudentEnrolled(student);
    const targetEnrolled = forceEnroll ? true : currentlyEnrolled;
    
    // Find current recurring schedule slot if exists
    let studentDay = "";
    let studentHour = "";
    const targetStudentId = student.id || student.uid;
    Object.values(scheduleSlots).forEach((slot: any) => {
      if (hasRecurringStudentInSlotEntries(slot.studentIds, targetStudentId)) {
        studentDay = slot.day;
        studentHour = slot.hourRange;
      }
    });

    setFormData({
      id: student.id || student.uid || "",
      name: student.name || "",
      email: student.email || "",
      role: student.role || "student",
      birthDate: student.birthDate || "",
      cpf: student.cpf || "",
      phone: student.phone || "",
      whatsapp: student.whatsapp || "",
      address: student.address || "",
      guardianName: student.guardianName || "",
      photoUrl: student.photoUrl || "",
      courses: parseCoursesList(student.courses, student.instrument, "Violão"),
      instrument: formatCoursesSummary(
        parseCoursesList(student.courses, student.instrument, "Violão"),
        "Violão",
        400
      ),
      contractedCourse: student.contractedCourse || "Curso de Performance Prática",
      level: student.level || "Iniciante",
      teacher: student.teacher || "",
      enrollmentDate: student.enrollmentDate || new Date().toISOString().substring(0, 10),
      enrollmentStatus: targetEnrolled
        ? (currentlyEnrolled && student.enrollmentStatus && student.enrollmentStatus !== "Não Matriculado"
            ? student.enrollmentStatus
            : "Ativa")
        : "Não Matriculado",
      imoRegisteredOrigin: targetEnrolled ? "standard" : getImoRegisteredOrigin(student),
      modality: student.modality || "Online",
      learningObjectives: student.learningObjectives || "",
      pedagogicalNotes: student.pedagogicalNotes || "",
      scheduleDay: studentDay,
      scheduleHour: studentHour,
      tuitionValue: targetEnrolled ? (Number(student.tuitionValue) > 0 ? Number(student.tuitionValue) : 150) : 0,
      dueDay: student.dueDay || 10,
      firstDueMonth:
        !currentlyEnrolled && forceEnroll
          ? getDefaultNextMonthKey()
          : resolveEffectiveFirstDueMonth(
              student.firstDueMonth,
              student.enrollmentDate || student.createdAt
            ) || getDefaultNextMonthKey(),
      paymentMethod: student.paymentMethod || "Pix",
      monthlyPaymentStatus: targetEnrolled
        ? (student.monthlyPaymentStatus && student.monthlyPaymentStatus !== "not_enrolled"
            ? (currentlyEnrolled ? student.monthlyPaymentStatus : "pending")
            : "pending")
        : "not_enrolled",
      purchasedBooks: student.purchasedBooks || []
    });
    setShowAddModal(true);
  };

  // Handle Form Input change
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: name === "tuitionValue" || name === "dueDay" ? Number(value) : value
    }));
  };

  // Submit new student or edits to Firestore
  const handleSaveStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) {
      toast.error("Apenas administradores podem cadastrar ou editar alunos.");
      return;
    }
    const cleanName = (formData.name || "").trim();
    const cleanEmail = normalizeEmail(formData.email);
    if (!cleanName || !cleanEmail) {
      toast.error("Nome e E-mail são obrigatórios.");
      return;
    }

    const willBeEnrolled = formData.enrollmentStatus !== "Não Matriculado";
    const cleanCourses = sanitizeCoursesList(formData.courses);
    if (willBeEnrolled && cleanCourses.length === 0) {
      toast.error("Selecione ao menos 1 curso/instrumento para o aluno.");
      return;
    }
    const resolvedCourses = cleanCourses.length > 0 ? cleanCourses : ["Violão"];
    const formattedInstrument = formatCoursesSummary(resolvedCourses, "Violão", 400);

    try {
      // Create or reuse student document reference in collection "users"
      let studentId = formData.id;
      let isNew = !studentId;

      if (isNew) {
        const existingMatch = usersList.find((u) => {
          const docIdNorm = normalizeEmail(u.id || u.uid);
          const uEmailNorm = normalizeEmail(u.email);
          return docIdNorm === cleanEmail || uEmailNorm === cleanEmail;
        });

        if (existingMatch) {
          const existingRole = (existingMatch.role || "").toLowerCase().trim();
          if (existingRole === "admin" || existingRole === "teacher") {
            toast.error("Este e-mail já está cadastrado como Professor ou Administrador.");
            return;
          }
          if (isInsanosUserRecord(existingMatch)) {
            toast.error("Este e-mail já existe no cadastro Insanos MC / Lokas MC.");
            return;
          }
          if (isGborgesUserRecord(existingMatch)) {
            toast.error(
              isRonanOwner
                ? "Este e-mail já existe no cadastro da Escola Gborges."
                : "Este e-mail já possui outro vínculo ativo no sistema."
            );
            return;
          }
          // Existing student record found: update it cleanly instead of creating duplicate
          studentId = existingMatch.id || existingMatch.uid;
          isNew = false;
        } else {
          // Use cleanEmail as document ID so firestore.rules hasPreRegisteredStudentDoc() matches on first login
          studentId = cleanEmail;
        }
      }

      const foundT = usersList.find(u => {
        if (u.role !== "teacher" && u.role !== "admin") return false;
        const dbName = (u.name || "").trim().toLowerCase();
        const sName = (formData.teacher || "").trim().toLowerCase();
        return dbName === sName || dbName.includes(sName) || sName.includes(dbName);
      });
      const tId = foundT ? (foundT.uid || foundT.id) : "imo-teacher-default";

      const safeMonthlyStatus = !willBeEnrolled
        ? "not_enrolled"
        : formData.monthlyPaymentStatus === "not_enrolled"
        ? "pending"
        : formData.monthlyPaymentStatus || "pending";

      const savePayload = {
        uid: studentId,
        name: cleanName,
        email: cleanEmail,
        role: formData.role,
        isEnrolled: willBeEnrolled,
        birthDate: formData.birthDate,
        cpf: formData.cpf,
        phone: formData.phone,
        whatsapp: formData.whatsapp,
        address: formData.address,
        guardianName: formData.guardianName,
        photoUrl: formData.photoUrl || `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(cleanName)}`,
        courses: resolvedCourses,
        instrument: formattedInstrument,
        contractedCourse: formData.contractedCourse,
        level: formData.level,
        teacher: formData.teacher,
        teacherId: tId,
        enrollmentDate: willBeEnrolled ? formData.enrollmentDate : "",
        enrollmentStatus: formData.enrollmentStatus,
        imoRegisteredOrigin: willBeEnrolled ? "standard" : formData.imoRegisteredOrigin,
        modality: formData.modality,
        learningObjectives: formData.learningObjectives,
        pedagogicalNotes: formData.pedagogicalNotes,
        tuitionValue: willBeEnrolled ? Number(formData.tuitionValue) : 0,
        dueDay: Number(formData.dueDay),
        firstDueMonth: willBeEnrolled
          ? isValidMonthKey(formData.firstDueMonth)
            ? formData.firstDueMonth
            : getDefaultNextMonthKey()
          : "",
        paymentMethod: formData.paymentMethod,
        monthlyPaymentStatus: safeMonthlyStatus,
        purchasedBooks: formData.purchasedBooks,
        updatedAt: new Date().toISOString()
      };

      if (isNew) {
        const resolvedFirstMonth = isValidMonthKey(formData.firstDueMonth)
          ? formData.firstDueMonth
          : getDefaultNextMonthKey();
        Object.assign(savePayload, {
          createdAt: new Date().toISOString(),
          attendanceRecord: {},
          paymentHistory: willBeEnrolled
            ? [
                {
                  id: "initial_pending_" + Date.now(),
                  date: new Date().toISOString(),
                  amount: Number(formData.tuitionValue),
                  dueDate: buildDueDateIso(resolvedFirstMonth, formData.dueDay),
                  status: safeMonthlyStatus === "paid" ? "pago" : (safeMonthlyStatus === "overdue" ? "atrasado" : "pendente"),
                  method: formData.paymentMethod
                }
              ]
            : []
        });
      }

      await setDoc(doc(db, "users", studentId), savePayload, { merge: true });

      // Update Schedule Board allocation if requested (Request 1)
      const getNormalizedSlotDocId = (day: string, hour: string) => {
        const normDay = day.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
        const normHour = hour.replace(/[^0-9]/g, "");
        return `${normDay}-${normHour}`;
      };

      // 1. Find and remove student from any other recurring slots they are in (preserving Reposição entries)
      const currentSlotsWithStudent: string[] = [];
      Object.entries(scheduleSlots).forEach(([slotId, slotRecord]: [string, any]) => {
        if (hasRecurringStudentInSlotEntries(slotRecord.studentIds, studentId)) {
          currentSlotsWithStudent.push(slotId);
        }
      });

      const selectedDay = formData.scheduleDay;
      const selectedHour = formData.scheduleHour;
      const newSlotId = (selectedDay && selectedHour) ? getNormalizedSlotDocId(selectedDay, selectedHour) : "";

      // Remove from old slots if they are different from the new target
      for (const oldSlotId of currentSlotsWithStudent) {
        if (oldSlotId !== newSlotId) {
          const oldSlotRef = doc(db, "schedules", oldSlotId);
          await updateDoc(oldSlotRef, {
            studentIds: arrayRemove(studentId)
          });
        }
      }

      // Add to new slot if specified
      if (newSlotId) {
        if (!currentSlotsWithStudent.includes(newSlotId)) {
          const newSlotRef = doc(db, "schedules", newSlotId);
          await setDoc(newSlotRef, {
            id: newSlotId,
            day: selectedDay,
            hourRange: selectedHour,
            activity: `Aula de ${formattedInstrument}`,
            studentIds: arrayUnion(studentId),
            updatedAt: new Date().toISOString()
          }, { merge: true });
        }
      }

      toast.success(isNew ? "Aluno matriculado e agendado com sucesso!" : "Ficha do aluno atualizada!");
      setShowAddModal(false);

      // If editing currently selected student, update state
      if (selectedStudent && selectedStudent.id === studentId) {
        setSelectedStudent({ ...selectedStudent, ...savePayload });
      }
    } catch (error: any) {
      console.error("Erro ao salvar aluno:", error);
      toast.error("Erro ao gravar dados no Firestore.");
    }
  };

  const [confirmDeleteTarget, setConfirmDeleteTarget] = useState<{
    id: string;
    uid?: string;
    name: string;
    email?: string;
    isEnrolled?: boolean;
  } | null>(null);
  const [isDeletingStudent, setIsDeletingStudent] = useState(false);

  // Open Delete Confirmation Modal for IMO Student
  const handleRequestDeleteStudent = (student: any) => {
    const studentId = student?.id || student?.uid;
    const studentName = student?.name || "Aluno";
    if (!studentId) return;

    if (!isAdmin) {
      toast.error("Apenas administradores podem excluir o cadastro de alunos.");
      return;
    }

    if (studentId === currentUser.uid || isSystemAdminEmail(student?.email)) {
      toast.error("Você não pode excluir o cadastro de administrador do sistema.");
      return;
    }

    setConfirmDeleteTarget({
      id: studentId,
      uid: student?.uid,
      name: studentName,
      email: student?.email,
      isEnrolled: isStudentEnrolled(student),
    });
  };

  // Execute confirmed Student Deletion (with schedule & study schedule cleanup)
  const handleConfirmDeleteStudent = async () => {
    if (!confirmDeleteTarget) return;
    if (!isAdmin) {
      toast.error("Apenas administradores podem excluir o cadastro de alunos.");
      return;
    }

    const { id: studentId, uid: studentUid, name: studentName } = confirmDeleteTarget;
    setIsDeletingStudent(true);

    try {
      // Remove student from any IMO schedule slots (both regular and makeup entries)
      const baseIds = Array.from(
        new Set([studentId, ...(studentUid ? [studentUid] : [])].filter(Boolean))
      );
      const idsToClean = Array.from(
        new Set([
          ...baseIds,
          ...baseIds.map((id) =>
            encodeSlotStudentEntry({ isCustom: false, isMakeup: true, baseId: id })
          ),
        ])
      );
      const slotEntries = Object.entries(scheduleSlots || {}) as [string, any][];
      for (const [slotId, slotData] of slotEntries) {
        const slotStudentIds = Array.isArray(slotData?.studentIds) ? slotData.studentIds : [];
        if (idsToClean.some((id) => slotStudentIds.includes(id))) {
          await updateDoc(doc(db, "schedules", slotId), {
            studentIds: arrayRemove(...idsToClean),
            updatedAt: new Date().toISOString(),
          }).catch(() => {});
        }
      }

      // Remove student study schedule if present
      for (const id of idsToClean) {
        await deleteDoc(doc(db, "study_schedules", id)).catch(() => {});
      }

      // Delete primary user record
      await deleteDoc(doc(db, "users", studentId));

      toast.success(`Cadastro de ${studentName} excluído permanentemente.`);
      setConfirmDeleteTarget(null);

      if (
        selectedStudent &&
        (selectedStudent.id === studentId || selectedStudent.uid === studentId)
      ) {
        setSelectedStudent(null);
      }
      if (showAddModal && isEditing && formData.id === studentId) {
        setShowAddModal(false);
      }
    } catch (error: any) {
      console.error("Erro ao deletar aluno:", error);
      const errorMessage = error?.message || error?.code || JSON.stringify(error) || "Erro desconhecido";
      toast.error(`Erro ao excluir o cadastro do aluno: ${errorMessage}`);
    } finally {
      setIsDeletingStudent(false);
    }
  };

  // Toggle book permission
  const handleToggleBook = async (bookId: string) => {
    if (!selectedStudent) return;
    const currentBooks = selectedStudent.purchasedBooks || [];
    const updatedBooks = currentBooks.includes(bookId)
      ? currentBooks.filter((id: string) => id !== bookId)
      : [...currentBooks, bookId];

    try {
      await updateDoc(doc(db, "users", selectedStudent.id), {
        purchasedBooks: updatedBooks
      });
      setSelectedStudent(prev => ({ ...prev, purchasedBooks: updatedBooks }));
      toast.success("Permissões de materiais atualizadas!");
    } catch {
      toast.error("Erro ao atualizar permissão da apostila.");
    }
  };

  // Log Attendance Action (supports single statuses and two-lessons-same-day combinations like "presenca+reposicao")
  const handleLogAttendance = async (dateStr: string, status: AttendanceStatus | null) => {
    if (!selectedStudent) return;
    const records = { ...(selectedStudent.attendanceRecord || {}) };
    
    if (status === null) {
      delete records[dateStr];
    } else {
      records[dateStr] = status;
    }

    try {
      await updateDoc(doc(db, "users", selectedStudent.id), {
        attendanceRecord: records
      });
      setSelectedStudent(prev => ({ ...prev, attendanceRecord: records }));
      toast.success("Frequência e status da aula registrados!");
    } catch {
      toast.error("Erro de persistência de frequência.");
    }
  };

  // Add a direct manual Payment ledger entry
  const [payAmount, setPayAmount] = useState(150);
  const [payStatus, setPayStatus] = useState<'pago' | 'pendente' | 'atrasado'>('pago');
  const [payMethod, setPayMethod] = useState('Pix');
  const [payDueDate, setPayDueDate] = useState(new Date().toISOString().substring(0, 10));

  // Direct inline contract finance editor (IMO tuitionValue, dueDay & dueMonth editable anytime)
  const [imoTuitionEdit, setImoTuitionEdit] = useState<number>(150);
  const [imoDueDayEdit, setImoDueDayEdit] = useState<number>(10);
  const [imoDueMonthEdit, setImoDueMonthEdit] = useState<string>(getDefaultNextMonthKey());
  const [imoMethodEdit, setImoMethodEdit] = useState<string>('Pix');
  const [isSavingContractFinance, setIsSavingContractFinance] = useState(false);

  // Inline payment history entry editor
  const [editingHistoryPayment, setEditingHistoryPayment] = useState<{
    id: string;
    amount: number;
    dueDate: string;
    status: 'pago' | 'pendente' | 'atrasado';
    method: string;
  } | null>(null);

  useEffect(() => {
    if (!selectedStudent) {
      setEditingHistoryPayment(null);
      return;
    }
    const tuition = Number(selectedStudent.tuitionValue) > 0 ? Number(selectedStudent.tuitionValue) : 150;
    const due = Math.min(31, Math.max(1, Number(selectedStudent.dueDay) || 10));
    const dueMonth =
      resolveEffectiveFirstDueMonth(
        selectedStudent.firstDueMonth,
        selectedStudent.enrollmentDate || selectedStudent.createdAt
      ) || getDefaultNextMonthKey();
    const method = selectedStudent.paymentMethod || 'Pix';
    setImoTuitionEdit(tuition);
    setImoDueDayEdit(due);
    setImoDueMonthEdit(dueMonth);
    setImoMethodEdit(method);
    setPayAmount(tuition);
    setPayMethod(method);
    setPayDueDate(buildDueDateIso(dueMonth, due));
    setEditingHistoryPayment(null);
  }, [selectedStudent?.id, selectedStudent?.uid]);

  const handleSaveStudentContractFinance = async () => {
    if (!selectedStudent) return;
    const docId = selectedStudent.id || selectedStudent.uid;
    if (!docId) return;
    const nextTuition = Math.max(0, Number(imoTuitionEdit) || 0);
    const nextDueDay = Math.min(31, Math.max(1, Number(imoDueDayEdit) || 10));
    const nextDueMonth = isValidMonthKey(imoDueMonthEdit)
      ? imoDueMonthEdit
      : getDefaultNextMonthKey();
    const nextMethod = imoMethodEdit || 'Pix';
    setIsSavingContractFinance(true);
    try {
      await updateDoc(doc(db, "users", docId), {
        tuitionValue: nextTuition,
        dueDay: nextDueDay,
        firstDueMonth: nextDueMonth,
        paymentMethod: nextMethod,
        updatedAt: new Date().toISOString()
      });
      setSelectedStudent((prev: any) => prev ? {
        ...prev,
        tuitionValue: nextTuition,
        dueDay: nextDueDay,
        firstDueMonth: nextDueMonth,
        paymentMethod: nextMethod
      } : prev);
      setPayAmount(nextTuition);
      setPayMethod(nextMethod);
      setPayDueDate(buildDueDateIso(nextDueMonth, nextDueDay));
      toast.success("Valor, dia e mês de vencimento atualizados no IMO!");
    } catch (err: any) {
      console.error("Erro ao atualizar contrato financeiro:", err);
      toast.error("Erro ao salvar valor e vencimento.");
    } finally {
      setIsSavingContractFinance(false);
    }
  };

  const handleRegisterPayment = async () => {
    if (!selectedStudent) return;
    const list = [...(selectedStudent.paymentHistory || [])];
    
    const newPayment = {
      id: "pay_" + Date.now(),
      date: new Date().toISOString(),
      amount: Number(payAmount),
      dueDate: payDueDate,
      status: payStatus,
      method: payMethod
    };

    list.unshift(newPayment);

    // Update main payment state matching the ledger
    const hasAtraso = list.some(p => p.status === 'atrasado');
    const isPaid = !hasAtraso && list.filter(p => p.status === 'pendente').length === 0;
    const computedStatus = hasAtraso ? "overdue" : (isPaid ? "paid" : "pending");

    try {
      await updateDoc(doc(db, "users", selectedStudent.id), {
        paymentHistory: list,
        monthlyPaymentStatus: computedStatus
      });
      setSelectedStudent(prev => ({ 
        ...prev, 
        paymentHistory: list, 
        monthlyPaymentStatus: computedStatus 
      }));
      toast.success("Mensalidade anotada no histórico!");
    } catch {
      toast.error("Erro ao registrar pagamento.");
    }
  };

  const handleSaveEditedHistoryPayment = async () => {
    if (!selectedStudent || !editingHistoryPayment) return;
    const docId = selectedStudent.id || selectedStudent.uid;
    if (!docId) return;

    const updatedList = (selectedStudent.paymentHistory || []).map((p: any) =>
      p.id === editingHistoryPayment.id
        ? {
            ...p,
            amount: Math.max(0, Number(editingHistoryPayment.amount) || 0),
            dueDate: editingHistoryPayment.dueDate || p.dueDate,
            status: editingHistoryPayment.status,
            method: editingHistoryPayment.method || p.method || 'Pix'
          }
        : p
    );

    const hasAtraso = updatedList.some((p: any) => p.status === 'atrasado');
    const isPaid = !hasAtraso && updatedList.filter((p: any) => p.status === 'pendente').length === 0;
    const computedStatus = hasAtraso ? "overdue" : (isPaid ? "paid" : "pending");

    try {
      await updateDoc(doc(db, "users", docId), {
        paymentHistory: updatedList,
        monthlyPaymentStatus: computedStatus,
        updatedAt: new Date().toISOString()
      });
      setSelectedStudent((prev: any) => prev ? {
        ...prev,
        paymentHistory: updatedList,
        monthlyPaymentStatus: computedStatus
      } : prev);
      setEditingHistoryPayment(null);
      toast.success("Lançamento atualizado com sucesso!");
    } catch (err) {
      console.error("Erro ao editar lançamento:", err);
      toast.error("Erro ao atualizar lançamento.");
    }
  };

  // Quick helper: Remove dynamic payment log
  const handleRemovePayment = async (paymentId: string) => {
    if (!selectedStudent) return;
    const list = (selectedStudent.paymentHistory || []).filter((p: any) => p.id !== paymentId);
    
    try {
      await updateDoc(doc(db, "users", selectedStudent.id), {
        paymentHistory: list
      });
      setSelectedStudent(prev => ({ ...prev, paymentHistory: list }));
      toast.success("Registro removido.");
    } catch {
      toast.error("Erro ao remover registro.");
    }
  };

  // Calculate dynamic current financial alert class & label
  const getFinancialHealth = (student: any) => {
    if (!isStudentEnrolled(student)) {
      const regBadge = getImoRegisteredBadgeInfo(student);
      return {
        color: regBadge.badgeClass,
        label: regBadge.financialLabel,
        indicator: regBadge.indicatorClass
      };
    }

    const history = student.paymentHistory || [];
    const status = student.monthlyPaymentStatus || "pending";
    
    // Direct manual override check
    if (status === 'paid') {
      return {
        color: "bg-emerald-500/10 text-emerald-500 border-emerald-500/30",
        label: "Mensalidade PAGA",
        indicator: "bg-emerald-500"
      };
    }

    if (status === 'overdue' || history.some((p: any) => p.status === 'atrasado')) {
      return {
        color: "bg-red-500/10 text-red-500 border-red-500/30",
        label: "NÃO PAGA (Em Atraso)",
        indicator: "bg-red-500"
      };
    }
    
    return {
      color: "bg-amber-500/10 text-amber-500 border-amber-500/30",
      label: "NÃO PAGA (Pendente)",
      indicator: "bg-amber-500"
    };
  };

  // Quick manual payment status update for selected student
  const handleUpdateMonthlyPaymentStatus = async (newStatus: 'paid' | 'pending' | 'overdue') => {
    if (!selectedStudent) return;
    if (!isStudentEnrolled(selectedStudent)) {
      toast.error("Este usuário fez apenas cadastro no aplicativo e não está matriculado. Clique em 'Matricular' primeiro.");
      return;
    }
    try {
      await updateDoc(doc(db, "users", selectedStudent.id || selectedStudent.uid), {
        monthlyPaymentStatus: newStatus,
        updatedAt: new Date().toISOString()
      });
      setSelectedStudent(prev => ({ ...prev, monthlyPaymentStatus: newStatus }));
      const label = newStatus === 'paid' ? 'PAGA 🟢' : (newStatus === 'overdue' ? 'NÃO PAGA (Atrasada) 🔴' : 'NÃO PAGA (Pendente) 🟡');
      toast.success(`Mensalidade de ${selectedStudent.name} alterada para: ${label}`);
    } catch (err) {
      console.error(err);
      toast.error("Erro ao alterar status da mensalidade.");
    }
  };

  // Update IMO-only origin label for non-enrolled registered users (standard | gborges | insanos | mellodias)
  const handleUpdateImoRegisteredOrigin = async (student: any, nextOrigin: ImoRegisteredOrigin) => {
    if (!isAdmin) {
      toast.error("Apenas administradores podem alterar a classificação deste cadastro.");
      return;
    }
    const studentId = student?.id || student?.uid;
    if (!studentId) return;

    try {
      await updateDoc(doc(db, "users", studentId), {
        imoRegisteredOrigin: nextOrigin,
        updatedAt: new Date().toISOString()
      });

      if (selectedStudent && (selectedStudent.id || selectedStudent.uid) === studentId) {
        setSelectedStudent((prev: any) => (prev ? { ...prev, imoRegisteredOrigin: nextOrigin } : prev));
      }

      const label =
        nextOrigin === "gborges"
          ? "Aluno Gborges"
          : nextOrigin === "insanos"
          ? "Aluno Insanos"
          : nextOrigin === "mellodias"
          ? "Aluno Mellodias"
          : "Somente Cadastro (Não Pagante)";
      toast.success(`Cadastro de ${student.name || "usuário"} marcado no IMO como: ${label}`);
    } catch (err) {
      console.error(err);
      toast.error("Erro ao atualizar classificação no IMO.");
    }
  };

  // Calculate Attendance Stats for single student with school policy calculations
  const getStudentAttendanceMetrics = (student: any) => {
    const record = student.attendanceRecord || {};
    let total = 0;
    let presences = 0;
    let unjustifiedAbsences = 0;
    let justifiedAbsences = 0;
    let teacherAbsences = 0;
    let repositions = 0;

    Object.values(record).forEach((val: any) => {
      const c = countAttendanceValue(val);
      total += c.totalLessons;
      presences += c.presences;
      unjustifiedAbsences += c.unjustifiedAbsences;
      justifiedAbsences += c.justifiedAbsences;
      teacherAbsences += c.teacherAbsences;
      repositions += c.makeups;
    });

    if (total === 0) {
      return { percent: 100, presences: 0, unjustifiedAbsences: 0, justifiedAbsences: 0, teacherAbsences: 0, repositions: 0, total: 0, teacherDeduction: 0 };
    }
    
    // Calculate teacher deduction per class (25% of monthly commission per class lost)
    const tuition = Number(student.tuitionValue) || 150;
    const perClassCommission = (tuition * 0.40) / 4;
    const teacherDeduction = unjustifiedAbsences * perClassCommission;

    const percent = Math.round(((presences + repositions) / (total || 1)) * 100);
    return { 
      percent, 
      presences, 
      unjustifiedAbsences, 
      justifiedAbsences, 
      teacherAbsences,
      repositions, 
      total,
      teacherDeduction
    };
  };

  // Simple Month Matrix Render for interactive calendar
  // Focus on June 2026 (the current system local date month)
  const calendarDays = useMemo(() => {
    const year = 2026;
    const month = 5; // June is index 5
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const list = [];
    for (let i = 1; i <= daysInMonth; i++) {
      const dateStr = `${year}-06-${String(i).padStart(2, '0')}`;
      list.push({
        day: i,
        dateStr
      });
    }
    return list;
  }, []);

  return (
    <div className="space-y-8 bg-zinc-50 dark:bg-zinc-950 p-1 md:p-4 rounded-3xl min-h-[600px] text-zinc-900 dark:text-zinc-100">
      
      {/* IMO Banner Header - Logo and School Title */}
      <div className="flex flex-col md:flex-row items-center justify-between gap-6 border-b border-zinc-200 dark:border-zinc-800 pb-6 bg-gradient-to-r from-zinc-900 to-zinc-950 p-6 rounded-3xl shadow-lg relative overflow-hidden">
        <div className="absolute right-0 top-0 w-64 h-64 bg-[#9D00FF]/5 rounded-full blur-3xl pointer-events-none" />
        <div className="flex items-center gap-5 relative z-10">
          <div className="h-14 w-14 sm:h-16 sm:w-16 rounded-2xl ring-2 ring-amber-500/20 overflow-hidden shadow-md bg-zinc-900 shrink-0 flex items-center justify-center">
            <img 
              src="https://i.ibb.co/WpdzQc0m/Untitled-design-1.jpg" 
              alt="IMO Logo de Gestão" 
              className="w-full h-full object-cover"
              referrerPolicy="no-referrer"
              onError={(e) => {
                (e.currentTarget as HTMLElement).style.display = 'none';
              }}
            />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] uppercase font-black tracking-widest bg-amber-500 text-white px-2 py-0.5 rounded-full">SISTEMA IMO</span>
              <span className="text-[10px] uppercase font-bold tracking-widest bg-zinc-800 text-zinc-300 px-2.5 py-0.5 rounded-full border border-zinc-700">PREMIUM</span>
            </div>
            <h2 className="text-2xl md:text-3xl font-black text-white tracking-tight uppercase mt-1">
              IMO – Instituto de Música Online
            </h2>
            <p className="text-zinc-400 text-xs font-semibold uppercase tracking-wider mt-0.5">
              PAINEL DE GESTÃO ESCOLAR INTEGRADA
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 relative z-10 w-full md:w-auto justify-end">
          <Button
            onClick={() => setActiveTab('directory')}
            className={`rounded-xl px-4 py-2 text-xs font-black uppercase tracking-wider transition-all duration-200 flex items-center gap-2 ${
              activeTab === 'directory' 
                ? 'bg-amber-500 text-white shadow-md' 
                : 'bg-zinc-900 border border-zinc-800 text-zinc-300 hover:bg-zinc-800'
            }`}
          >
            <Users className="h-4 w-4" />
            Alunos & Fichas
          </Button>
          <Button
            onClick={() => setActiveTab('statistics')}
            className={`rounded-xl px-4 py-2 text-xs font-black uppercase tracking-wider transition-all duration-200 flex items-center gap-2 ${
              activeTab === 'statistics' 
                ? 'bg-amber-500 text-white shadow-md' 
                : 'bg-zinc-900 border border-zinc-800 text-zinc-300 hover:bg-zinc-800'
            }`}
          >
            <TrendingUp className="h-4 w-4" />
            {isAdmin ? "Estatísticas & Receitas" : "Estatísticas de Alunos"}
          </Button>
          {isAdmin && (
            <Button 
              variant="ghost" 
              onClick={onClose}
              className="rounded-xl h-9 w-9 p-0 bg-zinc-800/50 hover:bg-zinc-800 text-zinc-400 hover:text-white"
            >
              <X className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>

      {activeTab === 'directory' ? (
        <>
          {/* Dashboard Summary Bento Cards */}
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            <Card
              onClick={() => setEnrollmentTypeFilter('enrolled')}
              className={`bg-white dark:bg-zinc-900 border rounded-2xl p-4 shadow-sm cursor-pointer transition-all ${
                enrollmentTypeFilter === 'enrolled'
                  ? 'border-blue-500 ring-2 ring-blue-500/20'
                  : 'border-zinc-200 dark:border-zinc-800 hover:border-blue-500/40'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] text-zinc-500 dark:text-zinc-400 font-extrabold uppercase tracking-wider">MATRICULADOS IMO</span>
                <span className="p-1.5 bg-blue-500/10 text-blue-500 rounded-lg"><Users className="h-4 w-4" /></span>
              </div>
              <h3 className="text-2xl font-black">{stats.total}</h3>
              <p className="text-[9px] text-zinc-400 mt-1">Alunos matriculados na escola</p>
            </Card>

            <Card className="bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 shadow-sm">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] text-zinc-500 dark:text-zinc-400 font-extrabold uppercase tracking-wider">PAGANTES NA IMO</span>
                <span className="p-1.5 bg-emerald-500/10 text-emerald-500 rounded-lg"><Check className="h-4 w-4" /></span>
              </div>
              <h3 className="text-2xl font-black text-emerald-500">{stats.payingCount}</h3>
              <p className="text-[9px] text-zinc-400 mt-1">Matriculados com mensalidade paga</p>
            </Card>

            {isAdmin ? (
              <Card
                onClick={() => {
                  setEnrollmentTypeFilter('registered_only');
                  setStatusFilter('Todos');
                  setTeacherFilter('Todos');
                }}
                className={`bg-white dark:bg-zinc-900 border rounded-2xl p-4 shadow-sm cursor-pointer transition-all ${
                  enrollmentTypeFilter === 'registered_only'
                    ? 'border-zinc-400 ring-2 ring-zinc-500/25'
                    : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-500/50'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[10px] text-zinc-500 dark:text-zinc-400 font-extrabold uppercase tracking-wider">SOMENTE CADASTRO</span>
                  <span className="p-1.5 bg-zinc-500/15 text-zinc-400 rounded-lg"><User className="h-4 w-4" /></span>
                </div>
                <h3 className="text-2xl font-black text-zinc-300">{stats.registeredOnlyCount}</h3>
                <p className="text-[9px] text-zinc-400 mt-1">
                  {stats.registeredGborgesCount > 0 || stats.registeredInsanosCount > 0 || stats.registeredMellodiasCount > 0
                    ? `${stats.registeredGborgesCount} Gborges • ${stats.registeredInsanosCount} Insanos • ${stats.registeredMellodiasCount} Mellodias`
                    : "Sem matrícula • Não pagantes"}
                </p>
              </Card>
            ) : (
              <Card className="bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 shadow-sm">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[10px] text-zinc-500 dark:text-zinc-400 font-extrabold uppercase tracking-wider">AULAS AGENDADAS</span>
                  <span className="p-1.5 bg-purple-500/10 text-purple-500 rounded-lg"><Calendar className="h-4 w-4" /></span>
                </div>
                <h3 className="text-2xl font-black">{stats.active * 4}</h3>
                <p className="text-[9px] text-zinc-400 mt-1">Slots agendados/mês</p>
              </Card>
            )}

            <Card className="bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 shadow-sm">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] text-zinc-500 dark:text-zinc-400 font-extrabold uppercase tracking-wider">
                  {isAdmin ? "RECEITA ESTIMADA" : "REPASSE ESTIMADO (40%)"}
                </span>
                <span className="p-1.5 bg-amber-500/10 text-amber-500 rounded-lg"><DollarSign className="h-4 w-4" /></span>
              </div>
              <h3 className="text-2xl font-black">
                R$ {(isAdmin ? stats.totalRevenue : (stats.totalRevenue * 0.40)).toLocaleString('pt-BR')}
              </h3>
              <p className="text-[9px] text-zinc-400 mt-1">
                {isAdmin ? "Somente alunos matriculados ativos" : "Minha comissão mensal estimada"}
              </p>
            </Card>

            <Card className="bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 shadow-sm col-span-2 md:col-span-1">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] text-zinc-500 dark:text-zinc-400 font-extrabold uppercase tracking-wider">PENDÊNCIAS</span>
                <span className="p-1.5 bg-red-500/10 text-red-500 rounded-lg"><AlertTriangle className="h-4 w-4" /></span>
              </div>
              <h3 className="text-2xl font-black text-red-500">{stats.pendingCount}</h3>
              <p className="text-[9px] text-zinc-400 mt-1">Matriculados pendentes/atrasados</p>
            </Card>
          </div>

          {/* Table Directory Area */}
          <div className="bg-white dark:bg-zinc-900 p-6 rounded-3xl border border-zinc-200 dark:border-zinc-800 space-y-6">
            <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
              <div>
                <h3 className="text-lg font-black uppercase tracking-tight flex items-center gap-2">
                  <Users className="h-5 w-5 text-amber-500" />
                  Quadro Geral de Alunos
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                  Exibindo {filteredStudents.length} de {students.length} registros ({stats.total} matriculados IMO • {stats.registeredOnlyCount} somente cadastrados).
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 w-full lg:w-auto">
                <div className="relative flex-1 md:w-64 min-w-[200px]">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                  <input
                    type="text"
                    placeholder="Filtrar por nome, e-mail ou CPF..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 rounded-xl pl-9 pr-4 py-2 text-xs focus:ring-2 focus:ring-amber-500 outline-none transition-all"
                  />
                </div>

                {onRefreshUsers && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => onRefreshUsers()}
                    disabled={isRefreshingUsers}
                    className="rounded-xl text-xs font-bold gap-2 px-3.5 py-2 border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                    title="Sincronizar novos cadastros diretamente do servidor"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${isRefreshingUsers ? "animate-spin" : ""}`} />
                    <span>{isRefreshingUsers ? "Atualizando..." : "Atualizar"}</span>
                  </Button>
                )}
                
                {isAdmin && (
                  <Button
                    onClick={handleOpenAddModal}
                    className="bg-amber-500 text-white hover:bg-amber-600 rounded-xl text-xs font-bold gap-2 px-4 py-2"
                  >
                    <Plus className="h-4 w-4" />
                    Novo Aluno
                  </Button>
                )}
              </div>
            </div>

            {isAdmin && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEnrollmentTypeFilter('all');
                    setStatusFilter('Todos');
                    setTeacherFilter('Todos');
                  }}
                  className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider border transition-all cursor-pointer ${
                    enrollmentTypeFilter === 'all'
                      ? 'bg-amber-500 text-zinc-950 border-amber-400 shadow-sm'
                      : 'bg-zinc-100 dark:bg-zinc-800/60 text-zinc-500 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700/60 hover:bg-zinc-200 dark:hover:bg-zinc-800'
                  }`}
                >
                  Todos ({students.length})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEnrollmentTypeFilter('enrolled');
                    if (statusFilter === 'Não Matriculado') setStatusFilter('Todos');
                  }}
                  className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider border transition-all cursor-pointer ${
                    enrollmentTypeFilter === 'enrolled'
                      ? 'bg-emerald-500 text-zinc-950 border-emerald-400 shadow-sm'
                      : 'bg-zinc-100 dark:bg-zinc-800/60 text-emerald-500 border-emerald-500/30 hover:bg-emerald-500/10'
                  }`}
                >
                  Matriculados IMO ({stats.total})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEnrollmentTypeFilter('registered_only');
                    setStatusFilter('Todos');
                    setTeacherFilter('Todos');
                  }}
                  className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider border transition-all cursor-pointer ${
                    enrollmentTypeFilter === 'registered_only'
                      ? 'bg-zinc-200 dark:bg-zinc-200 text-zinc-950 border-zinc-300 shadow-sm'
                      : 'bg-zinc-100 dark:bg-zinc-800/60 text-zinc-400 border-zinc-300 dark:border-zinc-700 hover:bg-zinc-200 dark:hover:bg-zinc-800'
                  }`}
                >
                  Somente Cadastrados / Não Pagantes ({stats.registeredOnlyCount})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEnrollmentTypeFilter('registered_gborges');
                    setStatusFilter('Todos');
                    setTeacherFilter('Todos');
                  }}
                  className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider border transition-all cursor-pointer ${
                    enrollmentTypeFilter === 'registered_gborges'
                      ? 'bg-emerald-500 text-zinc-950 border-emerald-400 shadow-sm'
                      : 'bg-emerald-500/10 text-emerald-500 dark:text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/20'
                  }`}
                >
                  Aluno Gborges ({stats.registeredGborgesCount})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEnrollmentTypeFilter('registered_insanos');
                    setStatusFilter('Todos');
                    setTeacherFilter('Todos');
                  }}
                  className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider border transition-all cursor-pointer ${
                    enrollmentTypeFilter === 'registered_insanos'
                      ? 'bg-zinc-100 text-zinc-950 border-white shadow-sm'
                      : 'bg-zinc-200/15 text-zinc-700 dark:text-zinc-200 border-zinc-400/40 hover:bg-zinc-200/25'
                  }`}
                >
                  Aluno Insanos ({stats.registeredInsanosCount})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEnrollmentTypeFilter('registered_mellodias');
                    setStatusFilter('Todos');
                    setTeacherFilter('Todos');
                  }}
                  className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider border transition-all cursor-pointer ${
                    enrollmentTypeFilter === 'registered_mellodias'
                      ? 'bg-cyan-500 text-zinc-950 border-cyan-400 shadow-sm'
                      : 'bg-cyan-500/10 text-cyan-600 dark:text-cyan-300 border-cyan-500/30 hover:bg-cyan-500/20'
                  }`}
                >
                  Aluno Mellodias ({stats.registeredMellodiasCount})
                </button>
                {(searchQuery || enrollmentTypeFilter !== 'all' || instrumentFilter !== 'Todos' || statusFilter !== 'Todos' || modalityFilter !== 'Todos' || levelFilter !== 'Todos' || teacherFilter !== 'Todos') && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery("");
                      setEnrollmentTypeFilter('all');
                      setInstrumentFilter("Todos");
                      setStatusFilter("Todos");
                      setModalityFilter("Todos");
                      setLevelFilter("Todos");
                      setTeacherFilter("Todos");
                    }}
                    className="px-3 py-2 rounded-xl text-[11px] font-bold uppercase tracking-wider border border-amber-500/30 bg-amber-500/10 text-amber-500 hover:bg-amber-500/20 transition-all cursor-pointer"
                  >
                    Limpar Filtros
                  </button>
                )}
              </div>
            )}

            {/* Robust Directory Filters */}
            <div className="grid grid-cols-2 md:grid-cols-5 gap-3 bg-zinc-50 dark:bg-zinc-800/40 p-4 rounded-2xl border border-zinc-100 dark:border-zinc-800/80">
              <div>
                <label className="text-[9px] uppercase font-black text-zinc-400 block mb-1">Curso / Instrumento</label>
                <select
                  value={instrumentFilter}
                  onChange={(e) => setInstrumentFilter(e.target.value)}
                  className="w-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs p-2.5 outline-none font-medium"
                >
                  <option value="Todos">Todos Cursos</option>
                  {availableCourseFilterOptions.map((course) => (
                    <option key={course} value={course}>{course}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-[9px] uppercase font-black text-zinc-400 block mb-1">Status Matrícula</label>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="w-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs p-2.5 outline-none font-medium"
                >
                  <option value="Todos">Todos Status</option>
                  <option value="Ativa">Ativa (Matriculado)</option>
                  <option value="Pausada">Pausada</option>
                  <option value="Encerrada">Encerrada</option>
                  {isAdmin && <option value="Não Matriculado">Não Matriculado (Somente Cadastro)</option>}
                </select>
              </div>

              <div>
                <label className="text-[9px] uppercase font-black text-zinc-400 block mb-1">Modalidade</label>
                <select
                  value={modalityFilter}
                  onChange={(e) => setModalityFilter(e.target.value)}
                  className="w-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs p-2.5 outline-none font-medium"
                >
                  <option value="Todos">Todas Modalidades</option>
                  <option value="Online">Online</option>
                  <option value="Presencial">Presencial</option>
                </select>
              </div>

              <div>
                <label className="text-[9px] uppercase font-black text-zinc-400 block mb-1">Nível de Estudo</label>
                <select
                  value={levelFilter}
                  onChange={(e) => setLevelFilter(e.target.value)}
                  className="w-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs p-2.5 outline-none font-medium"
                >
                  <option value="Todos">Todos Níveis</option>
                  <option value="Iniciante">Iniciante</option>
                  <option value="Intermediário">Intermediário</option>
                  <option value="Avançado">Avançado</option>
                </select>
              </div>

              {isAdmin && (
                <div>
                  <label className="text-[9px] uppercase font-black text-[#3b82f6] block mb-1">Professor</label>
                  <select
                    value={teacherFilter}
                    onChange={(e) => setTeacherFilter(e.target.value)}
                    className="w-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-[#3b82f6]/35 rounded-xl text-xs p-2.5 outline-none font-medium text-[#3b82f6]"
                  >
                    <option value="Todos">Todos Professores</option>
                    {registeredTeachers.map((tc: string) => (
                      <option key={tc} value={tc}>{tc}</option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {isAdmin && crossAreaMatches.length > 0 && (
              <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-4 space-y-2">
                <div className="flex items-center gap-2 text-amber-500 text-xs font-black uppercase tracking-wider">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>Cadastro encontrado em outra área do aplicativo ({crossAreaMatches.length})</span>
                </div>
                <div className="space-y-1.5">
                  {crossAreaMatches.map((m) => (
                    <div
                      key={m.id}
                      className="flex flex-wrap items-center justify-between gap-2 bg-white/70 dark:bg-zinc-900/80 border border-amber-500/20 rounded-xl px-3 py-2 text-xs"
                    >
                      <div>
                        <span className="font-black text-zinc-900 dark:text-zinc-100">{m.name}</span>
                        {m.email && <span className="text-zinc-500 dark:text-zinc-400 ml-2 font-mono text-[11px]">{m.email}</span>}
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">{m.detail}</p>
                      </div>
                      <span className="text-[10px] font-black uppercase px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/25">
                        {m.area}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Students Table */}
            <div className="overflow-x-auto rounded-2xl border border-zinc-200 dark:border-zinc-800">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-zinc-50 dark:bg-zinc-800/50 border-b border-zinc-200 dark:border-zinc-800 text-[10px] uppercase font-black tracking-wider text-zinc-400">
                    <th className="py-3 px-4">Aluno</th>
                    <th className="py-3 px-4">Cursos / Instrumentos</th>
                    <th className="py-3 px-4">Professor</th>
                    <th className="py-3 px-4">{isAdmin ? "Val. Matrícula" : "Minha Parte (40%)"}</th>
                    <th className="py-3 px-4">Mensalidade</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Modalidade</th>
                    <th className="py-3 px-4 text-center">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800/80 text-xs">
                  {filteredStudents.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-10 px-4 text-center">
                        <div className="max-w-md mx-auto space-y-3">
                          <p className="text-zinc-400 font-bold">
                            Nenhum aluno encontrado correspondente aos filtros.
                          </p>
                          {isAdmin && (
                            <div className="space-y-2.5">
                              <p className="text-[11px] text-zinc-500 leading-relaxed">
                                Se a aluna se cadastrou pelo link compartilhado antes desta atualização, publique/compartilhe o app atualizado e peça para ela abrir o link novamente — ou pré-cadastre o e-mail dela agora para aparecer imediatamente aqui:
                              </p>
                              <div className="flex flex-wrap items-center justify-center gap-2">
                                {onRefreshUsers && (
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    onClick={() => onRefreshUsers()}
                                    disabled={isRefreshingUsers}
                                    className="rounded-xl text-[11px] font-bold gap-1.5"
                                  >
                                    <RefreshCw className={`h-3.5 w-3.5 ${isRefreshingUsers ? "animate-spin" : ""}`} />
                                    Atualizar do Servidor
                                  </Button>
                                )}
                                <Button
                                  type="button"
                                  size="sm"
                                  onClick={() =>
                                    handleOpenQuickPreRegister(
                                      searchQuery.includes("@") ? searchQuery.trim().toLowerCase() : ""
                                    )
                                  }
                                  className="rounded-xl text-[11px] font-black uppercase bg-amber-500 hover:bg-amber-600 text-zinc-950 gap-1.5"
                                >
                                  <UserPlus className="h-3.5 w-3.5" />
                                  Pré-cadastrar E-mail Agora
                                </Button>
                              </div>
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filteredStudents.map((student) => {
                      const enrolled = isStudentEnrolled(student);
                      const effectiveStatus = getStudentEnrollmentLabel(student);
                      const regBadge = !enrolled ? getImoRegisteredBadgeInfo(student) : null;
                      return (
                        <tr 
                          key={student.id || student.uid}
                          className="hover:bg-zinc-50 dark:hover:bg-zinc-800/10 cursor-pointer"
                          onClick={() => {
                            setSelectedStudent(student);
                            setSheetTab('profile');
                          }}
                        >
                          <td className="py-3 px-4 flex items-center gap-3">
                            <div className="h-9 w-9 rounded-xl bg-zinc-800 overflow-hidden shrink-0 border border-zinc-700/50">
                              <img 
                                src={student.photoUrl || `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(student.name || 'A')}`} 
                                alt={student.name}
                                className="w-full h-full object-cover shrink-0"
                                referrerPolicy="no-referrer"
                              />
                            </div>
                            <div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <p className="font-extrabold text-zinc-800 dark:text-zinc-100">{student.name || "Sem Nome"}</p>
                                <span
                                  className={`text-[9px] font-black uppercase px-1.5 py-0.5 rounded-md border ${
                                    enrolled
                                      ? "bg-emerald-500/15 text-emerald-500 border-emerald-500/25"
                                      : regBadge!.badgeClass
                                  }`}
                                >
                                  {enrolled ? "Matriculado IMO" : regBadge!.shortLabel}
                                </span>
                              </div>
                              <p className="text-[10px] text-zinc-400 mt-0.5">{student.email}</p>
                            </div>
                          </td>
                          <td className="py-3 px-4 font-bold text-zinc-700 dark:text-zinc-300">
                            {enrolled ? (
                              <div className="flex flex-wrap gap-1 max-w-[220px]">
                                {parseCoursesList(student.courses, student.instrument, "Violão").map((course) => (
                                  <span
                                    key={course}
                                    className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-500/10 text-amber-600 dark:text-amber-300 border border-amber-500/20"
                                  >
                                    {course}
                                  </span>
                                ))}
                              </div>
                            ) : "—"}
                          </td>
                          <td className="py-3 px-4 text-zinc-400">
                            {enrolled ? (student.teacher || "Prof. Ronan Barbosa") : "Não atribuído"}
                          </td>
                          <td className="py-3 px-4 font-black text-zinc-800 dark:text-zinc-100">
                            {enrolled ? (
                              <>R$ {(isAdmin ? (Number(student.tuitionValue) || 150) : ((Number(student.tuitionValue) || 150) * 0.40)).toLocaleString('pt-BR')}</>
                            ) : (
                              <span className="text-[11px] font-semibold text-zinc-500">—</span>
                            )}
                          </td>
                          <td className="py-3 px-4" onClick={(e) => e.stopPropagation()}>
                            {!enrolled ? (
                              isAdmin ? (
                                <select
                                  value={regBadge!.origin}
                                  onChange={(e) =>
                                    handleUpdateImoRegisteredOrigin(
                                      student,
                                      e.target.value as ImoRegisteredOrigin
                                    )
                                  }
                                  title="Diferenciar este cadastro somente no IMO (Gborges, Insanos, Mellodias ou Somente Cadastro)"
                                  className={`text-[10px] font-black uppercase rounded-lg px-2 py-1 border outline-none cursor-pointer ${regBadge!.selectClass}`}
                                >
                                  <option value="standard" className="bg-white dark:bg-zinc-900 text-zinc-500 dark:text-zinc-300 font-bold">
                                    Não Pagante (Somente Cadastro)
                                  </option>
                                  <option value="gborges" className="bg-white dark:bg-zinc-900 text-emerald-600 dark:text-emerald-400 font-bold">
                                    Aluno Gborges
                                  </option>
                                  <option value="insanos" className="bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-100 font-bold">
                                    Aluno Insanos
                                  </option>
                                  <option value="mellodias" className="bg-white dark:bg-zinc-900 text-cyan-600 dark:text-cyan-300 font-bold">
                                    Aluno Mellodias
                                  </option>
                                </select>
                              ) : (
                                <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider border ${regBadge!.badgeClass}`}>
                                  {regBadge!.pillLabel}
                                </span>
                              )
                            ) : isAdmin ? (
                              <select
                                value={student.monthlyPaymentStatus || 'pending'}
                                onChange={async (e) => {
                                  const newStatus = e.target.value as 'paid' | 'pending' | 'overdue';
                                  try {
                                    await updateDoc(doc(db, "users", student.id || student.uid), {
                                      monthlyPaymentStatus: newStatus,
                                      updatedAt: new Date().toISOString()
                                    });
                                    toast.success(`Mensalidade de ${student.name} alterada para ${newStatus === 'paid' ? 'PAGA 🟢' : (newStatus === 'overdue' ? 'EM ATRASO 🔴' : 'NÃO PAGA 🟡')}`);
                                  } catch {
                                    toast.error("Erro ao atualizar status da mensalidade.");
                                  }
                                }}
                                className={`text-[10px] font-black uppercase rounded-lg px-2 py-1 border outline-none cursor-pointer ${
                                  student.monthlyPaymentStatus === 'paid'
                                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                                    : student.monthlyPaymentStatus === 'overdue'
                                    ? 'bg-red-500/15 text-red-600 dark:text-red-400 border-red-500/30'
                                    : 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30'
                                }`}
                              >
                                <option value="paid" className="bg-white dark:bg-zinc-900 text-emerald-600">🟢 PAGA</option>
                                <option value="pending" className="bg-white dark:bg-zinc-900 text-amber-600">🟡 NÃO PAGA (Pendente)</option>
                                <option value="overdue" className="bg-white dark:bg-zinc-900 text-red-600">🔴 NÃO PAGA (Atrasada)</option>
                              </select>
                            ) : (
                              <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                                student.monthlyPaymentStatus === 'paid'
                                  ? 'bg-emerald-500/15 text-emerald-500 border border-emerald-500/20'
                                  : student.monthlyPaymentStatus === 'overdue'
                                  ? 'bg-red-500/15 text-red-500 border border-red-500/20'
                                  : 'bg-amber-500/15 text-amber-500 border border-amber-500/20'
                              }`}>
                                {student.monthlyPaymentStatus === 'paid' ? '🟢 Paga' : (student.monthlyPaymentStatus === 'overdue' ? '🔴 Atrasada' : '🟡 Não Paga')}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                              !enrolled
                                ? `${regBadge!.badgeClass} border`
                                : effectiveStatus === 'Pausada' 
                                ? 'bg-amber-500/15 text-amber-500 border border-amber-500/20' 
                                : effectiveStatus === 'Encerrada'
                                ? 'bg-zinc-500/15 text-zinc-400 border border-zinc-500/10'
                                : 'bg-emerald-500/15 text-emerald-500 border border-emerald-500/20'
                            }`}>
                              {!enrolled ? regBadge!.shortLabel : effectiveStatus}
                            </span>
                          </td>
                          <td className="py-3 px-4 font-semibold">
                            {enrolled ? (student.modality || "Online") : "—"}
                          </td>
                          <td className="py-3 px-4 text-center" onClick={(e) => e.stopPropagation()}>
                            <div className="flex items-center justify-center gap-2">
                              {isAdmin && !enrolled && (
                                <Button
                                  size="sm"
                                  onClick={() => handleOpenEditModal(student, true)}
                                  className="h-8 px-2.5 bg-emerald-500 hover:bg-emerald-600 text-zinc-950 font-black text-[10px] uppercase rounded-lg gap-1"
                                  title="Matricular este usuário cadastrado na IMO"
                                >
                                  <UserPlus className="h-3.5 w-3.5" />
                                  Matricular
                                </Button>
                              )}
                              {isAdmin && (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => handleOpenEditModal(student)}
                                  className="h-8 w-8 p-0 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-amber-500"
                                  title="Editar Cadastro"
                                >
                                  <Edit2 className="h-3.5 w-3.5" />
                                </Button>
                              )}
                              {isAdmin && (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => handleRequestDeleteStudent(student)}
                                  className="h-8 px-2 transition-all rounded-lg hover:bg-red-500/15 text-red-500 font-bold text-[10px] uppercase flex items-center gap-1"
                                  title="Excluir cadastro do aluno"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  <span className="hidden sm:inline">Excluir</span>
                                </Button>
                              )}
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => {
                                  setSelectedStudent(student);
                                  setSheetTab('profile');
                                }}
                                className="h-8 w-8 p-0 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-blue-500"
                                title="Ficha Completa"
                              >
                                <ChevronRight className="h-4 w-4" />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        /* Statistics View */
        <div className="bg-white dark:bg-zinc-900 p-6 rounded-3xl border border-zinc-200 dark:border-zinc-800 space-y-8">
          <div>
            <h3 className="text-xl font-black uppercase tracking-tight">Relatórios Pedagógicos & Financeiros</h3>
            <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">Estatísticas gerais em tempo real do Instituto Musical Online.</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            
            {/* Left: Alunos por Instrumento Gauges */}
            <div className="bg-zinc-50 dark:bg-zinc-850/30 p-6 rounded-2xl border border-zinc-150 dark:border-zinc-800">
              <h4 className="text-xs font-black uppercase tracking-widest text-[#9D00FF] mb-4">ALUNOS POR INSTRUMENTO</h4>
              <div className="space-y-4">
                {Object.keys(stats.instrumentsDistribution).length === 0 ? (
                  <p className="text-xs text-zinc-400 italic">Preencha matérias nos alunos para computar gráficos.</p>
                ) : (
                  Object.keys(stats.instrumentsDistribution).map(inst => {
                    const count = stats.instrumentsDistribution[inst];
                    const percentage = Math.round((count / Math.max(stats.total, 1)) * 100);
                    return (
                      <div key={inst} className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-extrabold text-zinc-700 dark:text-zinc-300">{inst}</span>
                          <span className="font-black text-zinc-500">{count} {count === 1 ? 'aluno' : 'alunos'} ({percentage}%)</span>
                        </div>
                        <div className="w-full h-2 bg-zinc-200 dark:bg-zinc-800 rounded-full overflow-hidden">
                          <div 
                            className="bg-amber-500 h-full rounded-full transition-all duration-505"
                            style={{ width: `${percentage}%` }}
                          />
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Right: Metas Financeiras e Frequência */}
            <div className="space-y-6">
              
              <div className="bg-zinc-50 dark:bg-zinc-850/30 p-6 rounded-2xl border border-zinc-150 dark:border-zinc-800">
                <h4 className="text-xs font-black uppercase tracking-widest text-emerald-500 mb-2">
                  {isAdmin ? "RECEITA DE MATRÍCULAS GERAIS" : "MEU REPASSE ESTIMADO (40%)"}
                </h4>
                <div className="flex items-baseline gap-2">
                  <h3 className="text-3xl font-black text-emerald-500">
                    R$ {(isAdmin ? stats.totalRevenue : (stats.totalRevenue * 0.40)).toLocaleString('pt-BR')}
                  </h3>
                  <span className="text-xs text-zinc-400">/mês recorrente</span>
                </div>
                <p className="text-xs text-zinc-400 mt-2">
                  {isAdmin 
                    ? "Rendimento calculado sobre contratos de mensalidades ativas (Status Ativa)." 
                    : "Sua porcentagem de 40% calculada sobre as mensalidades dos seus alunos ativos."}
                </p>
                
                {/* Visual indicator bar */}
                <div className="w-full h-1.5 bg-zinc-200 dark:bg-zinc-800 rounded-full overflow-hidden mt-4">
                  <div className="bg-emerald-500 h-full rounded-full" style={{ width: '85%' }} />
                </div>
              </div>

              <div className="bg-zinc-50 dark:bg-zinc-850/30 p-6 rounded-2xl border border-zinc-150 dark:border-zinc-800">
                <h4 className="text-xs font-black uppercase tracking-widest text-[#00FFFF] mb-2">FREQUÊNCIA MÉDIA DE AULAS</h4>
                <div className="flex items-baseline gap-2">
                  <h3 className="text-3xl font-black text-[#00FFFF]">{stats.averageAttendance}%</h3>
                  <span className="text-xs text-zinc-400">Presença global</span>
                </div>
                <p className="text-xs text-zinc-400 mt-2">
                  Média de assiduidade de todos os matriculados em relação às reposições e faltas.
                </p>
              </div>

            </div>
          </div>

          {/* Timeline de evolução */}
          <div className="bg-zinc-50 dark:bg-zinc-850/30 p-6 rounded-2xl border border-zinc-150 dark:border-zinc-800">
            <h4 className="text-xs font-black uppercase tracking-widest text-amber-500 mb-4">CRONOLOGIA DE CRESCIMENTO (12 MESES)</h4>
            <div className="flex justify-between items-end gap-1.5 h-36 pt-4 text-[9px] uppercase font-bold text-zinc-400">
              <div className="flex flex-col items-center flex-1 gap-2">
                <div className="w-full bg-amber-500/10 dark:bg-amber-500/5 hover:bg-amber-500/30 border border-amber-500/20 h-8 rounded-t-lg transition-all" />
                <span>Jul/25</span>
              </div>
              <div className="flex flex-col items-center flex-1 gap-2">
                <div className="w-full bg-amber-500/10 dark:bg-amber-500/5 hover:bg-amber-500/30 border border-amber-500/20 h-10 rounded-t-lg transition-all" />
                <span>Ago/25</span>
              </div>
              <div className="flex flex-col items-center flex-1 gap-2">
                <div className="w-full bg-amber-500/10 dark:bg-amber-500/5 hover:bg-amber-500/30 border border-amber-500/20 h-14 rounded-t-lg transition-all" />
                <span>Set/25</span>
              </div>
              <div className="flex flex-col items-center flex-1 gap-2">
                <div className="w-full bg-amber-500/10 dark:bg-amber-500/5 hover:bg-amber-500/30 border border-amber-500/20 h-16 rounded-t-lg transition-all" />
                <span>Out/25</span>
              </div>
              <div className="flex flex-col items-center flex-1 gap-2">
                <div className="w-full bg-amber-500/10 dark:bg-amber-500/5 hover:bg-amber-500/30 border border-amber-500/20 h-20 rounded-t-lg transition-all" />
                <span>Nov/25</span>
              </div>
              <div className="flex flex-col items-center flex-1 gap-2">
                <div className="w-full bg-amber-500/10 dark:bg-amber-500/5 hover:bg-amber-500/30 border border-amber-500/20 h-24 rounded-t-lg transition-all" />
                <span>Dez/25</span>
              </div>
              <div className="flex flex-col items-center flex-1 gap-2">
                <div className="w-full bg-amber-500/15 dark:bg-amber-500/10 hover:bg-amber-500/40 border border-amber-500/25 h-28 rounded-t-lg transition-all border-dashed" />
                <span>Jan/26</span>
              </div>
              <div className="flex flex-col items-center flex-1 gap-2">
                <div className="w-full bg-amber-500/20 dark:bg-amber-500/15 hover:bg-amber-500/40 border border-amber-500/30 h-32 rounded-t-lg transition-all" />
                <span>Fev/26</span>
              </div>
              <div className="flex flex-col items-center flex-1 gap-2">
                <div className="w-full bg-amber-500/20 dark:bg-amber-500/15 hover:bg-amber-500/40 border border-amber-500/30 h-32 rounded-t-lg transition-all" />
                <span>Mar/26</span>
              </div>
              <div className="flex flex-col items-center flex-1 gap-2">
                <div className="w-full bg-amber-500/25 dark:bg-amber-500/20 hover:bg-amber-500/55 border border-amber-500/40 h-36 rounded-t-lg transition-all shadow-md" />
                <span>Jun/26</span>
              </div>
            </div>
            <p className="text-[10px] text-zinc-500 mt-4 leading-relaxed">
              * Atendimento e cadastros crescentes medidos progressivamente durante os últimos períodos. Dados consolidados em tempo real no cloud banco.
            </p>
          </div>
        </div>
      )}

      {/* STUDENT FULL SHEET (FICHA COMPLETA) MODAL */}
      {selectedStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-fade-in overflow-y-auto">
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl w-full max-w-4xl max-h-[92vh] overflow-hidden flex flex-col shadow-2xl">
            
            {/* Modal Header */}
            <div className="p-6 bg-gradient-to-r from-zinc-900 to-zinc-950 text-white flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-zinc-800">
              <div className="flex items-center gap-4">
                <div className="h-16 w-16 rounded-2xl overflow-hidden ring-2 ring-amber-500/30 bg-zinc-800 shrink-0">
                  <img 
                    src={selectedStudent.photoUrl || `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(selectedStudent.name || 'A')}`} 
                    alt={selectedStudent.name}
                    className="w-full h-full object-cover shrink-0"
                    referrerPolicy="no-referrer"
                  />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className={`text-[9px] uppercase font-black tracking-widest px-2 py-0.5 rounded-full ${
                      isStudentEnrolled(selectedStudent)
                        ? "bg-amber-500 text-white"
                        : getImoRegisteredBadgeInfo(selectedStudent).sheetPillClass
                    }`}>
                      {isStudentEnrolled(selectedStudent)
                        ? "MATRÍCULA IMO"
                        : getImoRegisteredBadgeInfo(selectedStudent).sheetHeaderLabel}
                    </span>
                    <span className="text-[9px] uppercase font-bold tracking-widest bg-zinc-800 text-zinc-300 px-2 py-0.5 rounded-full">
                      {selectedStudent.level || "Iniciante"}
                    </span>
                  </div>
                  <h3 className="text-xl font-black mt-1 uppercase text-zinc-50">{selectedStudent.name || "Sem Nome"}</h3>
                  <p className="text-xs text-zinc-400 mt-0.5 flex items-center gap-1.5">
                    <Mail className="h-3 w-3" /> {selectedStudent.email}
                  </p>
                </div>
              </div>

              {/* Badges / Controls */}
              <div className="flex items-center gap-2 self-end md:self-center">
                <span className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider ${
                  !isStudentEnrolled(selectedStudent)
                    ? getImoRegisteredBadgeInfo(selectedStudent).sheetPillClass
                    : selectedStudent.enrollmentStatus === 'Pausada' 
                    ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30' 
                    : selectedStudent.enrollmentStatus === 'Encerrada'
                    ? 'bg-zinc-500/20 text-zinc-400 border border-zinc-500/10'
                    : 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                }`}>
                  ST: {!isStudentEnrolled(selectedStudent) ? getImoRegisteredBadgeInfo(selectedStudent).shortLabel : getStudentEnrollmentLabel(selectedStudent)}
                </span>

                {onOpenChat && (
                  <Button
                    onClick={() => {
                      const sId = selectedStudent.id || selectedStudent.uid;
                      setSelectedStudent(null);
                      onOpenChat(sId);
                    }}
                    className="bg-purple-600 hover:bg-purple-700 text-white rounded-xl h-9 text-xs font-bold px-3 shrink-0 flex items-center gap-1.5 shadow"
                    title="Abrir sala de bate-papo com este aluno"
                  >
                    <MessageSquare className="h-3.5 w-3.5" />
                    <span>Bate-papo</span>
                  </Button>
                )}

                {isAdmin && (
                  <Button
                    onClick={() => {
                      handleOpenEditModal(selectedStudent);
                    }}
                    className="bg-amber-500 text-white hover:bg-amber-600 rounded-xl h-9 text-xs font-bold px-3 shrink-0"
                  >
                    <Edit2 className="h-3.5 w-3.5" />
                    Editar Dados
                  </Button>
                )}

                {isAdmin && (
                  <Button
                    onClick={() => handleRequestDeleteStudent(selectedStudent)}
                    className="rounded-xl h-9 text-xs font-bold px-3 shrink-0 transition-all border bg-red-500/15 hover:bg-red-600 hover:text-white text-red-500 dark:text-red-400 border-red-500/30 flex items-center gap-1.5"
                    title="Excluir cadastro do aluno permanentemente"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Excluir Cadastro</span>
                  </Button>
                )}
                
                <Button 
                  onClick={() => setSelectedStudent(null)}
                  className="bg-zinc-800 text-zinc-400 hover:bg-zinc-700 hover:text-white rounded-xl h-9 w-9 p-0 shadow"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            </div>

            {/* Sub-navigation tabs inside sheet */}
            <div className="flex border-b border-zinc-200 dark:border-zinc-800 text-xs font-extrabold uppercase tracking-wider bg-zinc-50 dark:bg-zinc-950 overflow-x-auto">
              <button
                onClick={() => setSheetTab('profile')}
                className={`py-3.5 px-6 border-b-2 text-center flex items-center gap-1.5 shrink-0 transition-all ${
                  sheetTab === 'profile'
                    ? 'border-amber-500 text-amber-500 bg-white dark:bg-zinc-900 font-black'
                    : 'border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                }`}
              >
                <FileText className="h-4 w-4" />
                Ficha Geral
              </button>
              <button
                onClick={() => setSheetTab('attendance')}
                className={`py-3.5 px-6 border-b-2 text-center flex items-center gap-1.5 shrink-0 transition-all ${
                  sheetTab === 'attendance'
                    ? 'border-amber-500 text-amber-500 bg-white dark:bg-zinc-900 font-black'
                    : 'border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                }`}
              >
                <Calendar className="h-4 w-4" />
                Frequência ({getStudentAttendanceMetrics(selectedStudent).percent}%)
              </button>
              {isAdmin && (
                <button
                  onClick={() => setSheetTab('financial')}
                  className={`py-3.5 px-6 border-b-2 text-center flex items-center gap-1.5 shrink-0 transition-all ${
                    sheetTab === 'financial'
                      ? 'border-amber-500 text-amber-500 bg-white dark:bg-zinc-900 font-black'
                      : 'border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                  }`}
                >
                  <DollarSign className="h-4 w-4" />
                  Financeiro
                </button>
              )}
              <button
                onClick={() => setSheetTab('books')}
                className={`py-3.5 px-6 border-b-2 text-center flex items-center gap-1.5 shrink-0 transition-all ${
                  sheetTab === 'books'
                    ? 'border-amber-500 text-amber-500 bg-white dark:bg-zinc-900 font-black'
                    : 'border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                }`}
              >
                <BookOpen className="h-4 w-4" />
                Apostilas ({(selectedStudent.purchasedBooks || []).length})
              </button>
              <button
                onClick={() => setSheetTab('schedule')}
                className={`py-3.5 px-6 border-b-2 text-center flex items-center gap-1.5 shrink-0 transition-all ${
                  sheetTab === 'schedule'
                    ? 'border-amber-500 text-amber-500 bg-white dark:bg-zinc-900 font-black'
                    : 'border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                }`}
              >
                <Calendar className="h-4 w-4 text-purple-500" />
                Cronograma de Estudos
              </button>
            </div>

            {/* Scrollable Modal Content */}
            <div className="flex-1 overflow-y-auto p-6 bg-zinc-50 dark:bg-zinc-900/40">
              
              {/* TAB 1: PROFILE GENERAL (DADOS PESSOAIS + ACADEMICOS) */}
              {sheetTab === 'profile' && (
                <div className="space-y-6">
                  
                  {/* Grid 2 Columns */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    
                    {/* Column 1: Dados Pessoais */}
                    <div className="bg-white dark:bg-zinc-900 p-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 space-y-4">
                      <h4 className="text-xs font-black uppercase tracking-widest text-[#9D00FF] border-b border-zinc-100 dark:border-zinc-800 pb-2">
                        DADOS PESSOAIS
                      </h4>

                      <div className="grid grid-cols-2 gap-4 text-xs">
                        <div>
                          <p className="text-zinc-400 uppercase text-[9px] font-black">Data de Nascimento</p>
                          <p className="font-extrabold text-zinc-800 dark:text-zinc-100 mt-0.5">
                            {selectedStudent.birthDate ? formatDate(selectedStudent.birthDate) : "Não informada"}
                          </p>
                        </div>
                        <div>
                          <p className="text-zinc-400 uppercase text-[9px] font-black">Idade calculada</p>
                          <p className="font-extrabold text-zinc-800 dark:text-zinc-100 mt-0.5">
                            {calculateAge(selectedStudent.birthDate)}
                          </p>
                        </div>
                        <div className="col-span-2">
                          <p className="text-zinc-400 uppercase text-[9px] font-black">CPF</p>
                          <p className="font-mono text-zinc-800 dark:text-zinc-100 mt-0.5">
                            {selectedStudent.cpf || "Pendente"}
                          </p>
                        </div>
                        <div>
                          <p className="text-zinc-400 uppercase text-[9px] font-black">Telefone</p>
                          <p className="font-extrabold text-zinc-800 dark:text-zinc-100 mt-0.5 flex items-center gap-1">
                            <Phone className="h-3 w-3 text-zinc-400 shrink-0" /> {selectedStudent.phone || "N/A"}
                          </p>
                        </div>
                        <div>
                          <p className="text-zinc-400 uppercase text-[9px] font-black">WhatsApp</p>
                          <p className="font-extrabold text-zinc-800 dark:text-zinc-100 mt-0.5 flex items-center gap-1">
                            <Phone className="h-3 w-3 text-green-500 shrink-0" /> {selectedStudent.whatsapp || "N/A"}
                          </p>
                        </div>
                        <div className="col-span-2">
                          <p className="text-zinc-400 uppercase text-[9px] font-black">Endereço de Residência</p>
                          <p className="font-extrabold text-zinc-800 dark:text-zinc-100 mt-0.5 leading-relaxed flex items-start gap-1">
                            <MapPin className="h-3.5 w-3.5 text-zinc-400 shrink-0 mt-0.5" /> 
                            <span>{selectedStudent.address || "Não informado"}</span>
                          </p>
                        </div>
                        {selectedStudent.guardianName && (
                          <div className="col-span-2 bg-zinc-50 dark:bg-zinc-800/50 p-2.5 rounded-xl border border-zinc-100 dark:border-zinc-800">
                            <p className="text-zinc-400 uppercase text-[9px] font-black">Nome do Responsável Legal</p>
                            <p className="font-extrabold text-zinc-800 dark:text-zinc-100 mt-0.5">
                              {selectedStudent.guardianName}
                            </p>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Column 2: Dados Acadêmicos */}
                    <div className="bg-white dark:bg-zinc-900 p-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 space-y-4">
                      <h4 className="text-xs font-black uppercase tracking-widest text-amber-500 border-b border-zinc-100 dark:border-zinc-800 pb-2">
                        DADOS ACADÊMICOS
                      </h4>

                      <div className="grid grid-cols-2 gap-4 text-xs">
                        <div>
                          <p className="text-zinc-400 uppercase text-[9px] font-black">Cursos / Instrumentos Estudados</p>
                          <div className="flex flex-wrap gap-1.5 mt-1">
                            {parseCoursesList(selectedStudent.courses, selectedStudent.instrument, "Violão").map((course) => (
                              <span
                                key={course}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-black bg-amber-500/15 text-amber-500 border border-amber-500/25"
                              >
                                <Clock className="h-3 w-3 shrink-0" />
                                {course}
                              </span>
                            ))}
                          </div>
                        </div>
                        <div>
                          <p className="text-zinc-400 uppercase text-[9px] font-black">Professor Técnico</p>
                          {isAdmin ? (
                            <select
                              value={selectedStudent.teacher || "Prof. Ronan Barbosa"}
                              onChange={async (e) => {
                                const newTeacherName = e.target.value;
                                try {
                                  const docId = selectedStudent.id || selectedStudent.uid;
                                  if (!docId) {
                                    toast.error("Identificador do aluno não encontrado.");
                                    return;
                                  }
                                  const foundT = usersList.find(u => {
                                    if (u.role !== "teacher" && u.role !== "admin") return false;
                                    const dbName = (u.name || "").trim().toLowerCase();
                                    const sName = newTeacherName.trim().toLowerCase();
                                    return dbName === sName || dbName.includes(sName) || sName.includes(dbName);
                                  });
                                  const tId = foundT ? (foundT.uid || foundT.id) : "imo-teacher-default";

                                  await updateDoc(doc(db, "users", docId), {
                                    teacher: newTeacherName,
                                    teacherId: tId
                                  });
                                  setSelectedStudent(prev => prev ? { ...prev, teacher: newTeacherName, teacherId: tId } : null);
                                  toast.success(`Professor alterado para ${newTeacherName} com sucesso!`);
                                } catch (err) {
                                  console.error("Erro ao alterar professor:", err);
                                  toast.error("Erro ao salvar alteração de professor.");
                                }
                              }}
                              className="bg-zinc-100 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-750 rounded-lg px-2 py-1 text-[11px] font-black text-[#3b82f6] max-w-full focus:ring-1 focus:ring-amber-500 outline-none w-full mt-0.5 cursor-pointer"
                            >
                              {registeredTeachers.map((tc: string) => (
                                <option key={tc} value={tc} className="bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-100 font-bold">
                                  {tc}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <p className="font-extrabold text-[#3b82f6] mt-1.5 text-xs">
                              {selectedStudent.teacher || "Prof. Ronan Barbosa"}
                            </p>
                          )}
                        </div>
                        <div className="col-span-2">
                          <p className="text-zinc-400 uppercase text-[9px] font-black">Curso Contratado</p>
                          <p className="font-extrabold text-zinc-800 dark:text-zinc-100 mt-0.5">
                            {selectedStudent.contractedCourse || "Curso de Formação Prática"}
                          </p>
                        </div>
                        <div>
                          <p className="text-zinc-400 uppercase text-[9px] font-black">Início Matriculado</p>
                          <p className="font-extrabold text-zinc-800 dark:text-zinc-100 mt-0.5">
                            {formatDate(selectedStudent.enrollmentDate || selectedStudent.createdAt)}
                          </p>
                        </div>
                        <div>
                          <p className="text-zinc-400 uppercase text-[9px] font-black">Modalidade de Aula</p>
                          <p className="font-extrabold text-zinc-800 dark:text-zinc-100 mt-0.5">
                            {selectedStudent.modality || "Online"}
                          </p>
                        </div>
                        <div className="col-span-2 bg-amber-500/5 p-3 rounded-xl border border-amber-500/10">
                          <p className="text-amber-500 uppercase text-[9px] font-black">Objetivos Pedagógicos</p>
                          <p className="text-zinc-700 dark:text-zinc-300 mt-1 italic leading-relaxed">
                            "{selectedStudent.learningObjectives || "Aprender as primeiras harmonias estruturais e teoria de intervalos."}"
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Observações Pedagógicas Adicionais */}
                  <div className="bg-white dark:bg-zinc-900 p-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 space-y-2">
                    <h4 className="text-xs font-black uppercase tracking-widest text-[#00FFFF]">
                      OBSERVAÇÕES PEDAGÓGICAS DO PROFESSOR (INTERNAS)
                    </h4>
                    <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed font-mono">
                      {selectedStudent.pedagogicalNotes || "Nenhuma observação interna arquivada para este aluno ainda."}
                    </p>
                  </div>
                </div>
              )}

              {/* TAB 2: ATTENDANCE CONTROL (PRESENÇA E AULAS) */}
              {sheetTab === 'attendance' && (() => {
                const metrics = getStudentAttendanceMetrics(selectedStudent);
                return (
                  <div className="space-y-6">
                    
                    {/* Policy Banner */}
                    <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-700 dark:text-amber-300 text-xs flex items-start gap-3">
                      <AlertCircle className="h-5 w-5 text-amber-500 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-extrabold text-amber-600 dark:text-amber-400 uppercase text-[10px] tracking-wider">
                          Política de Frequência e Repasse
                        </p>
                        <p className="mt-1 leading-relaxed">
                          <strong>Falta sem justificativa:</strong> O aluno perde o direito à aula e o repasse referente a essa aula é descontado do pagamento do professor. <strong>Falta com justificativa:</strong> Permite agendamento de reposição.
                        </p>
                      </div>
                    </div>

                    {/* Header KPI cards */}
                    <div className="grid grid-cols-2 md:grid-cols-6 gap-3 bg-white dark:bg-zinc-900 p-4 rounded-2xl border border-zinc-200 dark:border-zinc-800">
                      <div className="text-center md:border-r border-zinc-100 dark:border-zinc-800 p-2">
                        <p className="text-zinc-400 text-[10px] font-black uppercase">Frequência</p>
                        <h4 className="text-2xl font-black text-[#00FFFF] mt-1">{metrics.percent}%</h4>
                      </div>
                      <div className="text-center md:border-r border-zinc-100 dark:border-zinc-800 p-2">
                        <p className="text-emerald-500 text-[10px] font-black uppercase">Presenças 🟢</p>
                        <h4 className="text-2xl font-black text-emerald-500 mt-1">{metrics.presences}</h4>
                      </div>
                      <div className="text-center md:border-r border-zinc-100 dark:border-zinc-800 p-2">
                        <p className="text-red-500 text-[10px] font-black uppercase">Faltas Sem Justif. 🔴</p>
                        <h4 className="text-2xl font-black text-red-500 mt-1">{metrics.unjustifiedAbsences}</h4>
                        <p className="text-[9px] text-zinc-400">Aluno perde aula</p>
                      </div>
                      <div className="text-center md:border-r border-zinc-100 dark:border-zinc-800 p-2">
                        <p className="text-amber-500 text-[10px] font-black uppercase">Faltas Justif. 🟡</p>
                        <h4 className="text-2xl font-black text-amber-500 mt-1">{metrics.justifiedAbsences}</h4>
                        <p className="text-[9px] text-zinc-400">Direito a reposição</p>
                      </div>
                      <div className="text-center md:border-r border-zinc-100 dark:border-zinc-800 p-2">
                        <p className="text-orange-500 text-[10px] font-black uppercase">Falta Prof. 🟠</p>
                        <h4 className="text-2xl font-black text-orange-500 mt-1">{metrics.teacherAbsences}</h4>
                      </div>
                      <div className="text-center p-2">
                        <p className="text-blue-500 text-[10px] font-black uppercase">Reposições 🔵</p>
                        <h4 className="text-2xl font-black text-blue-500 mt-1">{metrics.repositions}</h4>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                      
                      {/* Left Block: Virtual Month Calendar (June 2026 default) */}
                      <div className="lg:col-span-2 bg-white dark:bg-zinc-900 p-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 space-y-4">
                        <div className="flex justify-between items-center border-b border-zinc-100 dark:border-zinc-800 pb-3">
                          <h4 className="text-xs font-black uppercase tracking-wider text-zinc-500 flex items-center gap-2">
                            <Calendar className="h-4 w-4 text-amber-500" />
                            Junho de 2026 (Calendário Acadêmico)
                          </h4>
                          <span className="text-[10px] font-extrabold uppercase bg-amber-500/10 text-amber-500 px-2.5 py-0.5 rounded-full">
                            Clique no Dia para Alternar Status
                          </span>
                        </div>

                        {/* Calendar Day Grid */}
                        <div className="grid grid-cols-7 gap-2 text-center text-xs">
                          {['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((d, index) => (
                            <span key={index} className="text-[10px] font-black text-zinc-400 py-1">{d}</span>
                          ))}
                          
                          {/* June 2026 starts on a Monday (index offset 1) */}
                          <div className="p-2" /> {/* Day offset empty block */}
                          
                          {calendarDays.map(({ day, dateStr }) => {
                            const status = selectedStudent.attendanceRecord?.[dateStr];
                            const presentation = getAttendanceCellPresentation(status);
                            let bgClass = "bg-zinc-50 dark:bg-zinc-800 text-zinc-600 hover:bg-zinc-100 hover:dark:bg-zinc-700";
                            const borderClass = "border-transparent";
                            
                            if (status === 'presenca') {
                              bgClass = "bg-emerald-500 text-white hover:bg-emerald-600 shadow-sm";
                            } else if (status === 'presenca+reposicao') {
                              bgClass = "bg-gradient-to-br from-emerald-500 to-sky-500 text-white hover:brightness-110 shadow-sm";
                            } else if (presentation.isDouble) {
                              bgClass = "bg-purple-600 text-white hover:bg-purple-500 shadow-sm";
                            } else if (status === 'falta' || status === 'falta_injustificada') {
                              bgClass = "bg-red-500 text-white hover:bg-red-600 shadow-sm";
                            } else if (status === 'falta_justificada') {
                              bgClass = "bg-amber-500 text-white hover:bg-amber-600 shadow-sm";
                            } else if (status === 'falta_professor') {
                              bgClass = "bg-orange-500 text-white hover:bg-orange-600 shadow-sm";
                            } else if (status === 'reposicao') {
                              bgClass = "bg-blue-500 text-white hover:bg-blue-600 shadow-sm";
                            }

                            return (
                              <div key={day} className="relative group">
                                <button
                                  type="button"
                                  title={status ? presentation.label : `Marcar aula em ${dateStr}`}
                                  onClick={() => {
                                    // Circular state rotation: null -> presenca -> presenca+reposicao -> falta_injustificada -> falta_justificada -> falta_professor -> reposicao -> null
                                    const nextStatus: AttendanceStatus | null = 
                                      !status ? 'presenca' :
                                      status === 'presenca' ? 'presenca+reposicao' :
                                      status === 'presenca+reposicao' ? 'falta_injustificada' :
                                      (status === 'falta' || status === 'falta_injustificada') ? 'falta_justificada' :
                                      status === 'falta_justificada' ? 'falta_professor' :
                                      status === 'falta_professor' ? 'reposicao' : null;
                                    handleLogAttendance(dateStr, nextStatus);
                                  }}
                                  className={`aspect-square w-full rounded-xl flex flex-col items-center justify-center font-bold relative border transition-all text-sm ${bgClass} ${borderClass}`}
                                >
                                  <span>{day}</span>
                                  {presentation.isDouble ? (
                                    <span className="text-[8px] leading-none font-black uppercase mt-0.5">
                                      {presentation.symbol}
                                    </span>
                                  ) : status ? (
                                    <span className="absolute bottom-1 h-1 w-1 bg-white rounded-full" />
                                  ) : null}
                                </button>
                              </div>
                            );
                          })}
                        </div>

                        {/* Caption / Explanations */}
                        <div className="flex flex-wrap border-t border-zinc-100 dark:border-zinc-800 pt-3 text-[10px] text-zinc-400 font-extrabold uppercase justify-center gap-4">
                          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 bg-emerald-500 rounded-md" /> Presença</span>
                          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 bg-gradient-to-br from-emerald-500 to-sky-500 rounded-md" /> Aula + Reposição (2 aulas)</span>
                          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 bg-red-500 rounded-md" /> Falta Sem Justif. (Perde aula)</span>
                          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 bg-amber-500 rounded-md" /> Falta Com Justif.</span>
                          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 bg-orange-500 rounded-md" /> Falta Prof.</span>
                          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 bg-blue-500 rounded-md" /> Reposição</span>
                        </div>
                      </div>

                      {/* Right Block: Chronological Frequency History Ledger */}
                      <div className="bg-white dark:bg-zinc-900 p-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 space-y-4">
                        <h4 className="text-xs font-black uppercase tracking-widest text-[#00FFFF] border-b border-zinc-100 dark:border-zinc-800 pb-2">
                          HISTÓRICO COMPLETO
                        </h4>
                        
                        <div className="max-h-[300px] overflow-y-auto space-y-2 text-xs">
                          {Object.keys(selectedStudent.attendanceRecord || {}).length === 0 ? (
                            <p className="text-zinc-400 text-center py-6 font-bold">Nenhum registro de frequência.</p>
                          ) : (
                            Object.keys(selectedStudent.attendanceRecord || {})
                              .sort((a,b) => b.localeCompare(a))
                              .map(dateStr => {
                                const status = selectedStudent.attendanceRecord[dateStr];
                                const counts = countAttendanceValue(status);
                                const presentation = getAttendanceCellPresentation(status);

                                return (
                                  <div key={dateStr} className="p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-100 dark:border-zinc-800 space-y-1">
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="font-mono text-zinc-500 font-black">{formatDate(dateStr)}</span>
                                      <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase ${presentation.badgeClass}`}>
                                        {presentation.label}
                                      </span>
                                    </div>
                                    {counts.unjustifiedAbsences > 0 && (
                                      <p className="text-[10px] text-red-500 font-medium">⚠️ Aluno perdeu a aula • Repasse do professor ajustado</p>
                                    )}
                                  </div>
                                );
                              })
                          )}
                        </div>
                      </div>

                    </div>
                  </div>
                );
              })()}

              {/* TAB 3: FINANCIAL LEDGER */}
              {sheetTab === 'financial' && isAdmin && !isStudentEnrolled(selectedStudent) && (() => {
                const regBadge = getImoRegisteredBadgeInfo(selectedStudent);
                return (
                <div className="bg-white dark:bg-zinc-900 p-8 rounded-2xl border border-zinc-200 dark:border-zinc-800 text-center space-y-4">
                  <div className="mx-auto h-12 w-12 rounded-2xl bg-zinc-800 border border-zinc-700 flex items-center justify-center text-zinc-400">
                    <User className="h-6 w-6" />
                  </div>
                  <div className="space-y-1.5">
                    <span className={`inline-flex px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider border ${regBadge.badgeClass}`}>
                      {regBadge.financialLabel}
                    </span>
                    <h4 className="text-base font-black uppercase">Usuário Sem Matrícula IMO ({regBadge.shortLabel})</h4>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-md mx-auto leading-relaxed">
                      Esta pessoa possui cadastro no aplicativo da IMO, mas <strong>não é pagante nem matriculada na IMO</strong>. Você pode diferenciá-la abaixo apenas para organização interna do IMO ou matriculá-la na IMO quando quiser.
                    </p>
                  </div>
                  <div className="max-w-xs mx-auto space-y-1.5 text-left">
                    <label className="text-[10px] font-black uppercase tracking-wider text-zinc-400 block">
                      Diferenciar no IMO como:
                    </label>
                    <select
                      value={regBadge.origin}
                      onChange={(e) =>
                        handleUpdateImoRegisteredOrigin(
                          selectedStudent,
                          e.target.value as ImoRegisteredOrigin
                        )
                      }
                      className={`w-full rounded-xl px-3 h-10 text-xs font-black uppercase border outline-none cursor-pointer ${regBadge.selectClass}`}
                    >
                      <option value="standard" className="bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300">
                        Não Pagante (Somente Cadastro IMO)
                      </option>
                      <option value="gborges" className="bg-white dark:bg-zinc-900 text-emerald-600 dark:text-emerald-400">
                        Aluno Gborges
                      </option>
                      <option value="insanos" className="bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-100">
                        Aluno Insanos
                      </option>
                      <option value="mellodias" className="bg-white dark:bg-zinc-900 text-cyan-600 dark:text-cyan-300">
                        Aluno Mellodias
                      </option>
                    </select>
                  </div>
                  <Button
                    type="button"
                    onClick={() => handleOpenEditModal(selectedStudent, true)}
                    className="bg-emerald-500 hover:bg-emerald-600 text-zinc-950 font-black uppercase text-xs px-5 py-2.5 rounded-xl gap-2"
                  >
                    <UserPlus className="h-4 w-4" />
                    Matricular na IMO
                  </Button>
                </div>
                );
              })()}
              {sheetTab === 'financial' && isAdmin && isStudentEnrolled(selectedStudent) && (() => {
                const health = getFinancialHealth(selectedStudent);
                const history = selectedStudent.paymentHistory || [];
                return (
                  <div className="space-y-6">
                    
                    {/* Status Overview Card + Direct Value & DueDay Editor */}
                    <div className="p-6 bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 space-y-5">
                      <div className="flex flex-col md:flex-row items-center justify-between gap-4">
                        <div className="flex items-center gap-4">
                          <div className={`p-4 rounded-2xl shrink-0 ${health.color} border`}>
                            <DollarSign className="h-8 w-8" />
                          </div>
                          <div>
                            <p className="text-zinc-400 text-[10px] font-black uppercase">Situação Financeira</p>
                            <h4 className="text-xl font-black mt-1 flex items-center gap-2">
                              <span className={`h-2.5 w-2.5 rounded-full ${health.indicator}`} />
                              {health.label}
                            </h4>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-4 text-right text-xs">
                          <div>
                            <span className="text-zinc-400 uppercase text-[9px] font-black">Valor Mensalidade</span>
                            <p className="text-lg font-black text-zinc-800 dark:text-zinc-100 mt-1">
                              R$ {(selectedStudent.tuitionValue ?? 150).toLocaleString('pt-BR')}
                            </p>
                          </div>
                          <div>
                            <span className="text-zinc-400 uppercase text-[9px] font-black">Vencimento</span>
                            <p className="text-lg font-black text-zinc-800 dark:text-zinc-100 mt-1">
                              Todo dia {selectedStudent.dueDay || 10}
                            </p>
                            {(() => {
                              const effMonth = resolveEffectiveFirstDueMonth(
                                selectedStudent.firstDueMonth,
                                selectedStudent.enrollmentDate || selectedStudent.createdAt
                              );
                              return effMonth ? (
                                <span className="text-[11px] font-bold text-amber-500 block">
                                  1º venc.: {formatMonthLabel(effMonth)}
                                </span>
                              ) : null;
                            })()}
                          </div>
                        </div>
                      </div>

                      <div className="pt-4 border-t border-zinc-100 dark:border-zinc-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end text-xs">
                        <div>
                          <label className="text-[10px] font-black text-zinc-400 uppercase block mb-1">
                            Alterar Valor (R$)
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={imoTuitionEdit}
                            onChange={(e) => setImoTuitionEdit(Number(e.target.value))}
                            className="w-full bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl px-3 h-9 outline-none font-bold font-mono"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] font-black text-zinc-400 uppercase block mb-1">
                            Dia Vencimento (1–31)
                          </label>
                          <input
                            type="number"
                            min="1"
                            max="31"
                            value={imoDueDayEdit}
                            onChange={(e) => setImoDueDayEdit(Math.min(31, Math.max(1, Number(e.target.value) || 1)))}
                            className="w-full bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl px-3 h-9 outline-none font-bold font-mono"
                          />
                        </div>
                        <div className="sm:col-span-2 lg:col-span-1">
                          <DueMonthPicker
                            variant="imo-inline"
                            label="Mês / Ano Vencimento"
                            value={imoDueMonthEdit}
                            onChange={setImoDueMonthEdit}
                          />
                        </div>
                        <div>
                          <label className="text-[10px] font-black text-zinc-400 uppercase block mb-1">
                            Forma Habitual
                          </label>
                          <select
                            value={imoMethodEdit}
                            onChange={(e) => setImoMethodEdit(e.target.value)}
                            className="w-full bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl px-3 h-9 outline-none font-bold"
                          >
                            <option value="Pix">Pix</option>
                            <option value="Cartão de Crédito">Cartão de Crédito</option>
                            <option value="Dinheiro">Dinheiro</option>
                            <option value="Boleto Bancário">Boleto Bancário</option>
                          </select>
                        </div>
                        <Button
                          type="button"
                          disabled={isSavingContractFinance}
                          onClick={handleSaveStudentContractFinance}
                          className="bg-emerald-500 hover:bg-emerald-600 text-zinc-950 font-black uppercase text-[11px] h-9 rounded-xl px-4 w-full"
                        >
                          {isSavingContractFinance ? "Salvando..." : "Salvar Valor / Venc."}
                        </Button>
                      </div>
                    </div>

                    {/* Quick Manual Toggle for Payment Status */}
                    <div className="p-4 bg-gradient-to-r from-amber-500/10 via-amber-500/5 to-transparent rounded-2xl border border-amber-500/30 flex flex-col md:flex-row items-center justify-between gap-4">
                      <div>
                        <span className="text-[10px] font-black uppercase text-amber-500 tracking-wider block">
                          ⚡ ALTERAR STATUS MANUAL DA MENSALIDADE
                        </span>
                        <p className="text-xs text-zinc-600 dark:text-zinc-300 font-medium">
                          Defina rapidamente se o aluno pagou ou não a mensalidade atual:
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          size="sm"
                          type="button"
                          onClick={() => handleUpdateMonthlyPaymentStatus('paid')}
                          className={`rounded-xl text-xs font-black px-3.5 py-2 transition-all ${
                            selectedStudent.monthlyPaymentStatus === 'paid'
                              ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-500/30 ring-2 ring-emerald-400'
                              : 'bg-emerald-500/10 text-emerald-600 hover:bg-emerald-500/20 border border-emerald-500/30'
                          }`}
                        >
                          <Check className="h-3.5 w-3.5 mr-1" />
                          🟢 PAGA
                        </Button>

                        <Button
                          size="sm"
                          type="button"
                          onClick={() => handleUpdateMonthlyPaymentStatus('pending')}
                          className={`rounded-xl text-xs font-black px-3.5 py-2 transition-all ${
                            selectedStudent.monthlyPaymentStatus === 'pending'
                              ? 'bg-amber-500 text-white shadow-lg shadow-amber-500/30 ring-2 ring-amber-400'
                              : 'bg-amber-500/10 text-amber-600 hover:bg-amber-500/20 border border-amber-500/30'
                          }`}
                        >
                          <Clock className="h-3.5 w-3.5 mr-1" />
                          🟡 NÃO PAGA (Pendente)
                        </Button>

                        <Button
                          size="sm"
                          type="button"
                          onClick={() => handleUpdateMonthlyPaymentStatus('overdue')}
                          className={`rounded-xl text-xs font-black px-3.5 py-2 transition-all ${
                            selectedStudent.monthlyPaymentStatus === 'overdue'
                              ? 'bg-red-500 text-white shadow-lg shadow-red-500/30 ring-2 ring-red-400'
                              : 'bg-red-500/10 text-red-600 hover:bg-red-500/20 border border-red-500/30'
                          }`}
                        >
                          <AlertCircle className="h-3.5 w-3.5 mr-1" />
                          🔴 NÃO PAGA (Atrasada)
                        </Button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                      
                      {/* Left: Quick Form to Register Payment log (cash, card, pix) */}
                      <div className="bg-white dark:bg-zinc-900 p-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 space-y-4">
                        <h4 className="text-xs font-black uppercase tracking-widest text-[#00FFFF] border-b border-zinc-100 dark:border-zinc-800 pb-2">
                          REGISTRAR PARCELA / PAGAMENTO
                        </h4>

                        <div className="space-y-3.5 text-xs">
                          <div>
                            <label className="text-[10px] font-black text-zinc-400 block mb-1">MÉTODO DE RECEBIMENTO</label>
                            <select
                              value={payMethod}
                              onChange={(e) => setPayMethod(e.target.value)}
                              className="w-full bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 rounded-xl p-2.5 outline-none font-bold"
                            >
                              <option value="Pix">Pix</option>
                              <option value="Cartão de Crédito">Cartão de Crédito</option>
                              <option value="Dinheiro">Dinheiro (Espécie)</option>
                              <option value="Boleto Bancário">Boleto Bancário</option>
                            </select>
                          </div>

                          <div>
                            <label className="text-[10px] font-black text-zinc-400 block mb-1">VALOR DEPOSITADO (R$)</label>
                            <input
                              type="number"
                              value={payAmount}
                              onChange={(e) => setPayAmount(Number(e.target.value))}
                              className="w-full bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 rounded-xl p-2.5 outline-none font-bold font-mono"
                            />
                          </div>

                          <div>
                            <label className="text-[10px] font-black text-zinc-400 block mb-1">DATA DE VENCIMENTO DA PARCELA</label>
                            <input
                              type="date"
                              value={payDueDate}
                              onChange={(e) => setPayDueDate(e.target.value)}
                              className="w-full bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 rounded-xl p-2.5 outline-none font-bold font-mono"
                            />
                          </div>

                          <div>
                            <label className="text-[10px] font-black text-zinc-400 block mb-1">STATUS INICIAL</label>
                            <select
                              value={payStatus}
                              onChange={(e) => setPayStatus(e.target.value as any)}
                              className="w-full bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 rounded-xl p-2.5 outline-none font-bold"
                            >
                              <option value="pago">Pago (Em Dia)</option>
                              <option value="pendente">Pendente / Aberto</option>
                              <option value="atrasado">Atrasado / Débito</option>
                            </select>
                          </div>

                          <Button
                            onClick={handleRegisterPayment}
                            className="w-full bg-amber-500 hover:bg-amber-600 text-white rounded-xl py-3 font-bold text-xs uppercase"
                          >
                            Lançar Mensalidade
                          </Button>
                        </div>
                      </div>

                      {/* Right: Payment list */}
                      <div className="lg:col-span-2 bg-white dark:bg-zinc-900 p-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 space-y-4">
                        <h4 className="text-xs font-black uppercase tracking-widest text-[#9D00FF] border-b border-zinc-100 dark:border-zinc-800 pb-2">
                          HISTÓRICO DE MENSALIDADES CONTABILIZADAS
                        </h4>

                        <div className="max-h-[340px] overflow-y-auto space-y-3.5 text-xs">
                          {history.length === 0 ? (
                            <p className="text-zinc-400 font-bold text-center py-10">Histórico de cobrança vazio.</p>
                          ) : (
                            history.map((pay: any) => (
                              <div key={pay.id} className="p-3 rounded-2xl bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-150 dark:border-zinc-800 text-xs space-y-2.5">
                                {editingHistoryPayment?.id === pay.id ? (
                                  <div className="space-y-2.5">
                                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                                      <div>
                                        <label className="text-[9px] font-black text-zinc-400 uppercase block mb-0.5">Valor (R$)</label>
                                        <input
                                          type="number"
                                          min="0"
                                          step="0.01"
                                          value={editingHistoryPayment.amount}
                                          onChange={(e) => setEditingHistoryPayment((p) => p ? { ...p, amount: Number(e.target.value) } : p)}
                                          className="w-full bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-lg px-2 h-8 font-bold font-mono"
                                        />
                                      </div>
                                      <div>
                                        <label className="text-[9px] font-black text-zinc-400 uppercase block mb-0.5">Vencimento</label>
                                        <input
                                          type="date"
                                          value={editingHistoryPayment.dueDate}
                                          onChange={(e) => setEditingHistoryPayment((p) => p ? { ...p, dueDate: e.target.value } : p)}
                                          className="w-full bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-lg px-2 h-8 font-bold font-mono"
                                        />
                                      </div>
                                      <div>
                                        <label className="text-[9px] font-black text-zinc-400 uppercase block mb-0.5">Status</label>
                                        <select
                                          value={editingHistoryPayment.status}
                                          onChange={(e) => setEditingHistoryPayment((p) => p ? { ...p, status: e.target.value as any } : p)}
                                          className="w-full bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-lg px-2 h-8 font-bold"
                                        >
                                          <option value="pago">Completo (Pago)</option>
                                          <option value="pendente">Aberto (Pendente)</option>
                                          <option value="atrasado">Atrasado</option>
                                        </select>
                                      </div>
                                      <div>
                                        <label className="text-[9px] font-black text-zinc-400 uppercase block mb-0.5">Método</label>
                                        <select
                                          value={editingHistoryPayment.method}
                                          onChange={(e) => setEditingHistoryPayment((p) => p ? { ...p, method: e.target.value } : p)}
                                          className="w-full bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-lg px-2 h-8 font-bold"
                                        >
                                          <option value="Pix">Pix</option>
                                          <option value="Cartão de Crédito">Cartão de Crédito</option>
                                          <option value="Dinheiro">Dinheiro</option>
                                          <option value="Boleto Bancário">Boleto Bancário</option>
                                        </select>
                                      </div>
                                    </div>
                                    <div className="flex justify-end gap-2">
                                      <Button
                                        type="button"
                                        size="sm"
                                        variant="ghost"
                                        onClick={() => setEditingHistoryPayment(null)}
                                        className="h-7 px-2.5 text-[11px] font-bold text-zinc-500 rounded-lg"
                                      >
                                        Cancelar
                                      </Button>
                                      <Button
                                        type="button"
                                        size="sm"
                                        onClick={handleSaveEditedHistoryPayment}
                                        className="h-7 px-3 text-[11px] font-black uppercase bg-emerald-500 hover:bg-emerald-600 text-zinc-950 rounded-lg"
                                      >
                                        Salvar
                                      </Button>
                                    </div>
                                  </div>
                                ) : (
                                  <div className="flex justify-between items-center gap-2">
                                    <div>
                                      <p className="font-extrabold text-zinc-800 dark:text-zinc-100 flex items-center gap-1.5 font-mono text-sm">
                                        R$ {(parseFloat(pay.amount) || pay.amount).toLocaleString('pt-BR')} 
                                        <span className="text-[10px] text-zinc-400 font-sans font-normal">via {pay.method || "Pix"}</span>
                                      </p>
                                      <p className="text-[10px] text-zinc-400 font-medium mt-1">
                                        Vencimento: <span className="font-mono">{pay.dueDate ? formatDate(pay.dueDate + (String(pay.dueDate).length === 10 ? "T12:00:00" : "")) : "N/A"}</span> {pay.date && <>• Registrado: <span className="font-mono">{formatDate(pay.date)}</span></>}
                                      </p>
                                    </div>
                                    <div className="flex items-center gap-1.5">
                                      <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider ${
                                        pay.status === 'pago' ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-555/10' :
                                        pay.status === 'pendente' ? 'bg-amber-500/10 text-amber-500' :
                                        'bg-red-500/10 text-red-500'
                                      }`}>
                                        {pay.status === 'pago' ? 'Completo' : pay.status === 'pendente' ? 'Aberto' : 'Atrasado'}
                                      </span>

                                      <Button
                                        type="button"
                                        size="sm"
                                        variant="ghost"
                                        onClick={() => setEditingHistoryPayment({
                                          id: pay.id,
                                          amount: Number(pay.amount) || 0,
                                          dueDate: pay.dueDate || new Date().toISOString().substring(0, 10),
                                          status: pay.status || 'pendente',
                                          method: pay.method || 'Pix'
                                        })}
                                        className="h-8 w-8 p-0 text-amber-500/70 hover:text-amber-500 hover:bg-amber-500/10 rounded-lg"
                                        title="Editar Valor / Vencimento"
                                      >
                                        <Edit2 className="h-3.5 w-3.5" />
                                      </Button>

                                      <Button
                                        type="button"
                                        size="sm"
                                        variant="ghost"
                                        onClick={() => handleRemovePayment(pay.id)}
                                        className="h-8 w-8 p-0 text-red-500/40 hover:text-red-500 hover:bg-red-500/5 rounded-lg"
                                        title="Remover Entrada"
                                      >
                                        <Trash2 className="h-3.5 w-3.5" />
                                      </Button>
                                    </div>
                                  </div>
                                )}
                              </div>
                            ))
                          )}
                        </div>
                      </div>

                    </div>
                  </div>
                );
              })()}

              {/* TAB 4: MÓDULO DE MATERIAIS / APOSTILAS (LIVRO UNLOCKER) */}
              {sheetTab === 'books' && (
                <div className="space-y-4">
                  <div className="bg-amber-500/5 border border-amber-500/10 p-4 rounded-2xl">
                    <h5 className="text-xs font-black text-amber-500 uppercase flex items-center gap-1.5 mb-1">
                      <Shield className="h-4 w-4" /> MÓDULO DE LIBERAÇÃO DE ESTUDOS
                    </h5>
                    <p className="text-[11px] text-zinc-500/80 leading-relaxed font-semibold">
                      Comande aqui quais apostilas e livros interativos ficam desbloqueados imediatamente na Sala de Aula do aluno.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {systemBooks.map(book => {
                      const isGranted = (selectedStudent.purchasedBooks || []).includes(book.id);
                      return (
                        <div 
                          key={book.id} 
                          className={`p-4 rounded-2xl border transition-all flex items-center justify-between text-xs ${
                            isGranted 
                              ? 'bg-amber-500/5 border-amber-500/30' 
                              : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <div className={`p-2.5 rounded-xl shrink-0 ${
                              isGranted ? 'bg-amber-500/10 text-amber-500' : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-400'
                            }`}>
                              <Book className="h-5 w-5" />
                            </div>
                            <div>
                              <p className="font-extrabold text-zinc-800 dark:text-zinc-100 leading-snug">{book.title}</p>
                              <p className="text-[10px] text-zinc-405 mt-0.5">ID: {book.id}</p>
                            </div>
                          </div>

                          <Button
                            onClick={() => handleToggleBook(book.id)}
                            className={`rounded-xl h-8 text-[10px] font-extrabold uppercase px-3 gap-1 shadow-sm transition-all ${
                              isGranted 
                                ? 'bg-amber-500 hover:bg-amber-600 text-white' 
                                : 'bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-650 dark:text-zinc-300'
                            }`}
                          >
                            {isGranted ? (
                              <>
                                <Check className="h-3 w-3" /> Desbloqueado
                              </>
                            ) : (
                              'Bloqueado'
                            )}
                          </Button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {sheetTab === 'schedule' && (
                <div className="space-y-6">
                  <div className="bg-[#18181b]/10 dark:bg-zinc-950/25 p-4 rounded-3xl border border-zinc-200/60 dark:border-zinc-850 shadow-sm">
                    <p className="text-zinc-600 dark:text-zinc-450 font-black text-[10px] uppercase tracking-widest mb-4">
                      Auxilie seu aluno organizando a rotina de estudos semanal de segunda a domingo e deixando feedbacks pedagógicos:
                    </p>
                    <StudentScheduleBoard
                      studentId={selectedStudent.id || selectedStudent.uid}
                      studentName={selectedStudent.name || "Aluno"}
                      studentEmail={selectedStudent.email || ""}
                      isEditableByCurrentUser={true}
                      currentUserRole={isAdmin ? "admin" : "teacher"}
                      currentUserId={currentUser.uid}
                      currentUserName={currentUser.name || (isAdmin ? "Administração IMO" : "Professor")}
                    />
                  </div>
                </div>
              )}

            </div>
          </div>
        </div>
      )}

      {/* STUDENT ADD/EDIT FORM MODAL */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto animate-fade-in">
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl w-full max-w-2xl max-h-[92vh] overflow-hidden flex flex-col shadow-2xl text-xs">
            
            {/* Form Modal Header */}
            <div className="p-5 bg-gradient-to-r from-zinc-900 to-zinc-950 text-white flex items-center justify-between border-b border-zinc-800">
              <h3 className="text-sm font-black uppercase tracking-wider flex items-center gap-2">
                <Shield className="h-5 w-5 text-amber-500" />
                {isEditing ? `Editar Ficha Acadêmica: ${formData.name}` : "Matricular Novo Aluno (IMO)"}
              </h3>
              <Button 
                onClick={() => setShowAddModal(false)}
                className="bg-zinc-800 text-zinc-400 hover:bg-zinc-700 hover:text-white rounded-xl h-9 w-9 p-0 shadow"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            {/* Scrollable Form Body */}
            <form onSubmit={handleSaveStudent} className="flex-1 overflow-y-auto p-6 space-y-6">
              
              {/* DADOS PESSOAIS CATEGORY */}
              <div className="space-y-4">
                <h4 className="text-[10px] font-black uppercase tracking-widest text-[#9D00FF] border-b border-zinc-100 dark:border-zinc-800 pb-1 flex items-center gap-1.5">
                  <User className="h-4 w-4" /> 1️⃣ DADOS PESSOAIS DO ESTUDANTE
                </h4>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-[10px] font-black text-zinc-400 block mb-1">NOME COMPLETO *</label>
                    <input
                      type="text"
                      name="name"
                      required
                      value={formData.name}
                      onChange={handleInputChange}
                      placeholder="Ex: Ronan Barbosa Filho"
                      className="w-full bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 rounded-xl p-2.5 outline-none font-bold"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-black text-zinc-400 block mb-1">E-MAIL DO ALUNO (ACESSO AO APP) *</label>
                    <input
                      type="email"
                      name="email"
                      required
                      disabled={isEditing} // Block changing email for standard users since it identifies authentication profile
                      value={formData.email}
                      onChange={handleInputChange}
                      placeholder="Ex: matricula@imo.com"
                      className="w-full bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 rounded-xl p-2.5 outline-none font-bold disabled:opacity-50"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-black text-zinc-400 block mb-1">DATA DE NASCIMENTO</label>
                    <input
                      type="date"
                      name="birthDate"
                      value={formData.birthDate}
                      onChange={handleInputChange}
                      className="w-full bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-805 rounded-xl p-2.5 outline-none font-bold font-mono"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-black text-zinc-400 block mb-1">CPF (SISTEMA DE EMISSÃO)</label>
                    <input
                      type="text"
                      name="cpf"
                      value={formData.cpf}
                      onChange={handleInputChange}
                      placeholder="000.000.000-00"
                      className="w-full bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 rounded-xl p-2.5 outline-none font-bold font-mono"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-black text-zinc-400 block mb-1">NOME DO RESPONSÁVEL (QUANDO MENOR)</label>
                    <input
                      type="text"
                      name="guardianName"
                      value={formData.guardianName}
                      onChange={handleInputChange}
                      placeholder="Responsável legal"
                      className="w-full bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 rounded-xl p-2.5 outline-none font-bold"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-black text-zinc-400 block mb-1">FOTO DO ALUNO (URL RECOMENDADA)</label>
                    <input
                      type="text"
                      name="photoUrl"
                      value={formData.photoUrl}
                      onChange={handleInputChange}
                      placeholder="https://..."
                      className="w-full bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 rounded-xl p-2.5 outline-none font-bold font-mono"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-black text-zinc-400 block mb-1">TELEFONE RESIDENCIAL</label>
                    <input
                      type="text"
                      name="phone"
                      value={formData.phone}
                      onChange={handleInputChange}
                      placeholder="(21) 00000-0000"
                      className="w-full bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 rounded-xl p-2.5 outline-none font-bold font-mono"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-black text-zinc-400 block mb-1">WHATSAPP PEDAGÓGICO</label>
                    <input
                      type="text"
                      name="whatsapp"
                      value={formData.whatsapp}
                      onChange={handleInputChange}
                      placeholder="(21) 90000-0000"
                      className="w-full bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 rounded-xl p-2.5 outline-none font-bold font-mono"
                    />
                  </div>

                  <div className="col-span-2">
                    <label className="text-[10px] font-black text-zinc-400 block mb-1">ENDEREÇO RESIDENCIAL COMPLETO</label>
                    <input
                      type="text"
                      name="address"
                      value={formData.address}
                      onChange={handleInputChange}
                      placeholder="Rua, Número, Bairro, CEP, Cidade"
                      className="w-full bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 rounded-xl p-2.5 outline-none font-bold"
                    />
                  </div>
                </div>
              </div>

              {/* DADOS ACADÊMICOS CATEGORY */}
              <div className="space-y-4">
                <h4 className="text-[10px] font-black uppercase tracking-widest text-amber-500 border-b border-zinc-100 dark:border-zinc-800 pb-1 flex items-center gap-1.5">
                  <Award className="h-4 w-4" /> 2️⃣ CONFIGURAÇÕES DIAGNÓSTICAS E ACADÊMICAS
                </h4>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="md:col-span-2">
                    <MultiCoursePicker
                      selectedCourses={formData.courses}
                      onChange={(nextCourses) =>
                        setFormData((prev) => ({
                          ...prev,
                          courses: nextCourses,
                          instrument: formatCoursesSummary(nextCourses, "", 400),
                        }))
                      }
                      presetOptions={IMO_COURSE_PRESETS}
                      variant="imo"
                      label="Cursos / Instrumentos Estudados *"
                      helperText="Selecione quantos cursos quiser para este aluno (ex: Violão + Guitarra, Teclado + Guitarra) ou adicione outros abaixo."
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-black text-zinc-400 block mb-1">NÍVEL ATUAL DO ESTUDANTE</label>
                    <select
                      name="level"
                      value={formData.level}
                      onChange={handleInputChange}
                      className="w-full bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 rounded-xl p-2.5 outline-none font-bold"
                    >
                      <option value="Iniciante">Iniciante</option>
                      <option value="Intermediário">Intermediário</option>
                      <option value="Avançado">Avançado</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-[10px] font-black text-zinc-400 block mb-1">STATUS DE MATRÍCULA</label>
                    <select
                      name="enrollmentStatus"
                      value={formData.enrollmentStatus}
                      onChange={handleInputChange}
                      className="w-full bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 rounded-xl p-2.5 outline-none font-bold"
                    >
                      <option value="Ativa">Ativa (Matriculado IMO)</option>
                      <option value="Pausada">Pausada</option>
                      <option value="Encerrada">Encerrada</option>
                      <option value="Não Matriculado">Não Matriculado (Somente Cadastro • Não Pagante)</option>
                    </select>
                  </div>

                  {formData.enrollmentStatus === "Não Matriculado" && (
                    <div className="md:col-span-2 bg-zinc-100/70 dark:bg-zinc-800/60 border border-zinc-300 dark:border-zinc-700 rounded-xl p-3">
                      <label className="text-[10px] font-black text-amber-500 block mb-1 uppercase tracking-wider">
                        DIFERENCIAÇÃO NO IMO (PARA CADASTRO SEM MATRÍCULA IMO)
                      </label>
                      <select
                        name="imoRegisteredOrigin"
                        value={formData.imoRegisteredOrigin}
                        onChange={handleInputChange}
                        className="w-full bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-xl p-2.5 outline-none font-black text-xs"
                      >
                        <option value="standard">Não Pagante (Somente Cadastro IMO)</option>
                        <option value="gborges">Aluno Gborges (Diferenciar no IMO)</option>
                        <option value="insanos">Aluno Insanos (Diferenciar no IMO)</option>
                        <option value="mellodias">Aluno Mellodias (Diferenciar no IMO)</option>
                      </select>
                      <p className="text-[10px] text-zinc-500 dark:text-zinc-400 mt-1.5">
                        Identifica este usuário dentro da lista do IMO sem alterar nada nas abas particulares Gborges, Insanos ou Mellodias.
                      </p>
                    </div>
                  )}

                  <div>
                    <label className="text-[10px] font-black text-zinc-400 block mb-1">MODALIDADE DE ATENDIMENTO</label>
                    <select
                      name="modality"
                      value={formData.modality}
                      onChange={handleInputChange}
                      className="w-full bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-805 rounded-xl p-2.5 outline-none font-bold"
                    >
                      <option value="Online">Online</option>
                      <option value="Presencial">Presencial</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-[10px] font-black text-zinc-400 block mb-1">
                      PROFESSOR INSTRUTOR RESPONSÁVEL {formData.enrollmentStatus !== "Não Matriculado" ? "*" : "(Opcional)"}
                    </label>
                    <select
                      name="teacher"
                      required={formData.enrollmentStatus !== "Não Matriculado"}
                      value={formData.teacher}
                      onChange={handleInputChange}
                      className="w-full bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 rounded-xl p-2.5 outline-none font-bold"
                    >
                      <option value="">-- Selecione o Professor --</option>
                      {registeredTeachers.map((teacher: string) => (
                        <option key={teacher} value={teacher}>
                          {teacher}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="text-[10px] font-black text-zinc-400 block mb-1">DATA DE MATRICULA INICIAL</label>
                    <input
                      type="date"
                      name="enrollmentDate"
                      value={formData.enrollmentDate}
                      onChange={handleInputChange}
                      className="w-full bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-807 rounded-xl p-2.5 outline-none font-bold font-mono"
                    />
                  </div>

                  <div className="col-span-2">
                    <label className="text-[10px] font-black text-zinc-400 block mb-1">OBJETIVOS DE APRENDIZAGEM ACADÊMICA</label>
                    <textarea
                      name="learningObjectives"
                      value={formData.learningObjectives}
                      onChange={handleInputChange}
                      rows={2}
                      placeholder="Objetivos do semestre..."
                      className="w-full bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 rounded-xl p-2.5 outline-none font-bold"
                    />
                  </div>

                  <div className="col-span-2">
                    <label className="text-[10px] font-black text-zinc-400 block mb-1">OBSERVAÇÕES PEDAGÓGICAS INTERNAS</label>
                    <textarea
                      name="pedagogicalNotes"
                      value={formData.pedagogicalNotes}
                      onChange={handleInputChange}
                      rows={2}
                      placeholder="Detalhes médicos, dificuldades rítmicas observadas, acordos especiais..."
                      className="w-full bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 rounded-xl p-2.5 outline-none font-bold font-mono"
                    />
                  </div>
                </div>
              </div>

              {/* VÍNCULO DE HORÁRIO DE AULA (Request 1) */}
              <div className="space-y-4">
                <h4 className="text-[10px] font-black uppercase tracking-widest text-[#00D9FF] border-b border-zinc-100 dark:border-zinc-800 pb-1 flex items-center gap-1.5">
                  <Clock className="h-4 w-4 text-[#00D9FF]" /> 4️⃣ CRONOGRAMA / SELEÇÃO DE DIA E HORÁRIO (QUADRO DE HORÁRIOS)
                </h4>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-[10px] font-black text-zinc-400 block mb-1">DIA DA SEMANA</label>
                    <select
                      name="scheduleDay"
                      value={formData.scheduleDay}
                      onChange={handleInputChange}
                      className="w-full bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 rounded-xl p-2.5 outline-none font-bold"
                    >
                      <option value="">-- Não agendada (Vago) --</option>
                      <option value="Segunda">Segunda-feira</option>
                      <option value="Terça">Terça-feira</option>
                      <option value="Quarta">Quarta-feira</option>
                      <option value="Quinta">Quinta-feira</option>
                      <option value="Sexta">Sexta-feira</option>
                      <option value="Sábado">Sábado</option>
                      <option value="Domingo">Domingo</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-[10px] font-black text-zinc-400 block mb-1">HORÁRIO DA AULA</label>
                    <select
                      name="scheduleHour"
                      value={formData.scheduleHour}
                      onChange={handleInputChange}
                      className="w-full bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-805 rounded-xl p-2.5 outline-none font-bold"
                    >
                      <option value="">-- Não agendada (Vago) --</option>
                      {SCHOOL_HOUR_RANGES.map((hourOption) => (
                        <option key={hourOption} value={hourOption}>
                          {hourOption}
                        </option>
                      ))}
                      {formData.scheduleHour &&
                        !SCHOOL_HOUR_RANGES.includes(
                          formData.scheduleHour as (typeof SCHOOL_HOUR_RANGES)[number]
                        ) && (
                          <option value={formData.scheduleHour}>
                            {formData.scheduleHour} (Horário anterior)
                          </option>
                        )}
                    </select>
                  </div>
                </div>
              </div>

              {/* DADOS FINANCEIROS CATEGORY */}
              <div className="space-y-4">
                <h4 className="text-[10px] font-black uppercase tracking-widest text-[#00E5FF] border-b border-zinc-100 dark:border-zinc-800 pb-1 flex items-center gap-1.5">
                  <DollarSign className="h-4 w-4" /> 5️⃣ CONTRATO E FINANCEIRO DO MENSALISTA
                </h4>

                {formData.enrollmentStatus === "Não Matriculado" ? (
                  <div className="p-4 rounded-xl bg-zinc-800/60 border border-zinc-700 text-xs text-zinc-300 space-y-1">
                    <p>
                      {formData.imoRegisteredOrigin === "gborges" ? (
                        <>Classificado no IMO como <strong className="text-emerald-400">Aluno Gborges (Somente Cadastro)</strong> — não consta como pagante na IMO e não entra em cobranças ou receita mensal.</>
                      ) : formData.imoRegisteredOrigin === "insanos" ? (
                        <>Classificado no IMO como <strong className="text-white">Aluno Insanos (Somente Cadastro)</strong> — não consta como pagante na IMO e não entra em cobranças ou receita mensal.</>
                      ) : formData.imoRegisteredOrigin === "mellodias" ? (
                        <>Classificado no IMO como <strong className="text-cyan-300">Aluno Mellodias (Somente Cadastro)</strong> — não consta como pagante na IMO e não entra em cobranças ou receita mensal.</>
                      ) : (
                        <>Usuário definido como <strong>Não Matriculado (Somente Cadastro)</strong> — não consta como pagante na IMO e não entra em cobranças ou receita mensal.</>
                      )}
                    </p>
                  </div>
                ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-[10px] font-black text-amber-500 dark:text-amber-400 block mb-1 uppercase tracking-wider flex items-center gap-1">
                      <DollarSign className="h-3.5 w-3.5" /> STATUS DA MENSALIDADE (PAGA / NÃO PAGA) *
                    </label>
                    <select
                      name="monthlyPaymentStatus"
                      value={formData.monthlyPaymentStatus === "not_enrolled" ? "pending" : formData.monthlyPaymentStatus}
                      onChange={handleInputChange}
                      className="w-full bg-amber-500/10 dark:bg-amber-500/15 border-2 border-amber-500/40 rounded-xl p-2.5 outline-none font-black text-amber-600 dark:text-amber-400 text-xs"
                    >
                      <option value="paid" className="bg-white dark:bg-zinc-900 text-emerald-600 font-bold">🟢 MENSALIDADE PAGA (Em Dia)</option>
                      <option value="pending" className="bg-white dark:bg-zinc-900 text-amber-600 font-bold">🟡 NÃO PAGA (Pendente / Aberto)</option>
                      <option value="overdue" className="bg-white dark:bg-zinc-900 text-red-600 font-bold">🔴 NÃO PAGA (Em Atraso / Débito)</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-[10px] font-black text-zinc-400 block mb-1">FORMA DE PAGAMENTO HABITUAL</label>
                    <select
                      name="paymentMethod"
                      value={formData.paymentMethod}
                      onChange={handleInputChange}
                      className="w-full bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 rounded-xl p-2.5 outline-none font-bold"
                    >
                      <option value="Pix">Pix</option>
                      <option value="Cartão de Crédito">Cartão de Crédito</option>
                      <option value="Dinheiro">Dinheiro</option>
                      <option value="Boleto Bancário">Boleto Bancário</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-[10px] font-black text-zinc-400 block mb-1">MENSALIDADE CONTRATUAL (R$)</label>
                    <input
                      type="number"
                      name="tuitionValue"
                      value={formData.tuitionValue}
                      onChange={handleInputChange}
                      className="w-full bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 rounded-xl p-2.5 outline-none font-bold font-mono"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-black text-zinc-400 block mb-1">DIA DE RECORRÊNCIA VENCIMENTO</label>
                    <input
                      type="number"
                      name="dueDay"
                      min={1}
                      max={31}
                      value={formData.dueDay}
                      onChange={handleInputChange}
                      className="w-full bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 rounded-xl p-2.5 outline-none font-bold font-mono"
                    />
                  </div>

                  <div className="md:col-span-2">
                    <DueMonthPicker
                      variant="imo"
                      label="MÊS / ANO DO 1º VENCIMENTO"
                      value={formData.firstDueMonth}
                      onChange={(nextMonthKey) =>
                        setFormData((prev) => ({ ...prev, firstDueMonth: nextMonthKey }))
                      }
                      helperText={`Cadastrado neste mês → 1º vencimento padrão em ${formatMonthLabel(getDefaultNextMonthKey())}.`}
                    />
                  </div>
                </div>
                )}
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-zinc-150 dark:border-zinc-800">
                <div>
                  {isAdmin && isEditing && formData.id && (
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() =>
                        handleRequestDeleteStudent({
                          id: formData.id,
                          uid: formData.id,
                          name: formData.name || "Aluno",
                          email: formData.email,
                          enrollmentStatus: formData.enrollmentStatus,
                        })
                      }
                      className="rounded-xl font-bold text-red-500 hover:bg-red-500/10 hover:text-red-600 flex items-center gap-1.5"
                    >
                      <Trash2 className="h-4 w-4" />
                      <span>Excluir Cadastro</span>
                    </Button>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => setShowAddModal(false)}
                    className="rounded-xl font-bold hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500"
                  >
                    Cancelar
                  </Button>
                  <Button
                    type="submit"
                    className="bg-amber-500 hover:bg-amber-600 text-white rounded-xl px-6 py-2.5 font-bold uppercase"
                  >
                    Confirmar Matrícula / Gravar
                  </Button>
                </div>
              </div>

            </form>
          </div>
        </div>
      )}

      {/* DELETE CONFIRMATION MODAL */}
      {confirmDeleteTarget && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            onClick={() => !isDeletingStudent && setConfirmDeleteTarget(null)}
          />
          <div className="relative z-10 w-full max-w-md bg-white dark:bg-zinc-900 border border-red-500/35 rounded-3xl p-6 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="h-11 w-11 rounded-2xl bg-red-500/15 border border-red-500/30 text-red-500 flex items-center justify-center shrink-0">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <span className="text-[10px] font-black uppercase tracking-widest text-red-500">
                  Exclusão Definitiva • IMO
                </span>
                <h3 className="text-lg font-black text-zinc-900 dark:text-white leading-tight">
                  Excluir cadastro de {confirmDeleteTarget.name}?
                </h3>
                {confirmDeleteTarget.email && (
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 break-all">
                    {confirmDeleteTarget.email}
                  </p>
                )}
              </div>
            </div>

            <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed bg-zinc-50 dark:bg-zinc-950/70 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-3.5">
              Esta ação remove o cadastro deste aluno da IMO, seu cronograma de estudos e os vínculos na grade de horários. Não pode ser desfeita.
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <Button
                type="button"
                variant="ghost"
                disabled={isDeletingStudent}
                onClick={() => setConfirmDeleteTarget(null)}
                className="rounded-xl text-xs font-bold text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                Cancelar
              </Button>
              <Button
                type="button"
                disabled={isDeletingStudent}
                onClick={handleConfirmDeleteStudent}
                className="bg-red-600 hover:bg-red-700 text-white font-black text-xs uppercase rounded-xl px-5 h-10 flex items-center gap-1.5"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>{isDeletingStudent ? "Excluindo..." : "Excluir Cadastro"}</span>
              </Button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
