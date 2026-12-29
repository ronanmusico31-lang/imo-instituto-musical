import {
  getRedirectResult,
  type User as FirebaseAuthUser,
  type UserCredential,
} from "firebase/auth";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { auth, db } from "./firebase";
import {
  clearSessionLoginMode,
  consumePendingRedirectRole,
  getSessionLoginMode,
  isEnglishAdminEmail,
  isPermanentAdminModeEmail,
  isSystemAdminEmail,
  normalizeEmail,
  setSessionLoginMode,
  type SessionLoginMode,
} from "./adminAccess";
import {
  INSANOS_MEMBER_GROUPS,
  isInsanosUserRecord,
  type InsanosMemberGroup,
} from "./insanosAccess";
import { isGborgesUserRecord } from "./gborgesAccess";
import { isStudentEnrolled } from "./studentEnrollment";
import {
  formatCoursesSummary,
  parseCoursesList,
  sanitizeCoursesList,
} from "./studentCourses";

export enum FirestoreOperationType {
  CREATE = "create",
  UPDATE = "update",
  DELETE = "delete",
  LIST = "list",
  GET = "get",
  WRITE = "write",
}

export function logFirestorePermissionError(
  error: unknown,
  operationType: FirestoreOperationType,
  path: string | null
) {
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error("Firestore Error: ", JSON.stringify(errInfo));
  return errInfo;
}

export function extractTimestampMillis(value: any, fallbackValue?: any): number {
  const parseSingle = (v: any): number => {
    if (!v) return 0;
    if (typeof v === "number" && Number.isFinite(v)) {
      return v < 1e11 ? v * 1000 : v;
    }
    if (typeof v === "string") {
      const parsed = Date.parse(v);
      return Number.isFinite(parsed) ? parsed : 0;
    }
    if (typeof v?.toMillis === "function") {
      try {
        const ms = v.toMillis();
        return Number.isFinite(ms) ? ms : 0;
      } catch {
        return 0;
      }
    }
    if (typeof v?.seconds === "number") {
      return v.seconds * 1000 + Math.floor((v.nanoseconds || 0) / 1e6);
    }
    return 0;
  };

  const primary = parseSingle(value);
  if (primary > 0) return primary;
  return parseSingle(fallbackValue);
}

const PENDING_SIGNUP_NAME_KEY_PREFIX = "imo_pending_signup_name_";

export function savePendingSignupName(email: string, name: string): void {
  const cleanEmail = normalizeEmail(email);
  const cleanName = (name || "").trim();
  if (!cleanEmail || !cleanName || typeof window === "undefined") return;
  try {
    localStorage.setItem("login_name_" + cleanEmail, cleanName);
    sessionStorage.setItem(PENDING_SIGNUP_NAME_KEY_PREFIX + cleanEmail, cleanName);
  } catch {
    // Ignore storage errors
  }
}

export function getSavedUserName(email?: string | null): string {
  const cleanEmail = normalizeEmail(email);
  if (!cleanEmail || typeof window === "undefined") return "";
  try {
    return (
      sessionStorage.getItem(PENDING_SIGNUP_NAME_KEY_PREFIX + cleanEmail) ||
      localStorage.getItem("login_name_" + cleanEmail) ||
      ""
    ).trim();
  } catch {
    return "";
  }
}

// Coordination flag so App.tsx lets Auth.tsx finish active login/signup writes before fallback sync
let activeAuthFlowDepth = 0;

export function setAuthFlowBusy(busy: boolean): void {
  if (busy) {
    activeAuthFlowDepth += 1;
  } else {
    activeAuthFlowDepth = Math.max(0, activeAuthFlowDepth - 1);
  }
  if (typeof window !== "undefined" && activeAuthFlowDepth === 0) {
    window.dispatchEvent(new Event("imo-auth-flow-settled"));
  }
}

export function isAuthFlowBusy(): boolean {
  return activeAuthFlowDepth > 0;
}

export function waitForAuthFlowSettled(timeoutMs = 5000): Promise<void> {
  if (!isAuthFlowBusy() || typeof window === "undefined") {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    let finished = false;
    const done = () => {
      if (finished) return;
      finished = true;
      window.removeEventListener("imo-auth-flow-settled", onSettled);
      window.clearTimeout(timer);
      resolve();
    };
    const onSettled = () => {
      if (!isAuthFlowBusy()) done();
    };
    const timer = window.setTimeout(done, timeoutMs);
    window.addEventListener("imo-auth-flow-settled", onSettled);
  });
}

let cachedRedirectPromise: Promise<UserCredential | null> | null = null;

export function consumeInitialRedirectResult(): Promise<UserCredential | null> {
  if (!cachedRedirectPromise) {
    cachedRedirectPromise = getRedirectResult(auth).catch((err) => {
      console.warn("getRedirectResult error:", err);
      return null;
    });
  }
  return cachedRedirectPromise;
}

export async function safeGetDoc(ref: any) {
  try {
    return await getDoc(ref);
  } catch (err) {
    console.warn("safeGetDoc failed for " + ref.path + ":", err);
    return {
      exists: () => false,
      data: () => undefined,
      id: ref.id,
    };
  }
}

export async function checkUserDocExistsOnServer(uid: string): Promise<boolean> {
  const userRef = doc(db, "users", uid);
  try {
    const serverSnap = await getDocFromServer(userRef);
    return serverSnap.exists();
  } catch {
    try {
      const snap = await getDoc(userRef);
      return snap.exists();
    } catch {
      return false;
    }
  }
}

export function isPreRegisteredDocument(docId: string, uidStr: string) {
  const id = docId || "";
  const uid = uidStr || "";
  return (
    id.startsWith("pre_teacher_") ||
    id.startsWith("teacher_") ||
    id.includes("@") ||
    uid.startsWith("pre_teacher_") ||
    uid.startsWith("teacher_") ||
    uid.includes("@") ||
    !uid
  );
}

export async function findPreRegisteredTeacher(email: string) {
  const cleanEmail = normalizeEmail(email);
  if (!cleanEmail) return null;

  const docRef1 = doc(db, "users", "pre_teacher_" + cleanEmail);
  const docRef2 = doc(db, "users", cleanEmail);
  const [snap1, snap2] = await Promise.all([safeGetDoc(docRef1), safeGetDoc(docRef2)]);

  if (snap1.exists()) {
    const uData = snap1.data();
    if (uData && (uData.role === "teacher" || uData.role === "admin")) {
      const uidStr = uData.uid || "";
      if (isPreRegisteredDocument(snap1.id, uidStr)) {
        return { doc: snap1, id: snap1.id };
      }
    }
  }

  if (snap2.exists()) {
    const uData = snap2.data();
    if (uData && (uData.role === "teacher" || uData.role === "admin")) {
      const uidStr = uData.uid || "";
      if (isPreRegisteredDocument(snap2.id, uidStr)) {
        return { doc: snap2, id: snap2.id };
      }
    }
  }

  try {
    const q = query(
      collection(db, "users"),
      where("role", "in", ["teacher", "admin"]),
      where("email", "==", cleanEmail)
    );
    const querySnapshot = await getDocs(q);
    if (!querySnapshot.empty) {
      for (const docSnap of querySnapshot.docs) {
        const uData = docSnap.data();
        const docId = docSnap.id;
        const uidStr = uData.uid || "";
        if (isPreRegisteredDocument(docId, uidStr)) {
          return { doc: docSnap, id: docId };
        }
      }
    }
  } catch (err) {
    console.warn("Failed to find pre-registered teacher via query:", err);
  }

  return null;
}

export async function findPreRegisteredStudent(email: string) {
  const cleanEmail = normalizeEmail(email);
  if (!cleanEmail || isSystemAdminEmail(cleanEmail) || isEnglishAdminEmail(cleanEmail)) {
    return null;
  }

  const docRef = doc(db, "users", cleanEmail);
  const snap = await safeGetDoc(docRef);
  if (snap.exists()) {
    const uData = snap.data();
    if (uData && ((uData.role || "").toLowerCase().trim() === "student" || !uData.role)) {
      return { doc: snap, id: snap.id };
    }
  }

  try {
    const q = query(
      collection(db, "users"),
      where("role", "==", "student"),
      where("email", "==", cleanEmail)
    );
    const querySnapshot = await getDocs(q);
    if (!querySnapshot.empty) {
      for (const docSnap of querySnapshot.docs) {
        return { doc: docSnap, id: docSnap.id };
      }
    }
  } catch (err) {
    console.warn("Failed to find pre-registered student via query:", err);
  }

  return null;
}

export async function checkIsTeacherOrAdminByEmail(email: string) {
  const cleanEmail = normalizeEmail(email);
  if (!cleanEmail) return false;
  if (isSystemAdminEmail(cleanEmail) || isEnglishAdminEmail(cleanEmail)) return true;

  const docRef1 = doc(db, "users", "pre_teacher_" + cleanEmail);
  const docRef2 = doc(db, "users", cleanEmail);
  const [snap1, snap2] = await Promise.all([safeGetDoc(docRef1), safeGetDoc(docRef2)]);

  if (snap1.exists()) {
    const role = snap1.data()?.role;
    if (role === "teacher" || role === "admin") return true;
  }
  if (snap2.exists()) {
    const role = snap2.data()?.role;
    if (role === "teacher" || role === "admin") return true;
  }

  try {
    const q = query(
      collection(db, "users"),
      where("role", "in", ["teacher", "admin"]),
      where("email", "==", cleanEmail)
    );
    const querySnapshot = await getDocs(q);
    if (!querySnapshot.empty) {
      return true;
    }
  } catch (err) {
    console.warn("Failed checking teacher/admin by email query:", err);
  }

  return false;
}

export interface InsanosExtraSignupFields {
  insanosGroup?: InsanosMemberGroup;
  insanosDivision?: string;
  insanosTitularName?: string;
  insanosPhone?: string;
  insanosCourses?: string[];
  insanosModality?: "Online" | "Presencial";
  insanosIsInclusive?: boolean;
}

export async function resolveAndActivateUserRole(
  user: FirebaseAuthUser,
  cleanEmail: string,
  selectedRole: SessionLoginMode,
  nameOverride?: string,
  insanosExtras?: InsanosExtraSignupFields
): Promise<SessionLoginMode> {
  const normalizedEmail = normalizeEmail(cleanEmail || user.email);
  const isWhitelistedAdmin = isSystemAdminEmail(normalizedEmail);
  const isPermanentAdmin = isPermanentAdminModeEmail(normalizedEmail);
  const isWhitelistedEnglishAdmin = isEnglishAdminEmail(normalizedEmail);
  const effectiveSelectedRole: SessionLoginMode = isPermanentAdmin ? "admin" : selectedRole;
  const savedName = getSavedUserName(normalizedEmail);
  const preferredName =
    (nameOverride || "").trim() ||
    (user.displayName || "").trim() ||
    savedName;

  if (preferredName && normalizedEmail) {
    savePendingSignupName(normalizedEmail, preferredName);
  }

  let userDoc = await safeGetDoc(doc(db, "users", user.uid));

  if (!isWhitelistedAdmin && userDoc.exists()) {
    const existingRole = (userDoc.data()?.role || "").toLowerCase().trim();
    if (existingRole === "admin" || existingRole === "secretaria") {
      try {
        await updateDoc(doc(db, "users", user.uid), { role: "student" });
        userDoc = await safeGetDoc(doc(db, "users", user.uid));
      } catch (updErr) {
        console.warn("Role cleanup warning:", updErr);
      }
    }
  }

  // 1. Strict Administrator verification (IMO System Admin OR English-only Teacher Milenne Admin)
  if (effectiveSelectedRole === "admin") {
    if (!isWhitelistedAdmin && !isWhitelistedEnglishAdmin) {
      clearSessionLoginMode(normalizedEmail);
      try {
        await auth.signOut();
      } catch {
        // ignore
      }
      const deniedErr: any = new Error(
        "Acesso negado: este e-mail não está autorizado para entrar como Administrador. Para acessar como aluno ou professor, selecione a aba correspondente."
      );
      deniedErr.code = "auth/role-denied";
      throw deniedErr;
    }

    if (isWhitelistedEnglishAdmin) {
      // Keep Firestore /users/{uid} strictly non-privileged ("student") so she has ZERO IMO DB privileges
      try {
        if (!userDoc.exists()) {
          await setDoc(
            doc(db, "users", user.uid),
            {
              uid: user.uid,
              email: normalizedEmail,
              name: preferredName || "Teacher Milenne",
              role: "student",
              purchasedBooks: [],
              isEnrolled: false,
              enrollmentStatus: "Não Matriculado",
              monthlyPaymentStatus: "not_enrolled",
              tuitionValue: 0,
              imoRegisteredOrigin: "standard",
              createdAt: serverTimestamp(),
            },
            { merge: true }
          );
        }
      } catch (englishAdminWriteErr) {
        logFirestorePermissionError(
          englishAdminWriteErr,
          FirestoreOperationType.WRITE,
          `users/${user.uid}`
        );
      }

      setSessionLoginMode(normalizedEmail, "admin");
      return "admin";
    }

    try {
      const existingData = userDoc.exists() ? userDoc.data() : null;
      const needsAdminPromotion =
        !existingData ||
        existingData.role !== "admin" ||
        existingData.isEnrolled === false ||
        existingData.enrollmentStatus === "Não Matriculado" ||
        existingData.monthlyPaymentStatus === "not_enrolled";
      if (needsAdminPromotion) {
        const adminPayload: Record<string, any> = {
          uid: user.uid,
          email: normalizedEmail,
          name:
            existingData?.name ||
            preferredName ||
            (normalizedEmail.includes("ronan") ? "Professor Ronan" : "Administrador IMO"),
          role: "admin",
          isEnrolled: true,
          enrollmentStatus: "Ativa",
          purchasedBooks: existingData ? existingData.purchasedBooks || [] : [],
          monthlyPaymentStatus: "paid",
        };
        if (existingData) {
          adminPayload.updatedAt = serverTimestamp();
        } else {
          adminPayload.createdAt = serverTimestamp();
        }
        await setDoc(doc(db, "users", user.uid), adminPayload, { merge: true });
      }
    } catch (adminWriteErr) {
      logFirestorePermissionError(adminWriteErr, FirestoreOperationType.WRITE, `users/${user.uid}`);
    }

    setSessionLoginMode(normalizedEmail, "admin");
    return "admin";
  }

  // 2. Teacher verification
  if (effectiveSelectedRole === "teacher") {
    const preRegistered = await findPreRegisteredTeacher(normalizedEmail);
    const existingRole = userDoc.exists()
      ? (userDoc.data()?.role || "").toLowerCase().trim()
      : "";
    const isAuthorizedTeacher =
      isWhitelistedAdmin || Boolean(preRegistered) || existingRole === "teacher";

    if (!isAuthorizedTeacher) {
      clearSessionLoginMode(normalizedEmail);
      try {
        await auth.signOut();
      } catch {
        // ignore
      }
      const deniedErr: any = new Error(
        "Este e-mail não está cadastrado como Professor pela administração. Se você é aluno, selecione 'Sou Aluno' para entrar."
      );
      deniedErr.code = "auth/role-denied";
      throw deniedErr;
    }

    if (preRegistered) {
      const teacherDocData = preRegistered.doc.data();
      const finalName = preferredName || teacherDocData?.name || "Professor";
      const oldDocId = preRegistered.id;
      try {
        await setDoc(doc(db, "users", user.uid), {
          ...teacherDocData,
          uid: user.uid,
          name: finalName,
          email: normalizedEmail,
          role: isWhitelistedAdmin ? "admin" : "teacher",
          updatedAt: serverTimestamp(),
        });
        if (oldDocId && oldDocId !== user.uid) {
          try {
            await deleteDoc(doc(db, "users", oldDocId));
          } catch (delErr) {
            console.warn("Could not delete old pre-registered teacher document:", delErr);
          }
        }
      } catch (writeErr) {
        logFirestorePermissionError(writeErr, FirestoreOperationType.WRITE, `users/${user.uid}`);
      }
    }

    setSessionLoginMode(normalizedEmail, "teacher");
    return "teacher";
  }

  // 3. Insanos MC / Lokas MC mode
  if (effectiveSelectedRole === "insanos") {
    const existingData = userDoc.exists() ? userDoc.data() : null;
    const existingRole = (existingData?.role || "").toLowerCase().trim();

    if (isWhitelistedAdmin || isWhitelistedEnglishAdmin || existingRole === "admin" || existingRole === "teacher") {
      clearSessionLoginMode(normalizedEmail);
      try {
        await auth.signOut();
      } catch {
        // ignore
      }
      const deniedErr: any = new Error(
        isWhitelistedEnglishAdmin
          ? "Este e-mail pertence à administração exclusiva das Aulas de Inglês (Teacher Milenne). Use a aba 'Sou ADM' para entrar."
          : "Este e-mail pertence a um Professor ou Administrador da IMO. Para acessar o painel ou sua conta administrativa, use a aba correspondente."
      );
      deniedErr.code = "auth/role-denied";
      throw deniedErr;
    }

    if (existingData && isStudentEnrolled(existingData) && !isInsanosUserRecord(existingData)) {
      clearSessionLoginMode(normalizedEmail);
      try {
        await auth.signOut();
      } catch {
        // ignore
      }
      const deniedErr: any = new Error(
        "Este e-mail já está matriculado como aluno regular da IMO. Por favor, entre pela aba 'Sou Aluno'."
      );
      deniedErr.code = "auth/role-denied";
      throw deniedErr;
    }

    if (existingData && isGborgesUserRecord(existingData)) {
      clearSessionLoginMode(normalizedEmail);
      try {
        await auth.signOut();
      } catch {
        // ignore
      }
      const deniedErr: any = new Error(
        "Este e-mail pertence ao cadastro particular da Escola Gborges, gerenciado manualmente pelo Prof. Ronan."
      );
      deniedErr.code = "auth/role-denied";
      throw deniedErr;
    }

    const finalName = (
      preferredName ||
      existingData?.name ||
      "Membro Insanos / Lokas MC"
    ).slice(0, 150);
    const finalPhone = ((insanosExtras?.insanosPhone || "").trim() || existingData?.phone || "").slice(0, 40);
    const finalGroup = (existingData?.insanosGroup || insanosExtras?.insanosGroup || INSANOS_MEMBER_GROUPS[0]) as InsanosMemberGroup;
    const finalDivision = ((insanosExtras?.insanosDivision || "").trim() || existingData?.insanosDivision || "").slice(0, 80);
    const finalTitular = ((insanosExtras?.insanosTitularName || "").trim() || existingData?.insanosTitularName || "").slice(0, 120);
    const pickedInsanosCourses = sanitizeCoursesList(insanosExtras?.insanosCourses || ["Guitarra"]);
    const finalCourses = parseCoursesList(
      existingData?.courses,
      existingData?.instrument || formatCoursesSummary(pickedInsanosCourses, "Guitarra", 400),
      "Guitarra"
    );
    const finalInstrument = formatCoursesSummary(finalCourses, "Guitarra", 400);
    const finalModality: "Online" | "Presencial" =
      existingData?.modality === "Presencial" || insanosExtras?.insanosModality === "Presencial"
        ? "Presencial"
        : "Online";
    const finalInclusive = Boolean(existingData?.isInclusive ?? insanosExtras?.insanosIsInclusive);

    const currentApproval = existingData?.insanosApprovalStatus;
    const isAlreadyApproved = currentApproval === "approved";
    const nextApprovalStatus = isAlreadyApproved
      ? "approved"
      : currentApproval === "rejected"
      ? "rejected"
      : "pending";

    setSessionLoginMode(normalizedEmail, "insanos");

    if (!existingData) {
      await setDoc(doc(db, "users", user.uid), {
        uid: user.uid,
        email: normalizedEmail,
        name: finalName,
        role: "student",
        purchasedBooks: [],
        isEnrolled: false,
        enrollmentStatus: "Não Matriculado",
        monthlyPaymentStatus: "not_enrolled",
        tuitionValue: 0,
        isInsanosMember: true,
        accountType: "insanos",
        insanosApprovalStatus: "pending",
        insanosFullAccess: false,
        insanosGroup: finalGroup,
        insanosDivision: finalDivision,
        insanosTitularName: finalTitular,
        phone: finalPhone,
        courses: finalCourses,
        instrument: finalInstrument,
        modality: finalModality,
        isInclusive: finalInclusive,
        discountPercent: 30,
        createdAt: serverTimestamp(),
      });
    } else if (!isAlreadyApproved) {
      await updateDoc(doc(db, "users", user.uid), {
        name: finalName,
        isInsanosMember: true,
        accountType: "insanos",
        insanosApprovalStatus: nextApprovalStatus,
        insanosGroup: finalGroup,
        insanosDivision: finalDivision,
        insanosTitularName: finalTitular,
        phone: finalPhone,
        courses: finalCourses,
        instrument: finalInstrument,
        modality: finalModality,
        isInclusive: finalInclusive,
        discountPercent: 30,
      });
    }

    if (!isAlreadyApproved) {
      const reqRef = doc(db, "insanos_requests", user.uid);
      const existingReq = await safeGetDoc(reqRef);
      if (!existingReq.exists()) {
        const nowIso = new Date().toISOString();
        await setDoc(reqRef, {
          id: user.uid,
          uid: user.uid,
          name: finalName,
          email: normalizedEmail,
          phone: finalPhone,
          memberGroup: finalGroup,
          titularName: finalTitular,
          division: finalDivision,
          courses: finalCourses,
          instrument: finalInstrument,
          modality: finalModality,
          isInclusive: finalInclusive,
          status: "pending",
          createdAt: nowIso,
          updatedAt: nowIso,
        });
      }
    }

    return "insanos";
  }

  // 4. Student mode ("Sou Aluno")
  setSessionLoginMode(normalizedEmail, "student");

  if (!userDoc.exists()) {
    const fallbackDisplayName =
      preferredName ||
      (isWhitelistedEnglishAdmin ? "Teacher Milenne" : "") ||
      (normalizedEmail ? normalizedEmail.split("@")[0] : "") ||
      "Aluno";

    const createBasicStudentDoc = async () => {
      await setDoc(
        doc(db, "users", user.uid),
        {
          uid: user.uid,
          email: normalizedEmail,
          name: fallbackDisplayName,
          role: isWhitelistedAdmin ? "admin" : "student",
          purchasedBooks: [],
          isEnrolled: isWhitelistedAdmin ? true : false,
          enrollmentStatus: isWhitelistedAdmin ? "Ativa" : "Não Matriculado",
          monthlyPaymentStatus: isWhitelistedAdmin ? "paid" : "not_enrolled",
          tuitionValue: 0,
          imoRegisteredOrigin: "standard",
          createdAt: serverTimestamp(),
        },
        { merge: true }
      );
    };

    const preRegisteredStudent = await findPreRegisteredStudent(normalizedEmail);
    if (preRegisteredStudent) {
      const studentDocData = preRegisteredStudent.doc.data() || {};
      const finalName = preferredName || studentDocData.name || fallbackDisplayName;
      const oldDocId = preRegisteredStudent.id;

      if (oldDocId && oldDocId !== user.uid) {
        let mergedPreReg = false;
        try {
          await setDoc(
            doc(db, "users", user.uid),
            {
              ...studentDocData,
              uid: user.uid,
              name: finalName,
              email: normalizedEmail,
              role: "student",
              isEnrolled: studentDocData.isEnrolled ?? true,
              enrollmentStatus: studentDocData.enrollmentStatus || "Ativa",
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          );
          mergedPreReg = true;

          try {
            await deleteDoc(doc(db, "users", oldDocId));
          } catch (delErr) {
            console.warn("Could not delete old pre-registered student document:", delErr);
          }

          try {
            const schedulesCol = collection(db, "schedules");
            const oldMakeupId = `rep::${oldDocId}`;
            const newMakeupId = `rep::${user.uid}`;
            const q = query(
              schedulesCol,
              where("studentIds", "array-contains-any", [oldDocId, oldMakeupId])
            );
            const scheduleSnap = await getDocs(q);
            for (const sDoc of scheduleSnap.docs) {
              const sData = sDoc.data();
              const currentIds: string[] = sData.studentIds || [];
              const updatedIds = currentIds.map((id) => {
                if (id === oldDocId) return user.uid;
                if (id === oldMakeupId) return newMakeupId;
                return id;
              });
              await updateDoc(doc(db, "schedules", sDoc.id), {
                studentIds: updatedIds,
              });
            }
          } catch (schedErr) {
            console.warn("Failed to migrate student schedules during account fusion:", schedErr);
          }
        } catch (writeErr) {
          logFirestorePermissionError(writeErr, FirestoreOperationType.WRITE, `users/${user.uid}`);
        }

        // If pre-registration doc had an auto-ID that Firestore rules blocked merging directly,
        // still guarantee the authenticated user's own /users/{uid} record exists so they appear cleanly!
        if (!mergedPreReg) {
          try {
            await createBasicStudentDoc();
          } catch (fallbackErr) {
            logFirestorePermissionError(fallbackErr, FirestoreOperationType.WRITE, `users/${user.uid}`);
          }
        }
      }
    } else {
      try {
        await createBasicStudentDoc();
      } catch (writeErr) {
        logFirestorePermissionError(writeErr, FirestoreOperationType.WRITE, `users/${user.uid}`);
        throw writeErr;
      }
    }
  }

  return "student";
}

// Guard set to prevent duplicate concurrent fallback creations for the same UID
const inFlightAutoCreates = new Map<string, Promise<void>>();

/**
 * Guarantees that any authenticated Firebase Auth user has a corresponding `/users/{uid}` document
 * in Firestore (recovering Google Redirect signups, interrupted signups, or legacy Auth-only users).
 */
export async function ensureAuthenticatedUserProfile(
  firebaseUser: FirebaseAuthUser,
  preferredMode?: SessionLoginMode | null
): Promise<void> {
  const uid = firebaseUser.uid;
  if (!uid) return;

  const existingPromise = inFlightAutoCreates.get(uid);
  if (existingPromise) {
    return existingPromise;
  }

  const task = (async () => {
    try {
      // Wait for any active Auth.tsx form/popup resolution to complete first so we never race it
      await waitForAuthFlowSettled(4500);

      const existsOnServer = await checkUserDocExistsOnServer(uid);
      if (existsOnServer) return;

      const normalizedEmail = normalizeEmail(firebaseUser.email);
      const sessionMode =
        preferredMode ||
        getSessionLoginMode(normalizedEmail) ||
        (isSystemAdminEmail(normalizedEmail) ? "admin" : "student");

      // Note: only auto-provision teacher if pre-registered, otherwise safe fallback to student
      let effectiveMode: SessionLoginMode = sessionMode;
      if (effectiveMode === "teacher" && !isSystemAdminEmail(normalizedEmail)) {
        const preTeacher = await findPreRegisteredTeacher(normalizedEmail);
        if (!preTeacher) {
          effectiveMode = "student";
        }
      }

      const savedName = getSavedUserName(normalizedEmail);
      await resolveAndActivateUserRole(
        firebaseUser,
        normalizedEmail,
        effectiveMode,
        firebaseUser.displayName || savedName || undefined
      );
    } catch (err) {
      console.warn("ensureAuthenticatedUserProfile warning:", err);
    } finally {
      inFlightAutoCreates.delete(uid);
    }
  })();

  inFlightAutoCreates.set(uid, task);
  return task;
}

export async function processRedirectResultInApp(): Promise<void> {
  try {
    const params =
      typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
    const paramRole = params?.get("role");
    const validParamRole: SessionLoginMode | null =
      paramRole === "student" ||
      paramRole === "teacher" ||
      paramRole === "admin" ||
      paramRole === "insanos"
        ? paramRole
        : null;

    const result = await consumeInitialRedirectResult();
    if (result?.user) {
      setAuthFlowBusy(true);
      try {
        const cleanEmail = normalizeEmail(result.user.email);
        const selectedRole = validParamRole || consumePendingRedirectRole();
        await resolveAndActivateUserRole(result.user, cleanEmail, selectedRole);
      } finally {
        setAuthFlowBusy(false);
      }
    }
  } catch (err) {
    console.warn("processRedirectResultInApp warning:", err);
  }
}
