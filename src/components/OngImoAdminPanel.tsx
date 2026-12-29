import React, { useEffect, useMemo, useState } from "react";
import {
  HeartHandshake,
  Plus,
  Edit2,
  Trash2,
  CheckCircle2,
  BadgePercent,
  ShieldCheck,
  Calendar,
  RefreshCw,
  Search,
  X,
  Lock,
  Eye,
  Sparkles,
} from "lucide-react";
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  setDoc,
} from "firebase/firestore";
import { toast } from "sonner";
import { db } from "../lib/firebase";
import { handleFirestoreError, OperationType } from "../lib/firestoreError";
import { Button } from "./ui/button";
import { AcademicEventCategory } from "../lib/seasonalCommemorations";
import {
  ONG_DONATION_CATEGORIES,
  ONG_SCFV_ANNUAL_SCHEDULE,
  OngDonationCategory,
  OngDonationRecord,
  OngDonationStatus,
  OngDonorType,
  OngEventRecord,
  OngTransparencyEntry,
  isOngOwnerEmail,
} from "../lib/ongScfvData";

interface OngImoAdminPanelProps {
  currentUserEmail?: string | null;
  usersList?: any[];
  onViewPublicOng?: () => void;
  onOpenAcademicCalendar?: () => void;
}

type AdminOngTab = "donations" | "transparency" | "events";

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function getTodayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function formatDatePtBr(dateStr: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
  const [y, m, d] = dateStr.split("-");
  return `${d}/${m}/${y}`;
}

const EVENT_CATEGORIES: Array<{ value: AcademicEventCategory; label: string }> = [
  { value: "cultural", label: "Cultural / Ação Comunitária" },
  { value: "academico", label: "Acadêmico / Roda de Conversa SCFV" },
  { value: "musica", label: "Música & Apresentação Solidária" },
  { value: "entretenimento", label: "Recreação & Convivência" },
  { value: "workshop", label: "Oficina / Workshop Social" },
  { value: "recesso", label: "Recesso / Campanha Especial" },
];

export function OngImoAdminPanel({
  currentUserEmail,
  usersList = [],
  onViewPublicOng,
  onOpenAcademicCalendar,
}: OngImoAdminPanelProps) {
  const isOwner = isOngOwnerEmail(currentUserEmail);
  const todayStr = useMemo(() => getTodayStr(), []);
  const currentMonthIdx = useMemo(() => new Date().getMonth() + 1, []);

  const [subTab, setSubTab] = useState<AdminOngTab>("donations");
  const [donations, setDonations] = useState<OngDonationRecord[]>([]);
  const [transparencyEntries, setTransparencyEntries] = useState<OngTransparencyEntry[]>([]);
  const [ongEvents, setOngEvents] = useState<OngEventRecord[]>([]);

  // Filters
  const [donationSearch, setDonationSearch] = useState("");
  const [donationCatFilter, setDonationCatFilter] = useState<"all" | OngDonationCategory>("all");
  const [donorTypeFilter, setDonorTypeFilter] = useState<"all" | OngDonorType>("all");

  // Donation Form
  const [editingDonationId, setEditingDonationId] = useState<string | null>(null);
  const [isSavingDonation, setIsSavingDonation] = useState(false);
  const [donorName, setDonorName] = useState("");
  const [donorPhone, setDonorPhone] = useState("");
  const [donorEmail, setDonorEmail] = useState("");
  const [donorType, setDonorType] = useState<OngDonorType>("aluno_imo");
  const [linkedStudentId, setLinkedStudentId] = useState("");
  const [itemCategory, setItemCategory] = useState<OngDonationCategory>("alimentos");
  const [itemDescription, setItemDescription] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [unitLabel, setUnitLabel] = useState("kg");
  const [donationDate, setDonationDate] = useState(todayStr);
  const [discountPercent, setDiscountPercent] = useState("30");
  const [discountApplied, setDiscountApplied] = useState(false);
  const [discountNotes, setDiscountNotes] = useState("");
  const [campaignMonth, setCampaignMonth] = useState(
    ONG_SCFV_ANNUAL_SCHEDULE.find((m) => m.monthNumber === currentMonthIdx)?.colorTitle || ""
  );
  const [donationStatus, setDonationStatus] = useState<OngDonationStatus>("recebido");

  // Transparency Form
  const [editingReportId, setEditingReportId] = useState<string | null>(null);
  const [isSavingReport, setIsSavingReport] = useState(false);
  const [isSyncingTotals, setIsSyncingTotals] = useState(false);
  const [reportTitle, setReportTitle] = useState("");
  const [reportCategory, setReportCategory] = useState<OngDonationCategory | "geral">("geral");
  const [reportMonthRef, setReportMonthRef] = useState(
    `${ONG_SCFV_ANNUAL_SCHEDULE[currentMonthIdx - 1]?.monthName || ""} ${new Date().getFullYear()}`
  );
  const [reportQuantityText, setReportQuantityText] = useState("");
  const [reportBeneficiariesText, setReportBeneficiariesText] = useState("");
  const [reportSummary, setReportSummary] = useState("");
  const [reportDate, setReportDate] = useState(todayStr);

  // Event Form
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [isSavingEvent, setIsSavingEvent] = useState(false);
  const [evtTitle, setEvtTitle] = useState("");
  const [evtDate, setEvtDate] = useState(todayStr);
  const [evtEndDate, setEvtEndDate] = useState("");
  const [evtTime, setEvtTime] = useState("");
  const [evtCategory, setEvtCategory] = useState<AcademicEventCategory>("cultural");
  const [evtScfvMonth, setEvtScfvMonth] = useState<number>(currentMonthIdx);
  const [evtColorTheme, setEvtColorTheme] = useState<string>(
    ONG_SCFV_ANNUAL_SCHEDULE[currentMonthIdx - 1]?.colorTitle || ""
  );
  const [evtLocation, setEvtLocation] = useState("ONG IMO (SCFV)");
  const [evtDescription, setEvtDescription] = useState("");
  const [evtPublishCalendar, setEvtPublishCalendar] = useState(true);

  useEffect(() => {
    if (!isOwner) return;
    const q = query(collection(db, "ong_donations"), limit(200));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: OngDonationRecord[] = [];
        snap.forEach((docSnap) => {
          const data = docSnap.data() as OngDonationRecord;
          if (!data.donorName) return;
          list.push({ ...data, id: data.id || docSnap.id });
        });
        list.sort((a, b) => (b.donationDate || "").localeCompare(a.donationDate || ""));
        setDonations(list);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, "ong_donations");
        } catch (e) {
          console.error(e);
        }
        toast.error("Erro ao carregar arrecadações da ONG IMO.");
      }
    );
    return () => unsub();
  }, [isOwner]);

  useEffect(() => {
    if (!isOwner) return;
    const q = query(collection(db, "ong_transparency"), limit(100));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: OngTransparencyEntry[] = [];
        snap.forEach((docSnap) => {
          const data = docSnap.data() as OngTransparencyEntry;
          if (!data.title) return;
          list.push({ ...data, id: data.id || docSnap.id });
        });
        list.sort((a, b) => (b.publishedAt || "").localeCompare(a.publishedAt || ""));
        setTransparencyEntries(list);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, "ong_transparency");
        } catch (e) {
          console.error(e);
        }
      }
    );
    return () => unsub();
  }, [isOwner]);

  useEffect(() => {
    if (!isOwner) return;
    const q = query(collection(db, "ong_events"), limit(100));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: OngEventRecord[] = [];
        snap.forEach((docSnap) => {
          const data = docSnap.data() as OngEventRecord;
          if (!data.title || !data.dateStr) return;
          list.push({ ...data, id: data.id || docSnap.id });
        });
        list.sort((a, b) => a.dateStr.localeCompare(b.dateStr));
        setOngEvents(list);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, "ong_events");
        } catch (e) {
          console.error(e);
        }
      }
    );
    return () => unsub();
  }, [isOwner]);

  const studentOptions = useMemo(() => {
    return usersList
      .filter((u) => (u.role || "student") === "student" && (u.name || u.email))
      .sort((a, b) => (a.name || "").localeCompare(b.name || ""));
  }, [usersList]);

  const stats = useMemo(() => {
    let toys = 0;
    let food = 0;
    let clothes = 0;
    let winter = 0;
    let appliedDiscounts = 0;
    let studentDonors = 0;
    let newDonors = 0;

    for (const d of donations) {
      const qty = Number(d.quantity) || 0;
      if (d.itemCategory === "brinquedos") toys += qty;
      else if (d.itemCategory === "alimentos") food += qty;
      else if (d.itemCategory === "roupas") clothes += qty;
      else if (d.itemCategory === "agasalhos") winter += qty;

      if (d.discountApplied) appliedDiscounts++;
      if (d.donorType === "aluno_imo") studentDonors++;
      else newDonors++;
    }

    return {
      totalDonations: donations.length,
      toys,
      food,
      clothes,
      winter,
      appliedDiscounts,
      studentDonors,
      newDonors,
    };
  }, [donations]);

  const filteredDonations = useMemo(() => {
    const q = donationSearch.trim().toLowerCase();
    return donations.filter((d) => {
      if (donationCatFilter !== "all" && d.itemCategory !== donationCatFilter) return false;
      if (donorTypeFilter !== "all" && d.donorType !== donorTypeFilter) return false;
      if (!q) return true;
      return `${d.donorName} ${d.itemDescription} ${d.donorEmail || ""} ${d.donorPhone || ""} ${d.campaignMonth || ""}`
        .toLowerCase()
        .includes(q);
    });
  }, [donations, donationCatFilter, donorTypeFilter, donationSearch]);

  if (!isOwner) {
    return (
      <div className="rounded-3xl bg-zinc-900 border border-red-500/30 p-8 text-center space-y-3">
        <Lock className="h-8 w-8 text-red-400 mx-auto" />
        <h3 className="text-lg font-black text-white uppercase">Acesso Restrito</h3>
        <p className="text-xs text-zinc-400 max-w-md mx-auto">
          Este painel de arrecadações e Mural de Transparência da ONG IMO é exclusivo da conta administrativa autorizada (ronanmusico31@gmail.com).
        </p>
      </div>
    );
  }

  const resetDonationForm = () => {
    setEditingDonationId(null);
    setDonorName("");
    setDonorPhone("");
    setDonorEmail("");
    setDonorType("aluno_imo");
    setLinkedStudentId("");
    setItemCategory("alimentos");
    setItemDescription("");
    setQuantity("1");
    setUnitLabel("kg");
    setDonationDate(todayStr);
    setDiscountPercent("30");
    setDiscountApplied(false);
    setDiscountNotes("");
    setDonationStatus("recebido");
  };

  const handleEditDonation = (rec: OngDonationRecord) => {
    setEditingDonationId(rec.id);
    setDonorName(rec.donorName);
    setDonorPhone(rec.donorPhone || "");
    setDonorEmail(rec.donorEmail || "");
    setDonorType(rec.donorType);
    setLinkedStudentId(rec.linkedStudentId || "");
    setItemCategory(rec.itemCategory);
    setItemDescription(rec.itemDescription);
    setQuantity(String(rec.quantity));
    setUnitLabel(rec.unitLabel);
    setDonationDate(rec.donationDate);
    setDiscountPercent(String(rec.discountPercent ?? 30));
    setDiscountApplied(Boolean(rec.discountApplied));
    setDiscountNotes(rec.discountNotes || "");
    setCampaignMonth(rec.campaignMonth || "");
    setDonationStatus(rec.status);
  };

  const handleSaveDonation = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = donorName.trim();
    const cleanDesc = itemDescription.trim();
    const cleanUnit = unitLabel.trim() || ONG_DONATION_CATEGORIES[itemCategory].defaultUnit;
    const numericQty = Math.max(0, Number(quantity) || 0);
    const numericDiscount = Math.min(100, Math.max(0, Number(discountPercent) || 30));

    if (!cleanName || !cleanDesc) {
      toast.error("Informe o nome do doador e a descrição dos itens doados.");
      return;
    }

    setIsSavingDonation(true);
    try {
      const id = editingDonationId || `don_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const nowIso = new Date().toISOString();
      const existing = editingDonationId ? donations.find((d) => d.id === editingDonationId) : null;

      const payload: OngDonationRecord = {
        id,
        donorName: cleanName.slice(0, 150),
        donorPhone: donorPhone.trim().slice(0, 40),
        donorEmail: donorEmail.trim().slice(0, 200),
        donorType,
        linkedStudentId: linkedStudentId.trim().slice(0, 128),
        itemCategory,
        itemDescription: cleanDesc.slice(0, 500),
        quantity: numericQty,
        unitLabel: cleanUnit.slice(0, 40),
        donationDate: /^\d{4}-\d{2}-\d{2}$/.test(donationDate) ? donationDate : todayStr,
        discountPercent: numericDiscount,
        discountApplied,
        discountNotes: discountNotes.trim().slice(0, 300),
        campaignMonth: campaignMonth.trim().slice(0, 60),
        status: donationStatus,
        createdAt: existing?.createdAt || nowIso,
        updatedAt: nowIso,
      };

      await setDoc(doc(db, "ong_donations", id), payload);
      toast.success(
        editingDonationId ? "Registro de doação atualizado!" : "Doação registrada com benefício de 30% OFF!"
      );
      resetDonationForm();
    } catch (err) {
      toast.error("Erro ao salvar doação no Firestore.");
      try {
        handleFirestoreError(err, OperationType.WRITE, "ong_donations");
      } catch (wrapped) {
        console.error(wrapped);
      }
    } finally {
      setIsSavingDonation(false);
    }
  };

  const handleQuickToggleDiscount = async (rec: OngDonationRecord) => {
    try {
      const nextPayload: OngDonationRecord = {
        ...rec,
        discountApplied: !rec.discountApplied,
        updatedAt: new Date().toISOString(),
      };
      await setDoc(doc(db, "ong_donations", rec.id), nextPayload);
      toast.success(
        nextPayload.discountApplied
          ? `Desconto de ${rec.discountPercent}% marcado como APLICADO!`
          : `Desconto de ${rec.discountPercent}% marcado como PENDENTE.`
      );
    } catch (err) {
      toast.error("Não foi possível atualizar o status do desconto.");
      try {
        handleFirestoreError(err, OperationType.UPDATE, `ong_donations/${rec.id}`);
      } catch (wrapped) {
        console.error(wrapped);
      }
    }
  };

  const handleQuickStatusChange = async (rec: OngDonationRecord, nextStatus: OngDonationStatus) => {
    try {
      await setDoc(doc(db, "ong_donations", rec.id), {
        ...rec,
        status: nextStatus,
        updatedAt: new Date().toISOString(),
      });
      toast.success("Status da doação atualizado.");
    } catch (err) {
      toast.error("Erro ao atualizar status.");
      try {
        handleFirestoreError(err, OperationType.UPDATE, `ong_donations/${rec.id}`);
      } catch (wrapped) {
        console.error(wrapped);
      }
    }
  };

  const handleDeleteDonation = async (id: string) => {
    try {
      await deleteDoc(doc(db, "ong_donations", id));
      toast.success("Doação removida.");
    } catch (err) {
      toast.error("Erro ao remover registro.");
      try {
        handleFirestoreError(err, OperationType.DELETE, `ong_donations/${id}`);
      } catch (wrapped) {
        console.error(wrapped);
      }
    }
  };

  const handleSyncTotalsToPublicWall = async () => {
    setIsSyncingTotals(true);
    try {
      const summaryId = "summary_totals";
      const summaryText = `Consolidado oficial de arrecadações registradas na ONG IMO: ${stats.toys} brinquedos, ${stats.food} kg/itens de alimentos, ${stats.clothes} peças de roupas e ${stats.winter} agasalhos contabilizados em ${stats.totalDonations} doações, com ${donations.length} vouchers/descontos de 30% OFF liberados (${stats.appliedDiscounts} já utilizados).`;
      const payload: OngTransparencyEntry = {
        id: summaryId,
        entryType: "summary",
        title: "Resumo Consolidado das Arrecadações ONG IMO",
        category: "geral",
        monthRef: `${ONG_SCFV_ANNUAL_SCHEDULE[currentMonthIdx - 1]?.monthName || "Atual"} ${new Date().getFullYear()}`,
        quantityText: `${stats.totalDonations} doações registradas`,
        beneficiariesText: `${stats.studentDonors} alunos + ${stats.newDonors} novos doadores com 30% OFF`,
        summary: summaryText.slice(0, 2000),
        totalToys: stats.toys,
        totalFood: stats.food,
        totalClothes: stats.clothes,
        totalWinterCoats: stats.winter,
        totalDonationsCount: stats.totalDonations,
        totalDiscountsGranted: stats.totalDonations,
        publishedAt: todayStr,
        updatedAt: new Date().toISOString(),
        updatedBy: (currentUserEmail || "ronanmusico31@gmail.com").slice(0, 200),
      };
      await setDoc(doc(db, "ong_transparency", summaryId), payload);
      toast.success("Totais consolidados atualizados no Mural de Transparência Público!");
    } catch (err) {
      toast.error("Erro ao sincronizar totais no mural.");
      try {
        handleFirestoreError(err, OperationType.WRITE, "ong_transparency/summary_totals");
      } catch (wrapped) {
        console.error(wrapped);
      }
    } finally {
      setIsSyncingTotals(false);
    }
  };

  const resetReportForm = () => {
    setEditingReportId(null);
    setReportTitle("");
    setReportCategory("geral");
    setReportQuantityText("");
    setReportBeneficiariesText("");
    setReportSummary("");
    setReportDate(todayStr);
  };

  const handleSaveReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportTitle.trim() || !reportQuantityText.trim() || !reportSummary.trim()) {
      toast.error("Preencha título, quantidades e resumo da prestação de contas.");
      return;
    }
    setIsSavingReport(true);
    try {
      const id = editingReportId || `rep_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const payload: OngTransparencyEntry = {
        id,
        entryType: "report",
        title: reportTitle.trim().slice(0, 160),
        category: reportCategory,
        monthRef: reportMonthRef.trim().slice(0, 60) || "Campanha Atual",
        quantityText: reportQuantityText.trim().slice(0, 120),
        beneficiariesText: reportBeneficiariesText.trim().slice(0, 200),
        summary: reportSummary.trim().slice(0, 2000),
        publishedAt: /^\d{4}-\d{2}-\d{2}$/.test(reportDate) ? reportDate : todayStr,
        updatedAt: new Date().toISOString(),
        updatedBy: (currentUserEmail || "ronanmusico31@gmail.com").slice(0, 200),
      };
      await setDoc(doc(db, "ong_transparency", id), payload);
      toast.success(
        editingReportId
          ? "Prestação de contas atualizada no Mural!"
          : "Publicação adicionada ao Mural de Transparência!"
      );
      resetReportForm();
    } catch (err) {
      toast.error("Erro ao publicar no Mural de Transparência.");
      try {
        handleFirestoreError(err, OperationType.WRITE, "ong_transparency");
      } catch (wrapped) {
        console.error(wrapped);
      }
    } finally {
      setIsSavingReport(false);
    }
  };

  const handleDeleteReport = async (id: string) => {
    try {
      await deleteDoc(doc(db, "ong_transparency", id));
      toast.success("Publicação removida do Mural.");
    } catch (err) {
      toast.error("Erro ao remover publicação.");
      try {
        handleFirestoreError(err, OperationType.DELETE, `ong_transparency/${id}`);
      } catch (wrapped) {
        console.error(wrapped);
      }
    }
  };

  const applyScfvMonthPreset = (monthNumber: number) => {
    const item = ONG_SCFV_ANNUAL_SCHEDULE.find((m) => m.monthNumber === monthNumber);
    if (!item) return;
    const targetYear = new Date().getFullYear();
    setEvtScfvMonth(item.monthNumber);
    setEvtColorTheme(item.colorTitle);
    setEvtCategory(item.defaultCategory);
    setEvtTitle(`ONG IMO (${item.monthName}) — ${item.scfvTitle}`);
    setEvtDate(`${targetYear}-${pad2(item.monthNumber)}-15`);
    setEvtDescription(
      `Tema SCFV: ${item.scfvDescription}\nCampanha das Cores: ${item.colorTitle} — ${item.colorDescription}\nAção solidária com arrecadação de brinquedos, alimentos, roupas e agasalhos (30% OFF para doadores).`
    );
  };

  const resetEventForm = () => {
    setEditingEventId(null);
    setEvtTitle("");
    setEvtDate(todayStr);
    setEvtEndDate("");
    setEvtTime("");
    setEvtCategory("cultural");
    setEvtLocation("ONG IMO (SCFV)");
    setEvtDescription("");
    setEvtPublishCalendar(true);
  };

  const syncEventToAcademicCalendar = async (
    eventId: string,
    academicEventId: string,
    publish: boolean,
    evPayload: OngEventRecord
  ) => {
    if (publish) {
      const calDoc = {
        id: academicEventId,
        title: evPayload.title.slice(0, 150),
        dateStr: evPayload.dateStr,
        endDateStr: evPayload.endDateStr || "",
        time: evPayload.time || "",
        category: evPayload.category,
        location: evPayload.location || "ONG IMO (SCFV)",
        description: `${evPayload.colorTheme ? `[${evPayload.colorTheme}]\n` : ""}${evPayload.description || ""}`.slice(0, 1500),
        link: "",
        highlight: true,
        createdAt: evPayload.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        createdBy: (currentUserEmail || "ronanmusico31@gmail.com").slice(0, 200),
      };
      await setDoc(doc(db, "imo_academic_events", academicEventId), calDoc);
    } else {
      try {
        await deleteDoc(doc(db, "imo_academic_events", academicEventId));
      } catch {
        // Ignore if not previously published
      }
    }
    return eventId;
  };

  const handleSaveOngEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evtTitle.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(evtDate)) {
      toast.error("Informe o título e uma data válida para o evento.");
      return;
    }
    if (evtEndDate && evtEndDate < evtDate) {
      toast.error("A data final não pode ser anterior à data inicial.");
      return;
    }

    setIsSavingEvent(true);
    try {
      const id = editingEventId || `ong_evt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const existing = editingEventId ? ongEvents.find((item) => item.id === editingEventId) : null;
      const academicEventId = existing?.academicEventId || `cal_${id}`;
      const nowIso = new Date().toISOString();

      const payload: OngEventRecord = {
        id,
        title: evtTitle.trim().slice(0, 150),
        dateStr: evtDate,
        endDateStr: evtEndDate.trim(),
        time: evtTime.trim().slice(0, 40),
        category: evtCategory,
        scfvMonthNumber: evtScfvMonth,
        colorTheme: evtColorTheme.trim().slice(0, 120),
        location: evtLocation.trim().slice(0, 200),
        description: evtDescription.trim().slice(0, 1500),
        publishedToAcademicCalendar: evtPublishCalendar,
        academicEventId,
        createdAt: existing?.createdAt || nowIso,
        updatedAt: nowIso,
        createdBy: (currentUserEmail || "ronanmusico31@gmail.com").slice(0, 200),
      };

      await setDoc(doc(db, "ong_events", id), payload);
      await syncEventToAcademicCalendar(id, academicEventId, evtPublishCalendar, payload);

      toast.success(
        evtPublishCalendar
          ? "Evento salvo na ONG IMO e publicado manualmente no Calendário Acadêmico!"
          : "Evento salvo na aba ONG IMO!"
      );
      resetEventForm();
    } catch (err) {
      toast.error("Erro ao salvar evento da ONG IMO.");
      try {
        handleFirestoreError(err, OperationType.WRITE, "ong_events");
      } catch (wrapped) {
        console.error(wrapped);
      }
    } finally {
      setIsSavingEvent(false);
    }
  };

  const handleToggleEventInCalendar = async (ev: OngEventRecord) => {
    const academicEventId = ev.academicEventId || `cal_${ev.id}`;
    const nextPublish = !ev.publishedToAcademicCalendar;
    try {
      const updated: OngEventRecord = {
        ...ev,
        publishedToAcademicCalendar: nextPublish,
        academicEventId,
        updatedAt: new Date().toISOString(),
      };
      await setDoc(doc(db, "ong_events", ev.id), updated);
      await syncEventToAcademicCalendar(ev.id, academicEventId, nextPublish, updated);
      toast.success(
        nextPublish
          ? "Evento enviado manualmente para o Calendário Acadêmico IMO!"
          : "Evento removido do Calendário Acadêmico (mantido na aba ONG IMO)."
      );
    } catch (err) {
      toast.error("Erro ao atualizar vínculo com o Calendário Acadêmico.");
      try {
        handleFirestoreError(err, OperationType.UPDATE, `ong_events/${ev.id}`);
      } catch (wrapped) {
        console.error(wrapped);
      }
    }
  };

  const handleDeleteOngEvent = async (ev: OngEventRecord) => {
    try {
      await deleteDoc(doc(db, "ong_events", ev.id));
      if (ev.publishedToAcademicCalendar && ev.academicEventId) {
        await deleteDoc(doc(db, "imo_academic_events", ev.academicEventId)).catch(() => {});
      }
      toast.success("Evento excluído.");
    } catch (err) {
      toast.error("Erro ao excluir evento.");
      try {
        handleFirestoreError(err, OperationType.DELETE, `ong_events/${ev.id}`);
      } catch (wrapped) {
        console.error(wrapped);
      }
    }
  };

  return (
    <div className="space-y-6 text-zinc-100">
      {/* Header ADM */}
      <div className="rounded-[28px] bg-gradient-to-br from-zinc-900 via-[#0d1f1b] to-zinc-950 border border-emerald-500/30 p-5 sm:p-7 shadow-2xl">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-[0.2em] px-3 py-1 rounded-full bg-amber-500/20 text-amber-300 border border-amber-400/35">
                <Lock className="h-3 w-3" />
                Exclusivo ADM • ronanmusico31@gmail.com
              </span>
              <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                <HeartHandshake className="h-3 w-3" />
                ONG IMO (SCFV)
              </span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-black text-white uppercase tracking-tight">
              Painel de Controle da ONG IMO
            </h2>
            <p className="text-xs sm:text-sm text-zinc-300 max-w-2xl">
              Gerencie arrecadações de brinquedos, alimentos, roupas e agasalhos, aplique o desconto de 30% OFF para alunos e novos doadores, publique no Mural de Transparência e crie eventos para o Calendário Acadêmico.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {onViewPublicOng && (
              <Button
                type="button"
                variant="outline"
                onClick={onViewPublicOng}
                className="border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-200 text-xs font-black uppercase tracking-wider px-4 py-2.5 h-auto rounded-xl cursor-pointer flex items-center gap-1.5"
              >
                <Eye className="h-3.5 w-3.5" />
                <span>Ver Aba Pública ONG</span>
              </Button>
            )}
            {onOpenAcademicCalendar && (
              <Button
                type="button"
                variant="outline"
                onClick={onOpenAcademicCalendar}
                className="border-purple-500/40 bg-purple-500/10 hover:bg-purple-500/20 text-purple-200 text-xs font-black uppercase tracking-wider px-4 py-2.5 h-auto rounded-xl cursor-pointer flex items-center gap-1.5"
              >
                <Calendar className="h-3.5 w-3.5 text-[#00FFFF]" />
                <span>Calendário Acadêmico</span>
              </Button>
            )}
          </div>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mt-6">
          {[
            { label: "Total Doações", value: stats.totalDonations, color: "text-white" },
            { label: "🧸 Brinquedos", value: stats.toys, color: "text-amber-300" },
            { label: "🥫 Alimentos", value: stats.food, color: "text-emerald-300" },
            { label: "👕 Roupas", value: stats.clothes, color: "text-cyan-300" },
            { label: "🧥 Agasalhos", value: stats.winter, color: "text-purple-300" },
            { label: "30% OFF Aplicados", value: `${stats.appliedDiscounts}/${stats.totalDonations}`, color: "text-amber-400" },
          ].map((kpi) => (
            <div
              key={kpi.label}
              className="rounded-2xl bg-zinc-950/85 border border-zinc-800 p-3.5 text-center"
            >
              <p className="text-[10px] font-black uppercase tracking-wider text-zinc-400">
                {kpi.label}
              </p>
              <p className={`text-xl font-black tabular-nums mt-1 ${kpi.color}`}>{kpi.value}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="flex flex-wrap gap-2 bg-zinc-900/90 border border-zinc-800 p-1.5 rounded-2xl w-fit">
        <button
          type="button"
          onClick={() => setSubTab("donations")}
          className={`px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-2 cursor-pointer transition-all ${
            subTab === "donations"
              ? "bg-emerald-500 text-zinc-950 shadow"
              : "text-zinc-400 hover:text-white"
          }`}
        >
          <BadgePercent className="h-4 w-4" />
          <span>Arrecadações &amp; 30% OFF ({donations.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab("transparency")}
          className={`px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-2 cursor-pointer transition-all ${
            subTab === "transparency"
              ? "bg-[#00FFFF] text-zinc-950 shadow"
              : "text-zinc-400 hover:text-white"
          }`}
        >
          <ShieldCheck className="h-4 w-4" />
          <span>Mural de Transparência ({transparencyEntries.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab("events")}
          className={`px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-2 cursor-pointer transition-all ${
            subTab === "events"
              ? "bg-amber-500 text-zinc-950 shadow"
              : "text-zinc-400 hover:text-white"
          }`}
        >
          <Calendar className="h-4 w-4" />
          <span>Eventos ONG &amp; Calendário ({ongEvents.length})</span>
        </button>
      </div>

      {/* TAB 1: ARRECADAÇÕES & DESCONTO 30% */}
      {subTab === "donations" && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Form */}
          <form
            onSubmit={handleSaveDonation}
            className="xl:col-span-5 rounded-[28px] bg-zinc-900/90 border border-zinc-800 p-5 sm:p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-zinc-800">
              <h3 className="text-base font-black text-white uppercase">
                {editingDonationId ? "Editar Arrecadação" : "Registrar Nova Doação"}
              </h3>
              {editingDonationId && (
                <button
                  type="button"
                  onClick={resetDonationForm}
                  className="text-xs font-bold text-zinc-400 hover:text-white flex items-center gap-1 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                  Cancelar
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1 sm:col-span-2">
                <label className="text-[11px] font-bold uppercase text-zinc-300">
                  Vínculo do Doador (Desconto 30%) *
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setDonorType("aluno_imo")}
                    className={`py-2.5 px-3 rounded-xl text-xs font-black border cursor-pointer ${
                      donorType === "aluno_imo"
                        ? "bg-emerald-500 text-zinc-950 border-emerald-400"
                        : "bg-zinc-950 text-zinc-400 border-zinc-800"
                    }`}
                  >
                    Já é Aluno IMO (-30% mensalidade)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDonorType("nao_aluno");
                      setLinkedStudentId("");
                    }}
                    className={`py-2.5 px-3 rounded-xl text-xs font-black border cursor-pointer ${
                      donorType === "nao_aluno"
                        ? "bg-cyan-400 text-zinc-950 border-cyan-300"
                        : "bg-zinc-950 text-zinc-400 border-zinc-800"
                    }`}
                  >
                    Não é Aluno ainda (-30% OFF)
                  </button>
                </div>
              </div>

              {donorType === "aluno_imo" && studentOptions.length > 0 && (
                <div className="space-y-1 sm:col-span-2">
                  <label className="text-[11px] font-bold uppercase text-zinc-300">
                    Vincular Aluno Cadastrado (Opcional)
                  </label>
                  <select
                    value={linkedStudentId}
                    onChange={(e) => {
                      const val = e.target.value;
                      setLinkedStudentId(val);
                      const found = studentOptions.find((u) => (u.id || u.uid) === val);
                      if (found) {
                        setDonorName(found.name || found.email || "");
                        if (found.email) setDonorEmail(found.email);
                        if (found.whatsapp || found.phone) {
                          setDonorPhone(found.whatsapp || found.phone);
                        }
                      }
                    }}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    <option value="">-- Selecionar aluno IMO (opcional) --</option>
                    {studentOptions.map((st) => (
                      <option key={st.id || st.uid} value={st.id || st.uid}>
                        {st.name || st.email} ({st.email})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="space-y-1 sm:col-span-2">
                <label className="text-[11px] font-bold uppercase text-zinc-300">
                  Nome do Doador *
                </label>
                <input
                  type="text"
                  required
                  maxLength={150}
                  value={donorName}
                  onChange={(e) => setDonorName(e.target.value)}
                  placeholder="Nome completo do doador"
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold uppercase text-zinc-300">WhatsApp / Telefone</label>
                <input
                  type="text"
                  maxLength={40}
                  value={donorPhone}
                  onChange={(e) => setDonorPhone(e.target.value)}
                  placeholder="(00) 00000-0000"
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold uppercase text-zinc-300">E-mail (Opcional)</label>
                <input
                  type="email"
                  maxLength={200}
                  value={donorEmail}
                  onChange={(e) => setDonorEmail(e.target.value)}
                  placeholder="doador@email.com"
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold uppercase text-zinc-300">Categoria *</label>
                <select
                  value={itemCategory}
                  onChange={(e) => {
                    const cat = e.target.value as OngDonationCategory;
                    setItemCategory(cat);
                    setUnitLabel(ONG_DONATION_CATEGORIES[cat].defaultUnit);
                  }}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  {(Object.keys(ONG_DONATION_CATEGORIES) as OngDonationCategory[]).map((k) => (
                    <option key={k} value={k}>
                      {ONG_DONATION_CATEGORIES[k].emoji} {ONG_DONATION_CATEGORIES[k].label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold uppercase text-zinc-300">Qtd *</label>
                  <input
                    type="number"
                    min={0}
                    step="0.5"
                    required
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-bold uppercase text-zinc-300">Unidade</label>
                  <input
                    type="text"
                    maxLength={40}
                    value={unitLabel}
                    onChange={(e) => setUnitLabel(e.target.value)}
                    placeholder="kg, peças, un"
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              <div className="space-y-1 sm:col-span-2">
                <label className="text-[11px] font-bold uppercase text-zinc-300">
                  Descrição dos Itens Doados *
                </label>
                <textarea
                  rows={2}
                  required
                  maxLength={500}
                  value={itemDescription}
                  onChange={(e) => setItemDescription(e.target.value)}
                  placeholder="Ex: 5 kg de arroz + 2 casacos infantis + 3 brinquedos educativos"
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold uppercase text-zinc-300">Data da Doação *</label>
                <input
                  type="date"
                  required
                  value={donationDate}
                  onChange={(e) => setDonationDate(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold uppercase text-zinc-300">Status</label>
                <select
                  value={donationStatus}
                  onChange={(e) => setDonationStatus(e.target.value as OngDonationStatus)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="recebido">Recebido</option>
                  <option value="em_triagem">Em Triagem</option>
                  <option value="entregue">Entregue às Famílias</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold uppercase text-zinc-300">Desconto (%)</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={discountPercent}
                  onChange={(e) => setDiscountPercent(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-amber-300 font-black focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold uppercase text-zinc-300">Campanha / Mês</label>
                <input
                  type="text"
                  maxLength={60}
                  value={campaignMonth}
                  onChange={(e) => setCampaignMonth(e.target.value)}
                  placeholder="Ex: Dezembro Vermelho"
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="space-y-1 sm:col-span-2">
                <label className="text-[11px] font-bold uppercase text-zinc-300">
                  Observação do Desconto 30%
                </label>
                <input
                  type="text"
                  maxLength={300}
                  value={discountNotes}
                  onChange={(e) => setDiscountNotes(e.target.value)}
                  placeholder="Ex: Desconto 30% aplicado na mensalidade de Janeiro"
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <label className="sm:col-span-2 flex items-center gap-2.5 bg-zinc-950 border border-zinc-800 rounded-xl p-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={discountApplied}
                  onChange={(e) => setDiscountApplied(e.target.checked)}
                  className="w-4 h-4 accent-emerald-500"
                />
                <span className="text-xs font-bold text-zinc-200">
                  Desconto de {discountPercent || 30}% já aplicado ao doador
                </span>
              </label>
            </div>

            <Button
              type="submit"
              disabled={isSavingDonation}
              className="w-full bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-black py-5 rounded-2xl text-xs uppercase tracking-wider cursor-pointer"
            >
              <Plus className="h-4 w-4 mr-1.5" />
              {isSavingDonation
                ? "Salvando..."
                : editingDonationId
                ? "Salvar Alterações"
                : "Registrar Arrecadação"}
            </Button>
          </form>

          {/* List */}
          <div className="xl:col-span-7 rounded-[28px] bg-zinc-900/90 border border-zinc-800 p-5 sm:p-6 space-y-4 shadow-xl">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-zinc-800">
              <div>
                <h3 className="text-base font-black text-white uppercase">
                  Registros de Arrecadações ({filteredDonations.length})
                </h3>
                <p className="text-[11px] text-zinc-400">
                  Dados privados protegidos — apenas você (ronanmusico31@gmail.com) visualiza os doadores.
                </p>
              </div>
              <Button
                type="button"
                onClick={handleSyncTotalsToPublicWall}
                disabled={isSyncingTotals}
                className="bg-[#00FFFF] hover:bg-cyan-300 text-zinc-950 font-black px-4 py-2.5 h-auto rounded-xl text-[11px] uppercase tracking-wider cursor-pointer flex items-center gap-1.5 shrink-0"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isSyncingTotals ? "animate-spin" : ""}`} />
                <span>Atualizar Totais no Mural</span>
              </Button>
            </div>

            <div className="flex flex-wrap gap-2">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="h-3.5 w-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={donationSearch}
                  onChange={(e) => setDonationSearch(e.target.value)}
                  placeholder="Buscar doador ou item..."
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl pl-8 pr-3 py-2 text-xs text-white"
                />
              </div>
              <select
                value={donationCatFilter}
                onChange={(e) => setDonationCatFilter(e.target.value as any)}
                className="bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white"
              >
                <option value="all">Todas Categorias</option>
                {(Object.keys(ONG_DONATION_CATEGORIES) as OngDonationCategory[]).map((k) => (
                  <option key={k} value={k}>
                    {ONG_DONATION_CATEGORIES[k].label}
                  </option>
                ))}
              </select>
              <select
                value={donorTypeFilter}
                onChange={(e) => setDonorTypeFilter(e.target.value as any)}
                className="bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white"
              >
                <option value="all">Todos Doadores</option>
                <option value="aluno_imo">Alunos IMO</option>
                <option value="nao_aluno">Não Alunos</option>
              </select>
            </div>

            {filteredDonations.length === 0 ? (
              <div className="py-14 text-center text-xs text-zinc-400 border border-dashed border-zinc-800 rounded-2xl">
                Nenhuma arrecadação registrada com os filtros atuais.
              </div>
            ) : (
              <div className="space-y-3 max-h-[680px] overflow-y-auto pr-1">
                {filteredDonations.map((rec) => {
                  const cat = ONG_DONATION_CATEGORIES[rec.itemCategory];
                  return (
                    <div
                      key={rec.id}
                      className="rounded-2xl bg-zinc-950/85 border border-zinc-800 p-4 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full border ${cat.badgeClass}`}
                            >
                              {cat.emoji} {cat.label} • {rec.quantity} {rec.unitLabel}
                            </span>
                            <span
                              className={`text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full border ${
                                rec.donorType === "aluno_imo"
                                  ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/35"
                                  : "bg-cyan-500/15 text-cyan-300 border-cyan-500/35"
                              }`}
                            >
                              {rec.donorType === "aluno_imo" ? "Aluno IMO" : "Não Aluno"}
                            </span>
                            <span className="text-[10px] text-zinc-400 font-bold tabular-nums">
                              {formatDatePtBr(rec.donationDate)}
                            </span>
                          </div>
                          <h4 className="text-sm font-black text-white">{rec.donorName}</h4>
                          {(rec.donorPhone || rec.donorEmail) && (
                            <p className="text-[11px] text-zinc-400">
                              {[rec.donorPhone, rec.donorEmail].filter(Boolean).join(" • ")}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleEditDonation(rec)}
                            className="p-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-amber-300 cursor-pointer"
                            title="Editar"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteDonation(rec.id)}
                            className="p-2 rounded-xl bg-zinc-900 hover:bg-red-950 text-red-400 cursor-pointer"
                            title="Excluir"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <p className="text-xs text-zinc-300 leading-relaxed">{rec.itemDescription}</p>

                      <div className="pt-2 border-t border-zinc-800/80 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleQuickToggleDiscount(rec)}
                            className={`px-3 py-1 rounded-xl text-[10px] font-black uppercase tracking-wider border cursor-pointer transition-colors ${
                              rec.discountApplied
                                ? "bg-emerald-500 text-zinc-950 border-emerald-400"
                                : "bg-amber-500/15 text-amber-300 border-amber-500/40 hover:bg-amber-500/25"
                            }`}
                          >
                            {rec.discountApplied
                              ? `✓ ${rec.discountPercent}% OFF Aplicado`
                              : `Aplicar ${rec.discountPercent}% OFF`}
                          </button>
                          {rec.discountNotes && (
                            <span className="text-[11px] text-zinc-400">{rec.discountNotes}</span>
                          )}
                        </div>

                        <select
                          value={rec.status}
                          onChange={(e) =>
                            handleQuickStatusChange(rec, e.target.value as OngDonationStatus)
                          }
                          className="bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1 text-[11px] font-bold text-zinc-200 cursor-pointer"
                        >
                          <option value="recebido">Recebido</option>
                          <option value="em_triagem">Em Triagem</option>
                          <option value="entregue">Entregue</option>
                        </select>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: MURAL DE TRANSPARÊNCIA */}
      {subTab === "transparency" && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleSaveReport}
            className="xl:col-span-5 rounded-[28px] bg-zinc-900/90 border border-zinc-800 p-5 sm:p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-zinc-800">
              <h3 className="text-base font-black text-white uppercase">
                {editingReportId
                  ? "Editar Prestação de Contas"
                  : "Nova Publicação no Mural Público"}
              </h3>
              {editingReportId && (
                <button
                  type="button"
                  onClick={resetReportForm}
                  className="text-xs font-bold text-zinc-400 hover:text-white cursor-pointer"
                >
                  Cancelar
                </button>
              )}
            </div>

            <div className="rounded-2xl bg-cyan-500/10 border border-cyan-500/30 p-3.5 space-y-2">
              <p className="text-[11px] text-cyan-200 leading-relaxed font-medium">
                Você pode sincronizar automaticamente os totais reais das doações (sem expor nomes/telefones) com 1 clique:
              </p>
              <Button
                type="button"
                onClick={handleSyncTotalsToPublicWall}
                disabled={isSyncingTotals}
                className="w-full bg-[#00FFFF] hover:bg-cyan-300 text-zinc-950 font-black text-xs uppercase py-2.5 h-auto rounded-xl cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${isSyncingTotals ? "animate-spin" : ""}`} />
                Sincronizar Totais Reais no Mural Agora
              </Button>
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-[11px] font-bold uppercase text-zinc-300">Título *</label>
                <input
                  type="text"
                  required
                  maxLength={160}
                  value={reportTitle}
                  onChange={(e) => setReportTitle(e.target.value)}
                  placeholder="Ex: Entrega de Cestas Básicas e Brinquedos — Outubro"
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold uppercase text-zinc-300">Categoria</label>
                  <select
                    value={reportCategory}
                    onChange={(e) => setReportCategory(e.target.value as any)}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white"
                  >
                    <option value="geral">Transparência Geral</option>
                    {(Object.keys(ONG_DONATION_CATEGORIES) as OngDonationCategory[]).map((k) => (
                      <option key={k} value={k}>
                        {ONG_DONATION_CATEGORIES[k].label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold uppercase text-zinc-300">Data *</label>
                  <input
                    type="date"
                    required
                    value={reportDate}
                    onChange={(e) => setReportDate(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold uppercase text-zinc-300">Mês / Referência *</label>
                <input
                  type="text"
                  required
                  maxLength={60}
                  value={reportMonthRef}
                  onChange={(e) => setReportMonthRef(e.target.value)}
                  placeholder="Ex: Outubro 2026"
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2 text-xs text-white"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold uppercase text-zinc-300">
                  Quantidades Arrecadadas / Entregues *
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={reportQuantityText}
                  onChange={(e) => setReportQuantityText(e.target.value)}
                  placeholder="Ex: 30 brinquedos, 45 kg de alimentos e 18 agasalhos"
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2 text-xs text-white"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold uppercase text-zinc-300">
                  Destino / Famílias Atendidas (Opcional)
                </label>
                <input
                  type="text"
                  maxLength={200}
                  value={reportBeneficiariesText}
                  onChange={(e) => setReportBeneficiariesText(e.target.value)}
                  placeholder="Ex: 12 famílias e crianças da comunidade"
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2 text-xs text-white"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold uppercase text-zinc-300">
                  Relato / Prestação de Contas *
                </label>
                <textarea
                  rows={4}
                  required
                  maxLength={2000}
                  value={reportSummary}
                  onChange={(e) => setReportSummary(e.target.value)}
                  placeholder="Descreva o que foi arrecadado, triado e entregue com clareza para a comunidade..."
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2 text-xs text-white resize-none"
                />
              </div>
            </div>

            <Button
              type="submit"
              disabled={isSavingReport}
              className="w-full bg-cyan-400 hover:bg-cyan-300 text-zinc-950 font-black py-5 rounded-2xl text-xs uppercase tracking-wider cursor-pointer"
            >
              {isSavingReport
                ? "Publicando..."
                : editingReportId
                ? "Salvar Publicação"
                : "Publicar no Mural de Transparência"}
            </Button>
          </form>

          <div className="xl:col-span-7 rounded-[28px] bg-zinc-900/90 border border-zinc-800 p-5 sm:p-6 space-y-4 shadow-xl">
            <h3 className="text-base font-black text-white uppercase pb-3 border-b border-zinc-800">
              Publicações Ativas no Mural ({transparencyEntries.length})
            </h3>
            {transparencyEntries.length === 0 ? (
              <div className="py-12 text-center text-xs text-zinc-400 border border-dashed border-zinc-800 rounded-2xl">
                Nenhuma prestação de contas publicada ainda.
              </div>
            ) : (
              <div className="space-y-3 max-h-[640px] overflow-y-auto pr-1">
                {transparencyEntries.map((entry) => (
                  <div
                    key={entry.id}
                    className="rounded-2xl bg-zinc-950/85 border border-zinc-800 p-4 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[10px] font-black uppercase tracking-wider text-cyan-300">
                          {entry.entryType === "summary" ? "Resumo Automático" : "Relatório Público"} • {entry.monthRef}
                        </span>
                        <h4 className="text-sm font-black text-white mt-0.5">{entry.title}</h4>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {entry.entryType !== "summary" && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingReportId(entry.id);
                              setReportTitle(entry.title);
                              setReportCategory(entry.category);
                              setReportMonthRef(entry.monthRef);
                              setReportQuantityText(entry.quantityText);
                              setReportBeneficiariesText(entry.beneficiariesText || "");
                              setReportSummary(entry.summary);
                              setReportDate(entry.publishedAt);
                            }}
                            className="p-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-amber-300 cursor-pointer"
                            title="Editar"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDeleteReport(entry.id)}
                          className="p-2 rounded-xl bg-zinc-900 hover:bg-red-950 text-red-400 cursor-pointer"
                          title="Excluir"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <p className="text-xs font-bold text-amber-300">{entry.quantityText}</p>
                    <p className="text-xs text-zinc-300 leading-relaxed whitespace-pre-wrap">
                      {entry.summary}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: EVENTOS DA ONG & PUBLICAÇÃO MANUAL NO CALENDÁRIO ACADÊMICO */}
      {subTab === "events" && (
        <div className="space-y-6">
          {/* Quick Presets from 12 SCFV Months */}
          <div className="rounded-2xl bg-zinc-900/90 border border-zinc-800 p-4 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-amber-300">
              <Sparkles className="h-4 w-4" />
              <span>Atalho Rápido: Preencher Evento a partir do Cronograma Anual SCFV &amp; Cores</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {ONG_SCFV_ANNUAL_SCHEDULE.map((m) => (
                <button
                  key={m.monthNumber}
                  type="button"
                  onClick={() => applyScfvMonthPreset(m.monthNumber)}
                  className="px-3 py-1.5 rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-[11px] font-bold text-zinc-200 cursor-pointer transition-colors"
                >
                  {m.monthName.slice(0, 3)} — {m.scfvTitle.split(",")[0]}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            <form
              onSubmit={handleSaveOngEvent}
              className="xl:col-span-5 rounded-[28px] bg-zinc-900/90 border border-zinc-800 p-5 sm:p-6 space-y-4 shadow-xl"
            >
              <div className="flex items-center justify-between pb-3 border-b border-zinc-800">
                <h3 className="text-base font-black text-white uppercase">
                  {editingEventId ? "Editar Evento da ONG" : "Criar Evento da ONG IMO"}
                </h3>
                {editingEventId && (
                  <button
                    type="button"
                    onClick={resetEventForm}
                    className="text-xs font-bold text-zinc-400 hover:text-white cursor-pointer"
                  >
                    Cancelar
                  </button>
                )}
              </div>

              <div className="space-y-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold uppercase text-zinc-300">
                    Título do Evento *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={150}
                    value={evtTitle}
                    onChange={(e) => setEvtTitle(e.target.value)}
                    placeholder="Ex: Mutirão Solidário do Agasalho ONG IMO"
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm text-white"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold uppercase text-zinc-300">Data *</label>
                    <input
                      type="date"
                      required
                      value={evtDate}
                      onChange={(e) => setEvtDate(e.target.value)}
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold uppercase text-zinc-300">Data Final</label>
                    <input
                      type="date"
                      value={evtEndDate}
                      min={evtDate}
                      onChange={(e) => setEvtEndDate(e.target.value)}
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold uppercase text-zinc-300">Categoria</label>
                    <select
                      value={evtCategory}
                      onChange={(e) => setEvtCategory(e.target.value as AcademicEventCategory)}
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white"
                    >
                      {EVENT_CATEGORIES.map((c) => (
                        <option key={c.value} value={c.value}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold uppercase text-zinc-300">Horário</label>
                    <input
                      type="text"
                      maxLength={40}
                      value={evtTime}
                      onChange={(e) => setEvtTime(e.target.value)}
                      placeholder="Ex: 15h00"
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold uppercase text-zinc-300">
                    Campanha / Cor Associada (SCFV)
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={evtColorTheme}
                    onChange={(e) => setEvtColorTheme(e.target.value)}
                    placeholder="Ex: Maio Laranja — Proteção Infantil"
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2 text-xs text-white"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold uppercase text-zinc-300">Local</label>
                  <input
                    type="text"
                    maxLength={200}
                    value={evtLocation}
                    onChange={(e) => setEvtLocation(e.target.value)}
                    placeholder="Ponto de coleta / Estúdio IMO"
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2 text-xs text-white"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold uppercase text-zinc-300">Descrição</label>
                  <textarea
                    rows={3}
                    maxLength={1500}
                    value={evtDescription}
                    onChange={(e) => setEvtDescription(e.target.value)}
                    placeholder="Detalhes da ação social, itens arrecadados e informações sobre o desconto de 30%..."
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2 text-xs text-white resize-none"
                  />
                </div>

                <label className="flex items-center gap-2.5 bg-purple-950/40 border border-purple-500/40 rounded-xl p-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={evtPublishCalendar}
                    onChange={(e) => setEvtPublishCalendar(e.target.checked)}
                    className="w-4 h-4 accent-amber-500"
                  />
                  <span className="text-xs font-bold text-purple-100">
                    Colocar manualmente também no Calendário Acadêmico IMO
                  </span>
                </label>
              </div>

              <Button
                type="submit"
                disabled={isSavingEvent}
                className="w-full bg-amber-500 hover:bg-amber-400 text-zinc-950 font-black py-5 rounded-2xl text-xs uppercase tracking-wider cursor-pointer"
              >
                {isSavingEvent
                  ? "Salvando..."
                  : editingEventId
                  ? "Atualizar Evento"
                  : "Salvar Evento da ONG"}
              </Button>
            </form>

            <div className="xl:col-span-7 rounded-[28px] bg-zinc-900/90 border border-zinc-800 p-5 sm:p-6 space-y-4 shadow-xl">
              <h3 className="text-base font-black text-white uppercase pb-3 border-b border-zinc-800">
                Eventos da ONG &amp; Sincronização Manual ({ongEvents.length})
              </h3>
              {ongEvents.length === 0 ? (
                <div className="py-12 text-center text-xs text-zinc-400 border border-dashed border-zinc-800 rounded-2xl">
                  Nenhum evento criado na ONG IMO ainda. Use o formulário ou escolha um mês SCFV acima.
                </div>
              ) : (
                <div className="space-y-3 max-h-[640px] overflow-y-auto pr-1">
                  {ongEvents.map((ev) => (
                    <div
                      key={ev.id}
                      className="rounded-2xl bg-zinc-950/85 border border-zinc-800 p-4 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-1">
                          <span className="text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full bg-purple-500/20 text-purple-200 border border-purple-400/35">
                            {formatDatePtBr(ev.dateStr)}
                            {ev.time ? ` • ${ev.time}` : ""}
                          </span>
                          <h4 className="text-sm font-black text-white">{ev.title}</h4>
                          {ev.colorTheme && (
                            <p className="text-[11px] font-bold text-amber-300">{ev.colorTheme}</p>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingEventId(ev.id);
                              setEvtTitle(ev.title);
                              setEvtDate(ev.dateStr);
                              setEvtEndDate(ev.endDateStr || "");
                              setEvtTime(ev.time || "");
                              setEvtCategory(ev.category);
                              setEvtScfvMonth(ev.scfvMonthNumber || currentMonthIdx);
                              setEvtColorTheme(ev.colorTheme || "");
                              setEvtLocation(ev.location || "");
                              setEvtDescription(ev.description || "");
                              setEvtPublishCalendar(ev.publishedToAcademicCalendar);
                            }}
                            className="p-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-amber-300 cursor-pointer"
                            title="Editar"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteOngEvent(ev)}
                            className="p-2 rounded-xl bg-zinc-900 hover:bg-red-950 text-red-400 cursor-pointer"
                            title="Excluir"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {ev.description && (
                        <p className="text-xs text-zinc-300 leading-relaxed whitespace-pre-wrap">
                          {ev.description}
                        </p>
                      )}

                      <div className="pt-2 border-t border-zinc-800/80 flex flex-wrap items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => handleToggleEventInCalendar(ev)}
                          className={`px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider border flex items-center gap-1.5 cursor-pointer ${
                            ev.publishedToAcademicCalendar
                              ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40 hover:bg-emerald-500/30"
                              : "bg-zinc-900 text-zinc-300 border-zinc-700 hover:border-amber-400/50 hover:text-amber-300"
                          }`}
                        >
                          {ev.publishedToAcademicCalendar ? (
                            <>
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>No Calendário Acadêmico (Clique p/ remover)</span>
                            </>
                          ) : (
                            <>
                              <Calendar className="h-3.5 w-3.5" />
                              <span>Colocar no Calendário Acadêmico</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
