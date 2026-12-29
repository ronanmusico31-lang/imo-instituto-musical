import React, { useEffect, useMemo, useState } from "react";
import {
  HeartHandshake,
  ArrowLeft,
  Gift,
  Utensils,
  Shirt,
  Snowflake,
  BadgePercent,
  Calendar,
  ShieldCheck,
  Sparkles,
  MessageCircle,
  Users,
  Lock,
  CheckCircle2,
  MapPin,
  Clock,
  FileText,
  Palette,
} from "lucide-react";
import { collection, limit, onSnapshot, query } from "firebase/firestore";
import { db } from "../lib/firebase";
import { handleFirestoreError, OperationType } from "../lib/firestoreError";
import { Button } from "./ui/button";
import {
  ONG_DONATION_CATEGORIES,
  ONG_SCFV_ANNUAL_SCHEDULE,
  ONG_SCFV_AXES,
  OngEventRecord,
  OngTransparencyEntry,
  isOngOwnerEmail,
} from "../lib/ongScfvData";

interface OngImoPortalProps {
  currentUserEmail?: string | null;
  onBack?: () => void;
  onOpenAdminPanel?: () => void;
  onOpenAcademicCalendar?: () => void;
}

function formatDatePtBr(dateStr: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
  const [y, m, d] = dateStr.split("-");
  return `${d}/${m}/${y}`;
}

export function OngImoPortal({
  currentUserEmail,
  onBack,
  onOpenAdminPanel,
  onOpenAcademicCalendar,
}: OngImoPortalProps) {
  const currentMonthNumber = useMemo(() => new Date().getMonth() + 1, []);
  const isOwner = isOngOwnerEmail(currentUserEmail);

  const [transparencyEntries, setTransparencyEntries] = useState<OngTransparencyEntry[]>([]);
  const [ongEvents, setOngEvents] = useState<OngEventRecord[]>([]);
  const [loadingTransparency, setLoadingTransparency] = useState(true);
  const [loadingEvents, setLoadingEvents] = useState(true);

  const [scheduleFilter, setScheduleFilter] = useState<"all" | "current" | "colors">("all");
  const [selectedAxisFilter, setSelectedAxisFilter] = useState<string>("all");

  useEffect(() => {
    const q = query(collection(db, "ong_transparency"), limit(60));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const loaded: OngTransparencyEntry[] = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data() as OngTransparencyEntry;
          if (!data.title) return;
          loaded.push({ ...data, id: data.id || docSnap.id });
        });
        loaded.sort((a, b) => (b.publishedAt || "").localeCompare(a.publishedAt || ""));
        setTransparencyEntries(loaded);
        setLoadingTransparency(false);
      },
      (err) => {
        setLoadingTransparency(false);
        try {
          handleFirestoreError(err, OperationType.LIST, "ong_transparency");
        } catch (wrapped) {
          console.warn(wrapped);
        }
      }
    );
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const q = query(collection(db, "ong_events"), limit(60));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const loaded: OngEventRecord[] = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data() as OngEventRecord;
          if (!data.title || !data.dateStr) return;
          loaded.push({ ...data, id: data.id || docSnap.id });
        });
        loaded.sort((a, b) => a.dateStr.localeCompare(b.dateStr));
        setOngEvents(loaded);
        setLoadingEvents(false);
      },
      (err) => {
        setLoadingEvents(false);
        try {
          handleFirestoreError(err, OperationType.LIST, "ong_events");
        } catch (wrapped) {
          console.warn(wrapped);
        }
      }
    );
    return () => unsubscribe();
  }, []);

  const summaryDoc = useMemo(
    () => transparencyEntries.find((e) => e.entryType === "summary" || e.id === "summary_totals") || null,
    [transparencyEntries]
  );

  const publicReports = useMemo(
    () => transparencyEntries.filter((e) => e.entryType !== "summary" && e.id !== "summary_totals"),
    [transparencyEntries]
  );

  const filteredScheduleMonths = useMemo(() => {
    return ONG_SCFV_ANNUAL_SCHEDULE.filter((item) => {
      if (scheduleFilter === "current" && item.monthNumber !== currentMonthNumber) return false;
      if (selectedAxisFilter !== "all" && item.axisTitle !== selectedAxisFilter) return false;
      return true;
    });
  }, [scheduleFilter, selectedAxisFilter, currentMonthNumber]);

  const currentMonthData = useMemo(
    () =>
      ONG_SCFV_ANNUAL_SCHEDULE.find((m) => m.monthNumber === currentMonthNumber) ||
      ONG_SCFV_ANNUAL_SCHEDULE[0],
    [currentMonthNumber]
  );

  const whatsappDonationLink = useMemo(() => {
    const msg =
      "Olá Prof. Ronan! Quero fazer uma doação para a ONG IMO (SCFV) e saber mais sobre o benefício de 30% de desconto.";
    return `https://wa.me/5511988322480?text=${encodeURIComponent(msg)}`;
  }, []);

  return (
    <div className="space-y-8 text-zinc-100">
      {/* Hero Banner */}
      <div className="rounded-[32px] bg-gradient-to-br from-[#0e1b24] via-[#170f28] to-zinc-950 border border-emerald-500/30 p-6 sm:p-8 shadow-2xl relative overflow-hidden">
        <div className="absolute -right-14 -top-14 w-64 h-64 rounded-full bg-emerald-500/15 blur-3xl pointer-events-none" />
        <div className="absolute -left-14 -bottom-14 w-64 h-64 rounded-full bg-amber-500/10 blur-3xl pointer-events-none" />

        <div className="relative z-10 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {onBack && (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={onBack}
                  className="text-zinc-200 hover:text-white hover:bg-white/10 px-3 py-1.5 h-auto rounded-xl text-xs font-bold"
                >
                  <ArrowLeft className="h-3.5 w-3.5 mr-1.5" />
                  Voltar
                </Button>
              )}
              <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-[0.2em] px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/35">
                <HeartHandshake className="h-3.5 w-3.5" />
                Projeto Social • ONG IMO (SCFV)
              </span>
              <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider px-3 py-1 rounded-full bg-zinc-800/90 text-zinc-300 border border-zinc-700">
                Iniciativa Independente • Sem vínculo governamental no momento
              </span>
            </div>

            {isOwner && onOpenAdminPanel && (
              <Button
                type="button"
                onClick={onOpenAdminPanel}
                className="bg-amber-500 hover:bg-amber-400 text-zinc-950 font-black px-4 py-2.5 h-auto rounded-xl text-xs uppercase tracking-wider flex items-center gap-2 shadow-lg cursor-pointer"
              >
                <Lock className="h-3.5 w-3.5" />
                <span>Painel ADM (Arrecadações &amp; Mural)</span>
              </Button>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-8 space-y-3">
              <h2 className="text-2xl sm:text-4xl font-black tracking-tight text-white uppercase leading-tight">
                ONG IMO — Solidariedade, Música &amp; Convivência (SCFV)
              </h2>
              <p className="text-sm sm:text-base text-zinc-200 leading-relaxed max-w-3xl">
                A <strong className="text-emerald-300">ONG IMO</strong> nasce com o propósito de fortalecer vínculos familiares e comunitários através da solidariedade, arrecadando{" "}
                <strong className="text-amber-300">brinquedos, alimentos, roupas e agasalhos</strong> durante todo o ano e desenvolvendo ações sociais inspiradas nos eixos pedagógicos do{" "}
                <strong>Serviço de Convivência e Fortalecimento de Vínculos (SCFV)</strong>.
              </p>
              <p className="text-xs text-zinc-400 leading-relaxed max-w-2xl">
                Atualmente a ONG IMO é uma iniciativa própria e independente do Instituto Musical Online, ainda sem parceria ou vínculo com órgãos governamentais — construída passo a passo com total transparência junto à comunidade.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <a
                  href={whatsappDonationLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-black px-6 py-3.5 rounded-2xl text-xs uppercase tracking-wider shadow-lg shadow-emerald-500/20 transition-all"
                >
                  <MessageCircle className="h-4 w-4" />
                  <span>Quero Doar Agora (WhatsApp)</span>
                </a>
                {onOpenAcademicCalendar && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={onOpenAcademicCalendar}
                    className="border-purple-400/40 bg-purple-500/15 hover:bg-purple-500/25 text-purple-100 font-black px-5 py-3.5 h-auto rounded-2xl text-xs uppercase tracking-wider flex items-center gap-2 cursor-pointer"
                  >
                    <Calendar className="h-4 w-4 text-[#00FFFF]" />
                    <span>Ver no Calendário Acadêmico</span>
                  </Button>
                )}
              </div>
            </div>

            {/* Mês Atual SCFV Card */}
            <div className={`lg:col-span-4 rounded-3xl bg-zinc-950/85 border ${currentMonthData.borderClass} p-5 space-y-3 shadow-xl`}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-black uppercase tracking-widest text-zinc-400">
                  Mês Atual na ONG IMO
                </span>
                <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${currentMonthData.swatchClass}`}>
                  {currentMonthData.monthName}
                </span>
              </div>
              <h3 className="text-base font-black text-white leading-snug">
                {currentMonthData.scfvTitle}
              </h3>
              <p className="text-xs font-bold text-amber-300">
                {currentMonthData.colorTitle}
              </p>
              <p className="text-xs text-zinc-300 leading-relaxed">
                {currentMonthData.scfvDescription}
              </p>
              <div className="pt-1 border-t border-zinc-800 text-[10px] font-black uppercase tracking-wider text-emerald-300">
                Eixo: {currentMonthData.axisTitle}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Programa Solidário 30% OFF para Doadores */}
      <div className="rounded-[28px] bg-gradient-to-r from-amber-950/60 via-zinc-900 to-purple-950/50 border-2 border-amber-400/50 p-6 sm:p-7 shadow-xl space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-[0.2em] px-3 py-1 rounded-full bg-amber-500 text-zinc-950">
              <BadgePercent className="h-3.5 w-3.5" />
              Benefício Solidário ao Doador • 30% OFF
            </span>
            <h3 className="text-xl sm:text-2xl font-black text-white uppercase tracking-tight">
              Quem doa para a ONG IMO ganha 30% de Desconto!
            </h3>
            <p className="text-xs sm:text-sm text-zinc-300 max-w-3xl">
              Valorizamos cada gesto de solidariedade. Toda doação validada de brinquedos, alimentos, roupas ou agasalhos garante <strong className="text-amber-300">30% de desconto</strong> — tanto para quem já estuda quanto para quem quer começar no IMO!
            </p>
          </div>
          <div className="px-6 py-4 rounded-2xl bg-amber-400 text-zinc-950 text-center shrink-0 shadow-lg">
            <p className="text-3xl font-black leading-none">30% OFF</p>
            <p className="text-[10px] font-black uppercase tracking-widest mt-1">
              Para Todos os Doadores
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-2xl bg-zinc-950/85 border border-emerald-500/35 p-5 flex items-start gap-4">
            <div className="w-11 h-11 rounded-2xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center text-emerald-300 shrink-0">
              <Users className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <h4 className="text-sm font-black text-white uppercase">
                Já sou Aluno IMO
              </h4>
              <p className="text-xs text-zinc-300 leading-relaxed">
                Ao entregar sua doação de brinquedos, alimentos, roupas ou agasalhos, você recebe <strong className="text-emerald-300">30% de desconto na mensalidade</strong> registrada diretamente pela administração.
              </p>
            </div>
          </div>

          <div className="rounded-2xl bg-zinc-950/85 border border-cyan-500/35 p-5 flex items-start gap-4">
            <div className="w-11 h-11 rounded-2xl bg-cyan-500/20 border border-cyan-400/30 flex items-center justify-center text-[#00FFFF] shrink-0">
              <Sparkles className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <h4 className="text-sm font-black text-white uppercase">
                Ainda NÃO sou Aluno IMO
              </h4>
              <p className="text-xs text-zinc-300 leading-relaxed">
                Quem ainda não estuda no IMO e realiza uma doação também ganha <strong className="text-[#00FFFF]">30% de desconto</strong> para iniciar suas aulas de música conosco!
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* As 4 Frentes de Arrecadação */}
      <section className="space-y-4">
        <div className="space-y-1">
          <p className="text-[11px] font-black uppercase tracking-[0.2em] text-emerald-400">
            O que Arrecadamos
          </p>
          <h3 className="text-xl sm:text-2xl font-black text-white uppercase tracking-tight">
            Frentes Permanentes de Arrecadação
          </h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              key: "brinquedos" as const,
              icon: <Gift className="h-6 w-6 text-amber-300" />,
              total: summaryDoc?.totalToys,
              unit: "un.",
              bg: "border-amber-500/30 bg-amber-950/20",
            },
            {
              key: "alimentos" as const,
              icon: <Utensils className="h-6 w-6 text-emerald-300" />,
              total: summaryDoc?.totalFood,
              unit: "kg / itens",
              bg: "border-emerald-500/30 bg-emerald-950/20",
            },
            {
              key: "roupas" as const,
              icon: <Shirt className="h-6 w-6 text-cyan-300" />,
              total: summaryDoc?.totalClothes,
              unit: "peças",
              bg: "border-cyan-500/30 bg-cyan-950/20",
            },
            {
              key: "agasalhos" as const,
              icon: <Snowflake className="h-6 w-6 text-purple-300" />,
              total: summaryDoc?.totalWinterCoats,
              unit: "peças",
              bg: "border-purple-500/30 bg-purple-950/20",
            },
          ].map((front) => {
            const meta = ONG_DONATION_CATEGORIES[front.key];
            return (
              <div
                key={front.key}
                className={`rounded-3xl border ${front.bg} p-5 flex flex-col justify-between gap-4 shadow-lg`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="w-11 h-11 rounded-2xl bg-zinc-950/80 border border-white/10 flex items-center justify-center">
                      {front.icon}
                    </div>
                    <span className="text-xl">{meta.emoji}</span>
                  </div>
                  <h4 className="text-lg font-black text-white uppercase">{meta.label}</h4>
                  <p className="text-xs text-zinc-300 leading-relaxed">{meta.shortDesc}</p>
                </div>

                <div className="pt-3 border-t border-white/10 flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase tracking-wider text-zinc-400">
                    Total no Mural
                  </span>
                  <span className="text-sm font-black text-white tabular-nums">
                    {typeof front.total === "number" ? `${front.total} ${front.unit}` : "Em arrecadação"}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Mural de Transparência Público */}
      <section className="rounded-[28px] bg-zinc-900/90 border border-zinc-800 p-6 sm:p-7 shadow-xl space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-zinc-800">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-[0.2em] text-[#00FFFF]">
              <ShieldCheck className="h-3.5 w-3.5" />
              Prestação de Contas Comunitária
            </span>
            <h3 className="text-xl sm:text-2xl font-black text-white uppercase tracking-tight">
              Mural de Transparência — ONG IMO
            </h3>
            <p className="text-xs text-zinc-400">
              Acompanhe os resultados consolidados das arrecadações e entregas realizadas à comunidade (dados pessoais dos doadores permanecem protegidos).
            </p>
          </div>

          {summaryDoc && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <div className="px-4 py-2 rounded-2xl bg-zinc-950 border border-zinc-800 text-center">
                <p className="text-[10px] font-black uppercase text-zinc-400">Doações</p>
                <p className="text-lg font-black text-emerald-400 tabular-nums">
                  {summaryDoc.totalDonationsCount ?? 0}
                </p>
              </div>
              <div className="px-4 py-2 rounded-2xl bg-zinc-950 border border-zinc-800 text-center">
                <p className="text-[10px] font-black uppercase text-zinc-400">Benefícios 30%</p>
                <p className="text-lg font-black text-amber-400 tabular-nums">
                  {summaryDoc.totalDiscountsGranted ?? 0}
                </p>
              </div>
            </div>
          )}
        </div>

        {summaryDoc && (
          <div className="rounded-2xl bg-emerald-950/25 border border-emerald-500/30 p-4 sm:p-5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-sm font-black text-emerald-300 uppercase flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4" />
                {summaryDoc.title}
              </h4>
              <span className="text-[11px] font-bold text-zinc-400">
                Atualizado em {formatDatePtBr(summaryDoc.publishedAt)}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-zinc-200 leading-relaxed">{summaryDoc.summary}</p>
          </div>
        )}

        {loadingTransparency ? (
          <div className="py-10 text-center text-xs text-zinc-400">
            Carregando mural de transparência...
          </div>
        ) : publicReports.length === 0 ? (
          <div className="py-10 text-center rounded-2xl border border-dashed border-zinc-800 bg-zinc-950/50 space-y-2 px-4">
            <FileText className="h-7 w-7 text-zinc-600 mx-auto" />
            <p className="text-sm font-bold text-zinc-300">
              Mural de Transparência pronto para as primeiras publicações!
            </p>
            <p className="text-xs text-zinc-500 max-w-lg mx-auto">
              Assim que a administração registrar e publicar as prestações de contas e entregas, todos os relatórios aparecerão aqui publicamente.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {publicReports.map((entry) => {
              const catMeta =
                entry.category !== "geral"
                  ? ONG_DONATION_CATEGORIES[entry.category]
                  : null;
              return (
                <div
                  key={entry.id}
                  className="rounded-2xl bg-zinc-950/85 border border-zinc-800 p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full border ${
                        catMeta
                          ? catMeta.badgeClass
                          : "bg-cyan-500/15 text-cyan-300 border-cyan-500/35"
                      }`}
                    >
                      {catMeta ? `${catMeta.emoji} ${catMeta.label}` : "Transparência Geral"}
                    </span>
                    <span className="text-[11px] font-bold text-zinc-400 tabular-nums">
                      {entry.monthRef} • {formatDatePtBr(entry.publishedAt)}
                    </span>
                  </div>

                  <h4 className="text-base font-black text-white leading-snug">{entry.title}</h4>

                  <div className="flex flex-wrap gap-2 text-[11px]">
                    <span className="px-2.5 py-1 rounded-lg bg-zinc-900 border border-zinc-800 text-amber-300 font-bold">
                      Arrecadado / Entregue: {entry.quantityText}
                    </span>
                    {entry.beneficiariesText && (
                      <span className="px-2.5 py-1 rounded-lg bg-zinc-900 border border-zinc-800 text-emerald-300 font-bold">
                        Destino: {entry.beneficiariesText}
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-zinc-300 leading-relaxed whitespace-pre-wrap">
                    {entry.summary}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Eventos & Ações da ONG IMO */}
      <section className="rounded-[28px] bg-zinc-900/90 border border-zinc-800 p-6 sm:p-7 shadow-xl space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-zinc-800">
          <div className="space-y-1">
            <span className="text-[10px] font-black uppercase tracking-[0.2em] text-purple-300 block">
              Ações &amp; Campanhas Agendadas
            </span>
            <h3 className="text-xl font-black text-white uppercase tracking-tight">
              Eventos da ONG IMO ({ongEvents.length})
            </h3>
          </div>
          {onOpenAcademicCalendar && (
            <Button
              type="button"
              variant="outline"
              onClick={onOpenAcademicCalendar}
              className="border-zinc-700 bg-zinc-950 hover:bg-zinc-800 text-zinc-200 text-xs font-bold rounded-xl cursor-pointer"
            >
              <Calendar className="h-3.5 w-3.5 mr-1.5 text-[#00FFFF]" />
              Abrir Calendário Acadêmico Completo
            </Button>
          )}
        </div>

        {loadingEvents ? (
          <div className="py-8 text-center text-xs text-zinc-400">Carregando eventos da ONG...</div>
        ) : ongEvents.length === 0 ? (
          <div className="py-8 text-center rounded-2xl border border-dashed border-zinc-800 bg-zinc-950/40 text-xs text-zinc-400">
            Nenhum evento específico da ONG cadastrado no momento. Confira abaixo o cronograma anual mensal e o calendário das cores.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {ongEvents.map((ev) => (
              <div
                key={ev.id}
                className="rounded-2xl bg-zinc-950/85 border border-zinc-800 p-4 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-purple-500/20 text-purple-200 border border-purple-400/35">
                    {formatDatePtBr(ev.dateStr)}
                    {ev.endDateStr && ev.endDateStr > ev.dateStr
                      ? ` a ${formatDatePtBr(ev.endDateStr)}`
                      : ""}
                  </span>
                  {ev.publishedToAcademicCalendar && (
                    <span className="text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                      No Calendário Acadêmico IMO
                    </span>
                  )}
                </div>
                <h4 className="text-sm sm:text-base font-black text-white">{ev.title}</h4>
                {ev.colorTheme && (
                  <p className="text-[11px] font-bold text-amber-300">{ev.colorTheme}</p>
                )}
                {ev.description && (
                  <p className="text-xs text-zinc-300 leading-relaxed">{ev.description}</p>
                )}
                <div className="flex flex-wrap items-center gap-3 text-[11px] text-zinc-400">
                  {ev.time && (
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      {ev.time}
                    </span>
                  )}
                  {ev.location && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3 w-3" />
                      {ev.location}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Cronograma Anual Temático (SCFV / ONGs) & Calendário das Cores */}
      <section className="rounded-[28px] bg-zinc-900/90 border border-zinc-800 p-6 sm:p-7 shadow-xl space-y-6">
        <div className="space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-[0.2em] text-amber-400">
                <Palette className="h-3.5 w-3.5" />
                Planejamento Anual ONG IMO (Base SCFV)
              </span>
              <h3 className="text-xl sm:text-2xl font-black text-white uppercase tracking-tight">
                Cronograma Temático Mensal &amp; Calendário das Cores
              </h3>
              <p className="text-xs text-zinc-300 max-w-3xl leading-relaxed">
                Estrutura anual dos assuntos trabalhados pela ONG IMO ao longo dos 12 meses, dividida nos três grandes eixos pedagógicos inspirados no SCFV:{" "}
                <strong className="text-white">"Eu comigo mesmo"</strong>,{" "}
                <strong className="text-white">"Eu com os outros"</strong> e{" "}
                <strong className="text-white">"Eu com a cidade"</strong>.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setScheduleFilter("all")}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-black uppercase tracking-wider border cursor-pointer ${
                  scheduleFilter === "all"
                    ? "bg-white text-zinc-950 border-white"
                    : "bg-zinc-950 text-zinc-400 border-zinc-800 hover:text-white"
                }`}
              >
                Todos os 12 Meses
              </button>
              <button
                type="button"
                onClick={() => setScheduleFilter("current")}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-black uppercase tracking-wider border cursor-pointer ${
                  scheduleFilter === "current"
                    ? "bg-emerald-500 text-zinc-950 border-emerald-400"
                    : "bg-zinc-950 text-zinc-400 border-zinc-800 hover:text-white"
                }`}
              >
                Mês Atual ({currentMonthData.monthName})
              </button>
              <button
                type="button"
                onClick={() => setScheduleFilter("colors")}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-black uppercase tracking-wider border cursor-pointer ${
                  scheduleFilter === "colors"
                    ? "bg-amber-500 text-zinc-950 border-amber-400"
                    : "bg-zinc-950 text-zinc-400 border-zinc-800 hover:text-white"
                }`}
              >
                Foco nas Cores
              </button>
            </div>
          </div>

          {/* 3 Eixos Pedagógicos */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
            {ONG_SCFV_AXES.map((axis) => {
              const isSelected = selectedAxisFilter === axis.title;
              return (
                <button
                  key={axis.id}
                  type="button"
                  onClick={() =>
                    setSelectedAxisFilter((prev) => (prev === axis.title ? "all" : axis.title))
                  }
                  className={`text-left rounded-2xl p-4 border transition-all cursor-pointer ${
                    isSelected
                      ? "bg-purple-950/50 border-purple-400 ring-1 ring-purple-400/40"
                      : "bg-zinc-950/75 border-zinc-800 hover:border-zinc-700"
                  }`}
                >
                  <p className="text-[10px] font-black uppercase tracking-widest text-purple-300">
                    Grande Eixo SCFV
                  </p>
                  <h4 className="text-sm font-black text-white mt-0.5">{axis.title}</h4>
                  <p className="text-[11px] text-zinc-400 mt-1 leading-relaxed">{axis.description}</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Cards dos 12 Meses */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredScheduleMonths.map((item) => {
            const isCurrent = item.monthNumber === currentMonthNumber;
            return (
              <div
                key={item.monthNumber}
                className={`rounded-3xl bg-zinc-950/85 border p-5 space-y-4 transition-all ${
                  isCurrent ? `${item.borderClass} ring-1 ring-white/20` : "border-zinc-800"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider ${item.swatchClass}`}
                    >
                      {item.monthName}
                    </span>
                    {isCurrent && (
                      <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/35">
                        Mês Vigente
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                    Eixo: {item.axisTitle}
                  </span>
                </div>

                {scheduleFilter !== "colors" && (
                  <div className="space-y-1.5">
                    <p className="text-[10px] font-black uppercase tracking-widest text-zinc-400">
                      Tema Mensal (SCFV / ONGs)
                    </p>
                    <h4 className="text-base font-black text-white">{item.scfvTitle}</h4>
                    <p className="text-xs text-zinc-300 leading-relaxed">{item.scfvDescription}</p>
                  </div>
                )}

                <div className="rounded-2xl bg-zinc-900/80 border border-zinc-800/90 p-3.5 space-y-1.5">
                  <p className="text-[10px] font-black uppercase tracking-widest text-amber-300">
                    Calendário das Cores nas ONGs e CRAS
                  </p>
                  <h5 className="text-sm font-black text-white">{item.colorTitle}</h5>
                  <p className="text-xs text-zinc-300 leading-relaxed">{item.colorDescription}</p>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
