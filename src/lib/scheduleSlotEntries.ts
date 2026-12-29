import { formatCoursesSummary, parseCoursesList } from "./studentCourses";

export type SlotLessonType = "normal" | "reposicao" | "experimental";

export interface ParsedSlotStudentEntry {
  raw: string;
  baseId: string;
  isCustom: boolean;
  isMakeup: boolean;
  isTrial: boolean;
  lessonType: SlotLessonType;
  customName: string;
  customInstrument: string;
}

const MAKEUP_REGISTERED_PREFIX = "rep::";
const TRIAL_REGISTERED_PREFIX = "exp::";
const REGULAR_CUSTOM_PREFIX = "custom:";
const MAKEUP_CUSTOM_PREFIX = "rep_custom:";
const TRIAL_CUSTOM_PREFIX = "exp_custom:";
const CUSTOM_INSTRUMENT_SEP = "||";

const sanitizeSegment = (value: string): string =>
  (value || "").replace(/\|\|/g, " ").trim();

const parseCustomSuffix = (rest: string) => {
  const sepIdx = rest.indexOf(CUSTOM_INSTRUMENT_SEP);
  if (sepIdx >= 0) {
    return {
      customName: rest.slice(0, sepIdx).trim(),
      customInstrument: rest.slice(sepIdx + CUSTOM_INSTRUMENT_SEP.length).trim(),
    };
  }
  return {
    customName: rest.trim(),
    customInstrument: "",
  };
};

export function parseSlotStudentEntry(rawEntry: string): ParsedSlotStudentEntry {
  const raw = typeof rawEntry === "string" ? rawEntry : String(rawEntry ?? "");

  if (raw.startsWith(TRIAL_CUSTOM_PREFIX)) {
    const { customName, customInstrument } = parseCustomSuffix(
      raw.slice(TRIAL_CUSTOM_PREFIX.length)
    );
    return {
      raw,
      baseId: "",
      isCustom: true,
      isMakeup: false,
      isTrial: true,
      lessonType: "experimental",
      customName,
      customInstrument,
    };
  }

  if (raw.startsWith(MAKEUP_CUSTOM_PREFIX)) {
    const { customName, customInstrument } = parseCustomSuffix(
      raw.slice(MAKEUP_CUSTOM_PREFIX.length)
    );
    return {
      raw,
      baseId: "",
      isCustom: true,
      isMakeup: true,
      isTrial: false,
      lessonType: "reposicao",
      customName,
      customInstrument,
    };
  }

  if (raw.startsWith(REGULAR_CUSTOM_PREFIX)) {
    const { customName, customInstrument } = parseCustomSuffix(
      raw.slice(REGULAR_CUSTOM_PREFIX.length)
    );
    return {
      raw,
      baseId: "",
      isCustom: true,
      isMakeup: false,
      isTrial: false,
      lessonType: "normal",
      customName,
      customInstrument,
    };
  }

  if (raw.startsWith(TRIAL_REGISTERED_PREFIX)) {
    return {
      raw,
      baseId: raw.slice(TRIAL_REGISTERED_PREFIX.length).trim(),
      isCustom: false,
      isMakeup: false,
      isTrial: true,
      lessonType: "experimental",
      customName: "",
      customInstrument: "",
    };
  }

  if (raw.startsWith(MAKEUP_REGISTERED_PREFIX)) {
    return {
      raw,
      baseId: raw.slice(MAKEUP_REGISTERED_PREFIX.length).trim(),
      isCustom: false,
      isMakeup: true,
      isTrial: false,
      lessonType: "reposicao",
      customName: "",
      customInstrument: "",
    };
  }

  return {
    raw,
    baseId: raw.trim(),
    isCustom: false,
    isMakeup: false,
    isTrial: false,
    lessonType: "normal",
    customName: "",
    customInstrument: "",
  };
}

export function encodeSlotStudentEntry(params: {
  isCustom: boolean;
  isMakeup?: boolean;
  isTrial?: boolean;
  lessonType?: SlotLessonType;
  baseId?: string;
  customName?: string;
  customInstrument?: string;
}): string {
  const { isCustom } = params;
  const resolvedType: SlotLessonType =
    params.lessonType ??
    (params.isTrial ? "experimental" : params.isMakeup ? "reposicao" : "normal");

  if (isCustom) {
    const cleanName = sanitizeSegment(params.customName || "");
    const cleanInstrument = sanitizeSegment(params.customInstrument || "");
    const prefix =
      resolvedType === "experimental"
        ? TRIAL_CUSTOM_PREFIX
        : resolvedType === "reposicao"
          ? MAKEUP_CUSTOM_PREFIX
          : REGULAR_CUSTOM_PREFIX;
    return cleanInstrument
      ? `${prefix}${cleanName}${CUSTOM_INSTRUMENT_SEP}${cleanInstrument}`
      : `${prefix}${cleanName}`;
  }

  const cleanId = (params.baseId || "").trim();
  if (resolvedType === "experimental") return `${TRIAL_REGISTERED_PREFIX}${cleanId}`;
  if (resolvedType === "reposicao") return `${MAKEUP_REGISTERED_PREFIX}${cleanId}`;
  return cleanId;
}

export function setSlotEntryLessonType(
  rawEntry: string,
  nextType: SlotLessonType
): string {
  const parsed = parseSlotStudentEntry(rawEntry);
  return encodeSlotStudentEntry({
    isCustom: parsed.isCustom,
    lessonType: nextType,
    baseId: parsed.baseId,
    customName: parsed.customName,
    customInstrument: parsed.customInstrument,
  });
}

export function toggleSlotEntryMakeup(rawEntry: string): string {
  const parsed = parseSlotStudentEntry(rawEntry);
  return encodeSlotStudentEntry({
    isCustom: parsed.isCustom,
    lessonType: parsed.isMakeup ? "normal" : "reposicao",
    baseId: parsed.baseId,
    customName: parsed.customName,
    customInstrument: parsed.customInstrument,
  });
}

export function isSameSlotStudentTarget(aRaw: string, bRaw: string): boolean {
  const a = parseSlotStudentEntry(aRaw);
  const b = parseSlotStudentEntry(bRaw);
  if (a.isCustom !== b.isCustom) return false;
  if (a.isCustom) {
    return a.customName.toLowerCase() === b.customName.toLowerCase();
  }
  return a.baseId !== "" && a.baseId === b.baseId;
}

export function hasRegisteredStudentInSlotEntries(
  entries: string[] | undefined | null,
  studentId: string
): boolean {
  if (!Array.isArray(entries) || !studentId) return false;
  return entries.some((entry) => {
    const parsed = parseSlotStudentEntry(entry);
    return !parsed.isCustom && parsed.baseId === studentId;
  });
}

export function hasRecurringStudentInSlotEntries(
  entries: string[] | undefined | null,
  studentId: string
): boolean {
  if (!Array.isArray(entries) || !studentId) return false;
  return entries.some((entry) => {
    const parsed = parseSlotStudentEntry(entry);
    return !parsed.isCustom && parsed.lessonType === "normal" && parsed.baseId === studentId;
  });
}

export function resolveSlotEntryInstrument(
  parsed: ParsedSlotStudentEntry,
  studentObj?: { courses?: unknown; instrument?: unknown } | null
): string {
  if (parsed.isCustom) {
    return parsed.customInstrument.trim();
  }
  if (!studentObj) return "";
  const list = parseCoursesList(studentObj.courses, studentObj.instrument, "");
  if (list.length === 0) return "";
  return formatCoursesSummary(list, "", 80);
}
