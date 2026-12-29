export const IMO_COURSE_PRESETS = [
  "Violão",
  "Guitarra",
  "Teclado",
  "Contrabaixo",
  "Bateria",
  "Canto / Técnica Vocal",
  "Musicalização Infantil",
  "Teoria Musical",
  "Violino / Cordas",
  "Sopro / Metais",
] as const;

export const WORKSPACE_COURSE_PRESETS = [
  "Violão",
  "Guitarra",
  "Teclado / Piano",
  "Contrabaixo",
  "Bateria",
  "Canto / Técnica Vocal",
  "Musicalização Infantil",
  "Teoria Musical",
  "Violino / Cordas",
  "Sopro / Metais",
] as const;

export const sanitizeCoursesList = (
  items: string[],
  maxItems = 30
): string[] => {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const raw of items) {
    const clean = String(raw || "").trim().slice(0, 80);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(clean);
    if (result.length >= maxItems) break;
  }

  return result;
};

export const parseCoursesList = (
  coursesField?: unknown,
  instrumentField?: unknown,
  fallback = "Violão"
): string[] => {
  if (Array.isArray(coursesField) && coursesField.length > 0) {
    const cleaned = sanitizeCoursesList(
      coursesField.filter((item): item is string => typeof item === "string")
    );
    if (cleaned.length > 0) return cleaned;
  }

  if (typeof instrumentField === "string" && instrumentField.trim().length > 0) {
    const splitItems = instrumentField
      .split(/\s*(?:,|;|\+|\be\b)\s*/i)
      .map((s) => s.trim())
      .filter(Boolean);
    const cleaned = sanitizeCoursesList(splitItems);
    if (cleaned.length > 0) return cleaned;
  }

  return fallback ? [fallback] : [];
};

export const formatCoursesSummary = (
  courses: string[],
  fallback = "Violão",
  maxLength = 400
): string => {
  const cleaned = sanitizeCoursesList(courses);
  const text = cleaned.length > 0 ? cleaned.join(", ") : fallback;
  return text.length > maxLength ? text.slice(0, maxLength - 3).trimEnd() + "..." : text;
};

export const studentHasCourse = (
  student: { courses?: unknown; instrument?: unknown } | null | undefined,
  filterCourse: string
): boolean => {
  const target = (filterCourse || "").trim().toLowerCase();
  if (!target || target === "todos") return true;
  if (!student) return false;

  const list = parseCoursesList(student.courses, student.instrument, "");
  return list.some((course) => {
    const lower = course.toLowerCase();
    if (lower === target) return true;
    if (target === "teclado" && lower.includes("teclado")) return true;
    return false;
  });
};
