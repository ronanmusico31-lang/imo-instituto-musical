import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  Plus,
  Trash2,
  Check,
  Edit3,
  Calendar,
  Clock,
  CheckCircle,
  MessageSquare,
  User,
  Target,
  FileText,
  RefreshCw,
  Save,
  Users,
  RotateCcw,
  LayoutGrid,
} from "lucide-react";
import { doc, setDoc, onSnapshot } from "firebase/firestore";
import { db } from "../lib/firebase";
import { toast } from "sonner";
import { motion, AnimatePresence } from "motion/react";

export interface StudySlot {
  id: string;
  time: string;
  topic: string;
  duration: number; // minutes
  completed: boolean;
  notes?: string;
  createdByRole?: "student" | "teacher" | "admin" | string;
  createdByName?: string;
}

export interface DaySchedule {
  [day: string]: StudySlot[];
}

export interface StudentSchedule {
  studentId: string;
  studentName: string;
  studentEmail: string;
  weeklySchedule: DaySchedule;
  teacherNotes: string;
  recommendedHours: number; // Weekly goal
  lastUpdated: string;
  lastModifiedBy: "student" | "teacher" | "admin" | string;
}

interface StudentScheduleBoardProps {
  studentId: string;
  studentName: string;
  studentEmail: string;
  isEditableByCurrentUser: boolean;
  currentUserRole: "student" | "teacher" | "admin" | string;
  currentUserId: string;
  currentUserName?: string;
}

const DAYS_OF_WEEK = [
  "Segunda",
  "Terça",
  "Quarta",
  "Quinta",
  "Sexta",
  "Sábado",
  "Domingo",
];

const LEGACY_TEMPLATE_IDS = new Set(["1", "2", "3", "4", "5", "6"]);
const LEGACY_TEMPLATE_TOPICS = new Set([
  "Exercícios de Aquecimento ⚡",
  "Prática de Repertório 🎸",
  "Técnica e Digitação / Escalas 🎼",
  "Estudo de Leitura e Teoria 📖",
  "Improvisação e Criação / Ouvido 🎧",
  "Revisão e Metas da Semana 🔄",
]);
const LEGACY_TEACHER_NOTE_PREFIX =
  "Prof. Ronan Barbosa: Olá! Preparei um cronograma inicial";

function createBlankWeeklySchedule(): DaySchedule {
  const clean: DaySchedule = {};
  DAYS_OF_WEEK.forEach((day) => {
    clean[day] = [];
  });
  return clean;
}

function isUntouchedLegacyTemplate(data: StudentSchedule): boolean {
  const note = (data.teacherNotes || "").trim();
  const hasLegacyNote = note.startsWith(LEGACY_TEACHER_NOTE_PREFIX);
  const allSlots = DAYS_OF_WEEK.flatMap((d) =>
    Array.isArray(data.weeklySchedule?.[d]) ? data.weeklySchedule[d] : []
  );

  if (allSlots.length === 0) {
    return hasLegacyNote;
  }

  const allSlotsAreUntouchedTemplate = allSlots.every(
    (slot) =>
      !slot.completed &&
      !slot.createdByRole &&
      LEGACY_TEMPLATE_IDS.has(String(slot.id)) &&
      LEGACY_TEMPLATE_TOPICS.has(slot.topic)
  );

  return hasLegacyNote && allSlotsAreUntouchedTemplate;
}

export function StudentScheduleBoard({
  studentId,
  studentName,
  studentEmail,
  isEditableByCurrentUser,
  currentUserRole,
  currentUserId,
  currentUserName,
}: StudentScheduleBoardProps) {
  const [schedule, setSchedule] = useState<StudentSchedule | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedDay, setSelectedDay] = useState<string>("Segunda");
  const [viewMode, setViewMode] = useState<"day" | "week">("day");

  // Interactive Modal state for adding/editing slots
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalDay, setModalDay] = useState<string>("Segunda");
  const [editingSlotId, setEditingSlotId] = useState<string | null>(null);
  const [slotTime, setSlotTime] = useState("14:00 - 14:45");
  const [slotTopic, setSlotTopic] = useState("");
  const [slotDuration, setSlotDuration] = useState(45);
  const [slotNotes, setSlotNotes] = useState("");

  // Teacher feedback notes states
  const [tempTeacherNotes, setTempTeacherNotes] = useState("");
  const [tempRecommendedHours, setTempRecommendedHours] = useState(5);
  const [isSavingFeedback, setIsSavingFeedback] = useState(false);
  const [isSavingSlot, setIsSavingSlot] = useState(false);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [isClearingAll, setIsClearingAll] = useState(false);
  const [confirmDeleteSlotKey, setConfirmDeleteSlotKey] = useState<string | null>(null);

  const cleanedLegacyIdsRef = useRef<Set<string>>(new Set());

  const userRoleLower = (currentUserRole || "student").toLowerCase().trim();
  const isTeacherOrAdmin = userRoleLower === "teacher" || userRoleLower === "admin";
  const resolvedAuthorName =
    (currentUserName || "").trim() ||
    (isTeacherOrAdmin ? "Professor" : studentName || "Aluno");

  // Watch schedule from Firestore in real time
  useEffect(() => {
    if (!studentId) return;
    setLoading(true);
    setConfirmClearAll(false);
    setConfirmDeleteSlotKey(null);

    const docRef = doc(db, "study_schedules", studentId);
    const unsubscribe = onSnapshot(
      docRef,
      (docSnap) => {
        if (docSnap.exists()) {
          const data = docSnap.data() as StudentSchedule;

          // Auto-clean untouched legacy pre-made templates so old default models never persist
          if (isUntouchedLegacyTemplate(data)) {
            const blankSchedule: StudentSchedule = {
              studentId,
              studentName: data.studentName || studentName || "Aluno",
              studentEmail: data.studentEmail || studentEmail || "",
              weeklySchedule: createBlankWeeklySchedule(),
              teacherNotes: "",
              recommendedHours: data.recommendedHours || 5,
              lastUpdated: new Date().toISOString(),
              lastModifiedBy: userRoleLower,
            };
            setSchedule(blankSchedule);
            setTempTeacherNotes("");
            setTempRecommendedHours(blankSchedule.recommendedHours);

            if (!cleanedLegacyIdsRef.current.has(studentId)) {
              cleanedLegacyIdsRef.current.add(studentId);
              setDoc(docRef, blankSchedule, { merge: false }).catch((err) => {
                console.warn("Aviso ao limpar modelo antigo:", err);
              });
            }
            setLoading(false);
            return;
          }

          const cleanWeekly = createBlankWeeklySchedule();
          DAYS_OF_WEEK.forEach((d) => {
            cleanWeekly[d] = Array.isArray(data.weeklySchedule?.[d])
              ? data.weeklySchedule[d]
              : [];
          });

          setSchedule({
            ...data,
            weeklySchedule: cleanWeekly,
          });
          setTempTeacherNotes(data.teacherNotes || "");
          setTempRecommendedHours(data.recommendedHours || 5);
        } else {
          // Initialize blank collaborative schedule in memory (no ready-made templates)
          setSchedule(null);
          setTempTeacherNotes("");
          setTempRecommendedHours(5);
        }
        setLoading(false);
      },
      (error) => {
        console.error("Erro ao escutar cronograma:", error);
        toast.error("Erro ao sincronizar cronograma de estudos.");
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, [studentId, studentName, studentEmail, userRoleLower]);

  // Effective schedule object (never forces ready-made templates)
  const effectiveSchedule: StudentSchedule = useMemo(() => {
    if (schedule) return schedule;
    return {
      studentId,
      studentName: studentName || "Aluno",
      studentEmail: studentEmail || "",
      weeklySchedule: createBlankWeeklySchedule(),
      teacherNotes: "",
      recommendedHours: 5,
      lastUpdated: "",
      lastModifiedBy: "",
    };
  }, [schedule, studentId, studentName, studentEmail]);

  const buildBasePayload = (overrides: Partial<StudentSchedule>): StudentSchedule => ({
    studentId,
    studentName: effectiveSchedule.studentName || studentName || "Aluno",
    studentEmail: effectiveSchedule.studentEmail || studentEmail || "",
    weeklySchedule: effectiveSchedule.weeklySchedule,
    teacherNotes: effectiveSchedule.teacherNotes || "",
    recommendedHours: effectiveSchedule.recommendedHours || 5,
    lastUpdated: new Date().toISOString(),
    lastModifiedBy: userRoleLower,
    ...overrides,
  });

  // Clear entire schedule back to clean collaborative blank state
  const handleClearEntireSchedule = async () => {
    if (!confirmClearAll) {
      setConfirmClearAll(true);
      return;
    }

    setIsClearingAll(true);
    try {
      const docRef = doc(db, "study_schedules", studentId);
      const blankPayload = buildBasePayload({
        weeklySchedule: createBlankWeeklySchedule(),
        teacherNotes: "",
      });
      await setDoc(docRef, blankPayload, { merge: false });
      setTempTeacherNotes("");
      setConfirmClearAll(false);
      toast.success("Roteiro limpo! Agora vocês podem montar os estudos do zero.");
    } catch (err) {
      console.error("Erro ao limpar roteiro:", err);
      toast.error("Erro ao limpar o roteiro de estudos.");
    } finally {
      setIsClearingAll(false);
    }
  };

  // Toggle study slot completion (student or teacher check-in)
  const handleToggleCompletion = async (day: string, slotId: string) => {
    const updatedWeekly: DaySchedule = { ...effectiveSchedule.weeklySchedule };
    updatedWeekly[day] = (updatedWeekly[day] || []).map((slot) => {
      if (slot.id === slotId) {
        const nextStatus = !slot.completed;
        if (nextStatus) {
          toast.success("Treino diário concluído! Excelente dedicação!");
        }
        return { ...slot, completed: nextStatus };
      }
      return slot;
    });

    try {
      const docRef = doc(db, "study_schedules", studentId);
      await setDoc(docRef, buildBasePayload({ weeklySchedule: updatedWeekly }), {
        merge: true,
      });
    } catch (err) {
      console.error("Erro ao alternar conclusão:", err);
      toast.error("Erro ao salvar progresso.");
    }
  };

  // Save changes to a daily study block (Add / Edit)
  const handleSaveSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTopic = slotTopic.trim();
    if (!cleanTopic) {
      toast.error("Informe o conteúdo ou exercício de estudo.");
      return;
    }

    const targetDay = modalDay || selectedDay;
    setIsSavingSlot(true);
    try {
      const updatedWeekly: DaySchedule = { ...effectiveSchedule.weeklySchedule };
      const currentDaySlots = [...(updatedWeekly[targetDay] || [])];

      if (editingSlotId) {
        updatedWeekly[targetDay] = currentDaySlots.map((slot) => {
          if (slot.id === editingSlotId) {
            return {
              ...slot,
              time: slotTime.trim() || "Livre",
              topic: cleanTopic,
              duration: Number(slotDuration) || 30,
              notes: slotNotes.trim(),
            };
          }
          return slot;
        });
        toast.success("Bloco de estudo atualizado!");
      } else {
        const newSlot: StudySlot = {
          id: `${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 7)}`,
          time: slotTime.trim() || "Livre",
          topic: cleanTopic,
          duration: Number(slotDuration) || 30,
          completed: false,
          notes: slotNotes.trim(),
          createdByRole: isTeacherOrAdmin ? "teacher" : "student",
          createdByName: resolvedAuthorName,
        };
        updatedWeekly[targetDay] = [...currentDaySlots, newSlot];
        updatedWeekly[targetDay].sort((a, b) => a.time.localeCompare(b.time));
        toast.success(`Estudo adicionado para ${targetDay}!`);
      }

      const docRef = doc(db, "study_schedules", studentId);
      await setDoc(docRef, buildBasePayload({ weeklySchedule: updatedWeekly }), {
        merge: true,
      });

      setSelectedDay(targetDay);
      setIsModalOpen(false);
      resetModalFields();
    } catch (err) {
      console.error("Erro ao salvar treino:", err);
      toast.error("Não foi possível salvar o bloco de estudo.");
    } finally {
      setIsSavingSlot(false);
    }
  };

  // Delete a study slot (2-click safe confirmation, works reliably inside iframes/PWA)
  const handleDeleteSlot = async (day: string, slotId: string) => {
    const key = `${day}::${slotId}`;
    if (confirmDeleteSlotKey !== key) {
      setConfirmDeleteSlotKey(key);
      return;
    }

    try {
      const updatedWeekly: DaySchedule = { ...effectiveSchedule.weeklySchedule };
      updatedWeekly[day] = (updatedWeekly[day] || []).filter(
        (slot) => slot.id !== slotId
      );

      const docRef = doc(db, "study_schedules", studentId);
      await setDoc(docRef, buildBasePayload({ weeklySchedule: updatedWeekly }), {
        merge: true,
      });

      setConfirmDeleteSlotKey(null);
      toast.success("Bloco removido do roteiro!");
    } catch (err) {
      console.error("Erro ao apagar treino:", err);
      toast.error("Erro ao remover bloco de estudo.");
    }
  };

  // Save Teacher notes & target weekly hours
  const handleSaveTeacherFeedback = async () => {
    setIsSavingFeedback(true);
    try {
      const docRef = doc(db, "study_schedules", studentId);
      await setDoc(
        docRef,
        buildBasePayload({
          teacherNotes: tempTeacherNotes.trim(),
          recommendedHours: Number(tempRecommendedHours) || 5,
        }),
        { merge: true }
      );
      toast.success("Orientação do Professor salva com sucesso!");
    } catch (err) {
      console.error("Erro ao salvar orientação do professor:", err);
      toast.error("Erro ao salvar orientação do professor.");
    } finally {
      setIsSavingFeedback(false);
    }
  };

  const resetModalFields = () => {
    setEditingSlotId(null);
    setSlotTime("14:00 - 14:45");
    setSlotTopic("");
    setSlotDuration(45);
    setSlotNotes("");
  };

  const handleOpenAddModal = (dayOverride?: string) => {
    resetModalFields();
    const dayToUse = dayOverride || selectedDay;
    setSelectedDay(dayToUse);
    setModalDay(dayToUse);
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (day: string, slot: StudySlot) => {
    setSelectedDay(day);
    setModalDay(day);
    setEditingSlotId(slot.id);
    setSlotTime(slot.time);
    setSlotTopic(slot.topic);
    setSlotDuration(slot.duration);
    setSlotNotes(slot.notes || "");
    setIsModalOpen(true);
  };

  // Statistics
  const { completedMin, totalMin, countCompleted, countTotal } = useMemo(() => {
    let cMin = 0;
    let tMin = 0;
    let cCount = 0;
    let tCount = 0;

    DAYS_OF_WEEK.forEach((day) => {
      const slots = effectiveSchedule.weeklySchedule[day] || [];
      slots.forEach((slot) => {
        tCount++;
        tMin += Number(slot.duration) || 0;
        if (slot.completed) {
          cCount++;
          cMin += Number(slot.duration) || 0;
        }
      });
    });

    return {
      completedMin: cMin,
      totalMin: tMin,
      countCompleted: cCount,
      countTotal: tCount,
    };
  }, [effectiveSchedule]);

  const totalHours = (totalMin / 60).toFixed(1);
  const completedHours = (completedMin / 60).toFixed(1);
  const progressPercent =
    countTotal > 0 ? Math.round((countCompleted / countTotal) * 100) : 0;

  const targetRecommendedMinutes = (effectiveSchedule.recommendedHours || 5) * 60;
  const targetPercent =
    targetRecommendedMinutes > 0
      ? Math.round((totalMin / targetRecommendedMinutes) * 100)
      : 0;

  const hasAnyContent =
    countTotal > 0 || Boolean((effectiveSchedule.teacherNotes || "").trim());

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center p-12 text-center text-zinc-400">
        <RefreshCw className="h-8 w-8 animate-spin mb-3 text-amber-500" />
        <p className="text-sm font-semibold uppercase tracking-wider">
          Carregando roteiro diário de estudos...
        </p>
      </div>
    );
  }

  const activeDaySlots = effectiveSchedule.weeklySchedule[selectedDay] || [];

  const renderSlotCard = (day: string, slot: StudySlot) => {
    const isCreatedByTeacher =
      slot.createdByRole === "teacher" || slot.createdByRole === "admin";
    const isCreatedByStudent = slot.createdByRole === "student";
    const deleteKey = `${day}::${slot.id}`;
    const isPendingDelete = confirmDeleteSlotKey === deleteKey;

    return (
      <motion.div
        layout
        key={slot.id}
        className={`flex flex-col sm:flex-row sm:items-center justify-between p-4 rounded-2xl border transition-all duration-300 gap-4 ${
          slot.completed
            ? "bg-emerald-500/[0.03] dark:bg-emerald-500/[0.02] border-emerald-500/30 text-emerald-900 dark:text-emerald-100"
            : "bg-white dark:bg-zinc-950 border-zinc-200 dark:border-zinc-850 text-zinc-800 dark:text-zinc-100"
        }`}
      >
        <div className="flex items-start gap-3.5 min-w-0 flex-1">
          <button
            type="button"
            onClick={() => handleToggleCompletion(day, slot.id)}
            className={`h-5 w-5 rounded-md border shrink-0 flex items-center justify-center transition-all cursor-pointer mt-0.5 ${
              slot.completed
                ? "bg-emerald-500 border-emerald-500 text-white"
                : "border-zinc-300 dark:border-zinc-700 hover:border-amber-500"
            }`}
            title={
              slot.completed
                ? "Desmarcar conclusão"
                : "Marcar estudo como concluído"
            }
          >
            {slot.completed && <Check className="h-3.5 w-3.5 stroke-[4]" />}
          </button>

          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`text-[11px] font-black font-mono tracking-tight px-2.5 py-1 rounded-lg border-2 ${
                  slot.completed
                    ? "bg-emerald-500/15 text-emerald-950 dark:text-emerald-300 border-emerald-500/30"
                    : "bg-zinc-100 dark:bg-zinc-900 text-zinc-950 dark:text-white border-zinc-300 dark:border-zinc-700 shadow-xs"
                }`}
              >
                {slot.time} ({slot.duration} min)
              </span>

              {isCreatedByTeacher && (
                <span className="text-[9px] bg-purple-500/15 text-purple-600 dark:text-purple-300 border border-purple-500/30 font-extrabold px-2 py-0.5 rounded uppercase tracking-wider">
                  Definido pelo Professor
                </span>
              )}
              {isCreatedByStudent && (
                <span className="text-[9px] bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border border-cyan-500/30 font-extrabold px-2 py-0.5 rounded uppercase tracking-wider">
                  Adicionado pelo Aluno
                </span>
              )}

              {slot.completed && (
                <span className="text-[9px] bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-extrabold px-2 py-0.5 rounded uppercase tracking-wider flex items-center gap-0.5">
                  <CheckCircle className="h-2.5 w-2.5" /> Treinado
                </span>
              )}
            </div>

            <h5
              className={`text-sm font-bold ${
                slot.completed
                  ? "line-through text-zinc-500 dark:text-zinc-400"
                  : "text-zinc-900 dark:text-zinc-50"
              }`}
            >
              {slot.topic}
            </h5>

            {slot.notes && (
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 whitespace-pre-line">
                Roteiro: {slot.notes}
              </p>
            )}
          </div>
        </div>

        {isEditableByCurrentUser && (
          <div className="flex items-center gap-1.5 self-end sm:self-auto shrink-0">
            <button
              type="button"
              onClick={() => handleOpenEditModal(day, slot)}
              className="p-2 text-zinc-400 hover:text-amber-500 dark:hover:text-amber-400 hover:bg-zinc-100 dark:hover:bg-zinc-900 rounded-lg cursor-pointer transition-colors"
              title="Editar bloco de estudo"
            >
              <Edit3 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => handleDeleteSlot(day, slot.id)}
              onBlur={() => {
                if (isPendingDelete) setConfirmDeleteSlotKey(null);
              }}
              className={`px-2 py-1.5 rounded-lg cursor-pointer transition-colors text-[10px] font-black uppercase tracking-wider flex items-center gap-1 ${
                isPendingDelete
                  ? "bg-red-500 text-white hover:bg-red-600"
                  : "text-zinc-400 hover:text-red-500 dark:hover:text-red-400 hover:bg-zinc-100 dark:hover:bg-zinc-900"
              }`}
              title={isPendingDelete ? "Clique novamente para confirmar" : "Remover bloco de estudo"}
            >
              <Trash2 className="h-4 w-4" />
              {isPendingDelete && <span>Excluir?</span>}
            </button>
          </div>
        )}
      </motion.div>
    );
  };

  return (
    <div className="space-y-6 font-sans" data-current-user-id={currentUserId}>
      {/* Collaborative Header Banner */}
      <div className="rounded-2xl border border-amber-500/25 bg-amber-500/[0.06] px-4 py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3">
          <div className="h-9 w-9 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-500 shrink-0">
            <Users className="h-4.5 w-4.5" />
          </div>
          <div>
            <p className="text-xs font-black uppercase tracking-wider text-zinc-900 dark:text-zinc-100">
              Roteiro Diário Personalizado (Professor + Aluno)
            </p>
            <p className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
              {isTeacherOrAdmin
                ? `Sem modelos prontos: crie o roteiro diário junto com ${effectiveSchedule.studentName}. Tudo é sincronizado em tempo real com o aluno.`
                : "Sem modelos prontos: construa este roteiro diário em conjunto com seu professor. Tudo o que vocês combinarem aparece aqui em tempo real."}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isEditableByCurrentUser && hasAnyContent && (
            <button
              type="button"
              onClick={handleClearEntireSchedule}
              onBlur={() => setConfirmClearAll(false)}
              disabled={isClearingAll}
              className={`px-3 py-2.5 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer border ${
                confirmClearAll
                  ? "bg-red-500 text-white border-red-500 hover:bg-red-600"
                  : "bg-white/80 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700 hover:border-red-500/50 hover:text-red-500"
              }`}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>
                {isClearingAll
                  ? "Limpando..."
                  : confirmClearAll
                  ? "Confirmar Limpeza?"
                  : "Limpar Roteiro"}
              </span>
            </button>
          )}

          {isEditableByCurrentUser && (
            <button
              type="button"
              onClick={() => handleOpenAddModal()}
              className="px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-black text-xs uppercase tracking-wider rounded-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow"
            >
              <Plus className="h-4 w-4" />
              <span>Adicionar em {selectedDay}</span>
            </button>
          )}
        </div>
      </div>

      {/* Bento Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-stretch">
        <div className="md:col-span-4 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-6 relative overflow-hidden flex flex-col justify-between shadow-sm">
          <div className="absolute top-0 right-0 w-32 h-32 bg-[#FFD700]/5 rounded-full blur-2xl pointer-events-none" />
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-amber-500 dark:text-amber-400">
              <Target className="h-4 w-4" />
              <span className="text-[10px] font-black uppercase tracking-widest">
                PROGRESSO DA SEMANA
              </span>
            </div>
            <div className="space-y-1">
              <span className="text-3xl font-black text-zinc-900 dark:text-zinc-50 tracking-tight">
                {progressPercent}%
              </span>
              <p className="text-zinc-500 dark:text-zinc-400 text-xs font-bold">
                das atividades do roteiro concluídas ({completedHours}h realizadas).
              </p>
            </div>
          </div>

          <div className="space-y-2 mt-6">
            <div className="h-2 w-full bg-zinc-100 dark:bg-zinc-900 rounded-full overflow-hidden">
              <div
                className="h-full bg-amber-500 rounded-full transition-all duration-500"
                style={{ width: `${Math.min(progressPercent, 100)}%` }}
              />
            </div>
            <div className="flex justify-between items-center text-[10px] font-extrabold text-zinc-400 dark:text-zinc-500 uppercase tracking-wider">
              <span>{countCompleted} concluídos</span>
              <span>{countTotal} no roteiro</span>
            </div>
          </div>
        </div>

        <div className="md:col-span-4 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-6 relative overflow-hidden flex flex-col justify-between shadow-sm">
          <div className="absolute top-0 right-0 w-32 h-32 bg-blue-500/5 rounded-full blur-2xl pointer-events-none" />
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-blue-500">
              <Clock className="h-4 w-4" />
              <span className="text-[10px] font-black uppercase tracking-widest">
                CARGA HORÁRIA COMBINADA
              </span>
            </div>
            <div className="space-y-1">
              <span className="text-3xl font-black text-zinc-900 dark:text-zinc-50 tracking-tight">
                {totalHours}h{" "}
                <span className="text-zinc-400 text-sm">
                  / {effectiveSchedule.recommendedHours}h
                </span>
              </span>
              <p className="text-zinc-500 dark:text-zinc-400 text-xs font-bold">
                Planejado no roteiro vs. meta semanal definida com o professor.
              </p>
            </div>
          </div>

          <div className="space-y-2 mt-6">
            <div className="h-2 w-full bg-zinc-100 dark:bg-zinc-900 rounded-full overflow-hidden">
              <div
                className="h-full bg-blue-500 rounded-full transition-all duration-500"
                style={{ width: `${Math.min(targetPercent, 100)}%` }}
              />
            </div>
            <div className="flex justify-between items-center text-[10px] font-extrabold text-zinc-400 dark:text-zinc-500 uppercase tracking-wider">
              <span>{targetPercent}% da meta</span>
              <span>Construído sob medida</span>
            </div>
          </div>
        </div>

        <div className="md:col-span-4 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-6 relative overflow-hidden flex flex-col justify-between shadow-sm">
          <div className="absolute top-0 right-0 w-32 h-32 bg-purple-500/5 rounded-full blur-2xl pointer-events-none" />
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-purple-500">
              <User className="h-4 w-4" />
              <span className="text-[10px] font-black uppercase tracking-widest">
                ALUNO
              </span>
            </div>
            <div className="space-y-1">
              <h4 className="text-md font-black text-zinc-900 dark:text-zinc-100 leading-tight truncate">
                {effectiveSchedule.studentName}
              </h4>
              <p className="text-zinc-500 dark:text-zinc-400 text-[11px] font-bold truncate">
                {effectiveSchedule.studentEmail || "Cadastro IMO"}
              </p>
            </div>
          </div>

          <div className="flex gap-2 items-center text-[10px] text-zinc-400 dark:text-zinc-500 font-extrabold uppercase border-t border-zinc-100 dark:border-zinc-900 pt-4 mt-4 shrink-0">
            <FileText className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
            <span className="truncate">
              {effectiveSchedule.lastModifiedBy
                ? `Última edição: ${
                    effectiveSchedule.lastModifiedBy === "teacher" ||
                    effectiveSchedule.lastModifiedBy === "admin"
                      ? "Professor"
                      : "Aluno"
                  }`
                : "Em branco — pronto para montar"}
            </span>
          </div>
        </div>
      </div>

      {/* View Mode & Day Selector */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <label className="text-[10px] font-black text-zinc-400 dark:text-zinc-500 uppercase tracking-widest block">
            Escolha o dia da semana ou veja o roteiro completo (Segunda a Domingo)
          </label>
          <div className="inline-flex bg-zinc-100 dark:bg-zinc-900 p-1 rounded-xl border border-zinc-200 dark:border-zinc-800 w-fit">
            <button
              type="button"
              onClick={() => setViewMode("day")}
              className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 cursor-pointer transition-all ${
                viewMode === "day"
                  ? "bg-amber-500 text-zinc-950 shadow-sm"
                  : "text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
              }`}
            >
              <Calendar className="h-3.5 w-3.5" />
              <span>Por Dia</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("week")}
              className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 cursor-pointer transition-all ${
                viewMode === "week"
                  ? "bg-amber-500 text-zinc-950 shadow-sm"
                  : "text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span>Semana Completa</span>
            </button>
          </div>
        </div>

        {viewMode === "day" && (
          <div className="flex flex-wrap gap-1.5 lg:grid lg:grid-cols-7 bg-zinc-100 dark:bg-zinc-950/60 p-1 rounded-2xl border border-zinc-200/50 dark:border-zinc-900 select-none">
            {DAYS_OF_WEEK.map((day) => {
              const isSelected = selectedDay === day;
              const slotsCount = effectiveSchedule.weeklySchedule[day]?.length || 0;
              const completedInDay =
                effectiveSchedule.weeklySchedule[day]?.filter((s) => s.completed)
                  .length || 0;

              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => setSelectedDay(day)}
                  className={`py-3.5 px-3 rounded-xl text-center flex flex-col gap-1 items-center justify-center transition-all cursor-pointer relative ${
                    isSelected
                      ? "bg-amber-500 text-black font-black text-sm shadow"
                      : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-50 font-bold"
                  }`}
                >
                  <span className="text-xs">{day}</span>
                  <span
                    className={`text-[9px] font-black uppercase px-1.5 py-0.5 rounded-full ${
                      isSelected
                        ? "bg-black/10 text-black"
                        : "bg-zinc-200 dark:bg-zinc-900 text-zinc-500 dark:text-zinc-400"
                    }`}
                  >
                    {slotsCount > 0 ? `${completedInDay}/${slotsCount} T.` : "Livre"}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Slots Section */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
        <div className="lg:col-span-2 space-y-4">
          {viewMode === "day" ? (
            <>
              <div className="flex items-center justify-between gap-4">
                <h4 className="text-sm font-black text-zinc-900 dark:text-zinc-50 uppercase tracking-wider flex items-center gap-2">
                  <Calendar className="h-4.5 w-4.5 text-amber-500" />
                  <span>Roteiro de estudos de {selectedDay}</span>
                </h4>

                {isEditableByCurrentUser && (
                  <button
                    type="button"
                    onClick={() => handleOpenAddModal(selectedDay)}
                    className="px-4 py-2 bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 hover:bg-zinc-800 dark:hover:bg-zinc-200 font-extrabold text-xs uppercase tracking-wider rounded-xl transition-all duration-300 flex items-center gap-1.5 cursor-pointer shadow-md"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Novo Estudo</span>
                  </button>
                )}
              </div>

              <div className="space-y-3">
                {activeDaySlots.length === 0 ? (
                  <div className="p-8 text-center border-2 border-dashed border-zinc-200 dark:border-zinc-900 rounded-2xl text-zinc-400 dark:text-zinc-500 space-y-2">
                    <Target className="h-8 w-8 mx-auto text-zinc-400 dark:text-zinc-700" />
                    <p className="text-xs font-bold uppercase tracking-wider">
                      Nenhum estudo definido para {selectedDay} ainda.
                    </p>
                    <p className="text-[11px] text-zinc-500 max-w-md mx-auto">
                      {isTeacherOrAdmin
                        ? "Crie o roteiro diário junto com o aluno definindo o horário, assunto e exercícios combinados."
                        : "Adicione o que você e seu professor combinaram estudar neste dia."}
                    </p>
                    {isEditableByCurrentUser && (
                      <button
                        type="button"
                        onClick={() => handleOpenAddModal(selectedDay)}
                        className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-black uppercase tracking-wider cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Definir primeiro estudo de {selectedDay}</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {activeDaySlots.map((slot) => renderSlotCard(selectedDay, slot))}
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="space-y-4">
              {DAYS_OF_WEEK.map((day) => {
                const daySlots = effectiveSchedule.weeklySchedule[day] || [];
                return (
                  <div
                    key={day}
                    className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/60 p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-zinc-100 dark:border-zinc-900">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-black uppercase tracking-wider text-zinc-900 dark:text-zinc-100">
                          {day}
                        </span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-900 text-zinc-500 dark:text-zinc-400">
                          {daySlots.length}{" "}
                          {daySlots.length === 1 ? "atividade" : "atividades"}
                        </span>
                      </div>
                      {isEditableByCurrentUser && (
                        <button
                          type="button"
                          onClick={() => handleOpenAddModal(day)}
                          className="px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500 text-amber-600 dark:text-amber-400 hover:text-zinc-950 text-[10px] font-black uppercase tracking-wider flex items-center gap-1 cursor-pointer transition-colors"
                        >
                          <Plus className="h-3 w-3" />
                          <span>Adicionar em {day}</span>
                        </button>
                      )}
                    </div>

                    {daySlots.length === 0 ? (
                      <p className="text-[11px] text-zinc-400 dark:text-zinc-500 italic py-1">
                        Dia livre — nenhum estudo combinado ainda.
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {daySlots.map((slot) => renderSlotCard(day, slot))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Panel: Teacher Guidance */}
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <MessageSquare className="h-4.5 w-4.5 text-purple-500" />
            <h4 className="text-sm font-black text-zinc-900 dark:text-zinc-50 uppercase tracking-widest">
              Orientações do Professor
            </h4>
          </div>

          <div className="bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-5 space-y-4 shadow-sm relative overflow-hidden">
            <div className="absolute top-0 right-0 w-24 h-24 bg-purple-500/5 rounded-full blur-2xl pointer-events-none" />

            <div className="flex items-center gap-2 pb-2 border-b border-zinc-100 dark:border-zinc-900">
              <div className="h-8 w-8 rounded-full bg-purple-500/10 text-purple-400 flex items-center justify-center font-black text-xs shrink-0">
                P
              </div>
              <div>
                <p className="text-xs font-black text-zinc-900 dark:text-zinc-100 uppercase leading-none">
                  Acompanhamento Pedagógico
                </p>
                <p className="text-[10px] text-zinc-400 dark:text-zinc-500 uppercase font-bold mt-0.5">
                  Combinado entre Professor e Aluno
                </p>
              </div>
            </div>

            <div className="space-y-4">
              <div className="space-y-2">
                <label className="text-[10px] font-black text-zinc-400 uppercase tracking-widest block">
                  Instruções & Metas Combinadas
                </label>

                {isTeacherOrAdmin ? (
                  <textarea
                    value={tempTeacherNotes}
                    onChange={(e) => setTempTeacherNotes(e.target.value)}
                    placeholder="Escreva aqui o resumo das orientações diárias combinadas com o aluno..."
                    className="w-full h-32 p-3 bg-zinc-50 dark:bg-zinc-900/60 border border-zinc-200 dark:border-zinc-800 rounded-xl text-zinc-800 dark:text-zinc-50 text-xs focus:ring-1 focus:ring-amber-500 focus:outline-none resize-none transition-all placeholder:font-medium placeholder:text-zinc-500"
                  />
                ) : (
                  <div className="p-3 bg-[#9e27ff]/[0.03] border border-[#9e27ff]/15 rounded-xl text-zinc-700 dark:text-zinc-300 text-xs leading-relaxed font-semibold">
                    {effectiveSchedule.teacherNotes ? (
                      <p className="whitespace-pre-line text-zinc-800 dark:text-zinc-200 pr-2 leading-relaxed">
                        {effectiveSchedule.teacherNotes}
                      </p>
                    ) : (
                      <p className="text-zinc-400 dark:text-zinc-500 italic pr-2 font-bold leading-normal">
                        Nenhuma orientação escrita pelo professor ainda. Vocês podem montar as metas juntos na próxima aula!
                      </p>
                    )}
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] font-black text-zinc-400 uppercase tracking-widest flex items-center justify-between">
                  <span>Meta Semanal Combinada</span>
                  <span className="text-amber-500 lowercase font-black text-[11px] font-mono">
                    {tempRecommendedHours}h por semana
                  </span>
                </label>

                {isTeacherOrAdmin ? (
                  <input
                    type="range"
                    min="1"
                    max="21"
                    step="0.5"
                    value={tempRecommendedHours}
                    onChange={(e) => setTempRecommendedHours(Number(e.target.value))}
                    className="w-full h-1 bg-zinc-200 dark:bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-amber-500 focus:outline-none"
                  />
                ) : (
                  <div className="text-xs font-bold text-zinc-500 dark:text-zinc-400 bg-zinc-100 dark:bg-zinc-900 rounded-xl p-3 flex items-center gap-2">
                    <Target className="h-4 w-4 text-amber-500 shrink-0" />
                    <span>
                      Meta combinada:{" "}
                      <strong>{effectiveSchedule.recommendedHours} horas</strong> por
                      semana.
                    </span>
                  </div>
                )}
              </div>

              {isTeacherOrAdmin && (
                <button
                  type="button"
                  onClick={handleSaveTeacherFeedback}
                  disabled={isSavingFeedback}
                  className="w-full py-3 bg-purple-600 hover:bg-purple-700 disabled:bg-zinc-800 text-white font-black text-xs uppercase tracking-wider rounded-xl transition-all duration-300 flex items-center justify-center gap-1.5 cursor-pointer shadow"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>
                    {isSavingFeedback
                      ? "Salvando orientação..."
                      : "Salvar Orientação de Estudos"}
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ADD / EDIT STUDY BLOCK MODAL */}
      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 15 }}
              className="bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-3xl shadow-2xl p-6 w-full max-w-md overflow-hidden relative"
            >
              <div className="flex items-center justify-between pb-4 border-b border-zinc-100 dark:border-zinc-900 mb-5">
                <h3 className="text-sm font-black text-zinc-900 dark:text-zinc-50 uppercase tracking-wider flex items-center gap-1.5">
                  <Clock className="h-4 w-4 text-amber-500" />
                  <span>
                    {editingSlotId
                      ? `Editar Estudo (${modalDay})`
                      : `Adicionar Estudo em ${modalDay}`}
                  </span>
                </h3>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="p-1 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-900 text-zinc-500 dark:text-zinc-400 cursor-pointer"
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleSaveSlot} className="space-y-4">
                {!editingSlotId && (
                  <div className="space-y-1">
                    <label className="text-[9px] font-black text-zinc-400 uppercase tracking-widest block">
                      Dia da Semana
                    </label>
                    <select
                      value={modalDay}
                      onChange={(e) => setModalDay(e.target.value)}
                      className="w-full text-xs p-2.5 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl text-zinc-800 dark:text-zinc-100 focus:outline-none focus:ring-1 focus:ring-amber-500 font-bold"
                    >
                      {DAYS_OF_WEEK.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-[9px] font-black text-zinc-400 uppercase tracking-widest block">
                      Horário
                    </label>
                    <input
                      type="text"
                      required
                      value={slotTime}
                      onChange={(e) => setSlotTime(e.target.value)}
                      placeholder="Ex: 14:00 - 14:45"
                      className="w-full text-xs p-2.5 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl text-zinc-800 dark:text-zinc-100 focus:outline-none focus:ring-1 focus:ring-amber-500 font-bold"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[9px] font-black text-zinc-400 uppercase tracking-widest block">
                      Duração (Minutos)
                    </label>
                    <input
                      type="number"
                      required
                      min="5"
                      max="300"
                      value={slotDuration}
                      onChange={(e) => setSlotDuration(Number(e.target.value))}
                      className="w-full text-xs p-2.5 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl text-zinc-800 dark:text-zinc-100 focus:outline-none focus:ring-1 focus:ring-amber-500 font-bold"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[9px] font-black text-zinc-400 uppercase tracking-widest block">
                    O que será estudado neste dia
                  </label>
                  <input
                    type="text"
                    required
                    value={slotTopic}
                    onChange={(e) => setSlotTopic(e.target.value)}
                    placeholder="Escreva o conteúdo combinado na aula..."
                    className="w-full text-xs p-2.5 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl text-zinc-800 dark:text-zinc-100 focus:outline-none focus:ring-1 focus:ring-amber-500 font-bold"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[9px] font-black text-zinc-400 uppercase tracking-widest block">
                    Roteiro Detalhado / Exercícios (Opcional)
                  </label>
                  <textarea
                    value={slotNotes}
                    onChange={(e) => setSlotNotes(e.target.value)}
                    placeholder="Ex: Página da apostila, andamento do metrônomo, trecho da música..."
                    className="w-full h-24 text-xs p-2.5 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl text-zinc-800 dark:text-zinc-100 focus:outline-none focus:ring-1 focus:ring-amber-500 resize-none font-medium placeholder:text-zinc-500"
                  />
                </div>

                <div className="pt-2 flex items-center justify-end gap-3 font-extrabold text-xs">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="px-4 py-3 bg-zinc-100 dark:bg-zinc-900 hover:bg-zinc-200 dark:hover:bg-zinc-800 text-zinc-500 dark:text-zinc-300 rounded-xl cursor-pointer"
                  >
                    CANCELAR
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingSlot}
                    className="px-5 py-3 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-black rounded-xl uppercase tracking-wider cursor-pointer shadow"
                  >
                    {isSavingSlot
                      ? "SALVANDO..."
                      : editingSlotId
                      ? "SALVAR ALTERAÇÕES"
                      : "ADICIONAR AO ROTEIRO"}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
