import { isSystemAdminEmail } from "./adminAccess";

export const isInsanosOwnerEmail = (email?: string | null): boolean => {
  return isSystemAdminEmail(email);
};

export const INSANOS_DISCOUNT_PERCENT = 30;
export const INSANOS_FLYER_IMAGE =
  "/assets/aistudio/WhatsApp_Image_2026-11-30_at_8.28.34_AM_23a9bb3d.jpeg";
export const INSANOS_WHATSAPP = "(11) 98832-2480";
export const INSANOS_WHATSAPP_WA = "5511988322480";

export const INSANOS_MEMBER_GROUPS = [
  "Insanos MC",
  "Lokas MC",
  "Cônjuge",
  "Filho(a)",
] as const;

export type InsanosMemberGroup = (typeof INSANOS_MEMBER_GROUPS)[number];

export type InsanosPlanId =
  | "mensal_online"
  | "mensal_presencial"
  | "avulsa"
  | "personalizado";

export interface InsanosPlanPreset {
  id: InsanosPlanId;
  label: string;
  shortLabel: string;
  baseImoValue: number;
  billingType: "mensal" | "por_aula";
  modality: "Online" | "Presencial";
  description: string;
}

export const IMO_BASE_PLANS_FOR_INSANOS: InsanosPlanPreset[] = [
  {
    id: "mensal_online",
    label: "Mensalidade Online IMO",
    shortLabel: "Online Mensal",
    baseImoValue: 150,
    billingType: "mensal",
    modality: "Online",
    description: "Tabela IMO R$ 150,00 → 30% OFF = R$ 105,00/mês",
  },
  {
    id: "mensal_presencial",
    label: "Mensalidade Presencial IMO",
    shortLabel: "Presencial Mensal",
    baseImoValue: 200,
    billingType: "mensal",
    modality: "Presencial",
    description: "Tabela IMO R$ 200,00 → 30% OFF = R$ 140,00/mês",
  },
  {
    id: "avulsa",
    label: "Aula Avulsa IMO",
    shortLabel: "Por Aula (Avulsa)",
    baseImoValue: 69.9,
    billingType: "por_aula",
    modality: "Online",
    description: "Tabela IMO R$ 69,90 → 30% OFF = R$ 48,93/aula",
  },
  {
    id: "personalizado",
    label: "Outro Valor Base IMO",
    shortLabel: "Personalizado",
    baseImoValue: 150,
    billingType: "mensal",
    modality: "Online",
    description: "Informe o valor IMO e aplique 30% automaticamente",
  },
];

export const calculateInsanosDiscountedValue = (
  baseValue: number,
  discountPercent: number = INSANOS_DISCOUNT_PERCENT
): number => {
  const safeBase = Number.isFinite(baseValue) && baseValue > 0 ? baseValue : 0;
  const safeDiscount = Math.min(100, Math.max(0, Number(discountPercent) || 0));
  const raw = safeBase * (1 - safeDiscount / 100);
  return Math.round(raw * 100) / 100;
};

export const ALL_IMO_BOOK_IDS = [
  "musicalizacao",
  "teoria",
  "guitarra1",
  "guitarra2",
  "guitarra3",
  "guitarra4",
  "teclado",
  "edicaolimitada",
  "baixo",
  "ukulele",
] as const;

export type InsanosApprovalStatus = "pending" | "approved" | "rejected";

export interface InsanosMembershipRequest {
  id: string;
  uid: string;
  name: string;
  email: string;
  phone?: string;
  memberGroup: InsanosMemberGroup;
  titularName?: string;
  division?: string;
  instrument?: string;
  courses?: string[];
  modality: "Online" | "Presencial";
  isInclusive?: boolean;
  status: InsanosApprovalStatus;
  notes?: string;
  linkedStudentId?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  createdAt?: string;
  updatedAt?: string;
}

/**
 * Returns true when a user record belongs to the isolated Insanos MC / Lokas MC track.
 * Used across all IMO lists to guarantee Insanos students NEVER appear outside the Insanos tab.
 */
export const isInsanosUserRecord = (userRecord: any): boolean => {
  if (!userRecord) return false;
  if (userRecord.isInsanosMember === true) return true;
  if ((userRecord.accountType || "").toLowerCase().trim() === "insanos") return true;
  if (
    typeof userRecord.insanosApprovalStatus === "string" &&
    userRecord.insanosApprovalStatus.trim().length > 0
  ) {
    return true;
  }
  return false;
};

export const isInsanosApprovedMember = (userRecord: any): boolean => {
  return isInsanosUserRecord(userRecord) && userRecord?.insanosApprovalStatus === "approved";
};

