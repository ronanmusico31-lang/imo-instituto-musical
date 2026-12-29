export const MONTH_NAMES_PT = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
] as const;

export const MONTH_SHORT_PT = [
  "Jan",
  "Fev",
  "Mar",
  "Abr",
  "Mai",
  "Jun",
  "Jul",
  "Ago",
  "Set",
  "Out",
  "Nov",
  "Dez",
] as const;

export const isValidMonthKey = (val?: string | null): val is string =>
  typeof val === "string" && /^[0-9]{4}-[0-9]{2}$/.test(val.trim());

export const getCurrentMonthKey = (): string => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
};

export const shiftMonthKey = (monthKey: string, delta: number): string => {
  const base = isValidMonthKey(monthKey) ? monthKey : getCurrentMonthKey();
  const [yStr, mStr] = base.split("-");
  const date = new Date(Number(yStr), Number(mStr) - 1 + delta, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
};

export const getDefaultNextMonthKey = (): string => shiftMonthKey(getCurrentMonthKey(), 1);

export const formatMonthLabel = (monthKey: string): string => {
  if (!isValidMonthKey(monthKey)) return monthKey || "";
  const [yStr, mStr] = monthKey.split("-");
  const mIdx = Number(mStr) - 1;
  return `${MONTH_NAMES_PT[mIdx] || mStr} de ${yStr}`;
};

export const formatShortMonthName = (monthKey: string): string => {
  if (!isValidMonthKey(monthKey)) return monthKey || "";
  const [, mStr] = monthKey.split("-");
  const mIdx = Number(mStr) - 1;
  return MONTH_NAMES_PT[mIdx] || mStr;
};

export const formatMonthAbbrYear = (monthKey: string): string => {
  if (!isValidMonthKey(monthKey)) return monthKey || "";
  const [yStr, mStr] = monthKey.split("-");
  const mIdx = Number(mStr) - 1;
  return `${MONTH_SHORT_PT[mIdx] || mStr}/${yStr}`;
};

export const clampDueDay = (day?: number | string | null): number => {
  const num = Number(day);
  if (!Number.isFinite(num)) return 10;
  return Math.min(31, Math.max(1, Math.round(num)));
};

export const buildDueDateIso = (monthKey: string, dueDay: number | string = 10): string => {
  const safeMonth = isValidMonthKey(monthKey) ? monthKey : getDefaultNextMonthKey();
  const [yStr, mStr] = safeMonth.split("-");
  const y = Number(yStr);
  const m = Number(mStr);
  const maxDayInMonth = new Date(y, m, 0).getDate();
  const safeDay = Math.min(maxDayInMonth, clampDueDay(dueDay));
  return `${yStr}-${mStr}-${String(safeDay).padStart(2, "0")}`;
};

export const formatDueDayMonthFull = (dueDay: number | string, monthKey?: string | null): string => {
  const d = String(clampDueDay(dueDay)).padStart(2, "0");
  if (isValidMonthKey(monthKey)) {
    return `${d} de ${formatMonthLabel(monthKey)}`;
  }
  return `dia ${d}`;
};

/**
 * Resolves the effective first due month for a student.
 * - If explicit `firstDueMonth` is saved on the student, always honor it.
 * - Otherwise, if `createdAt` (or `enrollmentDate`) is available, default to the month AFTER registration
 *   so e.g. a student registered in December starts billing in January.
 */
export const resolveEffectiveFirstDueMonth = (
  firstDueMonth?: string | null,
  fallbackIsoDate?: string | null
): string | null => {
  if (isValidMonthKey(firstDueMonth)) {
    return firstDueMonth;
  }
  if (typeof fallbackIsoDate === "string" && /^\d{4}-\d{2}/.test(fallbackIsoDate.trim())) {
    const regMonth = fallbackIsoDate.trim().slice(0, 7);
    if (isValidMonthKey(regMonth)) {
      return shiftMonthKey(regMonth, 1);
    }
  }
  return null;
};
