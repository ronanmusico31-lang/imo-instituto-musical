import { isSystemAdminEmail } from "./adminAccess";

export function isStudentEnrolled(student: any): boolean {
  if (!student) return false;
  if (isSystemAdminEmail(student.email)) return false;
  const role = (student.role || "").toLowerCase().trim();
  if (role === "teacher" || role === "admin" || role === "secretaria") {
    return false;
  }

  if (student.isEnrolled === false) return false;
  if (student.enrollmentStatus === "Não Matriculado") return false;
  if (student.isEnrolled === true) return true;

  // Explicit enrollment statuses set by admin
  if (
    student.enrollmentStatus === "Ativa" ||
    student.enrollmentStatus === "Pausada" ||
    student.enrollmentStatus === "Encerrada"
  ) {
    return true;
  }

  // Legacy records before `isEnrolled` flag existed:
  // A user who only created an account via Auth only has uid/email/name/role/purchasedBooks/monthlyPaymentStatus/createdAt.
  // A genuinely enrolled student has enrollmentDate, tuitionValue > 0, an assigned teacher, or paymentHistory.
  const hasEnrollmentMetadata = Boolean(
    student.enrollmentDate ||
      (typeof student.tuitionValue === "number" && student.tuitionValue > 0) ||
      (typeof student.teacher === "string" && student.teacher.trim().length > 0) ||
      (Array.isArray(student.paymentHistory) && student.paymentHistory.length > 0)
  );

  return hasEnrollmentMetadata;
}

export function isStudentPayingIMO(student: any): boolean {
  if (!isStudentEnrolled(student)) return false;
  return student.monthlyPaymentStatus === "paid";
}

export function getStudentEnrollmentLabel(student: any): string {
  if (!isStudentEnrolled(student)) return "Não Matriculado";
  return student.enrollmentStatus || "Ativa";
}

export type ImoRegisteredOrigin = "standard" | "gborges" | "insanos" | "mellodias";

export function getImoRegisteredOrigin(student: any): ImoRegisteredOrigin {
  const raw = (student?.imoRegisteredOrigin || "").toLowerCase().trim();
  if (raw === "gborges") return "gborges";
  if (raw === "insanos") return "insanos";
  if (raw === "mellodias") return "mellodias";
  return "standard";
}

export function getImoRegisteredBadgeInfo(student: any) {
  const role = (student?.role || "").toLowerCase().trim();
  if (role === "admin" || isSystemAdminEmail(student?.email)) {
    return {
      origin: "standard" as ImoRegisteredOrigin,
      shortLabel: "Admin IMO",
      pillLabel: "Administrador IMO",
      sheetHeaderLabel: "ADMINISTRADOR IMO",
      financialLabel: "Administrador IMO",
      badgeClass:
        "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/25",
      selectClass:
        "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30",
      sheetPillClass:
        "bg-emerald-500/20 text-emerald-300 border border-emerald-400/35",
      indicatorClass: "bg-emerald-500",
    };
  }

  const origin = getImoRegisteredOrigin(student);

  if (origin === "gborges") {
    return {
      origin,
      shortLabel: "Aluno Gborges",
      pillLabel: "Aluno Gborges",
      sheetHeaderLabel: "ALUNO GBORGES (CADASTRO IMO)",
      financialLabel: "Aluno Gborges (Somente Cadastro)",
      badgeClass:
        "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30",
      selectClass:
        "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/35",
      sheetPillClass:
        "bg-emerald-500/20 text-emerald-300 border border-emerald-400/35",
      indicatorClass: "bg-emerald-500",
    };
  }

  if (origin === "insanos") {
    return {
      origin,
      shortLabel: "Aluno Insanos",
      pillLabel: "Aluno Insanos",
      sheetHeaderLabel: "ALUNO INSANOS (CADASTRO IMO)",
      financialLabel: "Aluno Insanos (Somente Cadastro)",
      badgeClass:
        "bg-zinc-200/80 dark:bg-zinc-100/15 text-zinc-900 dark:text-zinc-100 border-zinc-400/50 dark:border-zinc-300/40",
      selectClass:
        "bg-zinc-200/80 dark:bg-zinc-100/15 text-zinc-900 dark:text-zinc-100 border-zinc-400/50 dark:border-zinc-300/45",
      sheetPillClass:
        "bg-zinc-100 text-zinc-950 border border-white/60",
      indicatorClass: "bg-zinc-200",
    };
  }

  if (origin === "mellodias") {
    return {
      origin,
      shortLabel: "Aluno Mellodias",
      pillLabel: "Aluno Mellodias",
      sheetHeaderLabel: "ALUNO MELLODIAS (CADASTRO IMO)",
      financialLabel: "Aluno Mellodias (Somente Cadastro)",
      badgeClass:
        "bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border-cyan-500/35",
      selectClass:
        "bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border-cyan-500/40",
      sheetPillClass:
        "bg-cyan-500/20 text-cyan-200 border border-cyan-400/40",
      indicatorClass: "bg-cyan-400",
    };
  }

  return {
    origin: "standard" as ImoRegisteredOrigin,
    shortLabel: "Somente Cadastro",
    pillLabel: "Não Pagante (Sem Matrícula)",
    sheetHeaderLabel: "SOMENTE CADASTRO (NÃO PAGANTE)",
    financialLabel: "Não Pagante (Somente Cadastro)",
    badgeClass:
      "bg-zinc-500/15 text-zinc-500 dark:text-zinc-400 border-zinc-500/30 dark:border-zinc-600/30",
    selectClass:
      "bg-zinc-500/15 text-zinc-600 dark:text-zinc-300 border-zinc-400/40 dark:border-zinc-600/40",
    sheetPillClass: "bg-zinc-700 text-zinc-200",
    indicatorClass: "bg-zinc-500",
  };
}

