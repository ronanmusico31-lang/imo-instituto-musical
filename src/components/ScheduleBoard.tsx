import React, { useState, useEffect, useMemo } from "react";
import { 
  Calendar, Clock, User, Plus, Trash2, Edit3, X, Save, 
  MapPin, Phone, DollarSign, Award, BookOpen, FileText, CheckCircle2,
  AlertCircle, Search, Settings, ShieldAlert, ChevronRight, UserCheck, Lock,
  Music
} from "lucide-react";
import { doc, setDoc, updateDoc, deleteDoc, collection, onSnapshot, serverTimestamp } from "firebase/firestore";
import { db } from "../lib/firebase";
import { Button } from "./ui/button";
import { toast } from "sonner";
import {
  SCHOOL_DAYS,
  SCHOOL_HOUR_RANGES,
  getScheduleSlotDocId,
  isGborgesOwnerEmail,
  isGborgesUserRecord,
} from "../lib/gborgesAccess";
import { isStudentEnrolled } from "../lib/studentEnrollment";
import { isInsanosUserRecord } from "../lib/insanosAccess";
import { MultiCoursePicker } from "./MultiCoursePicker";
import {
  IMO_COURSE_PRESETS,
  formatCoursesSummary,
  parseCoursesList,
  sanitizeCoursesList,
} from "../lib/studentCourses";
import { DueMonthPicker } from "./DueMonthPicker";
import {
  formatMonthLabel,
  getDefaultNextMonthKey,
  isValidMonthKey,
  resolveEffectiveFirstDueMonth,
} from "../lib/billingSchedule";
import {
  encodeSlotStudentEntry,
  hasRegisteredStudentInSlotEntries,
  isSameSlotStudentTarget,
  parseSlotStudentEntry,
  resolveSlotEntryInstrument,
  setSlotEntryLessonType,
  type SlotLessonType,
} from "../lib/scheduleSlotEntries";

// Define days and hours (aligned 1:1 with external availability locks)
const DAYS = [...SCHOOL_DAYS];
const HOUR_RANGES = [...SCHOOL_HOUR_RANGES];

// Helper to formulate Firestore ID for a schedule slot
const getSlotDocId = getScheduleSlotDocId;

interface ScheduleBoardProps {
  usersList: any[];
  isAdmin?: boolean;
  currentUser?: { uid: string; email: string; name?: string; role?: string };
}

export function ScheduleBoard({ usersList, isAdmin = false, currentUser }: ScheduleBoardProps) {
  const [scheduleSlots, setScheduleSlots] = useState<Record<string, any>>({});
  const [availabilityLocks, setAvailabilityLocks] = useState<Record<string, { blocked?: boolean }>>({});
  const [loading, setLoading] = useState(true);

  // Modal controls
  const [editingSlot, setEditingSlot] = useState<{ day: string; hour: string } | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState<any | null>(null);
  const [isEditingEnrollment, setIsEditingEnrollment] = useState(false);

  // Form states for editing a slot
  const [activity, setActivity] = useState("");
  const [slotNotes, setSlotNotes] = useState("");
  const [slotStudents, setSlotStudents] = useState<string[]>([]);
  const [newStudentToAdd, setNewStudentToAdd] = useState("");
  const [customStudentName, setCustomStudentName] = useState("");
  const [customStudentInstrument, setCustomStudentInstrument] = useState("");
  const [lessonTypeEntry, setLessonTypeEntry] = useState<SlotLessonType>("normal");
  const [selectedDayFilter, setSelectedDayFilter] = useState<string>("Todos");

  const isTeacher = currentUser?.role === "teacher";
  const isGborgesOwner = isGborgesOwnerEmail(currentUser?.email);

  const isStudentAssignedToRonan = (stId: string) => {
    const parsed = parseSlotStudentEntry(stId);
    if (parsed.isCustom) return isGborgesOwner;
    const stObj = usersList.find(u => u.id === parsed.baseId || u.uid === parsed.baseId);
    const teacherName = (stObj?.teacher || "Prof. Ronan Barbosa").toLowerCase();
    return teacherName.includes("ronan");
  };

  // Helper to determine if a student belongs to the current teacher
  const isMyStudent = (user: any) => {
    if (!user) return false;
    if (user.role === 'teacher' || user.role === 'admin') return false;
    if (!currentUser || currentUser.role !== 'teacher') return true; // Admins / non-teachers see all

    const teacherName = (currentUser.name || "").trim().toLowerCase();
    const studentTeacherName = (user.teacher || "Prof. Ronan Barbosa").trim().toLowerCase();
    if (!teacherName) return false;

    const simplify = (n: string) => n.replace(/^(prof\.|professor\b)/i, "").trim();
    const sTeacherName = simplify(teacherName);
    const sStudentTeacherName = simplify(studentTeacherName);

    return sTeacherName === sStudentTeacherName || 
           studentTeacherName.includes(sTeacherName) || 
           teacherName.includes(sStudentTeacherName);
  };

  const isMyStudentId = (stId: string) => {
    const parsed = parseSlotStudentEntry(stId);
    if (parsed.isCustom) return true; // Custom one-off names are accessible for simplicity
    const stObj = usersList.find(u => u.id === parsed.baseId || u.uid === parsed.baseId);
    if (!stObj) return false;
    return isMyStudent(stObj);
  };

  // Filter enrolled students from usersList
  const students = useMemo(() => {
    return usersList
      .filter(u => {
        if (u.role === 'teacher' || u.role === 'admin') return false;
        if (isInsanosUserRecord(u) || isGborgesUserRecord(u)) return false;
        if (!isStudentEnrolled(u)) return false;
        return isMyStudent(u);
      })
      .sort((a, b) => (a.name || "").localeCompare(b.name || ""));
  }, [usersList, currentUser]);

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

  // Form states for editing student enrollment details
  const [studentFormData, setStudentFormData] = useState({
    id: "",
    name: "",
    email: "",
    phone: "",
    whatsapp: "",
    cpf: "",
    address: "",
    birthDate: "",
    courses: ["Violão"] as string[],
    instrument: "Violão",
    level: "Iniciante",
    modality: "Presencial",
    enrollmentStatus: "Ativa",
    billingCycle: "Mensal" as "Semanal" | "Mensal" | "Anual",
    tuitionValue: 150,
    dueDay: 10,
    firstDueMonth: getDefaultNextMonthKey(),
    contractedCourse: "",
    teacher: "", // Removed default value to require explicit choice from user
    pedagogicalNotes: "",
    learningObjectives: "",
    photoUrl: ""
  });

  // Real-time Firestore subscription to "schedules" collection
  useEffect(() => {
    const schedulesCol = collection(db, "schedules");
    const unsubscribe = onSnapshot(schedulesCol, (snapshot) => {
      const data: Record<string, any> = {};
      snapshot.forEach((doc) => {
        data[doc.id] = doc.data();
      });
      setScheduleSlots(data);
      setLoading(false);
    }, (error) => {
      console.error("Erro assíncrono ao escutar cronograma:", error);
      toast.error("Não foi possível carregar os horários em tempo real.");
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  // Real-time subscription to sanitized Prof. Ronan availability locks (never exposes school/student details)
  useEffect(() => {
    const locksCol = collection(db, "ronan_availability_locks");
    const unsubscribe = onSnapshot(
      locksCol,
      (snapshot) => {
        const map: Record<string, { blocked?: boolean }> = {};
        snapshot.forEach((docSnap) => {
          map[docSnap.id] = docSnap.data() as { blocked?: boolean };
        });
        setAvailabilityLocks(map);
      },
      (error) => {
        console.warn("Aviso ao escutar bloqueios de disponibilidade:", error);
      }
    );
    return () => unsubscribe();
  }, []);

  // When a slot is opened for editing, initialize form states
  const openEditSlot = (day: string, hour: string) => {
    const docId = getSlotDocId(day, hour);
    const existingSlot = scheduleSlots[docId] || {};
    
    setEditingSlot({ day, hour });
    setActivity(existingSlot.activity || "");
    setSlotNotes(existingSlot.notes || "");
    setSlotStudents(existingSlot.studentIds || []);
    setNewStudentToAdd("");
    setCustomStudentName("");
    setCustomStudentInstrument("");
    setLessonTypeEntry("normal");
    setShowDeleteConfirm(false);
  };

  // Save the current slot data to Firestore
  const handleSaveSlot = async () => {
    if (!editingSlot) return;
    
    const canEdit = isAdmin || isTeacher;
    if (!canEdit) {
      toast.error("Permissão de salvamento negada. Apenas administradores ou professores podem gravar alterações.");
      return;
    }
    const docId = getSlotDocId(editingSlot.day, editingSlot.hour);
    
    try {
      // Automatic commits of pending student selections/text inputs to avoid user confusion
      const currentEditedList = [...slotStudents];
      
      const trimmedCustom = customStudentName.trim();
      if (trimmedCustom) {
        const customValue = encodeSlotStudentEntry({
          isCustom: true,
          lessonType: lessonTypeEntry,
          customName: trimmedCustom,
          customInstrument: customStudentInstrument,
        });
        if (!currentEditedList.some((entry) => isSameSlotStudentTarget(entry, customValue))) {
          currentEditedList.push(customValue);
        }
      }

      if (newStudentToAdd) {
        const encodedRegistered = encodeSlotStudentEntry({
          isCustom: false,
          lessonType: lessonTypeEntry,
          baseId: newStudentToAdd,
        });
        if (!currentEditedList.some((entry) => isSameSlotStudentTarget(entry, encodedRegistered))) {
          currentEditedList.push(encodedRegistered);
        }
      }

      const existingSlot = scheduleSlots[docId] || {};
      const existingStudentIds = existingSlot.studentIds || [];
      const isSlotLockedForRonan = Boolean(availabilityLocks[docId]?.blocked);

      // Determine students belonging to other teachers in this slot to preserve them
      const otherTeachersStudents = existingStudentIds.filter((id: string) => !isMyStudentId(id));

      // Filter currentEditedList to contain only the students belonging to the current teacher (or all if admin)
      const myEditedStudents = currentEditedList.filter((id: string) => isMyStudentId(id));

      // Prevent adding Ronan / new bookings into a slot locked by external schedule
      if (isSlotLockedForRonan) {
        const previousMine = existingStudentIds.filter((id: string) => isMyStudentId(id));
        const addedIds = myEditedStudents.filter(
          (id: string) => !previousMine.some((prevId: string) => isSameSlotStudentTarget(prevId, id))
        );

        if (isGborgesOwner && addedIds.length > 0) {
          toast.error("Este horário está indisponível na IMO pois há aluno marcado em sua agenda particular (Gborges / Insanos).");
          return;
        }
        if (!isGborgesOwner && addedIds.some((id: string) => isStudentAssignedToRonan(id))) {
          toast.error("O Prof. Ronan está indisponível neste dia e horário.");
          return;
        }
      }

      // Combine both lists so other teachers' students are preserved intact
      const finalStudentIds = [...otherTeachersStudents, ...myEditedStudents];

      // Protect activity and notes: teachers cannot update them
      const finalActivity = isTeacher ? (existingSlot.activity || "") : activity.trim();
      const finalNotes = isTeacher ? (existingSlot.notes || "") : slotNotes.trim();

      const slotRef = doc(db, "schedules", docId);
      await setDoc(slotRef, {
        id: docId,
        day: editingSlot.day,
        hourRange: editingSlot.hour,
        activity: finalActivity,
        notes: finalNotes,
        studentIds: finalStudentIds,
        updatedAt: new Date().toISOString()
      }, { merge: true });

      toast.success("Horário atualizado com sucesso!");
      setEditingSlot(null);
      setCustomStudentName("");
      setCustomStudentInstrument("");
      setNewStudentToAdd("");
      setLessonTypeEntry("normal");
    } catch (error: any) {
      console.error("Erro ao salvar horário no Firestore:", error);
      toast.error(`Erro ao salvar: ${error?.message || "Erro desconhecido"}`);
    }
  };

  // Delete the schedule slot document (Request 2)
  const handleDeleteSlot = async () => {
    if (!editingSlot) return;
    if (!isAdmin) {
      toast.error("Permissão negada. Apenas administradores podem excluir horários.");
      return;
    }
    
    if (!showDeleteConfirm) {
      setShowDeleteConfirm(true);
      toast.warning("Atenção! Clique de novo no botão vermelho 'CONFIRMAR EXCLUSÃO?' para limpar este horário!");
      return;
    }

    const docId = getSlotDocId(editingSlot.day, editingSlot.hour);
    try {
      await deleteDoc(doc(db, "schedules", docId));
      toast.success("Horário excluído com sucesso e liberado!");
      setEditingSlot(null);
      setShowDeleteConfirm(false);
    } catch (error: any) {
      console.error("Erro ao excluir horário do Firestore:", error);
      toast.error(`Erro ao excluir horário: ${error?.message || "Erro desconhecido"}`);
    }
  };

  // Add individual student to edit slot list
  const addStudentToEditingSlot = (type: "registered" | "custom") => {
    if (editingSlot) {
      const slotId = getSlotDocId(editingSlot.day, editingSlot.hour);
      if (availabilityLocks[slotId]?.blocked) {
        if (isGborgesOwner) {
          toast.error("Horário indisponível: você já possui aula marcada na agenda particular (Gborges / Insanos) neste horário.");
          return;
        }
        if (type === "registered" && newStudentToAdd && isStudentAssignedToRonan(newStudentToAdd)) {
          toast.error("O Prof. Ronan está indisponível neste dia e horário.");
          return;
        }
      }
    }

    if (type === "registered") {
      if (!newStudentToAdd) return;
      const encoded = encodeSlotStudentEntry({
        isCustom: false,
        lessonType: lessonTypeEntry,
        baseId: newStudentToAdd,
      });
      if (slotStudents.some((entry) => isSameSlotStudentTarget(entry, encoded))) {
        toast.error("Este aluno já está escalado para este horário.");
        return;
      }
      setSlotStudents(prev => [...prev, encoded]);
      setNewStudentToAdd("");
      setLessonTypeEntry("normal");
    } else {
      const trimmedCustom = customStudentName.trim();
      if (!trimmedCustom) {
        toast.error("Escreva o nome do aluno avulso.");
        return;
      }
      const customValue = encodeSlotStudentEntry({
        isCustom: true,
        lessonType: lessonTypeEntry,
        customName: trimmedCustom,
        customInstrument: customStudentInstrument,
      });
      if (slotStudents.some((entry) => isSameSlotStudentTarget(entry, customValue))) {
        toast.error("Este aluno avulso já está escalado para este horário.");
        return;
      }
      setSlotStudents(prev => [...prev, customValue]);
      setCustomStudentName("");
      setCustomStudentInstrument("");
      setLessonTypeEntry("normal");
    }
  };

  // Change lesson type (Normal / Reposição / Experimental) for an already-allocated student in the modal
  const changeStudentLessonTypeInEditingSlot = (rawEntry: string, nextType: SlotLessonType) => {
    if (isTeacher && !isMyStudentId(rawEntry)) {
      toast.error("Você não tem permissão para alterar alunos de outros professores.");
      return;
    }
    setSlotStudents(prev =>
      prev.map((entry) => (entry === rawEntry ? setSlotEntryLessonType(entry, nextType) : entry))
    );
  };

  // Remove individual student from edit slot list
  const removeStudentFromEditingSlot = (studentId: string) => {
    if (isTeacher && !isMyStudentId(studentId)) {
      toast.error("Você não tem permissão para remover alunos de outros professores.");
      return;
    }
    setSlotStudents(prev => prev.filter(id => id !== studentId));
  };

  // Open the student enrollment dashboard for view & edit
  const handleOpenStudentMatricula = (studentId: string) => {
    if (isTeacher && !isMyStudentId(studentId)) {
      toast.error("Acesso negado. Você só tem permissão para visualizar a ficha de matrícula de seus próprios alunos.");
      return;
    }
    const student = usersList.find(u => u.id === studentId || u.uid === studentId);
    if (!student) {
      toast.error("Ficha do aluno não encontrada.");
      return;
    }
    setSelectedStudent(student);
    setIsEditingEnrollment(false); // view-only mode first

    setStudentFormData({
      id: student.id || student.uid || "",
      name: student.name || "",
      email: student.email || "",
      phone: student.phone || "",
      whatsapp: student.whatsapp || "",
      cpf: student.cpf || "",
      address: student.address || "",
      birthDate: student.birthDate || "",
      courses: parseCoursesList(student.courses, student.instrument, "Violão"),
      instrument: formatCoursesSummary(
        parseCoursesList(student.courses, student.instrument, "Violão"),
        "Violão",
        400
      ),
      level: student.level || "Iniciante",
      modality: student.modality || "Presencial",
      enrollmentStatus: student.enrollmentStatus || "Ativa",
      billingCycle: (student.billingCycle as "Semanal" | "Mensal" | "Anual") || "Mensal",
      tuitionValue: Number(student.tuitionValue) || 150,
      dueDay: Number(student.dueDay) || 10,
      firstDueMonth:
        resolveEffectiveFirstDueMonth(
          student.firstDueMonth,
          student.enrollmentDate || student.createdAt
        ) || getDefaultNextMonthKey(),
      contractedCourse: student.contractedCourse || "Curso de Performance Prática",
      teacher: student.teacher || "Prof. Ronan Barbosa",
      pedagogicalNotes: student.pedagogicalNotes || "",
      learningObjectives: student.learningObjectives || "",
      photoUrl: student.photoUrl || ""
    });
  };

  // Apply enrollment updates to the student documents in Firebase
  const handleSaveStudentEnrollment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) {
      toast.error("Apenas administradores podem fazer alterações nas fichas dos alunos.");
      return;
    }
    if (!studentFormData.id) return;

    const cleanCourses = sanitizeCoursesList(studentFormData.courses);
    if (cleanCourses.length === 0) {
      toast.error("Selecione ao menos 1 curso/instrumento para o aluno.");
      return;
    }
    const formattedInstrument = formatCoursesSummary(cleanCourses, "Violão", 400);

    try {
      const studentDocRef = doc(db, "users", studentFormData.id);
      const updatePayload = {
        name: studentFormData.name,
        phone: studentFormData.phone,
        whatsapp: studentFormData.whatsapp,
        cpf: studentFormData.cpf,
        address: studentFormData.address,
        birthDate: studentFormData.birthDate,
        courses: cleanCourses,
        instrument: formattedInstrument,
        level: studentFormData.level,
        modality: studentFormData.modality,
        enrollmentStatus: studentFormData.enrollmentStatus,
        billingCycle: studentFormData.billingCycle,
        tuitionValue: Number(studentFormData.tuitionValue) || 150,
        dueDay: Number(studentFormData.dueDay) || 10,
        firstDueMonth: isValidMonthKey(studentFormData.firstDueMonth)
          ? studentFormData.firstDueMonth
          : getDefaultNextMonthKey(),
        contractedCourse: studentFormData.contractedCourse,
        teacher: studentFormData.teacher,
        pedagogicalNotes: studentFormData.pedagogicalNotes,
        learningObjectives: studentFormData.learningObjectives
      };

      await updateDoc(studentDocRef, updatePayload);
      toast.success("Ficha de matrícula atualizada com sucesso no IMO!");
      
      // Update local state copy so display refreshes instantly
      setSelectedStudent((prev: any) => ({
        ...prev,
        ...updatePayload
      }));
      setIsEditingEnrollment(false);
    } catch (error: any) {
      console.error("Erro ao atualizar matrícula:", error);
      toast.error(`Erro ao atualizar dados: ${error?.message || "Erro desconhecido"}`);
    }
  };

  // Pre-determined tags/genres of physical lessons for fast selection
  const QUICK_ACTIVITIES = [
    "Teoria I", "Teoria II", "Violão Clás.", "Violão Inic.", "Teclado Av.", 
    "Percepção", "Téc. Vocal", "Coral", "Prod. Musical", "Bateria Pop", "Batalha Teórica",
    "ALMOÇO", "FECHADO", "Treino Livre", "Manutenção", "Audições"
  ];

  return (
    <div id="schedule-board-root" className="bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-2xl sm:rounded-3xl overflow-hidden p-2.5 sm:p-5 md:p-8 space-y-6 sm:space-y-8 shadow-inner transition-all duration-300 w-full max-w-full">
      
      {/* Brand Header */}
      <div className="flex flex-col lg:flex-row items-center justify-between gap-6 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-805 rounded-2xl p-6 shadow-sm">
        <div className="flex items-center gap-4">
          <div className="h-16 w-16 rounded-2xl ring-2 ring-amber-500/20 overflow-hidden shrink-0 shadow">
            <img 
              src="https://i.ibb.co/WpdzQc0m/Untitled-design-1.jpg" 
              alt="IMO Logo" 
              className="w-full h-full object-cover"
              referrerPolicy="no-referrer"
            />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-black uppercase tracking-widest bg-amber-500 text-zinc-950 px-2 py-0.5 rounded-full">SISTEMA IMO</span>
              <span className="text-[10px] font-bold uppercase tracking-widest bg-indigo-500/10 text-indigo-500 dark:text-indigo-400 border border-indigo-500/15 px-2 py-0.5 rounded-full">PRO-BOARD</span>
            </div>
            <h1 className="text-2xl font-black text-zinc-900 dark:text-zinc-100 flex items-center gap-2 mt-1">
              <Calendar className="h-6 w-6 text-amber-500" />
              CRONOGRAMA & HORÁRIOS SEMANAIS
            </h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Grade completa de agendamentos de aulas Práticas e Teóricas de Segunda a Domingo.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="text-left bg-zinc-150/50 dark:bg-zinc-800/40 p-3 rounded-xl border border-zinc-200/50 dark:border-zinc-800">
            <span className="text-[9px] uppercase font-bold text-zinc-400 block tracking-wider">Total de Alunos</span>
            <span className="text-lg font-black text-amber-500">{students.length} matriculados</span>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="flex flex-col items-center justify-center py-20">
          <Clock className="h-12 w-12 text-amber-500 animate-spin mb-4" />
          <p className="text-zinc-500 dark:text-zinc-400 font-extrabold text-sm uppercase tracking-widest">Carregando quadro de horários...</p>
        </div>
      ) : (
        <div className="space-y-4 w-full max-w-full">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <p className="text-xs font-bold text-zinc-500 uppercase tracking-widest flex items-center gap-1.5">
              <Clock className="h-4 w-4 text-emerald-500 shrink-0" />
              Toque em qualquer célula de horário para editar, agendar alunos e adicionar observações.
            </p>
            <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold">
              <span className="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-300">
                <span className="h-2.5 w-2.5 rounded-full bg-amber-500 inline-block" />
                Aula Regular
              </span>
              <span className="inline-flex items-center gap-1.5 text-sky-700 dark:text-sky-300">
                <span className="h-2.5 w-2.5 rounded-full bg-sky-500 inline-block" />
                Reposição de Aula
              </span>
              <span className="inline-flex items-center gap-1.5 text-violet-700 dark:text-violet-300">
                <span className="h-2.5 w-2.5 rounded-full bg-violet-500 inline-block" />
                Aula Experimental
              </span>
              <span className="inline-flex items-center gap-1.5 text-rose-600 dark:text-rose-400">
                <span className="h-2.5 w-2.5 rounded-full bg-rose-500 inline-block" />
                Indisponível
              </span>
            </div>
          </div>

          {/* Mobile Swipe Assistance Banner */}
          <div className="flex lg:hidden items-center justify-between gap-2 bg-amber-500/10 text-amber-800 dark:text-amber-400 p-3 rounded-2xl border border-amber-500/20 shadow-sm select-none">
            <span className="flex items-center gap-2 text-[10px] font-black uppercase tracking-wider">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-500 animate-pulse shrink-0 block" />
              Deslize para os lados para ver todos os dias da semana ou use o filtro abaixo ↔
            </span>
          </div>

          {/* Quick filter tabs for phone/mobile viewing to avoid cutoff */}
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-3.5 rounded-2xl shadow-sm space-y-2.5 select-none">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase text-zinc-400 dark:text-zinc-500 tracking-wider">Visualização do Cronograma:</span>
              <span className="text-[10px] font-black uppercase tracking-widest text-amber-600 dark:text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded-full border border-amber-500/15">
                {selectedDayFilter === "Todos" ? "Semana Completa" : `Filtrado: ${selectedDayFilter}`}
              </span>
            </div>
            <div className="flex flex-row overflow-x-auto gap-1.5 pb-1 select-none scrollbar-thin scrollbar-thumb-zinc-300 dark:scrollbar-thumb-zinc-700">
              <button
                type="button"
                onClick={() => setSelectedDayFilter("Todos")}
                className={`py-1.5 px-3 rounded-xl text-xs font-black uppercase tracking-wider transition-all duration-200 whitespace-nowrap shrink-0 ${
                  selectedDayFilter === "Todos"
                    ? "bg-amber-500 text-zinc-950 font-black shadow-md ring-2 ring-amber-500/15 scale-[1.01]"
                    : "bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 hover:bg-zinc-200/60"
                }`}
              >
                Todos (Grade Completa)
              </button>
              {DAYS.map(day => (
                <button
                  key={day}
                  type="button"
                  onClick={() => setSelectedDayFilter(day)}
                  className={`py-1.5 px-3 rounded-xl text-xs font-black uppercase tracking-wider transition-all duration-200 whitespace-nowrap shrink-0 ${
                    selectedDayFilter === day
                      ? "bg-amber-500 text-zinc-950 font-black shadow-md ring-2 ring-amber-500/15 scale-[1.01]"
                      : "bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 hover:bg-zinc-200/60"
                  }`}
                >
                  {day}
                </button>
              ))}
            </div>
          </div>

          {/* Schedule Grid styled exactly like the provided image */}
          <div className="w-full max-w-full overflow-x-auto border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-xl bg-white dark:bg-zinc-900 touch-pan-x scrollbar-thin scrollbar-thumb-zinc-300 dark:scrollbar-thumb-zinc-700">
            <table className={`w-full text-left border-collapse ${selectedDayFilter === "Todos" ? "min-w-[1100px]" : "w-full"}`}>
              <thead>
                <tr className="bg-gradient-to-r from-amber-500 to-amber-600 dark:from-zinc-800 dark:to-zinc-800 text-white select-none">
                  <th className="py-4 px-4 font-black uppercase text-xs tracking-wider border-r border-amber-600/40 dark:border-zinc-700 w-[135px] text-center shadow-inner">
                    ⏰ Horário
                  </th>
                  {DAYS.filter(day => selectedDayFilter === "Todos" || selectedDayFilter === day).map(day => (
                    <th key={day} className="py-4 px-4 font-black uppercase text-xs tracking-wider border-r border-amber-600/30 dark:border-zinc-700/50 text-center">
                      {day}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800 bg-white dark:bg-zinc-900/50 text-xs">
                {HOUR_RANGES.map((hourRange) => {
                  return (
                    <tr 
                      key={hourRange} 
                      className="hover:bg-zinc-50/70 dark:hover:bg-zinc-800/30 transition-colors"
                    >
                      {/* Left Hour cell - Enhanced for dark, prominent, high-contrast visibility */}
                      <td className="py-3 px-2.5 text-center border-r-2 border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-950/80 align-middle select-none">
                        <div className="inline-flex items-center justify-center w-full px-2 py-1.5 rounded-xl bg-white dark:bg-zinc-900 text-zinc-950 dark:text-zinc-50 font-black font-mono text-xs sm:text-sm tracking-tight border-2 border-zinc-300 dark:border-zinc-700 shadow-sm">
                          {hourRange}
                        </div>
                      </td>

                      {/* Days columns */}
                      {DAYS.filter(day => selectedDayFilter === "Todos" || selectedDayFilter === day).map(day => {
                        const cellDocId = getSlotDocId(day, hourRange);
                        const cellData = scheduleSlots[cellDocId] || {};
                        const cellActivity = cellData.activity || "";
                        const cellNotes = cellData.notes || "";
                        const cellStudentIds: string[] = cellData.studentIds || [];
                        const isExternallyLocked = Boolean(availabilityLocks[cellDocId]?.blocked);

                        // Build a custom display helper
                        const isSpecialBlock = cellActivity === "ALMOÇO" || cellActivity === "FECHADO";
                        const parsedEntries = cellStudentIds.map((id) => parseSlotStudentEntry(id));
                        const hasMakeupHere = parsedEntries.some(
                          (p, idx) => p.isMakeup && (!isTeacher || isMyStudentId(cellStudentIds[idx]))
                        );
                        const hasTrialHere = parsedEntries.some(
                          (p, idx) => p.isTrial && (!isTeacher || isMyStudentId(cellStudentIds[idx]))
                        );
                        const hasRegularHere = parsedEntries.some(
                          (p, idx) =>
                            p.lessonType === "normal" ||
                            (isTeacher && !isMyStudentId(cellStudentIds[idx]))
                        );

                        return (
                          <td 
                            key={day} 
                            onClick={() => openEditSlot(day, hourRange)}
                            className={`p-2.5 border-r border-zinc-200 dark:border-zinc-800 align-top cursor-pointer relative group transition-all duration-200 min-h-[90px] h-[95px] ${selectedDayFilter === "Todos" ? "max-w-[165px]" : "w-auto"} ${
                              isExternallyLocked
                                ? "bg-rose-500/10 hover:bg-rose-500/15 border-l-2 border-l-rose-500"
                                : isSpecialBlock 
                                  ? "bg-zinc-100/55 dark:bg-zinc-800/30 select-none" 
                                  : cellStudentIds.length > 0 
                                    ? hasTrialHere && !hasRegularHere && !hasMakeupHere
                                      ? "bg-violet-500/10 hover:bg-violet-500/15 border-l-2 border-l-violet-500"
                                      : hasMakeupHere && !hasRegularHere && !hasTrialHere
                                        ? "bg-sky-500/10 hover:bg-sky-500/15 border-l-2 border-l-sky-500"
                                        : hasTrialHere
                                          ? "bg-amber-500/5 hover:bg-amber-500/10 border-l-2 border-l-violet-500"
                                          : hasMakeupHere
                                            ? "bg-amber-500/5 hover:bg-amber-500/10 border-l-2 border-l-sky-500"
                                            : "bg-amber-500/5 hover:bg-amber-500/10 border-l-2 border-l-amber-500" 
                                    : "hover:bg-amber-500/10"
                            }`}
                          >
                            {/* Edit indicator on hover */}
                            <div className="absolute right-1 top-1.5 opacity-0 group-hover:opacity-100 transition-opacity bg-zinc-900/80 dark:bg-zinc-700 p-1 rounded-md text-white">
                              <Edit3 className="h-2.5 w-2.5" />
                            </div>

                            {/* Cell Content */}
                            <div className="space-y-1.5 flex flex-col justify-between h-full min-h-[60px]">
                              <div>
                                {isExternallyLocked && (
                                  <div className="flex items-center gap-1 font-black text-[9px] uppercase px-1.5 py-1 rounded bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/25 mb-1">
                                    <Lock className="h-2.5 w-2.5 shrink-0" />
                                    <span className="truncate">
                                      {isGborgesOwner ? "Indisponível (Agenda Externa)" : "Indisponível (Ronan)"}
                                    </span>
                                  </div>
                                )}
                                {cellActivity ? (
                                  <span className={`inline-block font-black text-[10px] uppercase px-2 py-0.5 rounded-md tracking-wider leading-none mb-1 ${
                                    cellActivity === "ALMOÇO"
                                      ? "bg-blue-500/10 text-blue-600 dark:text-blue-400"
                                      : cellActivity === "FECHADO"
                                        ? "bg-red-500/10 text-red-600 dark:text-red-400"
                                        : "bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200"
                                  }`}>
                                    {cellActivity}
                                  </span>
                                ) : !isExternallyLocked ? (
                                  <span className="text-[10px] text-zinc-300 dark:text-zinc-700 italic font-medium">Vago</span>
                                ) : null}

                                {/* Students scheduled inside */}
                                {cellStudentIds.length > 0 && (
                                  <div className="space-y-1 mt-1">
                                    {cellStudentIds.map(stId => {
                                      const isMine = isMyStudentId(stId);
                                      const parsed = parseSlotStudentEntry(stId);
                                      const findSt = parsed.isCustom
                                        ? null
                                        : usersList.find(u => u.id === parsed.baseId || u.uid === parsed.baseId);
                                      
                                      const stName = (!isMine && isTeacher)
                                        ? "Reservado"
                                        : (parsed.isCustom ? parsed.customName : (findSt ? findSt.name : "Aluno Sem Cadastro"));

                                      const stInstrument = (!isMine && isTeacher)
                                        ? ""
                                        : resolveSlotEntryInstrument(parsed, findSt);

                                      const isPrivateToOtherTeacher = !isMine && isTeacher;
                                      const showAsMakeup = !isPrivateToOtherTeacher && parsed.isMakeup;
                                      const showAsTrial = !isPrivateToOtherTeacher && parsed.isTrial;
                                      
                                      return (
                                        <div 
                                          key={stId} 
                                          onClick={(e) => {
                                            e.stopPropagation(); // Avoid opening the hour slot edit
                                            if (isPrivateToOtherTeacher) {
                                              toast.info("Horário reservado com aluno de outro professor.");
                                              return;
                                            }
                                            if (parsed.isCustom) {
                                              toast.info(`O aluno "${stName}" foi agendado de forma avulsa (sem matrícula ativa no sistema).`);
                                              return;
                                            }
                                            handleOpenStudentMatricula(parsed.baseId);
                                          }}
                                          className={`flex flex-col gap-0.5 font-bold px-1.5 py-1 rounded text-[11px] transition-colors ${
                                            isPrivateToOtherTeacher
                                              ? "text-zinc-500 bg-zinc-100 dark:bg-zinc-800 cursor-not-allowed"
                                              : showAsTrial
                                                ? "text-violet-900 dark:text-violet-100 bg-violet-500/15 dark:bg-violet-500/20 border border-violet-500/40 hover:bg-violet-500/25"
                                                : showAsMakeup
                                                  ? "text-sky-900 dark:text-sky-100 bg-sky-500/15 dark:bg-sky-500/20 border border-sky-500/40 hover:bg-sky-500/25"
                                                  : "text-amber-700 dark:text-amber-400 hover:underline hover:text-amber-900 bg-amber-500/10"
                                          }`}
                                          title={
                                            isPrivateToOtherTeacher
                                              ? "Horário privado"
                                              : `${stName}${stInstrument ? ` • ${stInstrument}` : ""}${showAsTrial ? " (Aula Experimental)" : showAsMakeup ? " (Reposição de Aula)" : ""}${parsed.isCustom ? " — Avulso" : " — Toque para ver a Ficha"}`
                                          }
                                        >
                                          <div className="flex items-center gap-1 min-w-0">
                                            <User className="h-2.5 w-2.5 shrink-0" />
                                            <span className="truncate flex-1">{stName}</span>
                                            {showAsTrial && (
                                              <span className="text-[8px] font-black uppercase px-1 py-0.5 rounded bg-violet-600 text-white leading-none shrink-0">
                                                Experimental
                                              </span>
                                            )}
                                            {showAsMakeup && (
                                              <span className="text-[8px] font-black uppercase px-1 py-0.5 rounded bg-sky-600 text-white leading-none shrink-0">
                                                Reposição
                                              </span>
                                            )}
                                          </div>
                                          {stInstrument && (
                                            <div className={`flex items-center gap-1 pl-3.5 text-[9.5px] font-semibold leading-tight min-w-0 ${
                                              showAsTrial
                                                ? "text-violet-700 dark:text-violet-300"
                                                : showAsMakeup
                                                  ? "text-sky-700 dark:text-sky-300"
                                                  : "text-amber-800/80 dark:text-amber-200/80"
                                            }`}>
                                              <Music className="h-2.5 w-2.5 shrink-0 opacity-80" />
                                              <span className="truncate">{stInstrument}</span>
                                            </div>
                                          )}
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>

                              {/* Tiny Notes snippet */}
                              {cellNotes && (
                                <p className="text-[10px] text-zinc-500 dark:text-zinc-400 italic line-clamp-2 border-t border-zinc-100 dark:border-zinc-800 pt-1 leading-tight select-none">
                                  {cellNotes}
                                </p>
                              )}
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between text-[11px] text-zinc-400 dark:text-zinc-500 gap-2 select-none">
            <p>💡 Toque no nome de um aluno na grade para ver sua ficha acadêmica ou financeira completa.</p>
            <p>🚀 Pratique diariamente • Dúvidas na secretaria</p>
          </div>
        </div>
      )}

      {/* MODAL 1: EDIT TIME SLOT */}
      {editingSlot && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setEditingSlot(null)} />
          
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl sm:rounded-3xl p-4 sm:p-6 shadow-2xl relative w-full max-w-lg z-10 space-y-4 sm:space-y-5 animate-in fade-in-50 zoom-in-95 duration-200 max-h-[92vh] overflow-y-auto scrollbar-thin scrollbar-thumb-zinc-300 dark:scrollbar-thumb-zinc-700">
            <button 
              onClick={() => setEditingSlot(null)}
              className="absolute right-4 top-4 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500 p-1.5 rounded-full transition-colors"
            >
              <X className="h-4 w-4" />
            </button>

            <div>
              <span className="text-[10px] font-black uppercase tracking-widest bg-amber-500/10 text-amber-600 dark:text-amber-400 px-2 py-0.5 rounded-full border border-amber-500/15">
                {(isAdmin || isTeacher) ? "Editar Programação" : "Visualizar Programação"}
              </span>
              <h3 className="text-base sm:text-lg font-black text-zinc-950 dark:text-zinc-50 flex flex-wrap items-center gap-2 mt-2">
                <Clock className="h-5 w-5 text-amber-500 shrink-0" />
                <span>{editingSlot.day} às</span>
                <span className="font-mono text-zinc-950 dark:text-white bg-zinc-100 dark:bg-zinc-800 px-2.5 py-1 rounded-xl border-2 border-zinc-300 dark:border-zinc-700 shadow-sm font-black">
                  {editingSlot.hour}
                </span>
              </h3>
            </div>

            {Boolean(availabilityLocks[getSlotDocId(editingSlot.day, editingSlot.hour)]?.blocked) && (
              <div className="bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/25 rounded-xl p-3 text-xs flex items-start gap-2 font-bold">
                <Lock className="h-4 w-4 shrink-0 mt-0.5" />
                <span>
                  {isGborgesOwner
                    ? "Horário indisponível no IMO: você já tem aula marcada em outra escola particular (Gborges / Mellodias / Insanos MC) neste horário."
                    : "Horário indisponível para o Prof. Ronan neste dia e horário."}
                </span>
              </div>
            )}

            {isTeacher && (
              <div className="bg-amber-500/10 text-amber-600 dark:text-amber-450 border border-amber-500/20 rounded-xl p-3 text-xs flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>Modo Professor: Você pode adicionar ou remover seus próprios alunos neste horário.</span>
              </div>
            )}

            {!isAdmin && !isTeacher && (
              <div className="bg-zinc-500/10 text-zinc-605 dark:text-zinc-400 border border-zinc-500/20 rounded-xl p-3 text-xs flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>Modo de Leitura (Gerais sem permissão de alteração)</span>
              </div>
            )}

            <div className="space-y-4">
              {/* Activity Name / Status */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-zinc-550 dark:text-zinc-400">Atividade / Conteúdo da Aula:</label>
                <input 
                  type="text"
                  placeholder="Ex: Teoria I, Guitarra Master, Treino Livre..."
                  value={activity}
                  onChange={(e) => setActivity(e.target.value)}
                  disabled={!isAdmin}
                  className="w-full bg-white dark:bg-zinc-950 border-2 border-zinc-400 dark:border-zinc-700 rounded-xl px-3.5 h-11 text-sm font-black focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 outline-none text-black dark:text-white placeholder-zinc-500 shadow-sm disabled:opacity-75 disabled:cursor-not-allowed"
                />
                
                {/* Speedy Selector Tag options */}
                {isAdmin && (
                  <div className="flex flex-wrap gap-1.5 mt-1.5">
                    {QUICK_ACTIVITIES.map(quick => (
                      <button
                        key={quick}
                        type="button"
                        onClick={() => setActivity(quick)}
                        className={`text-[10px] px-2 py-0.5 h-6 rounded-md font-bold uppercase transition-all ${
                          activity === quick 
                            ? "bg-amber-500 text-zinc-950 font-black" 
                            : "bg-zinc-150/60 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 hover:bg-zinc-200"
                        }`}
                      >
                        {quick}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Allocate Students */}
              <div className="space-y-1.5 pt-1 border-t border-zinc-100 dark:border-zinc-800">
                <label className="text-xs font-bold text-zinc-550 dark:text-zinc-400 flex items-center gap-1">
                  <UserCheck className="h-3.5 w-3.5 text-amber-500" />
                  Alunos Alocados neste Horário:
                </label>

                {/* Adding new student to slot */}
                {(isAdmin || isTeacher) && (
                  isGborgesOwner && Boolean(availabilityLocks[getSlotDocId(editingSlot.day, editingSlot.hour)]?.blocked) ? (
                    <div className="bg-rose-500/10 border border-rose-500/20 rounded-2xl p-3.5 text-xs text-rose-500 font-bold">
                      Agendamento bloqueado neste horário da IMO enquanto houver aula marcada em sua agenda particular (Gborges / Mellodias / Insanos MC).
                    </div>
                  ) : (
                  <div className="space-y-4 bg-zinc-50 dark:bg-zinc-800/40 p-3 sm:p-3.5 border border-zinc-200/60 dark:border-zinc-700/60 rounded-2xl">
                    
                    {/* Selector options header & Lesson Type (Normal / Reposição / Experimental) */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-zinc-500 uppercase tracking-wider">Tipo de Aula:</span>
                      <div className="inline-flex rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 p-0.5 gap-0.5">
                        {([
                          { value: "normal", label: "Aula Normal", activeCls: "bg-amber-500 text-zinc-950" },
                          { value: "reposicao", label: "Reposição", activeCls: "bg-sky-600 text-white" },
                          { value: "experimental", label: "Experimental", activeCls: "bg-violet-600 text-white" },
                        ] as const).map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => setLessonTypeEntry(opt.value)}
                            className={`px-2.5 py-1.5 rounded-lg text-[10px] font-black uppercase transition-all cursor-pointer ${
                              lessonTypeEntry === opt.value
                                ? `${opt.activeCls} shadow-sm`
                                : "text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3">
                      {/* OPTION A: REGISTERED STUDENT */}
                      <div className="space-y-1">
                        <span className="text-[10px] font-bold text-zinc-400 uppercase">Opção A: Aluno Matriculado</span>
                        <div className="flex gap-2">
                          <select
                            value={newStudentToAdd}
                            onChange={(e) => {
                              setNewStudentToAdd(e.target.value);
                              setCustomStudentName(""); // clear other option to avoid confusion
                              setCustomStudentInstrument("");
                            }}
                            className="flex-1 bg-white dark:bg-zinc-950 border-2 border-zinc-400 dark:border-zinc-700 rounded-xl px-3 h-11 text-xs font-black focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 outline-none text-zinc-950 dark:text-white shadow-sm"
                          >
                            <option value="">-- Escolher Aluno do Sistema... --</option>
                            {students.map(std => {
                              const isAlreadyHere = hasRegisteredStudentInSlotEntries(slotStudents, std.id);
                              const stdInstrument = formatCoursesSummary(
                                parseCoursesList(std.courses, std.instrument, ""),
                                "",
                                60
                              );
                              return (
                                <option key={std.id} value={std.id} disabled={isAlreadyHere}>
                                  {std.name}{stdInstrument ? ` — ${stdInstrument}` : ""} {isAlreadyHere ? "(Já agendado)" : ""}
                                </option>
                              );
                            })}
                          </select>
                          <Button
                            type="button"
                            onClick={() => addStudentToEditingSlot("registered")}
                            disabled={!newStudentToAdd}
                            className={`${
                              lessonTypeEntry === "experimental"
                                ? "bg-violet-600 hover:bg-violet-700 text-white"
                                : lessonTypeEntry === "reposicao"
                                  ? "bg-sky-600 hover:bg-sky-700 text-white"
                                  : "bg-amber-500 hover:bg-amber-600 text-zinc-950"
                            } font-black text-[10px] px-3.5 rounded-xl transition-all uppercase h-11 shrink-0 flex items-center gap-1 shadow-sm`}
                          >
                            <Plus className="h-3.5 w-3.5" />
                            {lessonTypeEntry === "experimental"
                              ? "Experimental"
                              : lessonTypeEntry === "reposicao"
                                ? "Reposição"
                                : "Encaixar"}
                          </Button>
                        </div>
                      </div>

                      <div className="relative flex items-center justify-center py-1">
                        <div className="absolute inset-0 flex items-center">
                          <div className="w-full border-t border-zinc-200 dark:border-zinc-700"></div>
                        </div>
                        <span className="relative px-3 text-[10px] font-bold uppercase bg-zinc-50 dark:bg-zinc-900 text-zinc-400">ou</span>
                      </div>

                      {/* OPTION B: CUSTOM NAME (NOT MATRICULATED) */}
                      <div className="space-y-1.5">
                        <span className="text-[10px] font-bold text-zinc-500 dark:text-zinc-400 uppercase">Opção B: Aluno Sem Cadastro (Avulso / Externo)</span>
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="text"
                            placeholder="Nome completo do aluno..."
                            value={customStudentName}
                            onChange={(e) => {
                              setCustomStudentName(e.target.value);
                              setNewStudentToAdd(""); // clear other option to avoid confusion
                            }}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                addStudentToEditingSlot("custom");
                              }
                            }}
                            className="flex-1 bg-white dark:bg-zinc-950 border-2 border-zinc-500 dark:border-zinc-600 rounded-xl px-3.5 h-11 text-sm font-black focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 outline-none text-zinc-900 dark:text-white placeholder-zinc-500 shadow-md"
                          />
                          <input
                            type="text"
                            placeholder="Instrumento (ex: Violão)"
                            value={customStudentInstrument}
                            onChange={(e) => setCustomStudentInstrument(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                addStudentToEditingSlot("custom");
                              }
                            }}
                            className="sm:w-44 bg-white dark:bg-zinc-950 border-2 border-zinc-400 dark:border-zinc-700 rounded-xl px-3 h-11 text-xs font-bold focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 outline-none text-zinc-900 dark:text-white placeholder-zinc-500 shadow-sm"
                          />
                          <Button
                            type="button"
                            onClick={() => addStudentToEditingSlot("custom")}
                            disabled={!customStudentName.trim()}
                            className={`${
                              lessonTypeEntry === "experimental"
                                ? "bg-violet-600 hover:bg-violet-700 text-white"
                                : lessonTypeEntry === "reposicao"
                                  ? "bg-sky-600 hover:bg-sky-700 text-white"
                                  : "bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-white"
                            } text-[10px] px-3 sm:px-3.5 rounded-xl transition-all font-black uppercase h-11 shrink-0 flex items-center justify-center gap-1 shadow-sm`}
                          >
                            <Plus className="h-3.5 w-3.5" />
                            {lessonTypeEntry === "experimental"
                              ? "Experimental"
                              : lessonTypeEntry === "reposicao"
                                ? "Reposição"
                                : "Adicionar"}
                          </Button>
                        </div>
                      </div>
                    </div>
                  </div>
                  )
                )}

                {/* Display allocated students */}
                <div className="mt-2 text-xs border border-zinc-100 dark:border-zinc-800 rounded-xl overflow-hidden divide-y divide-zinc-100 dark:divide-zinc-800/80 bg-zinc-50/50 dark:bg-zinc-900">
                  {slotStudents.length === 0 ? (
                    <p className="p-3 text-center text-zinc-400 text-[11px] italic">Nenhum aluno cadastrado para este horário.</p>
                  ) : (
                    slotStudents.map(stId => {
                      const isMine = isMyStudentId(stId);
                      const parsed = parseSlotStudentEntry(stId);
                      const stObj = parsed.isCustom
                        ? null
                        : usersList.find(u => u.id === parsed.baseId || u.uid === parsed.baseId);
                      
                      const stName = (!isMine && isTeacher)
                        ? "Reservado"
                        : (parsed.isCustom ? parsed.customName : (stObj ? stObj.name : "Aluno Excluído"));

                      const stInstrument = (!isMine && isTeacher)
                        ? ""
                        : resolveSlotEntryInstrument(parsed, stObj);
                        
                      const detailText = (!isMine && isTeacher)
                        ? "Privado"
                        : (parsed.isCustom ? "Avulso" : (stObj?.email || "Sem-Email"));
                        
                      return (
                        <div
                          key={stId}
                          className={`p-2.5 px-3 flex items-center justify-between gap-2 ${
                            parsed.isTrial && (!isTeacher || isMine)
                              ? "bg-violet-500/10"
                              : parsed.isMakeup && (!isTeacher || isMine)
                                ? "bg-sky-500/10"
                                : ""
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-extrabold text-[#333333] dark:text-zinc-200 truncate">
                                {stName}
                              </span>
                              {parsed.isTrial && (!isTeacher || isMine) && (
                                <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-violet-600 text-white">
                                  Experimental
                                </span>
                              )}
                              {parsed.isMakeup && (!isTeacher || isMine) && (
                                <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-sky-600 text-white">
                                  Reposição
                                </span>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-2 text-[10px] text-zinc-500 dark:text-zinc-400">
                              {stInstrument && (
                                <span className="inline-flex items-center gap-1 font-bold text-amber-700 dark:text-amber-300">
                                  <Music className="h-2.5 w-2.5" />
                                  {stInstrument}
                                </span>
                              )}
                              <span className="font-mono text-[9px] text-zinc-400">({detailText})</span>
                            </div>
                          </div>
                          {(isAdmin || (isTeacher && isMine)) && (
                            <div className="flex items-center gap-1 shrink-0">
                              <div className="inline-flex rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 p-0.5 gap-0.5">
                                {([
                                  { value: "normal", label: "Normal", activeCls: "bg-amber-500 text-zinc-950" },
                                  { value: "reposicao", label: "Rep.", activeCls: "bg-sky-600 text-white" },
                                  { value: "experimental", label: "Exp.", activeCls: "bg-violet-600 text-white" },
                                ] as const).map((opt) => (
                                  <button
                                    key={opt.value}
                                    type="button"
                                    onClick={() => changeStudentLessonTypeInEditingSlot(stId, opt.value)}
                                    className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase transition-colors cursor-pointer ${
                                      parsed.lessonType === opt.value
                                        ? opt.activeCls
                                        : "text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                                    }`}
                                    title={
                                      opt.value === "normal"
                                        ? "Aula Normal"
                                        : opt.value === "reposicao"
                                          ? "Reposição de Aula"
                                          : "Aula Experimental"
                                    }
                                  >
                                    {opt.label}
                                  </button>
                                ))}
                              </div>
                              <button
                                type="button"
                                onClick={() => removeStudentFromEditingSlot(stId)}
                                className="p-1 hover:bg-red-500/10 text-red-500 rounded-md transition-colors"
                                title="Remover deste horário"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Observation notes */}
              <div className="space-y-1.5 pt-1 border-t border-zinc-100 dark:border-zinc-800">
                <label className="text-xs font-bold text-zinc-550 dark:text-zinc-400">Observações deste Horário:</label>
                <textarea
                  placeholder="Escreva detalhes como: reposição de aula, observação de sala vazia, observação de conteúdo ou aviso importante..."
                  value={slotNotes}
                  onChange={(e) => setSlotNotes(e.target.value)}
                  disabled={!isAdmin}
                  rows={3}
                  className="w-full bg-zinc-100 dark:bg-zinc-950 border-2 border-zinc-300 dark:border-zinc-750 rounded-xl p-3 text-xs font-bold focus:ring-2 focus:ring-amber-500 outline-none text-zinc-950 dark:text-white placeholder-zinc-500 resize-none disabled:opacity-75 disabled:cursor-not-allowed"
                />
              </div>
            </div>

            {/* Actions */}
            <div className="flex items-center gap-3 justify-between pt-3 border-t border-zinc-100 dark:border-zinc-805 w-full">
              {isAdmin ? (
                <Button
                  onClick={handleDeleteSlot}
                  className={`font-extrabold text-xs uppercase tracking-wider rounded-xl h-10 px-4 flex items-center gap-2 transition-all duration-300 ${
                    showDeleteConfirm 
                      ? "bg-red-600 hover:bg-red-700 text-white animate-pulse" 
                      : "bg-red-500/10 hover:bg-red-600 hover:text-white text-red-500"
                  }`}
                  title={showDeleteConfirm ? "Clique para REALMENTE apagar tudo deste horário" : "Excluir todas as informações deste horário e deixá-lo vago"}
                >
                  <Trash2 className="h-4 w-4" />
                  {showDeleteConfirm ? "CONFIRMAR EXCLUSÃO?" : "Limpar / Excluir Horário"}
                </Button>
              ) : (
                <div />
              )}
              
              <div className="flex items-center gap-3">
                <Button
                  variant="ghost"
                  onClick={() => setEditingSlot(null)}
                  className="rounded-xl h-10 text-xs font-bold px-4"
                >
                  Voltar
                </Button>
                {(isAdmin || isTeacher) && (
                  <Button
                    onClick={handleSaveSlot}
                    className="bg-amber-500 hover:bg-amber-600 text-zinc-950 font-black text-xs uppercase tracking-wider rounded-xl h-10 px-5 flex items-center gap-2"
                  >
                    <Save className="h-4 w-4" />
                    Salvar Horário
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: VIEW & EDIT STUDENT ENROLLMENT DATA (DETALHES DA MATRÍCULA COM OPCOES DE SEVAL, MENSAL E ANUAL) */}
      {selectedStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/70 backdrop-blur-md" onClick={() => setSelectedStudent(null)} />
          
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-6 md:p-8 shadow-2xl relative w-full max-w-2xl z-10 max-h-[90vh] overflow-y-auto space-y-6 animate-in fade-in-50 zoom-in-95 duration-200">
            <button 
              onClick={() => setSelectedStudent(null)}
              className="absolute right-4 top-4 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500 p-1.5 rounded-full transition-colors"
            >
              <X className="h-4 w-4" />
            </button>

            {/* Profile Header */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-zinc-100 dark:border-zinc-805">
              <div className="flex items-center gap-3.5">
                <div className="h-14 w-14 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center font-black text-2xl border border-amber-500/20 overflow-hidden">
                  {studentFormData.photoUrl ? (
                    <img src={studentFormData.photoUrl} alt="Avatar" className="h-full w-full object-cover" />
                  ) : (
                    <span>{studentFormData.name.charAt(0).toUpperCase()}</span>
                  )}
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[9px] font-black uppercase tracking-widest bg-amber-500 text-zinc-950 px-2 py-0.5 rounded-full">MATRÍCULA IMO</span>
                    <span className={`text-[9px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full ${
                      studentFormData.enrollmentStatus === 'Ativa'
                        ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/15'
                        : 'bg-zinc-150 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400 shadow-inner'
                    }`}>
                      {studentFormData.enrollmentStatus}
                    </span>
                  </div>
                  <h3 className="text-xl font-black text-zinc-900 dark:text-zinc-100 mt-1">{studentFormData.name}</h3>
                  <p className="text-xs text-zinc-400">{studentFormData.email}</p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {!isEditingEnrollment && isAdmin && (
                  <Button
                    onClick={() => setIsEditingEnrollment(true)}
                    className="bg-amber-500 hover:bg-amber-600 text-zinc-950 font-black text-xs uppercase tracking-wider rounded-xl h-10 px-4 flex items-center gap-1.5 shadow"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    Editar Matrícula
                  </Button>
                )}
                {isEditingEnrollment && (
                  <Button
                    onClick={() => setIsEditingEnrollment(false)}
                    variant="ghost"
                    className="rounded-xl h-10 text-xs font-bold px-4"
                  >
                    Visualizar Ficha
                  </Button>
                )}
              </div>
            </div>

            {/* FORM FOR SAVING / UPDATING ENROLLMENT AND BILLING CONFIGURATION */}
            <form onSubmit={handleSaveStudentEnrollment} className="space-y-6">
              
              {/* DISPLAY MODE */}
              {!isEditingEnrollment && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs text-zinc-650 dark:text-zinc-300">
                  
                  {/* Academic Profile Card */}
                  <div className="bg-zinc-50 dark:bg-zinc-800/20 p-5 rounded-2xl border border-zinc-100 dark:border-zinc-805 space-y-3.5">
                    <h4 className="font-extrabold text-xs uppercase tracking-wider text-amber-500 flex items-center gap-1">
                      <Award className="h-4 w-4" />
                      Filiado Acadêmico
                    </h4>
                    
                    <div className="grid grid-cols-2 gap-y-3 gap-x-2 pt-1">
                      <div>
                        <span className="text-zinc-400 font-bold block text-[10px] uppercase">Cursos / Instrumentos</span>
                        <div className="flex flex-wrap gap-1 mt-1">
                          {parseCoursesList(studentFormData.courses, studentFormData.instrument, "Violão").map((course) => (
                            <span
                              key={course}
                              className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-500/15 text-amber-600 dark:text-amber-300 border border-amber-500/25"
                            >
                              {course}
                            </span>
                          ))}
                        </div>
                      </div>
                      <div>
                        <span className="text-zinc-400 font-bold block text-[10px] uppercase">Nível Técnico</span>
                        <span className="font-bold text-zinc-800 dark:text-zinc-100 text-xs">{studentFormData.level}</span>
                      </div>
                      <div>
                        <span className="text-zinc-400 font-bold block text-[10px] uppercase">Modalidade</span>
                        <span className="font-bold text-zinc-800 dark:text-zinc-100 text-xs">{studentFormData.modality}</span>
                      </div>
                      <div>
                        <span className="text-zinc-400 font-bold block text-[10px] uppercase">Professor do IMO</span>
                        <span className="font-bold text-zinc-800 dark:text-zinc-100 text-s">{studentFormData.teacher}</span>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-zinc-150 dark:border-zinc-800 space-y-1">
                      <span className="text-zinc-400 font-bold block text-[10px] uppercase">Curso Contratado</span>
                      <p className="font-bold text-zinc-800 dark:text-zinc-150">{studentFormData.contractedCourse || "Nenhum curso especificado"}</p>
                    </div>
                  </div>

                  {/* Financial Plan Card with Semanal, Mensal, Anual info */}
                  <div className="bg-amber-500/5 dark:bg-amber-500/[0.02] p-5 rounded-2xl border border-amber-500/10 space-y-3.5">
                    <h4 className="font-extrabold text-xs uppercase tracking-wider text-amber-600 dark:text-amber-400 flex items-center gap-1">
                      <DollarSign className="h-4 w-4" />
                      Plano de Matrícula (Financeiro)
                    </h4>

                    <div className="grid grid-cols-2 gap-y-3 gap-x-2 pt-1 text-xs">
                      <div>
                        <span className="text-zinc-400 font-bold block text-[10px] uppercase">Frequência/Plano</span>
                        <span className="font-black text-amber-600 dark:text-amber-400 uppercase tracking-widest text-xs bg-amber-500/10 px-2 py-0.5 rounded-full border border-amber-500/20 inline-block mt-0.5">
                          {studentFormData.billingCycle || "Mensal"}
                        </span>
                      </div>
                      <div>
                        <span className="text-zinc-400 font-bold block text-[10px] uppercase">Mensalidade</span>
                        <span className="font-black text-zinc-900 dark:text-zinc-100 text-sm">
                          R$ {studentFormData.tuitionValue} ({studentFormData.billingCycle === 'Semanal' ? 'Semanal' : studentFormData.billingCycle === 'Anual' ? 'Anual' : 'Mensal'})
                        </span>
                      </div>
                      <div>
                        <span className="text-zinc-400 font-bold block text-[10px] uppercase">Vencimento</span>
                        <span className="font-bold text-zinc-800 dark:text-zinc-100 text-xs block">
                          Todo dia {studentFormData.dueDay}
                        </span>
                        {isValidMonthKey(studentFormData.firstDueMonth) && (
                          <span className="text-[11px] font-bold text-amber-500 block">
                            1º venc.: {formatMonthLabel(studentFormData.firstDueMonth)}
                          </span>
                        )}
                      </div>
                      <div>
                        <span className="text-zinc-400 font-bold block text-[10px] uppercase">Cobrança Recorrente</span>
                        <span className="font-semibold text-emerald-500 flex items-center gap-1">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Habilitada
                        </span>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-amber-500/10 space-y-1">
                      <span className="text-zinc-400 font-bold block text-[10px] uppercase">Garantia / Tipo de Planos do IMO</span>
                      <p className="text-[10px] text-zinc-500">
                        O Aluno contratante possui um plano recorrente {studentFormData.billingCycle?.toLowerCase() || 'mensal'}. O reajuste ocorre de acordo com o contrato assinado com o Instituto.
                      </p>
                    </div>
                  </div>

                  {/* Personal Contact Details */}
                  <div className="md:col-span-2 bg-zinc-50 dark:bg-zinc-800/10 p-5 rounded-2xl border border-zinc-100 dark:border-zinc-805/60 text-xs space-y-4">
                    <h5 className="font-extrabold text-xs uppercase tracking-wider text-zinc-800 dark:text-zinc-200 flex items-center gap-1.5">
                      <FileText className="h-4 w-4 text-zinc-400" />
                      Dados Pessoais e Endereço
                    </h5>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                      <div>
                        <span className="text-zinc-405 font-bold block text-[10px] uppercase">Telefone</span>
                        <span className="font-bold text-zinc-850 dark:text-zinc-150">{studentFormData.phone || "Não informado"}</span>
                      </div>
                      <div>
                        <span className="text-zinc-405 font-bold block text-[10px] uppercase">WhatsApp</span>
                        <span className="font-bold text-zinc-850 dark:text-zinc-150">{studentFormData.whatsapp || "Não informado"}</span>
                      </div>
                      <div>
                        <span className="text-zinc-405 font-bold block text-[10px] uppercase">Nascimento</span>
                        <span className="font-bold text-zinc-850 dark:text-zinc-150">{studentFormData.birthDate || "Não informado"}</span>
                      </div>
                      <div>
                        <span className="text-zinc-405 font-bold block text-[10px] uppercase">CPF Aluno</span>
                        <span className="font-mono font-bold text-zinc-850 dark:text-zinc-150">{studentFormData.cpf || "Não cadastrado"}</span>
                      </div>
                      <div className="sm:col-span-2">
                        <span className="text-zinc-405 font-bold block text-[10px] uppercase">Endereço Residencial</span>
                        <span className="font-bold text-zinc-850 dark:text-zinc-150">{studentFormData.address || "Não informado"}</span>
                      </div>
                    </div>
                  </div>

                  {/* Pedagogical Observations */}
                  {studentFormData.pedagogicalNotes && (
                    <div className="md:col-span-2 p-4 bg-amber-500/[0.03] border border-amber-500/10 rounded-xl space-y-1.5">
                      <span className="text-[10px] font-black text-amber-600 block uppercase tracking-wider">Anotações Pedagógicas do Professor:</span>
                      <p className="text-[11px] text-zinc-650 dark:text-zinc-350 italic leading-relaxed whitespace-pre-wrap">
                        "{studentFormData.pedagogicalNotes}"
                      </p>
                    </div>
                  )}

                </div>
              )}

              {/* EDIT MODE */}
              {isEditingEnrollment && (
                <div className="space-y-4 text-xs">
                  
                  {/* Basic user layout */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="font-bold text-zinc-500">Nome do Aluno:</label>
                      <input 
                        type="text" 
                        required
                        value={studentFormData.name}
                        onChange={(e) => setStudentFormData(prev => ({ ...prev, name: e.target.value }))}
                        className="w-full bg-zinc-50 dark:bg-zinc-800 border border-zinc-205 dark:border-zinc-700/80 rounded-xl px-3 py-2 text-xs font-semibold focus:ring-1 focus:ring-amber-500 outline-none text-zinc-800 dark:text-zinc-150"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="font-bold text-zinc-500">Foto URL (Avatar):</label>
                      <input 
                        type="text" 
                        value={studentFormData.photoUrl}
                        onChange={(e) => setStudentFormData(prev => ({ ...prev, photoUrl: e.target.value }))}
                        className="w-full bg-zinc-50 dark:bg-zinc-800 border border-zinc-205 dark:border-zinc-700/80 rounded-xl px-3 py-2 text-xs font-semibold focus:ring-1 focus:ring-amber-500 outline-none text-zinc-800 dark:text-zinc-150"
                      />
                    </div>
                  </div>

                  {/* Academic Parameters */}
                  <div className="p-4 bg-zinc-50 dark:bg-zinc-800/20 border border-zinc-100 dark:border-zinc-805 rounded-xl space-y-4">
                    <h4 className="font-black text-[11px] text-zinc-900 dark:text-zinc-100 uppercase tracking-wider flex items-center gap-1.5">
                      <Award className="h-4 w-4 text-amber-500" />
                      Informações Pedagógicas & Nível
                    </h4>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
                      <div className="col-span-2 sm:col-span-3">
                        <MultiCoursePicker
                          selectedCourses={studentFormData.courses}
                          onChange={(nextCourses) =>
                            setStudentFormData((prev) => ({
                              ...prev,
                              courses: nextCourses,
                              instrument: formatCoursesSummary(nextCourses, "", 400),
                            }))
                          }
                          presetOptions={IMO_COURSE_PRESETS}
                          variant="imo"
                          label="Cursos / Instrumentos Estudados *"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label className="font-bold text-zinc-500">Nível do Aluno:</label>
                        <select 
                          value={studentFormData.level}
                          onChange={(e) => setStudentFormData(prev => ({ ...prev, level: e.target.value }))}
                          className="w-full bg-white dark:bg-zinc-800 border border-zinc-200 rounded-lg px-2 py-1.5 focus:ring-1 focus:ring-amber-500 outline-none select-none text-xs"
                        >
                          <option value="Iniciante">Iniciante</option>
                          <option value="Intermediário">Intermediário</option>
                          <option value="Avançado">Avançado</option>
                        </select>
                      </div>

                      <div className="space-y-1.5">
                        <label className="font-bold text-zinc-500">Modalidade:</label>
                        <select 
                          value={studentFormData.modality}
                          onChange={(e) => setStudentFormData(prev => ({ ...prev, modality: e.target.value }))}
                          className="w-full bg-white dark:bg-zinc-800 border border-zinc-200 rounded-lg px-2 py-1.5 focus:ring-1 focus:ring-amber-500 outline-none text-xs"
                        >
                          <option value="Presencial">Presencial</option>
                          <option value="Online">Online</option>
                        </select>
                      </div>

                      <div className="space-y-1.5">
                        <label className="font-bold text-zinc-500">Status Matrícula:</label>
                        <select 
                          value={studentFormData.enrollmentStatus}
                          onChange={(e) => setStudentFormData(prev => ({ ...prev, enrollmentStatus: e.target.value }))}
                          className="w-full bg-white dark:bg-zinc-800 border border-zinc-200 rounded-lg px-2 py-1.5 focus:ring-1 focus:ring-amber-500 outline-none text-xs"
                        >
                          <option value="Ativa">Ativa</option>
                          <option value="Pausada">Pausada</option>
                          <option value="Encerrada">Encerrada</option>
                        </select>
                      </div>

                      <div className="space-y-1.5 col-span-2 sm:col-span-1">
                        <label className="font-bold text-zinc-500">Curso do Contrato:</label>
                        <input 
                          type="text" 
                          placeholder="Ex: Curso de Performance Prática Semanal"
                          value={studentFormData.contractedCourse}
                          onChange={(e) => setStudentFormData(prev => ({ ...prev, contractedCourse: e.target.value }))}
                          className="w-full bg-white dark:bg-zinc-800 border border-zinc-200 rounded-lg px-2.5 py-1.5 focus:ring-1 focus:ring-amber-500 outline-none text-xs font-semibold"
                        />
                      </div>

                      <div className="space-y-1.5 col-span-2 sm:col-span-2">
                        <label className="font-bold text-zinc-500 block">Professor do IMO *</label>
                        <select
                          required
                          value={studentFormData.teacher}
                          onChange={(e) => setStudentFormData(prev => ({ ...prev, teacher: e.target.value }))}
                          className="w-full bg-white dark:bg-zinc-800 border border-zinc-205 rounded-lg px-2 py-1.5 focus:ring-1 focus:ring-amber-500 outline-none text-xs font-semibold"
                        >
                          <option value="">-- Escolha um Professor --</option>
                          {registeredTeachers.map((teacher: string) => (
                            <option key={teacher} value={teacher}>{teacher}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>

                  {/* requested edit: PLAN TYPE EDIT / CORRESPONDING WEEKLY, MONTHLY, YEARLY OPTIONS */}
                  <div className="p-4 bg-amber-500/5 dark:bg-amber-500/[0.01] border border-amber-500/20 rounded-xl space-y-4">
                    <div className="flex items-center justify-between">
                      <h4 className="font-black text-[11px] text-amber-600 dark:text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
                        <DollarSign className="h-4 w-4" />
                        Ajuste de Cobrança & Peridiocidade (Planos IMO)
                      </h4>
                      <span className="text-[10px] text-amber-500 font-extrabold bg-amber-500/10 px-2 py-0.5 rounded-md border border-amber-500/20 uppercase">
                        {studentFormData.billingCycle}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                      {/* Segmented plan selection - semanal, mensal, anual */}
                      <div className="md:col-span-12 space-y-1.5">
                        <label className="font-bold text-zinc-505 block">Plano Contratado do IMO:</label>
                        <div className="grid grid-cols-3 gap-2">
                          {(["Semanal", "Mensal", "Anual"] as const).map(pType => (
                            <button
                              key={pType}
                              type="button"
                              onClick={() => setStudentFormData(prev => ({ ...prev, billingCycle: pType }))}
                              className={`py-3 px-4 rounded-xl border font-extrabold text-xs flex flex-col items-center justify-center gap-1 transition-all ${
                                studentFormData.billingCycle === pType
                                  ? "bg-amber-500 text-zinc-950 border-amber-400 font-black shadow-md scale-[1.01]"
                                  : "bg-white dark:bg-zinc-805 border-zinc-200 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400 hover:bg-zinc-50"
                              }`}
                            >
                              <span>Contrato {pType}</span>
                              <span className="text-[9px] font-normal leading-none opacity-80">
                                {pType === 'Semanal' ? 'Aulas semanais' : pType === 'Anual' ? 'Anuidade/Contrato' : 'Mensalidade Padrão'}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Tuition Value input */}
                      <div className="md:col-span-6 space-y-1.5">
                        <label className="font-bold text-zinc-500">Valor cobrado por ciclo (R$):</label>
                        <div className="relative">
                          <span className="absolute left-3 top-1/2 -translate-y-1/2 font-bold text-zinc-400">R$</span>
                          <input 
                            type="number" 
                            required
                            min="0"
                            value={studentFormData.tuitionValue}
                            onChange={(e) => setStudentFormData(prev => ({ ...prev, tuitionValue: Number(e.target.value) }))}
                            className="w-full bg-white dark:bg-zinc-800 border border-zinc-200 rounded-lg pl-9 pr-3 py-1.5 focus:ring-1 focus:ring-amber-500 outline-none text-xs font-bold"
                          />
                        </div>
                      </div>

                      {/* Day of due */}
                      <div className="md:col-span-6 space-y-1.5">
                        <label className="font-bold text-zinc-500">Dia de Vencimento:</label>
                        <input 
                          type="number" 
                          required
                          min="1"
                          max="31"
                          value={studentFormData.dueDay}
                          onChange={(e) => setStudentFormData(prev => ({ ...prev, dueDay: Number(e.target.value) }))}
                          className="w-full bg-white dark:bg-zinc-800 border border-zinc-200 rounded-lg px-3 py-1.5 focus:ring-1 focus:ring-amber-500 outline-none text-xs font-bold"
                        />
                      </div>

                      <div className="md:col-span-12">
                        <DueMonthPicker
                          variant="imo"
                          label="Mês / Ano do 1º Vencimento:"
                          value={studentFormData.firstDueMonth}
                          onChange={(nextMonthKey) =>
                            setStudentFormData((prev) => ({ ...prev, firstDueMonth: nextMonthKey }))
                          }
                          helperText={`Cadastrado neste mês → 1º vencimento padrão em ${formatMonthLabel(getDefaultNextMonthKey())}.`}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Address, contacts, personal inputs */}
                  <div className="p-4 bg-zinc-50 dark:bg-zinc-800/10 border border-zinc-100 rounded-xl space-y-3.5">
                    <h5 className="font-black text-[11px] text-zinc-800 dark:text-zinc-200 uppercase tracking-wider">Dados Principais de Contato</h5>
                    
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                      <div className="space-y-1">
                        <label className="font-bold text-zinc-400 text-[10px]">CPF:</label>
                        <input 
                          type="text" 
                          placeholder="Ex: 000.000.000-00"
                          value={studentFormData.cpf}
                          onChange={(e) => setStudentFormData(prev => ({ ...prev, cpf: e.target.value }))}
                          className="w-full bg-white dark:bg-zinc-800 border border-zinc-200 rounded-md px-2 py-1 text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="font-bold text-zinc-400 text-[10px]">Data Nascimento:</label>
                        <input 
                          type="date" 
                          value={studentFormData.birthDate}
                          onChange={(e) => setStudentFormData(prev => ({ ...prev, birthDate: e.target.value }))}
                          className="w-full bg-white dark:bg-zinc-800 border border-zinc-200 rounded-md px-2 py-1 text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="font-bold text-zinc-400 text-[10px]">Telefone:</label>
                        <input 
                          type="text" 
                          placeholder="(00) 00000-0000"
                          value={studentFormData.phone}
                          onChange={(e) => setStudentFormData(prev => ({ ...prev, phone: e.target.value }))}
                          className="w-full bg-white dark:bg-zinc-800 border border-zinc-200 rounded-md px-2 py-1 text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="font-bold text-zinc-400 text-[10px]">WhatsApp:</label>
                        <input 
                          type="text" 
                          placeholder="(00) 90000-0000"
                          value={studentFormData.whatsapp}
                          onChange={(e) => setStudentFormData(prev => ({ ...prev, whatsapp: e.target.value }))}
                          className="w-full bg-white dark:bg-zinc-800 border border-zinc-200 rounded-md px-2 py-1 text-xs"
                        />
                      </div>
                      <div className="sm:col-span-2 space-y-1">
                        <label className="font-bold text-zinc-400 text-[10px]">Endereço Completo:</label>
                        <input 
                          type="text" 
                          value={studentFormData.address}
                          onChange={(e) => setStudentFormData(prev => ({ ...prev, address: e.target.value }))}
                          className="w-full bg-white dark:bg-zinc-800 border border-zinc-200 rounded-md px-2 py-1 text-xs"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Secret Pedagogical notes block */}
                  <div className="space-y-1.5">
                    <label className="font-bold text-zinc-500">Anotações Pedagógicas (Observações de aulas ou histórico):</label>
                    <textarea 
                      placeholder="Descreva observações de desenvolvimento deste aluno no Instituto Musical Online..."
                      value={studentFormData.pedagogicalNotes}
                      rows={3}
                      onChange={(e) => setStudentFormData(prev => ({ ...prev, pedagogicalNotes: e.target.value }))}
                      className="w-full bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 rounded-xl p-3 text-xs outline-none focus:ring-1 focus:ring-amber-500 resize-none"
                    />
                  </div>
                </div>
              )}

              {/* Action buttons */}
              <div className="flex items-center gap-3 justify-end pt-4 border-t border-zinc-100 dark:border-zinc-805">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setSelectedStudent(null)}
                  className="rounded-xl h-11 text-xs font-bold px-4"
                >
                  Fechar Ficha
                </Button>
                
                {isEditingEnrollment && (
                  <Button
                    type="submit"
                    className="bg-emerald-500 hover:bg-emerald-600 text-white font-black text-xs uppercase tracking-wider rounded-xl h-11 px-6 flex items-center gap-2 shadow"
                  >
                    <Save className="h-4 w-4" />
                    Gravar Matrícula
                  </Button>
                )}
              </div>

            </form>
          </div>
        </div>
      )}

    </div>
  );
}
