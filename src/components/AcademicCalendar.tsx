import React, { useEffect, useMemo, useState } from "react";
import {
  Calendar,
  CalendarHeart,
  ChevronLeft,
  ChevronRight,
  Plus,
  MapPin,
  Clock,
  ExternalLink,
  Edit2,
  Trash2,
  X,
  Search,
  Star,
  Sparkles,
  Music,
  Globe,
  GraduationCap,
  Lock,
  ArrowLeft,
  Info,
  Sun,
} from "lucide-react";
import { collection, deleteDoc, doc, onSnapshot, setDoc } from "firebase/firestore";
import { toast } from "sonner";
import { db } from "../lib/firebase";
import { Button } from "./ui/button";
import {
  AcademicEventCategory,
  AcademicEventItem,
  getSeasonalCommemorationsForYear,
  getSeasonAndCampaignForMonth,
} from "../lib/seasonalCommemorations";

export type { AcademicEventCategory, AcademicEventItem };

interface AcademicCalendarProps {
  isAdmin: boolean;
  currentUserEmail?: string;
  onBack?: () => void;
}

type CategoryFilterValue = "all" | "imo_custom" | "sazonal" | AcademicEventCategory;
type UpcomingTab = "all" | "imo" | "seasonal";

const MONTH_NAMES = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];

const WEEKDAYS_SHORT = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

const CATEGORY_META: Record<
  AcademicEventCategory,
  {
    label: string;
    shortLabel: string;
    badgeClass: string;
    chipClass: string;
    seasonalChipClass: string;
    dotClass: string;
    borderClass: string;
  }
> = {
  academico: {
    label: "Acadêmico IMO",
    shortLabel: "Acadêmico",
    badgeClass: "bg-purple-500/15 text-purple-300 border-purple-500/30",
    chipClass: "bg-purple-600/90 hover:bg-purple-500 text-white",
    seasonalChipClass: "bg-purple-950/80 hover:bg-purple-900 text-purple-200 border border-purple-500/40",
    dotClass: "bg-purple-400",
    borderClass: "border-purple-500/35",
  },
  cultural: {
    label: "Atividade Cultural & Sazonal",
    shortLabel: "Cultural",
    badgeClass: "bg-cyan-500/15 text-cyan-300 border-cyan-500/30",
    chipClass: "bg-cyan-600/90 hover:bg-cyan-500 text-white",
    seasonalChipClass: "bg-cyan-950/75 hover:bg-cyan-900 text-cyan-200 border border-cyan-500/35",
    dotClass: "bg-cyan-400",
    borderClass: "border-cyan-500/35",
  },
  musica: {
    label: "Música & Shows",
    shortLabel: "Música",
    badgeClass: "bg-amber-500/15 text-amber-300 border-amber-500/35",
    chipClass: "bg-amber-500 hover:bg-amber-400 text-zinc-950",
    seasonalChipClass: "bg-amber-950/75 hover:bg-amber-900 text-amber-200 border border-amber-500/40",
    dotClass: "bg-amber-400",
    borderClass: "border-amber-500/35",
  },
  entretenimento: {
    label: "Entretenimento & Comemorações",
    shortLabel: "Entretenimento",
    badgeClass: "bg-rose-500/15 text-rose-300 border-rose-500/30",
    chipClass: "bg-rose-600/90 hover:bg-rose-500 text-white",
    seasonalChipClass: "bg-rose-950/75 hover:bg-rose-900 text-rose-200 border border-rose-500/35",
    dotClass: "bg-rose-400",
    borderClass: "border-rose-500/35",
  },
  workshop: {
    label: "Workshop / Masterclass",
    shortLabel: "Workshop",
    badgeClass: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
    chipClass: "bg-emerald-600/90 hover:bg-emerald-500 text-white",
    seasonalChipClass: "bg-emerald-950/75 hover:bg-emerald-900 text-emerald-200 border border-emerald-500/35",
    dotClass: "bg-emerald-400",
    borderClass: "border-emerald-500/35",
  },
  recesso: {
    label: "Recesso / Feriado",
    shortLabel: "Recesso / Feriado",
    badgeClass: "bg-zinc-500/20 text-zinc-300 border-zinc-500/35",
    chipClass: "bg-zinc-700 hover:bg-zinc-600 text-zinc-100",
    seasonalChipClass: "bg-red-950/75 hover:bg-red-900 text-red-200 border border-red-500/40",
    dotClass: "bg-zinc-400",
    borderClass: "border-zinc-600/40",
  },
};

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

function toDateStr(year: number, monthIndex: number, day: number): string {
  return `${year}-${pad2(monthIndex + 1)}-${pad2(day)}`;
}

function getTodayStr(): string {
  const now = new Date();
  return toDateStr(now.getFullYear(), now.getMonth(), now.getDate());
}

function formatDatePtBr(dateStr: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
  const [y, m, d] = dateStr.split("-");
  return `${d}/${m}/${y}`;
}

function formatDateLongPtBr(dateStr: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  const weekday = [
    "Domingo",
    "Segunda-feira",
    "Terça-feira",
    "Quarta-feira",
    "Quinta-feira",
    "Sexta-feira",
    "Sábado",
  ][dt.getDay()];
  return `${weekday}, ${pad2(d)} de ${MONTH_NAMES[m - 1]} de ${y}`;
}

function isValidSafeHttpUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  return /^https?:\/\/.+/i.test(trimmed);
}

function buildCalendarDays(
  year: number,
  monthIndex: number
): Array<{ dateStr: string; day: number; inMonth: boolean }> {
  const firstDayOfMonth = new Date(year, monthIndex, 1).getDay();
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const daysInPrevMonth = new Date(year, monthIndex, 0).getDate();

  const cells: Array<{ dateStr: string; day: number; inMonth: boolean }> = [];

  for (let i = firstDayOfMonth - 1; i >= 0; i--) {
    const dayNum = daysInPrevMonth - i;
    const prevDate = new Date(year, monthIndex - 1, dayNum);
    cells.push({
      dateStr: toDateStr(prevDate.getFullYear(), prevDate.getMonth(), prevDate.getDate()),
      day: dayNum,
      inMonth: false,
    });
  }

  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({
      dateStr: toDateStr(year, monthIndex, d),
      day: d,
      inMonth: true,
    });
  }

  const remainder = cells.length % 7;
  if (remainder !== 0) {
    const fillCount = 7 - remainder;
    for (let i = 1; i <= fillCount; i++) {
      const nextDate = new Date(year, monthIndex + 1, i);
      cells.push({
        dateStr: toDateStr(nextDate.getFullYear(), nextDate.getMonth(), nextDate.getDate()),
        day: i,
        inMonth: false,
      });
    }
  }

  return cells;
}

function eventCoversDate(ev: AcademicEventItem, dateStr: string): boolean {
  const start = ev.dateStr;
  const end = ev.endDateStr && ev.endDateStr >= start ? ev.endDateStr : start;
  return dateStr >= start && dateStr <= end;
}

function sortCalendarEvents(list: AcademicEventItem[]): AcademicEventItem[] {
  return list.slice().sort((a, b) => {
    const dateCmp = a.dateStr.localeCompare(b.dateStr);
    if (dateCmp !== 0) return dateCmp;
    // Eventos oficiais cadastrados pelo IMO vêm antes das datas sazonais no mesmo dia
    if (Boolean(a.isSeasonal) !== Boolean(b.isSeasonal)) {
      return a.isSeasonal ? 1 : -1;
    }
    if (Boolean(a.highlight) !== Boolean(b.highlight)) {
      return a.highlight ? -1 : 1;
    }
    return (a.time || "").localeCompare(b.time || "");
  });
}

function renderCategoryIcon(category: AcademicEventCategory, className = "h-3.5 w-3.5") {
  switch (category) {
    case "academico":
      return <GraduationCap className={className} />;
    case "cultural":
      return <Globe className={className} />;
    case "musica":
      return <Music className={className} />;
    case "entretenimento":
      return <Sparkles className={className} />;
    case "workshop":
      return <Star className={className} />;
    case "recesso":
      return <Calendar className={className} />;
  }
}

function getSeasonalBadgeStyle(ev: AcademicEventItem): string {
  switch (ev.seasonalKind) {
    case "feriado":
      return "bg-red-500/20 text-red-200 border-red-400/40";
    case "estacao":
      return "bg-emerald-500/20 text-emerald-200 border-emerald-400/40";
    case "musica":
      return "bg-amber-500/20 text-amber-200 border-amber-400/40";
    default:
      return "bg-sky-500/20 text-sky-200 border-sky-400/35";
  }
}

export function AcademicCalendar({ isAdmin, currentUserEmail, onBack }: AcademicCalendarProps) {
  const todayStr = useMemo(() => getTodayStr(), []);
  const nowDate = useMemo(() => new Date(), []);
  const baseYear = nowDate.getFullYear();

  const [currentYear, setCurrentYear] = useState(baseYear);
  const [currentMonth, setCurrentMonth] = useState(nowDate.getMonth());
  const [selectedDateStr, setSelectedDateStr] = useState<string>(todayStr);

  const [events, setEvents] = useState<AcademicEventItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const [categoryFilter, setCategoryFilter] = useState<CategoryFilterValue>("all");
  const [upcomingTab, setUpcomingTab] = useState<UpcomingTab>("all");
  const [searchTerm, setSearchTerm] = useState("");

  const [detailEvent, setDetailEvent] = useState<AcademicEventItem | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Admin Create/Edit Modal state
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const [formTitle, setFormTitle] = useState("");
  const [formCategory, setFormCategory] = useState<AcademicEventCategory>("musica");
  const [formDateStr, setFormDateStr] = useState(todayStr);
  const [formEndDateStr, setFormEndDateStr] = useState("");
  const [formTime, setFormTime] = useState("");
  const [formLocation, setFormLocation] = useState("");
  const [formLink, setFormLink] = useState("");
  const [formDescription, setFormDescription] = useState("");
  const [formHighlight, setFormHighlight] = useState(false);

  useEffect(() => {
    const unsubscribe = onSnapshot(
      collection(db, "imo_academic_events"),
      (snapshot) => {
        const loaded: AcademicEventItem[] = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data() as Partial<AcademicEventItem>;
          if (!data.title || !data.dateStr) return;
          const rawCat = data.category as AcademicEventCategory;
          const validCategory: AcademicEventCategory =
            rawCat && rawCat in CATEGORY_META ? rawCat : "academico";
          loaded.push({
            id: data.id || docSnap.id,
            title: data.title,
            dateStr: data.dateStr,
            endDateStr: data.endDateStr || "",
            time: data.time || "",
            category: validCategory,
            location: data.location || "",
            description: data.description || "",
            link: data.link || "",
            highlight: Boolean(data.highlight),
            createdAt: data.createdAt || "",
            updatedAt: data.updatedAt || "",
            createdBy: data.createdBy || "",
            isSeasonal: false,
          });
        });
        setEvents(sortCalendarEvents(loaded));
        setIsLoading(false);
      },
      (err) => {
        console.error("Erro ao carregar Calendário Acadêmico IMO:", err);
        toast.error("Não foi possível carregar os eventos do calendário.");
        setIsLoading(false);
      }
    );

    return () => unsubscribe();
  }, []);

  // Lista de anos disponíveis no seletor rápido (passado recente até +6 anos no futuro + anos de eventos salvos)
  const yearsAvailable = useMemo(() => {
    const set = new Set<number>();
    for (let y = baseYear - 1; y <= baseYear + 6; y++) {
      set.add(y);
    }
    set.add(currentYear - 1);
    set.add(currentYear);
    set.add(currentYear + 1);
    events.forEach((ev) => {
      const yr = Number(ev.dateStr.slice(0, 4));
      if (yr >= 2000 && yr <= 2100) set.add(yr);
    });
    return Array.from(set).sort((a, b) => a - b);
  }, [baseYear, currentYear, events]);

  // Datas sazonais & comemorativas para o ano exibido (+/- 1 ano para viradas de Dezembro/Janeiro) e ano atual/próximo
  const seasonalEvents = useMemo(() => {
    const yearsToBuild = Array.from(
      new Set<number>([baseYear, baseYear + 1, currentYear - 1, currentYear, currentYear + 1])
    );
    const combined: AcademicEventItem[] = [];
    for (const yr of yearsToBuild) {
      combined.push(...getSeasonalCommemorationsForYear(yr));
    }
    return combined;
  }, [baseYear, currentYear]);

  // Datas comemorativas apenas do ano atualmente visualizado (para contagens claras nos filtros)
  const currentYearSeasonalCount = useMemo(
    () => seasonalEvents.filter((ev) => ev.dateStr.startsWith(`${currentYear}-`)).length,
    [seasonalEvents, currentYear]
  );

  // Todos os eventos combinados (IMO do Firestore + Sazonais/Comemorativos gerados)
  const allCombinedEvents = useMemo(
    () => sortCalendarEvents([...events, ...seasonalEvents]),
    [events, seasonalEvents]
  );

  const filteredEvents = useMemo(() => {
    const queryLower = searchTerm.trim().toLowerCase();
    return allCombinedEvents.filter((ev) => {
      if (categoryFilter === "imo_custom" && ev.isSeasonal) return false;
      if (categoryFilter === "sazonal" && !ev.isSeasonal) return false;
      if (
        categoryFilter !== "all" &&
        categoryFilter !== "imo_custom" &&
        categoryFilter !== "sazonal" &&
        ev.category !== categoryFilter
      ) {
        return false;
      }

      if (!queryLower) return true;
      const hay = `${ev.title} ${ev.location || ""} ${ev.description || ""} ${
        CATEGORY_META[ev.category].label
      } ${ev.seasonalBadgeLabel || ""}`.toLowerCase();
      return hay.includes(queryLower);
    });
  }, [allCombinedEvents, categoryFilter, searchTerm]);

  const calendarCells = useMemo(
    () => buildCalendarDays(currentYear, currentMonth),
    [currentYear, currentMonth]
  );

  const selectedDayEvents = useMemo(
    () => filteredEvents.filter((ev) => eventCoversDate(ev, selectedDateStr)),
    [filteredEvents, selectedDateStr]
  );

  const upcomingImoEvents = useMemo(() => {
    return events.filter((ev) => {
      const effectiveEnd = ev.endDateStr && ev.endDateStr >= ev.dateStr ? ev.endDateStr : ev.dateStr;
      return effectiveEnd >= todayStr;
    });
  }, [events, todayStr]);

  const upcomingFilteredEvents = useMemo(() => {
    const list = filteredEvents.filter((ev) => {
      const effectiveEnd = ev.endDateStr && ev.endDateStr >= ev.dateStr ? ev.endDateStr : ev.dateStr;
      if (effectiveEnd < todayStr) return false;
      if (upcomingTab === "imo") return !ev.isSeasonal;
      if (upcomingTab === "seasonal") return Boolean(ev.isSeasonal);
      return true;
    });
    return list;
  }, [filteredEvents, todayStr, upcomingTab]);

  const pastImoAndFilteredEvents = useMemo(() => {
    return filteredEvents
      .filter((ev) => {
        const effectiveEnd = ev.endDateStr && ev.endDateStr >= ev.dateStr ? ev.endDateStr : ev.dateStr;
        if (effectiveEnd >= todayStr) return false;
        if (upcomingTab === "imo") return !ev.isSeasonal;
        if (upcomingTab === "seasonal") return Boolean(ev.isSeasonal);
        return true;
      })
      .slice()
      .reverse();
  }, [filteredEvents, todayStr, upcomingTab]);

  const monthStats = useMemo(() => {
    const monthPrefix = `${currentYear}-${pad2(currentMonth + 1)}`;
    let imoCount = 0;
    let seasonalCount = 0;
    for (const ev of filteredEvents) {
      const start = ev.dateStr;
      const end = ev.endDateStr && ev.endDateStr >= start ? ev.endDateStr : start;
      const touchesMonth =
        start.startsWith(monthPrefix) ||
        end.startsWith(monthPrefix) ||
        (start < `${monthPrefix}-01` && end > `${monthPrefix}-31`);
      if (!touchesMonth) continue;
      if (ev.isSeasonal) seasonalCount++;
      else imoCount++;
    }
    return { total: imoCount + seasonalCount, imoCount, seasonalCount };
  }, [filteredEvents, currentYear, currentMonth]);

  const seasonContext = useMemo(
    () => getSeasonAndCampaignForMonth(currentMonth),
    [currentMonth]
  );

  const goPrevMonth = () => {
    if (currentMonth === 0) {
      setCurrentYear((y) => y - 1);
      setCurrentMonth(11);
    } else {
      setCurrentMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (currentMonth === 11) {
      setCurrentYear((y) => y + 1);
      setCurrentMonth(0);
    } else {
      setCurrentMonth((m) => m + 1);
    }
  };

  const goToday = () => {
    const now = new Date();
    setCurrentYear(now.getFullYear());
    setCurrentMonth(now.getMonth());
    setSelectedDateStr(getTodayStr());
  };

  const openCreateModal = (
    presetDateStr?: string,
    presetCategory: AcademicEventCategory = "musica",
    presetTitle = "",
    presetDescription = ""
  ) => {
    if (!isAdmin) return;
    setEditingEventId(null);
    setFormTitle(presetTitle);
    setFormCategory(presetCategory);
    setFormDateStr(presetDateStr || selectedDateStr || todayStr);
    setFormEndDateStr("");
    setFormTime("");
    setFormLocation("");
    setFormLink("");
    setFormDescription(presetDescription);
    setFormHighlight(false);
    setIsFormOpen(true);
  };

  const openCreateFromSeasonal = (seasonalEv: AcademicEventItem) => {
    if (!isAdmin) return;
    setDetailEvent(null);
    openCreateModal(
      seasonalEv.dateStr,
      seasonalEv.category,
      `Especial IMO — ${seasonalEv.title}`,
      `Programação especial do IMO em celebração a: ${seasonalEv.title}.`
    );
  };

  const openEditModal = (ev: AcademicEventItem) => {
    if (!isAdmin || ev.isSeasonal) return;
    setEditingEventId(ev.id);
    setFormTitle(ev.title);
    setFormCategory(ev.category);
    setFormDateStr(ev.dateStr);
    setFormEndDateStr(ev.endDateStr || "");
    setFormTime(ev.time || "");
    setFormLocation(ev.location || "");
    setFormLink(ev.link || "");
    setFormDescription(ev.description || "");
    setFormHighlight(Boolean(ev.highlight));
    setDetailEvent(null);
    setIsFormOpen(true);
  };

  const handleSaveEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) {
      toast.error("Apenas administradores do IMO podem gerenciar eventos.");
      return;
    }

    const cleanTitle = formTitle.trim();
    const cleanDate = formDateStr.trim();
    const cleanEndDate = formEndDateStr.trim();
    const cleanTime = formTime.trim();
    const cleanLocation = formLocation.trim();
    const cleanLink = formLink.trim();
    const cleanDesc = formDescription.trim();

    if (!cleanTitle) {
      toast.error("Informe o título do evento.");
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
      toast.error("Data inicial inválida.");
      return;
    }
    if (cleanEndDate) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanEndDate)) {
        toast.error("Data final inválida.");
        return;
      }
      if (cleanEndDate < cleanDate) {
        toast.error("A data final não pode ser anterior à data inicial.");
        return;
      }
    }
    if (!isValidSafeHttpUrl(cleanLink)) {
      toast.error("O link precisa começar com http:// ou https://");
      return;
    }

    setIsSaving(true);
    try {
      const eventId =
        editingEventId || `evt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const nowIso = new Date().toISOString();
      const existing = editingEventId ? events.find((item) => item.id === editingEventId) : null;

      const payload: AcademicEventItem = {
        id: eventId,
        title: cleanTitle.slice(0, 150),
        dateStr: cleanDate,
        endDateStr: cleanEndDate,
        time: cleanTime.slice(0, 40),
        category: formCategory,
        location: cleanLocation.slice(0, 200),
        description: cleanDesc.slice(0, 1500),
        link: cleanLink.slice(0, 500),
        highlight: formHighlight,
        createdAt: existing?.createdAt || nowIso,
        updatedAt: nowIso,
        createdBy: (currentUserEmail || "admin@imo").slice(0, 200),
      };

      await setDoc(doc(db, "imo_academic_events", eventId), payload);
      toast.success(
        editingEventId
          ? "Evento atualizado no Calendário Acadêmico IMO!"
          : "Evento publicado no Calendário Acadêmico IMO!"
      );
      setIsFormOpen(false);
      setSelectedDateStr(cleanDate);
      const [y, m] = cleanDate.split("-").map(Number);
      if (y && m) {
        setCurrentYear(y);
        setCurrentMonth(m - 1);
      }
    } catch (error) {
      console.error("Erro ao salvar evento:", error);
      toast.error("Erro ao salvar o evento. Verifique suas permissões de administrador.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteEvent = async (eventId: string) => {
    if (!isAdmin) return;
    try {
      await deleteDoc(doc(db, "imo_academic_events", eventId));
      toast.success("Evento removido do calendário.");
      setConfirmDeleteId(null);
      if (detailEvent?.id === eventId) {
        setDetailEvent(null);
      }
    } catch (error) {
      console.error("Erro ao remover evento:", error);
      toast.error("Erro ao excluir evento.");
    }
  };

  const renderEventKindBadge = (ev: AcademicEventItem, compact = false) => {
    if (ev.isSeasonal) {
      return (
        <span
          className={`inline-flex items-center gap-1 font-black uppercase tracking-wider rounded-full border ${getSeasonalBadgeStyle(
            ev
          )} ${compact ? "text-[9px] px-2 py-0.5" : "text-[10px] px-2.5 py-0.5"}`}
        >
          <CalendarHeart className={compact ? "h-2.5 w-2.5" : "h-3 w-3"} />
          <span>{ev.seasonalBadgeLabel || "Data Comemorativa"}</span>
        </span>
      );
    }
    const meta = CATEGORY_META[ev.category];
    return (
      <span
        className={`inline-flex items-center gap-1 font-black uppercase tracking-wider rounded-full border ${
          meta.badgeClass
        } ${compact ? "text-[9px] px-2 py-0.5" : "text-[10px] px-2.5 py-0.5"}`}
      >
        {renderCategoryIcon(ev.category, compact ? "h-2.5 w-2.5" : "h-3 w-3")}
        <span>{meta.shortLabel}</span>
      </span>
    );
  };

  return (
    <div className="space-y-6 text-zinc-100">
      {/* Header Banner */}
      <div className="rounded-[28px] bg-gradient-to-br from-zinc-900 via-[#120d26] to-zinc-950 border border-purple-500/25 p-5 sm:p-7 shadow-2xl relative overflow-hidden">
        <div className="absolute -right-12 -top-12 w-56 h-56 rounded-full bg-purple-600/15 blur-3xl pointer-events-none" />
        <div className="absolute -left-12 -bottom-12 w-56 h-56 rounded-full bg-cyan-500/10 blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2.5">
            {onBack && (
              <Button
                type="button"
                variant="ghost"
                onClick={onBack}
                className="text-zinc-300 hover:text-white hover:bg-white/10 px-3 py-1.5 h-auto rounded-xl text-xs font-bold -ml-2 mb-1"
              >
                <ArrowLeft className="h-3.5 w-3.5 mr-1.5" />
                Voltar para a Página Inicial
              </Button>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-[0.2em] px-3 py-1 rounded-full bg-purple-500/20 text-purple-200 border border-purple-400/30">
                <Calendar className="h-3 w-3 text-[#00FFFF]" />
                Calendário Sazonal &amp; Acadêmico IMO
              </span>
              {!isAdmin && (
                <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider px-3 py-1 rounded-full bg-zinc-800/90 text-zinc-300 border border-zinc-700">
                  <Lock className="h-3 w-3 text-amber-400" />
                  Modo Visualização (Agenda IMO + Datas Sazonais)
                </span>
              )}
            </div>

            <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white uppercase">
              Calendário Sazonal, Comemorativo &amp; Cultural IMO
            </h2>
            <p className="text-xs sm:text-sm text-zinc-300 max-w-2xl leading-relaxed">
              Todas as estações do ano, feriados nacionais, datas móveis, datas musicais, culturais e comemorativas do Brasil integradas aos recitais, workshops e eventos futuros do IMO.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <div className="px-4 py-2.5 rounded-2xl bg-zinc-900/90 border border-zinc-800 text-center">
              <p className="text-[10px] font-black uppercase tracking-widest text-zinc-400">
                No Mês ({MONTH_NAMES[currentMonth].slice(0, 3)})
              </p>
              <p className="text-xl font-black text-[#00FFFF] tabular-nums">{monthStats.total}</p>
            </div>

            <div className="px-4 py-2.5 rounded-2xl bg-zinc-900/90 border border-zinc-800 text-center">
              <p className="text-[10px] font-black uppercase tracking-widest text-zinc-400">
                Eventos IMO
              </p>
              <p className="text-xl font-black text-amber-400 tabular-nums">{events.length}</p>
            </div>

            {isAdmin && (
              <Button
                type="button"
                onClick={() => openCreateModal()}
                className="bg-gradient-to-r from-amber-500 to-amber-400 hover:from-amber-400 hover:to-amber-300 text-zinc-950 font-black px-5 py-6 rounded-2xl text-xs uppercase tracking-wider shadow-lg shadow-amber-500/20 flex items-center gap-2 cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>Adicionar Futuro Evento</span>
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Seasonal & Monthly Campaign Strip */}
      <div
        className={`rounded-2xl bg-gradient-to-r ${seasonContext.bannerGradientClass} border p-4 sm:px-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 shadow-lg`}
      >
        <div className="flex items-start sm:items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-black/35 border border-white/10 flex items-center justify-center text-2xl shrink-0">
            {seasonContext.seasonEmoji}
          </div>
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest px-2.5 py-0.5 rounded-full border ${seasonContext.pillClass}`}
              >
                <Sun className="h-3 w-3" />
                Estação: {seasonContext.seasonName} ({seasonContext.seasonPeriod})
              </span>
              <span className="text-xs font-black text-white">
                {seasonContext.campaignTitle}
              </span>
            </div>
            <p className="text-xs text-zinc-200/90 leading-relaxed">
              {seasonContext.campaignSummary}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 text-[11px] font-bold">
          <span className="px-3 py-1.5 rounded-xl bg-black/35 border border-white/10 text-zinc-200 tabular-nums">
            {monthStats.seasonalCount} datas comemorativas/sazonais
          </span>
          <span className="px-3 py-1.5 rounded-xl bg-black/35 border border-white/10 text-amber-300 tabular-nums">
            {monthStats.imoCount} eventos IMO
          </span>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="bg-zinc-900/90 border border-zinc-800 rounded-2xl p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCategoryFilter("all")}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all cursor-pointer border ${
                categoryFilter === "all"
                  ? "bg-white text-zinc-950 border-white shadow"
                  : "bg-zinc-950/70 text-zinc-400 border-zinc-800 hover:text-white"
              }`}
            >
              Todos ({events.length + currentYearSeasonalCount})
            </button>

            <button
              type="button"
              onClick={() => setCategoryFilter("imo_custom")}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-black transition-all cursor-pointer border inline-flex items-center gap-1.5 ${
                categoryFilter === "imo_custom"
                  ? "bg-amber-500 text-zinc-950 border-amber-400 shadow"
                  : "bg-zinc-950/70 text-amber-300 border-zinc-800 hover:border-amber-500/40"
              }`}
            >
              <Star className="h-3 w-3" />
              <span>Eventos IMO ({events.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setCategoryFilter("sazonal")}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition-all cursor-pointer border inline-flex items-center gap-1.5 ${
                categoryFilter === "sazonal"
                  ? "bg-sky-500/20 text-sky-200 border-sky-400/50 ring-1 ring-white/15"
                  : "bg-zinc-950/70 text-sky-300 border-zinc-800 hover:border-sky-500/40"
              }`}
            >
              <CalendarHeart className="h-3 w-3" />
              <span>Comemorações &amp; Sazonais ({currentYearSeasonalCount})</span>
            </button>

            {(Object.keys(CATEGORY_META) as AcademicEventCategory[]).map((cat) => {
              const meta = CATEGORY_META[cat];
              const count = allCombinedEvents.filter(
                (e) =>
                  e.category === cat &&
                  (!e.isSeasonal || e.dateStr.startsWith(`${currentYear}-`))
              ).length;
              const isSelected = categoryFilter === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition-all cursor-pointer border inline-flex items-center gap-1.5 ${
                    isSelected
                      ? `${meta.badgeClass} ring-1 ring-white/20`
                      : "bg-zinc-950/70 text-zinc-400 border-zinc-800 hover:text-white"
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full ${meta.dotClass}`} />
                  <span>{meta.shortLabel}</span>
                  <span className="opacity-65 tabular-nums">({count})</span>
                </button>
              );
            })}
          </div>

          <div className="relative w-full lg:w-72 shrink-0">
            <Search className="h-4 w-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar comemoração, feriado ou evento..."
              className="w-full bg-zinc-950 border border-zinc-800 rounded-xl pl-9 pr-8 py-2 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-purple-500"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white"
                title="Limpar busca"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Split: Calendar Grid + Selected Day & Upcoming List */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left/Center: Monthly Grid */}
        <div className="xl:col-span-8 bg-zinc-900/90 border border-zinc-800 rounded-[28px] p-4 sm:p-6 shadow-xl space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-zinc-800">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={goPrevMonth}
                className="p-2 rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 hover:text-white transition-colors cursor-pointer"
                aria-label="Mês anterior"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>

              <div className="flex items-center gap-2">
                <select
                  aria-label="Selecionar mês"
                  value={currentMonth}
                  onChange={(e) => setCurrentMonth(Number(e.target.value))}
                  className="bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-1.5 text-sm sm:text-base font-black text-white uppercase tracking-tight focus:outline-none focus:ring-2 focus:ring-purple-500 cursor-pointer"
                >
                  {MONTH_NAMES.map((name, idx) => (
                    <option key={name} value={idx}>
                      {name}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Selecionar ano"
                  value={currentYear}
                  onChange={(e) => setCurrentYear(Number(e.target.value))}
                  className="bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-1.5 text-sm sm:text-base font-black text-[#00FFFF] tabular-nums focus:outline-none focus:ring-2 focus:ring-purple-500 cursor-pointer"
                >
                  {yearsAvailable.map((yr) => (
                    <option key={yr} value={yr}>
                      {yr}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={goNextMonth}
                className="p-2 rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 hover:text-white transition-colors cursor-pointer"
                aria-label="Próximo mês"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={goToday}
                className="px-3.5 py-1.5 rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-xs font-black uppercase tracking-wider text-zinc-300 hover:text-white transition-colors cursor-pointer"
              >
                Hoje
              </button>
            </div>
          </div>

          {/* Weekday Headers */}
          <div className="grid grid-cols-7 gap-1.5 text-center">
            {WEEKDAYS_SHORT.map((wd) => (
              <div
                key={wd}
                className="text-[10px] font-black uppercase tracking-widest text-zinc-400 py-1.5"
              >
                {wd}
              </div>
            ))}
          </div>

          {/* Days Grid */}
          {isLoading ? (
            <div className="py-20 text-center text-sm text-zinc-400">
              Carregando eventos do calendário...
            </div>
          ) : (
            <div className="grid grid-cols-7 gap-1.5">
              {calendarCells.map((cell) => {
                const dayEvents = filteredEvents.filter((ev) => eventCoversDate(ev, cell.dateStr));
                const isToday = cell.dateStr === todayStr;
                const isSelected = cell.dateStr === selectedDateStr;
                const hasHoliday = dayEvents.some((ev) => ev.seasonalKind === "feriado");
                const hasSeasonStart = dayEvents.some((ev) => ev.seasonalKind === "estacao");

                return (
                  <div
                    key={cell.dateStr}
                    onClick={() => setSelectedDateStr(cell.dateStr)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setSelectedDateStr(cell.dateStr);
                      }
                    }}
                    className={`min-h-[88px] sm:min-h-[108px] rounded-2xl p-1.5 sm:p-2 border transition-all flex flex-col gap-1 cursor-pointer text-left ${
                      isSelected
                        ? "bg-purple-950/40 border-purple-400/70 ring-1 ring-purple-400/40"
                        : hasHoliday && cell.inMonth
                        ? "bg-red-950/20 border-red-500/35 hover:border-red-400/60"
                        : hasSeasonStart && cell.inMonth
                        ? "bg-emerald-950/20 border-emerald-500/35 hover:border-emerald-400/60"
                        : cell.inMonth
                        ? "bg-zinc-950/75 border-zinc-800/90 hover:border-zinc-700"
                        : "bg-zinc-950/30 border-zinc-900 text-zinc-600 opacity-55"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={`text-xs font-black tabular-nums w-6 h-6 rounded-full flex items-center justify-center ${
                          isToday
                            ? "bg-[#00FFFF] text-zinc-950 shadow"
                            : hasHoliday && cell.inMonth
                            ? "text-red-300"
                            : cell.inMonth
                            ? "text-zinc-200"
                            : "text-zinc-600"
                        }`}
                      >
                        {cell.day}
                      </span>

                      {dayEvents.length > 0 && (
                        <span className="text-[9px] font-black px-1.5 py-0.5 rounded-full bg-zinc-800 text-zinc-300 tabular-nums">
                          {dayEvents.length}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-col gap-1 overflow-hidden">
                      {dayEvents.slice(0, 2).map((ev) => {
                        const meta = CATEGORY_META[ev.category];
                        const chipStyle = ev.isSeasonal ? meta.seasonalChipClass : meta.chipClass;
                        const prefix = ev.isSeasonal
                          ? ev.seasonalKind === "feriado"
                            ? "🇧🇷 "
                            : ev.seasonalKind === "estacao"
                            ? "🌿 "
                            : ev.seasonalKind === "musica"
                            ? "🎵 "
                            : "🎉 "
                          : ev.highlight
                          ? "★ "
                          : "";
                        return (
                          <button
                            key={ev.id}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedDateStr(cell.dateStr);
                              setDetailEvent(ev);
                            }}
                            title={`${ev.title}${ev.time ? ` (${ev.time})` : ""}`}
                            className={`w-full text-left px-1.5 py-0.5 rounded-md text-[10px] font-bold truncate transition-colors cursor-pointer ${chipStyle}`}
                          >
                            {prefix}
                            {ev.title}
                          </button>
                        );
                      })}
                      {dayEvents.length > 2 && (
                        <span className="text-[9px] font-bold text-zinc-400 pl-1">
                          +{dayEvents.length - 2} mais
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Legend */}
          <div className="pt-2 border-t border-zinc-800/80 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-zinc-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-amber-500 inline-block" />
              Eventos Cadastrados IMO
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span>🇧🇷</span>
              Feriado Nacional / Ponto
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span>🎵</span>
              Data Musical / Artística
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span>🌿</span>
              Mudança de Estação
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span>🎉</span>
              Data Comemorativa
            </span>
          </div>
        </div>

        {/* Right Sidebar: Selected Day Details + Upcoming Events */}
        <div className="xl:col-span-4 space-y-5">
          {/* Selected Day Box */}
          <div className="bg-zinc-900/90 border border-zinc-800 rounded-[28px] p-5 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-2 pb-3 border-b border-zinc-800">
              <div>
                <p className="text-[10px] font-black uppercase tracking-widest text-[#00FFFF]">
                  Dia Selecionado
                </p>
                <h4 className="text-sm font-black text-white mt-0.5">
                  {formatDateLongPtBr(selectedDateStr)}
                </h4>
              </div>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => openCreateModal(selectedDateStr)}
                  className="px-2.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 text-[10px] font-black uppercase tracking-wider flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <Plus className="h-3 w-3" />
                  <span>Neste Dia</span>
                </button>
              )}
            </div>

            {selectedDayEvents.length === 0 ? (
              <div className="py-6 text-center space-y-2">
                <p className="text-xs text-zinc-400">
                  Nenhum evento programado ou data comemorativa registrada para este dia.
                </p>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => openCreateModal(selectedDateStr)}
                    className="text-xs font-bold text-amber-400 hover:text-amber-300 underline cursor-pointer"
                  >
                    + Cadastrar evento para {formatDatePtBr(selectedDateStr)}
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-2.5">
                {selectedDayEvents.map((ev) => {
                  const meta = CATEGORY_META[ev.category];
                  return (
                    <div
                      key={ev.id}
                      onClick={() => setDetailEvent(ev)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setDetailEvent(ev);
                        }
                      }}
                      className={`p-3.5 rounded-2xl bg-zinc-950/90 border ${meta.borderClass} hover:bg-zinc-950 transition-all cursor-pointer space-y-1.5`}
                    >
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        {renderEventKindBadge(ev)}
                        {!ev.isSeasonal && ev.highlight && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-black text-amber-300">
                            <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                            Destaque
                          </span>
                        )}
                      </div>
                      <h5 className="text-sm font-black text-white leading-snug">{ev.title}</h5>
                      {ev.description && (
                        <p className="text-[11px] text-zinc-400 line-clamp-2">{ev.description}</p>
                      )}
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-zinc-400">
                        {ev.time && (
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3 w-3 text-zinc-500" />
                            {ev.time}
                          </span>
                        )}
                        {ev.location && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3 w-3 text-zinc-500" />
                            {ev.location}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Upcoming Events Feed */}
          <div className="bg-zinc-900/90 border border-zinc-800 rounded-[28px] p-5 shadow-xl space-y-4">
            <div className="space-y-3 pb-3 border-b border-zinc-800">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-amber-400">
                    Programação Futura &amp; Sazonal
                  </p>
                  <h4 className="text-sm font-black text-white mt-0.5">
                    Próximos Eventos ({upcomingFilteredEvents.length})
                  </h4>
                </div>
              </div>

              {/* Sub-abas para não deixar datas comemorativas esconderem futuros eventos do IMO */}
              <div className="grid grid-cols-3 gap-1.5 bg-zinc-950 p-1 rounded-xl border border-zinc-800">
                <button
                  type="button"
                  onClick={() => setUpcomingTab("all")}
                  className={`py-1.5 px-2 rounded-lg text-[10px] font-black uppercase tracking-wider transition-colors cursor-pointer ${
                    upcomingTab === "all"
                      ? "bg-white text-zinc-950"
                      : "text-zinc-400 hover:text-white"
                  }`}
                >
                  Tudo
                </button>
                <button
                  type="button"
                  onClick={() => setUpcomingTab("imo")}
                  className={`py-1.5 px-2 rounded-lg text-[10px] font-black uppercase tracking-wider transition-colors cursor-pointer ${
                    upcomingTab === "imo"
                      ? "bg-amber-500 text-zinc-950"
                      : "text-amber-300/80 hover:text-amber-200"
                  }`}
                >
                  IMO ({upcomingImoEvents.length})
                </button>
                <button
                  type="button"
                  onClick={() => setUpcomingTab("seasonal")}
                  className={`py-1.5 px-2 rounded-lg text-[10px] font-black uppercase tracking-wider transition-colors cursor-pointer ${
                    upcomingTab === "seasonal"
                      ? "bg-sky-500 text-zinc-950"
                      : "text-sky-300/80 hover:text-sky-200"
                  }`}
                >
                  Sazonais
                </button>
              </div>
            </div>

            {upcomingFilteredEvents.length === 0 ? (
              <div className="py-6 text-center space-y-2">
                <Info className="h-6 w-6 text-zinc-600 mx-auto" />
                <p className="text-xs text-zinc-400">
                  {upcomingTab === "imo"
                    ? "Nenhum evento futuro do IMO cadastrado ainda."
                    : "Nenhum evento futuro encontrado com os filtros atuais."}
                </p>
                {isAdmin && upcomingTab === "imo" && (
                  <button
                    type="button"
                    onClick={() => openCreateModal()}
                    className="text-xs font-bold text-amber-400 hover:text-amber-300 underline cursor-pointer"
                  >
                    + Criar futuro evento no IMO
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                {upcomingFilteredEvents.slice(0, 60).map((ev) => {
                  return (
                    <div
                      key={ev.id}
                      onClick={() => {
                        setSelectedDateStr(ev.dateStr);
                        const [y, m] = ev.dateStr.split("-").map(Number);
                        if (y && m) {
                          setCurrentYear(y);
                          setCurrentMonth(m - 1);
                        }
                        setDetailEvent(ev);
                      }}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setDetailEvent(ev);
                        }
                      }}
                      className="p-3 rounded-2xl bg-zinc-950/80 border border-zinc-800 hover:border-zinc-700 transition-all cursor-pointer flex items-start gap-3"
                    >
                      <div className="w-12 shrink-0 rounded-xl bg-zinc-900 border border-zinc-800 py-1.5 text-center">
                        <p className="text-[9px] font-black uppercase text-zinc-400">
                          {MONTH_NAMES[Number(ev.dateStr.slice(5, 7)) - 1]?.slice(0, 3) || ""}
                        </p>
                        <p className="text-base font-black text-white tabular-nums leading-tight">
                          {ev.dateStr.slice(8, 10)}
                        </p>
                        <p className="text-[9px] font-bold text-zinc-500 tabular-nums">
                          {ev.dateStr.slice(0, 4)}
                        </p>
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {renderEventKindBadge(ev, true)}
                          {!ev.isSeasonal && ev.highlight && (
                            <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                          )}
                        </div>
                        <p className="text-xs font-black text-white truncate">{ev.title}</p>
                        {(ev.time || ev.location) && (
                          <p className="text-[11px] text-zinc-400 truncate">
                            {[ev.time, ev.location].filter(Boolean).join(" • ")}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {pastImoAndFilteredEvents.length > 0 && (
              <details className="pt-2 border-t border-zinc-800">
                <summary className="text-[11px] font-bold text-zinc-400 hover:text-zinc-200 cursor-pointer select-none">
                  Ver eventos anteriores ({pastImoAndFilteredEvents.length})
                </summary>
                <div className="mt-2.5 space-y-2 max-h-48 overflow-y-auto pr-1">
                  {pastImoAndFilteredEvents.slice(0, 40).map((ev) => (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => setDetailEvent(ev)}
                      className="w-full text-left p-2.5 rounded-xl bg-zinc-950/50 border border-zinc-800/70 hover:border-zinc-700 text-xs flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <span className="font-bold text-zinc-300 truncate">{ev.title}</span>
                      <span className="text-[10px] text-zinc-500 shrink-0 tabular-nums">
                        {formatDatePtBr(ev.dateStr)}
                      </span>
                    </button>
                  ))}
                </div>
              </details>
            )}
          </div>
        </div>
      </div>

      {/* Event Details Modal */}
      {detailEvent && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="relative w-full max-w-lg rounded-[28px] bg-zinc-900 border border-zinc-700 p-6 sm:p-7 shadow-2xl space-y-5">
            <button
              type="button"
              onClick={() => {
                setDetailEvent(null);
                setConfirmDeleteId(null);
              }}
              className="absolute top-4 right-4 p-2 rounded-full text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer"
              aria-label="Fechar detalhes"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="space-y-3 pr-8">
              <div className="flex flex-wrap items-center gap-2">
                {renderEventKindBadge(detailEvent)}
                <span
                  className={`inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider px-3 py-0.5 rounded-full border ${
                    CATEGORY_META[detailEvent.category].badgeClass
                  }`}
                >
                  {renderCategoryIcon(detailEvent.category, "h-3 w-3")}
                  {CATEGORY_META[detailEvent.category].shortLabel}
                </span>
                {!detailEvent.isSeasonal && detailEvent.highlight && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/35">
                    <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                    Destaque IMO
                  </span>
                )}
              </div>

              <h3 className="text-xl sm:text-2xl font-black text-white leading-tight">
                {detailEvent.title}
              </h3>
            </div>

            <div className="space-y-2.5 rounded-2xl bg-zinc-950/80 border border-zinc-800 p-4 text-xs sm:text-sm text-zinc-200">
              <div className="flex items-center gap-2.5">
                <Calendar className="h-4 w-4 text-[#00FFFF] shrink-0" />
                <span>
                  {formatDatePtBr(detailEvent.dateStr)}
                  {detailEvent.endDateStr && detailEvent.endDateStr > detailEvent.dateStr
                    ? ` até ${formatDatePtBr(detailEvent.endDateStr)}`
                    : ""}
                </span>
              </div>
              {detailEvent.time && (
                <div className="flex items-center gap-2.5">
                  <Clock className="h-4 w-4 text-amber-400 shrink-0" />
                  <span>{detailEvent.time}</span>
                </div>
              )}
              {detailEvent.location && (
                <div className="flex items-center gap-2.5">
                  <MapPin className="h-4 w-4 text-emerald-400 shrink-0" />
                  <span>{detailEvent.location}</span>
                </div>
              )}
            </div>

            {detailEvent.description && (
              <div className="text-sm text-zinc-300 leading-relaxed whitespace-pre-wrap max-h-60 overflow-y-auto pr-1">
                {detailEvent.description}
              </div>
            )}

            {detailEvent.link && isValidSafeHttpUrl(detailEvent.link) && (
              <a
                href={detailEvent.link}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-[#00FFFF]/15 hover:bg-[#00FFFF]/25 text-[#00FFFF] border border-[#00FFFF]/35 text-xs font-black uppercase tracking-wider transition-all"
              >
                <ExternalLink className="h-4 w-4" />
                <span>Mais Informações / Programação Oficial</span>
              </a>
            )}

            {detailEvent.isSeasonal && (
              <div className="pt-3 border-t border-zinc-800 space-y-3">
                <p className="text-xs text-zinc-400">
                  Data automática do Calendário Sazonal Brasileiro &amp; Cultural integrado ao IMO.
                </p>
                {isAdmin && (
                  <Button
                    type="button"
                    onClick={() => openCreateFromSeasonal(detailEvent)}
                    className="w-full bg-amber-500 hover:bg-amber-400 text-zinc-950 font-black text-xs uppercase tracking-wider px-4 py-2.5 rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="h-4 w-4" />
                    <span>Agendar Evento IMO nesta Data</span>
                  </Button>
                )}
              </div>
            )}

            {isAdmin && !detailEvent.isSeasonal && (
              <div className="pt-3 border-t border-zinc-800 flex flex-wrap items-center justify-between gap-3">
                <Button
                  type="button"
                  onClick={() => openEditModal(detailEvent)}
                  className="bg-amber-500 hover:bg-amber-400 text-zinc-950 font-black text-xs uppercase tracking-wider px-4 py-2.5 rounded-xl flex items-center gap-1.5 cursor-pointer"
                >
                  <Edit2 className="h-3.5 w-3.5" />
                  <span>Editar Evento</span>
                </Button>

                {confirmDeleteId === detailEvent.id ? (
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      onClick={() => handleDeleteEvent(detailEvent.id)}
                      className="bg-red-600 hover:bg-red-500 text-white font-black text-xs uppercase px-3.5 py-2 rounded-xl cursor-pointer"
                    >
                      Confirmar Exclusão
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => setConfirmDeleteId(null)}
                      className="text-zinc-400 hover:text-white text-xs cursor-pointer"
                    >
                      Cancelar
                    </Button>
                  </div>
                ) : (
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => setConfirmDeleteId(detailEvent.id)}
                    className="text-red-400 hover:text-red-300 hover:bg-red-500/10 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Excluir</span>
                  </Button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Admin-Only Create / Edit Event Modal */}
      {isAdmin && isFormOpen && (
        <div className="fixed inset-0 z-[95] flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm">
          <div className="relative w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-[28px] bg-zinc-900 border border-zinc-700 p-6 sm:p-7 shadow-2xl space-y-5">
            <button
              type="button"
              onClick={() => setIsFormOpen(false)}
              className="absolute top-4 right-4 p-2 rounded-full text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer"
              aria-label="Fechar formulário"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="space-y-1 pr-8">
              <p className="text-[10px] font-black uppercase tracking-widest text-amber-400">
                Exclusivo Administração IMO • Suporte a Futuros Eventos
              </p>
              <h3 className="text-xl font-black text-white uppercase">
                {editingEventId
                  ? "Editar Evento do Calendário"
                  : "Novo / Futuro Evento no Calendário IMO"}
              </h3>
            </div>

            <form onSubmit={handleSaveEvent} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase tracking-wider text-zinc-300 block">
                  Título do Evento *
                </label>
                <input
                  type="text"
                  required
                  maxLength={150}
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="Ex: Recital de Fim de Ano / Festival IMO 2027"
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold uppercase tracking-wider text-zinc-300 block">
                    Categoria *
                  </label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value as AcademicEventCategory)}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                  >
                    {(Object.keys(CATEGORY_META) as AcademicEventCategory[]).map((cat) => (
                      <option key={cat} value={cat}>
                        {CATEGORY_META[cat].label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold uppercase tracking-wider text-zinc-300 block">
                    Horário (Opcional)
                  </label>
                  <input
                    type="text"
                    maxLength={40}
                    value={formTime}
                    onChange={(e) => setFormTime(e.target.value)}
                    placeholder="Ex: 19h30 ou 14h às 18h"
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold uppercase tracking-wider text-zinc-300 block">
                    Data Inicial (Mês / Ano Futuro Livre) *
                  </label>
                  <input
                    type="date"
                    required
                    value={formDateStr}
                    onChange={(e) => setFormDateStr(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold uppercase tracking-wider text-zinc-300 block">
                    Data Final (se durar vários dias)
                  </label>
                  <input
                    type="date"
                    value={formEndDateStr}
                    min={formDateStr}
                    onChange={(e) => setFormEndDateStr(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase tracking-wider text-zinc-300 block">
                  Local / Cidade / Espaço Cultural
                </label>
                <input
                  type="text"
                  maxLength={200}
                  value={formLocation}
                  onChange={(e) => setFormLocation(e.target.value)}
                  placeholder="Ex: Teatro Municipal / Praça Central / Estúdio Virtual IMO"
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase tracking-wider text-zinc-300 block">
                  Link de Divulgação / Ingressos (Opcional)
                </label>
                <input
                  type="url"
                  maxLength={500}
                  value={formLink}
                  onChange={(e) => setFormLink(e.target.value)}
                  placeholder="https://..."
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase tracking-wider text-zinc-300 block">
                  Descrição e Detalhes
                </label>
                <textarea
                  rows={4}
                  maxLength={1500}
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder="Conte sobre a programação, atrações musicais, entrada gratuita ou valores, faixa etária e orientações para alunos e professores..."
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-amber-500 resize-none"
                />
              </div>

              <label className="flex items-center gap-2.5 cursor-pointer select-none bg-zinc-950/80 border border-zinc-800 rounded-xl p-3">
                <input
                  type="checkbox"
                  checked={formHighlight}
                  onChange={(e) => setFormHighlight(e.target.checked)}
                  className="w-4 h-4 accent-amber-500 rounded"
                />
                <span className="text-xs font-bold text-zinc-200">
                  Marcar como Evento em Destaque no calendário
                </span>
              </label>

              <div className="flex justify-end gap-2.5 pt-2">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setIsFormOpen(false)}
                  className="text-zinc-400 hover:text-white rounded-xl cursor-pointer"
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  disabled={isSaving}
                  className="bg-amber-500 hover:bg-amber-400 text-zinc-950 font-black px-6 py-2.5 rounded-xl text-xs uppercase tracking-wider cursor-pointer"
                >
                  {isSaving
                    ? "Salvando..."
                    : editingEventId
                    ? "Salvar Alterações"
                    : "Publicar Evento"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
