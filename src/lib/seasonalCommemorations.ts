export type AcademicEventCategory =
  | "academico"
  | "cultural"
  | "musica"
  | "entretenimento"
  | "workshop"
  | "recesso";

export type SeasonalKind = "feriado" | "estacao" | "musica" | "comemoracao";

export interface AcademicEventItem {
  id: string;
  title: string;
  dateStr: string; // YYYY-MM-DD
  endDateStr?: string; // YYYY-MM-DD
  time?: string;
  category: AcademicEventCategory;
  location?: string;
  description?: string;
  link?: string;
  highlight?: boolean;
  createdAt?: string;
  updatedAt?: string;
  createdBy?: string;
  // Client-only metadata for built-in seasonal & commemorative dates
  isSeasonal?: boolean;
  seasonalKind?: SeasonalKind;
  seasonalBadgeLabel?: string;
}

export type SeasonId = "verao" | "outono" | "inverno" | "primavera";

export interface MonthSeasonalContext {
  seasonId: SeasonId;
  seasonName: string;
  seasonEmoji: string;
  seasonPeriod: string;
  campaignTitle: string;
  campaignSummary: string;
  bannerGradientClass: string;
  pillClass: string;
  accentTextClass: string;
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function formatDateYmd(year: number, monthIndex: number, day: number): string {
  const d = new Date(year, monthIndex, day);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

/**
 * Calcula o Domingo de Páscoa (calendário gregoriano) usando algoritmo de Meeus/Jones/Butcher.
 */
export function getEasterDate(year: number): Date {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31); // 3=Mar, 4=Abr
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month - 1, day);
}

function addDays(base: Date, offset: number): Date {
  return new Date(base.getFullYear(), base.getMonth(), base.getDate() + offset);
}

function getNthWeekdayOfMonth(
  year: number,
  monthIndex: number,
  weekday: number, // 0=Dom .. 6=Sab
  nth: number // 1-based
): Date {
  const firstDay = new Date(year, monthIndex, 1).getDay();
  const delta = (weekday - firstDay + 7) % 7;
  const day = 1 + delta + (nth - 1) * 7;
  return new Date(year, monthIndex, day);
}

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

const SEASON_STYLES: Record<
  SeasonId,
  {
    seasonName: string;
    seasonEmoji: string;
    seasonPeriod: string;
    bannerGradientClass: string;
    pillClass: string;
    accentTextClass: string;
  }
> = {
  verao: {
    seasonName: "Verão",
    seasonEmoji: "☀️",
    seasonPeriod: "21/12 a 20/03",
    bannerGradientClass:
      "from-amber-950/55 via-orange-950/35 to-zinc-900 border-amber-500/35",
    pillClass: "bg-amber-500/20 text-amber-200 border-amber-400/35",
    accentTextClass: "text-amber-300",
  },
  outono: {
    seasonName: "Outono",
    seasonEmoji: "🍂",
    seasonPeriod: "20/03 a 21/06",
    bannerGradientClass:
      "from-orange-950/55 via-rose-950/30 to-zinc-900 border-orange-500/35",
    pillClass: "bg-orange-500/20 text-orange-200 border-orange-400/35",
    accentTextClass: "text-orange-300",
  },
  inverno: {
    seasonName: "Inverno",
    seasonEmoji: "❄️",
    seasonPeriod: "21/06 a 22/09",
    bannerGradientClass:
      "from-cyan-950/55 via-slate-900 to-zinc-900 border-cyan-500/35",
    pillClass: "bg-cyan-500/20 text-cyan-200 border-cyan-400/35",
    accentTextClass: "text-cyan-300",
  },
  primavera: {
    seasonName: "Primavera",
    seasonEmoji: "🌸",
    seasonPeriod: "22/09 a 21/12",
    bannerGradientClass:
      "from-emerald-950/50 via-purple-950/35 to-zinc-900 border-emerald-500/35",
    pillClass: "bg-emerald-500/20 text-emerald-200 border-emerald-400/35",
    accentTextClass: "text-emerald-300",
  },
};

const MONTHLY_CAMPAIGNS: Array<{
  campaignTitle: string;
  campaignSummary: string;
  primarySeason: SeasonId;
}> = [
  {
    primarySeason: "verao",
    campaignTitle: "Janeiro Branco • Férias de Verão",
    campaignSummary:
      "Mês de conscientização sobre saúde mental, planejamento anual, Dia da Bossa Nova e férias escolares de verão.",
  },
  {
    primarySeason: "verao",
    campaignTitle: "Fevereiro Roxo & Laranja • Carnaval & Volta às Aulas",
    campaignSummary:
      "Temporada de Carnaval, cultura popular brasileira, Dia Mundial do Rádio e início do semestre letivo.",
  },
  {
    primarySeason: "outono",
    campaignTitle: "Março Lilás & Azul-Marinho • Chegada do Outono",
    campaignSummary:
      "Mês da Mulher, Dia Mundial da Audição, Dia da Água, Teatro/Circo e Equinócio de Outono no Hemisfério Sul.",
  },
  {
    primarySeason: "outono",
    campaignTitle: "Abril Azul & Verde • Voz, Choro, Jazz e Páscoa",
    campaignSummary:
      "Mês repleto de datas musicais (Voz, Choro, Dança, Jazz), Dia dos Povos Indígenas, Tiradentes e celebrações de Páscoa.",
  },
  {
    primarySeason: "outono",
    campaignTitle: "Maio Amarelo • Trabalho, Família & Dia das Mães",
    campaignSummary:
      "Mês do Trabalhador, Dia do Sertanejo, Língua Portuguesa, Dia das Mães e campanhas de valorização da vida.",
  },
  {
    primarySeason: "inverno",
    campaignTitle: "Junho Vermelho • Festas Juninas & Chegada do Inverno",
    campaignSummary:
      "Ciclo junino (Santo Antônio, São João e São Pedro), Dia dos Namorados, Festa da Música e Solstício de Inverno.",
  },
  {
    primarySeason: "inverno",
    campaignTitle: "Julho Amarelo • Férias de Inverno & Dia do Rock",
    campaignSummary:
      "Temporada de recesso escolar de inverno, Dia Mundial do Rock, Dia do Amigo e Dia dos Avós.",
  },
  {
    primarySeason: "inverno",
    campaignTitle: "Agosto Lilás & Dourado • Estudante, Folclore & Pais",
    campaignSummary:
      "Dia Nacional do Maracatu, Dia do Estudante, Dia dos Pais, Folclore Brasileiro e Cultura Popular.",
  },
  {
    primarySeason: "primavera",
    campaignTitle: "Setembro Amarelo & Verde • Primavera & Independência",
    campaignSummary:
      "Valorização da vida, Independência do Brasil, Dia da Árvore, Equinócio da Primavera e Dia do Rádio / MPB.",
  },
  {
    primarySeason: "primavera",
    campaignTitle: "Outubro Rosa • Música, Crianças & Professores",
    campaignSummary:
      "Dia Internacional da Música (01/10), Compositor Brasileiro, Dia das Crianças, Dia dos Professores e Dia do Livro.",
  },
  {
    primarySeason: "primavera",
    campaignTitle: "Novembro Azul • Dia do Músico & Consciência Negra",
    campaignSummary:
      "Dia Nacional da Cultura, Proclamação da República, Dia da Consciência Negra, Santa Cecília (Dia do Músico) e Black Friday.",
  },
  {
    primarySeason: "verao",
    campaignTitle: "Dezembro Vermelho & Laranja • Samba, Forró, Verão & Natal",
    campaignSummary:
      "Dia Nacional do Samba, Dia do Forró, chegada do Verão, confraternizações de Natal e Ano Novo.",
  },
];

export function getSeasonAndCampaignForMonth(monthIndex: number): MonthSeasonalContext {
  const safeIdx = ((monthIndex % 12) + 12) % 12;
  const info = MONTHLY_CAMPAIGNS[safeIdx];
  const style = SEASON_STYLES[info.primarySeason];
  return {
    seasonId: info.primarySeason,
    seasonName: style.seasonName,
    seasonEmoji: style.seasonEmoji,
    seasonPeriod: style.seasonPeriod,
    campaignTitle: info.campaignTitle,
    campaignSummary: info.campaignSummary,
    bannerGradientClass: style.bannerGradientClass,
    pillClass: style.pillClass,
    accentTextClass: style.accentTextClass,
  };
}

interface FixedDateSpec {
  month: number; // 1..12
  day: number;
  title: string;
  category: AcademicEventCategory;
  kind: SeasonalKind;
  description: string;
  highlight?: boolean;
}

const FIXED_COMMEMORATIONS: FixedDateSpec[] = [
  // === JANEIRO ===
  {
    month: 1,
    day: 1,
    title: "Confraternização Universal (Ano Novo)",
    category: "recesso",
    kind: "feriado",
    description: "Feriado nacional de início do novo ano e celebração da paz universal.",
    highlight: true,
  },
  {
    month: 1,
    day: 4,
    title: "Dia Mundial do Braille",
    category: "academico",
    kind: "comemoracao",
    description: "Data de conscientização sobre acessibilidade, inclusão e leitura tátil.",
  },
  {
    month: 1,
    day: 6,
    title: "Dia de Reis / Folia de Reis",
    category: "cultural",
    kind: "comemoracao",
    description: "Celebração tradicional da cultura popular brasileira com cantos e cortejos musicais.",
  },
  {
    month: 1,
    day: 7,
    title: "Dia do Leitor",
    category: "academico",
    kind: "comemoracao",
    description: "Homenagem à leitura, à pesquisa e ao estudo contínuo.",
  },
  {
    month: 1,
    day: 8,
    title: "Dia Nacional da Fotografia e do Fotógrafo",
    category: "cultural",
    kind: "comemoracao",
    description: "Celebração da arte fotográfica e do registro visual cultural.",
  },
  {
    month: 1,
    day: 11,
    title: "Dia Internacional do Obrigado",
    category: "entretenimento",
    kind: "comemoracao",
    description: "Data simbólica dedicada à gratidão entre familiares, amigos, alunos e professores.",
  },
  {
    month: 1,
    day: 19,
    title: "Dia do Cabeleireiro e da Estética",
    category: "entretenimento",
    kind: "comemoracao",
    description: "Homenagem aos profissionais da beleza e cuidados pessoais.",
  },
  {
    month: 1,
    day: 20,
    title: "Dia Nacional do Fusca & Dia de São Sebastião",
    category: "cultural",
    kind: "comemoracao",
    description: "Data cultural tradicional celebrada em diversas cidades brasileiras.",
  },
  {
    month: 1,
    day: 21,
    title: "Dia Mundial da Religião & Combate à Intolerância Religiosa",
    category: "cultural",
    kind: "comemoracao",
    description: "Promoção do diálogo, respeito e convivência pacífica entre crenças.",
  },
  {
    month: 1,
    day: 24,
    title: "Dia Internacional da Educação",
    category: "academico",
    kind: "comemoracao",
    description: "Data instituída pela ONU para destacar o papel transformador do ensino.",
    highlight: true,
  },
  {
    month: 1,
    day: 25,
    title: "Dia Nacional da Bossa Nova",
    category: "musica",
    kind: "musica",
    description: "Homenagem ao nascimento de Tom Jobim e a um dos movimentos musicais mais influentes do Brasil.",
    highlight: true,
  },
  {
    month: 1,
    day: 29,
    title: "Dia Nacional da Visibilidade Trans",
    category: "cultural",
    kind: "comemoracao",
    description: "Data de respeito, cidadania e direitos humanos no Brasil.",
  },
  {
    month: 1,
    day: 30,
    title: "Dia da Saudade",
    category: "cultural",
    kind: "comemoracao",
    description: "Celebração cultural de uma das palavras mais poéticas e musicais da língua portuguesa.",
  },

  // === FEVEREIRO ===
  {
    month: 2,
    day: 1,
    title: "Dia do Publicitário",
    category: "cultural",
    kind: "comemoracao",
    description: "Homenagem aos profissionais da criação, comunicação e mídia.",
  },
  {
    month: 2,
    day: 2,
    title: "Dia de Iemanjá",
    category: "cultural",
    kind: "comemoracao",
    description: "Tradicional manifestação cultural, musical e religiosa afro-brasileira.",
  },
  {
    month: 2,
    day: 4,
    title: "Dia Mundial de Combate ao Câncer",
    category: "academico",
    kind: "comemoracao",
    description: "Campanha global de prevenção, informação e solidariedade.",
  },
  {
    month: 2,
    day: 11,
    title: "Dia Internacional das Mulheres e Meninas na Ciência",
    category: "academico",
    kind: "comemoracao",
    description: "Incentivo à presença feminina na pesquisa, tecnologia e educação.",
  },
  {
    month: 2,
    day: 13,
    title: "Dia Mundial do Rádio",
    category: "musica",
    kind: "musica",
    description: "Celebração da UNESCO ao meio que difunde música, cultura e informação há mais de um século.",
    highlight: true,
  },
  {
    month: 2,
    day: 14,
    title: "Dia da Amizade / Valentine's Day (Internacional)",
    category: "entretenimento",
    kind: "comemoracao",
    description: "Data internacional de celebração do carinho, amizade e romance.",
  },
  {
    month: 2,
    day: 16,
    title: "Dia do Repórter",
    category: "cultural",
    kind: "comemoracao",
    description: "Homenagem aos jornalistas e repórteres culturais.",
  },
  {
    month: 2,
    day: 19,
    title: "Dia do Esportista",
    category: "entretenimento",
    kind: "comemoracao",
    description: "Incentivo ao esporte, disciplina e bem-estar físico.",
  },
  {
    month: 2,
    day: 21,
    title: "Dia Internacional da Língua Materna",
    category: "academico",
    kind: "comemoracao",
    description: "Valorização da diversidade linguística e cultural dos povos.",
  },
  {
    month: 2,
    day: 27,
    title: "Dia Nacional do Livro Didático",
    category: "academico",
    kind: "comemoracao",
    description: "Importância dos materiais de estudo e partituras na formação acadêmica.",
  },

  // === MARÇO ===
  {
    month: 3,
    day: 3,
    title: "Dia Mundial da Audição (OMS)",
    category: "musica",
    kind: "musica",
    description: "Data fundamental para músicos e estudantes sobre cuidados com a saúde auditiva.",
    highlight: true,
  },
  {
    month: 3,
    day: 8,
    title: "Dia Internacional da Mulher",
    category: "cultural",
    kind: "comemoracao",
    description: "Celebração das conquistas históricas, sociais, educacionais e artísticas das mulheres.",
    highlight: true,
  },
  {
    month: 3,
    day: 12,
    title: "Dia do Bibliotecário",
    category: "academico",
    kind: "comemoracao",
    description: "Homenagem aos guardiões dos acervos literários e musicais.",
  },
  {
    month: 3,
    day: 14,
    title: "Dia Nacional da Poesia & Dia do Pi",
    category: "cultural",
    kind: "comemoracao",
    description: "Celebração da poesia brasileira e da matemática em homenagem a Castro Alves.",
  },
  {
    month: 3,
    day: 15,
    title: "Dia da Escola & Dia Mundial do Consumidor",
    category: "academico",
    kind: "comemoracao",
    description: "Valorização dos espaços de ensino e cidadania.",
  },
  {
    month: 3,
    day: 19,
    title: "Dia de São José & Dia do Artesão",
    category: "cultural",
    kind: "comemoracao",
    description: "Homenagem ao trabalho manual, luteria e artesanato cultural.",
  },
  {
    month: 3,
    day: 20,
    title: "Início do Outono no Hemisfério Sul (Equinócio)",
    category: "cultural",
    kind: "estacao",
    description: "Transição sazonal marcando a chegada do Outono no Brasil (dias e noites equilibrados).",
    highlight: true,
  },
  {
    month: 3,
    day: 21,
    title: "Dia Internacional contra a Discriminação Racial & Dia da Síndrome de Down",
    category: "academico",
    kind: "comemoracao",
    description: "Data de respeito, inclusão social e igualdade de oportunidades.",
  },
  {
    month: 3,
    day: 22,
    title: "Dia Mundial da Água",
    category: "cultural",
    kind: "comemoracao",
    description: "Conscientização global sobre a preservação dos recursos hídricos.",
  },
  {
    month: 3,
    day: 26,
    title: "Dia do Cacau & Aniversário do Mercosul",
    category: "cultural",
    kind: "comemoracao",
    description: "Integração cultural e econômica sul-americana.",
  },
  {
    month: 3,
    day: 27,
    title: "Dia Mundial do Teatro & Dia Nacional do Circo",
    category: "entretenimento",
    kind: "comemoracao",
    description: "Celebração das artes cênicas, dramaturgia, música incidental e espetáculos populares.",
    highlight: true,
  },

  // === ABRIL ===
  {
    month: 4,
    day: 1,
    title: "Dia da Mentira",
    category: "entretenimento",
    kind: "comemoracao",
    description: "Data tradicional de humor e brincadeiras populares.",
  },
  {
    month: 4,
    day: 2,
    title: "Dia Mundial de Conscientização do Autismo & Livro Infantil",
    category: "academico",
    kind: "comemoracao",
    description: "Campanha Abril Azul pela inclusão e incentivo à leitura desde a infância.",
  },
  {
    month: 4,
    day: 7,
    title: "Dia Mundial da Saúde & Dia do Jornalista",
    category: "academico",
    kind: "comemoracao",
    description: "Promoção da saúde física, mental e da imprensa.",
  },
  {
    month: 4,
    day: 9,
    title: "Dia Nacional da Biblioteca",
    category: "academico",
    kind: "comemoracao",
    description: "Estímulo à leitura e ao conhecimento.",
  },
  {
    month: 4,
    day: 13,
    title: "Dia do Beijo & Dia do Jovem",
    category: "entretenimento",
    kind: "comemoracao",
    description: "Celebração do afeto e da juventude.",
  },
  {
    month: 4,
    day: 15,
    title: "Dia Mundial da Arte",
    category: "cultural",
    kind: "comemoracao",
    description: "Data comemorada no aniversário de Leonardo da Vinci celebrando todas as expressões artísticas.",
    highlight: true,
  },
  {
    month: 4,
    day: 16,
    title: "Dia Mundial da Voz",
    category: "musica",
    kind: "musica",
    description: "Data essencial para cantores, professores e comunicadores celebrarem a saúde vocal.",
    highlight: true,
  },
  {
    month: 4,
    day: 18,
    title: "Dia Nacional do Livro Infantil (Monteiro Lobato)",
    category: "academico",
    kind: "comemoracao",
    description: "Homenagem à literatura infantojuvenil brasileira.",
  },
  {
    month: 4,
    day: 19,
    title: "Dia dos Povos Indígenas",
    category: "cultural",
    kind: "comemoracao",
    description: "Valorização das culturas, cantos, línguas e tradições dos povos originários.",
  },
  {
    month: 4,
    day: 21,
    title: "Dia de Tiradentes",
    category: "recesso",
    kind: "feriado",
    description: "Feriado nacional em memória de Joaquim José da Silva Xavier e da Inconfidência Mineira.",
    highlight: true,
  },
  {
    month: 4,
    day: 22,
    title: "Descobrimento do Brasil & Dia da Terra",
    category: "cultural",
    kind: "comemoracao",
    description: "Marco histórico nacional e data mundial de cuidado ambiental.",
  },
  {
    month: 4,
    day: 23,
    title: "Dia Nacional do Choro & Dia Mundial do Livro",
    category: "musica",
    kind: "musica",
    description: "Homenagem a Pixinguinha e ao primeiro gênero musical urbano tipicamente brasileiro.",
    highlight: true,
  },
  {
    month: 4,
    day: 28,
    title: "Dia da Educação",
    category: "academico",
    kind: "comemoracao",
    description: "Data dedicada ao fortalecimento de escolas, professores e estudantes.",
  },
  {
    month: 4,
    day: 29,
    title: "Dia Internacional da Dança",
    category: "cultural",
    kind: "musica",
    description: "União entre ritmo, expressão corporal e música celebrada em todo o mundo.",
  },
  {
    month: 4,
    day: 30,
    title: "Dia Internacional do Jazz (UNESCO)",
    category: "musica",
    kind: "musica",
    description: "Celebração mundial da improvisação, harmonia e intercâmbio musical.",
    highlight: true,
  },

  // === MAIO ===
  {
    month: 5,
    day: 1,
    title: "Dia Mundial do Trabalho",
    category: "recesso",
    kind: "feriado",
    description: "Feriado nacional em homenagem a todos os trabalhadores e trabalhadoras.",
    highlight: true,
  },
  {
    month: 5,
    day: 3,
    title: "Dia do Sertanejo",
    category: "musica",
    kind: "musica",
    description: "Homenagem à viola caipira, às modas de viola e à tradição sertaneja brasileira.",
  },
  {
    month: 5,
    day: 5,
    title: "Dia Mundial da Língua Portuguesa",
    category: "academico",
    kind: "comemoracao",
    description: "Celebração oficial da UNESCO ao idioma falado nos países lusófonos.",
  },
  {
    month: 5,
    day: 8,
    title: "Dia do Artista Plástico & Dia da Vitória",
    category: "cultural",
    kind: "comemoracao",
    description: "Homenagem aos artistas visuais, à expressão criativa e à paz mundial.",
  },
  {
    month: 5,
    day: 13,
    title: "Dia da Abolição da Escravatura & Dia do Automóvel",
    category: "cultural",
    kind: "comemoracao",
    description: "Marco histórico da memória nacional e cidadania no Brasil.",
  },
  {
    month: 5,
    day: 15,
    title: "Dia Internacional da Família",
    category: "entretenimento",
    kind: "comemoracao",
    description: "Celebração dos vínculos familiares e comunitários.",
  },
  {
    month: 5,
    day: 18,
    title: "Dia Internacional dos Museus & Luta Antimanicomial",
    category: "cultural",
    kind: "comemoracao",
    description: "Incentivo à visitação cultural e preservação histórica.",
  },
  {
    month: 5,
    day: 22,
    title: "Dia do Abraço",
    category: "entretenimento",
    kind: "comemoracao",
    description: "Data simbólica de afeto, acolhimento e amizade.",
  },
  {
    month: 5,
    day: 25,
    title: "Dia do Orgulho Nerd / Dia da Indústria",
    category: "entretenimento",
    kind: "comemoracao",
    description: "Cultura pop, games, trilhas sonoras, cinema e literatura fantástica.",
  },
  {
    month: 5,
    day: 31,
    title: "Dia Mundial sem Tabaco & Dia do Comissário de Voo",
    category: "academico",
    kind: "comemoracao",
    description: "Campanha mundial de saúde respiratória e bem-estar.",
  },

  // === JUNHO ===
  {
    month: 6,
    day: 5,
    title: "Dia Mundial do Meio Ambiente",
    category: "cultural",
    kind: "comemoracao",
    description: "Data global da ONU pela preservação da natureza e sustentabilidade.",
  },
  {
    month: 6,
    day: 9,
    title: "Dia da Imunização & Dia do Tenista",
    category: "academico",
    kind: "comemoracao",
    description: "Conscientização sobre saúde preventiva.",
  },
  {
    month: 6,
    day: 12,
    title: "Dia dos Namorados no Brasil",
    category: "entretenimento",
    kind: "comemoracao",
    description: "Celebração romântica tradicional com serenatas, jantares e músicas apaixonadas.",
    highlight: true,
  },
  {
    month: 6,
    day: 13,
    title: "Dia de Santo Antônio (Abertura das Festas Juninas)",
    category: "cultural",
    kind: "comemoracao",
    description: "Início das tradicionais quermesses, quadrilhas e repertório junino.",
  },
  {
    month: 6,
    day: 14,
    title: "Dia Mundial do Doador de Sangue (Junho Vermelho)",
    category: "academico",
    kind: "comemoracao",
    description: "Campanha solidária de incentivo à doação de sangue.",
  },
  {
    month: 6,
    day: 19,
    title: "Dia do Cinema Brasileiro",
    category: "cultural",
    kind: "comemoracao",
    description: "Homenagem às produções cinematográficas e trilhas sonoras nacionais.",
  },
  {
    month: 6,
    day: 21,
    title: "Início do Inverno (Solstício) & Festa Mundial da Música",
    category: "musica",
    kind: "estacao",
    description:
      "Chegada oficial do Inverno no Hemisfério Sul e Fête de la Musique — celebração internacional da música ao ar livre!",
    highlight: true,
  },
  {
    month: 6,
    day: 24,
    title: "Dia de São João",
    category: "cultural",
    kind: "comemoracao",
    description: "Ponto alto das Festas Juninas com fogueiras, sanfona, xote, baião e quadrilhas.",
    highlight: true,
  },
  {
    month: 6,
    day: 28,
    title: "Dia Internacional do Orgulho LGBTQIA+",
    category: "cultural",
    kind: "comemoracao",
    description: "Celebração da diversidade, direitos civis e expressão cultural.",
  },
  {
    month: 6,
    day: 29,
    title: "Dia de São Pedro & Dia do Pescador",
    category: "cultural",
    kind: "comemoracao",
    description: "Encerramento tradicional do ciclo junino.",
  },

  // === JULHO ===
  {
    month: 7,
    day: 1,
    title: "Abertura das Férias Escolares de Julho",
    category: "recesso",
    kind: "estacao",
    description: "Período sazonal de férias escolares de inverno e atividades intensivas de prática musical.",
  },
  {
    month: 7,
    day: 2,
    title: "Independência da Bahia & Dia do Bombeiro Brasileiro",
    category: "cultural",
    kind: "comemoracao",
    description: "Importante marco histórico e cívico brasileiro.",
  },
  {
    month: 7,
    day: 8,
    title: "Dia Nacional da Ciência e do Pesquisador Científico",
    category: "academico",
    kind: "comemoracao",
    description: "Valorização da pesquisa e inovação no Brasil.",
  },
  {
    month: 7,
    day: 9,
    title: "Revolução Constitucionalista de 1932 (Feriado Estadual SP)",
    category: "cultural",
    kind: "comemoracao",
    description: "Data cívica histórica paulista e nacional.",
  },
  {
    month: 7,
    day: 13,
    title: "Dia Mundial do Rock",
    category: "musica",
    kind: "musica",
    description: "Data instituída em memória do festival Live Aid (1985), celebrando guitarras, baixos, baterias e grandes bandas.",
    highlight: true,
  },
  {
    month: 7,
    day: 19,
    title: "Dia Nacional do Futebol",
    category: "entretenimento",
    kind: "comemoracao",
    description: "Celebração de uma das maiores paixões populares do Brasil.",
  },
  {
    month: 7,
    day: 20,
    title: "Dia do Amigo & Dia Internacional da Amizade",
    category: "entretenimento",
    kind: "comemoracao",
    description: "Celebração das parcerias musicais e amizades de vida.",
  },
  {
    month: 7,
    day: 25,
    title: "Dia do Escritor & Dia Nacional de Tereza de Benguela",
    category: "cultural",
    kind: "comemoracao",
    description: "Valorização da literatura e da memória da mulher negra latino-americana.",
  },
  {
    month: 7,
    day: 26,
    title: "Dia dos Avós",
    category: "entretenimento",
    kind: "comemoracao",
    description: "Homenagem aos avós e às histórias passadas entre gerações.",
  },
  {
    month: 7,
    day: 28,
    title: "Dia do Agricultor",
    category: "cultural",
    kind: "comemoracao",
    description: "Reconhecimento a quem trabalha no campo.",
  },

  // === AGOSTO ===
  {
    month: 8,
    day: 1,
    title: "Dia Nacional do Maracatu",
    category: "musica",
    kind: "musica",
    description: "Celebração da percussão, alfaias, cortejos e raízes afro-pernambucanas.",
  },
  {
    month: 8,
    day: 5,
    title: "Dia Nacional da Saúde",
    category: "academico",
    kind: "comemoracao",
    description: "Homenagem a Oswaldo Cruz e incentivo à qualidade de vida.",
  },
  {
    month: 8,
    day: 11,
    title: "Dia do Estudante & Dia do Advogado",
    category: "academico",
    kind: "comemoracao",
    description: "Parabéns a todos os estudantes dedicados à música, às artes e ao conhecimento!",
    highlight: true,
  },
  {
    month: 8,
    day: 12,
    title: "Dia Nacional das Artes & Dia Internacional da Juventude",
    category: "cultural",
    kind: "comemoracao",
    description: "Estímulo à criação artística e protagonismo jovem.",
  },
  {
    month: 8,
    day: 15,
    title: "Dia da Informática & Dia dos Solteiros",
    category: "entretenimento",
    kind: "comemoracao",
    description: "Evolução tecnológica aplicada também à produção e ensino musical.",
  },
  {
    month: 8,
    day: 19,
    title: "Dia do Historiador & Dia Mundial da Fotografia",
    category: "cultural",
    kind: "comemoracao",
    description: "Memória histórica e expressão visual.",
  },
  {
    month: 8,
    day: 22,
    title: "Dia do Folclore Brasileiro",
    category: "cultural",
    kind: "comemoracao",
    description: "Cantigas de roda, lendas, ritmos regionais e patrimônio cultural brasileiro.",
    highlight: true,
  },
  {
    month: 8,
    day: 25,
    title: "Dia do Soldado",
    category: "cultural",
    kind: "comemoracao",
    description: "Data cívica nacional em homenagem às forças armadas e bandas marciais.",
  },
  {
    month: 8,
    day: 27,
    title: "Dia do Psicólogo",
    category: "academico",
    kind: "comemoracao",
    description: "Cuidado com a saúde emocional e bem-estar.",
  },
  {
    month: 8,
    day: 29,
    title: "Dia Nacional de Combate ao Fumo & Dia do Gamer",
    category: "entretenimento",
    kind: "comemoracao",
    description: "Saúde preventiva e cultura de jogos digitais e trilhas de games.",
  },

  // === SETEMBRO ===
  {
    month: 9,
    day: 1,
    title: "Dia do Profissional de Educação Física & Início do Setembro Amarelo",
    category: "academico",
    kind: "comemoracao",
    description: "Abertura da campanha de valorização da vida e bem-estar.",
  },
  {
    month: 9,
    day: 5,
    title: "Dia da Amazônia & Dia do Irmão",
    category: "cultural",
    kind: "comemoracao",
    description: "Preservação da maior floresta tropical do planeta e afeto fraternal.",
  },
  {
    month: 9,
    day: 7,
    title: "Independência do Brasil",
    category: "recesso",
    kind: "feriado",
    description: "Feriado nacional comemorando a proclamação da Independência em 1822.",
    highlight: true,
  },
  {
    month: 9,
    day: 8,
    title: "Dia Mundial da Alfabetização",
    category: "academico",
    kind: "comemoracao",
    description: "Educação básica e alfabetização musical como direitos essenciais.",
  },
  {
    month: 9,
    day: 10,
    title: "Dia Mundial de Prevenção ao Suicídio (Setembro Amarelo)",
    category: "academico",
    kind: "comemoracao",
    description: "Acolhimento, escuta ativa e valorização da vida.",
  },
  {
    month: 9,
    day: 15,
    title: "Dia do Cliente",
    category: "entretenimento",
    kind: "comemoracao",
    description: "Agradecimento e relacionamento com alunos, parceiros e comunidade.",
  },
  {
    month: 9,
    day: 21,
    title: "Dia da Árvore & Dia Nacional de Luta da Pessoa com Deficiência",
    category: "cultural",
    kind: "comemoracao",
    description: "Sustentabilidade ecológica e inclusão social.",
  },
  {
    month: 9,
    day: 22,
    title: "Início da Primavera no Hemisfério Sul (Equinócio)",
    category: "cultural",
    kind: "estacao",
    description: "Chegada da estação das flores, renovação de repertório e festivais de primavera!",
    highlight: true,
  },
  {
    month: 9,
    day: 25,
    title: "Dia Nacional do Rádio & Dia do Trânsito",
    category: "musica",
    kind: "musica",
    description: "Homenagem a Roquette-Pinto e à história da radiodifusão musical brasileira.",
  },
  {
    month: 9,
    day: 26,
    title: "Dia Nacional dos Surdos",
    category: "academico",
    kind: "comemoracao",
    description: "Valorização da Libras e acessibilidade cultural.",
  },
  {
    month: 9,
    day: 30,
    title: "Dia da Secretária & Dia Internacional da Tradução",
    category: "academico",
    kind: "comemoracao",
    description: "Reconhecimento à organização escolar e comunicação entre idiomas.",
  },

  // === OUTUBRO ===
  {
    month: 10,
    day: 1,
    title: "Dia Internacional da Música & Dia Nacional do Idoso",
    category: "musica",
    kind: "musica",
    description: "Data oficial criada pela UNESCO em homenagem à arte musical em todo o mundo.",
    highlight: true,
  },
  {
    month: 10,
    day: 4,
    title: "Dia Mundial dos Animais & Dia da Natureza",
    category: "cultural",
    kind: "comemoracao",
    description: "Respeito à fauna e proteção ambiental.",
  },
  {
    month: 10,
    day: 7,
    title: "Dia do Compositor Brasileiro",
    category: "musica",
    kind: "musica",
    description: "Homenagem aos autores de melodias, letras, arranjos e trilhas que marcam gerações.",
    highlight: true,
  },
  {
    month: 10,
    day: 12,
    title: "Nossa Senhora Aparecida & Dia das Crianças",
    category: "recesso",
    kind: "feriado",
    description: "Feriado nacional da Padroeira do Brasil e celebração festiva dedicada à infância.",
    highlight: true,
  },
  {
    month: 10,
    day: 15,
    title: "Dia dos Professores",
    category: "academico",
    kind: "comemoracao",
    description: "Homenagem especial a todos os educadores e mestres de música do IMO!",
    highlight: true,
  },
  {
    month: 10,
    day: 16,
    title: "Dia Mundial da Alimentação",
    category: "academico",
    kind: "comemoracao",
    description: "Conscientização sobre nutrição e segurança alimentar.",
  },
  {
    month: 10,
    day: 18,
    title: "Dia do Médico",
    category: "academico",
    kind: "comemoracao",
    description: "Gratidão aos profissionais da medicina.",
  },
  {
    month: 10,
    day: 25,
    title: "Dia da Democracia & Dia Nacional da Saúde Bucal",
    category: "cultural",
    kind: "comemoracao",
    description: "Cidadania e prevenção em saúde.",
  },
  {
    month: 10,
    day: 28,
    title: "Dia do Servidor Público",
    category: "academico",
    kind: "comemoracao",
    description: "Reconhecimento aos servidores públicos do país.",
  },
  {
    month: 10,
    day: 29,
    title: "Dia Nacional do Livro",
    category: "academico",
    kind: "comemoracao",
    description: "Fundação da Biblioteca Nacional e incentivo à literatura e teoria musical.",
  },
  {
    month: 10,
    day: 31,
    title: "Dia do Saci & Halloween (Dia das Bruxas)",
    category: "entretenimento",
    kind: "comemoracao",
    description: "Encontro entre o folclore nacional e a tradição festiva temática internacional.",
  },

  // === NOVEMBRO ===
  {
    month: 11,
    day: 1,
    title: "Dia de Todos os Santos",
    category: "cultural",
    kind: "comemoracao",
    description: "Data religiosa e cultural tradicional.",
  },
  {
    month: 11,
    day: 2,
    title: "Dia de Finados",
    category: "recesso",
    kind: "feriado",
    description: "Feriado nacional de memória e homenagem aos entes queridos.",
    highlight: true,
  },
  {
    month: 11,
    day: 5,
    title: "Dia Nacional da Cultura & Dia da Língua Portuguesa (BR)",
    category: "cultural",
    kind: "comemoracao",
    description: "Homenagem a Rui Barbosa e às artes, música, literatura e história nacional.",
    highlight: true,
  },
  {
    month: 11,
    day: 12,
    title: "Dia do Diretor Escolar & Dia do Pantanal",
    category: "academico",
    kind: "comemoracao",
    description: "Reconhecimento à gestão educacional e preservação ambiental.",
  },
  {
    month: 11,
    day: 14,
    title: "Dia Nacional da Alfabetização & Dia Mundial do Diabetes",
    category: "academico",
    kind: "comemoracao",
    description: "Educação e prevenção em saúde.",
  },
  {
    month: 11,
    day: 15,
    title: "Proclamação da República",
    category: "recesso",
    kind: "feriado",
    description: "Feriado nacional celebrando o marco republicano brasileiro de 1889.",
    highlight: true,
  },
  {
    month: 11,
    day: 17,
    title: "Dia da Criatividade & Novembro Azul (Combate ao Câncer de Próstata)",
    category: "academico",
    kind: "comemoracao",
    description: "Estímulo à expressão criativa e conscientização sobre saúde masculina.",
  },
  {
    month: 11,
    day: 19,
    title: "Dia da Bandeira Nacional",
    category: "cultural",
    kind: "comemoracao",
    description: "Data cívica de homenagem ao símbolo nacional e Hino à Bandeira.",
  },
  {
    month: 11,
    day: 20,
    title: "Dia Nacional de Zumbi e da Consciência Negra",
    category: "recesso",
    kind: "feriado",
    description: "Feriado nacional de celebração da cultura afro-brasileira, história e igualdade racial.",
    highlight: true,
  },
  {
    month: 11,
    day: 22,
    title: "Dia do Músico & Dia de Santa Cecília (Padroeira dos Músicos)",
    category: "musica",
    kind: "musica",
    description: "Grande dia de celebração de todos os instrumentistas, cantores, professores e estudantes do IMO!",
    highlight: true,
  },
  {
    month: 11,
    day: 25,
    title: "Dia Nacional do Doador de Sangue",
    category: "academico",
    kind: "comemoracao",
    description: "Gesto solidário que salva vidas.",
  },
  {
    month: 11,
    day: 27,
    title: "Dia Nacional de Combate ao Câncer",
    category: "academico",
    kind: "comemoracao",
    description: "Prevenção e apoio a pacientes.",
  },

  // === DEZEMBRO ===
  {
    month: 12,
    day: 1,
    title: "Dia Mundial de Luta Contra a AIDS (Dezembro Vermelho)",
    category: "academico",
    kind: "comemoracao",
    description: "Informação, respeito e prevenção.",
  },
  {
    month: 12,
    day: 2,
    title: "Dia Nacional do Samba",
    category: "musica",
    kind: "musica",
    description: "Celebração de um dos maiores patrimônios musicais e culturais do Brasil!",
    highlight: true,
  },
  {
    month: 12,
    day: 3,
    title: "Dia Internacional das Pessoas com Deficiência",
    category: "academico",
    kind: "comemoracao",
    description: "Acessibilidade e protagonismo em todas as áreas.",
  },
  {
    month: 12,
    day: 8,
    title: "Dia da Família & Dia da Justiça",
    category: "cultural",
    kind: "comemoracao",
    description: "Celebração familiar de fim de ano.",
  },
  {
    month: 12,
    day: 10,
    title: "Dia Internacional dos Direitos Humanos & Dia do Palhaço",
    category: "cultural",
    kind: "comemoracao",
    description: "Dignidade humana e arte popular.",
  },
  {
    month: 12,
    day: 13,
    title: "Dia Nacional do Forró (Nascimento de Luiz Gonzaga)",
    category: "musica",
    kind: "musica",
    description: "Tributo ao Rei do Baião, à sanfona, zabumba e triângulo nordestinos!",
    highlight: true,
  },
  {
    month: 12,
    day: 18,
    title: "Dia do Museólogo",
    category: "cultural",
    kind: "comemoracao",
    description: "Preservação da memória artística.",
  },
  {
    month: 12,
    day: 21,
    title: "Início do Verão no Hemisfério Sul (Solstício)",
    category: "cultural",
    kind: "estacao",
    description: "Dia mais longo do ano marcando a chegada do Verão brasileiro.",
    highlight: true,
  },
  {
    month: 12,
    day: 24,
    title: "Véspera de Natal",
    category: "recesso",
    kind: "comemoracao",
    description: "Noite festiva de cantatas natalinas, encontros familiares e recesso de fim de ano.",
  },
  {
    month: 12,
    day: 25,
    title: "Natal",
    category: "recesso",
    kind: "feriado",
    description: "Feriado nacional de Natal, música natalina e confraternização.",
    highlight: true,
  },
  {
    month: 12,
    day: 31,
    title: "Véspera de Ano Novo (Réveillon)",
    category: "recesso",
    kind: "comemoracao",
    description: "Encerramento do ano civil com festividades e apresentações musicais de virada.",
  },
];

const KIND_LABELS: Record<SeasonalKind, string> = {
  feriado: "Feriado Nacional",
  estacao: "Estação / Sazonal",
  musica: "Data Musical",
  comemoracao: "Data Comemorativa",
};

function makeSeasonalItem(
  year: number,
  date: Date,
  spec: {
    slug: string;
    title: string;
    category: AcademicEventCategory;
    kind: SeasonalKind;
    description: string;
    highlight?: boolean;
  }
): AcademicEventItem {
  const dateStr = formatDateYmd(date.getFullYear(), date.getMonth(), date.getDate());
  return {
    id: `seasonal_${year}_${dateStr}_${spec.slug}`,
    title: spec.title,
    dateStr,
    endDateStr: "",
    time: "",
    category: spec.category,
    location: "Calendário Sazonal Brasileiro & IMO",
    description: spec.description,
    link: "",
    highlight: Boolean(spec.highlight),
    isSeasonal: true,
    seasonalKind: spec.kind,
    seasonalBadgeLabel: KIND_LABELS[spec.kind],
  };
}

/**
 * Gera todas as datas comemorativas fixas, móveis (Páscoa, Carnaval, Corpus Christi,
 * Dia das Mães, Dia dos Pais, Black Friday, etc.) e marcos sazonais para qualquer ano.
 */
export function getSeasonalCommemorationsForYear(year: number): AcademicEventItem[] {
  const items: AcademicEventItem[] = [];

  // 1) Datas Fixas
  FIXED_COMMEMORATIONS.forEach((spec, idx) => {
    const dt = new Date(year, spec.month - 1, spec.day);
    items.push(
      makeSeasonalItem(year, dt, {
        slug: `fix_${idx}`,
        title: spec.title,
        category: spec.category,
        kind: spec.kind,
        description: spec.description,
        highlight: spec.highlight,
      })
    );
  });

  // 2) Datas Móveis baseadas na Páscoa
  const easter = getEasterDate(year);
  const movableEasterSpecs: Array<{
    offset: number;
    slug: string;
    title: string;
    category: AcademicEventCategory;
    kind: SeasonalKind;
    description: string;
    highlight?: boolean;
  }> = [
    {
      offset: -50,
      slug: "carnaval_sab",
      title: "Sábado de Carnaval",
      category: "musica",
      kind: "comemoracao",
      description: "Abertura oficial da folia com blocos, marchinhas, frevo, axé e escolas de samba.",
    },
    {
      offset: -49,
      slug: "carnaval_dom",
      title: "Domingo de Carnaval",
      category: "musica",
      kind: "comemoracao",
      description: "Desfiles, trios elétricos e festas populares por todo o Brasil.",
    },
    {
      offset: -48,
      slug: "carnaval_seg",
      title: "Segunda-feira de Carnaval",
      category: "recesso",
      kind: "comemoracao",
      description: "Ponto facultativo tradicional e programação carnavalesca.",
    },
    {
      offset: -47,
      slug: "carnaval_ter",
      title: "Terça-feira de Carnaval",
      category: "recesso",
      kind: "feriado",
      description: "Dia principal do Carnaval brasileiro, maior festa popular e musical do país.",
      highlight: true,
    },
    {
      offset: -46,
      slug: "cinzas",
      title: "Quarta-feira de Cinzas",
      category: "recesso",
      kind: "comemoracao",
      description: "Ponto facultativo até 14h e início da Quaresma.",
    },
    {
      offset: -7,
      slug: "ramos",
      title: "Domingo de Ramos",
      category: "cultural",
      kind: "comemoracao",
      description: "Início da Semana Santa na tradição cristã.",
    },
    {
      offset: -2,
      slug: "sexta_santa",
      title: "Sexta-feira Santa (Paixão de Cristo)",
      category: "recesso",
      kind: "feriado",
      description: "Feriado nacional da Semana Santa.",
      highlight: true,
    },
    {
      offset: -1,
      slug: "sabado_aleluia",
      title: "Sábado de Aleluia",
      category: "cultural",
      kind: "comemoracao",
      description: "Véspera do Domingo de Páscoa.",
    },
    {
      offset: 0,
      slug: "pascoa",
      title: "Domingo de Páscoa",
      category: "recesso",
      kind: "feriado",
      description: "Celebração cristã da Páscoa e encontro em família.",
      highlight: true,
    },
    {
      offset: 49,
      slug: "pentecostes",
      title: "Domingo de Pentecostes",
      category: "cultural",
      kind: "comemoracao",
      description: "Celebrado 50 dias após a Páscoa.",
    },
    {
      offset: 60,
      slug: "corpus_christi",
      title: "Corpus Christi",
      category: "recesso",
      kind: "feriado",
      description: "Ponto facultativo / feriado municipal tradicional com tapetes decorativos em diversas cidades.",
      highlight: true,
    },
  ];

  for (const mSpec of movableEasterSpecs) {
    items.push(makeSeasonalItem(year, addDays(easter, mSpec.offset), mSpec));
  }

  // 3) Outras datas móveis por dia da semana
  const mothersDay = getNthWeekdayOfMonth(year, 4, 0, 2); // 2º domingo de Maio
  items.push(
    makeSeasonalItem(year, mothersDay, {
      slug: "dia_das_maes",
      title: "Dia das Mães",
      category: "entretenimento",
      kind: "comemoracao",
      description: "2º domingo de Maio — homenagem especial às mães com músicas e apresentações.",
      highlight: true,
    })
  );

  const fathersDay = getNthWeekdayOfMonth(year, 7, 0, 2); // 2º domingo de Agosto
  items.push(
    makeSeasonalItem(year, fathersDay, {
      slug: "dia_dos_pais",
      title: "Dia dos Pais",
      category: "entretenimento",
      kind: "comemoracao",
      description: "2º domingo de Agosto — celebração aos pais e figuras paternas.",
      highlight: true,
    })
  );

  const coopDay = getNthWeekdayOfMonth(year, 6, 6, 1); // 1º sábado de Julho
  items.push(
    makeSeasonalItem(year, coopDay, {
      slug: "cooperativismo",
      title: "Dia Internacional do Cooperativismo",
      category: "cultural",
      kind: "comemoracao",
      description: "1º sábado de Julho — colaboração comunitária e trabalho conjunto.",
    })
  );

  const programmerDay = new Date(year, 0, 256); // 256º dia do ano
  items.push(
    makeSeasonalItem(year, programmerDay, {
      slug: "programador",
      title: `Dia do Programador (${isLeapYear(year) ? "12/09" : "13/09"})`,
      category: "academico",
      kind: "comemoracao",
      description: "256º dia do ano — homenagem à tecnologia e ferramentas digitais educacionais.",
    })
  );

  const thanksgiving = getNthWeekdayOfMonth(year, 10, 4, 4); // 4ª quinta de Novembro
  items.push(
    makeSeasonalItem(year, thanksgiving, {
      slug: "thanksgiving",
      title: "Dia de Ação de Graças (Thanksgiving)",
      category: "cultural",
      kind: "comemoracao",
      description: "Data de agradecimento pelas colheitas e conquistas do ano.",
    })
  );

  const blackFriday = addDays(thanksgiving, 1);
  items.push(
    makeSeasonalItem(year, blackFriday, {
      slug: "black_friday",
      title: "Black Friday (Cultura, Instrumentos & Educação)",
      category: "entretenimento",
      kind: "comemoracao",
      description: "Sexta-feira seguinte ao Dia de Ação de Graças — oportunidades sazonais em cursos e instrumentos.",
    })
  );

  items.sort((a, b) => a.dateStr.localeCompare(b.dateStr));
  return items;
}
