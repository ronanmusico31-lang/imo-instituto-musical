export const ADMIN_EMAILS = [
  "ronanmusico31@gmail.com",
  "imo.institutomusical@gmail.com",
] as const;

export const SCHOOL_ADMIN_EMAIL = "imo.institutomusical@gmail.com";

export const ENGLISH_ADMIN_EMAILS = [
  "milenne.css@gmail.com",
] as const;

export type SessionLoginMode = "student" | "teacher" | "admin" | "insanos";

const SESSION_MODE_KEY_PREFIX = "imo_session_login_mode_";
const PENDING_REDIRECT_ROLE_KEY = "imo_pending_redirect_role";

export function normalizeEmail(email?: string | null): string {
  return (email || "").toLowerCase().trim();
}

/**
 * Strict exact-match check for IMO system administrators.
 * Only ronanmusico31@gmail.com and imo.institutomusical@gmail.com are admins.
 */
export function isSystemAdminEmail(email?: string | null): boolean {
  const clean = normalizeEmail(email);
  if (!clean) return false;
  return (ADMIN_EMAILS as readonly string[]).includes(clean);
}

/**
 * The institutional school admin email (imo.institutomusical@gmail.com) must ALWAYS
 * operate in full IMO Admin mode (never downgraded to student/"Somente Cadastro"),
 * while remaining excluded from private single-owner workspaces (Gborges/Mellodias/Insanos).
 */
export function isPermanentAdminModeEmail(email?: string | null): boolean {
  return normalizeEmail(email) === SCHOOL_ADMIN_EMAIL;
}

/**
 * Strict exact-match check for the English-only administrator (Teacher Milenne).
 * She logs in via "Sou ADM" and has full admin control exclusively inside the English Classes tab,
 * with zero access to IMO music/admin areas.
 */
export function isEnglishAdminEmail(email?: string | null): boolean {
  const clean = normalizeEmail(email);
  if (!clean) return false;
  return (ENGLISH_ADMIN_EMAILS as readonly string[]).includes(clean);
}

export function setSessionLoginMode(email: string, mode: SessionLoginMode): void {
  const clean = normalizeEmail(email);
  if (!clean || typeof window === "undefined") return;
  const effectiveMode: SessionLoginMode = isPermanentAdminModeEmail(clean) ? "admin" : mode;
  try {
    sessionStorage.setItem(SESSION_MODE_KEY_PREFIX + clean, effectiveMode);
    localStorage.removeItem("login_role_" + clean);
    window.dispatchEvent(new Event("imo-session-mode-changed"));
  } catch {
    // Ignore storage errors
  }
}

export function getSessionLoginMode(email?: string | null): SessionLoginMode | null {
  const clean = normalizeEmail(email);
  if (!clean) return null;
  if (isPermanentAdminModeEmail(clean)) return "admin";
  if (typeof window === "undefined") return null;
  try {
    const val = sessionStorage.getItem(SESSION_MODE_KEY_PREFIX + clean);
    if (
      val === "student" ||
      val === "teacher" ||
      val === "admin" ||
      val === "insanos"
    ) {
      return val;
    }
  } catch {
    // Ignore storage errors
  }
  return null;
}

export function clearSessionLoginMode(email?: string | null): void {
  const clean = normalizeEmail(email);
  if (typeof window === "undefined") return;
  try {
    if (clean) {
      sessionStorage.removeItem(SESSION_MODE_KEY_PREFIX + clean);
      localStorage.removeItem("login_role_" + clean);
    }
    window.dispatchEvent(new Event("imo-session-mode-changed"));
  } catch {
    // Ignore storage errors
  }
}

export function setPendingRedirectRole(role: SessionLoginMode): void {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(PENDING_REDIRECT_ROLE_KEY, role);
  } catch {
    // Ignore storage errors
  }
}

export function consumePendingRedirectRole(): SessionLoginMode {
  if (typeof window === "undefined") return "student";
  try {
    const val = sessionStorage.getItem(PENDING_REDIRECT_ROLE_KEY);
    sessionStorage.removeItem(PENDING_REDIRECT_ROLE_KEY);
    if (
      val === "student" ||
      val === "teacher" ||
      val === "admin" ||
      val === "insanos"
    ) {
      return val;
    }
  } catch {
    // Ignore storage errors
  }
  return "student";
}

export interface OfflineAdminSnapshot {
  uid: string;
  email: string;
  name: string;
  role: "admin";
  purchasedBooks: string[];
  monthlyPaymentStatus?: string;
  savedAt: number;
}

const OFFLINE_ADMIN_SNAPSHOT_KEY = "imo_offline_admin_snapshot_v1";

/**
 * Persists offline access snapshot STRICTLY for verified IMO system administrators
 * who are actively logged in as admin (never student/teacher mode or non-admin emails).
 */
export function saveOfflineAdminSnapshot(user: {
  uid: string;
  email?: string | null;
  name?: string;
  role?: string;
  purchasedBooks?: string[];
  monthlyPaymentStatus?: string;
}): void {
  if (typeof window === "undefined") return;
  const cleanEmail = normalizeEmail(user.email);
  const sessionMode = getSessionLoginMode(cleanEmail);
  const roleLower = (user.role || "").toLowerCase().trim();

  if (
    !isSystemAdminEmail(cleanEmail) ||
    roleLower !== "admin" ||
    sessionMode === "student" ||
    sessionMode === "teacher" ||
    sessionMode === "insanos"
  ) {
    clearOfflineAdminSnapshot();
    return;
  }

  try {
    const payload: OfflineAdminSnapshot = {
      uid: user.uid,
      email: cleanEmail,
      name: user.name || (cleanEmail.includes("ronan") ? "Professor Ronan" : "Administrador IMO"),
      role: "admin",
      purchasedBooks: Array.isArray(user.purchasedBooks) ? user.purchasedBooks : [],
      monthlyPaymentStatus: user.monthlyPaymentStatus || "paid",
      savedAt: Date.now(),
    };
    localStorage.setItem(OFFLINE_ADMIN_SNAPSHOT_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage errors
  }
}

export function getOfflineAdminSnapshot(): OfflineAdminSnapshot | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(OFFLINE_ADMIN_SNAPSHOT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<OfflineAdminSnapshot>;
    const cleanEmail = normalizeEmail(parsed?.email);
    const sessionMode = getSessionLoginMode(cleanEmail);

    if (
      !parsed?.uid ||
      !isSystemAdminEmail(cleanEmail) ||
      parsed.role !== "admin" ||
      sessionMode === "student" ||
      sessionMode === "teacher" ||
      sessionMode === "insanos"
    ) {
      clearOfflineAdminSnapshot();
      return null;
    }

    return {
      uid: parsed.uid,
      email: cleanEmail,
      name: parsed.name || (cleanEmail.includes("ronan") ? "Professor Ronan" : "Administrador IMO"),
      role: "admin",
      purchasedBooks: Array.isArray(parsed.purchasedBooks) ? parsed.purchasedBooks : [],
      monthlyPaymentStatus: parsed.monthlyPaymentStatus || "paid",
      savedAt: typeof parsed.savedAt === "number" ? parsed.savedAt : Date.now(),
    };
  } catch {
    return null;
  }
}

export function clearOfflineAdminSnapshot(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(OFFLINE_ADMIN_SNAPSHOT_KEY);
  } catch {
    // Ignore storage errors
  }
}
