import React, { useState, useMemo, useEffect } from "react";
import { 
  Users, Search, Plus, Edit2, Shield, Trash2, X, Check, 
  Mail, Phone, Clock, Music, AlertCircle, AlertTriangle, RefreshCw, Award, ShieldCheck, UserCheck, Inbox, FileText, CheckCircle,
  DollarSign, TrendingUp, GraduationCap, MessageSquare
} from "lucide-react";
import { Button } from "./ui/button";
import { Card, CardContent } from "./ui/card";
import { doc, setDoc, updateDoc, deleteDoc, collection, onSnapshot } from "firebase/firestore";
import { db } from "../lib/firebase";
import { toast } from "sonner";
import { isStudentEnrolled } from "../lib/studentEnrollment";
import { isInsanosUserRecord } from "../lib/insanosAccess";
import { isGborgesUserRecord } from "../lib/gborgesAccess";
import { isSystemAdminEmail } from "../lib/adminAccess";
import {
  type AttendanceStatus,
  countAttendanceValue,
  getAttendanceCellPresentation,
} from "../lib/attendanceUtils";

interface TeacherManagementProps {
  usersList: any[];
  currentUser: { uid: string; email: string };
  onClose: () => void;
  onOpenChatWithTeacher?: (teacherId: string) => void;
}

export function TeacherManagement({ usersList, currentUser, onClose, onOpenChatWithTeacher }: TeacherManagementProps) {
  // Navigation & UI States
  const [searchQuery, setSearchQuery] = useState("");
  const [promoteSearchQuery, setPromoteSearchQuery] = useState("");
  const [selectedTeacher, setSelectedTeacher] = useState<any | null>(null);
  
  // Custom states for Teacher Applications review and Attendance Audit
  const [activeTab, setActiveTab] = useState<"teachers" | "applications" | "attendance_audit">("teachers");
  const [auditTeacherFilter, setAuditTeacherFilter] = useState<string>("Todos");
  const [auditSelectedDate, setAuditSelectedDate] = useState<string>("2026-06-08");
  const [applications, setApplications] = useState<any[]>([]);
  const [isLoadingApps, setIsLoadingApps] = useState(false);

  // Helper for Admin to update student attendance directly from Admin Panel
  const handleAdminUpdateAttendance = async (studentId: string, dateStr: string, newStatus: AttendanceStatus | null) => {
    const studentDoc = usersList.find(u => (u.id === studentId || u.uid === studentId));
    if (!studentDoc) return;

    const records = { ...(studentDoc.attendanceRecord || {}) };
    if (newStatus === null) {
      delete records[dateStr];
    } else {
      records[dateStr] = newStatus;
    }

    try {
      await updateDoc(doc(db, "users", studentId), {
        attendanceRecord: records,
        updatedAt: new Date().toISOString()
      });
      toast.success("Frequência da aula atualizada com sucesso pelo ADM!");
    } catch {
      toast.error("Erro ao atualizar frequência no banco.");
    }
  };

  useEffect(() => {
    setIsLoadingApps(true);
    const q = collection(db, "teacher_applications");
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const docsList = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      // Sort by newest first (newest application at top)
      docsList.sort((a: any, b: any) => {
        return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
      });
      setApplications(docsList);
      setIsLoadingApps(false);
    }, (error) => {
      console.error("Error loading teacher applications:", error);
      setIsLoadingApps(false);
    });

    return () => unsubscribe();
  }, []);
  
  // Modals
  const [showAddModal, setShowAddModal] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [demotingTeacherId, setDemotingTeacherId] = useState<string | null>(null);
  const [confirmDeleteModal, setConfirmDeleteModal] = useState<{
    kind: "teacher" | "application";
    id: string;
    name: string;
    email?: string;
  } | null>(null);
  const [isDeletingItem, setIsDeletingItem] = useState(false);
  const [selectedTeacherFinance, setSelectedTeacherFinance] = useState<any | null>(null);

  // Helper to match students assigned to a specific teacher
  const getTeacherStudents = (teacher: any) => {
    if (!teacher) return [];
    const teacherId = teacher.id || teacher.uid || "";
    const teacherName = (teacher.name || "").toLowerCase().trim();
    const teacherEmail = (teacher.email || "").toLowerCase().trim();

    return usersList.filter(u => {
      // Must not be teacher or admin, and must be an enrolled IMO student
      if (u.role === 'teacher' || u.role === 'admin') return false;
      if (isInsanosUserRecord(u) || isGborgesUserRecord(u)) return false;
      if (!isStudentEnrolled(u)) return false;

      const sTeacherId = u.teacherId || "";
      const sTeacherName = (u.teacher || "").toLowerCase().trim();

      if (sTeacherId && teacherId && sTeacherId === teacherId) return true;
      if (sTeacherName && teacherName) {
        if (sTeacherName === teacherName) return true;
        if (sTeacherName.includes(teacherName) || teacherName.includes(sTeacherName)) return true;
        if ((teacherEmail === "ronanmusico31@gmail.com" || teacherName.includes("ronan")) && (sTeacherName.includes("ronan") || sTeacherName.includes("imo"))) {
          return true;
        }
      }
      return false;
    });
  };

  // Helper to compute accounting and student metrics for a teacher with attendance rules
  const getTeacherMetrics = (teacher: any) => {
    const stds = getTeacherStudents(teacher);
    const activeStds = stds.filter(s => {
      const st = s.enrollmentStatus || s.status || "Ativa";
      return st !== "Pausada" && st !== "Inativo" && st !== "Inativa";
    });

    const totalTuition = stds.reduce((acc, s) => acc + (Number(s.tuitionValue) || 150), 0);
    const activeTuition = activeStds.reduce((acc, s) => acc + (Number(s.tuitionValue) || 150), 0);
    
    // Base 40% commission if all 4 weekly classes were attended
    const baseTeacherEarnings = activeTuition * 0.40;

    let totalPresences = 0;
    let totalJustifiedAbsences = 0;
    let totalUnjustifiedAbsences = 0;
    let totalDeductions = 0;

    activeStds.forEach(student => {
      const rec = student.attendanceRecord || {};
      const tuition = Number(student.tuitionValue) || 150;
      // Each class corresponds to 25% of the student's monthly commission
      const perClassCommission = (tuition * 0.40) / 4;

      Object.values(rec).forEach((st: any) => {
        const c = countAttendanceValue(st);
        totalPresences += c.presences + c.makeups;
        totalJustifiedAbsences += c.justifiedAbsences;
        if (c.unjustifiedAbsences > 0) {
          totalUnjustifiedAbsences += c.unjustifiedAbsences;
          // Rule: Unjustified absence -> student loses class & teacher does NOT receive payment for that class
          totalDeductions += perClassCommission * c.unjustifiedAbsences;
        }
      });
    });

    const netTeacherEarnings = Math.max(0, baseTeacherEarnings - totalDeductions);
    const imoRevenue = activeTuition - netTeacherEarnings;

    const paidStds = activeStds.filter(s => s.monthlyPaymentStatus === 'paid');
    const paidEarnings = paidStds.reduce((acc, s) => acc + ((Number(s.tuitionValue) || 150) * 0.40), 0);

    return {
      students: stds,
      activeStudents: activeStds,
      totalCount: stds.length,
      activeCount: activeStds.length,
      totalTuition,
      activeTuition,
      baseTeacherEarnings,
      totalPresences,
      totalJustifiedAbsences,
      totalUnjustifiedAbsences,
      totalDeductions,
      teacherEarnings: netTeacherEarnings,
      netTeacherEarnings,
      imoRevenue,
      paidCount: paidStds.length,
      paidEarnings
    };
  };
  
  // Form states (For adding/editing a teacher)
  const [formData, setFormData] = useState({
    id: "",
    name: "",
    email: "",
    phone: "",
    instrument: "Violão",
    status: "Ativo"
  });

  // Filter teachers (role === 'teacher')
  const teachers = useMemo(() => {
    return usersList.filter(user => user.role === 'teacher');
  }, [usersList]);

  // Overall accounting stats across all teachers for Admin
  const overallTeacherStats = useMemo(() => {
    let totalAssignedStudents = 0;
    let totalGrossTuition = 0;
    let totalTeacherCommissions = 0;

    teachers.forEach(teacher => {
      const m = getTeacherMetrics(teacher);
      totalAssignedStudents += m.activeCount;
      totalGrossTuition += m.activeTuition;
      totalTeacherCommissions += m.teacherEarnings;
    });

    return {
      totalTeachers: teachers.length,
      totalAssignedStudents,
      totalGrossTuition,
      totalTeacherCommissions
    };
  }, [teachers, usersList]);

  // Filter existing users that are potential teachers (students/standard users, not teachers/admins)
  const poolForPromotion = useMemo(() => {
    return usersList.filter(user => 
      user.role !== 'teacher' && 
      user.role !== 'admin' && 
      !isInsanosUserRecord(user) &&
      !isGborgesUserRecord(user) &&
      user.uid !== currentUser.uid
    );
  }, [usersList, currentUser]);

  // Filtered lists matching searches
  const filteredTeachers = useMemo(() => {
    return teachers.filter(teacher => {
      const q = searchQuery.toLowerCase().trim();
      if (!q) return true;
      return (
        (teacher.name || "").toLowerCase().includes(q) ||
        (teacher.email || "").toLowerCase().includes(q) ||
        (teacher.phone || "").includes(q)
      );
    });
  }, [teachers, searchQuery]);

  const filteredPool = useMemo(() => {
    const q = promoteSearchQuery.toLowerCase().trim();
    if (!q) return []; // Only show when user searches to keep interface tidy
    return poolForPromotion.filter(user => 
      (user.name || "").toLowerCase().includes(q) ||
      (user.email || "").toLowerCase().includes(q)
    ).slice(0, 5); // Limit to top 5 results for clarity
  }, [poolForPromotion, promoteSearchQuery]);

  // Handle opening of Add Teacher Form
  const handleOpenAddModal = () => {
    setIsEditing(false);
    setFormData({
      id: "",
      name: "",
      email: "",
      phone: "",
      instrument: "Violão",
      status: "Ativo"
    });
    setShowAddModal(true);
  };

  // Open Edit teacher modal
  const handleOpenEditModal = (teacher: any) => {
    setIsEditing(true);
    setFormData({
      id: teacher.id || teacher.uid || "",
      name: teacher.name || "",
      email: teacher.email || "",
      phone: teacher.phone || "",
      instrument: teacher.instrument || "Violão",
      status: teacher.status || teacher.enrollmentStatus || "Ativo"
    });
    setShowAddModal(true);
  };

  // Handle Form changes
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
  };

  // Save new user/teacher or edits to Firestore
  const handleSaveTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEmail = formData.email.trim().toLowerCase();
    if (!formData.name.trim() || !trimmedEmail) {
      toast.error("Preencha o Nome e o E-mail.");
      return;
    }

    try {
      const isNew = !isEditing;
      // We generate a custom ID for new teachers if we don't have a UID yet,
      // or we use the editing ID
      const teacherId = isNew ? "pre_teacher_" + trimmedEmail : formData.id;

      const savePayload: any = {
        uid: teacherId, // Always include uid to comply with firestore rules
        name: formData.name.trim(),
        email: trimmedEmail,
        phone: formData.phone.trim(),
        instrument: formData.instrument,
        role: "teacher",
        status: formData.status,
        enrollmentStatus: formData.status === "Ativo" ? "Ativa" : "Pausada", // backward compatibility
        updatedAt: new Date().toISOString()
      };

      if (isNew) {
        savePayload.createdAt = new Date().toISOString();
        savePayload.purchasedBooks = [];
      }

      await setDoc(doc(db, "users", teacherId), savePayload, { merge: true });
      toast.success(isNew ? "Professor cadastrado com sucesso!" : "Perfil do professor atualizado!");
      setShowAddModal(false);
    } catch (error: any) {
      console.error("Erro ao salvar professor:", error);
      toast.error("Erro ao gravar dados do professor no Firestore: " + (error.message || error));
    }
  };

  // Handle promoting a student directly
  const handlePromoteToTeacher = async (user: any) => {
    try {
      await updateDoc(doc(db, "users", user.id || user.uid), {
        role: "teacher",
        status: "Ativo",
        enrollmentStatus: "Ativa" // compatible with overall logic
      });

      toast.success(`${user.name} promovido(a) a Professor(a) com sucesso!`);
      setPromoteSearchQuery(""); // reset search
    } catch (error: any) {
      console.error("Erro ao promover usuário:", error);
      toast.error("Erro ao atualizar função do usuário: " + (error.message || error));
    }
  };

  // Approve a teacher application
  const handleApproveApplication = async (app: any) => {
    try {
      // Find if email is already in the system as a student/user
      const cleanAppEmail = app.email.toLowerCase().trim();
      const existingUser = usersList.find(u => (u.email || "").toLowerCase().trim() === cleanAppEmail);
      const teacherId = existingUser ? (existingUser.id || existingUser.uid) : ("pre_teacher_" + cleanAppEmail);
      
      const payload: any = {
        uid: teacherId, // Always include uid to comply with firestore rules validation
        name: app.name,
        email: cleanAppEmail,
        phone: app.phone,
        instrument: app.instrument || "Violão",
        role: "teacher",
        status: "Ativo",
        enrollmentStatus: "Ativa",
        updatedAt: new Date().toISOString()
      };
      
      if (!existingUser) {
        payload.createdAt = new Date().toISOString();
        payload.purchasedBooks = [];
      }
      
      // Save teacher profile in users table
      await setDoc(doc(db, "users", teacherId), payload, { merge: true });
      
      // Mark application as approved / completed
      await updateDoc(doc(db, "teacher_applications", app.id), {
        status: "approved"
      });
      
      toast.success(`Candidatura de ${app.name} aprovada com sucesso! Professor cadastrado.`);
    } catch (err: any) {
      console.error("Erro ao aprovar candidatura:", err);
      toast.error("Erro ao aprovar: " + err.message);
    }
  };

  // Request delete for teacher application
  const handleRejectApplication = (app: any) => {
    if (!app?.id) return;
    setConfirmDeleteModal({
      kind: "application",
      id: app.id,
      name: app.name || "Candidato",
      email: app.email,
    });
  };

  // Demote teacher back to student
  const handleDemoteToStudent = async (teacher: any) => {
    const teacherId = teacher.id || teacher.uid;
    if (demotingTeacherId !== teacherId) {
      setDemotingTeacherId(teacherId);
      toast.warning(`Atenção! Clique de novo para confirmar: Rebaixar o professor "${teacher.name}" para Aluno.`);
      return;
    }

    try {
      await updateDoc(doc(db, "users", teacherId), {
        role: "student",
        status: "Ativo", // compatible
        enrollmentStatus: "Ativa"
      });

      toast.success(`Acesso removido. ${teacher.name} agora é Aluno.`);
      setDemotingTeacherId(null);
      if (selectedTeacher && selectedTeacher.id === teacherId) {
        setSelectedTeacher(null);
      }
    } catch (error: any) {
      console.error("Erro ao alterar cargo:", error);
      toast.error("Erro ao remover credenciais de professor: " + (error.message || error));
    }
  };

  // Request delete for teacher document
  const handleDeleteTeacher = (teacher: any) => {
    const teacherId = teacher.id || teacher.uid;
    if (!teacherId) return;
    if (teacherId === currentUser.uid || isSystemAdminEmail(teacher?.email)) {
      toast.error("Você não pode excluir o cadastro de administrador do sistema.");
      return;
    }

    setConfirmDeleteModal({
      kind: "teacher",
      id: teacherId,
      name: teacher.name || "Professor",
      email: teacher.email,
    });
  };

  // Execute confirmed deletion for teacher or teacher application
  const handleConfirmDeleteModal = async () => {
    if (!confirmDeleteModal) return;
    setIsDeletingItem(true);

    try {
      if (confirmDeleteModal.kind === "application") {
        await deleteDoc(doc(db, "teacher_applications", confirmDeleteModal.id));
        toast.success(`Candidatura de ${confirmDeleteModal.name} excluída.`);
      } else {
        await deleteDoc(doc(db, "users", confirmDeleteModal.id));
        toast.success(`Cadastro de ${confirmDeleteModal.name} excluído com sucesso.`);
        if (selectedTeacher && (selectedTeacher.id === confirmDeleteModal.id || selectedTeacher.uid === confirmDeleteModal.id)) {
          setSelectedTeacher(null);
        }
        if (selectedTeacherFinance && (selectedTeacherFinance.id === confirmDeleteModal.id || selectedTeacherFinance.uid === confirmDeleteModal.id)) {
          setSelectedTeacherFinance(null);
        }
        if (showAddModal && isEditing && formData.id === confirmDeleteModal.id) {
          setShowAddModal(false);
        }
      }
      setConfirmDeleteModal(null);
    } catch (error: any) {
      console.error("Erro ao excluir:", error);
      toast.error("Erro ao excluir cadastro: " + (error?.message || error));
    } finally {
      setIsDeletingItem(false);
    }
  };

  // Teacher statistics
  const activeTeachersCount = teachers.filter(t => t.status === "Ativo" || t.enrollmentStatus === "Ativa").length;

  return (
    <div className="space-y-6">
      
      {/* Overview Cards/Statistics */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        
        {/* Stat 1: Total Teachers */}
        <Card className="bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 shadow-sm relative overflow-hidden">
          <CardContent className="p-0 flex items-center justify-between">
            <div className="space-y-1">
              <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">Total de Professores</span>
              <p className="text-3xl font-black text-zinc-900 dark:text-zinc-100">{teachers.length}</p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-violet-500/10 text-violet-500 flex items-center justify-center">
              <Users className="h-5 w-5" />
            </div>
          </CardContent>
          <div className="absolute top-0 right-0 w-24 h-24 bg-violet-500/5 rounded-full blur-xl pointer-events-none" />
        </Card>

        {/* Stat 2: Active Teachers */}
        <Card className="bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 shadow-sm relative overflow-hidden">
          <CardContent className="p-0 flex items-center justify-between">
            <div className="space-y-1">
              <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">Professores Ativos</span>
              <p className="text-3xl font-black text-emerald-500">{activeTeachersCount}</p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center">
              <ShieldCheck className="h-5 w-5" />
            </div>
          </CardContent>
          <div className="absolute top-0 right-0 w-24 h-24 bg-emerald-500/5 rounded-full blur-xl pointer-events-none" />
        </Card>

        {/* Stat 3: Total Roles explanation */}
        <Card className="bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 shadow-sm relative overflow-hidden md:col-span-2 lg:col-span-1">
          <CardContent className="p-0 flex items-center justify-between">
            <div className="space-y-1">
              <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">Nível de Acesso</span>
              <p className="text-sm font-bold text-zinc-650 dark:text-zinc-300 mt-1">Acesso especial de Leitura total (Sem alterações)</p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center">
              <Award className="h-5 w-5" />
            </div>
          </CardContent>
          <div className="absolute top-0 right-0 w-24 h-24 bg-amber-500/5 rounded-full blur-xl pointer-events-none" />
        </Card>
      </div>

      {/* Promotion Engine Section */}
      <div className="bg-gradient-to-r from-zinc-50 to-zinc-100/50 dark:from-zinc-900/60 dark:to-zinc-950 p-5 rounded-3xl border border-zinc-200/60 dark:border-zinc-800/80 space-y-4">
        <div>
          <h4 className="text-md font-black text-zinc-800 dark:text-zinc-200 flex items-center gap-2">
            <UserCheck className="h-5 w-5 text-amber-500" />
            Promover Aluno Existente
          </h4>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
            Pesquise alunos na base para transformar suas contas de cadastro padrão em acessos de Professor.
          </p>
        </div>

        <div className="relative max-w-md">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
          <input
            type="text"
            placeholder="Digite o nome ou e-mail de um usuário..."
            value={promoteSearchQuery}
            onChange={(e) => setPromoteSearchQuery(e.target.value)}
            className="w-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl pl-10 pr-4 py-2.5 text-xs focus:ring-2 focus:ring-amber-500 outline-none transition-all"
          />
          {promoteSearchQuery && (
            <button 
              onClick={() => setPromoteSearchQuery("")}
              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Promotion Search Results */}
        {promoteSearchQuery && (
          <div className="bg-white dark:bg-zinc-900/80 rounded-2xl border border-zinc-200 dark:border-zinc-800 max-w-xl overflow-hidden divide-y divide-zinc-100 dark:divide-zinc-800 animate-in fade-in duration-150">
            {filteredPool.length === 0 ? (
              <p className="p-4 text-xs text-center text-zinc-500">Nenhum aluno/usuário disponível com este critério.</p>
            ) : (
              filteredPool.map(user => (
                <div key={user.id || user.uid} className="p-4 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-black text-zinc-800 dark:text-zinc-200">{user.name}</p>
                    <p className="text-[10px] text-zinc-400">{user.email}</p>
                  </div>
                  <Button
                    onClick={() => handlePromoteToTeacher(user)}
                    className="bg-amber-500 hover:bg-amber-600 text-zinc-950 font-black text-[10px] uppercase h-8 px-3 rounded-xl flex items-center gap-1"
                  >
                    <Plus className="h-3 w-3" />
                    Tornar Professor
                  </Button>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {/* Main Teachers Listings & Controls */}
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl shadow-sm overflow-hidden flex flex-col">
        
        {/* Tab switcher header */}
        <div className="flex border-b border-zinc-100 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/20 px-6 pt-3 gap-6">
          <button
            onClick={() => setActiveTab("teachers")}
            className={`py-3 text-xs font-black uppercase tracking-wider border-b-2 transition-all flex items-center gap-2 relative ${
              activeTab === "teachers"
                ? "border-amber-500 text-amber-500 font-extrabold"
                : "border-transparent text-zinc-400 hover:text-zinc-650 dark:hover:text-zinc-200"
            }`}
          >
            <Users className="h-4 w-4" />
            Professores Ativos ({teachers.length})
          </button>
          <button
            onClick={() => setActiveTab("applications")}
            className={`py-3 text-xs font-black uppercase tracking-wider border-b-2 transition-all flex items-center gap-2 relative ${
              activeTab === "applications"
                ? "border-amber-500 text-amber-500 font-extrabold"
                : "border-transparent text-zinc-400 hover:text-zinc-650 dark:hover:text-zinc-200"
            }`}
          >
            <Inbox className="h-4 w-4" />
            Candidaturas ({applications.filter(a => a.status === "pending").length})
            {applications.filter(a => a.status === "pending").length > 0 && (
              <span className="h-2 w-2 rounded-full bg-amber-500 animate-pulse absolute -top-0.5 -right-2" />
            )}
          </button>
          <button
            onClick={() => setActiveTab("attendance_audit")}
            className={`py-3 text-xs font-black uppercase tracking-wider border-b-2 transition-all flex items-center gap-2 relative ${
              activeTab === "attendance_audit"
                ? "border-amber-500 text-amber-500 font-extrabold"
                : "border-transparent text-zinc-400 hover:text-zinc-650 dark:hover:text-zinc-200"
            }`}
          >
            <Clock className="h-4 w-4" />
            Controle de Frequência & Auditoria de Aulas (ADM)
          </button>
        </div>

        {activeTab === "teachers" ? (
          <>
            {/* Top Accounting & KPI Summary Cards for Admin */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 p-6 bg-zinc-50/50 dark:bg-zinc-950/40 border-b border-zinc-100 dark:border-zinc-800">
              <div className="p-4 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 shadow-sm space-y-1">
                <span className="text-[10px] font-black uppercase text-zinc-400 tracking-wider flex items-center gap-1">
                  <Users className="h-3.5 w-3.5 text-amber-500" /> Prof. Cadastrados
                </span>
                <p className="text-xl font-black text-zinc-900 dark:text-zinc-100">
                  {overallTeacherStats.totalTeachers}
                </p>
                <p className="text-[10px] text-zinc-400 font-medium">Docentes no quadro</p>
              </div>

              <div className="p-4 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 shadow-sm space-y-1">
                <span className="text-[10px] font-black uppercase text-zinc-400 tracking-wider flex items-center gap-1">
                  <GraduationCap className="h-3.5 w-3.5 text-blue-500" /> Alunos com Prof.
                </span>
                <p className="text-xl font-black text-blue-600 dark:text-blue-400">
                  {overallTeacherStats.totalAssignedStudents}
                </p>
                <p className="text-[10px] text-zinc-400 font-medium">Alunos ativos alocados</p>
              </div>

              <div className="p-4 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 shadow-sm space-y-1">
                <span className="text-[10px] font-black uppercase text-zinc-400 tracking-wider flex items-center gap-1">
                  <DollarSign className="h-3.5 w-3.5 text-zinc-500" /> Faturamento Bruto
                </span>
                <p className="text-xl font-black text-zinc-900 dark:text-zinc-100 font-mono">
                  R$ {overallTeacherStats.totalGrossTuition.toLocaleString('pt-BR')}
                </p>
                <p className="text-[10px] text-zinc-400 font-medium">Mensalidades dos alunos</p>
              </div>

              <div className="p-4 rounded-2xl bg-emerald-500/10 dark:bg-emerald-500/15 border border-emerald-500/20 shadow-sm space-y-1">
                <span className="text-[10px] font-black uppercase text-emerald-600 dark:text-emerald-400 tracking-wider flex items-center gap-1">
                  <TrendingUp className="h-3.5 w-3.5 text-emerald-500" /> Repasse Profs (40%)
                </span>
                <p className="text-xl font-black text-emerald-600 dark:text-emerald-400 font-mono">
                  R$ {overallTeacherStats.totalTeacherCommissions.toLocaleString('pt-BR')}
                </p>
                <p className="text-[10px] text-emerald-600/80 dark:text-emerald-400/80 font-medium">Total comissões a pagar</p>
              </div>
            </div>

            {/* Section Header */}
            <div className="p-6 border-b border-zinc-100 dark:border-zinc-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-lg font-black uppercase tracking-tight flex items-center gap-2 text-zinc-900 dark:text-zinc-100">
                  <Users className="h-5 w-5 text-amber-500" />
                  Quadro de Professores e Contabilidade
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                  Acompanhe a quantidade de alunos e os ganhos calculados de cada professor.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
                <div className="relative flex-1 sm:w-64">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                  <input
                    type="text"
                    placeholder="Pesquisar professor..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 rounded-xl pl-9 pr-4 py-2 text-xs focus:ring-2 focus:ring-amber-500 outline-none transition-all"
                  />
                </div>
                
                <Button
                  onClick={handleOpenAddModal}
                  className="bg-amber-500 text-white hover:bg-amber-600 rounded-xl text-xs font-bold gap-2 px-4 py-2"
                >
                  <Plus className="h-4 w-4" />
                  Novo Professor
                </Button>
              </div>
            </div>

            {/* Teachers Table/Grid list */}
            {filteredTeachers.length === 0 ? (
              <div className="p-12 text-center flex flex-col items-center justify-center space-y-2">
                <AlertCircle className="h-8 w-8 text-zinc-400" />
                <p className="font-extrabold text-zinc-750 dark:text-zinc-300 text-sm">Nenhum professor cadastrado ainda.</p>
                <p className="text-xs text-zinc-400">Clique em "Novo Professor" ou use o barramento de promoção acima para conceder permissões.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-zinc-50 dark:bg-zinc-950 border-b border-zinc-105 dark:border-zinc-800/80 font-black uppercase text-[10px] tracking-wider text-zinc-500">
                      <th className="py-4 px-6">Nome / E-mail</th>
                      <th className="py-4 px-4">Instrumento</th>
                      <th className="py-4 px-4">Qtd. Alunos</th>
                      <th className="py-4 px-4">Faturamento Bruto</th>
                      <th className="py-4 px-4">Ganhos Prof. (40%)</th>
                      <th className="py-4 px-4">Status</th>
                      <th className="py-4 px-6 text-center">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                    {filteredTeachers.map(teacher => {
                      const isActive = (teacher.status === "Ativo" || teacher.enrollmentStatus === "Ativa");
                      const metrics = getTeacherMetrics(teacher);
                      return (
                        <tr 
                          key={teacher.id || teacher.uid} 
                          className="hover:bg-zinc-50/50 dark:hover:bg-zinc-850/20 transition-all font-sans"
                        >
                          <td className="py-4 px-6">
                            <div>
                              <p className="font-black text-sm text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
                                {teacher.name}
                              </p>
                              <p className="text-[10px] text-zinc-400 font-medium flex items-center gap-1 mt-0.5">
                                <Mail className="h-3 w-3" />
                                {teacher.email}
                              </p>
                            </div>
                          </td>
                          <td className="py-4 px-4 font-bold text-zinc-700 dark:text-zinc-350">
                            <span className="flex items-center gap-1 text-sm">
                              <Music className="h-3.5 w-3.5 text-amber-500" />
                              {teacher.instrument || "Violão"}
                            </span>
                          </td>
                          <td className="py-4 px-4">
                            <div className="flex items-center gap-1.5">
                              <span className="px-2.5 py-1 rounded-lg text-xs font-black bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20 flex items-center gap-1">
                                <Users className="h-3.5 w-3.5" />
                                {metrics.activeCount} {metrics.activeCount === 1 ? 'aluno' : 'alunos'}
                              </span>
                              {metrics.totalCount > metrics.activeCount && (
                                <span className="text-[10px] text-zinc-400 font-medium">
                                  ({metrics.totalCount} total)
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-4 px-4 font-mono font-bold text-zinc-700 dark:text-zinc-300">
                            R$ {metrics.activeTuition.toLocaleString('pt-BR')}
                            <span className="text-[9px] text-zinc-400 block font-normal">/mês em mensalidades</span>
                          </td>
                          <td className="py-4 px-4 font-mono">
                            <p className="font-black text-sm text-emerald-600 dark:text-emerald-400">
                              R$ {metrics.teacherEarnings.toLocaleString('pt-BR')}
                            </p>
                            <p className="text-[9px] text-zinc-400 font-medium">
                              (40% do valor dos alunos)
                            </p>
                          </td>
                          <td className="py-4 px-4">
                            <span className={`inline-flex px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider ${
                              isActive 
                                ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/25' 
                                : 'bg-zinc-500/15 text-zinc-400 border border-zinc-500/10'
                            }`}>
                              {isActive ? "Ativo" : "Inativo"}
                            </span>
                          </td>
                          <td className="py-4 px-6">
                            <div className="flex items-center justify-center gap-1.5 select-none" onClick={(e) => e.stopPropagation()}>
                              {onOpenChatWithTeacher && (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => onOpenChatWithTeacher(teacher.id || teacher.uid)}
                                  className="h-8 px-2 hover:bg-purple-500/10 text-purple-400 text-xs font-bold"
                                  title="Abrir Bate-Papo Particular com este Professor"
                                >
                                  <MessageSquare className="h-3.5 w-3.5 mr-1 text-[#00FFFF]" />
                                  Bate-Papo
                                </Button>
                              )}

                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => setSelectedTeacherFinance(teacher)}
                                className="h-8 px-2 hover:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs font-bold"
                                title="Ver Alunos e Detalhes Financeiros"
                              >
                                <DollarSign className="h-3.5 w-3.5 mr-1" />
                                Finanças
                              </Button>

                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => handleOpenEditModal(teacher)}
                                className="h-8 px-2 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-amber-500 text-xs font-bold"
                                title="Editar Dados"
                              >
                                <Edit2 className="h-3.5 w-3.5 mr-1" />
                                Editar
                              </Button>
                              
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => handleDemoteToStudent(teacher)}
                                className="h-8 px-2 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-violet-500 text-xs font-bold"
                                title="Remover Permissão"
                              >
                                <RefreshCw className="h-3.5 w-3.5 mr-1" />
                                Virar Aluno
                              </Button>

                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => handleDeleteTeacher(teacher)}
                                className="h-8 px-2 hover:bg-red-500/10 text-red-500 text-xs font-bold"
                                title="Excluir Definitivamente"
                              >
                                <Trash2 className="h-3.5 w-3.5 mr-1" />
                                Excluir
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        ) : activeTab === "applications" ? (
          <>
            {/* Secao de Candidaturas */}
            <div className="p-6 border-b border-zinc-100 dark:border-zinc-800">
              <h3 className="text-lg font-black uppercase tracking-tight flex items-center gap-2 text-zinc-900 dark:text-zinc-100">
                <Inbox className="h-5 w-5 text-amber-500" />
                Candidaturas de Novos Professores
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                Revise os dados de mini-currículo, links e especialidades dos profissionais inscritos pelo formulário de recrutamento.
              </p>
            </div>

            {isLoadingApps ? (
              <div className="p-12 text-center text-xs text-zinc-400 flex items-center justify-center gap-2">
                <RefreshCw className="h-4 w-4 animate-spin text-amber-500" />
                Carregando candidaturas enviadas...
              </div>
            ) : applications.length === 0 ? (
              <div className="p-12 text-center flex flex-col items-center justify-center space-y-2">
                <FileText className="h-8 w-8 text-zinc-400" />
                <p className="font-extrabold text-zinc-750 dark:text-zinc-300 text-sm">Nenhuma candidatura recebida ainda.</p>
                <p className="text-xs text-zinc-400">Quando profissionais enviarem o formulário "Quer ser Professor?", a ficha completa aparecerá aqui.</p>
              </div>
            ) : (
              <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-4">
                {applications.map((app) => {
                  const isApproved = app.status === "approved" || app.status === "approved_done";
                  return (
                    <div 
                      key={app.id} 
                      className={`p-5 rounded-2xl border transition-all text-xs flex flex-col justify-between gap-4 font-sans ${
                        isApproved
                          ? "bg-emerald-500/5 border-emerald-500/20"
                          : "bg-zinc-50/50 dark:bg-zinc-950/20 border-zinc-200/60 dark:border-zinc-800/80"
                      }`}
                    >
                      <div className="space-y-3 font-sans">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h4 className="font-black text-sm text-zinc-900 dark:text-zinc-100">{app.name}</h4>
                            <p className="text-[10px] text-zinc-400 font-medium flex items-center gap-1 mt-0.5">
                              <Mail className="h-3 w-3 text-amber-500" />
                              {app.email}
                            </p>
                            <p className="text-[10px] text-zinc-400 font-medium flex items-center gap-1 mt-0.5">
                              <Phone className="h-3 w-3 text-amber-500" />
                              {app.phone}
                            </p>
                          </div>
                          <span className={`px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider ${
                            isApproved
                              ? "bg-emerald-500/15 text-emerald-500 border border-emerald-500/25"
                              : "bg-amber-500/15 text-amber-500 border border-amber-500/25"
                          }`}>
                            {isApproved ? "Aprovado" : "Pendente"}
                          </span>
                        </div>

                        <div className="bg-zinc-150/50 dark:bg-zinc-950/40 p-3 rounded-xl space-y-2 border border-zinc-200/40 dark:border-zinc-800/85">
                          <p className="font-extrabold text-[#9D00FF] dark:text-[#a040ff] text-[10px] uppercase flex items-center gap-1">
                            <Music className="h-3 w-3" />
                            Instrumento: <span className="text-zinc-800 dark:text-zinc-200 font-black">{app.instrument || "Não informado"}</span>
                          </p>
                          {app.experience && (
                            <div>
                              <p className="text-zinc-400 text-[9px] font-bold uppercase tracking-wider">Mini-currículo / Tempo:</p>
                              <p className="text-zinc-750 dark:text-zinc-350 font-bold whitespace-pre-wrap leading-relaxed mt-0.5">{app.experience}</p>
                            </div>
                          )}
                          {app.instrumentsTaught && (
                            <div>
                              <p className="text-zinc-400 text-[9px] font-bold uppercase tracking-wider">Instrumentos que leciona:</p>
                              <p className="text-zinc-750 dark:text-zinc-350 font-bold whitespace-pre-wrap leading-relaxed mt-0.5">{app.instrumentsTaught}</p>
                            </div>
                          )}
                          {app.curriculum && (
                            <div className="pt-1.5 border-t border-zinc-200/50 dark:border-zinc-800/50">
                              <p className="text-zinc-400 text-[9px] font-bold uppercase tracking-wider">Informações ou Link de Currículo:</p>
                              {app.curriculum.toLowerCase().startsWith("http") ? (
                                <a 
                                  href={app.curriculum} 
                                  target="_blank" 
                                  rel="noopener noreferrer" 
                                  className="text-blue-500 hover:underline font-black flex items-center gap-1 mt-1 break-all"
                                >
                                  Ver link enviado
                                </a>
                              ) : (
                                <p className="text-zinc-750 dark:text-zinc-350 font-medium whitespace-pre-wrap leading-relaxed mt-0.5">{app.curriculum}</p>
                              )}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex gap-2 justify-end pt-2 border-t border-zinc-100 dark:border-zinc-800/80">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handleRejectApplication(app)}
                          className="bg-transparent hover:bg-red-500/10 text-red-500 text-[10px] uppercase font-black px-3.5 h-8 rounded-lg flex items-center gap-1"
                        >
                          <Trash2 className="h-3 w-3" />
                          Excluir
                        </Button>
                        {!isApproved && (
                          <Button
                            size="sm"
                            onClick={() => handleApproveApplication(app)}
                            className="bg-emerald-500 hover:bg-emerald-600 text-white text-[10px] uppercase font-black px-3.5 h-8 rounded-lg flex items-center gap-1 shadow-md"
                          >
                            <Check className="h-3 w-3" />
                            Aprovar Candidatura
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        ) : (
          /* ATTENDANCE AUDIT TAB CONTENT FOR ADMIN */
          <div className="p-6 space-y-6">
            {/* Header & Policy Explanation Banner */}
            <div className="bg-amber-500/10 border border-amber-500/20 rounded-2xl p-4 flex items-start gap-3">
              <AlertCircle className="h-5 w-5 text-amber-500 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h4 className="text-xs font-black uppercase tracking-wider text-amber-600 dark:text-amber-400">
                  📌 Controle e Regra Oficial de Frequência de Alunos e Repasse de Professores
                </h4>
                <p className="text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed">
                  <strong>Falta sem justificativa:</strong> O aluno perde o direito à aula e o repasse equivalente a essa aula (25% da comissão mensal daquele aluno) <strong>É DESCONTADO do pagamento do professor</strong>.
                  <br />
                  <strong>Falta com justificativa:</strong> Mantém o direito à aula de reposição e não altera a comissão após o cumprimento da reposição.
                </p>
              </div>
            </div>

            {/* Audit Filters & Date Selection */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 bg-zinc-50 dark:bg-zinc-950 p-4 rounded-2xl border border-zinc-200 dark:border-zinc-800">
              <div className="flex flex-wrap items-center gap-3">
                <div>
                  <label className="text-[10px] font-black uppercase text-zinc-400 block mb-1">Filtrar por Professor</label>
                  <select
                    value={auditTeacherFilter}
                    onChange={(e) => setAuditTeacherFilter(e.target.value)}
                    className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 py-1.5 text-xs font-bold text-zinc-800 dark:text-zinc-100 outline-none"
                  >
                    <option value="Todos">Todos os Professores ({teachers.length})</option>
                    {teachers.map(t => (
                      <option key={t.id || t.uid} value={t.name}>{t.name} ({t.instrument || 'Violão'})</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-[10px] font-black uppercase text-zinc-400 block mb-1">Data/Data de Aula Auditada</label>
                  <input
                    type="date"
                    value={auditSelectedDate}
                    onChange={(e) => setAuditSelectedDate(e.target.value)}
                    className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 py-1.5 text-xs font-bold text-zinc-800 dark:text-zinc-100 outline-none font-mono"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 text-xs font-black">
                <span className="px-3 py-1.5 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                  🟢 Presença
                </span>
                <span className="px-3 py-1.5 rounded-xl bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20">
                  🔴 Sem Justif. (Perde aula & repasse)
                </span>
                <span className="px-3 py-1.5 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                  🟡 Com Justificativa
                </span>
              </div>
            </div>

            {/* Attendance Audit Table */}
            <div className="overflow-x-auto rounded-2xl border border-zinc-200 dark:border-zinc-800">
              <table className="w-full text-left text-xs">
                <thead className="bg-zinc-50 dark:bg-zinc-950 font-black uppercase text-[10px] text-zinc-500 border-b border-zinc-200 dark:border-zinc-800">
                  <tr>
                    <th className="p-4">Aluno / Curso</th>
                    <th className="p-4">Professor Responsável</th>
                    <th className="p-4">Status na Data ({auditSelectedDate})</th>
                    <th className="p-4">Mensalidade</th>
                    <th className="p-4">Repasse Aula (25%)</th>
                    <th className="p-4 text-center">Registrar / Alterar Frequência (ADM)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {usersList
                    .filter(u => u.role !== 'teacher' && u.role !== 'admin' && !isInsanosUserRecord(u) && !isGborgesUserRecord(u))
                    .filter(u => {
                      if (auditTeacherFilter === "Todos") return true;
                      const teacherName = (u.teacher || "").toLowerCase();
                      return teacherName.includes(auditTeacherFilter.toLowerCase());
                    })
                    .map(student => {
                      const tuition = Number(student.tuitionValue) || 150;
                      const perClassComm = (tuition * 0.40) / 4;
                      const statusOnDate = student.attendanceRecord?.[auditSelectedDate];
                      const countsOnDate = countAttendanceValue(statusOnDate);
                      const presentationOnDate = getAttendanceCellPresentation(statusOnDate);

                      const isPresenca = statusOnDate === 'presenca';
                      const isPresencaReposicao = statusOnDate === 'presenca+reposicao';
                      const isUnjustified = countsOnDate.unjustifiedAbsences > 0;
                      const isJustified = statusOnDate === 'falta_justificada';
                      const isReposicao = statusOnDate === 'reposicao';

                      return (
                        <tr key={student.id || student.uid} className="hover:bg-zinc-50/50 dark:hover:bg-zinc-850/30">
                          <td className="p-4">
                            <p className="font-black text-zinc-900 dark:text-zinc-100">{student.name}</p>
                            <p className="text-[10px] text-zinc-400">{student.contractedCourse || "Violão / Instrumento"}</p>
                          </td>
                          <td className="p-4 font-bold text-amber-500">
                            {student.teacher || "Ronan Barbosa"}
                          </td>
                          <td className="p-4">
                            {!statusOnDate ? (
                              <span className="text-[10px] text-zinc-400 font-medium italic">Não registrado</span>
                            ) : (
                              <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black uppercase ${presentationOnDate.badgeClass}`}>
                                {presentationOnDate.label}
                              </span>
                            )}
                          </td>
                          <td className="p-4 font-mono font-bold text-zinc-700 dark:text-zinc-300">
                            R$ {tuition.toLocaleString('pt-BR')}
                          </td>
                          <td className="p-4 font-mono">
                            {isUnjustified ? (
                              <div>
                                <span className="line-through text-zinc-400 text-xs">R$ {perClassComm.toFixed(2)}</span>
                                <span className="block text-red-500 font-black text-xs">R$ 0,00 (Descontado)</span>
                              </div>
                            ) : (
                              <span className="font-black text-emerald-600 dark:text-emerald-400">
                                R$ {perClassComm.toFixed(2)}
                              </span>
                            )}
                          </td>
                          <td className="p-4">
                            <div className="flex flex-wrap items-center justify-center gap-1.5">
                              <button
                                onClick={() => handleAdminUpdateAttendance(student.id || student.uid, auditSelectedDate, 'presenca')}
                                title="Marcar Presença"
                                className={`px-2.5 py-1 rounded-lg text-[10px] font-black transition-all ${
                                  isPresenca ? 'bg-emerald-500 text-white shadow-sm' : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500 hover:bg-emerald-500/20 hover:text-emerald-500'
                                }`}
                              >
                                Presença
                              </button>
                              <button
                                onClick={() => handleAdminUpdateAttendance(student.id || student.uid, auditSelectedDate, 'presenca+reposicao')}
                                title="Marcar 2 aulas no dia: Aula Normal + Reposição"
                                className={`px-2.5 py-1 rounded-lg text-[10px] font-black transition-all ${
                                  isPresencaReposicao ? 'bg-teal-500 text-white shadow-sm' : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500 hover:bg-teal-500/20 hover:text-teal-500'
                                }`}
                              >
                                Aula+Rep.
                              </button>
                              <button
                                onClick={() => handleAdminUpdateAttendance(student.id || student.uid, auditSelectedDate, 'falta_injustificada')}
                                title="Marcar Falta Sem Justificativa (Aluno perde a aula e o professor perde a comissão desta aula)"
                                className={`px-2.5 py-1 rounded-lg text-[10px] font-black transition-all ${
                                  isUnjustified ? 'bg-red-500 text-white shadow-sm' : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500 hover:bg-red-500/20 hover:text-red-500'
                                }`}
                              >
                                Falta S/ Justif.
                              </button>
                              <button
                                onClick={() => handleAdminUpdateAttendance(student.id || student.uid, auditSelectedDate, 'falta_justificada')}
                                title="Marcar Falta Com Justificativa"
                                className={`px-2.5 py-1 rounded-lg text-[10px] font-black transition-all ${
                                  isJustified ? 'bg-amber-500 text-white shadow-sm' : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500 hover:bg-amber-500/20 hover:text-amber-500'
                                }`}
                              >
                                Falta C/ Justif.
                              </button>
                              {statusOnDate && (
                                <button
                                  onClick={() => handleAdminUpdateAttendance(student.id || student.uid, auditSelectedDate, null)}
                                  title="Limpar registro"
                                  className="p-1 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* MODAL: ADD / EDIT TEACHER */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setShowAddModal(false)} />
          
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-6 shadow-2xl relative w-full max-w-md z-10 space-y-5 animate-in fade-in-50 zoom-in-95 duration-200">
            <button 
              onClick={() => setShowAddModal(false)}
              className="absolute right-4 top-4 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500 p-1.5 rounded-full"
            >
              <X className="h-4 w-4" />
            </button>

            <div>
              <span className="text-[10px] font-black uppercase tracking-widest bg-amber-500/10 text-amber-600 dark:text-amber-400 px-2 py-0.5 rounded-full border border-amber-500/15">
                Cadastro de Professor
              </span>
              <h3 className="text-lg font-black text-zinc-900 dark:text-zinc-100 flex items-center gap-2 mt-2">
                <Users className="h-5 w-5 text-amber-500" />
                {isEditing ? "Editar Credenciais" : "Cadastrar Professor"}
              </h3>
            </div>

            <form onSubmit={handleSaveTeacher} className="space-y-4">
              {/* Name */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-zinc-400">Nome:</label>
                <input 
                  type="text"
                  name="name"
                  placeholder="Nome do professor..."
                  value={formData.name}
                  onChange={handleInputChange}
                  className="w-full bg-white dark:bg-zinc-950 border-2 border-zinc-300 dark:border-zinc-700 rounded-xl px-3.5 h-11 text-sm font-bold focus:border-amber-500 outline-none text-zinc-900 dark:text-white placeholder-zinc-500 shadow-sm"
                  required
                />
              </div>

              {/* Email */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-zinc-400">E-mail de Login:</label>
                <input 
                  type="email"
                  name="email"
                  placeholder="email@escola.com"
                  value={formData.email}
                  onChange={handleInputChange}
                  className="w-full bg-white dark:bg-zinc-950 border-2 border-zinc-300 dark:border-zinc-700 rounded-xl px-3.5 h-11 text-sm font-bold focus:border-amber-500 outline-none text-zinc-900 dark:text-white placeholder-zinc-500 shadow-sm"
                  required
                  disabled={isEditing} // Email is primary login identifier, shouldn't change
                />
                <span className="text-[10px] text-zinc-400 italic font-medium block">
                  {isEditing ? "O e-mail de login não pode ser alterado para evitar inconsistência de Auth." : "O e-mail deve corresponder ao e-mail com o qual o professor fará login."}
                </span>
              </div>

              {/* Phone */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-zinc-400">Telefone / WhatsApp:</label>
                <input 
                  type="text"
                  name="phone"
                  placeholder="(00) 00000-0000"
                  value={formData.phone}
                  onChange={handleInputChange}
                  className="w-full bg-white dark:bg-zinc-950 border-2 border-zinc-300 dark:border-zinc-700 rounded-xl px-3.5 h-11 text-sm font-bold focus:border-amber-500 outline-none text-zinc-900 dark:text-white placeholder-zinc-500 shadow-sm"
                />
              </div>

              {/* Instrument & Status */}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-zinc-400">Instrumento:</label>
                  <select
                    name="instrument"
                    value={formData.instrument}
                    onChange={handleInputChange}
                    className="w-full bg-white dark:bg-zinc-950 border-2 border-zinc-300 dark:border-zinc-700 rounded-xl px-2 h-11 text-sm font-bold focus:border-amber-500 outline-none text-zinc-900 dark:text-white"
                  >
                    <option value="Violão">Violão</option>
                    <option value="Guitarra">Guitarra</option>
                    <option value="Musicalização Infantil">Musicalização Infantil</option>
                    <option value="Teclado">Teclado</option>
                    <option value="Teoria Musical">Teoria Musical</option>
                    <option value="Multi-instrumentista">Multi-instrumentista</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-zinc-400">Status:</label>
                  <select
                    name="status"
                    value={formData.status}
                    onChange={handleInputChange}
                    className="w-full bg-white dark:bg-zinc-950 border-2 border-zinc-200 dark:border-zinc-700 rounded-xl px-2 h-11 text-sm font-bold focus:border-amber-500 outline-none text-zinc-900 dark:text-white"
                  >
                    <option value="Ativo">Ativo</option>
                    <option value="Inativo">Inativo</option>
                  </select>
                </div>
              </div>

              {/* Form Buttons */}
              <div className="flex flex-wrap items-center gap-3 justify-between pt-3 border-t border-zinc-100 dark:border-zinc-800">
                <div>
                  {isEditing && formData.id && (
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() =>
                        handleDeleteTeacher({
                          id: formData.id,
                          name: formData.name || "Professor",
                          email: formData.email,
                        })
                      }
                      className="rounded-xl h-10 text-xs font-bold px-3 text-red-500 hover:bg-red-500/10 flex items-center gap-1.5"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Excluir Cadastro
                    </Button>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => setShowAddModal(false)}
                    className="rounded-xl h-10 text-xs font-bold px-4"
                  >
                    Cancelar
                  </Button>
                  <Button
                    type="submit"
                    className="bg-amber-500 hover:bg-amber-600 text-zinc-950 font-black text-xs uppercase tracking-wider rounded-xl h-10 px-5"
                  >
                    Confirmar Cadastro
                  </Button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: TEACHER FINANCIAL & STUDENT DETAILS FOR ADMIN */}
      {selectedTeacherFinance && (() => {
        const m = getTeacherMetrics(selectedTeacherFinance);
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setSelectedTeacherFinance(null)} />

            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-6 shadow-2xl relative w-full max-w-2xl max-h-[90vh] overflow-y-auto z-10 space-y-6 animate-in fade-in-50 zoom-in-95 duration-200 font-sans">
              <button 
                onClick={() => setSelectedTeacherFinance(null)}
                className="absolute right-4 top-4 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500 p-1.5 rounded-full"
              >
                <X className="h-4 w-4" />
              </button>

              <div>
                <span className="text-[10px] font-black uppercase tracking-widest bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 px-2.5 py-1 rounded-full border border-emerald-500/20">
                  📊 Contabilidade e Carteira do Professor
                </span>
                <h3 className="text-xl font-black text-zinc-900 dark:text-zinc-100 flex items-center gap-2 mt-2">
                  <Users className="h-5 w-5 text-amber-500" />
                  {selectedTeacherFinance.name}
                </h3>
                <p className="text-xs text-zinc-400 mt-0.5">{selectedTeacherFinance.email} • Especialidade: {selectedTeacherFinance.instrument || "Violão"}</p>
              </div>

              {/* Financial KPI Cards for this Teacher */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-1">
                  <span className="text-[10px] font-black uppercase text-zinc-400">Total de Alunos</span>
                  <p className="text-2xl font-black text-blue-600 dark:text-blue-400">{m.activeCount} <span className="text-xs font-normal text-zinc-400">ativos</span></p>
                  <p className="text-[10px] text-zinc-400">{m.totalCount} cadastrados com o prof.</p>
                </div>

                <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-1">
                  <span className="text-[10px] font-black uppercase text-zinc-400">Comissão Base (40%)</span>
                  <p className="text-2xl font-black text-zinc-900 dark:text-zinc-100 font-mono">R$ {m.baseTeacherEarnings.toLocaleString('pt-BR')}</p>
                  <p className="text-[10px] text-zinc-400">Bruto sem faltas</p>
                </div>

                <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/20 space-y-1">
                  <span className="text-[10px] font-black uppercase text-red-500">Descontos por Faltas</span>
                  <p className="text-2xl font-black text-red-500 font-mono">-R$ {m.totalDeductions.toLocaleString('pt-BR')}</p>
                  <p className="text-[10px] text-red-500/80">Aulas s/ justificativa</p>
                </div>

                <div className="p-4 rounded-2xl bg-emerald-500/10 dark:bg-emerald-500/15 border border-emerald-500/30 space-y-1">
                  <span className="text-[10px] font-black uppercase text-emerald-600 dark:text-emerald-400">Repasse Líquido (40%)</span>
                  <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400 font-mono">R$ {m.netTeacherEarnings.toLocaleString('pt-BR')}</p>
                  <p className="text-[10px] text-emerald-600/80 dark:text-emerald-400/80">A Pagar ao Professor</p>
                </div>
              </div>

              {/* Detailed List of Students */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-black uppercase tracking-wider text-zinc-500">
                    Detalhamento dos Alunos e Frequência
                  </h4>
                  <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2.5 py-0.5 rounded-full border border-emerald-500/20">
                    {m.paidCount} de {m.activeCount} mensalidades pagas este mês
                  </span>
                </div>

                {m.students.length === 0 ? (
                  <div className="p-8 text-center bg-zinc-50 dark:bg-zinc-950/50 rounded-2xl border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-400 space-y-1">
                    <p className="font-extrabold text-zinc-600 dark:text-zinc-300">Nenhum aluno vinculado a este professor ainda.</p>
                    <p>Você pode selecionar este professor ao cadastrar ou editar um aluno na "Gestão de Alunos".</p>
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-2xl border border-zinc-200 dark:border-zinc-800">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-zinc-50 dark:bg-zinc-950 font-black uppercase text-[10px] text-zinc-500 border-b border-zinc-200 dark:border-zinc-800">
                        <tr>
                          <th className="p-3">Aluno</th>
                          <th className="p-3">Mensalidade</th>
                          <th className="p-3">Faltas S/ Just.</th>
                          <th className="p-3">Ganhos Líquidos</th>
                          <th className="p-3">Status Pagamento</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                        {m.students.map((student: any) => {
                          const tuition = Number(student.tuitionValue) || 150;
                          const baseComm = tuition * 0.40;
                          const record = student.attendanceRecord || {};
                          const unjustifiedCount: number = (Object.values(record) as string[]).reduce(
                            (acc, val) => acc + countAttendanceValue(val).unjustifiedAbsences,
                            0
                          );
                          const deduction = unjustifiedCount * (baseComm / 4);
                          const netComm = Math.max(0, baseComm - deduction);

                          const isPaid = student.monthlyPaymentStatus === 'paid';
                          const isOverdue = student.monthlyPaymentStatus === 'overdue';
                          return (
                            <tr key={student.id || student.uid} className="hover:bg-zinc-50/50 dark:hover:bg-zinc-850/30">
                              <td className="p-3">
                                <p className="font-black text-zinc-900 dark:text-zinc-100">{student.name}</p>
                                <p className="text-[10px] text-zinc-400">{student.email || student.phone || "Aluno IMO"}</p>
                              </td>
                              <td className="p-3 font-mono font-bold text-zinc-700 dark:text-zinc-350">
                                R$ {tuition.toLocaleString('pt-BR')}
                              </td>
                              <td className="p-3">
                                {unjustifiedCount > 0 ? (
                                  <span className="text-red-500 font-extrabold flex items-center gap-1">
                                    🔴 {unjustifiedCount} (-R$ {deduction.toFixed(2)})
                                  </span>
                                ) : (
                                  <span className="text-emerald-500 font-extrabold">🟢 0 (Sem faltas)</span>
                                )}
                              </td>
                              <td className="p-3 font-mono font-black text-emerald-600 dark:text-emerald-400">
                                R$ {netComm.toFixed(2)}
                              </td>
                              <td className="p-3">
                                <span className={`inline-flex px-2 py-0.5 rounded-full text-[9px] font-black uppercase ${
                                  isPaid
                                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                                    : isOverdue
                                    ? 'bg-red-500/15 text-red-600 dark:text-red-400 border border-red-500/20'
                                    : 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/20'
                                }`}>
                                  {isPaid ? '🟢 PAGA' : isOverdue ? '🔴 EM ATRASO' : '🟡 PENDENTE'}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="flex justify-end pt-2 border-t border-zinc-100 dark:border-zinc-800">
                <Button
                  type="button"
                  onClick={() => setSelectedTeacherFinance(null)}
                  className="bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 hover:bg-zinc-800 dark:hover:bg-zinc-200 font-bold text-xs rounded-xl h-10 px-6"
                >
                  Fechar
                </Button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* DELETE CONFIRMATION MODAL */}
      {confirmDeleteModal && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            onClick={() => !isDeletingItem && setConfirmDeleteModal(null)}
          />
          <div className="relative z-10 w-full max-w-md bg-white dark:bg-zinc-900 border border-red-500/35 rounded-3xl p-6 shadow-2xl space-y-4 font-sans">
            <div className="flex items-start gap-3">
              <div className="h-11 w-11 rounded-2xl bg-red-500/15 border border-red-500/30 text-red-500 flex items-center justify-center shrink-0">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <span className="text-[10px] font-black uppercase tracking-widest text-red-500">
                  Exclusão Definitiva • IMO
                </span>
                <h3 className="text-lg font-black text-zinc-900 dark:text-white leading-tight">
                  {confirmDeleteModal.kind === "application"
                    ? `Excluir candidatura de ${confirmDeleteModal.name}?`
                    : `Excluir professor ${confirmDeleteModal.name}?`}
                </h3>
                {confirmDeleteModal.email && (
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 break-all">
                    {confirmDeleteModal.email}
                  </p>
                )}
              </div>
            </div>

            <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed bg-zinc-50 dark:bg-zinc-950/70 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-3.5">
              {confirmDeleteModal.kind === "application"
                ? "Esta ficha de candidatura será removida permanentemente."
                : "O cadastro deste professor será removido permanentemente do sistema da IMO."}
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <Button
                type="button"
                variant="ghost"
                disabled={isDeletingItem}
                onClick={() => setConfirmDeleteModal(null)}
                className="rounded-xl text-xs font-bold text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                Cancelar
              </Button>
              <Button
                type="button"
                disabled={isDeletingItem}
                onClick={handleConfirmDeleteModal}
                className="bg-red-600 hover:bg-red-700 text-white font-black text-xs uppercase rounded-xl px-5 h-10 flex items-center gap-1.5"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>{isDeletingItem ? "Excluindo..." : "Excluir Cadastro"}</span>
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
