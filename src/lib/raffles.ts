export type RaffleTheme = "neon" | "gold" | "rose" | "emerald";
export type RaffleStatus = "active" | "drawn" | "closed";
export type RaffleTicketStatus = "reservado" | "pago";
export type RaffleDrawPool = "paid" | "marked" | "all";

export interface RaffleSoldEntry {
  status: RaffleTicketStatus;
  buyerName: string;
  markedAt: string;
}

export interface RafflePrivateContact {
  phone?: string;
  notes?: string;
}

export interface ImoRaffleRecord {
  id: string;
  title: string;
  subtitle?: string;
  description?: string;
  imageUrl?: string;
  ticketPrice: number;
  totalNumbers: number;
  drawDateLabel?: string;
  pixKey?: string;
  pixKeyType?: string;
  contactPhone?: string;
  theme: RaffleTheme;
  status: RaffleStatus;
  soldNumbers: Record<string, RaffleSoldEntry>;
  winnerNumber?: number | null;
  winnerName?: string | null;
  drawPool?: RaffleDrawPool | null;
  drawnAt?: string | null;
  createdByEmail?: string;
  createdAt?: string;
  updatedAt?: string;
}

export const RAFFLE_OWNER_EMAIL = "ronanmusico31@gmail.com";

export function isRaffleOwnerEmail(email?: string | null): boolean {
  if (!email) return false;
  return email.toLowerCase().trim() === RAFFLE_OWNER_EMAIL;
}

export const GAME_STICK_IMAGE_PATH =
  "/assets/aistudio/Rifa_Retr___Game_Stick_Lite_Neon_ad598794.webp";

export const GAME_STICK_RAFFLE_ID = "rifa-game-stick-lite-24g";

export const DEFAULT_GAME_STICK_DESCRIPTION = `Que tal reviver os melhores jogos clássicos e se divertir com toda a família? 😍

Está valendo uma rifa de um GAME STICK LITE 2.4G SEM FIO, com:

🎮 2 controles sem fio com analógicos
📺 Conexão com a TV via HDMI
🕹️ Jogos clássicos retrô
📡 Receptor USB
🎯 Diversão garantida para toda a família!

💰 CADA NÚMERO CUSTA APENAS R$ 5,00!

🍀 Participe, escolha seu número e boa sorte!

🙏 Contamos com sua participação e colaboração. Compartilhe com os amigos e familiares!

Quem sabe esse presentão não vai para sua casa? 🏆🎁`;

export function buildDefaultGameStickRaffle(): ImoRaffleRecord {
  const nowIso = new Date().toISOString();
  return {
    id: GAME_STICK_RAFFLE_ID,
    title: "Game Stick Lite 2.4G Sem Fio",
    subtitle: "Console Retrô com 2 Controles Sem Fio",
    description: DEFAULT_GAME_STICK_DESCRIPTION,
    imageUrl: GAME_STICK_IMAGE_PATH,
    ticketPrice: 5,
    totalNumbers: 100,
    drawDateLabel: "A definir",
    pixKey: "",
    pixKeyType: "Chave PIX",
    contactPhone: "",
    theme: "neon",
    status: "active",
    soldNumbers: {},
    winnerNumber: null,
    winnerName: null,
    drawPool: null,
    drawnAt: null,
    createdByEmail: RAFFLE_OWNER_EMAIL,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export interface RaffleThemeTokens {
  id: RaffleTheme;
  label: string;
  swatch: string;
  posterBg: string;
  posterBorder: string;
  titleText: string;
  ribbonBg: string;
  ribbonText: string;
  priceCardBg: string;
  priceCardText: string;
  availableCircle: string;
  selectedCircle: string;
  infoPillBg: string;
  infoPillText: string;
  infoLabelText: string;
  primaryButton: string;
  accentText: string;
  accentRing: string;
  imageFrame: string;
}

export const RAFFLE_THEME_MAP: Record<RaffleTheme, RaffleThemeTokens> = {
  neon: {
    id: "neon",
    label: "Neon Gamer",
    swatch: "bg-sky-500",
    posterBg: "bg-gradient-to-b from-[#07152e] via-[#0a1b36] to-[#081224]",
    posterBorder: "border-sky-500/40",
    titleText: "text-amber-300",
    ribbonBg: "bg-sky-500",
    ribbonText: "text-slate-950",
    priceCardBg: "bg-gradient-to-br from-rose-600 to-red-700",
    priceCardText: "text-amber-300",
    availableCircle:
      "bg-slate-900/80 border-sky-400/55 text-sky-100 hover:bg-sky-500/20 hover:border-sky-300",
    selectedCircle: "bg-sky-400 border-white text-slate-950 ring-2 ring-sky-300/70",
    infoPillBg: "bg-slate-900/90 border border-sky-500/35",
    infoPillText: "text-white",
    infoLabelText: "text-sky-300",
    primaryButton: "bg-sky-500 hover:bg-sky-400 text-slate-950",
    accentText: "text-sky-300",
    accentRing: "ring-sky-400/50",
    imageFrame: "border-sky-400/70 shadow-[0_0_28px_rgba(56,189,248,0.3)]",
  },
  gold: {
    id: "gold",
    label: "Dourado IMO",
    swatch: "bg-amber-400",
    posterBg: "bg-gradient-to-b from-zinc-950 via-[#17130a] to-zinc-950",
    posterBorder: "border-amber-500/40",
    titleText: "text-amber-400",
    ribbonBg: "bg-amber-400",
    ribbonText: "text-zinc-950",
    priceCardBg: "bg-gradient-to-br from-amber-500 to-yellow-600",
    priceCardText: "text-zinc-950",
    availableCircle:
      "bg-zinc-900/90 border-amber-400/50 text-amber-100 hover:bg-amber-400/20 hover:border-amber-300",
    selectedCircle: "bg-amber-400 border-white text-zinc-950 ring-2 ring-amber-300/70",
    infoPillBg: "bg-zinc-900/90 border border-amber-500/35",
    infoPillText: "text-amber-50",
    infoLabelText: "text-amber-400",
    primaryButton: "bg-amber-500 hover:bg-amber-400 text-zinc-950",
    accentText: "text-amber-300",
    accentRing: "ring-amber-400/50",
    imageFrame: "border-amber-400/70 shadow-[0_0_28px_rgba(245,158,11,0.28)]",
  },
  rose: {
    id: "rose",
    label: "Rosa Clássico",
    swatch: "bg-pink-400",
    posterBg: "bg-gradient-to-b from-[#fff5f9] via-white to-[#fff0f6]",
    posterBorder: "border-pink-300",
    titleText: "text-pink-500",
    ribbonBg: "bg-pink-500",
    ribbonText: "text-white",
    priceCardBg: "bg-gradient-to-br from-pink-500 to-rose-500",
    priceCardText: "text-white",
    availableCircle:
      "bg-white border-pink-300 text-pink-600 hover:bg-pink-50 hover:border-pink-500",
    selectedCircle: "bg-pink-500 border-pink-700 text-white ring-2 ring-pink-300",
    infoPillBg: "bg-pink-100/90 border border-pink-300/80",
    infoPillText: "text-pink-700",
    infoLabelText: "text-pink-600",
    primaryButton: "bg-pink-500 hover:bg-pink-600 text-white",
    accentText: "text-pink-600",
    accentRing: "ring-pink-400/50",
    imageFrame: "border-pink-400 shadow-[0_12px_28px_rgba(236,72,153,0.22)]",
  },
  emerald: {
    id: "emerald",
    label: "Esmeralda",
    swatch: "bg-emerald-500",
    posterBg: "bg-gradient-to-b from-[#041f18] via-[#07261d] to-[#051a14]",
    posterBorder: "border-emerald-500/40",
    titleText: "text-emerald-300",
    ribbonBg: "bg-emerald-400",
    ribbonText: "text-zinc-950",
    priceCardBg: "bg-gradient-to-br from-emerald-500 to-teal-600",
    priceCardText: "text-zinc-950",
    availableCircle:
      "bg-emerald-950/70 border-emerald-400/50 text-emerald-100 hover:bg-emerald-500/20 hover:border-emerald-300",
    selectedCircle: "bg-emerald-400 border-white text-zinc-950 ring-2 ring-emerald-300/70",
    infoPillBg: "bg-emerald-950/80 border border-emerald-500/35",
    infoPillText: "text-emerald-50",
    infoLabelText: "text-emerald-300",
    primaryButton: "bg-emerald-500 hover:bg-emerald-400 text-zinc-950",
    accentText: "text-emerald-300",
    accentRing: "ring-emerald-400/50",
    imageFrame: "border-emerald-400/70 shadow-[0_0_28px_rgba(16,185,129,0.28)]",
  },
};

export const RAFFLE_THEMES_LIST: RaffleThemeTokens[] = [
  RAFFLE_THEME_MAP.neon,
  RAFFLE_THEME_MAP.gold,
  RAFFLE_THEME_MAP.rose,
  RAFFLE_THEME_MAP.emerald,
];

export function formatBRL(value: number): string {
  const num = Number.isFinite(value) ? value : 0;
  return num.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

export function slugifyRaffleId(title: string): string {
  const base = title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return `rifa-${base || "nova"}-${Date.now().toString(36)}`;
}

/**
 * Compresses a user-selected image file into a Firestore-safe JPEG data URL (<= ~250KB).
 */
export function compressRaffleImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith("image/")) {
      reject(new Error("Selecione uma imagem válida (JPG, PNG ou WEBP)."));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Falha ao ler arquivo de imagem."));
    reader.onload = () => {
      const src = typeof reader.result === "string" ? reader.result : "";
      if (!src) {
        reject(new Error("Arquivo de imagem vazio."));
        return;
      }

      const img = new Image();
      img.onerror = () => reject(new Error("Não foi possível carregar a imagem."));
      img.onload = () => {
        const maxDim = 960;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Canvas indisponível para comprimir a imagem."));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);

        let quality = 0.82;
        let dataUrl = canvas.toDataURL("image/jpeg", quality);
        while (dataUrl.length > 360000 && quality > 0.45) {
          quality -= 0.12;
          dataUrl = canvas.toDataURL("image/jpeg", quality);
        }
        resolve(dataUrl);
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}

export function buildRaffleShareText(raffle: ImoRaffleRecord): string {
  const soldMap = raffle.soldNumbers || {};
  const availableNumbers: number[] = [];
  for (let n = 1; n <= raffle.totalNumbers; n++) {
    if (!soldMap[String(n)]) availableNumbers.push(n);
  }

  const lines: string[] = [];
  lines.push(`*RIFA IMO: ${raffle.title}*`);
  if (raffle.subtitle) lines.push(raffle.subtitle);
  lines.push("");
  if (raffle.description) {
    lines.push(raffle.description.trim());
    lines.push("");
  }
  lines.push(`Valor por número: *${formatBRL(raffle.ticketPrice)}*`);
  if (raffle.drawDateLabel) {
    lines.push(`Sorteio: *${raffle.drawDateLabel}*`);
  }
  if (raffle.pixKey) {
    lines.push(`${raffle.pixKeyType || "Chave PIX"}: *${raffle.pixKey}*`);
  }
  lines.push("");
  if (raffle.status === "drawn" && raffle.winnerNumber) {
    lines.push(
      `🏆 *RESULTADO DO SORTEIO*: Número *${raffle.winnerNumber}*${
        raffle.winnerName ? ` (${raffle.winnerName})` : ""
      }!`
    );
  } else {
    lines.push(
      `Números disponíveis: *${availableNumbers.length}* de *${raffle.totalNumbers}*`
    );
    if (availableNumbers.length > 0 && availableNumbers.length <= 40) {
      lines.push(`Livres: ${availableNumbers.join(", ")}`);
    }
  }
  return lines.join("\n");
}
