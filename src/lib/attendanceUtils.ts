export type SingleAttendanceStatus =
  | "presenca"
  | "falta"
  | "falta_injustificada"
  | "falta_justificada"
  | "falta_professor"
  | "reposicao";

/**
 * Supports both single-lesson values (e.g., "presenca", "reposicao")
 * and two-lessons-same-day combinations (e.g., "presenca+reposicao", "presenca+presenca").
 */
export type AttendanceStatus =
  | SingleAttendanceStatus
  | `${SingleAttendanceStatus}+${SingleAttendanceStatus}`
  | (string & {});

const VALID_SINGLE_STATUSES = new Set<string>([
  "presenca",
  "falta",
  "falta_injustificada",
  "falta_justificada",
  "falta_professor",
  "reposicao",
]);

const STATUS_SORT_ORDER: Record<SingleAttendanceStatus, number> = {
  presenca: 1,
  falta: 2,
  falta_injustificada: 3,
  falta_justificada: 4,
  falta_professor: 5,
  reposicao: 6,
};

export function isStudentAbsenceStatus(status?: string | null): boolean {
  return (
    status === "falta" ||
    status === "falta_injustificada" ||
    status === "falta_justificada"
  );
}

export function isUnjustifiedAbsenceStatus(status?: string | null): boolean {
  return status === "falta" || status === "falta_injustificada";
}

export function parseAttendanceEntries(
  raw?: string | null
): SingleAttendanceStatus[] {
  if (!raw || typeof raw !== "string") return [];
  const parts = raw
    .split("+")
    .map((p) => p.trim())
    .filter((p): p is SingleAttendanceStatus => VALID_SINGLE_STATUSES.has(p));
  return parts.slice(0, 2);
}

export function serializeAttendanceEntries(
  entries: SingleAttendanceStatus[]
): AttendanceStatus | null {
  const valid = entries
    .filter((e) => VALID_SINGLE_STATUSES.has(e))
    .slice(0, 2);
  if (valid.length === 0) return null;
  if (valid.length === 1) return valid[0];
  const sorted = [...valid].sort(
    (a, b) => (STATUS_SORT_ORDER[a] || 99) - (STATUS_SORT_ORDER[b] || 99)
  );
  return `${sorted[0]}+${sorted[1]}` as AttendanceStatus;
}

export interface AttendanceEntryCounts {
  totalLessons: number;
  presences: number;
  studentAbsences: number;
  unjustifiedAbsences: number;
  justifiedAbsences: number;
  teacherAbsences: number;
  makeups: number;
}

export function countAttendanceValue(raw?: string | null): AttendanceEntryCounts {
  const entries = parseAttendanceEntries(raw);
  let presences = 0;
  let studentAbsences = 0;
  let unjustifiedAbsences = 0;
  let justifiedAbsences = 0;
  let teacherAbsences = 0;
  let makeups = 0;

  for (const st of entries) {
    if (st === "presenca") {
      presences += 1;
    } else if (st === "reposicao") {
      makeups += 1;
    } else if (st === "falta_professor") {
      teacherAbsences += 1;
    } else if (st === "falta_justificada") {
      studentAbsences += 1;
      justifiedAbsences += 1;
    } else if (st === "falta" || st === "falta_injustificada") {
      studentAbsences += 1;
      unjustifiedAbsences += 1;
    }
  }

  return {
    totalLessons: entries.length,
    presences,
    studentAbsences,
    unjustifiedAbsences,
    justifiedAbsences,
    teacherAbsences,
    makeups,
  };
}

export function getSingleStatusShortSymbol(status: SingleAttendanceStatus): string {
  switch (status) {
    case "presenca":
      return "•";
    case "reposicao":
      return "R";
    case "falta_professor":
      return "FP";
    case "falta_justificada":
      return "fJ";
    case "falta":
    case "falta_injustificada":
    default:
      return "f";
  }
}

export function getSingleStatusLabel(status: SingleAttendanceStatus): string {
  switch (status) {
    case "presenca":
      return "Presença (Aula Normal)";
    case "reposicao":
      return "Reposição";
    case "falta_professor":
      return "Falta do Professor";
    case "falta_justificada":
      return "Falta Justificada";
    case "falta":
    case "falta_injustificada":
    default:
      return "Falta do Aluno";
  }
}

export interface AttendanceCellPresentation {
  symbol: string;
  label: string;
  cellClass: string;
  badgeClass: string;
  isDouble: boolean;
}

export function getAttendanceCellPresentation(
  raw?: string | null,
  isSunday = false
): AttendanceCellPresentation {
  const entries = parseAttendanceEntries(raw);

  if (entries.length === 0) {
    return {
      symbol: "",
      label: "Sem marcação",
      cellClass: isSunday
        ? "bg-zinc-100 hover:bg-zinc-200/70"
        : "bg-white hover:bg-zinc-100",
      badgeClass: "bg-zinc-100 text-zinc-600",
      isDouble: false,
    };
  }

  if (entries.length === 1) {
    const st = entries[0];
    if (st === "presenca") {
      return {
        symbol: "•",
        label: "Presença",
        cellClass:
          "bg-emerald-50 text-emerald-700 font-black text-base leading-none hover:bg-emerald-100",
        badgeClass: "bg-emerald-500/10 text-emerald-500",
        isDouble: false,
      };
    }
    if (st === "reposicao") {
      return {
        symbol: "R",
        label: "Reposição",
        cellClass:
          "bg-sky-100 text-sky-800 font-black text-[10px] hover:bg-sky-200",
        badgeClass: "bg-sky-500/10 text-sky-500",
        isDouble: false,
      };
    }
    if (st === "falta_professor") {
      return {
        symbol: "FP",
        label: "Falta do Professor",
        cellClass:
          "bg-amber-100 text-amber-800 font-black text-[10px] hover:bg-amber-200",
        badgeClass: "bg-amber-500/10 text-amber-500",
        isDouble: false,
      };
    }
    return {
      symbol: "f",
      label: st === "falta_justificada" ? "Falta Justificada" : "Falta do Aluno",
      cellClass:
        "bg-rose-50 text-rose-700 font-black text-xs hover:bg-rose-100",
      badgeClass:
        st === "falta_justificada"
          ? "bg-amber-500/10 text-amber-500"
          : "bg-red-500/10 text-red-500",
      isDouble: false,
    };
  }

  // Two lessons on the same day!
  const [first, second] = entries;
  const serialized = `${first}+${second}`;

  if (serialized === "presenca+reposicao") {
    return {
      symbol: "•+R",
      label: "Aula Normal + Reposição (2 aulas)",
      cellClass:
        "bg-gradient-to-br from-emerald-100 via-teal-100 to-sky-200 text-teal-950 font-black text-[9px] tracking-tighter hover:brightness-95",
      badgeClass: "bg-teal-500/15 text-teal-400 border border-teal-500/30",
      isDouble: true,
    };
  }

  if (serialized === "presenca+presenca") {
    return {
      symbol: "2•",
      label: "2 Aulas Normais (2 presenças)",
      cellClass:
        "bg-emerald-200 text-emerald-950 font-black text-[10px] hover:bg-emerald-300",
      badgeClass: "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30",
      isDouble: true,
    };
  }

  if (serialized === "reposicao+reposicao") {
    return {
      symbol: "2R",
      label: "2 Aulas de Reposição",
      cellClass:
        "bg-sky-200 text-sky-950 font-black text-[10px] hover:bg-sky-300",
      badgeClass: "bg-sky-500/20 text-sky-400 border border-sky-500/30",
      isDouble: true,
    };
  }

  const s1 = getSingleStatusShortSymbol(first);
  const s2 = getSingleStatusShortSymbol(second);
  return {
    symbol: `${s1}+${s2}`,
    label: `${getSingleStatusLabel(first)} + ${getSingleStatusLabel(second)} (2 aulas)`,
    cellClass:
      "bg-gradient-to-br from-purple-100 to-sky-100 text-purple-950 font-black text-[8px] tracking-tighter hover:brightness-95",
    badgeClass: "bg-purple-500/15 text-purple-300 border border-purple-500/30",
    isDouble: true,
  };
}
