import React, { useState, useEffect } from "react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "./ui/card";
import { Label } from "./ui/label";
import { toast } from "sonner";
import { Music, Loader2, Send, GraduationCap, Briefcase, HelpCircle, User, CheckCircle, Shield, Eye, EyeOff, AlertTriangle, ExternalLink, Award, HeartHandshake, LogIn, Tv } from "lucide-react";
import { OngImoPortal } from "./OngImoPortal";
import { auth, db } from "../lib/firebase";
import { signInWithEmailAndPassword, createUserWithEmailAndPassword, updateProfile, GoogleAuthProvider, signInWithPopup, signInWithRedirect, sendPasswordResetEmail } from "firebase/auth";
import { doc, setDoc } from "firebase/firestore";
import {
  isEnglishAdminEmail,
  isPermanentAdminModeEmail,
  isSystemAdminEmail,
  normalizeEmail,
  setPendingRedirectRole,
  setSessionLoginMode,
  consumePendingRedirectRole,
  type SessionLoginMode,
} from "../lib/adminAccess";
import {
  INSANOS_MEMBER_GROUPS,
  type InsanosMemberGroup,
} from "../lib/insanosAccess";
import { MultiCoursePicker } from "./MultiCoursePicker";
import {
  WORKSPACE_COURSE_PRESETS,
  sanitizeCoursesList,
} from "../lib/studentCourses";
import {
  checkIsTeacherOrAdminByEmail,
  consumeInitialRedirectResult,
  findPreRegisteredTeacher,
  resolveAndActivateUserRole,
  savePendingSignupName,
  setAuthFlowBusy,
} from "../lib/userProfileSync";

export { isSystemAdminEmail };

export function Auth({ onOpenTvMode }: { onOpenTvMode?: () => void }) {
  const [entryTab, setEntryTab] = useState<"login" | "ong">("login");
  const [isLogin, setIsLogin] = useState(true);
  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [name, setName] = useState("");
  const [authError, setAuthError] = useState<{ message: string; showOpenNewTab?: boolean } | null>(null);
  const [newTabReadyBanner, setNewTabReadyBanner] = useState(false);
  
  const isInIframe = typeof window !== "undefined" && (() => {
    try {
      return window.self !== window.top;
    } catch {
      return true;
    }
  })();

  // Login/Signup Role (Defaults to student)
  const [loginRole, setLoginRole] = useState<SessionLoginMode>("student");

  // Extra fields when registering via "Sou Insanos / Lokas MC"
  const [insanosGroup, setInsanosGroup] = useState<InsanosMemberGroup>("Insanos MC");
  const [insanosDivision, setInsanosDivision] = useState("");
  const [insanosTitularName, setInsanosTitularName] = useState("");
  const [insanosPhone, setInsanosPhone] = useState("");
  const [insanosCourses, setInsanosCourses] = useState<string[]>(["Guitarra"]);
  const [insanosModality, setInsanosModality] = useState<"Online" | "Presencial">("Online");
  const [insanosIsInclusive, setInsanosIsInclusive] = useState(false);

  // Handle Google Redirect Auth completion (and optional ?google_redirect=1 trigger outside iframe)
  useEffect(() => {
    let active = true;
    const initRedirectAuth = async () => {
      try {
        const params = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
        const paramRole = params?.get("role");
        const validParamRole: SessionLoginMode | null =
          paramRole === "student" || paramRole === "teacher" || paramRole === "admin" || paramRole === "insanos"
            ? paramRole
            : null;

        if (validParamRole) {
          setLoginRole(validParamRole);
        }

        const result = await consumeInitialRedirectResult();
        if (!active) return;
        if (result?.user) {
          setLoading(true);
          setAuthFlowBusy(true);
          try {
            const user = result.user;
            const cleanEmail = normalizeEmail(user.email);
            const selectedRole = validParamRole || consumePendingRedirectRole();
            const resolvedRole = await resolveAndActivateUserRole(user, cleanEmail, selectedRole, undefined, {
              insanosGroup,
              insanosDivision,
              insanosTitularName,
              insanosPhone,
              insanosCourses,
              insanosModality,
              insanosIsInclusive,
            });
            toast.success(
              isEnglishAdminEmail(cleanEmail)
                ? "Acesso exclusivo às Aulas de Inglês iniciado. Bem-vinda, Teacher Milenne!"
                : resolvedRole === "admin"
                ? "Acesso de Administrador iniciado. Bem-vindo!"
                : resolvedRole === "teacher"
                ? "Acesso de Professor iniciado. Seja bem-vindo!"
                : resolvedRole === "insanos"
                ? "Acesso Insanos MC / Lokas MC conectado!"
                : "Acesso de Aluno iniciado. Bem-vindo!"
            );
            return;
          } finally {
            setAuthFlowBusy(false);
          }
        }

        if (!isInIframe && typeof window !== "undefined" && params) {
          if (params.get("newtab") === "1") {
            setNewTabReadyBanner(true);
            params.delete("newtab");
            params.delete("role");
            const cleanSearch = params.toString();
            const newUrl = window.location.pathname + (cleanSearch ? `?${cleanSearch}` : "");
            window.history.replaceState({}, "", newUrl);
          } else if (params.get("google_redirect") === "1") {
            const redirectRole = validParamRole || "student";
            setPendingRedirectRole(redirectRole);
            params.delete("google_redirect");
            params.delete("role");
            const cleanSearch = params.toString();
            const newUrl = window.location.pathname + (cleanSearch ? `?${cleanSearch}` : "");
            window.history.replaceState({}, "", newUrl);
            setLoading(true);
            const provider = new GoogleAuthProvider();
            provider.setCustomParameters({ prompt: "select_account" });
            await signInWithRedirect(auth, provider);
          }
        }
      } catch (err: any) {
        if (!active) return;
        console.error("Google Redirect Auth error:", err);
        const currentDomain = typeof window !== "undefined" ? window.location.hostname : "";
        let message = err?.message || `Erro no login com Google (${err?.code || "erro"}). Tente novamente.`;
        if (err?.code === "auth/unauthorized-domain") {
          message = `Domínio '${currentDomain}' não autorizado no Firebase Authentication (Domínios Autorizados).`;
        }
        setAuthError({ message, showOpenNewTab: isInIframe && err?.code !== "auth/role-denied" });
        toast.error(message, { duration: 10000 });
      } finally {
        if (active) setLoading(false);
      }
    };
    initRedirectAuth();
    return () => {
      active = false;
    };
  }, []);

  const resolveAuthProfile = (
    user: any,
    cleanEmail: string,
    selectedRole: SessionLoginMode,
    nameOverride?: string
  ) =>
    resolveAndActivateUserRole(user, cleanEmail, selectedRole, nameOverride, {
      insanosGroup,
      insanosDivision,
      insanosTitularName,
      insanosPhone,
      insanosCourses,
      insanosModality,
      insanosIsInclusive,
    });

  // Teacher Application Form states
  const [applicantName, setApplicantName] = useState("");
  const [applicantEmail, setApplicantEmail] = useState("");
  const [applicantPhone, setApplicantPhone] = useState("");
  const [applicantInstrument, setApplicantInstrument] = useState("Violão");
  const [applicantInstrumentsTaught, setApplicantInstrumentsTaught] = useState("");
  const [applicantExperience, setApplicantExperience] = useState("");
  const [applicantCurriculum, setApplicantCurriculum] = useState("");
  const [isSubmittingApp, setIsSubmittingApp] = useState(false);
  const [appSubmittedSuccessfully, setAppSubmittedSuccessfully] = useState(false);

  const handleForgotPassword = async () => {
    if (!email) {
      toast.error("Por favor, digite seu e-mail no campo 'E-mail' primeiro.");
      return;
    }
    const cleanEmail = email.trim().toLowerCase();
    try {
      // We do not block. We try to send the recovery email first if they exist in Auth.
      await sendPasswordResetEmail(auth, cleanEmail);
      
      // If we succeed, check if they are currently pre-registered to customize the helper message.
      const preRegistered = await findPreRegisteredTeacher(cleanEmail);
      if (preRegistered) {
        toast.success("E-mail de ativação e redefinição de senha enviado! Abra seu e-mail, siga as instruções para definir sua senha de Professor e depois entre em 'Fazer Login', selecione 'Sou Professor' e acesse sua conta normalmente!", { duration: 15000 });
      } else {
        toast.success("E-mail de redefinição de senha enviado! Verifique sua caixa de entrada.");
      }
    } catch (err: any) {
      console.error("Forgot password error:", err);
      const preRegistered = await findPreRegisteredTeacher(cleanEmail);
      
      if (err.code === "auth/user-not-found" || err.message?.includes("user-not-found")) {
        if (isSystemAdminEmail(cleanEmail) || isEnglishAdminEmail(cleanEmail)) {
          const msg = "Este e-mail de Administrador ainda não possui uma senha definida. Clique em 'Ativar Senha ADM' abaixo para criar sua senha agora, ou entre clicando no botão GOOGLE.";
          setAuthError({ message: msg, showOpenNewTab: isInIframe });
          toast.error(msg, { duration: 10000 });
        } else if (preRegistered) {
          toast.error("Sua conta de Professor foi pré-cadastrada pela administração, mas ainda não foi ativada e você não possui cadastro neste e-mail no Authentication. Por favor, clique na aba 'Cadastre-se' para criar sua primeira senha.", { duration: 12000 });
        } else {
          toast.error("Este e-mail não foi encontrado no nosso sistema de usuários. Caso seja novo por aqui, sinta-se à vontade para se registrar na aba 'Cadastre-se'.");
        }
      } else {
        toast.error("Erro ao enviar e-mail: " + (err.message || err.code));
      }
    }
  };

  const handleGoogleLogin = async () => {
    setLoading(true);
    setAuthError(null);
    setAuthFlowBusy(true);
    const selectedRole = loginRole;
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      const result = await signInWithPopup(auth, provider);
      const user = result.user;
      const cleanEmail = normalizeEmail(user.email);

      const resolvedRole = await resolveAuthProfile(user, cleanEmail, selectedRole);

      toast.success(
        isEnglishAdminEmail(cleanEmail)
          ? "Acesso exclusivo às Aulas de Inglês iniciado. Bem-vinda, Teacher Milenne!"
          : resolvedRole === "admin"
          ? "Acesso de Administrador iniciado. Bem-vindo!"
          : resolvedRole === "teacher"
          ? "Acesso de Professor iniciado. Seja bem-vindo!"
          : resolvedRole === "insanos"
          ? "Acesso Insanos MC / Lokas MC conectado!"
          : "Acesso de Aluno iniciado. Bem-vindo!"
      );
    } catch (err: any) {
      console.error("Google Auth error:", err);
      let errorMessage = err.message || "";
      let showOpenNewTab = isInIframe && err?.code !== "auth/role-denied";
      const currentDomain = window.location.hostname;

      // If running outside an iframe and popup was blocked, automatically switch to popup-free redirect
      if (!isInIframe && (err.code === "auth/popup-blocked" || errorMessage.includes("popup-blocked"))) {
        try {
          setPendingRedirectRole(selectedRole);
          const redirectProvider = new GoogleAuthProvider();
          redirectProvider.setCustomParameters({ prompt: 'select_account' });
          await signInWithRedirect(auth, redirectProvider);
          return;
        } catch (redirectErr: any) {
          console.error("Google redirect fallback error:", redirectErr);
        }
      }

      if (err?.code === "auth/role-denied") {
        errorMessage = err.message;
        showOpenNewTab = false;
      } else if (err.code === "auth/popup-blocked" || errorMessage.includes("popup-blocked")) {
        errorMessage = "O navegador bloqueou o pop-up do Google dentro da pré-visualização. Clique em 'Abrir em Nova Aba (Sem Pop-up)' abaixo para entrar com seu Google na hora, sem precisar mexer nas permissões de pop-up.";
        showOpenNewTab = true;
      } else if (err.code === "auth/unauthorized-domain" || errorMessage.includes("unauthorized-domain") || errorMessage.includes("unauthorized_client")) {
        errorMessage = `Domínio '${currentDomain}' não autorizado no Firebase Authentication. Adicione '${currentDomain}' em Authentication -> Settings -> Authorized domains no Console Firebase, ou entre com E-mail e Senha.`;
        showOpenNewTab = true;
      } else if (err.code === "auth/operation-not-allowed" || errorMessage.includes("operation-not-allowed")) {
        errorMessage = "O login com Google não está ativo no Console Firebase. Ative o provedor Google em Authentication -> Sign-in Method ou acesse com E-mail e Senha.";
      } else if (err.code === "auth/popup-closed-by-user" || err.code === "auth/cancelled-popup-request") {
        errorMessage = isInIframe
          ? "A janela do Google foi fechada antes de concluir. Se o navegador estiver bloqueando dentro da pré-visualização, clique em 'Abrir em Nova Aba (Sem Pop-up)' abaixo."
          : "A janela de login com Google foi fechada antes da conclusão do login.";
      } else if (err.code === "auth/network-request-failed" || errorMessage.includes("network-request-failed") || err.code === "auth/internal-error") {
        errorMessage = "A pré-visualização bloqueou a janela do Google ou a conexão com o Firebase. Clique em 'Abrir em Nova Aba (Sem Pop-up)' abaixo para fazer login sem restrições.";
        showOpenNewTab = true;
      } else if (errorMessage.includes("permission-denied") || errorMessage.includes("Missing or insufficient permissions")) {
        errorMessage = "Erro de permissão no banco de dados ao carregar sua conta.";
      } else {
        errorMessage = `Erro ao entrar com Google (${err.code || "desconhecido"}): ${err.message || "Tente novamente."}`;
      }

      setAuthError({ message: errorMessage, showOpenNewTab });
      toast.error(errorMessage, { duration: 10000 });
    } finally {
      setAuthFlowBusy(false);
      setLoading(false);
    }
  };

  const handleGoogleRedirectLogin = async () => {
    setLoading(true);
    setAuthError(null);
    try {
      setPendingRedirectRole(loginRole);
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      await signInWithRedirect(auth, provider);
    } catch (err: any) {
      console.error("Google Redirect error:", err);
      const msg = `Erro ao redirecionar para Google (${err?.code || "erro"}): ${err?.message || "Tente novamente."}`;
      setAuthError({ message: msg, showOpenNewTab: isInIframe });
      toast.error(msg);
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setAuthError(null);
    setAuthFlowBusy(true);

    const trimmedEmail = email.trim();
    const cleanEmail = normalizeEmail(trimmedEmail);
    const trimmedName = name.trim();
    const isSystemAdmin = isSystemAdminEmail(cleanEmail);
    const isEnglishAdmin = isEnglishAdminEmail(cleanEmail);
    const isAnyAdminEmail = isSystemAdmin || isEnglishAdmin;
    const selectedRole = loginRole;

    if (!isLogin && cleanEmail && trimmedName) {
      savePendingSignupName(cleanEmail, trimmedName);
    }

    try {
      if (isLogin) {
        // Block non-admin emails immediately before attempting Admin login
        if (selectedRole === "admin" && !isAnyAdminEmail) {
          const msg =
            "Acesso negado: este e-mail não está autorizado para entrar como Administrador. Para entrar como aluno ou professor, selecione a aba correspondente.";
          setAuthError({ message: msg });
          toast.error(msg, { duration: 8000 });
          return;
        }

        // Pre-set student/insanos mode before auth resolves so App never flashes elevated view
        // (Except imo.institutomusical@gmail.com, which always operates as IMO Admin.)
        if ((selectedRole === "student" || selectedRole === "insanos") && !isPermanentAdminModeEmail(cleanEmail)) {
          setSessionLoginMode(cleanEmail, selectedRole);
        }

        const userCredential = await signInWithEmailAndPassword(auth, trimmedEmail, password);
        const user = userCredential.user;
        const resolvedEmail = normalizeEmail(user.email) || cleanEmail;

        const resolvedRole = await resolveAuthProfile(user, resolvedEmail, selectedRole);

        toast.success(
          isEnglishAdminEmail(resolvedEmail)
            ? "Acesso exclusivo às Aulas de Inglês iniciado. Bem-vinda, Teacher Milenne!"
            : resolvedRole === "admin"
            ? "Acesso de Administrador iniciado. Bem-vindo!"
            : resolvedRole === "teacher"
            ? "Acesso de Professor iniciado. Seja bem-vindo!"
            : resolvedRole === "insanos"
            ? "Acesso Insanos MC / Lokas MC conectado!"
            : "Acesso de Aluno iniciado. Bem-vindo!"
        );
      } else {
        // Sign up / Activate account
        if (selectedRole === "admin") {
          if (!isAnyAdminEmail) {
            const msg = "Este e-mail não está autorizado para ativar uma conta de Administrador.";
            setAuthError({ message: msg });
            toast.error(msg);
            return;
          }

          let userCredential;
          try {
            userCredential = await createUserWithEmailAndPassword(auth, trimmedEmail, password);
          } catch (createErr: any) {
            if (createErr.code === "auth/email-already-in-use") {
              try {
                userCredential = await signInWithEmailAndPassword(auth, trimmedEmail, password);
              } catch {
                throw createErr;
              }
            } else {
              throw createErr;
            }
          }

          const user = userCredential.user;
          const finalName =
            trimmedName ||
            (isEnglishAdmin
              ? "Teacher Milenne"
              : cleanEmail.includes("ronan")
              ? "Professor Ronan"
              : "Administrador IMO");
          savePendingSignupName(cleanEmail, finalName);
          try {
            await updateProfile(user, { displayName: finalName });
          } catch (pErr) {
            console.warn("Could not update auth profile display name:", pErr);
          }

          await resolveAuthProfile(user, cleanEmail, "admin", finalName);
          toast.success(
            isEnglishAdmin
              ? "Acesso exclusivo de Administração das Aulas de Inglês ativado com sucesso!"
              : "Sua conta de Administrador foi ativada com sucesso!"
          );
        } else if (selectedRole === "teacher") {
          const preRegistered = await findPreRegisteredTeacher(cleanEmail);

          if (!preRegistered && !isSystemAdmin) {
            const msg = "Para segurança da escola, e-mails de Professor precisam ser cadastrados previamente pela administração. Se você é aluno, selecione 'Sou Aluno'.";
            setAuthError({ message: msg });
            toast.error(msg);
            return;
          }

          const teacherDocData = preRegistered?.doc?.data();

          let userCredential;
          try {
            userCredential = await createUserWithEmailAndPassword(auth, trimmedEmail, password);
          } catch (createErr: any) {
            if (createErr.code === "auth/email-already-in-use") {
              try {
                userCredential = await signInWithEmailAndPassword(auth, trimmedEmail, password);
              } catch {
                throw createErr;
              }
            } else {
              throw createErr;
            }
          }
          const user = userCredential.user;
          const finalName = trimmedName || teacherDocData?.name || "Professor";
          savePendingSignupName(cleanEmail, finalName);

          try {
            await updateProfile(user, { displayName: finalName });
          } catch (pErr) {
            console.warn("Could not update auth profile display name:", pErr);
          }

          await resolveAuthProfile(user, cleanEmail, "teacher", finalName);
          toast.success("Sua conta de Professor foi ativada com sucesso!");
        } else if (selectedRole === "insanos") {
          const isTeacherOrAdmin = await checkIsTeacherOrAdminByEmail(cleanEmail);
          if (isTeacherOrAdmin) {
            const msg = "Este e-mail já está cadastrado como Professor ou Administrador. Use a aba correspondente para entrar.";
            setAuthError({ message: msg });
            toast.error(msg);
            return;
          }
          if (!insanosPhone.trim()) {
            const msg = "Informe seu WhatsApp / Telefone para que o Prof. Ronan possa confirmar que você é membro do Insanos MC ou Lokas MC.";
            setAuthError({ message: msg });
            toast.error(msg);
            return;
          }
          if (sanitizeCoursesList(insanosCourses).length === 0) {
            const msg = "Selecione ao menos 1 curso/instrumento para prosseguir.";
            setAuthError({ message: msg });
            toast.error(msg);
            return;
          }

          const finalInsanosName = trimmedName || "Membro MC";
          savePendingSignupName(cleanEmail, finalInsanosName);
          setSessionLoginMode(cleanEmail, "insanos");
          const userCredential = await createUserWithEmailAndPassword(auth, trimmedEmail, password);
          const user = userCredential.user;

          await updateProfile(user, { displayName: finalInsanosName });

          await resolveAuthProfile(user, cleanEmail, "insanos", finalInsanosName);
          toast.success("Cadastro Insanos / Lokas MC criado! Aguardando desbloqueio do Prof. Ronan.");
        } else {
          // Student sign-up
          const isTeacherOrAdmin = await checkIsTeacherOrAdminByEmail(cleanEmail);
          if (isTeacherOrAdmin) {
            const msg = "Este e-mail já está cadastrado como Professor ou Administrador. Se já possui senha, mude para 'Fazer Login' (na aba 'Sou Aluno' para acessar como aluno ou na aba correspondente).";
            setAuthError({ message: msg });
            toast.error(msg);
            return;
          }

          const finalStudentName = trimmedName || (cleanEmail ? cleanEmail.split("@")[0] : "") || "Aluno";
          savePendingSignupName(cleanEmail, finalStudentName);
          setSessionLoginMode(cleanEmail, "student");
          const userCredential = await createUserWithEmailAndPassword(auth, trimmedEmail, password);
          const user = userCredential.user;

          try {
            await updateProfile(user, { displayName: finalStudentName });
          } catch (pErr) {
            console.warn("Could not update student display name:", pErr);
          }

          await resolveAuthProfile(user, cleanEmail, "student", finalStudentName);
          toast.success("Conta de Aluno criada com sucesso!");
        }
      }
    } catch (err: any) {
      console.error("Auth error:", err);
      let message = "Algo deu errado ao autenticar.";
      let showOpenNewTab = false;
      const errorMessage = err.message || "";
      if (err.code === "auth/user-not-found" || err.code === "auth/wrong-password" || err.code === "auth/invalid-credential") {
        if (isAnyAdminEmail) {
          message = "E-mail ou senha incorretos. Se você costuma entrar com o Gmail, clique no botão GOOGLE abaixo (ou em 'Abrir em Nova Aba'). Se ainda não criou uma senha para este e-mail, clique em 'Esqueceu a senha?' ou em 'Ativar Senha ADM' abaixo.";
          showOpenNewTab = isInIframe;
        } else {
          message = "E-mail ou senha incorretos.";
        }
      } else if (err.code === "auth/email-already-in-use") {
        if (loginRole === "admin" || isAnyAdminEmail) {
          message = "Este e-mail de Administrador já existe (provavelmente vinculado ao Google). Clique em 'Fazer Login' e entre com o botão GOOGLE, ou clique em 'Esqueceu a senha?' para definir uma senha de acesso.";
          showOpenNewTab = isInIframe;
        } else if (loginRole === "teacher") {
          message = "Este e-mail já possui uma conta ativa. Mude para 'Fazer Login', marque 'Sou Professor' e entre com sua senha ou clique em 'Esqueceu a senha?'.";
        } else {
          message = "Este e-mail já está em uso. Clique em 'Fazer Login' ou use 'Esqueceu a senha?'.";
        }
      } else if (err.code === "auth/weak-password") {
        message = "A senha deve ter pelo menos 6 caracteres.";
      } else if (err.code === "auth/invalid-email") {
        message = "O formato do e-mail digitado é inválido.";
      } else if (err.code === "auth/operation-not-allowed") {
        message = "O login por e-mail/senha não está ativado no Console do Firebase. Utilize o botão GOOGLE abaixo.";
        showOpenNewTab = isInIframe;
      } else if (err.code === "auth/network-request-failed" || errorMessage.includes("network-request-failed")) {
        message = "Falha de conexão com o Firebase na pré-visualização. Clique em 'Abrir em Nova Aba' abaixo para evitar bloqueios de segurança do navegador.";
        showOpenNewTab = true;
      } else {
        message = err.message || "Erro desconhecido ao entrar.";
      }
      setAuthError({ message, showOpenNewTab });
      toast.error(message, { duration: 10000 });
    } finally {
      setAuthFlowBusy(false);
      setLoading(false);
    }
  };

  const handleApplyTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!applicantName.trim() || !applicantEmail.trim() || !applicantPhone.trim()) {
      toast.error("Por favor, preencha os campos obrigatórios (Nome, E-mail e WhatsApp).");
      return;
    }

    setIsSubmittingApp(true);
    try {
      const id = "apply_" + Date.now();
      await setDoc(doc(db, "teacher_applications", id), {
        id,
        name: applicantName.trim(),
        email: applicantEmail.trim().toLowerCase(),
        phone: applicantPhone.trim(),
        instrument: applicantInstrument,
        instrumentsTaught: applicantInstrumentsTaught.trim(),
        experience: applicantExperience.trim(),
        curriculum: applicantCurriculum.trim(),
        status: "pending",
        createdAt: new Date().toISOString()
      });

      setAppSubmittedSuccessfully(true);
      toast.success("Dados enviados com sucesso! Nosso time está ansioso para ver seu perfil.");
    } catch (error: any) {
      console.error("Erro ao gravar candidatura:", error);
      toast.error("Erro ao enviar currículo. Detalhes: " + error.message);
    } finally {
      setIsSubmittingApp(false);
    }
  };

  return (
    <div className="flex flex-col min-h-screen items-center justify-start sm:justify-center p-4 sm:p-8 bg-[#010B1A] font-sans gap-6">
      <div className="w-full max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3 bg-[#010C1C]/90 border border-white/10 rounded-2xl p-2 shadow-xl backdrop-blur-xl">
        <div className="flex items-center gap-2.5 px-2">
          <div className="h-9 w-9 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400">
            <Music className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-black uppercase tracking-wider text-white leading-none">
              Instituto Musical Online
            </p>
            <p className="text-[11px] text-zinc-400 mt-0.5">
              Portal Educacional &amp; Ação Social ONG IMO
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setEntryTab("login")}
            className={`px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-2 cursor-pointer ${
              entryTab === "login"
                ? "bg-[#9D00FF] text-white shadow-md"
                : "text-zinc-300 hover:text-white hover:bg-white/5"
            }`}
          >
            <LogIn className="h-4 w-4" />
            <span>Entrar / Cadastrar</span>
          </button>

          <button
            type="button"
            onClick={() => setEntryTab("ong")}
            className={`px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-2 cursor-pointer ${
              entryTab === "ong"
                ? "bg-emerald-500 text-zinc-950 shadow-md"
                : "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/25"
            }`}
          >
            <HeartHandshake className="h-4 w-4" />
            <span>ONG IMO • Doações &amp; 30% OFF</span>
          </button>

          {onOpenTvMode && (
            <button
              type="button"
              onClick={onOpenTvMode}
              title="Abrir modo receptor para Smart TV (conectar via código de 6 dígitos)"
              className="px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-2 cursor-pointer bg-amber-500/15 text-amber-300 border border-amber-500/35 hover:bg-amber-500 hover:text-zinc-950"
            >
              <Tv className="h-4 w-4" />
              <span>Modo TV</span>
            </button>
          )}
        </div>
      </div>

      {entryTab === "ong" ? (
        <div className="w-full max-w-6xl mx-auto">
          <OngImoPortal onBack={() => setEntryTab("login")} />
        </div>
      ) : (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 max-w-6xl w-full items-stretch my-auto">
        
        {/* Column 1: Teacher Recruiting (Recrutamento de Professores) - Order 2 on mobile */}
        <div className="order-2 lg:order-1 lg:col-span-5 flex flex-col justify-center">
          <Card className="border-white/5 bg-[#010c1c]/90 backdrop-blur-3xl shadow-xl ring-1 ring-white/10 h-full flex flex-col justify-between overflow-hidden relative">
            <div className="absolute top-0 right-0 w-32 h-32 bg-amber-500/5 rounded-full blur-2xl pointer-events-none" />
            <div className="absolute bottom-0 left-0 w-32 h-32 bg-[#9D00FF]/5 rounded-full blur-2xl pointer-events-none" />
            
            <CardHeader className="space-y-3 pb-3 relative z-10">
              <div className="flex items-center gap-1.5 self-start">
                <span className="text-[10px] font-black uppercase tracking-widest text-amber-400 bg-amber-400/15 border border-amber-400/25 px-2.5 py-1 rounded-full">
                  Faça Parte do IMO
                </span>
                <span className="text-[10px] font-black uppercase tracking-widest text-[#9D00FF] bg-[#9D00FF]/15 border border-[#9D00FF]/25 px-2.5 py-1 rounded-full">
                  Carreiras
                </span>
              </div>
              <CardTitle className="text-white text-xl sm:text-2xl font-black uppercase tracking-normal leading-tight font-sans">
                QUER SER PROFESSOR NA IMO?
              </CardTitle>
              <CardDescription className="text-zinc-300 text-xs sm:text-sm font-semibold leading-relaxed">
                Envie seus dados e currículo que nossa equipe pedagógica analisará e entrará em contato o mais breve possível.
              </CardDescription>
            </CardHeader>

            <CardContent className="flex-1 relative z-10">
              {appSubmittedSuccessfully ? (
                <div className="h-full flex flex-col items-center justify-center text-center p-6 space-y-4 animate-in fade-in-50 zoom-in-95 duration-300">
                  <div className="h-16 w-16 bg-emerald-500/10 text-emerald-400 border border-emerald-400/20 rounded-full flex items-center justify-center">
                    <CheckCircle className="h-8 w-8" />
                  </div>
                  <div className="space-y-1">
                    <h4 className="text-white font-black text-base uppercase">Inscrição Enviada!</h4>
                    <p className="text-zinc-400 text-xs leading-relaxed max-w-xs">
                      Gravação concluída com sucesso. Analisaremos sua experiência e instrumentos e retornaremos o mais breve possível no e-mail informado.
                    </p>
                  </div>
                  <Button 
                    onClick={() => {
                      setAppSubmittedSuccessfully(false);
                      setApplicantName("");
                      setApplicantEmail("");
                      setApplicantPhone("");
                      setApplicantExperience("");
                      setApplicantCurriculum("");
                    }}
                    variant="outline"
                    className="border-white/10 hover:border-white/20 text-white bg-white/5 font-bold text-xs px-5 h-9 rounded-lg"
                  >
                    Enviar Outro Currículo
                  </Button>
                </div>
              ) : (
                <form onSubmit={handleApplyTeacher} className="space-y-3 font-sans">
                  {/* Name field */}
                  <div className="space-y-1">
                    <Label htmlFor="applicantName" className="text-zinc-400 text-[10px] font-black uppercase tracking-wider">Nome Completo *</Label>
                    <Input
                      id="applicantName"
                      placeholder="Ex: Seu nome e sobrenome"
                      value={applicantName}
                      onChange={(e) => setApplicantName(e.target.value)}
                      className="border-white/10 bg-white/5 text-white placeholder:text-zinc-500 focus:ring-[#9D00FF] focus:border-[#9D00FF] h-9 text-xs"
                      required
                    />
                  </div>

                  {/* Email field */}
                  <div className="space-y-1">
                    <Label htmlFor="applicantEmail" className="text-zinc-400 text-[10px] font-black uppercase tracking-wider">E-mail Cadastrado ou de Contato *</Label>
                    <Input
                      id="applicantEmail"
                      type="email"
                      placeholder="nome@exemplo.com"
                      value={applicantEmail}
                      onChange={(e) => setApplicantEmail(e.target.value)}
                      className="border-white/10 bg-white/5 text-white placeholder:text-zinc-500 focus:ring-[#9D00FF] focus:border-[#9D00FF] h-9 text-xs"
                      required
                    />
                  </div>

                  {/* Row: Phone and Instrument */}
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label htmlFor="applicantPhone" className="text-zinc-400 text-[10px] font-black uppercase tracking-wider">WhatsApp *</Label>
                      <Input
                        id="applicantPhone"
                        placeholder="(00) 00000-0000"
                        value={applicantPhone}
                        onChange={(e) => setApplicantPhone(e.target.value)}
                        className="border-white/10 bg-white/5 text-white placeholder:text-zinc-500 focus:ring-[#9D00FF] h-9 text-xs"
                        required
                      />
                    </div>

                    <div className="space-y-1">
                      <Label htmlFor="applicantInstrument" className="text-zinc-400 text-[10px] font-black uppercase tracking-wider">Especialidade Principal</Label>
                      <select
                        id="applicantInstrument"
                        value={applicantInstrument}
                        onChange={(e) => setApplicantInstrument(e.target.value)}
                        className="w-full bg-[#010B1A] border border-white/10 text-white rounded-md h-9 px-2 text-[11px] font-black uppercase outline-none focus:ring-[#9D00FF] focus:border-[#9D00FF]"
                      >
                        <option value="Violão">Violão</option>
                        <option value="Guitarra">Guitarra</option>
                        <option value="Musicalização Infantil">Musicalização Infantil</option>
                        <option value="Teclado">Teclado</option>
                        <option value="Teoria Musical">Teoria Musical</option>
                        <option value="Multi-instrumentista">Multi-instrumentista</option>
                      </select>
                    </div>
                  </div>

                  {/* Instruments Taught list / "aba" para colocar instrumentos que leciona */}
                  <div className="space-y-1 bg-white/5 border border-white/5 p-3 rounded-xl">
                    <Label htmlFor="applicantInstrumentsTaught" className="text-amber-400 text-[10px] font-black uppercase tracking-wider block mb-0.5">
                      Instrumentos que Leciona *
                    </Label>
                    <textarea
                      id="applicantInstrumentsTaught"
                      placeholder="Liste todos os instrumentos que você domina e pode ministrar aulas (Ex: Teclado, Violão, Flauta...)"
                      value={applicantInstrumentsTaught}
                      onChange={(e) => setApplicantInstrumentsTaught(e.target.value)}
                      className="w-full min-h-[45px] max-h-[80px] border border-white/10 bg-[#010C1C] text-white placeholder:text-zinc-500 rounded-md p-2 text-xs focus:ring-[#9D00FF] outline-none"
                      rows={2}
                      required
                    />
                  </div>

                  {/* Experience */}
                  <div className="space-y-1">
                    <Label htmlFor="applicantExperience" className="text-zinc-400 text-[10px] font-black uppercase tracking-wider">Mini-currículo / Tempo de Aula</Label>
                    <Input
                      id="applicantExperience"
                      placeholder="Ex: Formado em Música, 4 anos ensinando violão..."
                      value={applicantExperience}
                      onChange={(e) => setApplicantExperience(e.target.value)}
                      className="border-white/10 bg-white/5 text-white placeholder:text-zinc-500 focus:ring-[#9D00FF] h-9 text-xs"
                    />
                  </div>

                  {/* Resumo ou Link de Currículo */}
                  <div className="space-y-1">
                    <Label htmlFor="applicantCurriculum" className="text-zinc-400 text-[10px] font-black uppercase tracking-wider">Informações Adicionais ou link do Currículo (PDF/Drive)</Label>
                    <textarea
                      id="applicantCurriculum"
                      placeholder="Cole aqui links ou copie o texto completo de seu histórico/currículo..."
                      value={applicantCurriculum}
                      onChange={(e) => setApplicantCurriculum(e.target.value)}
                      className="w-full min-h-[50px] max-h-[100px] border border-white/10 bg-white/5 text-white placeholder:text-zinc-500 rounded-md p-2 text-xs focus:ring-[#9D00FF] outline-none"
                      rows={2}
                    />
                  </div>

                  <Button
                    type="submit"
                    className="w-full bg-amber-500 hover:bg-amber-600 text-[#010B1A] py-5 text-xs font-black uppercase rounded-lg shadow-md tracking-wider flex items-center justify-center gap-2"
                    disabled={isSubmittingApp}
                  >
                    {isSubmittingApp ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <>
                        <Send className="h-3.5 w-3.5" />
                        Quero me Candidatar
                      </>
                    )}
                  </Button>
                </form>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Column 2: Log-in / Sign-up form card with Aluno vs Professor toggle - Order 1 on mobile */}
        <div className="order-1 lg:order-2 lg:col-span-7 flex flex-col justify-center">
          <Card className="border-white/5 bg-[#010C1C]/90 backdrop-blur-3xl shadow-2xl ring-1 ring-white/10">
            <CardHeader className="flex flex-col items-center space-y-2 text-center pb-3">
              <div className="flex justify-center mb-2">
                <div className="rounded-full overflow-hidden h-20 w-20 sm:h-24 sm:w-24 bg-[#010B1A] ring-4 ring-white/5 flex items-center justify-center shrink-0">
                  <img 
                    src="https://i.ibb.co/WpdzQc0m/Untitled-design-1.jpg" 
                    alt="IMO Logo" 
                    className="h-full w-full object-cover"
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      (e.currentTarget as HTMLElement).style.display = 'none';
                    }}
                  />
                  <Music className="h-10 w-10 text-amber-400" />
                </div>
              </div>
              
              <CardDescription className="text-white font-black text-lg uppercase tracking-widest">
                Instituto Musical Online
              </CardDescription>

              {/* Aluno / Professor / Insanos MC / Administrador login selector widget */}
              <div className="w-full max-w-xl grid grid-cols-2 gap-2 bg-white/5 border border-white/10 p-2 rounded-xl mx-auto mt-3">
                <button
                  type="button"
                  onClick={() => {
                    setLoginRole("student");
                    setAuthError(null);
                  }}
                  className={`py-2.5 px-3 text-[10px] sm:text-xs font-black uppercase rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                    loginRole === "student"
                      ? "bg-[#9D00FF] text-white shadow"
                      : "text-zinc-300 hover:text-white hover:bg-white/5"
                  }`}
                >
                  <GraduationCap className="h-3.5 w-3.5 shrink-0" />
                  <span>Sou Aluno</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLoginRole("teacher");
                    setAuthError(null);
                  }}
                  className={`py-2.5 px-3 text-[10px] sm:text-xs font-black uppercase rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                    loginRole === "teacher"
                      ? "bg-[#9D00FF] text-white shadow"
                      : "text-zinc-300 hover:text-white hover:bg-white/5"
                  }`}
                >
                  <Briefcase className="h-3.5 w-3.5 shrink-0" />
                  <span>Sou Professor</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLoginRole("admin");
                    setAuthError(null);
                  }}
                  className={`py-2.5 px-3 text-[10px] sm:text-xs font-black uppercase rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                    loginRole === "admin"
                      ? "bg-[#9D00FF] text-white shadow"
                      : "text-zinc-300 hover:text-white hover:bg-white/5"
                  }`}
                >
                  <Shield className="h-3.5 w-3.5 shrink-0" />
                  <span>Sou ADM</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLoginRole("insanos");
                    setAuthError(null);
                  }}
                  className={`py-2.5 px-3 text-[10px] sm:text-xs font-black uppercase rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                    loginRole === "insanos"
                      ? "bg-zinc-100 text-zinc-950 shadow-md ring-2 ring-white/70"
                      : "bg-zinc-200/10 text-zinc-100 hover:bg-zinc-200/20 border border-zinc-300/35"
                  }`}
                >
                  <Award className="h-3.5 w-3.5 shrink-0" />
                  <span>Sou Insanos / Lokas MC</span>
                </button>
              </div>
            </CardHeader>

            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-4">
                {!isLogin && (
                  <div className="space-y-2 animate-in fade-induration-200">
                    <Label htmlFor="name" className="text-white text-xs font-bold uppercase tracking-wider">Nome Completo</Label>
                    <Input
                      id="name"
                      placeholder="Seu nome"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="border-white/10 bg-white/5 text-white placeholder:text-zinc-500 focus:ring-[#9D00FF] h-10 text-xs font-bold"
                      required={loginRole === "student" || loginRole === "insanos"}
                    />
                  </div>
                )}

                {!isLogin && loginRole === "insanos" && (
                  <div className="space-y-3 rounded-xl border border-zinc-400/35 bg-zinc-900/75 p-3.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-black uppercase tracking-widest text-zinc-100">
                        Confirmação de Membro • Insanos MC / Lokas MC (30% OFF)
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="space-y-1">
                        <Label className="text-zinc-300 text-[10px] font-black uppercase">Vínculo *</Label>
                        <select
                          value={insanosGroup}
                          onChange={(e) => setInsanosGroup(e.target.value as InsanosMemberGroup)}
                          className="w-full bg-[#010B1A] border border-white/15 text-white rounded-lg h-9 px-2.5 text-xs font-bold"
                        >
                          {INSANOS_MEMBER_GROUPS.map((grp) => (
                            <option key={grp} value={grp}>
                              {grp}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="space-y-1">
                        <Label className="text-zinc-300 text-[10px] font-black uppercase">WhatsApp *</Label>
                        <Input
                          placeholder="(11) 99999-9999"
                          value={insanosPhone}
                          onChange={(e) => setInsanosPhone(e.target.value)}
                          className="border-white/15 bg-[#010B1A] text-white h-9 text-xs font-bold"
                          required
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-zinc-300 text-[10px] font-black uppercase">Divisão / Regional</Label>
                        <Input
                          placeholder="Ex: Zona Sul, ABC..."
                          value={insanosDivision}
                          onChange={(e) => setInsanosDivision(e.target.value)}
                          className="border-white/15 bg-[#010B1A] text-white h-9 text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-zinc-300 text-[10px] font-black uppercase">Titular MC (se Cônjuge/Filho)</Label>
                        <Input
                          placeholder="Nome/Apelido do titular"
                          value={insanosTitularName}
                          onChange={(e) => setInsanosTitularName(e.target.value)}
                          className="border-white/15 bg-[#010B1A] text-white h-9 text-xs"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <MultiCoursePicker
                          selectedCourses={insanosCourses}
                          onChange={setInsanosCourses}
                          presetOptions={WORKSPACE_COURSE_PRESETS}
                          variant="auth"
                          label="Cursos / Instrumentos *"
                          helperText="Você pode selecionar quantos cursos quiser (ex: Violão + Guitarra)."
                        />
                      </div>
                      <div className="space-y-1 sm:col-span-2">
                        <Label className="text-zinc-300 text-[10px] font-black uppercase">Modalidade</Label>
                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            onClick={() => setInsanosModality("Online")}
                            className={`h-9 rounded-lg text-[10px] font-black uppercase border ${
                              insanosModality === "Online"
                                ? "bg-zinc-100 text-zinc-950 border-white"
                                : "bg-[#010B1A] text-zinc-400 border-white/10"
                            }`}
                          >
                            Online
                          </button>
                          <button
                            type="button"
                            onClick={() => setInsanosModality("Presencial")}
                            className={`h-9 rounded-lg text-[10px] font-black uppercase border ${
                              insanosModality === "Presencial"
                                ? "bg-zinc-100 text-zinc-950 border-white"
                                : "bg-[#010B1A] text-zinc-400 border-white/10"
                            }`}
                          >
                            Presencial
                          </button>
                        </div>
                      </div>
                    </div>
                    <label className="flex items-center gap-2 text-[11px] font-bold text-zinc-300 cursor-pointer pt-0.5">
                      <input
                        type="checkbox"
                        checked={insanosIsInclusive}
                        onChange={(e) => setInsanosIsInclusive(e.target.checked)}
                        className="h-3.5 w-3.5 accent-zinc-200"
                      />
                      <HeartHandshake className="h-3.5 w-3.5 text-amber-300" />
                      <span>Solicitar Aula Inclusiva</span>
                    </label>
                  </div>
                )}
                
                <div className="space-y-2">
                  <Label htmlFor="email" className="text-white text-xs font-bold uppercase tracking-wider">E-mail</Label>
                  <Input
                    id="email"
                    type="email"
                    placeholder="exemplo@email.com"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (authError) setAuthError(null);
                    }}
                    className="border-white/10 bg-white/5 text-white placeholder:text-zinc-500 focus:ring-[#9D00FF] h-10 text-xs font-bold"
                    required
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="password" title="password" className="text-white text-xs font-bold uppercase tracking-wider">Senha</Label>
                    {isLogin && (
                      <button
                        type="button"
                        onClick={handleForgotPassword}
                        className="text-[10px] text-zinc-400 hover:text-white transition-colors uppercase font-black"
                      >
                        Esqueceu a senha?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <Input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (authError) setAuthError(null);
                      }}
                      className="border-white/10 bg-white/5 text-white focus:ring-[#9D00FF] h-10 text-xs pr-10"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white transition-colors"
                      tabIndex={-1}
                      title={showPassword ? "Ocultar senha" : "Ver senha"}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {loginRole === "insanos" && (
                  <div className="bg-zinc-200/10 text-zinc-200 border border-zinc-400/35 rounded-lg p-2.5 text-[10px] font-bold leading-relaxed">
                    Convênio Insanos MC & Lokas MC (30% OFF): após o cadastro ou login, seu acesso permanece travado até o Prof. Ronan confirmar seu vínculo e liberar o aplicativo.
                  </div>
                )}

                {isLogin && loginRole === "teacher" && (
                  <div className="bg-amber-400/10 text-amber-400 border border-amber-400/20 rounded-lg p-2.5 text-[10px] font-bold leading-relaxed">
                    Aviso: O login como Professor requer que sua conta esteja previamente cadastrada e autorizada como "professor" pelo administrador da escola.
                  </div>
                )}

                {isLogin && loginRole === "admin" && (
                  <div className="bg-[#9D00FF]/15 text-[#c77dff] border border-[#9D00FF]/25 rounded-lg p-2.5 text-[10px] font-bold leading-relaxed space-y-1.5">
                    <p>
                      Acesso Administrador: Digite seu e-mail e senha ou clique em <strong>GOOGLE</strong> abaixo.
                    </p>
                    {isInIframe && (
                      <p className="text-zinc-300 font-medium">
                        Na pré-visualização, se o pop-up do Google for bloqueado pelo navegador,{" "}
                        <a
                          href={typeof window !== "undefined" ? window.location.href : "#"}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[#00FFFF] underline font-bold inline-flex items-center gap-1"
                        >
                          abra em uma nova aba <ExternalLink className="h-3 w-3" />
                        </a>.
                      </p>
                    )}
                  </div>
                )}

                {newTabReadyBanner && !authError && (
                  <div className="bg-cyan-500/10 border border-cyan-400/30 rounded-xl p-2.5 text-[11px] text-cyan-200 font-semibold">
                    Nova aba pronta! Clique em <strong>GOOGLE</strong> abaixo ou entre com seu e-mail e senha.
                  </div>
                )}

                {authError && (
                  <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-3 text-xs text-red-200 space-y-2.5">
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="h-4 w-4 text-red-400 shrink-0 mt-0.5" />
                      <p className="leading-relaxed font-medium">{authError.message}</p>
                    </div>
                    {authError.showOpenNewTab && (
                      <a
                        href={typeof window !== "undefined" ? `${window.location.origin}${window.location.pathname}?role=${loginRole}&newtab=1` : "#"}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full inline-flex items-center justify-center gap-2 bg-white text-zinc-950 hover:bg-zinc-200 font-black uppercase text-[11px] tracking-wider py-2.5 px-4 rounded-lg transition-colors"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Abrir em Nova Aba (Para Entrar com Google)
                      </a>
                    )}
                  </div>
                )}

                <Button
                  type="submit"
                  className={`w-full transition-all duration-300 py-6 text-sm sm:text-base font-black rounded-xl tracking-widest mt-2 ${
                    loginRole === "insanos"
                      ? "bg-zinc-100 hover:bg-white text-zinc-950"
                      : "bg-[#9D00FF] hover:bg-[#8301DF] text-white"
                  }`}
                  disabled={loading}
                >
                  {loading ? (
                    <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                  ) : (
                    isLogin 
                      ? "ENTRAR COMO " + (loginRole === "admin" ? "ADMINISTRADOR" : loginRole === "teacher" ? "PROFESSOR" : loginRole === "insanos" ? "INSANOS / LOKAS MC" : "ALUNO") 
                      : (loginRole === "admin" ? "ATIVAR SENHA DE ADMINISTRADOR" : loginRole === "teacher" ? "ATIVAR CONTA DE PROFESSOR" : loginRole === "insanos" ? "CADASTRAR MEMBRO INSANOS / LOKAS" : "CRIAR CONTA DE ALUNO")
                  )}
                </Button>

                <div className="relative my-4">
                  <div className="absolute inset-0 flex items-center">
                    <div className="w-full border-t border-white/10"></div>
                  </div>
                  <div className="relative flex justify-center text-[10px] uppercase font-black">
                    <span className="bg-[#010C1C] px-2 text-zinc-500">Ou entre com</span>
                  </div>
                </div>

                <Button
                  type="button"
                  onClick={handleGoogleLogin}
                  variant="outline"
                  className="w-full border-white/10 bg-white/5 text-white hover:bg-white/10 py-6 text-sm font-black rounded-xl flex items-center justify-center gap-3 tracking-widest"
                  disabled={loading}
                >
                  <img src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg" alt="Google" className="w-5 h-5" />
                  GOOGLE
                </Button>

                {!isInIframe ? (
                  <button
                    type="button"
                    onClick={handleGoogleRedirectLogin}
                    disabled={loading}
                    className="w-full text-center text-[11px] text-zinc-400 hover:text-white underline font-semibold transition-colors pt-1"
                  >
                    Entrar com Google na mesma aba (sem pop-up)
                  </button>
                ) : (
                  <a
                    href={typeof window !== "undefined" ? `${window.location.origin}${window.location.pathname}?role=${loginRole}&newtab=1` : "#"}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full inline-flex items-center justify-center gap-1.5 text-[11px] text-cyan-300 hover:text-cyan-200 underline font-semibold transition-colors pt-1"
                  >
                    <ExternalLink className="h-3 w-3" />
                    Problemas no pop-up do Google? Abrir em nova aba
                  </a>
                )}
              </form>
            </CardContent>

            <CardFooter className="flex flex-col space-y-4 pt-1 pb-6">
              <div className="text-center space-y-2">
                {isLogin ? (
                  <div className="flex items-center gap-2 justify-center text-xs">
                    <span className="text-zinc-400 font-medium">
                      {loginRole === "admin" ? "Primeiro acesso por e-mail/senha?" : "Não possui cadastro?"}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setIsLogin(false);
                        setAuthError(null);
                      }}
                      className="text-[#9D00FF] hover:text-[#B53CFF] font-black uppercase transition-colors"
                    >
                      {loginRole === "admin" ? "Ativar Senha ADM" : "Cadastre-se"}
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 justify-center text-xs">
                    <span className="text-zinc-400 font-medium">Já tem uma conta?</span>
                    <button
                      type="button"
                      onClick={() => {
                        setIsLogin(true);
                        setAuthError(null);
                      }}
                      className="text-[#9D00FF] hover:text-[#B53CFF] font-black uppercase transition-colors"
                    >
                      Fazer Login
                    </button>
                  </div>
                )}
              </div>
            </CardFooter>
          </Card>
        </div>

      </div>
      )}
    </div>
  );
}
