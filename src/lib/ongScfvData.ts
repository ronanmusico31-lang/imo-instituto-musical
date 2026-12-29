import { normalizeEmail } from "./adminAccess";
import { AcademicEventCategory } from "./seasonalCommemorations";

export const ONG_OWNER_EMAIL = "ronanmusico31@gmail.com";

export function isOngOwnerEmail(email?: string | null): boolean {
  return normalizeEmail(email) === ONG_OWNER_EMAIL;
}

export type OngDonationCategory =
  | "brinquedos"
  | "alimentos"
  | "roupas"
  | "agasalhos"
  | "misto";

export type OngDonorType = "aluno_imo" | "nao_aluno";

export type OngDonationStatus = "recebido" | "em_triagem" | "entregue";

export interface OngDonationRecord {
  id: string;
  donorName: string;
  donorPhone?: string;
  donorEmail?: string;
  donorType: OngDonorType;
  linkedStudentId?: string;
  itemCategory: OngDonationCategory;
  itemDescription: string;
  quantity: number;
  unitLabel: string;
  donationDate: string; // YYYY-MM-DD
  discountPercent: number; // padrão 30
  discountApplied: boolean;
  discountNotes?: string;
  campaignMonth?: string;
  status: OngDonationStatus;
  createdAt?: string;
  updatedAt?: string;
}

export interface OngTransparencyEntry {
  id: string;
  entryType: "summary" | "report";
  title: string;
  category: OngDonationCategory | "geral";
  monthRef: string;
  quantityText: string;
  beneficiariesText?: string;
  summary: string;
  totalToys?: number;
  totalFood?: number;
  totalClothes?: number;
  totalWinterCoats?: number;
  totalDonationsCount?: number;
  totalDiscountsGranted?: number;
  publishedAt: string; // YYYY-MM-DD
  updatedAt?: string;
  updatedBy?: string;
}

export interface OngEventRecord {
  id: string;
  title: string;
  dateStr: string; // YYYY-MM-DD
  endDateStr?: string;
  time?: string;
  category: AcademicEventCategory;
  scfvMonthNumber?: number;
  colorTheme?: string;
  location?: string;
  description?: string;
  publishedToAcademicCalendar: boolean;
  academicEventId?: string;
  createdAt?: string;
  updatedAt?: string;
  createdBy?: string;
}

export interface OngScfvMonthItem {
  monthNumber: number; // 1..12
  monthName: string;
  axisTitle: string;
  scfvTitle: string;
  scfvDescription: string;
  colorTitle: string;
  colorDescription: string;
  swatchClass: string;
  badgeClass: string;
  borderClass: string;
  defaultCategory: AcademicEventCategory;
}

export const ONG_SCFV_AXES = [
  {
    id: "eu_comigo",
    title: "Eu comigo mesmo",
    description: "Autoconhecimento, acolhimento emocional, autoestima, saúde e história de vida.",
  },
  {
    id: "eu_outros",
    title: "Eu com os outros",
    description: "Convivência familiar, respeito às diferenças, proteção infantil e combate ao preconceito.",
  },
  {
    id: "eu_cidade",
    title: "Eu com a cidade",
    description: "Cidadania, solidariedade, cuidado com o meio ambiente e protagonismo comunitário.",
  },
] as const;

export const ONG_DONATION_CATEGORIES: Record<
  OngDonationCategory,
  {
    label: string;
    emoji: string;
    shortDesc: string;
    badgeClass: string;
    defaultUnit: string;
  }
> = {
  brinquedos: {
    label: "Brinquedos",
    emoji: "🧸",
    shortDesc: "Brinquedos novos ou em bom estado para levar alegria e o direito de brincar às crianças.",
    badgeClass: "bg-amber-500/15 text-amber-300 border-amber-500/35",
    defaultUnit: "unidades",
  },
  alimentos: {
    label: "Alimentos",
    emoji: "🥫",
    shortDesc: "Alimentos não perecíveis e cestas básicas para apoiar famílias em vulnerabilidade.",
    badgeClass: "bg-emerald-500/15 text-emerald-300 border-emerald-500/35",
    defaultUnit: "kg",
  },
  roupas: {
    label: "Roupas",
    emoji: "👕",
    shortDesc: "Roupas infantis, juvenis e adultas limpas e conservadas para uso cotidiano.",
    badgeClass: "bg-cyan-500/15 text-cyan-300 border-cyan-500/35",
    defaultUnit: "peças",
  },
  agasalhos: {
    label: "Agasalhos",
    emoji: "🧥",
    shortDesc: "Casacos, moletons, meias, toucas e cobertores para aquecer nos dias frios.",
    badgeClass: "bg-purple-500/15 text-purple-300 border-purple-500/35",
    defaultUnit: "peças",
  },
  misto: {
    label: "Kit Misto / Diversos",
    emoji: "🎁",
    shortDesc: "Combinação solidária de brinquedos, alimentos, roupas e agasalhos.",
    badgeClass: "bg-rose-500/15 text-rose-300 border-rose-500/35",
    defaultUnit: "itens",
  },
};

export const ONG_SCFV_ANNUAL_SCHEDULE: OngScfvMonthItem[] = [
  {
    monthNumber: 1,
    monthName: "Janeiro",
    axisTitle: "Eu comigo mesmo",
    scfvTitle: "Acolhida, Férias e Emoções",
    scfvDescription:
      "Integração dos novos participantes, gincanas de férias, combinados de convivência e saúde mental (Janeiro Branco).",
    colorTitle: "Janeiro Branco — Saúde Mental e Emoções",
    colorDescription:
      "Trabalha o acolhimento, o reconhecimento dos sentimentos (alegria, tristeza, raiva, medo) e o cuidado com a mente.",
    swatchClass: "bg-zinc-100 text-zinc-950",
    badgeClass: "bg-zinc-100/15 text-zinc-100 border-zinc-300/40",
    borderClass: "border-zinc-400/40",
    defaultCategory: "academico",
  },
  {
    monthNumber: 2,
    monthName: "Fevereiro",
    axisTitle: "Eu comigo mesmo",
    scfvTitle: "Identidade e Pertencimento",
    scfvDescription:
      "Autoconhecimento (\"Eu comigo mesmo\"), história de vida, autoestima e cultura popular (Carnaval).",
    colorTitle: "Fevereiro Roxo e Laranja — Empatia, Inclusão e Saúde",
    colorDescription:
      "Focada na convivência sem preconceitos, no cuidado com o outro e na conscientização sobre doenças crônicas/raras.",
    swatchClass: "bg-gradient-to-r from-purple-500 to-orange-500 text-white",
    badgeClass: "bg-purple-500/20 text-purple-200 border-purple-400/40",
    borderClass: "border-purple-500/40",
    defaultCategory: "cultural",
  },
  {
    monthNumber: 3,
    monthName: "Março",
    axisTitle: "Eu com os outros",
    scfvTitle: "Respeito e Igualdade",
    scfvDescription:
      "Papel da mulher na sociedade (Dia Internacional da Mulher), combate ao preconceito, discriminação racial e resolução pacífica de conflitos.",
    colorTitle: "Março Lilás — Respeito às Mulheres",
    colorDescription:
      "Valorização do papel da mulher na família e na comunidade, igualdade e respeito mútuo.",
    swatchClass: "bg-fuchsia-400 text-zinc-950",
    badgeClass: "bg-fuchsia-500/20 text-fuchsia-200 border-fuchsia-400/40",
    borderClass: "border-fuchsia-500/40",
    defaultCategory: "cultural",
  },
  {
    monthNumber: 4,
    monthName: "Abril",
    axisTitle: "Eu com os outros",
    scfvTitle: "Saúde, Diversidade e Cultura",
    scfvDescription:
      "Hábitos saudáveis, inclusão e respeito às diferenças (Conscientização do Autismo), e valorização dos povos indígenas.",
    colorTitle: "Abril Azul — Conscientização do Autismo",
    colorDescription:
      "Inclusão, respeito às diferenças, amizade e compreensão sobre neurodiversidade (também associado ao Abril Verde, de segurança e saúde).",
    swatchClass: "bg-sky-500 text-zinc-950",
    badgeClass: "bg-sky-500/20 text-sky-200 border-sky-400/40",
    borderClass: "border-sky-500/40",
    defaultCategory: "academico",
  },
  {
    monthNumber: 5,
    monthName: "Maio",
    axisTitle: "Eu com os outros",
    scfvTitle: "Família e Proteção Infantil",
    scfvDescription:
      "Fortalecimento de vínculos familiares (Dia da Família) e prevenção ao abuso e à exploração sexual de crianças e adolescentes (Campanha 18 de Maio / Maio Laranja).",
    colorTitle: "Maio Laranja — Proteção Infantil",
    colorDescription:
      "Campanha central da Assistência Social (ligada ao 18 de Maio) para ensinar a criança sobre os limites do próprio corpo, prevenção ao abuso e a quem pedir ajuda.",
    swatchClass: "bg-orange-500 text-zinc-950",
    badgeClass: "bg-orange-500/20 text-orange-200 border-orange-400/40",
    borderClass: "border-orange-500/40",
    defaultCategory: "academico",
  },
  {
    monthNumber: 6,
    monthName: "Junho",
    axisTitle: "Eu com a cidade",
    scfvTitle: "Meio Ambiente e Combate ao Trabalho Infantil",
    scfvDescription:
      "Cuidado com a natureza e sustentabilidade (Dia do Meio Ambiente), prevenção ao trabalho infantil (12 de Junho) e tradições juninas.",
    colorTitle: "Junho Vermelho e Verde — Solidariedade e Meio Ambiente",
    colorDescription:
      "O Vermelho trabalha o ato de doar e ajudar o próximo (incentivo à doação de sangue nas famílias), e o Verde foca na preservação da natureza.",
    swatchClass: "bg-gradient-to-r from-red-500 to-emerald-500 text-white",
    badgeClass: "bg-emerald-500/20 text-emerald-200 border-emerald-400/40",
    borderClass: "border-emerald-500/40",
    defaultCategory: "cultural",
  },
  {
    monthNumber: 7,
    monthName: "Julho",
    axisTitle: "Eu com a cidade",
    scfvTitle: "Direitos da Criança e do Adolescente",
    scfvDescription:
      "Estatuto da Criança e do Adolescente (ECA - aniversário em 13 de julho), protagonismo juvenil e atividades recreativas de recesso.",
    colorTitle: "Julho Amarelo — Saúde e Autocuidado",
    colorDescription:
      "Higiene pessoal, vacinação, prevenção de doenças e cuidados básicos com o corpo.",
    swatchClass: "bg-amber-400 text-zinc-950",
    badgeClass: "bg-amber-500/20 text-amber-200 border-amber-400/40",
    borderClass: "border-amber-500/40",
    defaultCategory: "entretenimento",
  },
  {
    monthNumber: 8,
    monthName: "Agosto",
    axisTitle: "Eu com os outros",
    scfvTitle: "Primeira Infância e Convivência Intergeracional",
    scfvDescription:
      "Cuidado e desenvolvimento infantil (Agosto Verde), relação com pais/cuidadores e combate à violência doméstica (Agosto Lilás).",
    colorTitle: "Agosto Lilás e Verde — Família e Primeira Infância",
    colorDescription:
      "O Lilás trata da paz dentro de casa e respeito nas relações; o Verde foca no desenvolvimento integral da primeira infância.",
    swatchClass: "bg-gradient-to-r from-purple-400 to-emerald-500 text-zinc-950",
    badgeClass: "bg-violet-500/20 text-violet-200 border-violet-400/40",
    borderClass: "border-violet-500/40",
    defaultCategory: "cultural",
  },
  {
    monthNumber: 9,
    monthName: "Setembro",
    axisTitle: "Eu comigo mesmo",
    scfvTitle: "Emoções, Inclusão e Cidadania",
    scfvDescription:
      "Valorização da vida e inteligência emocional (Setembro Amarelo), inclusão da pessoa com deficiência (Setembro Verde) e participação cidadã.",
    colorTitle: "Setembro Amarelo e Verde — Valorização da Vida e Inclusão",
    colorDescription:
      "O Amarelo aborda a amizade, autoestima e o valor da vida; o Verde foca na inclusão de pessoas com deficiência.",
    swatchClass: "bg-gradient-to-r from-yellow-400 to-emerald-500 text-zinc-950",
    badgeClass: "bg-yellow-500/20 text-yellow-200 border-yellow-400/40",
    borderClass: "border-yellow-500/40",
    defaultCategory: "academico",
  },
  {
    monthNumber: 10,
    monthName: "Outubro",
    axisTitle: "Eu com os outros",
    scfvTitle: "O Direito de Brincar e Ser Criança",
    scfvDescription:
      "Mês das Crianças, resgate de brincadeiras tradicionais, imaginação, cultura e lazer.",
    colorTitle: "Outubro Rosa — Cuidado e Saúde da Família",
    colorDescription:
      "Conscientização sobre a saúde da mulher (mães, avós e cuidadoras) e o afeto familiar.",
    swatchClass: "bg-pink-500 text-white",
    badgeClass: "bg-pink-500/20 text-pink-200 border-pink-400/40",
    borderClass: "border-pink-500/40",
    defaultCategory: "entretenimento",
  },
  {
    monthNumber: 11,
    monthName: "Novembro",
    axisTitle: "Eu com a cidade",
    scfvTitle: "Consciência Negra e Ancestralidade",
    scfvDescription:
      "Cultura afro-brasileira, igualdade racial, respeito às origens (20 de Novembro) e autocuidado.",
    colorTitle: "Novembro Azul — Saúde do Homem e Paternidade",
    colorDescription:
      "Cuidado com a saúde dos pais/cuidadores e o papel do homem na família (também unido ao mês da Consciência Negra).",
    swatchClass: "bg-blue-500 text-white",
    badgeClass: "bg-blue-500/20 text-blue-200 border-blue-400/40",
    borderClass: "border-blue-500/40",
    defaultCategory: "cultural",
  },
  {
    monthNumber: 12,
    monthName: "Dezembro",
    axisTitle: "Eu com a cidade",
    scfvTitle: "Solidariedade, Retrospectiva e Encerramento",
    scfvDescription:
      "Gratidão, avaliação do ano com as famílias, celebração das conquistas e confraternização de fim de ano.",
    colorTitle: "Dezembro Vermelho e Laranja — Prevenção e Proteção",
    colorDescription:
      "Cuidados com a saúde e prevenção no verão/férias (Dezembro Laranja — proteção solar e cuidados no lazer).",
    swatchClass: "bg-gradient-to-r from-red-500 to-orange-500 text-white",
    badgeClass: "bg-rose-500/20 text-rose-200 border-rose-400/40",
    borderClass: "border-rose-500/40",
    defaultCategory: "entretenimento",
  },
];
