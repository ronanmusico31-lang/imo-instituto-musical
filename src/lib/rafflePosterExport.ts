import {
  formatBRL,
  type ImoRaffleRecord,
  type RaffleSoldEntry,
  type RaffleTheme,
} from "./raffles";

export type RaffleExportMode = "full" | "available" | "marked";

export interface RaffleExportOptions {
  mode: RaffleExportMode;
  showNames?: boolean;
}

export interface GeneratedRafflePoster {
  blob: Blob;
  dataUrl: string;
  filename: string;
  width: number;
  height: number;
}

interface CanvasThemePalette {
  bgTop: string;
  bgMid: string;
  bgBottom: string;
  border: string;
  titleText: string;
  ribbonBg: string;
  ribbonText: string;
  headingText: string;
  mutedText: string;
  priceStart: string;
  priceEnd: string;
  priceText: string;
  availFill: string;
  availBorder: string;
  availText: string;
  pillBg: string;
  pillBorder: string;
  pillLabel: string;
  pillText: string;
  cardBg: string;
  cardBorder: string;
  divider: string;
  imageRing: string;
  glowColor: string;
  isLight: boolean;
}

const CANVAS_THEMES: Record<RaffleTheme, CanvasThemePalette> = {
  neon: {
    bgTop: "#07152e",
    bgMid: "#0a1b36",
    bgBottom: "#061021",
    border: "rgba(56, 189, 248, 0.45)",
    titleText: "#FCD34D",
    ribbonBg: "#0EA5E9",
    ribbonText: "#09090B",
    headingText: "#FFFFFF",
    mutedText: "#CBD5E1",
    priceStart: "#E11D48",
    priceEnd: "#B91C1C",
    priceText: "#FDE047",
    availFill: "rgba(15, 23, 42, 0.88)",
    availBorder: "rgba(56, 189, 248, 0.65)",
    availText: "#E0F2FE",
    pillBg: "rgba(15, 23, 42, 0.92)",
    pillBorder: "rgba(56, 189, 248, 0.4)",
    pillLabel: "#7DD3FC",
    pillText: "#FFFFFF",
    cardBg: "rgba(2, 6, 23, 0.45)",
    cardBorder: "rgba(255, 255, 255, 0.12)",
    divider: "rgba(255, 255, 255, 0.12)",
    imageRing: "#38BDF8",
    glowColor: "rgba(14, 165, 233, 0.22)",
    isLight: false,
  },
  gold: {
    bgTop: "#09090B",
    bgMid: "#17130A",
    bgBottom: "#09090B",
    border: "rgba(245, 158, 11, 0.45)",
    titleText: "#FBBF24",
    ribbonBg: "#FBBF24",
    ribbonText: "#09090B",
    headingText: "#FFFFFF",
    mutedText: "#D4D4D8",
    priceStart: "#F59E0B",
    priceEnd: "#CA8A04",
    priceText: "#09090B",
    availFill: "rgba(24, 24, 27, 0.92)",
    availBorder: "rgba(251, 191, 36, 0.6)",
    availText: "#FEF3C7",
    pillBg: "rgba(24, 24, 27, 0.95)",
    pillBorder: "rgba(245, 158, 11, 0.4)",
    pillLabel: "#FBBF24",
    pillText: "#FFFBEB",
    cardBg: "rgba(0, 0, 0, 0.35)",
    cardBorder: "rgba(245, 158, 11, 0.2)",
    divider: "rgba(255, 255, 255, 0.12)",
    imageRing: "#FBBF24",
    glowColor: "rgba(245, 158, 11, 0.2)",
    isLight: false,
  },
  rose: {
    bgTop: "#FFF5F9",
    bgMid: "#FFFFFF",
    bgBottom: "#FFF0F6",
    border: "#F9A8D4",
    titleText: "#EC4899",
    ribbonBg: "#EC4899",
    ribbonText: "#FFFFFF",
    headingText: "#18181B",
    mutedText: "#71717A",
    priceStart: "#EC4899",
    priceEnd: "#F43F5E",
    priceText: "#FFFFFF",
    availFill: "#FFFFFF",
    availBorder: "#F472B6",
    availText: "#DB2777",
    pillBg: "#FCE7F3",
    pillBorder: "#F9A8D4",
    pillLabel: "#DB2777",
    pillText: "#831843",
    cardBg: "rgba(255, 255, 255, 0.8)",
    cardBorder: "#FBCFE8",
    divider: "rgba(236, 72, 153, 0.2)",
    imageRing: "#F472B6",
    glowColor: "rgba(236, 72, 153, 0.12)",
    isLight: true,
  },
  emerald: {
    bgTop: "#041F18",
    bgMid: "#07261D",
    bgBottom: "#051A14",
    border: "rgba(16, 185, 129, 0.45)",
    titleText: "#6EE7B7",
    ribbonBg: "#34D399",
    ribbonText: "#09090B",
    headingText: "#FFFFFF",
    mutedText: "#D1FAE5",
    priceStart: "#10B981",
    priceEnd: "#0D9488",
    priceText: "#09090B",
    availFill: "rgba(6, 78, 59, 0.72)",
    availBorder: "rgba(52, 211, 153, 0.6)",
    availText: "#ECFDF5",
    pillBg: "rgba(6, 78, 59, 0.85)",
    pillBorder: "rgba(16, 185, 129, 0.4)",
    pillLabel: "#6EE7B7",
    pillText: "#ECFDF5",
    cardBg: "rgba(0, 0, 0, 0.32)",
    cardBorder: "rgba(52, 211, 153, 0.2)",
    divider: "rgba(255, 255, 255, 0.12)",
    imageRing: "#34D399",
    glowColor: "rgba(16, 185, 129, 0.2)",
    isLight: false,
  },
};

const FONT_FAMILY =
  'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return [];
  const words = clean.split(" ");
  const lines: string[] = [];
  let current = "";

  for (let i = 0; i < words.length; i++) {
    const candidate = current ? `${current} ${words[i]}` : words[i];
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = words[i];
      if (lines.length === maxLines - 1) {
        // Fit remaining words into last line with ellipsis if needed
        let tail = [current, ...words.slice(i + 1)].join(" ");
        while (tail.length > 1 && ctx.measureText(tail).width > maxWidth) {
          tail = `${tail.slice(0, -2).trimEnd()}…`;
        }
        lines.push(tail);
        return lines;
      }
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, maxLines);
}

function truncateText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (ctx.measureText(clean).width <= maxWidth) return clean;
  let out = clean;
  while (out.length > 1 && ctx.measureText(`${out}…`).width > maxWidth) {
    out = out.slice(0, -1).trimEnd();
  }
  return `${out}…`;
}

function isSameOriginOrDataUrl(url: string): boolean {
  if (!url) return false;
  if (url.startsWith("data:") || url.startsWith("blob:") || url.startsWith("/")) {
    return true;
  }
  try {
    return new URL(url).origin === window.location.origin;
  } catch {
    return false;
  }
}

function loadImageForCanvas(url?: string): Promise<HTMLImageElement | null> {
  if (!url) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    let settled = false;
    const finish = (result: HTMLImageElement | null) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };
    const timer = window.setTimeout(() => finish(null), 5000);
    if (!isSameOriginOrDataUrl(url)) {
      img.crossOrigin = "anonymous";
    }
    img.onload = () => {
      window.clearTimeout(timer);
      finish(img);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      finish(null);
    };
    img.src = url;
  });
}

function getCircleColumns(count: number, mode: RaffleExportMode): number {
  if (mode === "available" || mode === "marked") {
    if (count <= 25) return 5;
    if (count <= 60) return 8;
    if (count <= 150) return 10;
    if (count <= 320) return 12;
    if (count <= 600) return 15;
    return 20;
  }
  if (count <= 150) return 10;
  if (count <= 320) return 12;
  if (count <= 600) return 15;
  return 20;
}

function formatNowPtBR(): string {
  const now = new Date();
  const date = now.toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
  const time = now.toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  });
  return `${date} às ${time}`;
}

function buildPosterFilename(raffle: ImoRaffleRecord, mode: RaffleExportMode): string {
  const slug = raffle.title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 36);
  const modeTag =
    mode === "available"
      ? "disponiveis"
      : mode === "marked"
      ? "marcados"
      : "cartela-completa";
  const now = new Date();
  const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(
    2,
    "0"
  )}${String(now.getDate()).padStart(2, "0")}-${String(now.getHours()).padStart(
    2,
    "0"
  )}${String(now.getMinutes()).padStart(2, "0")}`;
  return `rifa-${slug || "imo"}-${modeTag}-${stamp}.png`;
}

export async function generateRafflePosterImage(
  raffle: ImoRaffleRecord,
  options: RaffleExportOptions
): Promise<GeneratedRafflePoster> {
  const mode = options.mode;
  const showNames = Boolean(options.showNames);
  const palette = CANVAS_THEMES[raffle.theme] || CANVAS_THEMES.neon;
  const soldNumbers = raffle.soldNumbers || {};
  const total = Math.max(2, Math.round(raffle.totalNumbers || 100));

  const availableNums: number[] = [];
  const markedRows: Array<{ number: number; entry: RaffleSoldEntry }> = [];
  let paidCount = 0;
  let reservedCount = 0;

  for (let n = 1; n <= total; n++) {
    const entry = soldNumbers[String(n)];
    if (!entry) {
      availableNums.push(n);
    } else {
      markedRows.push({ number: n, entry });
      if (entry.status === "pago") paidCount++;
      else if (entry.status === "reservado") reservedCount++;
    }
  }

  // Load prize image (safe CORS fallback)
  const prizeImg = await loadImageForCanvas(raffle.imageUrl);

  // Layout geometry at crisp 1080px WhatsApp poster width
  const W = 1080;
  const PAD = 56;
  const INNER_W = W - PAD * 2;
  const OUTER_MARGIN = 22;

  // Measure title lines using a scratch canvas
  const scratch = document.createElement("canvas");
  const sCtx = scratch.getContext("2d");
  if (!sCtx) {
    throw new Error("Canvas indisponível neste navegador.");
  }

  const HEADER_LEFT_W = INNER_W - 260 - 32;
  sCtx.font = `900 44px ${FONT_FAMILY}`;
  const titleLines = wrapTextLines(sCtx, raffle.title || "Rifa IMO", HEADER_LEFT_W, 3);

  const hasSubtitle = Boolean(raffle.subtitle?.trim());
  const modeSubtitle =
    mode === "available"
      ? "Números Disponíveis"
      : mode === "marked"
      ? "Números Marcados"
      : "";

  const headerH = Math.max(
    264,
    84 + (hasSubtitle ? 58 : 0) + 34 + titleLines.length * 52 + (modeSubtitle ? 44 : 0)
  );
  const statsH = 96;
  const hasWinner = Boolean(raffle.status === "drawn" && raffle.winnerNumber);
  const winnerH = hasWinner ? 114 : 0;

  // Calculate body section height depending on mode
  const maxBodyHeightAllowed = 5600;
  let bodyH = 0;

  // Grid config for circle rendering
  const numbersToDraw =
    mode === "available"
      ? availableNums
      : mode === "marked"
      ? markedRows.map((r) => r.number)
      : Array.from({ length: total }, (_, i) => i + 1);

  const cols = getCircleColumns(Math.max(1, numbersToDraw.length), mode);
  const gap = cols >= 15 ? 8 : cols >= 12 ? 10 : 12;
  const cellSize = Math.floor((INNER_W - gap * (cols - 1)) / cols);
  const rowsCount = Math.ceil(numbersToDraw.length / cols);

  const shouldRenderNameRowsInMarked = mode === "marked" && showNames && markedRows.length > 0;
  const shouldRenderNameListInFull = mode === "full" && showNames && markedRows.length > 0;

  const listCols = 2;
  const listGapX = 16;
  const listGapY = 12;
  const listRowH = 56;
  const maxListRowsPerCol = 60; // max 120 entries in appended/marked list to keep WhatsApp image crisp
  const shownNameCount = Math.min(markedRows.length, maxListRowsPerCol * listCols);
  const truncatedNamesCount = Math.max(0, markedRows.length - shownNameCount);
  const nameListRows = Math.ceil(shownNameCount / listCols);
  const nameListBlockH =
    shownNameCount > 0
      ? 48 + nameListRows * listRowH + Math.max(0, nameListRows - 1) * listGapY + (truncatedNamesCount > 0 ? 40 : 0)
      : 0;

  const legendH = mode === "available" ? 0 : 48;

  if (mode === "available" && availableNums.length === 0) {
    bodyH = 148;
  } else if (mode === "marked" && markedRows.length === 0) {
    bodyH = 148;
  } else if (shouldRenderNameRowsInMarked) {
    bodyH = Math.min(maxBodyHeightAllowed, legendH + 14 + nameListBlockH);
  } else {
    const gridH = rowsCount * cellSize + Math.max(0, rowsCount - 1) * gap;
    bodyH = legendH + (legendH > 0 ? 18 : 0) + gridH;
    if (shouldRenderNameListInFull) {
      bodyH += 34 + nameListBlockH;
    }
    bodyH = Math.min(maxBodyHeightAllowed, bodyH);
  }

  const footerStripH = raffle.pixKey ? 186 : 148;
  const microFooterH = 52;

  const H =
    OUTER_MARGIN +
    48 + // top pad
    headerH +
    28 +
    statsH +
    (hasWinner ? 24 + winnerH : 0) +
    28 +
    bodyH +
    32 +
    footerStripH +
    24 +
    microFooterH +
    32 +
    OUTER_MARGIN;

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Não foi possível inicializar o gerador de imagem.");
  }

  // 1) Outer base background
  ctx.fillStyle = palette.isLight ? "#FDF2F8" : "#050507";
  ctx.fillRect(0, 0, W, H);

  // Poster rounded card background
  const cardX = OUTER_MARGIN;
  const cardY = OUTER_MARGIN;
  const cardW = W - OUTER_MARGIN * 2;
  const cardH = H - OUTER_MARGIN * 2;

  const bgGrad = ctx.createLinearGradient(0, cardY, 0, cardY + cardH);
  bgGrad.addColorStop(0, palette.bgTop);
  bgGrad.addColorStop(0.5, palette.bgMid);
  bgGrad.addColorStop(1, palette.bgBottom);

  ctx.save();
  roundRectPath(ctx, cardX, cardY, cardW, cardH, 40);
  ctx.fillStyle = bgGrad;
  ctx.fill();
  ctx.clip();

  // Subtle ambient glow behind prize circle (top-right)
  const glow = ctx.createRadialGradient(
    W - PAD - 130,
    cardY + 170,
    20,
    W - PAD - 130,
    cardY + 170,
    340
  );
  glow.addColorStop(0, palette.glowColor);
  glow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, cardY + 520);

  // Subtle second glow near bottom-left
  const glow2 = ctx.createRadialGradient(140, cardY + cardH - 120, 10, 140, cardY + cardH - 120, 320);
  glow2.addColorStop(0, palette.glowColor);
  glow2.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = glow2;
  ctx.fillRect(0, cardY + cardH - 460, W, 460);

  // Subtle decorative confetti dots for light rose theme (echoing user's template)
  if (palette.isLight) {
    ctx.fillStyle = "rgba(236, 72, 153, 0.22)";
    const dots = [
      [80, 90, 6], [130, 62, 4], [960, 74, 5], [990, 120, 7],
      [62, 420, 5], [1015, 480, 6], [85, cardH - 90, 7], [970, cardH - 60, 5],
    ];
    dots.forEach(([dx, dy, dr]) => {
      ctx.beginPath();
      ctx.arc(dx, dy, dr, 0, Math.PI * 2);
      ctx.fill();
    });
  }
  ctx.restore();

  // Poster border
  roundRectPath(ctx, cardX, cardY, cardW, cardH, 40);
  ctx.lineWidth = 3;
  ctx.strokeStyle = palette.border;
  ctx.stroke();

  let cursorY = cardY + 48;

  // 2) Header (Template-matched: RIFA + Ribbon + Title left, Circular Prize Photo right)
  const imgRadius = 124;
  const imgCenterX = W - PAD - imgRadius - 6;
  const imgCenterY = cursorY + imgRadius + 6;

  // Left text column
  let textY = cursorY;
  ctx.textBaseline = "top";
  ctx.textAlign = "left";
  ctx.font = `900 84px ${FONT_FAMILY}`;
  ctx.fillStyle = palette.titleText;
  ctx.fillText("RIFA", PAD, textY);
  textY += 86;

  if (hasSubtitle && raffle.subtitle) {
    ctx.font = `800 22px ${FONT_FAMILY}`;
    const subText = truncateText(ctx, raffle.subtitle, HEADER_LEFT_W - 44);
    const subW = ctx.measureText(subText).width + 38;
    roundRectPath(ctx, PAD, textY, Math.min(HEADER_LEFT_W, subW), 44, 12);
    ctx.fillStyle = palette.ribbonBg;
    ctx.fill();
    ctx.fillStyle = palette.ribbonText;
    ctx.textBaseline = "middle";
    ctx.fillText(subText, PAD + 19, textY + 23);
    textY += 58;
  }

  ctx.textBaseline = "top";
  ctx.font = `700 20px ${FONT_FAMILY}`;
  ctx.fillStyle = palette.mutedText;
  ctx.fillText("Concorra a", PAD, textY + 2);
  textY += 32;

  ctx.font = `900 44px ${FONT_FAMILY}`;
  ctx.fillStyle = palette.headingText;
  titleLines.forEach((line) => {
    ctx.fillText(line, PAD, textY);
    textY += 50;
  });

  if (modeSubtitle) {
    textY += 8;
    ctx.font = `800 20px ${FONT_FAMILY}`;
    const badgeW = ctx.measureText(modeSubtitle).width + 34;
    roundRectPath(ctx, PAD, textY, badgeW, 38, 10);
    ctx.fillStyle = mode === "available" ? "rgba(16, 185, 129, 0.2)" : "rgba(245, 158, 11, 0.22)";
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = mode === "available" ? "#10B981" : "#F59E0B";
    ctx.stroke();
    ctx.fillStyle =
      mode === "available"
        ? palette.isLight
          ? "#047857"
          : "#6EE7B7"
        : palette.isLight
        ? "#B45309"
        : "#FDE68A";
    ctx.textBaseline = "middle";
    ctx.fillText(modeSubtitle, PAD + 17, textY + 20);
  }

  // Right Circular Prize Photo
  ctx.save();
  ctx.beginPath();
  ctx.arc(imgCenterX, imgCenterY, imgRadius + 6, 0, Math.PI * 2);
  ctx.fillStyle = palette.imageRing;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(imgCenterX, imgCenterY, imgRadius, 0, Math.PI * 2);
  ctx.fillStyle = palette.isLight ? "#FFFFFF" : "#09090B";
  ctx.fill();
  ctx.clip();

  if (prizeImg) {
    // Object-cover crop inside circle
    const d = imgRadius * 2;
    const imgRatio = prizeImg.width / prizeImg.height;
    let drawW = d;
    let drawH = d;
    if (imgRatio > 1) {
      drawW = d * imgRatio;
    } else {
      drawH = d / imgRatio;
    }
    ctx.drawImage(
      prizeImg,
      imgCenterX - drawW / 2,
      imgCenterY - drawH / 2,
      drawW,
      drawH
    );
  } else {
    ctx.fillStyle = palette.mutedText;
    ctx.font = `900 32px ${FONT_FAMILY}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("IMO", imgCenterX, imgCenterY);
  }
  ctx.restore();

  cursorY += headerH + 28;

  // 3) Stats Bar (Disponíveis / Reservados / Pagos)
  const statGap = 16;
  const statW = (INNER_W - statGap * 2) / 3;
  const statItems = [
    {
      label: "DISPONÍVEIS",
      value: `${availableNums.length}`,
      sub: `de ${total}`,
      color: palette.isLight ? "#0F172A" : "#FFFFFF",
      labelColor: palette.isLight ? "#475569" : "#94A3B8",
      border: palette.cardBorder,
    },
    {
      label: "RESERVADOS",
      value: `${reservedCount}`,
      sub: reservedCount === 1 ? "número" : "números",
      color: palette.isLight ? "#B45309" : "#FCD34D",
      labelColor: palette.isLight ? "#B45309" : "#FBBF24",
      border: "rgba(245, 158, 11, 0.45)",
    },
    {
      label: "PAGOS",
      value: `${paidCount}`,
      sub: paidCount === 1 ? "número" : "números",
      color: palette.isLight ? "#047857" : "#6EE7B7",
      labelColor: palette.isLight ? "#047857" : "#34D399",
      border: "rgba(16, 185, 129, 0.45)",
    },
  ];

  statItems.forEach((st, idx) => {
    const sx = PAD + idx * (statW + statGap);
    roundRectPath(ctx, sx, cursorY, statW, statsH, 20);
    ctx.fillStyle = palette.cardBg;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = st.border;
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.font = `800 16px ${FONT_FAMILY}`;
    ctx.fillStyle = st.labelColor;
    ctx.fillText(st.label, sx + statW / 2, cursorY + 15);

    ctx.font = `900 40px ${FONT_FAMILY}`;
    const valW = ctx.measureText(st.value).width;
    ctx.font = `700 17px ${FONT_FAMILY}`;
    const subW = ctx.measureText(` ${st.sub}`).width;
    const startX = sx + (statW - (valW + subW)) / 2;

    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.font = `900 40px ${FONT_FAMILY}`;
    ctx.fillStyle = st.color;
    ctx.fillText(st.value, startX, cursorY + 76);

    ctx.font = `700 17px ${FONT_FAMILY}`;
    ctx.fillStyle = palette.mutedText;
    ctx.fillText(` ${st.sub}`, startX + valW, cursorY + 74);
  });

  cursorY += statsH + 24;

  // 4) Winner Banner (if drawn)
  if (hasWinner && raffle.winnerNumber) {
    roundRectPath(ctx, PAD, cursorY, INNER_W, winnerH, 22);
    const winGrad = ctx.createLinearGradient(PAD, cursorY, PAD + INNER_W, cursorY + winnerH);
    winGrad.addColorStop(0, "rgba(245, 158, 11, 0.25)");
    winGrad.addColorStop(1, "rgba(234, 179, 8, 0.18)");
    ctx.fillStyle = winGrad;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = "#F59E0B";
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.font = `800 18px ${FONT_FAMILY}`;
    ctx.fillStyle = palette.isLight ? "#B45309" : "#FCD34D";
    ctx.fillText("RESULTADO OFICIAL DO SORTEIO", W / 2, cursorY + 20);

    ctx.font = `900 36px ${FONT_FAMILY}`;
    ctx.fillStyle = palette.headingText;
    const winText = `Número ${raffle.winnerNumber}${
      raffle.winnerName ? ` · ${raffle.winnerName}` : ""
    }`;
    ctx.fillText(truncateText(ctx, winText, INNER_W - 48), W / 2, cursorY + 52);

    cursorY += winnerH + 24;
  } else {
    cursorY += 4;
  }

  // Divider
  ctx.beginPath();
  ctx.moveTo(PAD, cursorY);
  ctx.lineTo(W - PAD, cursorY);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = palette.divider;
  ctx.stroke();
  cursorY += 26;

  // Helper to draw legend row
  const drawLegend = (y: number) => {
    const items: Array<{ label: string; fill: string; stroke: string }> = [];
    if (mode === "full") {
      items.push({
        label: "Disponível",
        fill: palette.availFill,
        stroke: palette.availBorder,
      });
    }
    items.push({
      label: "Reservado",
      fill: "#FBBF24",
      stroke: "#FEF08A",
    });
    items.push({
      label: "Pago",
      fill: "#10B981",
      stroke: "#A7F3D0",
    });
    if (hasWinner) {
      items.push({
        label: "Ganhador",
        fill: "#FDE047",
        stroke: "#B45309",
      });
    }

    let lx = PAD;
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.font = `700 20px ${FONT_FAMILY}`;

    items.forEach((it) => {
      ctx.beginPath();
      ctx.arc(lx + 11, y + 18, 11, 0, Math.PI * 2);
      ctx.fillStyle = it.fill;
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = it.stroke;
      ctx.stroke();

      ctx.fillStyle = palette.mutedText;
      ctx.fillText(it.label, lx + 30, y + 19);
      lx += 30 + ctx.measureText(it.label).width + 32;
    });
  };

  // Helper to draw 2-column participant list
  const drawParticipantsList = (startY: number, headingText: string) => {
    let py = startY;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.font = `900 22px ${FONT_FAMILY}`;
    ctx.fillStyle = palette.headingText;
    ctx.fillText(headingText, PAD, py);
    py += 40;

    const colW = (INNER_W - listGapX) / listCols;
    for (let i = 0; i < shownNameCount; i++) {
      const row = Math.floor(i / listCols);
      const col = i % listCols;
      const item = markedRows[i];
      const rx = PAD + col * (colW + listGapX);
      const ry = py + row * (listRowH + listGapY);
      const isPaid = item.entry.status === "pago";

      roundRectPath(ctx, rx, ry, colW, listRowH, 14);
      ctx.fillStyle = palette.cardBg;
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = isPaid
        ? "rgba(16, 185, 129, 0.48)"
        : "rgba(245, 158, 11, 0.5)";
      ctx.stroke();

      // Number circle inside row
      ctx.beginPath();
      ctx.arc(rx + 28, ry + listRowH / 2, 19, 0, Math.PI * 2);
      ctx.fillStyle = isPaid ? "#10B981" : "#FBBF24";
      ctx.fill();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = `900 ${item.number >= 1000 ? 12 : 16}px ${FONT_FAMILY}`;
      ctx.fillStyle = "#09090B";
      ctx.fillText(String(item.number), rx + 28, ry + listRowH / 2 + 1);

      // Status pill right
      const tag = isPaid ? "PAGO" : "RESERV.";
      ctx.font = `800 13px ${FONT_FAMILY}`;
      const tagW = ctx.measureText(tag).width + 18;
      roundRectPath(ctx, rx + colW - tagW - 12, ry + 15, tagW, 26, 7);
      ctx.fillStyle = isPaid ? "rgba(16, 185, 129, 0.2)" : "rgba(245, 158, 11, 0.2)";
      ctx.fill();
      ctx.textAlign = "center";
      ctx.fillStyle = isPaid
        ? palette.isLight
          ? "#047857"
          : "#6EE7B7"
        : palette.isLight
        ? "#B45309"
        : "#FCD34D";
      ctx.fillText(tag, rx + colW - tagW / 2 - 12, ry + listRowH / 2 + 1);

      // Buyer name
      ctx.textAlign = "left";
      ctx.font = `700 19px ${FONT_FAMILY}`;
      ctx.fillStyle = palette.headingText;
      const maxNameW = colW - 60 - tagW - 26;
      const displayName = truncateText(ctx, item.entry.buyerName || "Participante", maxNameW);
      ctx.fillText(displayName, rx + 58, ry + listRowH / 2 + 1);
    }

    if (truncatedNamesCount > 0) {
      py += nameListRows * (listRowH + listGapY) + 4;
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.font = `700 17px ${FONT_FAMILY}`;
      ctx.fillStyle = palette.mutedText;
      ctx.fillText(
        `+ ${truncatedNamesCount} outros números marcados no aplicativo`,
        W / 2,
        py
      );
    }
  };

  // 5) Body Content
  if (mode === "available" && availableNums.length === 0) {
    roundRectPath(ctx, PAD, cursorY, INNER_W, bodyH, 24);
    ctx.fillStyle = palette.cardBg;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#10B981";
    ctx.stroke();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `900 32px ${FONT_FAMILY}`;
    ctx.fillStyle = palette.headingText;
    ctx.fillText("Rifa Esgotada!", W / 2, cursorY + bodyH / 2 - 18);
    ctx.font = `600 21px ${FONT_FAMILY}`;
    ctx.fillStyle = palette.mutedText;
    ctx.fillText("Todos os números já foram reservados ou pagos.", W / 2, cursorY + bodyH / 2 + 24);
  } else if (mode === "marked" && markedRows.length === 0) {
    roundRectPath(ctx, PAD, cursorY, INNER_W, bodyH, 24);
    ctx.fillStyle = palette.cardBg;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = palette.cardBorder;
    ctx.stroke();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `900 28px ${FONT_FAMILY}`;
    ctx.fillStyle = palette.headingText;
    ctx.fillText("Nenhum número marcado ainda", W / 2, cursorY + bodyH / 2 - 16);
    ctx.font = `600 20px ${FONT_FAMILY}`;
    ctx.fillStyle = palette.mutedText;
    ctx.fillText("Todos os números estão disponíveis!", W / 2, cursorY + bodyH / 2 + 22);
  } else if (shouldRenderNameRowsInMarked) {
    drawLegend(cursorY);
    drawParticipantsList(cursorY + legendH + 14, `Lista de Números Marcados (${markedRows.length})`);
  } else {
    let gridStartY = cursorY;
    if (legendH > 0) {
      drawLegend(cursorY);
      gridStartY += legendH + 18;
    }

    const totalGridW = cols * cellSize + (cols - 1) * gap;
    const gridOffsetX = PAD + (INNER_W - totalGridW) / 2;

    const fontSize =
      cellSize >= 96
        ? 34
        : cellSize >= 74
        ? 28
        : cellSize >= 56
        ? 23
        : cellSize >= 42
        ? 18
        : 14;

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    numbersToDraw.forEach((num, idx) => {
      const r = Math.floor(idx / cols);
      const c = idx % cols;
      const cx = gridOffsetX + c * (cellSize + gap) + cellSize / 2;
      const cy = gridStartY + r * (cellSize + gap) + cellSize / 2;
      const radius = cellSize / 2 - 2;

      const entry = soldNumbers[String(num)];
      const isWinner = hasWinner && raffle.winnerNumber === num;

      if (isWinner) {
        ctx.beginPath();
        ctx.arc(cx, cy, radius + 3, 0, Math.PI * 2);
        ctx.fillStyle = "#F59E0B";
        ctx.fill();
      }

      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);

      if (isWinner) {
        ctx.fillStyle = "#FDE047";
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = "#B45309";
        ctx.stroke();
      } else if (entry?.status === "pago") {
        ctx.fillStyle = "#10B981";
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = "#A7F3D0";
        ctx.stroke();
      } else if (entry?.status === "reservado") {
        ctx.fillStyle = "#FBBF24";
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = "#FEF08A";
        ctx.stroke();
      } else {
        ctx.fillStyle = palette.availFill;
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = palette.availBorder;
        ctx.stroke();
      }

      const numStr = String(num);
      const adjustedFont = numStr.length >= 4 ? Math.max(11, fontSize - 5) : numStr.length === 3 ? Math.max(13, fontSize - 3) : fontSize;
      ctx.font = `900 ${adjustedFont}px ${FONT_FAMILY}`;
      ctx.fillStyle =
        isWinner || entry?.status === "pago" || entry?.status === "reservado"
          ? "#09090B"
          : palette.availText;
      ctx.fillText(numStr, cx, cy + 1);
    });

    if (shouldRenderNameListInFull) {
      const gridH = rowsCount * cellSize + Math.max(0, rowsCount - 1) * gap;
      drawParticipantsList(gridStartY + gridH + 34, `Números Marcados (${markedRows.length})`);
    }
  }

  cursorY += bodyH + 32;

  // 6) Bottom Template Strip (Sorteio + Chave PIX left, Cada Número right)
  const leftStripW = Math.round(INNER_W * 0.6);
  const rightStripW = INNER_W - leftStripW - 20;

  if (raffle.pixKey) {
    // Top left pill: SORTEIO
    roundRectPath(ctx, PAD, cursorY, leftStripW, 84, 22);
    ctx.fillStyle = palette.pillBg;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = palette.pillBorder;
    ctx.stroke();

    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.font = `800 16px ${FONT_FAMILY}`;
    ctx.fillStyle = palette.pillLabel;
    ctx.fillText("SORTEIO", PAD + 26, cursorY + 16);

    ctx.font = `900 26px ${FONT_FAMILY}`;
    ctx.fillStyle = palette.pillText;
    ctx.fillText(
      truncateText(ctx, raffle.drawDateLabel || "A definir", leftStripW - 52),
      PAD + 26,
      cursorY + 40
    );

    // Bottom left pill: CHAVE PIX
    roundRectPath(ctx, PAD, cursorY + 100, leftStripW, 86, 22);
    ctx.fillStyle = palette.pillBg;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = palette.pillBorder;
    ctx.stroke();

    ctx.font = `800 16px ${FONT_FAMILY}`;
    ctx.fillStyle = palette.pillLabel;
    ctx.fillText(
      truncateText(ctx, (raffle.pixKeyType || "Chave PIX").toUpperCase(), leftStripW - 52),
      PAD + 26,
      cursorY + 116
    );

    ctx.font = `900 25px ${FONT_FAMILY}`;
    ctx.fillStyle = palette.pillText;
    ctx.fillText(
      truncateText(ctx, raffle.pixKey, leftStripW - 52),
      PAD + 26,
      cursorY + 141
    );
  } else {
    roundRectPath(ctx, PAD, cursorY, leftStripW, footerStripH, 24);
    ctx.fillStyle = palette.pillBg;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = palette.pillBorder;
    ctx.stroke();

    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.font = `800 18px ${FONT_FAMILY}`;
    ctx.fillStyle = palette.pillLabel;
    ctx.fillText("SORTEIO", PAD + 28, cursorY + 34);

    ctx.font = `900 32px ${FONT_FAMILY}`;
    ctx.fillStyle = palette.pillText;
    ctx.fillText(
      truncateText(ctx, raffle.drawDateLabel || "A definir", leftStripW - 56),
      PAD + 28,
      cursorY + 66
    );
  }

  // Right price card
  const priceX = PAD + leftStripW + 20;
  roundRectPath(ctx, priceX, cursorY, rightStripW, footerStripH, 26);
  const priceGrad = ctx.createLinearGradient(priceX, cursorY, priceX + rightStripW, cursorY + footerStripH);
  priceGrad.addColorStop(0, palette.priceStart);
  priceGrad.addColorStop(1, palette.priceEnd);
  ctx.fillStyle = priceGrad;
  ctx.fill();

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `800 20px ${FONT_FAMILY}`;
  ctx.fillStyle = palette.priceText;
  ctx.globalAlpha = 0.92;
  ctx.fillText("CADA NÚMERO", priceX + rightStripW / 2, cursorY + footerStripH / 2 - 28);
  ctx.globalAlpha = 1;

  ctx.font = `900 56px ${FONT_FAMILY}`;
  ctx.fillStyle = palette.priceText;
  ctx.fillText(
    formatBRL(raffle.ticketPrice),
    priceX + rightStripW / 2,
    cursorY + footerStripH / 2 + 22
  );

  cursorY += footerStripH + 24;

  // 7) Micro timestamp footer so WhatsApp contacts see it's fresh
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `700 18px ${FONT_FAMILY}`;
  ctx.fillStyle = palette.mutedText;
  const contactPart = raffle.contactPhone?.trim()
    ? `  ·  Reservas: ${raffle.contactPhone.trim()}`
    : "";
  ctx.fillText(
    `Rifas IMO  ·  Atualizado em ${formatNowPtBR()}${contactPart}`,
    W / 2,
    cursorY + microFooterH / 2
  );

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b) resolve(b);
        else reject(new Error("Falha ao gerar arquivo PNG."));
      },
      "image/png",
      0.95
    );
  });

  const dataUrl = canvas.toDataURL("image/png");
  return {
    blob,
    dataUrl,
    filename: buildPosterFilename(raffle, mode),
    width: W,
    height: H,
  };
}

export function triggerPosterDownload(blob: Blob, filename: string): void {
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = filename;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
}
