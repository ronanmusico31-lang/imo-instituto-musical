/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect } from "react";
import { Auth } from "./components/Auth";
import { Dashboard } from "./components/Dashboard";
import { TvCastReceiverScreen } from "./components/TvCastStudio";
import { Toaster } from "./components/ui/sonner";
import { OfflineIndicator, useOnlineStatus } from "./components/PWAControls";
import { motion, AnimatePresence } from "motion/react";
import { WifiOff, RefreshCw, LogOut, ShieldCheck } from "lucide-react";
import { auth, db } from "./lib/firebase";
import { onAuthStateChanged } from "firebase/auth";
import { doc, onSnapshot, updateDoc, setDoc, getDocFromServer, serverTimestamp } from "firebase/firestore";
import { recordPageView } from "./lib/analytics";
import {
  ensureAuthenticatedUserProfile,
  getSavedUserName,
  isAuthFlowBusy,
  processRedirectResultInApp,
  waitForAuthFlowSettled,
} from "./lib/userProfileSync";

import {
  clearOfflineAdminSnapshot,
  clearSessionLoginMode,
  getOfflineAdminSnapshot,
  getSessionLoginMode,
  isEnglishAdminEmail,
  isPermanentAdminModeEmail,
  isSystemAdminEmail,
  normalizeEmail,
  saveOfflineAdminSnapshot,
} from "./lib/adminAccess";

export default function App() {
  const isOnline = useOnlineStatus();
  const [user, setUser] = useState<{ 
    email: string; 
    name: string; 
    uid: string; 
    role?: string; 
    purchasedBooks?: string[];
    monthlyPaymentStatus?: string;
  } | null>(() => {
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      const snap = getOfflineAdminSnapshot();
      if (snap) {
        return snap;
      }
    }
    return null;
  });
  const [loading, setLoading] = useState(() => {
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      return false;
    }
    return true;
  });
  const [sessionModeTick, setSessionModeTick] = useState(0);
  const [tvReceiverState, setTvReceiverState] = useState<{
    active: boolean;
    initialCode: string | null;
  }>(() => {
    if (typeof window !== "undefined") {
      const tvParam = new URLSearchParams(window.location.search).get("tv");
      if (tvParam !== null) {
        return { active: true, initialCode: tvParam.replace(/\D/g, "").slice(0, 6) };
      }
    }
    return { active: false, initialCode: null };
  });

  const handleExitTvReceiver = () => {
    setTvReceiverState({ active: false, initialCode: null });
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      if (params.has("tv")) {
        params.delete("tv");
        const cleanSearch = params.toString();
        window.history.replaceState(
          {},
          "",
          window.location.pathname + (cleanSearch ? `?${cleanSearch}` : "")
        );
      }
    }
  };

  useEffect(() => {
    const onModeChange = () => setSessionModeTick((prev) => prev + 1);
    window.addEventListener("imo-session-mode-changed", onModeChange);
    return () => window.removeEventListener("imo-session-mode-changed", onModeChange);
  }, []);

  useEffect(() => {
    if (!user?.email) return;
    const userEmail = normalizeEmail(user.email);
    const sessionMode = getSessionLoginMode(userEmail);
    const isSystemAdmin = isSystemAdminEmail(userEmail);
    const isPermanentAdmin = isPermanentAdminModeEmail(userEmail);
    if (isPermanentAdmin && user.role !== "admin") {
      setUser((prev) => (prev ? { ...prev, role: "admin" } : prev));
    } else if (!isPermanentAdmin && (sessionMode === "student" || sessionMode === "insanos") && user.role !== "student") {
      clearOfflineAdminSnapshot();
      setUser((prev) => (prev ? { ...prev, role: "student" } : prev));
    } else if (!isPermanentAdmin && sessionMode === "teacher" && (user.role === "admin" || isSystemAdmin) && user.role !== "teacher") {
      clearOfflineAdminSnapshot();
      setUser((prev) => (prev ? { ...prev, role: "teacher" } : prev));
    } else if (!isSystemAdmin && (user.role === "admin" || user.role === "secretaria")) {
      clearOfflineAdminSnapshot();
      setUser((prev) => (prev ? { ...prev, role: "student" } : prev));
    }
  }, [sessionModeTick, user?.email, user?.role]);

  useEffect(() => {
    // Record page view & verify Firestore connection without blocking startup
    let cancelled = false;
    if (typeof navigator === "undefined" || navigator.onLine) {
      recordPageView();
      const testConnection = async () => {
        try {
          await getDocFromServer(doc(db, "test", "connection"));
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          if (
            !cancelled &&
            message.includes("the client is offline") &&
            (typeof navigator === "undefined" || navigator.onLine)
          ) {
            await new Promise((resolve) => window.setTimeout(resolve, 6000));
            if (cancelled || (typeof navigator !== "undefined" && !navigator.onLine)) {
              return;
            }
            try {
              await getDocFromServer(doc(db, "test", "connection"));
            } catch (retryError) {
              const retryMessage =
                retryError instanceof Error ? retryError.message : String(retryError);
              if (
                !cancelled &&
                retryMessage.includes("the client is offline") &&
                (typeof navigator === "undefined" || navigator.onLine)
              ) {
                console.warn(
                  "Firestore connection check timed out; retrying automatically in the background."
                );
              }
            }
          }
        }
      };
      testConnection();
    }

    // Ensure Google Redirect result (if returning from signInWithRedirect) runs even before Auth unmounts
    const redirectProcessingPromise = processRedirectResultInApp();

    let isMounted = true;
    let unsubscribeSnapshot: (() => void) | null = null;
    let offlineFallbackTimer: number | null = null;

    if (typeof navigator !== "undefined" && !navigator.onLine) {
      offlineFallbackTimer = window.setTimeout(() => {
        const snap = getOfflineAdminSnapshot();
        if (snap && isMounted) {
          setUser((prev) => prev || snap);
        }
        if (isMounted) setLoading(false);
      }, 600);
    }

    const unsubscribeAuth = onAuthStateChanged(auth, async (firebaseUser) => {
      if (offlineFallbackTimer !== null) {
        window.clearTimeout(offlineFallbackTimer);
        offlineFallbackTimer = null;
      }
      if (unsubscribeSnapshot) {
        unsubscribeSnapshot();
        unsubscribeSnapshot = null;
      }

      if (firebaseUser) {
        // Wait for any redirect completion or active Auth form submission so Firestore profile creation completes cleanly
        await redirectProcessingPromise;
        if (isAuthFlowBusy()) {
          await waitForAuthFlowSettled(5000);
        }
        if (!isMounted) return;

        // Listen to user document changes in real-time (serves immediately from IndexedDB cache when offline)
        unsubscribeSnapshot = onSnapshot(doc(db, "users", firebaseUser.uid), (docSnap) => {
          if (!isMounted) return;
          const userEmail = normalizeEmail(firebaseUser.email);
          const isSystemAdmin = isSystemAdminEmail(userEmail);
          const sessionMode = getSessionLoginMode(userEmail);
          localStorage.removeItem("login_role_" + userEmail);

          if (docSnap.exists()) {
            const userData = docSnap.data();

            // Clean up any leftover/corrupted admin role in Firestore asynchronously (do not block UI)
            if (!isSystemAdmin && (userData.role === "admin" || userData.role === "secretaria")) {
              updateDoc(doc(db, "users", firebaseUser.uid), { role: "student" }).catch((e) => {
                console.error("Failed to reset invalid admin role:", e);
              });
            }

            const isPermanentAdmin = isPermanentAdminModeEmail(userEmail);
            if (
              isSystemAdmin &&
              (userData.role !== "admin" ||
                (isPermanentAdmin &&
                  (userData.isEnrolled === false ||
                    userData.enrollmentStatus === "Não Matriculado" ||
                    userData.monthlyPaymentStatus === "not_enrolled")))
            ) {
              updateDoc(doc(db, "users", firebaseUser.uid), {
                role: "admin",
                isEnrolled: true,
                enrollmentStatus: "Ativa",
                monthlyPaymentStatus: "paid",
              }).catch((e) => {
                console.error("Auto-promotion failed:", e);
              });
            }

            // Determine permanent DB role (non-whitelisted emails can NEVER be admin)
            const dbRole = isSystemAdmin
              ? "admin"
              : userData.role === "teacher"
              ? "teacher"
              : "student";

            // Respect explicit login mode ("Sou Aluno" or "Sou Insanos / Lokas MC" gives student-level role)
            // Except imo.institutomusical@gmail.com, which always operates as full IMO Admin.
            let finalRole = dbRole;
            if (isPermanentAdmin) {
              finalRole = "admin";
            } else if (sessionMode === "student" || sessionMode === "insanos") {
              finalRole = "student";
            } else if (sessionMode === "teacher" && (dbRole === "teacher" || isSystemAdmin)) {
              finalRole = "teacher";
            } else if (sessionMode === "admin" && isSystemAdmin) {
              finalRole = "admin";
            }

            if (userData.name) {
              localStorage.setItem("login_name_" + userEmail, userData.name);
            }

            const savedFallbackName = getSavedUserName(userEmail);
            const resolvedBackfillName =
              (userData.name || "").trim() ||
              (firebaseUser.displayName || "").trim() ||
              savedFallbackName ||
              "";
            const backfillPayload: Record<string, any> = {};
            if (!userData.uid && firebaseUser.uid) {
              backfillPayload.uid = firebaseUser.uid;
            }
            if (!(userData.email || "").trim() && userEmail) {
              backfillPayload.email = userEmail;
            }
            if (!(userData.name || "").trim() && resolvedBackfillName) {
              backfillPayload.name = resolvedBackfillName;
            }
            if (Object.keys(backfillPayload).length > 0) {
              updateDoc(doc(db, "users", firebaseUser.uid), backfillPayload).catch((err) => {
                console.warn("Profile field backfill skipped:", err);
              });
            }

            const resolvedUser = {
              ...userData,
              uid: firebaseUser.uid,
              email: firebaseUser.email || "",
              name:
                userData.name ||
                (isSystemAdmin
                  ? userEmail.includes("ronan")
                    ? "Professor Ronan"
                    : "Administrador IMO"
                  : isEnglishAdminEmail(userEmail)
                  ? "Teacher Milenne"
                  : getSavedUserName(userEmail) || "Aluno"),
              role: finalRole,
              purchasedBooks: userData.purchasedBooks || [],
              monthlyPaymentStatus: userData.monthlyPaymentStatus,
            };

            if (finalRole === "admin" && isSystemAdmin) {
              saveOfflineAdminSnapshot(resolvedUser);
            } else {
              clearOfflineAdminSnapshot();
            }

            setUser(resolvedUser);
            setLoading(false);
          } else {
            // Document does not exist in local cache yet: trigger reliable server-verified auto-creation
            // (Recovers Google Redirect signups, interrupted signups, and existing Auth-only users)
            const triggerAutoProvision = async () => {
              if (typeof navigator !== "undefined" && navigator.onLine) {
                await ensureAuthenticatedUserProfile(firebaseUser, sessionMode);
              }
            };

            if (isSystemAdmin) {
              setDoc(doc(db, "users", firebaseUser.uid), {
                uid: firebaseUser.uid,
                email: firebaseUser.email || "",
                name:
                  firebaseUser.displayName ||
                  (userEmail.includes("ronan") ? "Professor Ronan" : "Administrador IMO"),
                role: "admin",
                isEnrolled: true,
                enrollmentStatus: "Ativa",
                purchasedBooks: [],
                monthlyPaymentStatus: "paid",
                createdAt: serverTimestamp(),
              }).catch((e) => {
                console.error("Failed to create admin profile in Firestore:", e);
              });
            } else {
              void triggerAutoProvision();
            }

            let finalRole = isSystemAdmin ? "admin" : "student";
            if (!isPermanentAdminModeEmail(userEmail)) {
              if (sessionMode === "student" || sessionMode === "insanos") {
                finalRole = "student";
              } else if (sessionMode === "teacher" && isSystemAdmin) {
                finalRole = "teacher";
              }
            }

            const fallbackName =
              firebaseUser.displayName ||
              getSavedUserName(userEmail) ||
              (isSystemAdmin
                ? userEmail.includes("ronan")
                  ? "Professor Ronan"
                  : "Administrador IMO"
                : isEnglishAdminEmail(userEmail)
                ? "Teacher Milenne"
                : "Aluno");

            const resolvedUser = {
              uid: firebaseUser.uid,
              email: firebaseUser.email || "",
              name: fallbackName,
              role: finalRole,
              isEnrolled: isSystemAdmin,
              enrollmentStatus: isSystemAdmin ? "Ativa" : "Não Matriculado",
              monthlyPaymentStatus: isSystemAdmin ? "paid" : "not_enrolled",
              purchasedBooks: [],
            };

            if (finalRole === "admin" && isSystemAdmin) {
              saveOfflineAdminSnapshot(resolvedUser);
            } else {
              clearOfflineAdminSnapshot();
            }

            setUser(resolvedUser);
            setLoading(false);
          }
        }, (error) => {
          console.error("Firestore snapshot error, loading fallback session info:", error);

          const userEmail = normalizeEmail(firebaseUser.email);
          const isSystemAdmin = isSystemAdminEmail(userEmail);
          const sessionMode = getSessionLoginMode(userEmail);

          let detectedRole = "student";
          if (isSystemAdmin) {
            if (isPermanentAdminModeEmail(userEmail)) detectedRole = "admin";
            else if (sessionMode === "student" || sessionMode === "insanos") detectedRole = "student";
            else if (sessionMode === "teacher") detectedRole = "teacher";
            else detectedRole = "admin";
          }

          const detectedName =
            getSavedUserName(userEmail) || firebaseUser.displayName || "Usuário IMO";

          const fallbackUser = {
            uid: firebaseUser.uid,
            email: firebaseUser.email || "",
            name: detectedName,
            role: detectedRole,
            isEnrolled: isSystemAdmin,
            enrollmentStatus: isSystemAdmin ? "Ativa" : "Não Matriculado",
            purchasedBooks: [],
            monthlyPaymentStatus: isSystemAdmin ? "paid" : "not_enrolled",
          };

          if (detectedRole === "admin" && isSystemAdmin) {
            saveOfflineAdminSnapshot(fallbackUser);
          } else {
            clearOfflineAdminSnapshot();
          }

          setUser(fallbackUser);
          setLoading(false);
        });
      } else {
        if (unsubscribeSnapshot) unsubscribeSnapshot();
        if (typeof navigator !== "undefined" && !navigator.onLine) {
          const offlineAdmin = getOfflineAdminSnapshot();
          if (offlineAdmin) {
            setUser(offlineAdmin);
            setLoading(false);
            return;
          }
        } else {
          clearOfflineAdminSnapshot();
        }
        setUser(null);
        setLoading(false);
      }
    });

    return () => {
      cancelled = true;
      isMounted = false;
      if (offlineFallbackTimer !== null) {
        window.clearTimeout(offlineFallbackTimer);
      }
      unsubscribeAuth();
      if (unsubscribeSnapshot) unsubscribeSnapshot();
    };
  }, []);

  const handleLogout = async () => {
    try {
      clearOfflineAdminSnapshot();
      clearSessionLoginMode(user?.email);
      await auth.signOut();
      setUser(null);
    } catch (error) {
      console.error("Logout error:", error);
      setUser(null);
    }
  };

  if (tvReceiverState.active) {
    return (
      <>
        <TvCastReceiverScreen
          initialCode={tvReceiverState.initialCode}
          onExit={handleExitTvReceiver}
        />
        <Toaster position="top-center" richColors />
      </>
    );
  }

  if (loading) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-zinc-950">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-zinc-700 border-t-zinc-200" />
      </div>
    );
  }

  const isVerifiedAdminUser = Boolean(
    user &&
    user.role === "admin" &&
    isSystemAdminEmail(user.email)
  );

  // Strict Offline Access Gate: ONLY verified IMO Admins can operate offline.
  if (!isOnline && !isVerifiedAdminUser) {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-100 flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-3xl border border-zinc-800 bg-zinc-900/90 p-7 text-center shadow-2xl space-y-5">
          <div className="mx-auto h-14 w-14 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400">
            <WifiOff className="h-7 w-7" />
          </div>
          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-zinc-800 border border-zinc-700 text-[11px] font-bold uppercase tracking-wider text-zinc-300">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
              <span>Acesso Offline Restrito</span>
            </div>
            <h1 className="text-xl font-black text-white">
              Sem conexão com a internet
            </h1>
            <p className="text-sm text-zinc-400 leading-relaxed">
              O acesso offline ao aplicativo IMO é exclusivo para os administradores autorizados. Alunos e professores precisam estar conectados à internet para acessar o portal.
            </p>
          </div>
          <div className="flex flex-col gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-sm py-3 px-4 transition-colors cursor-pointer"
            >
              <RefreshCw className="h-4 w-4" />
              <span>Tentar Reconectar</span>
            </button>
            {user && (
              <button
                type="button"
                onClick={handleLogout}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-semibold text-sm py-2.5 px-4 transition-colors cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
                <span>Sair da Conta</span>
              </button>
            )}
          </div>
        </div>
        <Toaster position="top-center" richColors />
      </div>
    );
  }

  return (
    <div className="relative min-h-screen bg-zinc-950 text-zinc-100 font-sans selection:bg-zinc-700 selection:text-zinc-100 overflow-x-hidden pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)] pl-[env(safe-area-inset-left,0px)] pr-[env(safe-area-inset-right,0px)]">
      {!isOnline && isVerifiedAdminUser && <OfflineIndicator isOffline={true} />}
      <div className="relative z-10">
        <AnimatePresence mode="wait">
        {!user ? (
          <motion.div
            key="auth"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            transition={{ duration: 0.4, ease: "easeOut" }}
          >
            <Auth onOpenTvMode={() => setTvReceiverState({ active: true, initialCode: null })} />
          </motion.div>
        ) : (
          <motion.div
            key="dashboard"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.5 }}
          >
            <Dashboard
              user={user}
              onLogout={handleLogout}
              onOpenTvMode={() => setTvReceiverState({ active: true, initialCode: null })}
            />
          </motion.div>
        )}
      </AnimatePresence>
      <Toaster position="top-center" richColors />
      </div>
    </div>
  );
}

