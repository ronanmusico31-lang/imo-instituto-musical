import React, { useState, useMemo } from "react";
import {
  Calendar,
  CalendarOff,
  ChevronLeft,
  ChevronRight,
  Eraser,
  Music,
  Printer,
  Search,
  UserCheck,
  UserX,
  AlertTriangle,
  RefreshCw,
  Layers,
  X,
  Check,
} from "lucide-react";
import { Button } from "./ui/button";
import { toast } from "sonner";
import {
  type AttendanceStatus,
  type SingleAttendanceStatus,
  countAttendanceValue,
  getAttendanceCellPresentation,
  getSingleStatusLabel,
  isStudentAbsenceStatus,
  parseAttendanceEntries,
  serializeAttendanceEntries,
} from "../lib/attendanceUtils";

export type { AttendanceStatus };

export type BrushMode =
  | "presenca"
  | "presenca_reposicao"
  | "dupla"
  | "falta"
  | "falta_professor"
  | "reposicao"
  | "feriado"
  | "limpar";

export interface AttendanceStudentRow {
  id: string;
  name: string;
  subtitle?: string;
  teacher?: string;
  records: Record<string, string>;
}

export interface SchoolClosureEntry {
  id: string;
  dateStr: string;
  reason: string;
}

interface AttendanceSheetBoardProps {
  schoolVariant: "imo" | "gborges" | "insanos" | "mellodias" | "english";
  schoolTitle: string;
  schoolSubtitle: string;
  logoUrl?: string;
  teacherLabel: string;
  turmaLabel?: string;
  students: AttendanceStudentRow[];
  closures: Record<string, SchoolClosureEntry>;
  onSetAttendance: (
    studentId: string,
    dateStr: string,
    status: AttendanceStatus | null
  ) => Promise<void>;
  onToggleClosure: (dateStr: string, reason: string | null) => Promise<void>;
  teacherFilterOptions?: string[];
}

const MONTH_NAMES_PT = [
  "JANEIRO",
  "FEVEREIRO",
  "MARÇO",
  "ABRIL",
  "MAIO",
  "JUNHO",
  "JULHO",
  "AGOSTO",
  "SETEMBRO",
  "OUTUBRO",
  "NOVEMBRO",
  "DEZEMBRO",
];

const WEEKDAY_LETTERS = ["D", "S", "T", "Q", "Q", "S", "S"];

const HOLIDAY_PRESETS = [
  "Feriado Nacional",
  "Feriado Municipal",
  "Recesso Escolar",
  "Escola Fechada",
  "Ponto Facultativo",
];

const getCurrentMonthKey = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
};

const shiftMonthKey = (monthKey: string, delta: number) => {
  const [yStr, mStr] = monthKey.split("-");
  const date = new Date(Number(yStr), Number(mStr) - 1 + delta, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
};

const SINGLE_STATUS_OPTIONS: Array<{
  value: SingleAttendanceStatus;
  label: string;
}> = [
  { value: "presenca", label: "• Presença (Aula Normal)" },
  { value: "reposicao", label: "R Reposição" },
  { value: "falta", label: "f Falta do Aluno" },
  { value: "falta_professor", label: "FP Falta do Professor" },
];

const DOUBLE_LESSON_PRESETS: Array<{
  label: string;
  badge: string;
  entries: [SingleAttendanceStatus, SingleAttendanceStatus];
  btnClass: string;
}> = [
  {
    label: "Aula Normal + Reposição",
    badge: "•+R",
    entries: ["presenca", "reposicao"],
    btnClass: "bg-teal-600 hover:bg-teal-500 text-white border-teal-400",
  },
  {
    label: "2 Aulas Normais",
    badge: "2•",
    entries: ["presenca", "presenca"],
    btnClass: "bg-emerald-600 hover:bg-emerald-500 text-white border-emerald-400",
  },
  {
    label: "2 Reposições",
    badge: "2R",
    entries: ["reposicao", "reposicao"],
    btnClass: "bg-sky-600 hover:bg-sky-500 text-white border-sky-400",
  },
  {
    label: "Falta Aluno + Reposição",
    badge: "f+R",
    entries: ["falta", "reposicao"],
    btnClass: "bg-rose-600/90 hover:bg-rose-500 text-white border-rose-400",
  },
  {
    label: "Falta Prof. + Reposição",
    badge: "FP+R",
    entries: ["falta_professor", "reposicao"],
    btnClass: "bg-amber-500 hover:bg-amber-400 text-zinc-950 border-amber-300",
  },
];

const formatTwoDigitsOrDash = (n: number) =>
  n > 0 ? String(n).padStart(2, "0") : "-";

export function AttendanceSheetBoard({
  schoolVariant,
  schoolTitle,
  schoolSubtitle,
  logoUrl,
  teacherLabel,
  turmaLabel = "Geral",
  students,
  closures,
  onSetAttendance,
  onToggleClosure,
  teacherFilterOptions,
}: AttendanceSheetBoardProps) {
  const [selectedMonth, setSelectedMonth] = useState<string>(getCurrentMonthKey);
  const [brush, setBrush] = useState<BrushMode>("presenca");
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedTeacherFilter, setSelectedTeacherFilter] = useState<string>("Todos");
  const [savingCellKey, setSavingCellKey] = useState<string | null>(null);

  // Holiday / Closure modal state
  const [closureModalDate, setClosureModalDate] = useState<string | null>(null);
  const [closureReasonInput, setClosureReasonInput] = useState("Feriado Nacional");
  const [isSavingClosure, setIsSavingClosure] = useState(false);

  // Two-lessons-same-day modal state
  const [doubleLessonModal, setDoubleLessonModal] = useState<{
    student: AttendanceStudentRow;
    dateStr: string;
    firstStatus: SingleAttendanceStatus;
    secondStatus: SingleAttendanceStatus;
  } | null>(null);
  const [isSavingDoubleLesson, setIsSavingDoubleLesson] = useState(false);

  const isGborges = schoolVariant === "gborges";
  const isInsanos = schoolVariant === "insanos";
  const isMellodias = schoolVariant === "mellodias";
  const isEnglish = schoolVariant === "english";
  const isDarkSheetPanel = isGborges || isInsanos || isMellodias || isEnglish;
  const accentBtn = isGborges
    ? "bg-emerald-500 hover:bg-emerald-400 text-zinc-950"
    : isMellodias
      ? "bg-cyan-500 hover:bg-cyan-400 text-zinc-950"
      : isEnglish
        ? "bg-indigo-500 hover:bg-indigo-400 text-white"
        : isInsanos
          ? "bg-zinc-100 hover:bg-white text-zinc-950"
          : "bg-amber-500 hover:bg-amber-600 text-zinc-950";

  const [yearNum, monthNum] = useMemo(() => {
    const [y, m] = selectedMonth.split("-").map(Number);
    return [y || new Date().getFullYear(), m || new Date().getMonth() + 1];
  }, [selectedMonth]);

  const referenceLabel = `${MONTH_NAMES_PT[monthNum - 1] || monthNum}/${yearNum}`;

  const monthDays = useMemo(() => {
    const totalDays = new Date(yearNum, monthNum, 0).getDate();
    const list: Array<{
      day: number;
      dayPadded: string;
      dateStr: string;
      weekdayIdx: number;
      weekdayLetter: string;
    }> = [];

    for (let d = 1; d <= totalDays; d++) {
      const dayPadded = String(d).padStart(2, "0");
      const dateStr = `${yearNum}-${String(monthNum).padStart(2, "0")}-${dayPadded}`;
      const weekdayIdx = new Date(yearNum, monthNum - 1, d).getDay();
      list.push({
        day: d,
        dayPadded,
        dateStr,
        weekdayIdx,
        weekdayLetter: WEEKDAY_LETTERS[weekdayIdx],
      });
    }
    return list;
  }, [yearNum, monthNum]);

  const filteredStudents = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return students
      .filter((st) => {
        if (
          selectedTeacherFilter !== "Todos" &&
          (st.teacher || "").toLowerCase() !== selectedTeacherFilter.toLowerCase()
        ) {
          return false;
        }
        if (!q) return true;
        return (
          st.name.toLowerCase().includes(q) ||
          (st.subtitle || "").toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [students, searchTerm, selectedTeacherFilter]);

  const getStudentAttendanceTotals = (records: Record<string, string>) => {
    const yearPrefix = `${yearNum}-`;
    const currentPrefix = `${selectedMonth}-`;
    let monthPresences = 0;
    let monthTeacherAbsences = 0;
    let monthMakeups = 0;
    let monthAbsences = 0;
    let previousAbsences = 0;
    let yearPresences = 0;
    let yearTeacherAbsences = 0;
    let yearMakeups = 0;

    Object.entries(records || {}).forEach(([dateStr, val]) => {
      if (closures[dateStr]) return; // Never count attendance statuses on closed/holiday dates
      const isCurrentMonth = dateStr.startsWith(currentPrefix);
      const isCurrentYear = dateStr.startsWith(yearPrefix);
      const counts = countAttendanceValue(val);

      if (counts.presences > 0) {
        if (isCurrentMonth) monthPresences += counts.presences;
        if (isCurrentYear) yearPresences += counts.presences;
      }
      if (counts.teacherAbsences > 0) {
        if (isCurrentMonth) monthTeacherAbsences += counts.teacherAbsences;
        if (isCurrentYear) yearTeacherAbsences += counts.teacherAbsences;
      }
      if (counts.makeups > 0) {
        if (isCurrentMonth) monthMakeups += counts.makeups;
        if (isCurrentYear) yearMakeups += counts.makeups;
      }
      if (counts.studentAbsences > 0) {
        if (isCurrentMonth) {
          monthAbsences += counts.studentAbsences;
        } else if (isCurrentYear && dateStr.slice(0, 7) < selectedMonth) {
          previousAbsences += counts.studentAbsences;
        }
      }
    });

    return {
      monthPresences,
      monthTeacherAbsences,
      monthMakeups,
      monthAbsences,
      previousAbsences,
      accumulatedAbsences: monthAbsences + previousAbsences,
      yearPresences,
      yearTeacherAbsences,
      yearMakeups,
    };
  };

  const monthStats = useMemo(() => {
    let presences = 0;
    let studentAbsences = 0;
    let teacherAbsences = 0;
    let makeups = 0;
    let previousAbsences = 0;
    let accumulatedAbsences = 0;

    filteredStudents.forEach((st) => {
      const totals = getStudentAttendanceTotals(st.records || {});
      presences += totals.monthPresences;
      studentAbsences += totals.monthAbsences;
      teacherAbsences += totals.monthTeacherAbsences;
      makeups += totals.monthMakeups;
      previousAbsences += totals.previousAbsences;
      accumulatedAbsences += totals.accumulatedAbsences;
    });

    const holidaysCount = monthDays.filter((d) => Boolean(closures[d.dateStr])).length;
    return {
      presences,
      studentAbsences,
      teacherAbsences,
      makeups,
      previousAbsences,
      accumulatedAbsences,
      holidaysCount,
    };
  }, [filteredStudents, monthDays, closures, selectedMonth, yearNum]);

  const openClosureDialog = (dateStr: string) => {
    const existing = closures[dateStr];
    setClosureModalDate(dateStr);
    setClosureReasonInput(existing?.reason || "Feriado Nacional");
  };

  const openDoubleLessonDialog = (student: AttendanceStudentRow, dateStr: string) => {
    const existing = parseAttendanceEntries(student.records?.[dateStr]);
    const normalize = (s?: SingleAttendanceStatus): SingleAttendanceStatus => {
      if (!s) return "presenca";
      if (s === "falta_injustificada" || s === "falta_justificada") return "falta";
      return s;
    };
    const firstStatus = existing[0] ? normalize(existing[0]) : "presenca";
    const secondStatus = existing[1]
      ? normalize(existing[1])
      : firstStatus === "reposicao"
        ? "presenca"
        : "reposicao";
    setDoubleLessonModal({
      student,
      dateStr,
      firstStatus,
      secondStatus,
    });
  };

  const handleSaveDoubleLesson = async (
    student: AttendanceStudentRow,
    dateStr: string,
    status: AttendanceStatus | null
  ) => {
    setIsSavingDoubleLesson(true);
    try {
      await onSetAttendance(student.id, dateStr, status);
      toast.success(
        status
          ? "Duas aulas no mesmo dia registradas com sucesso!"
          : "Marcação do dia removida."
      );
      setDoubleLessonModal(null);
    } catch {
      toast.error("Erro ao salvar as aulas do dia. Tente novamente.");
    } finally {
      setIsSavingDoubleLesson(false);
    }
  };

  const handleCellClick = async (student: AttendanceStudentRow, dateStr: string) => {
    if (brush === "feriado" || closures[dateStr]) {
      openClosureDialog(dateStr);
      return;
    }

    if (brush === "dupla") {
      openDoubleLessonDialog(student, dateStr);
      return;
    }

    const cellKey = `${student.id}_${dateStr}`;
    if (savingCellKey === cellKey) return;

    const currentVal = student.records?.[dateStr];
    let nextStatus: AttendanceStatus | null = null;

    if (brush === "limpar") {
      nextStatus = null;
    } else if (brush === "presenca_reposicao") {
      nextStatus =
        currentVal === "presenca+reposicao" ? null : "presenca+reposicao";
    } else if (brush === "presenca") {
      // Smart auto-combine: if the day already has Reposição, clicking Presença combines into Aula Normal + Reposição!
      if (currentVal === "reposicao") {
        nextStatus = "presenca+reposicao";
      } else if (currentVal === "presenca+reposicao") {
        nextStatus = "reposicao";
      } else {
        nextStatus = currentVal === "presenca" ? null : "presenca";
      }
    } else if (brush === "falta") {
      nextStatus = isStudentAbsenceStatus(currentVal) ? null : "falta";
    } else if (brush === "falta_professor") {
      nextStatus = currentVal === "falta_professor" ? null : "falta_professor";
    } else if (brush === "reposicao") {
      // Smart auto-combine: if the day already has Presença, clicking Reposição combines into Aula Normal + Reposição!
      if (currentVal === "presenca") {
        nextStatus = "presenca+reposicao";
      } else if (currentVal === "presenca+reposicao") {
        nextStatus = "presenca";
      } else {
        nextStatus = currentVal === "reposicao" ? null : "reposicao";
      }
    }

    setSavingCellKey(cellKey);
    try {
      await onSetAttendance(student.id, dateStr, nextStatus);
    } catch {
      toast.error("Erro ao registrar presença. Tente novamente.");
    } finally {
      setSavingCellKey(null);
    }
  };

  const handleSaveClosure = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!closureModalDate) return;
    const reason = closureReasonInput.trim() || "Feriado / Escola Fechada";
    setIsSavingClosure(true);
    try {
      await onToggleClosure(closureModalDate, reason);
      toast.success("Feriado / dia sem aula salvo no quadro de presença!");
      setClosureModalDate(null);
    } catch {
      toast.error("Não foi possível salvar o feriado.");
    } finally {
      setIsSavingClosure(false);
    }
  };

  const handleRemoveClosure = async () => {
    if (!closureModalDate) return;
    setIsSavingClosure(true);
    try {
      await onToggleClosure(closureModalDate, null);
      toast.success("Dia reaberto no quadro de presença!");
      setClosureModalDate(null);
    } catch {
      toast.error("Erro ao reabrir o dia.");
    } finally {
      setIsSavingClosure(false);
    }
  };

  // Summary calculation helper (defined above in getStudentAttendanceTotals)

  const todayFormatted = useMemo(() => {
    const now = new Date();
    return `${String(now.getDate()).padStart(2, "0")}/${String(
      now.getMonth() + 1
    ).padStart(2, "0")}/${now.getFullYear()}`;
  }, []);

  const formatDatePt = (dateStr: string) => {
    const [y, m, d] = dateStr.split("-");
    return `${d}/${m}/${y}`;
  };

  return (
    <div className="space-y-5">
      {/* Top Controls Bar */}
      <div
        className={`rounded-2xl border p-4 sm:p-5 space-y-4 ${
          isGborges
            ? "bg-zinc-900/90 border-emerald-500/25 text-zinc-100"
            : isMellodias
              ? "bg-zinc-900/90 border-cyan-500/25 text-zinc-100"
              : isEnglish
                ? "bg-zinc-900/90 border-indigo-500/30 text-zinc-100"
                : isInsanos
                  ? "bg-zinc-900/90 border-zinc-400/35 text-zinc-100"
                  : "bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100"
        }`}
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          {/* Month Switcher */}
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              onClick={() => setSelectedMonth((m) => shiftMonthKey(m, -1))}
              className="bg-zinc-800 hover:bg-zinc-700 text-white rounded-xl h-10 px-3"
              title="Mês anterior"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <div className="px-4 py-2 rounded-xl bg-zinc-950/80 text-white border border-zinc-700 font-black text-xs sm:text-sm tracking-wider uppercase flex items-center gap-2">
              <Calendar className="h-4 w-4 text-amber-400" />
              <span>{referenceLabel}</span>
            </div>
            <Button
              type="button"
              onClick={() => setSelectedMonth((m) => shiftMonthKey(m, 1))}
              className="bg-zinc-800 hover:bg-zinc-700 text-white rounded-xl h-10 px-3"
              title="Próximo mês"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              onClick={() => setSelectedMonth(getCurrentMonthKey())}
              className={`${accentBtn} font-black text-xs uppercase rounded-xl h-10 px-3.5`}
            >
              Mês Atual
            </Button>
          </div>

          {/* Search & Teacher Filter & Print */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:flex-initial min-w-[200px]">
              <Search className="h-4 w-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Filtrar aluno..."
                className={`w-full rounded-xl pl-9 pr-3 h-10 text-xs font-bold border focus:outline-none ${
                  isDarkSheetPanel
                    ? "bg-zinc-950 border-zinc-700 text-white placeholder-zinc-500"
                    : "bg-zinc-50 dark:bg-zinc-950 border-zinc-300 dark:border-zinc-700 text-zinc-900 dark:text-white"
                }`}
              />
            </div>

            {teacherFilterOptions && teacherFilterOptions.length > 0 && (
              <select
                value={selectedTeacherFilter}
                onChange={(e) => setSelectedTeacherFilter(e.target.value)}
                className={`rounded-xl px-3 h-10 text-xs font-bold border ${
                  isDarkSheetPanel
                    ? "bg-zinc-950 border-zinc-700 text-white"
                    : "bg-zinc-50 dark:bg-zinc-950 border-zinc-300 dark:border-zinc-700 text-zinc-900 dark:text-white"
                }`}
              >
                <option value="Todos">Todos os Professores</option>
                {teacherFilterOptions.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            )}

            <Button
              type="button"
              onClick={() => window.print()}
              className="bg-zinc-800 hover:bg-zinc-700 text-white font-bold text-xs uppercase rounded-xl h-10 px-3.5 flex items-center gap-1.5"
              title="Imprimir Diário de Frequência"
            >
              <Printer className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Imprimir</span>
            </Button>
          </div>
        </div>

        {/* Marking Brush Selector */}
        <div className="pt-3 border-t border-zinc-200/20 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-black uppercase tracking-wider opacity-75">
              Selecione a marcação e clique no dia (dica: use •+R ou 2 Aulas para marcar aula normal + reposição no mesmo dia):
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setBrush("presenca")}
              className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-1.5 border transition-all cursor-pointer ${
                brush === "presenca"
                  ? "bg-emerald-600 text-white border-emerald-400 shadow-md scale-[1.02]"
                  : "bg-zinc-900/60 text-zinc-300 border-zinc-700 hover:bg-zinc-800"
              }`}
            >
              <UserCheck className="h-3.5 w-3.5" />
              <span>• Presença</span>
            </button>

            <button
              type="button"
              onClick={() => setBrush("reposicao")}
              className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-1.5 border transition-all cursor-pointer ${
                brush === "reposicao"
                  ? "bg-sky-600 text-white border-sky-400 shadow-md scale-[1.02]"
                  : "bg-zinc-900/60 text-zinc-300 border-zinc-700 hover:bg-zinc-800"
              }`}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>R Reposição</span>
            </button>

            <button
              type="button"
              onClick={() => setBrush("presenca_reposicao")}
              title="Marca 2 aulas no mesmo dia: 1 Aula Normal (•) + 1 Reposição (R)"
              className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-1.5 border transition-all cursor-pointer ${
                brush === "presenca_reposicao"
                  ? "bg-teal-600 text-white border-teal-300 shadow-md scale-[1.02]"
                  : "bg-zinc-900/60 text-teal-300 border-teal-600/50 hover:bg-zinc-800"
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              <span>•+R Aula + Reposição</span>
            </button>

            <button
              type="button"
              onClick={() => setBrush("dupla")}
              title="Escolher qualquer combinação de 2 aulas no mesmo dia"
              className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-1.5 border transition-all cursor-pointer ${
                brush === "dupla"
                  ? "bg-purple-600 text-white border-purple-300 shadow-md scale-[1.02]"
                  : "bg-zinc-900/60 text-purple-300 border-purple-500/50 hover:bg-zinc-800"
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              <span>2x Duas Aulas</span>
            </button>

            <button
              type="button"
              onClick={() => setBrush("falta")}
              className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-1.5 border transition-all cursor-pointer ${
                brush === "falta"
                  ? "bg-rose-600 text-white border-rose-400 shadow-md scale-[1.02]"
                  : "bg-zinc-900/60 text-zinc-300 border-zinc-700 hover:bg-zinc-800"
              }`}
            >
              <UserX className="h-3.5 w-3.5" />
              <span>f Falta do Aluno</span>
            </button>

            <button
              type="button"
              onClick={() => setBrush("falta_professor")}
              className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-1.5 border transition-all cursor-pointer ${
                brush === "falta_professor"
                  ? "bg-amber-500 text-zinc-950 border-amber-300 shadow-md scale-[1.02]"
                  : "bg-zinc-900/60 text-zinc-300 border-zinc-700 hover:bg-zinc-800"
              }`}
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              <span>FP Falta do Professor</span>
            </button>

            <button
              type="button"
              onClick={() => setBrush("feriado")}
              className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-1.5 border transition-all cursor-pointer ${
                brush === "feriado"
                  ? "bg-indigo-600 text-white border-indigo-400 shadow-md scale-[1.02]"
                  : "bg-zinc-900/60 text-zinc-300 border-zinc-700 hover:bg-zinc-800"
              }`}
            >
              <CalendarOff className="h-3.5 w-3.5" />
              <span>FER Feriado / Escola Fechada</span>
            </button>

            <button
              type="button"
              onClick={() => setBrush("limpar")}
              className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-1.5 border transition-all cursor-pointer ${
                brush === "limpar"
                  ? "bg-zinc-200 text-zinc-950 border-white shadow-md scale-[1.02]"
                  : "bg-zinc-900/60 text-zinc-300 border-zinc-700 hover:bg-zinc-800"
              }`}
            >
              <Eraser className="h-3.5 w-3.5" />
              <span>Limpar</span>
            </button>
          </div>
        </div>

        {/* Monthly Summary Counter Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 pt-3 border-t border-zinc-200/20">
          <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 flex items-center justify-between">
            <div>
              <span className="text-[10px] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-400 block">
                Presenças (•)
              </span>
              <span className="text-lg font-black tabular-nums text-emerald-700 dark:text-emerald-300">
                {monthStats.presences}
              </span>
            </div>
            <UserCheck className="h-5 w-5 text-emerald-500/80 shrink-0" />
          </div>

          <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 flex items-center justify-between">
            <div>
              <span className="text-[10px] font-black uppercase tracking-wider text-rose-700 dark:text-rose-400 block">
                Faltas Alunos (f)
              </span>
              <span className="text-lg font-black tabular-nums text-rose-700 dark:text-rose-300">
                {monthStats.studentAbsences}
              </span>
            </div>
            <UserX className="h-5 w-5 text-rose-500/80 shrink-0" />
          </div>

          <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 flex items-center justify-between">
            <div>
              <span className="text-[10px] font-black uppercase tracking-wider text-amber-700 dark:text-amber-400 block">
                Falta Professor (FP)
              </span>
              <span className="text-lg font-black tabular-nums text-amber-700 dark:text-amber-300">
                {monthStats.teacherAbsences}
              </span>
            </div>
            <AlertTriangle className="h-5 w-5 text-amber-500/80 shrink-0" />
          </div>

          <div className="rounded-xl border border-sky-500/35 bg-sky-500/10 px-3 py-2 flex items-center justify-between">
            <div>
              <span className="text-[10px] font-black uppercase tracking-wider text-sky-700 dark:text-sky-400 block">
                Reposições (R)
              </span>
              <span className="text-lg font-black tabular-nums text-sky-700 dark:text-sky-300">
                {monthStats.makeups}
              </span>
            </div>
            <RefreshCw className="h-5 w-5 text-sky-500/80 shrink-0" />
          </div>

          <div className="rounded-xl border border-indigo-500/35 bg-indigo-500/10 px-3 py-2 flex items-center justify-between col-span-2 sm:col-span-1">
            <div>
              <span className="text-[10px] font-black uppercase tracking-wider text-indigo-700 dark:text-indigo-400 block">
                Feriados / Fechado
              </span>
              <span className="text-lg font-black tabular-nums text-indigo-700 dark:text-indigo-300">
                {monthStats.holidaysCount}
              </span>
            </div>
            <CalendarOff className="h-5 w-5 text-indigo-500/80 shrink-0" />
          </div>
        </div>
      </div>

      {/* DIÁRIO DE CLASSE SHEET (Authentic Layout Matching Reference Photo) */}
      <div className="attendance-print-sheet bg-white text-zinc-900 rounded-2xl border-2 border-zinc-800 shadow-2xl p-4 sm:p-6 space-y-4">
        {/* Top Metadata Strip */}
        <div className="flex items-center justify-between text-[11px] text-zinc-600 font-medium">
          <span>{todayFormatted}</span>
          <span className="font-bold text-zinc-800">Diário de Classe - Frequência</span>
        </div>

        {/* Institutional 2-Column Header Box */}
        <div className="attendance-print-header-grid grid grid-cols-1 md:grid-cols-12 border-2 border-zinc-900">
          <div className="attendance-print-header-left md:col-span-6 p-3 flex items-center gap-3.5 border-b-2 md:border-b-0 md:border-r-2 border-zinc-900">
            <div
              className={`h-12 w-12 rounded-lg overflow-hidden border border-zinc-300 shrink-0 flex items-center justify-center ${
                isGborges
                  ? "bg-emerald-700 text-white"
                  : isMellodias
                    ? "bg-cyan-700 text-white"
                    : isEnglish
                      ? "bg-indigo-700 text-white"
                      : isInsanos
                        ? "bg-zinc-200 text-zinc-950"
                        : "bg-zinc-900 text-amber-400"
              }`}
            >
              {logoUrl ? (
                <img
                  src={logoUrl}
                  alt={schoolTitle}
                  className="w-full h-full object-cover"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <Music className="h-6 w-6" />
              )}
            </div>
            <div>
              <p className="text-sm font-black text-zinc-950 leading-tight uppercase">
                {schoolTitle}
              </p>
              <p className="text-xs font-semibold text-zinc-700 leading-tight mt-0.5">
                {schoolSubtitle}
              </p>
            </div>
          </div>

          <div className="attendance-print-header-right md:col-span-6 text-xs divide-y divide-zinc-900">
            <div className="grid grid-cols-12">
              <span className="col-span-4 px-3 py-1.5 font-black bg-zinc-100 border-r border-zinc-900">
                Referência
              </span>
              <span className="col-span-8 px-3 py-1.5 font-bold uppercase">
                {referenceLabel}
              </span>
            </div>
            <div className="grid grid-cols-12">
              <span className="col-span-4 px-3 py-1.5 font-black bg-zinc-100 border-r border-zinc-900">
                Turma / Unidade
              </span>
              <span className="col-span-8 px-3 py-1.5 font-semibold">
                {selectedTeacherFilter !== "Todos"
                  ? `${turmaLabel} • ${selectedTeacherFilter}`
                  : turmaLabel}
              </span>
            </div>
            <div className="grid grid-cols-12">
              <span className="col-span-4 px-3 py-1.5 font-black bg-zinc-100 border-r border-zinc-900">
                Professor(a)
              </span>
              <span className="col-span-8 px-3 py-1.5 font-semibold uppercase">
                {selectedTeacherFilter !== "Todos"
                  ? selectedTeacherFilter
                  : teacherLabel}
              </span>
            </div>
          </div>
        </div>

        {/* Centered Title */}
        <h3 className="text-center font-black text-sm sm:text-base uppercase tracking-wide text-zinc-950 pt-1">
          DIÁRIO DE CLASSE - QUADRO DE PRESENÇA E FREQUÊNCIA
        </h3>

        {/* Main Frequency Table */}
        <div className="attendance-print-table-wrap w-full overflow-x-auto border-2 border-zinc-900">
          <table className="attendance-print-table w-full border-collapse text-[11px] min-w-[1280px]">
            <thead>
              <tr className="bg-zinc-100 text-zinc-950">
                <th
                  rowSpan={2}
                  className="attendance-print-col-no border border-zinc-800 px-2 py-1.5 text-center font-black w-9"
                >
                  Nº
                </th>
                <th
                  rowSpan={2}
                  className="attendance-print-col-name border border-zinc-800 px-3 py-1.5 text-left font-black min-w-[210px] sticky left-0 z-10 bg-zinc-100"
                >
                  Nome Aluno
                </th>
                <th
                  colSpan={monthDays.length}
                  className="border border-zinc-800 px-2 py-1 text-center font-black uppercase tracking-wider"
                >
                  Dias Letivos{" "}
                  <span className="print-hidden font-semibold normal-case">
                    (clique no dia para marcar Feriado / Escola Fechada)
                  </span>
                </th>
                <th
                  colSpan={3}
                  className="border border-zinc-800 px-2 py-1 text-center font-black uppercase tracking-wider bg-zinc-200/60"
                >
                  Aulas e Frequência (Mês)
                </th>
                <th
                  colSpan={3}
                  className="border border-zinc-800 px-2 py-1 text-center font-black uppercase tracking-wider"
                >
                  Faltas do Aluno
                </th>
              </tr>

              <tr className="bg-zinc-50 text-zinc-900">
                {monthDays.map(({ dayPadded, dateStr, weekdayIdx, weekdayLetter }) => {
                  const closure = closures[dateStr];
                  const isSunday = weekdayIdx === 0;
                  return (
                    <th
                      key={dateStr}
                      onClick={() => openClosureDialog(dateStr)}
                      title={
                        closure
                          ? `Escola Fechada: ${closure.reason} (clique para editar/reabrir)`
                          : `Dia ${dayPadded}: clique para marcar Feriado / Escola não abre`
                      }
                      className={`attendance-print-col-day border border-zinc-800 p-0.5 text-center font-bold w-7 min-w-[26px] cursor-pointer transition-colors select-none ${
                        closure
                          ? "bg-indigo-600 text-white hover:bg-indigo-700"
                          : isSunday
                            ? "bg-zinc-200 text-zinc-600 hover:bg-indigo-100"
                            : "hover:bg-indigo-100"
                      }`}
                    >
                      <div className="leading-tight font-black">{dayPadded}</div>
                      <div
                        className={`text-[9px] leading-tight ${
                          closure ? "text-indigo-100 font-black" : "text-zinc-500"
                        }`}
                      >
                        {closure ? "FER" : weekdayLetter}
                      </div>
                    </th>
                  );
                })}
                <th
                  className="attendance-print-col-total border border-zinc-800 px-1.5 py-1 text-center font-black w-14 bg-emerald-50 text-emerald-900"
                  title="Quantidade de Presenças no mês"
                >
                  Pres.
                </th>
                <th
                  className="attendance-print-col-total border border-zinc-800 px-1.5 py-1 text-center font-black w-14 bg-amber-50 text-amber-900"
                  title="Quantidade de Faltas do Professor no mês"
                >
                  F. Prof.
                </th>
                <th
                  className="attendance-print-col-total border border-zinc-800 px-1.5 py-1 text-center font-black w-14 bg-sky-50 text-sky-900"
                  title="Quantidade de aulas que foram Reposição no mês"
                >
                  Repos.
                </th>
                <th
                  className="attendance-print-col-total border border-zinc-800 px-1.5 py-1 text-center font-black w-11 bg-rose-50 text-rose-900"
                  title="Faltas do aluno no mês"
                >
                  Mês
                </th>
                <th
                  className="attendance-print-col-total-wide border border-zinc-800 px-1.5 py-1 text-center font-black w-14"
                  title="Faltas do aluno em meses anteriores do ano"
                >
                  Anteriores
                </th>
                <th
                  className="attendance-print-col-total-wide border border-zinc-800 px-1.5 py-1 text-center font-black w-16"
                  title="Faltas acumuladas do aluno no ano"
                >
                  Acumuladas
                </th>
              </tr>
            </thead>

            <tbody>
              {filteredStudents.length === 0 ? (
                <tr>
                  <td
                    colSpan={monthDays.length + 8}
                    className="border border-zinc-800 py-10 text-center text-zinc-500 font-bold text-xs"
                  >
                    Nenhum aluno encontrado para exibir neste quadro de presença.
                  </td>
                </tr>
              ) : (
                filteredStudents.map((student, idx) => {
                  const totals = getStudentAttendanceTotals(student.records || {});
                  return (
                    <tr
                      key={student.id}
                      className="hover:bg-amber-50/50 transition-colors"
                    >
                      <td className="attendance-print-col-no border border-zinc-800 px-1.5 py-1.5 text-center font-bold text-zinc-700">
                        {idx + 1}
                      </td>
                      <td className="attendance-print-col-name border border-zinc-800 px-2.5 py-1.5 text-left font-bold text-zinc-950 uppercase sticky left-0 z-10 bg-white">
                        <div className="truncate max-w-[220px]" title={student.name}>
                          {student.name}
                        </div>
                        {student.subtitle && (
                          <div className="text-[9px] font-semibold text-zinc-500 normal-case truncate max-w-[220px]">
                            {student.subtitle}
                          </div>
                        )}
                      </td>

                      {monthDays.map(({ dateStr, weekdayIdx }) => {
                        const closure = closures[dateStr];
                        const status = student.records?.[dateStr];
                        const isSaving = savingCellKey === `${student.id}_${dateStr}`;
                        const isSunday = weekdayIdx === 0;

                        let symbol = "";
                        let cellClass = isSunday
                          ? "bg-zinc-100 hover:bg-zinc-200/70"
                          : "bg-white hover:bg-zinc-100";
                        let titleText = `Clique para marcar (${formatDatePt(dateStr)})`;

                        if (closure) {
                          symbol = "FER";
                          cellClass =
                            "bg-indigo-100 text-indigo-800 font-black text-[8px] hover:bg-indigo-200";
                          titleText = `Feriado / Escola Fechada: ${closure.reason}`;
                        } else if (status) {
                          const presentation = getAttendanceCellPresentation(
                            status,
                            isSunday
                          );
                          symbol = presentation.symbol;
                          cellClass = presentation.cellClass;
                          titleText = `${formatDatePt(dateStr)}: ${presentation.label}`;
                        }

                        return (
                          <td
                            key={dateStr}
                            onClick={() => handleCellClick(student, dateStr)}
                            onDoubleClick={(e) => {
                              e.preventDefault();
                              if (!closure) {
                                openDoubleLessonDialog(student, dateStr);
                              }
                            }}
                            title={titleText}
                            className={`attendance-print-col-day border border-zinc-800 text-center align-middle cursor-pointer select-none transition-colors h-8 w-7 p-0 ${cellClass} ${
                              isSaving ? "opacity-40" : ""
                            }`}
                          >
                            {symbol}
                          </td>
                        );
                      })}

                      <td
                        className="attendance-print-col-total border border-zinc-800 px-1.5 py-1 text-center font-black text-emerald-700 bg-emerald-50/40 tabular-nums"
                        title={`Presenças no mês: ${totals.monthPresences} • No ano (${yearNum}): ${totals.yearPresences}`}
                      >
                        {formatTwoDigitsOrDash(totals.monthPresences)}
                      </td>
                      <td
                        className="attendance-print-col-total border border-zinc-800 px-1.5 py-1 text-center font-black text-amber-800 bg-amber-50/40 tabular-nums"
                        title={`Faltas do Professor no mês: ${totals.monthTeacherAbsences} • No ano (${yearNum}): ${totals.yearTeacherAbsences}`}
                      >
                        {formatTwoDigitsOrDash(totals.monthTeacherAbsences)}
                      </td>
                      <td
                        className="attendance-print-col-total border border-zinc-800 px-1.5 py-1 text-center font-black text-sky-800 bg-sky-50/50 tabular-nums"
                        title={`Reposições no mês: ${totals.monthMakeups} • No ano (${yearNum}): ${totals.yearMakeups}`}
                      >
                        {formatTwoDigitsOrDash(totals.monthMakeups)}
                      </td>
                      <td className="attendance-print-col-total border border-zinc-800 px-1.5 py-1 text-center font-black text-rose-700 bg-rose-50/40 tabular-nums">
                        {formatTwoDigitsOrDash(totals.monthAbsences)}
                      </td>
                      <td className="attendance-print-col-total-wide border border-zinc-800 px-1.5 py-1 text-center font-bold text-zinc-700 tabular-nums">
                        {formatTwoDigitsOrDash(totals.previousAbsences)}
                      </td>
                      <td className="attendance-print-col-total-wide border border-zinc-800 px-1.5 py-1 text-center font-black text-zinc-950 tabular-nums bg-zinc-50">
                        {formatTwoDigitsOrDash(totals.accumulatedAbsences)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>

            {filteredStudents.length > 0 && (
              <tfoot>
                <tr className="bg-zinc-100 text-zinc-950 font-black border-t-2 border-zinc-900">
                  <td
                    colSpan={monthDays.length + 2}
                    className="border border-zinc-800 px-3 py-1.5 text-right uppercase tracking-wider text-[10px]"
                  >
                    Total Geral ({filteredStudents.length}{" "}
                    {filteredStudents.length === 1 ? "aluno" : "alunos"}) • {referenceLabel}
                  </td>
                  <td className="attendance-print-col-total border border-zinc-800 px-1.5 py-1 text-center text-emerald-800 bg-emerald-100/70 tabular-nums">
                    {formatTwoDigitsOrDash(monthStats.presences)}
                  </td>
                  <td className="attendance-print-col-total border border-zinc-800 px-1.5 py-1 text-center text-amber-900 bg-amber-100/70 tabular-nums">
                    {formatTwoDigitsOrDash(monthStats.teacherAbsences)}
                  </td>
                  <td className="attendance-print-col-total border border-zinc-800 px-1.5 py-1 text-center text-sky-900 bg-sky-100/80 tabular-nums">
                    {formatTwoDigitsOrDash(monthStats.makeups)}
                  </td>
                  <td className="attendance-print-col-total border border-zinc-800 px-1.5 py-1 text-center text-rose-800 bg-rose-100/70 tabular-nums">
                    {formatTwoDigitsOrDash(monthStats.studentAbsences)}
                  </td>
                  <td className="attendance-print-col-total-wide border border-zinc-800 px-1.5 py-1 text-center text-zinc-800 tabular-nums">
                    {formatTwoDigitsOrDash(monthStats.previousAbsences)}
                  </td>
                  <td className="attendance-print-col-total-wide border border-zinc-800 px-1.5 py-1 text-center text-zinc-950 bg-zinc-200/80 tabular-nums">
                    {formatTwoDigitsOrDash(monthStats.accumulatedAbsences)}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>

        {/* Legend & Monthly Summary Footer */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-2 border-t border-zinc-300 text-[11px]">
          <div className="flex flex-wrap items-center gap-3 font-bold text-zinc-700">
            <span className="inline-flex items-center gap-1">
              <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-black">
                •
              </span>
              Presença ({monthStats.presences})
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 font-black">
                f
              </span>
              Falta Aluno ({monthStats.studentAbsences})
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-black">
                FP
              </span>
              Falta Professor ({monthStats.teacherAbsences})
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 font-black">
                R
              </span>
              Reposição ({monthStats.makeups})
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="px-1.5 py-0.5 rounded bg-gradient-to-r from-emerald-100 to-sky-200 text-teal-950 font-black">
                •+R
              </span>
              Aula Normal + Reposição (2 aulas no dia)
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="px-1.5 py-0.5 rounded bg-indigo-600 text-white font-black">
                FER
              </span>
              Feriado / Escola Não Abre ({monthStats.holidaysCount})
            </span>
          </div>

          <div className="text-zinc-700 font-semibold">
            Data: {todayFormatted} &nbsp;|&nbsp; Professor(a): __________________________
          </div>
        </div>
      </div>

      {/* Two Lessons on the Same Day Modal */}
      {doubleLessonModal && (
        <div className="fixed inset-0 z-[145] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/75 backdrop-blur-sm"
            onClick={() => setDoubleLessonModal(null)}
          />
          <div className="relative z-10 w-full max-w-md bg-zinc-900 border border-teal-500/40 rounded-3xl p-6 shadow-2xl space-y-4 text-white">
            <button
              type="button"
              onClick={() => setDoubleLessonModal(null)}
              className="absolute right-4 top-4 text-zinc-400 hover:text-white p-1.5 rounded-full hover:bg-zinc-800"
            >
              <X className="h-4 w-4" />
            </button>

            <div>
              <span className="text-[10px] font-black uppercase tracking-widest bg-teal-500/20 text-teal-300 px-2.5 py-0.5 rounded-full">
                2 AULAS NO MESMO DIA
              </span>
              <h4 className="text-lg font-black mt-2 flex items-center gap-2">
                <Layers className="h-5 w-5 text-teal-400" />
                <span className="truncate">{doubleLessonModal.student.name}</span>
              </h4>
              <p className="text-xs text-zinc-400 mt-1">
                Data: <strong className="text-white">{formatDatePt(doubleLessonModal.dateStr)}</strong> — Ambas as aulas são contabilizadas separadamente nos totais do mês e do ano.
              </p>
            </div>

            {/* 1-Click Quick Combos */}
            <div className="space-y-2">
              <p className="text-[10px] font-black uppercase tracking-wider text-zinc-400">
                Atalhos rápidos (1 clique):
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {DOUBLE_LESSON_PRESETS.map((preset) => (
                  <button
                    key={preset.badge}
                    type="button"
                    disabled={isSavingDoubleLesson}
                    onClick={() =>
                      handleSaveDoubleLesson(
                        doubleLessonModal.student,
                        doubleLessonModal.dateStr,
                        serializeAttendanceEntries(preset.entries)
                      )
                    }
                    className={`px-3 py-2.5 rounded-xl border text-left text-xs font-black flex items-center justify-between gap-2 transition-all cursor-pointer ${preset.btnClass}`}
                  >
                    <span className="leading-tight">{preset.label}</span>
                    <span className="px-1.5 py-0.5 rounded bg-black/25 text-[10px] font-black shrink-0">
                      {preset.badge}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Custom 1st + 2nd Lesson Pickers */}
            <div className="pt-3 border-t border-zinc-800 space-y-3 text-xs">
              <p className="text-[10px] font-black uppercase tracking-wider text-zinc-400">
                Ou escolha manualmente a 1ª e a 2ª aula do dia:
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label className="font-bold text-zinc-300">1ª Aula</label>
                  <select
                    value={doubleLessonModal.firstStatus}
                    onChange={(e) =>
                      setDoubleLessonModal((prev) =>
                        prev
                          ? {
                              ...prev,
                              firstStatus: e.target.value as SingleAttendanceStatus,
                            }
                          : null
                      )
                    }
                    className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3 h-10 text-xs font-bold text-white focus:outline-none focus:border-teal-400"
                  >
                    {SINGLE_STATUS_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="font-bold text-zinc-300">2ª Aula</label>
                  <select
                    value={doubleLessonModal.secondStatus}
                    onChange={(e) =>
                      setDoubleLessonModal((prev) =>
                        prev
                          ? {
                              ...prev,
                              secondStatus: e.target.value as SingleAttendanceStatus,
                            }
                          : null
                      )
                    }
                    className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3 h-10 text-xs font-bold text-white focus:outline-none focus:border-teal-400"
                  >
                    {SINGLE_STATUS_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="rounded-xl bg-zinc-950/90 border border-zinc-800 px-3 py-2 text-[11px] text-zinc-300 flex items-center justify-between">
                <span>
                  Resultado:{" "}
                  <strong className="text-teal-300">
                    {getSingleStatusLabel(doubleLessonModal.firstStatus)} +{" "}
                    {getSingleStatusLabel(doubleLessonModal.secondStatus)}
                  </strong>
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                {doubleLessonModal.student.records?.[doubleLessonModal.dateStr] ? (
                  <Button
                    type="button"
                    disabled={isSavingDoubleLesson}
                    onClick={() =>
                      handleSaveDoubleLesson(
                        doubleLessonModal.student,
                        doubleLessonModal.dateStr,
                        null
                      )
                    }
                    className="bg-rose-600/20 hover:bg-rose-600 text-rose-300 hover:text-white font-bold text-xs rounded-xl h-10 px-3"
                  >
                    Limpar Dia
                  </Button>
                ) : (
                  <div />
                )}

                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => setDoubleLessonModal(null)}
                    className="text-zinc-400 text-xs font-bold rounded-xl"
                  >
                    Cancelar
                  </Button>
                  <Button
                    type="button"
                    disabled={isSavingDoubleLesson}
                    onClick={() =>
                      handleSaveDoubleLesson(
                        doubleLessonModal.student,
                        doubleLessonModal.dateStr,
                        serializeAttendanceEntries([
                          doubleLessonModal.firstStatus,
                          doubleLessonModal.secondStatus,
                        ])
                      )
                    }
                    className="bg-teal-600 hover:bg-teal-500 text-white font-black text-xs uppercase rounded-xl px-4 h-10 flex items-center gap-1.5"
                  >
                    <Check className="h-4 w-4" />
                    <span>{isSavingDoubleLesson ? "Salvando..." : "Salvar 2 Aulas"}</span>
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Holiday / Closed School Modal */}
      {closureModalDate && (
        <div className="fixed inset-0 z-[140] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/75 backdrop-blur-sm"
            onClick={() => setClosureModalDate(null)}
          />
          <div className="relative z-10 w-full max-w-md bg-zinc-900 border border-indigo-500/35 rounded-3xl p-6 shadow-2xl space-y-4 text-white">
            <button
              type="button"
              onClick={() => setClosureModalDate(null)}
              className="absolute right-4 top-4 text-zinc-400 hover:text-white p-1.5 rounded-full hover:bg-zinc-800"
            >
              <X className="h-4 w-4" />
            </button>

            <div>
              <span className="text-[10px] font-black uppercase tracking-widest bg-indigo-500/20 text-indigo-300 px-2.5 py-0.5 rounded-full">
                {isGborges ? "FERIADO • GBORGES" : isMellodias ? "FERIADO • MELLODIAS" : isEnglish ? "FERIADO • INGLÊS IMO" : isInsanos ? "FERIADO • INSANOS MC" : "FERIADO • IMO"}
              </span>
              <h4 className="text-lg font-black mt-2 flex items-center gap-2">
                <CalendarOff className="h-5 w-5 text-indigo-400" />
                <span>Dia {formatDatePt(closureModalDate)}</span>
              </h4>
              <p className="text-xs text-zinc-400 mt-1">
                Marque esta data caso seja feriado ou um dia em que a escola não abrirá. Faltas não são contabilizadas em dias fechados.
              </p>
            </div>

            <form onSubmit={handleSaveClosure} className="space-y-3 text-xs">
              <div className="flex flex-wrap gap-1.5">
                {HOLIDAY_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setClosureReasonInput(preset)}
                    className={`px-2.5 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                      closureReasonInput === preset
                        ? "bg-indigo-500 text-white"
                        : "bg-zinc-800 text-zinc-300 hover:bg-zinc-700"
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>

              <div className="space-y-1">
                <label className="font-bold text-zinc-400">Motivo / Descrição</label>
                <input
                  type="text"
                  required
                  maxLength={150}
                  value={closureReasonInput}
                  onChange={(e) => setClosureReasonInput(e.target.value)}
                  placeholder="Ex: Feriado da Consciência Negra"
                  className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3.5 h-10 text-sm font-bold text-white focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="flex items-center justify-between gap-2 pt-2">
                {closures[closureModalDate] ? (
                  <Button
                    type="button"
                    disabled={isSavingClosure}
                    onClick={handleRemoveClosure}
                    className="bg-rose-600/20 hover:bg-rose-600 text-rose-300 hover:text-white font-bold text-xs rounded-xl h-10 px-3.5"
                  >
                    Reabrir Dia
                  </Button>
                ) : (
                  <div />
                )}

                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => setClosureModalDate(null)}
                    className="text-zinc-400 text-xs font-bold rounded-xl"
                  >
                    Cancelar
                  </Button>
                  <Button
                    type="submit"
                    disabled={isSavingClosure}
                    className="bg-indigo-600 hover:bg-indigo-500 text-white font-black text-xs uppercase rounded-xl px-4 h-10 flex items-center gap-1.5"
                  >
                    <Check className="h-4 w-4" />
                    <span>{isSavingClosure ? "Salvando..." : "Salvar Feriado"}</span>
                  </Button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
