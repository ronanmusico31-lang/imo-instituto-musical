import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  Edit2,
  Eye,
  Gift,
  Loader2,
  Lock,
  MessageCircle,
  Plus,
  RotateCcw,
  Search,
  Share2,
  Shuffle,
  Ticket,
  Trash2,
  Trophy,
  Upload,
  X,
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  setDoc,
} from "firebase/firestore";
import { toast } from "sonner";
import { db } from "../lib/firebase";
import {
  buildDefaultGameStickRaffle,
  buildRaffleShareText,
  compressRaffleImageFile,
  formatBRL,
  GAME_STICK_IMAGE_PATH,
  isRaffleOwnerEmail,
  RAFFLE_THEME_MAP,
  RAFFLE_THEMES_LIST,
  slugifyRaffleId,
  type ImoRaffleRecord,
  type RaffleDrawPool,
  type RafflePrivateContact,
  type RaffleSoldEntry,
  type RaffleStatus,
  type RaffleTheme,
  type RaffleTicketStatus,
} from "../lib/raffles";
import {
  generateRafflePosterImage,
  triggerPosterDownload,
  type GeneratedRafflePoster,
  type RaffleExportMode,
} from "../lib/rafflePosterExport";
import { Button } from "./ui/button";

interface RaffleBoardProps {
  currentUser: {
    uid: string;
    email: string;
    name?: string;
    role?: string;
  };
  onBack: () => void;
}

interface RaffleFormState {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  imageUrl: string;
  ticketPrice: number;
  totalNumbers: number;
  drawDateLabel: string;
  pixKey: string;
  pixKeyType: string;
  contactPhone: string;
  theme: RaffleTheme;
  status: RaffleStatus;
}

export function RaffleBoard({ currentUser, onBack }: RaffleBoardProps) {
  const isOwner = isRaffleOwnerEmail(currentUser?.email);

  const [raffles, setRaffles] = useState<ImoRaffleRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedRaffleId, setSelectedRaffleId] = useState<string>("");
  const [hasSavedRaffles, setHasSavedRaffles] = useState(false);

  // Private owner-only contacts map: raffleId -> ticketNumber -> { phone, notes }
  const [privateContacts, setPrivateContacts] = useState<
    Record<string, RafflePrivateContact>
  >({});

  // Ticket view & filtering
  const [numberFilter, setNumberFilter] = useState<
    "all" | "available" | "reservado" | "pago"
  >("all");
  const [multiSelectMode, setMultiSelectMode] = useState(false);
  const [selectedNumbers, setSelectedNumbers] = useState<number[]>([]);
  const [activeTab, setActiveTab] = useState<"cartela" | "participantes">(
    "cartela"
  );
  const [participantSearch, setParticipantSearch] = useState("");
  const [lightboxImage, setLightboxImage] = useState<{
    url: string;
    title: string;
  } | null>(null);

  // Ticket mark / view modal
  const [ticketModal, setTicketModal] = useState<{
    numbers: number[];
    buyerName: string;
    status: RaffleTicketStatus;
    phone: string;
    notes: string;
  } | null>(null);
  const [isSavingTicket, setIsSavingTicket] = useState(false);

  // Create / Edit Raffle Modal
  const [showFormModal, setShowFormModal] = useState(false);
  const [isEditingForm, setIsEditingForm] = useState(false);
  const [isSavingForm, setIsSavingForm] = useState(false);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const [formState, setFormState] = useState<RaffleFormState>({
    id: "",
    title: "",
    subtitle: "",
    description: "",
    imageUrl: "",
    ticketPrice: 5,
    totalNumbers: 100,
    drawDateLabel: "A definir",
    pixKey: "",
    pixKeyType: "Chave PIX",
    contactPhone: "",
    theme: "neon",
    status: "active",
  });

  // Delete confirmation modal
  const [confirmDeleteRaffle, setConfirmDeleteRaffle] =
    useState<ImoRaffleRecord | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Draw / Sorteio modal
  const [showDrawModal, setShowDrawModal] = useState(false);
  const [drawPool, setDrawPool] = useState<RaffleDrawPool>("paid");
  const [isSpinning, setIsSpinning] = useState(false);
  const [rouletteDisplay, setRouletteDisplay] = useState<number | null>(null);
  const [drawnCandidate, setDrawnCandidate] = useState<{
    number: number;
    name: string;
  } | null>(null);
  const spinTimerRef = useRef<number | null>(null);

  // WhatsApp Poster Export Modal
  const [showExportModal, setShowExportModal] = useState(false);
  const [exportMode, setExportMode] = useState<RaffleExportMode>("full");
  const [exportShowNames, setExportShowNames] = useState(false);
  const [isGeneratingPoster, setIsGeneratingPoster] = useState(false);
  const [generatedPoster, setGeneratedPoster] =
    useState<GeneratedRafflePoster | null>(null);

  // Real-time Firestore listener for all raffles
  useEffect(() => {
    const colRef = collection(db, "imo_raffles");
    const unsubscribe = onSnapshot(
      colRef,
      (snapshot) => {
        const list: ImoRaffleRecord[] = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data() as ImoRaffleRecord;
          list.push({
            ...data,
            id: docSnap.id,
            soldNumbers: data.soldNumbers || {},
          });
        });

        list.sort((a, b) => {
          const ta = new Date(a.createdAt || 0).getTime();
          const tb = new Date(b.createdAt || 0).getTime();
          return tb - ta;
        });

        setHasSavedRaffles(list.length > 0);
        setRaffles(list);
        setIsLoading(false);

        if (list.length > 0) {
          setSelectedRaffleId((prev) =>
            prev && list.some((r) => r.id === prev) ? prev : list[0].id
          );
        }
      },
      (err) => {
        console.warn("[Rifas] Erro ao carregar rifas:", err);
        setIsLoading(false);
      }
    );
    return () => unsubscribe();
  }, []);

  // Draft fallback so both owner and viewers see Game Stick Lite immediately before first write
  const fallbackRaffle = useMemo(() => buildDefaultGameStickRaffle(), []);
  const activeRaffle: ImoRaffleRecord = useMemo(() => {
    if (hasSavedRaffles) {
      return raffles.find((r) => r.id === selectedRaffleId) || raffles[0];
    }
    return fallbackRaffle;
  }, [hasSavedRaffles, raffles, selectedRaffleId, fallbackRaffle]);

  const isDraftOnly = !hasSavedRaffles;

  // Owner-only private contacts listener for the selected persisted raffle
  useEffect(() => {
    if (!isOwner || isDraftOnly || !activeRaffle?.id) {
      setPrivateContacts({});
      return;
    }
    const contactsRef = doc(
      db,
      "imo_raffles",
      activeRaffle.id,
      "owner_notes",
      "contacts"
    );
    const unsubscribe = onSnapshot(
      contactsRef,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          setPrivateContacts((data?.entries as Record<string, RafflePrivateContact>) || {});
        } else {
          setPrivateContacts({});
        }
      },
      () => {
        setPrivateContacts({});
      }
    );
    return () => unsubscribe();
  }, [isOwner, isDraftOnly, activeRaffle?.id]);

  // Clear selection when switching raffles
  useEffect(() => {
    setSelectedNumbers([]);
    setMultiSelectMode(false);
    setNumberFilter("all");
    setActiveTab("cartela");
  }, [activeRaffle?.id]);

  useEffect(() => {
    return () => {
      if (spinTimerRef.current !== null) {
        window.clearInterval(spinTimerRef.current);
      }
    };
  }, []);

  // Auto-generate PNG poster preview whenever export modal is open or options change
  useEffect(() => {
    if (!showExportModal) return;
    let cancelled = false;
    setIsGeneratingPoster(true);
    generateRafflePosterImage(activeRaffle, {
      mode: exportMode,
      showNames: exportShowNames,
    })
      .then((result) => {
        if (!cancelled) {
          setGeneratedPoster(result);
        }
      })
      .catch((err) => {
        console.error("[Rifas] Erro ao gerar imagem da cartela:", err);
        if (!cancelled) {
          setGeneratedPoster(null);
          toast.error("Não foi possível gerar a imagem da rifa agora.");
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsGeneratingPoster(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [showExportModal, exportMode, exportShowNames, activeRaffle]);

  const theme = RAFFLE_THEME_MAP[activeRaffle.theme] || RAFFLE_THEME_MAP.neon;
  const isLightPoster = activeRaffle.theme === "rose";

  const soldNumbers = activeRaffle.soldNumbers || {};

  // Stats
  const stats = useMemo(() => {
    const total = Math.max(2, Math.round(activeRaffle.totalNumbers || 100));
    let paid = 0;
    let reserved = 0;
    for (let n = 1; n <= total; n++) {
      const entry = soldNumbers[String(n)];
      if (entry?.status === "pago") paid++;
      else if (entry?.status === "reservado") reserved++;
    }
    const available = Math.max(0, total - paid - reserved);
    const paidAmount = paid * (activeRaffle.ticketPrice || 0);
    const reservedAmount = reserved * (activeRaffle.ticketPrice || 0);
    const progressPct = total > 0 ? Math.round(((paid + reserved) / total) * 100) : 0;
    return { total, paid, reserved, available, paidAmount, reservedAmount, progressPct };
  }, [activeRaffle.totalNumbers, activeRaffle.ticketPrice, soldNumbers]);

  const allNumbersList = useMemo(() => {
    const arr: number[] = [];
    for (let n = 1; n <= stats.total; n++) {
      if (numberFilter === "all") {
        arr.push(n);
      } else {
        const entry = soldNumbers[String(n)];
        if (numberFilter === "available" && !entry) arr.push(n);
        else if (numberFilter === "reservado" && entry?.status === "reservado") arr.push(n);
        else if (numberFilter === "pago" && entry?.status === "pago") arr.push(n);
      }
    }
    return arr;
  }, [stats.total, numberFilter, soldNumbers]);

  const participantsList = useMemo(() => {
    const q = participantSearch.trim().toLowerCase();
    const rows: Array<{
      number: number;
      entry: RaffleSoldEntry;
      contact?: RafflePrivateContact;
    }> = [];
    Object.entries(soldNumbers).forEach(([key, entry]) => {
      const num = Number(key);
      if (!Number.isFinite(num) || !entry) return;
      if (q) {
        const matchNum = String(num).includes(q);
        const matchName = (entry.buyerName || "").toLowerCase().includes(q);
        const matchStatus = (entry.status || "").toLowerCase().includes(q);
        const matchPhone = (privateContacts[key]?.phone || "").toLowerCase().includes(q);
        if (!matchNum && !matchName && !matchStatus && !matchPhone) return;
      }
      rows.push({
        number: num,
        entry,
        contact: isOwner ? privateContacts[key] : undefined,
      });
    });
    rows.sort((a, b) => a.number - b.number);
    return rows;
  }, [soldNumbers, participantSearch, privateContacts, isOwner]);

  // Persist the draft Game Stick Lite raffle when Ronan explicitly activates or modifies it
  const ensureRafflePersisted = async (raffle: ImoRaffleRecord): Promise<ImoRaffleRecord> => {
    const docRef = doc(db, "imo_raffles", raffle.id);
    const nowIso = new Date().toISOString();
    const payload: ImoRaffleRecord = {
      id: raffle.id,
      title: raffle.title.trim().slice(0, 160),
      subtitle: (raffle.subtitle || "").trim().slice(0, 160),
      description: (raffle.description || "").slice(0, 3000),
      imageUrl: raffle.imageUrl || "",
      ticketPrice: Number(raffle.ticketPrice) || 0,
      totalNumbers: Math.min(2000, Math.max(2, Math.round(Number(raffle.totalNumbers) || 100))),
      drawDateLabel: (raffle.drawDateLabel || "A definir").trim().slice(0, 120),
      pixKey: (raffle.pixKey || "").trim().slice(0, 180),
      pixKeyType: (raffle.pixKeyType || "Chave PIX").trim().slice(0, 80),
      contactPhone: (raffle.contactPhone || "").trim().slice(0, 40),
      theme: raffle.theme || "neon",
      status: raffle.status || "active",
      soldNumbers: raffle.soldNumbers || {},
      winnerNumber: raffle.winnerNumber ?? null,
      winnerName: raffle.winnerName ?? null,
      drawPool: raffle.drawPool ?? null,
      drawnAt: raffle.drawnAt ?? null,
      createdByEmail: raffle.createdByEmail || currentUser.email,
      createdAt: raffle.createdAt || nowIso,
      updatedAt: nowIso,
    };
    await setDoc(docRef, payload);
    return payload;
  };

  const handleActivateDraftRaffle = async () => {
    if (!isOwner) return;
    try {
      await ensureRafflePersisted(fallbackRaffle);
      setSelectedRaffleId(fallbackRaffle.id);
      toast.success("Rifa Game Stick Lite ativada e visível para todos no app!");
    } catch (err) {
      console.error("[Rifas] Erro ao ativar rifa:", err);
      toast.error("Não foi possível ativar a rifa agora.");
    }
  };

  const handleTicketClick = (num: number) => {
    const existing = soldNumbers[String(num)];

    if (isOwner && multiSelectMode) {
      setSelectedNumbers((prev) =>
        prev.includes(num) ? prev.filter((item) => item !== num) : [...prev, num].sort((a, b) => a - b)
      );
      return;
    }

    const contact = isOwner ? privateContacts[String(num)] : undefined;
    setTicketModal({
      numbers: [num],
      buyerName: existing?.buyerName || "",
      status: existing?.status || "pago",
      phone: contact?.phone || "",
      notes: contact?.notes || "",
    });
  };

  const handleOpenBatchModal = () => {
    if (!isOwner || selectedNumbers.length === 0) return;
    setTicketModal({
      numbers: [...selectedNumbers].sort((a, b) => a - b),
      buyerName: "",
      status: "pago",
      phone: "",
      notes: "",
    });
  };

  const handleSaveTicketStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner || !ticketModal) return;
    const cleanName = ticketModal.buyerName.trim().slice(0, 120);
    if (!cleanName) {
      toast.error("Informe o nome da pessoa para marcar o número.");
      return;
    }

    setIsSavingTicket(true);
    try {
      const nowIso = new Date().toISOString();
      const nextSold: Record<string, RaffleSoldEntry> = { ...(activeRaffle.soldNumbers || {}) };
      const nextContacts: Record<string, RafflePrivateContact> = { ...privateContacts };

      ticketModal.numbers.forEach((num) => {
        const key = String(num);
        nextSold[key] = {
          status: ticketModal.status,
          buyerName: cleanName,
          markedAt: nowIso,
        };
        const cleanPhone = ticketModal.phone.trim().slice(0, 40);
        const cleanNotes = ticketModal.notes.trim().slice(0, 300);
        if (cleanPhone || cleanNotes) {
          nextContacts[key] = {
            phone: cleanPhone,
            notes: cleanNotes,
          };
        } else {
          delete nextContacts[key];
        }
      });

      if (isDraftOnly) {
        await ensureRafflePersisted({ ...activeRaffle, soldNumbers: nextSold });
        setSelectedRaffleId(activeRaffle.id);
      } else {
        await setDoc(
          doc(db, "imo_raffles", activeRaffle.id),
          {
            ...activeRaffle,
            soldNumbers: nextSold,
            updatedAt: nowIso,
          }
        );
      }

      if (Object.keys(nextContacts).length > 0 || Object.keys(privateContacts).length > 0) {
        await setDoc(
          doc(db, "imo_raffles", activeRaffle.id, "owner_notes", "contacts"),
          {
            entries: nextContacts,
            updatedAt: nowIso,
          }
        );
      }

      const label =
        ticketModal.status === "pago" ? "Pago" : "Reservado";
      toast.success(
        ticketModal.numbers.length === 1
          ? `Número ${ticketModal.numbers[0]} marcado como ${label}!`
          : `${ticketModal.numbers.length} números marcados como ${label}!`
      );
      setTicketModal(null);
      setSelectedNumbers([]);
      setMultiSelectMode(false);
    } catch (err) {
      console.error("[Rifas] Erro ao marcar número:", err);
      toast.error("Erro ao salvar o número. Tente novamente.");
    } finally {
      setIsSavingTicket(false);
    }
  };

  const handleReleaseTickets = async () => {
    if (!isOwner || !ticketModal) return;
    setIsSavingTicket(true);
    try {
      const nowIso = new Date().toISOString();
      const nextSold: Record<string, RaffleSoldEntry> = { ...(activeRaffle.soldNumbers || {}) };
      const nextContacts: Record<string, RafflePrivateContact> = { ...privateContacts };

      ticketModal.numbers.forEach((num) => {
        delete nextSold[String(num)];
        delete nextContacts[String(num)];
      });

      if (!isDraftOnly) {
        const shouldClearWinner = Boolean(
          activeRaffle.winnerNumber &&
            ticketModal.numbers.includes(activeRaffle.winnerNumber)
        );
        await setDoc(doc(db, "imo_raffles", activeRaffle.id), {
          ...activeRaffle,
          soldNumbers: nextSold,
          updatedAt: nowIso,
          ...(shouldClearWinner
            ? {
                winnerNumber: null,
                winnerName: null,
                drawPool: null,
                drawnAt: null,
                status: "active" as RaffleStatus,
              }
            : {}),
        });

        await setDoc(
          doc(db, "imo_raffles", activeRaffle.id, "owner_notes", "contacts"),
          {
            entries: nextContacts,
            updatedAt: nowIso,
          }
        );
      }

      toast.success(
        ticketModal.numbers.length === 1
          ? `Número ${ticketModal.numbers[0]} liberado!`
          : `${ticketModal.numbers.length} números liberados!`
      );
      setTicketModal(null);
      setSelectedNumbers([]);
      setMultiSelectMode(false);
    } catch (err) {
      console.error("[Rifas] Erro ao liberar número:", err);
      toast.error("Erro ao liberar número.");
    } finally {
      setIsSavingTicket(false);
    }
  };

  const handleOpenCreateForm = () => {
    setIsEditingForm(false);
    setFormState({
      id: "",
      title: "",
      subtitle: "",
      description: "",
      imageUrl: "",
      ticketPrice: 5,
      totalNumbers: 100,
      drawDateLabel: "A definir",
      pixKey: activeRaffle.pixKey || "",
      pixKeyType: activeRaffle.pixKeyType || "Chave PIX",
      contactPhone: activeRaffle.contactPhone || "",
      theme: "gold",
      status: "active",
    });
    setShowFormModal(true);
  };

  const handleOpenEditForm = () => {
    setIsEditingForm(true);
    setFormState({
      id: activeRaffle.id,
      title: activeRaffle.title || "",
      subtitle: activeRaffle.subtitle || "",
      description: activeRaffle.description || "",
      imageUrl: activeRaffle.imageUrl || "",
      ticketPrice: activeRaffle.ticketPrice ?? 5,
      totalNumbers: activeRaffle.totalNumbers ?? 100,
      drawDateLabel: activeRaffle.drawDateLabel || "",
      pixKey: activeRaffle.pixKey || "",
      pixKeyType: activeRaffle.pixKeyType || "Chave PIX",
      contactPhone: activeRaffle.contactPhone || "",
      theme: activeRaffle.theme || "neon",
      status: activeRaffle.status || "active",
    });
    setShowFormModal(true);
  };

  const handleImageFileSelect = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingImage(true);
    try {
      const compressedDataUrl = await compressRaffleImageFile(file);
      setFormState((prev) => ({ ...prev, imageUrl: compressedDataUrl }));
      toast.success("Foto da rifa carregada!");
    } catch (err: any) {
      toast.error(err?.message || "Erro ao processar a foto.");
    } finally {
      setIsUploadingImage(false);
      e.target.value = "";
    }
  };

  const handleSaveRaffleForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner) return;

    const cleanTitle = formState.title.trim().slice(0, 160);
    if (!cleanTitle) {
      toast.error("Informe o título do prêmio da rifa.");
      return;
    }

    const parsedTotal = Math.min(
      2000,
      Math.max(2, Math.round(Number(formState.totalNumbers) || 100))
    );
    const parsedPrice = Math.max(0, Number(formState.ticketPrice) || 0);

    setIsSavingForm(true);
    try {
      const nowIso = new Date().toISOString();
      const targetId = isEditingForm
        ? formState.id || activeRaffle.id
        : slugifyRaffleId(cleanTitle);

      // Keep existing marked numbers within new totalNumbers if editing
      const preservedSold: Record<string, RaffleSoldEntry> = {};
      if (isEditingForm) {
        Object.entries(activeRaffle.soldNumbers || {}).forEach(([k, v]) => {
          const num = Number(k);
          if (Number.isFinite(num) && num >= 1 && num <= parsedTotal) {
            preservedSold[k] = v;
          }
        });
      }

      const payload: ImoRaffleRecord = {
        id: targetId,
        title: cleanTitle,
        subtitle: formState.subtitle.trim().slice(0, 160),
        description: formState.description.slice(0, 3000),
        imageUrl: formState.imageUrl.trim().slice(0, 450000),
        ticketPrice: parsedPrice,
        totalNumbers: parsedTotal,
        drawDateLabel: (formState.drawDateLabel || "A definir").trim().slice(0, 120),
        pixKey: formState.pixKey.trim().slice(0, 180),
        pixKeyType: (formState.pixKeyType || "Chave PIX").trim().slice(0, 80),
        contactPhone: formState.contactPhone.trim().slice(0, 40),
        theme: formState.theme,
        status: formState.status,
        soldNumbers: preservedSold,
        winnerNumber: isEditingForm ? activeRaffle.winnerNumber ?? null : null,
        winnerName: isEditingForm ? activeRaffle.winnerName ?? null : null,
        drawPool: isEditingForm ? activeRaffle.drawPool ?? null : null,
        drawnAt: isEditingForm ? activeRaffle.drawnAt ?? null : null,
        createdByEmail: currentUser.email,
        createdAt: isEditingForm ? activeRaffle.createdAt || nowIso : nowIso,
        updatedAt: nowIso,
      };

      await setDoc(doc(db, "imo_raffles", targetId), payload);
      setSelectedRaffleId(targetId);
      setShowFormModal(false);
      toast.success(
        isEditingForm ? "Rifa atualizada com sucesso!" : "Nova rifa criada e publicada!"
      );
    } catch (err) {
      console.error("[Rifas] Erro ao salvar rifa:", err);
      toast.error("Erro ao salvar rifa no banco de dados.");
    } finally {
      setIsSavingForm(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!isOwner || !confirmDeleteRaffle) return;
    setIsDeleting(true);
    try {
      await deleteDoc(
        doc(db, "imo_raffles", confirmDeleteRaffle.id, "owner_notes", "contacts")
      ).catch(() => {});
      await deleteDoc(doc(db, "imo_raffles", confirmDeleteRaffle.id));
      toast.success(`Rifa "${confirmDeleteRaffle.title}" excluída.`);
      setConfirmDeleteRaffle(null);
      setSelectedRaffleId("");
    } catch (err) {
      console.error("[Rifas] Erro ao excluir rifa:", err);
      toast.error("Erro ao excluir rifa.");
    } finally {
      setIsDeleting(false);
    }
  };

  // Compute eligible pool for drawing
  const getPoolNumbers = (pool: RaffleDrawPool): number[] => {
    const result: number[] = [];
    for (let n = 1; n <= stats.total; n++) {
      const entry = soldNumbers[String(n)];
      if (pool === "paid") {
        if (entry?.status === "pago") result.push(n);
      } else if (pool === "marked") {
        if (entry) result.push(n);
      } else {
        result.push(n);
      }
    }
    return result;
  };

  const handleStartDraw = () => {
    if (!isOwner) return;
    const candidates = getPoolNumbers(drawPool);
    if (candidates.length === 0) {
      toast.error(
        drawPool === "paid"
          ? "Não há números pagos para sortear ainda."
          : "Não há números disponíveis neste filtro para sortear."
      );
      return;
    }

    setDrawnCandidate(null);
    setIsSpinning(true);

    const winnerIdx = Math.floor(
      (window.crypto?.getRandomValues
        ? window.crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296
        : Math.random()) * candidates.length
    );
    const winningNumber = candidates[winnerIdx];
    const winningName = soldNumbers[String(winningNumber)]?.buyerName || "Sem comprador marcado";

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    if (prefersReducedMotion) {
      setRouletteDisplay(winningNumber);
      setDrawnCandidate({ number: winningNumber, name: winningName });
      setIsSpinning(false);
      return;
    }

    let elapsed = 0;
    const duration = 2600;
    const stepMs = 65;

    if (spinTimerRef.current !== null) {
      window.clearInterval(spinTimerRef.current);
    }

    spinTimerRef.current = window.setInterval(() => {
      elapsed += stepMs;
      const randomPeek = candidates[Math.floor(Math.random() * candidates.length)];
      setRouletteDisplay(randomPeek);

      if (elapsed >= duration) {
        if (spinTimerRef.current !== null) {
          window.clearInterval(spinTimerRef.current);
          spinTimerRef.current = null;
        }
        setRouletteDisplay(winningNumber);
        setDrawnCandidate({ number: winningNumber, name: winningName });
        setIsSpinning(false);
      }
    }, stepMs);
  };

  const handleSaveDrawResult = async () => {
    if (!isOwner || !drawnCandidate) return;
    try {
      const nowIso = new Date().toISOString();
      await ensureRafflePersisted({
        ...activeRaffle,
        status: "drawn",
        winnerNumber: drawnCandidate.number,
        winnerName: drawnCandidate.name,
        drawPool,
        drawnAt: nowIso,
        updatedAt: nowIso,
      });
      toast.success(
        `Sorteio salvo oficialmente! Ganhador: Número ${drawnCandidate.number} (${drawnCandidate.name})`
      );
      setShowDrawModal(false);
    } catch (err) {
      console.error("[Rifas] Erro ao salvar resultado:", err);
      toast.error("Erro ao registrar o resultado do sorteio.");
    }
  };

  const handleClearDrawResult = async () => {
    if (!isOwner || isDraftOnly) return;
    try {
      await ensureRafflePersisted({
        ...activeRaffle,
        status: "active",
        winnerNumber: null,
        winnerName: null,
        drawPool: null,
        drawnAt: null,
        updatedAt: new Date().toISOString(),
      });
      setDrawnCandidate(null);
      setRouletteDisplay(null);
      toast.success("Resultado limpo. Rifa aberta novamente para sorteio.");
    } catch {
      toast.error("Erro ao limpar o sorteio.");
    }
  };

  const handleCopyText = async (text: string, successMessage: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(successMessage);
    } catch {
      toast.error("Não foi possível copiar automaticamente.");
    }
  };

  const handleOpenExportModal = () => {
    setExportMode("full");
    setShowExportModal(true);
  };

  const handleDownloadPoster = () => {
    if (!generatedPoster) return;
    triggerPosterDownload(generatedPoster.blob, generatedPoster.filename);
    toast.success("Imagem baixada! Agora é só enviar no WhatsApp.");
  };

  const handleSharePosterWhatsApp = async () => {
    if (!generatedPoster) return;
    const shareText = buildRaffleShareText(activeRaffle);
    try {
      const file = new File([generatedPoster.blob], generatedPoster.filename, {
        type: "image/png",
      });
      if (
        typeof navigator !== "undefined" &&
        typeof navigator.share === "function" &&
        typeof navigator.canShare === "function" &&
        navigator.canShare({ files: [file] })
      ) {
        await navigator.share({
          files: [file],
          title: `Rifa IMO - ${activeRaffle.title}`,
          text: shareText,
        });
        return;
      }
    } catch (err: any) {
      if (err?.name === "AbortError") return;
      console.warn("[Rifas] Falha no compartilhamento nativo:", err);
    }
    triggerPosterDownload(generatedPoster.blob, generatedPoster.filename);
    toast.success(
      "Imagem baixada! Anexe a foto salva diretamente na conversa do WhatsApp."
    );
  };

  const handleCopyPosterImage = async () => {
    if (!generatedPoster) return;
    try {
      if (typeof ClipboardItem === "undefined" || !navigator.clipboard?.write) {
        throw new Error("Unsupported");
      }
      await navigator.clipboard.write([
        new ClipboardItem({ "image/png": generatedPoster.blob }),
      ]);
      toast.success("Imagem copiada! Cole (Ctrl+V) direto no WhatsApp Web.");
    } catch {
      toast.info(
        "Seu navegador não permite copiar imagens diretamente. Use o botão Baixar Imagem."
      );
    }
  };

  const handleBuildReserveWhatsApp = (num: number) => {
    const digits = (activeRaffle.contactPhone || "").replace(/\D/g, "");
    if (!digits) {
      toast.info("Fale com o Prof. Ronan pelo chat ou WhatsApp para reservar este número.");
      return;
    }
    const phone = digits.startsWith("55") ? digits : `55${digits}`;
    const msg = `Olá! Gostaria de reservar o número *${num}* na rifa *${activeRaffle.title}* (${formatBRL(activeRaffle.ticketPrice)}).`;
    window.open(
      `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`,
      "_blank",
      "noopener,noreferrer"
    );
  };

  const formatBuyerWhatsApp = (buyerPhone: string, num: number, buyerName: string) => {
    const digits = buyerPhone.replace(/\D/g, "");
    if (!digits) return null;
    const phone = digits.startsWith("55") ? digits : `55${digits}`;
    const status = soldNumbers[String(num)]?.status === "pago" ? "PAGO" : "RESERVADO";
    const msg = `Olá ${buyerName}! Confirmando seu número *${num}* (${status}) na rifa *${activeRaffle.title}* IMO. Boa sorte!`;
    return `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`;
  };

  const paidPoolCount = getPoolNumbers("paid").length;
  const markedPoolCount = getPoolNumbers("marked").length;

  return (
    <div className="space-y-6 pb-12">
      {/* Hidden image upload input for future raffles */}
      <input
        ref={imageInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleImageFileSelect}
      />

      {/* Top Navigation & Actions Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-800 pb-4">
        <div className="flex items-center gap-3 min-w-0">
          <Button
            type="button"
            variant="ghost"
            onClick={onBack}
            className="text-zinc-300 hover:text-white hover:bg-zinc-800 rounded-xl px-3 py-2 text-xs font-bold gap-1.5 shrink-0 cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Voltar</span>
          </Button>
          <div className="min-w-0">
            <h2 className="text-lg sm:text-2xl font-black text-white tracking-tight truncate">
              Rifas IMO
            </h2>
            <p className="text-xs text-zinc-400">
              {isOwner
                ? "Painel do organizador · somente você pode marcar números e sortear"
                : "Somente visualização · escolha seu número e solicite ao organizador"}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            type="button"
            onClick={handleOpenExportModal}
            className="rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-black px-3.5 py-2 gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Baixar Imagem</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            onClick={() =>
              handleCopyText(
                buildRaffleShareText(activeRaffle),
                "Texto da rifa copiado para compartilhar no WhatsApp!"
              )
            }
            className="rounded-xl border-zinc-700 bg-zinc-900 hover:bg-zinc-800 text-zinc-100 text-xs font-bold px-3.5 py-2 gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Share2 className="h-3.5 w-3.5" />
            <span>Copiar Divulgação</span>
          </Button>

          {isOwner && (
            <>
              <Button
                type="button"
                variant="outline"
                onClick={handleOpenEditForm}
                className="rounded-xl border-zinc-700 bg-zinc-900 hover:bg-zinc-800 text-zinc-100 text-xs font-bold px-3.5 py-2 gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Edit2 className="h-3.5 w-3.5" />
                <span>Editar</span>
              </Button>
              <Button
                type="button"
                onClick={handleOpenCreateForm}
                className="rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-black px-4 py-2 gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>Nova Rifa</span>
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Draft Activation Notice for Ronan before first Firestore save */}
      {isOwner && isDraftOnly && !isLoading && (
        <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-xs font-bold text-amber-300">
              Rifa Game Stick Lite pronta para ativar
            </p>
            <p className="text-xs text-zinc-300">
              Ao clicar em Ativar Rifa (ou ao marcar o primeiro número), ela fica salva oficialmente e sincronizada em tempo real para todos no app.
            </p>
          </div>
          <Button
            type="button"
            onClick={handleActivateDraftRaffle}
            className="bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-black rounded-xl px-4 py-2.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Ativar Rifa Agora
          </Button>
        </div>
      )}

      {/* Multiple Raffles Switcher (when more than 1 exists) */}
      {raffles.length > 1 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {raffles.map((r) => {
            const active = r.id === activeRaffle.id;
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => setSelectedRaffleId(r.id)}
                className={`px-4 py-2 rounded-xl border text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer flex items-center gap-2 ${
                  active
                    ? "bg-white text-zinc-950 border-white"
                    : "bg-zinc-900 text-zinc-300 border-zinc-800 hover:border-zinc-600 hover:text-white"
                }`}
              >
                <Ticket className="h-3.5 w-3.5" />
                <span>{r.title}</span>
                {r.status === "drawn" && (
                  <Trophy className="h-3.5 w-3.5 text-amber-500" />
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Owner Summary Bar */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl bg-zinc-900 border border-zinc-800 p-4">
          <p className="text-[11px] font-medium text-zinc-400">Disponíveis</p>
          <p className="text-2xl font-black text-white tabular-nums mt-1">
            {stats.available}
            <span className="text-xs font-semibold text-zinc-500 ml-1.5">
              / {stats.total}
            </span>
          </p>
        </div>
        <div className="rounded-2xl bg-zinc-900 border border-zinc-800 p-4">
          <p className="text-[11px] font-medium text-amber-400">Reservados</p>
          <p className="text-2xl font-black text-amber-300 tabular-nums mt-1">
            {stats.reserved}
            {isOwner && (
              <span className="text-xs font-semibold text-zinc-500 ml-1.5">
                ({formatBRL(stats.reservedAmount)})
              </span>
            )}
          </p>
        </div>
        <div className="rounded-2xl bg-zinc-900 border border-zinc-800 p-4">
          <p className="text-[11px] font-medium text-emerald-400">Pagos</p>
          <p className="text-2xl font-black text-emerald-300 tabular-nums mt-1">
            {stats.paid}
            {isOwner && (
              <span className="text-xs font-semibold text-zinc-500 ml-1.5">
                ({formatBRL(stats.paidAmount)})
              </span>
            )}
          </p>
        </div>
        <div className="rounded-2xl bg-zinc-900 border border-zinc-800 p-4">
          <p className="text-[11px] font-medium text-zinc-400">Valor do número</p>
          <p className="text-2xl font-black text-white tabular-nums mt-1">
            {formatBRL(activeRaffle.ticketPrice)}
          </p>
        </div>
      </div>

      {/* Main Content Split: Poster Ticket Grid + Details/Admin Controls */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* LEFT / MAIN: Poster Card inspired by user's template */}
        <section
          className={`xl:col-span-8 rounded-3xl border p-5 sm:p-8 shadow-2xl space-y-6 ${theme.posterBg} ${theme.posterBorder}`}
        >
          {/* Poster Header matching template layout: Title + Ribbon Left, Framed Prize Photo Right */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
            <div className="space-y-3 min-w-0 flex-1 text-left">
              <div className="inline-flex flex-col items-start gap-2">
                <span
                  className={`text-4xl sm:text-6xl font-black tracking-tight leading-none ${theme.titleText}`}
                >
                  RIFA
                </span>
                {activeRaffle.subtitle && (
                  <span
                    className={`px-4 py-1.5 rounded-lg text-xs sm:text-sm font-black tracking-wide ${theme.ribbonBg} ${theme.ribbonText}`}
                  >
                    {activeRaffle.subtitle}
                  </span>
                )}
              </div>

              <div className="space-y-1">
                <p
                  className={`text-xs font-semibold ${
                    isLightPoster ? "text-pink-700/80" : "text-zinc-300"
                  }`}
                >
                  Concorra a
                </p>
                <h3
                  className={`text-xl sm:text-3xl font-black leading-tight tracking-tight ${
                    isLightPoster ? "text-zinc-900" : "text-white"
                  }`}
                >
                  {activeRaffle.title}
                </h3>
              </div>

              {!isOwner && (
                <div
                  className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                    isLightPoster ? "text-pink-700" : "text-zinc-300"
                  }`}
                >
                  <Eye className="h-3.5 w-3.5 shrink-0" />
                  <span>Somente visualização · fale com o organizador para marcar</span>
                </div>
              )}
            </div>

            {/* Prize Photo Spotlight (circular frame echoing user's poster model) */}
            <button
              type="button"
              onClick={() =>
                activeRaffle.imageUrl &&
                setLightboxImage({
                  url: activeRaffle.imageUrl,
                  title: activeRaffle.title,
                })
              }
              className={`relative w-44 h-44 sm:w-56 sm:h-56 rounded-full overflow-hidden border-4 shrink-0 mx-auto sm:mx-0 group cursor-pointer bg-zinc-900 ${theme.imageFrame}`}
              title="Toque para ampliar a foto do prêmio"
            >
              {activeRaffle.imageUrl ? (
                <img
                  src={activeRaffle.imageUrl}
                  alt={activeRaffle.title}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center text-zinc-400 gap-2">
                  <Gift className="h-12 w-12" />
                  <span className="text-xs font-bold">Prêmio</span>
                </div>
              )}
            </button>
          </div>

          {/* Official Winner Banner (shown to everyone once drawn) */}
          {activeRaffle.status === "drawn" && activeRaffle.winnerNumber && (
            <div className="rounded-2xl bg-gradient-to-r from-amber-500/20 via-yellow-400/20 to-amber-500/20 border-2 border-amber-400/70 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-amber-400 text-zinc-950 flex items-center justify-center shrink-0">
                  <Trophy className="h-6 w-6" />
                </div>
                <div>
                  <p className="text-xs font-bold text-amber-500 dark:text-amber-300">
                    Resultado oficial do sorteio
                  </p>
                  <p
                    className={`text-lg sm:text-xl font-black tabular-nums ${
                      isLightPoster ? "text-zinc-900" : "text-white"
                    }`}
                  >
                    Número {activeRaffle.winnerNumber}
                    {activeRaffle.winnerName ? ` · ${activeRaffle.winnerName}` : ""}
                  </p>
                </div>
              </div>
              {isOwner && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleClearDrawResult}
                  className="rounded-xl border-amber-400/50 bg-zinc-950/50 text-amber-200 hover:bg-zinc-900 text-xs font-bold px-3 py-2 gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Limpar Sorteio</span>
                </Button>
              )}
            </div>
          )}

          {/* Switch between Cartela / Participantes & Filters */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
            <div className="flex items-center gap-1 p-1 rounded-xl bg-black/25">
              <button
                type="button"
                onClick={() => setActiveTab("cartela")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                  activeTab === "cartela"
                    ? "bg-white text-zinc-950"
                    : isLightPoster
                    ? "text-zinc-700 hover:text-zinc-950"
                    : "text-zinc-300 hover:text-white"
                }`}
              >
                Cartela ({stats.total})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("participantes")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                  activeTab === "participantes"
                    ? "bg-white text-zinc-950"
                    : isLightPoster
                    ? "text-zinc-700 hover:text-zinc-950"
                    : "text-zinc-300 hover:text-white"
                }`}
              >
                Participantes ({stats.paid + stats.reserved})
              </button>
            </div>

            {activeTab === "cartela" && (
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: "all", label: "Todos" },
                    { id: "available", label: "Livres" },
                    { id: "reservado", label: "Reservados" },
                    { id: "pago", label: "Pagos" },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setNumberFilter(item.id)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                      numberFilter === item.id
                        ? theme.primaryButton
                        : isLightPoster
                        ? "bg-pink-100 text-pink-800 hover:bg-pink-200"
                        : "bg-white/10 text-zinc-200 hover:bg-white/20"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Owner Multi-Select Toolbar */}
          {isOwner && activeTab === "cartela" && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-black/25 px-3.5 py-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMultiSelectMode((p) => !p);
                    setSelectedNumbers([]);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                    multiSelectMode
                      ? "bg-amber-400 text-zinc-950"
                      : "bg-white/10 text-white hover:bg-white/20"
                  }`}
                >
                  {multiSelectMode ? "Sair da seleção múltipla" : "Marcar vários números"}
                </button>
                {multiSelectMode && selectedNumbers.length > 0 && (
                  <Button
                    type="button"
                    onClick={handleOpenBatchModal}
                    className="h-8 px-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-black whitespace-nowrap cursor-pointer"
                  >
                    Marcar {selectedNumbers.length} selecionado(s)
                  </Button>
                )}
              </div>
              <Button
                type="button"
                onClick={() => {
                  setDrawnCandidate(null);
                  setRouletteDisplay(null);
                  setShowDrawModal(true);
                }}
                className="h-8 px-3.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-black gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Shuffle className="h-3.5 w-3.5" />
                <span>Realizar Sorteio</span>
              </Button>
            </div>
          )}

          {/* Legend */}
          {activeTab === "cartela" && (
            <div
              className={`flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-semibold ${
                isLightPoster ? "text-zinc-700" : "text-zinc-300"
              }`}
            >
              <span className="inline-flex items-center gap-2">
                <span className={`w-4 h-4 rounded-full border-2 inline-block ${theme.availableCircle}`} />
                Disponível
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="w-4 h-4 rounded-full bg-amber-400 border border-amber-200 inline-block" />
                Reservado
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="w-4 h-4 rounded-full bg-emerald-500 border border-emerald-200 inline-block" />
                Pago
              </span>
              {activeRaffle.winnerNumber && (
                <span className="inline-flex items-center gap-2">
                  <span className="w-4 h-4 rounded-full bg-yellow-300 border-2 border-amber-600 inline-block" />
                  Ganhador
                </span>
              )}
            </div>
          )}

          {/* TAB 1: Circular Number Grid (matching user's poster template!) */}
          {activeTab === "cartela" ? (
            isLoading ? (
              <div className="grid grid-cols-5 sm:grid-cols-10 gap-2.5 py-4">
                {Array.from({ length: 20 }, (_, i) => (
                  <div
                    key={i}
                    className="aspect-square rounded-full bg-white/10 animate-pulse"
                  />
                ))}
              </div>
            ) : allNumbersList.length === 0 ? (
              <div
                className={`text-center py-10 text-sm font-medium ${
                  isLightPoster ? "text-zinc-600" : "text-zinc-400"
                }`}
              >
                Nenhum número encontrado neste filtro.
              </div>
            ) : (
              <div className="grid grid-cols-5 sm:grid-cols-10 gap-2 sm:gap-2.5 max-h-[600px] overflow-y-auto pr-1 py-1">
                {allNumbersList.map((num) => {
                  const entry = soldNumbers[String(num)];
                  const isWinner = activeRaffle.winnerNumber === num;
                  const isSelected = selectedNumbers.includes(num);

                  let circleClass = theme.availableCircle;
                  if (isWinner) {
                    circleClass =
                      "bg-amber-400 border-yellow-100 text-zinc-950 ring-4 ring-amber-300/70 shadow-lg scale-105";
                  } else if (isSelected) {
                    circleClass = theme.selectedCircle;
                  } else if (entry?.status === "pago") {
                    circleClass =
                      "bg-emerald-500 border-emerald-200 text-zinc-950 hover:bg-emerald-400";
                  } else if (entry?.status === "reservado") {
                    circleClass =
                      "bg-amber-400 border-amber-200 text-zinc-950 hover:bg-amber-300";
                  }

                  const tooltip = entry
                    ? `Nº ${num} · ${entry.status === "pago" ? "Pago" : "Reservado"} · ${entry.buyerName}`
                    : `Nº ${num} · Disponível`;

                  return (
                    <button
                      key={num}
                      type="button"
                      onClick={() => handleTicketClick(num)}
                      title={tooltip}
                      aria-label={tooltip}
                      className={`aspect-square rounded-full border-2 flex items-center justify-center font-black text-xs sm:text-sm tabular-nums transition-transform duration-150 active:scale-95 cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${circleClass}`}
                    >
                      {num}
                    </button>
                  );
                })}
              </div>
            )
          ) : (
            /* TAB 2: Participants List */
            <div className="space-y-3">
              <div className="relative">
                <Search className="h-4 w-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={participantSearch}
                  onChange={(e) => setParticipantSearch(e.target.value)}
                  placeholder="Buscar por número ou nome..."
                  className={`w-full rounded-xl pl-9 pr-4 py-2.5 text-xs font-medium border focus:outline-none ${
                    isLightPoster
                      ? "bg-white border-pink-200 text-zinc-900"
                      : "bg-black/30 border-white/15 text-white placeholder:text-zinc-400"
                  }`}
                />
              </div>

              {participantsList.length === 0 ? (
                <div
                  className={`text-center py-8 text-xs font-medium ${
                    isLightPoster ? "text-zinc-600" : "text-zinc-400"
                  }`}
                >
                  Nenhum número marcado ainda.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-2xl border border-white/10">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr
                        className={`border-b ${
                          isLightPoster
                            ? "bg-pink-50 border-pink-200 text-pink-800"
                            : "bg-black/30 border-white/10 text-zinc-300"
                        }`}
                      >
                        <th className="py-2.5 px-3 font-bold">Nº</th>
                        <th className="py-2.5 px-3 font-bold">Participante</th>
                        <th className="py-2.5 px-3 font-bold">Status</th>
                        {isOwner && (
                          <th className="py-2.5 px-3 font-bold text-right">
                            Contato / Ação
                          </th>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/10">
                      {participantsList.map(({ number, entry, contact }) => {
                        const waHref = contact?.phone
                          ? formatBuyerWhatsApp(contact.phone, number, entry.buyerName)
                          : null;
                        return (
                          <tr
                            key={number}
                            onClick={() => handleTicketClick(number)}
                            className={`cursor-pointer ${
                              isLightPoster
                                ? "hover:bg-pink-50 text-zinc-900"
                                : "hover:bg-white/5 text-zinc-100"
                            }`}
                          >
                            <td className="py-2.5 px-3 font-black tabular-nums">
                              {number}
                            </td>
                            <td className="py-2.5 px-3 font-semibold">
                              {entry.buyerName}
                              {isOwner && contact?.notes && (
                                <span className="block text-[11px] font-normal text-zinc-400">
                                  {contact.notes}
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 font-bold">
                              <span
                                className={
                                  entry.status === "pago"
                                    ? isLightPoster
                                      ? "text-emerald-700"
                                      : "text-emerald-400"
                                    : isLightPoster
                                    ? "text-amber-700"
                                    : "text-amber-300"
                                }
                              >
                                {entry.status === "pago" ? "Pago" : "Reservado"}
                              </span>
                            </td>
                            {isOwner && (
                              <td
                                className="py-2.5 px-3 text-right whitespace-nowrap"
                                onClick={(e) => e.stopPropagation()}
                              >
                                {waHref ? (
                                  <a
                                    href={waHref}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold"
                                  >
                                    <MessageCircle className="h-3 w-3" />
                                    <span>WhatsApp</span>
                                  </a>
                                ) : (
                                  <span className="text-[11px] text-zinc-500">
                                    Sem telefone
                                  </span>
                                )}
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* Bottom Poster Info Strip matching reference layout (Sorteio, Chave PIX, Cada Número) */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-4 border-t border-white/10 items-stretch">
            <div className="sm:col-span-7 flex flex-col justify-between gap-2.5">
              <div className={`rounded-2xl px-4 py-3 ${theme.infoPillBg}`}>
                <span className={`text-[11px] font-bold block ${theme.infoLabelText}`}>
                  Sorteio
                </span>
                <span className={`text-sm sm:text-base font-black ${theme.infoPillText}`}>
                  {activeRaffle.drawDateLabel || "A definir"}
                </span>
              </div>

              <div className={`rounded-2xl px-4 py-3 flex items-center justify-between gap-3 ${theme.infoPillBg}`}>
                <div className="min-w-0">
                  <span className={`text-[11px] font-bold block ${theme.infoLabelText}`}>
                    {activeRaffle.pixKeyType || "Chave PIX"}
                  </span>
                  <span className={`text-sm sm:text-base font-black break-all ${theme.infoPillText}`}>
                    {activeRaffle.pixKey || "Consulte o organizador"}
                  </span>
                </div>
                {activeRaffle.pixKey && (
                  <button
                    type="button"
                    onClick={() =>
                      handleCopyText(activeRaffle.pixKey!, "Chave PIX copiada!")
                    }
                    className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer whitespace-nowrap ${theme.primaryButton}`}
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copiar</span>
                  </button>
                )}
              </div>
            </div>

            <div
              className={`sm:col-span-5 rounded-2xl p-5 flex flex-col items-center justify-center text-center ${theme.priceCardBg}`}
            >
              <span className={`text-xs font-black tracking-wide uppercase ${theme.priceCardText} opacity-90`}>
                Cada número
              </span>
              <span className={`text-3xl sm:text-4xl font-black tabular-nums leading-none mt-1 ${theme.priceCardText}`}>
                {formatBRL(activeRaffle.ticketPrice)}
              </span>
            </div>
          </div>
        </section>

        {/* RIGHT SIDEBAR: Prize Poster + Full Description + Owner Management */}
        <aside className="xl:col-span-4 space-y-4">
          {activeRaffle.imageUrl && (
            <button
              type="button"
              onClick={() =>
                setLightboxImage({
                  url: activeRaffle.imageUrl!,
                  title: activeRaffle.title,
                })
              }
              className="w-full rounded-2xl overflow-hidden border border-zinc-800 bg-zinc-950 block cursor-pointer group"
              title="Abrir arte completa da rifa"
            >
              <img
                src={activeRaffle.imageUrl}
                alt={`Arte da rifa ${activeRaffle.title}`}
                className="w-full h-auto object-cover group-hover:scale-[1.02] transition-transform duration-300"
                referrerPolicy="no-referrer"
              />
            </button>
          )}

          {/* Description Card */}
          <div className="rounded-2xl bg-zinc-900 border border-zinc-800 p-5 space-y-3">
            <h4 className="text-sm font-black text-white flex items-center gap-2">
              <Gift className="h-4 w-4 text-amber-400" />
              <span>Sobre a rifa</span>
            </h4>
            <p className="text-sm text-zinc-200 whitespace-pre-line leading-relaxed">
              {activeRaffle.description || "Sem descrição cadastrada."}
            </p>
            <div className="pt-3 border-t border-zinc-800 space-y-2">
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span>Progresso de vendas</span>
                <span className="font-bold text-zinc-200 tabular-nums">
                  {stats.progressPct}% ({stats.paid + stats.reserved}/{stats.total})
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-zinc-800 overflow-hidden">
                <div
                  className="h-full bg-emerald-500 transition-all duration-300"
                  style={{ width: `${stats.progressPct}%` }}
                />
              </div>
            </div>
          </div>

          {/* Owner Actions Panel */}
          {isOwner && (
            <div className="rounded-2xl bg-zinc-900 border border-zinc-800 p-5 space-y-3">
              <h4 className="text-sm font-black text-white flex items-center gap-2">
                <Lock className="h-4 w-4 text-amber-400" />
                <span>Controle do Organizador</span>
              </h4>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Somente o seu e-mail ({currentUser.email}) pode criar rifas, marcar números, ver telefones privados e realizar o sorteio.
              </p>

              <div className="grid grid-cols-1 gap-2 pt-1">
                <Button
                  type="button"
                  onClick={handleOpenExportModal}
                  className="w-full bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-black text-xs rounded-xl py-2.5 gap-2 cursor-pointer"
                >
                  <Download className="h-4 w-4" />
                  <span>Baixar Imagem p/ WhatsApp</span>
                </Button>
                <Button
                  type="button"
                  onClick={() => {
                    setDrawnCandidate(null);
                    setRouletteDisplay(null);
                    setShowDrawModal(true);
                  }}
                  className="w-full bg-amber-500 hover:bg-amber-400 text-zinc-950 font-black text-xs rounded-xl py-2.5 gap-2 cursor-pointer"
                >
                  <Shuffle className="h-4 w-4" />
                  <span>Realizar Sorteio</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleOpenEditForm}
                  className="w-full border-zinc-700 bg-zinc-950 hover:bg-zinc-800 text-zinc-100 font-bold text-xs rounded-xl py-2.5 gap-2 cursor-pointer"
                >
                  <Edit2 className="h-3.5 w-3.5" />
                  <span>Editar Dados / Quantidade de Números</span>
                </Button>
                {!isDraftOnly && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setConfirmDeleteRaffle(activeRaffle)}
                    className="w-full border-red-500/35 bg-red-500/10 hover:bg-red-500/20 text-red-400 font-bold text-xs rounded-xl py-2.5 gap-2 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Excluir Esta Rifa</span>
                  </Button>
                )}
              </div>
            </div>
          )}
        </aside>
      </div>

      {/* TICKET MODAL (Owner: mark/reserve/release | Viewer: read-only details) */}
      <AnimatePresence>
        {ticketModal && (
          <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="w-full max-w-md rounded-2xl bg-zinc-900 border border-zinc-700 p-5 space-y-4 shadow-2xl text-white"
            >
              <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
                <div>
                  <h4 className="text-base font-black">
                    {ticketModal.numbers.length === 1
                      ? `Número ${ticketModal.numbers[0]}`
                      : `${ticketModal.numbers.length} números selecionados`}
                  </h4>
                  <p className="text-xs text-zinc-400 tabular-nums">
                    {ticketModal.numbers.length > 1
                      ? ticketModal.numbers.join(", ")
                      : activeRaffle.title}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setTicketModal(null)}
                  className="text-zinc-400 hover:text-white p-1 rounded-lg cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {isOwner ? (
                <form onSubmit={handleSaveTicketStatus} className="space-y-3.5">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setTicketModal((p) => (p ? { ...p, status: "pago" } : p))
                      }
                      className={`py-2.5 rounded-xl border text-xs font-black cursor-pointer flex items-center justify-center gap-1.5 ${
                        ticketModal.status === "pago"
                          ? "bg-emerald-500 border-emerald-400 text-zinc-950"
                          : "bg-zinc-950 border-zinc-700 text-zinc-300"
                      }`}
                    >
                      <Check className="h-4 w-4" />
                      <span>Pago</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setTicketModal((p) =>
                          p ? { ...p, status: "reservado" } : p
                        )
                      }
                      className={`py-2.5 rounded-xl border text-xs font-black cursor-pointer ${
                        ticketModal.status === "reservado"
                          ? "bg-amber-400 border-amber-300 text-zinc-950"
                          : "bg-zinc-950 border-zinc-700 text-zinc-300"
                      }`}
                    >
                      Reservado
                    </button>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-zinc-300 block">
                      Nome do participante (visível na cartela) *
                    </label>
                    <input
                      type="text"
                      required
                      value={ticketModal.buyerName}
                      onChange={(e) =>
                        setTicketModal((p) =>
                          p ? { ...p, buyerName: e.target.value } : p
                        )
                      }
                      placeholder="Ex.: Maria Silva"
                      className="w-full rounded-xl bg-zinc-950 border border-zinc-700 px-3 py-2.5 text-sm text-white focus:outline-none focus:border-amber-400"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-zinc-300 block">
                      WhatsApp (privado · visível só para você)
                    </label>
                    <input
                      type="text"
                      value={ticketModal.phone}
                      onChange={(e) =>
                        setTicketModal((p) =>
                          p ? { ...p, phone: e.target.value } : p
                        )
                      }
                      placeholder="(11) 99999-9999"
                      className="w-full rounded-xl bg-zinc-950 border border-zinc-700 px-3 py-2.5 text-sm text-white focus:outline-none focus:border-amber-400"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-zinc-300 block">
                      Observação interna (privada)
                    </label>
                    <input
                      type="text"
                      value={ticketModal.notes}
                      onChange={(e) =>
                        setTicketModal((p) =>
                          p ? { ...p, notes: e.target.value } : p
                        )
                      }
                      placeholder="Ex.: Pagou via PIX"
                      className="w-full rounded-xl bg-zinc-950 border border-zinc-700 px-3 py-2.5 text-sm text-white focus:outline-none focus:border-amber-400"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-800">
                    {ticketModal.numbers.some((n) => Boolean(soldNumbers[String(n)])) ? (
                      <Button
                        type="button"
                        variant="outline"
                        disabled={isSavingTicket}
                        onClick={handleReleaseTickets}
                        className="rounded-xl border-red-500/40 bg-red-500/10 hover:bg-red-500/20 text-red-400 text-xs font-bold cursor-pointer"
                      >
                        Liberar número(s)
                      </Button>
                    ) : (
                      <span />
                    )}
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="ghost"
                        onClick={() => setTicketModal(null)}
                        className="text-zinc-400 hover:text-white text-xs font-bold cursor-pointer"
                      >
                        Cancelar
                      </Button>
                      <Button
                        type="submit"
                        disabled={isSavingTicket}
                        className="rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-black px-5 cursor-pointer"
                      >
                        {isSavingTicket ? "Salvando..." : "Salvar"}
                      </Button>
                    </div>
                  </div>
                </form>
              ) : (
                /* Read-only view for non-owners */
                <div className="space-y-4">
                  {(() => {
                    const num = ticketModal.numbers[0];
                    const entry = soldNumbers[String(num)];
                    if (!entry) {
                      return (
                        <div className="space-y-3">
                          <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-3.5 text-sm text-emerald-200">
                            Este número está <strong>disponível</strong> por{" "}
                            <strong className="tabular-nums">
                              {formatBRL(activeRaffle.ticketPrice)}
                            </strong>
                            .
                          </div>
                          <p className="text-xs text-zinc-400">
                            Somente o organizador pode marcar números na cartela. Para reservar o número {num}, entre em contato ou envie o comprovante.
                          </p>
                          <div className="flex flex-wrap gap-2">
                            {activeRaffle.pixKey && (
                              <Button
                                type="button"
                                onClick={() =>
                                  handleCopyText(
                                    activeRaffle.pixKey!,
                                    "Chave PIX copiada!"
                                  )
                                }
                                className="flex-1 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-bold gap-1.5 cursor-pointer"
                              >
                                <Copy className="h-3.5 w-3.5" />
                                <span>Copiar PIX</span>
                              </Button>
                            )}
                            {activeRaffle.contactPhone && (
                              <Button
                                type="button"
                                onClick={() => handleBuildReserveWhatsApp(num)}
                                className="flex-1 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold gap-1.5 cursor-pointer"
                              >
                                <MessageCircle className="h-3.5 w-3.5" />
                                <span>Quero este número</span>
                              </Button>
                            )}
                          </div>
                        </div>
                      );
                    }
                    return (
                      <div className="space-y-2 rounded-xl bg-zinc-950 border border-zinc-800 p-4 text-sm">
                        <p>
                          <span className="text-zinc-400">Status:</span>{" "}
                          <strong
                            className={
                              entry.status === "pago"
                                ? "text-emerald-400"
                                : "text-amber-300"
                            }
                          >
                            {entry.status === "pago" ? "Pago" : "Reservado"}
                          </strong>
                        </p>
                        <p>
                          <span className="text-zinc-400">Participante:</span>{" "}
                          <strong className="text-white">{entry.buyerName}</strong>
                        </p>
                      </div>
                    );
                  })()}
                  <div className="flex justify-end">
                    <Button
                      type="button"
                      onClick={() => setTicketModal(null)}
                      className="rounded-xl bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-bold px-4 cursor-pointer"
                    >
                      Fechar
                    </Button>
                  </div>
                </div>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* CREATE / EDIT RAFFLE MODAL (Owner Only) */}
      <AnimatePresence>
        {showFormModal && isOwner && (
          <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-2xl bg-zinc-900 border border-zinc-700 p-5 sm:p-6 space-y-5 shadow-2xl text-white my-auto"
            >
              <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
                <h4 className="text-base sm:text-lg font-black">
                  {isEditingForm ? "Editar Rifa" : "Criar Nova Rifa"}
                </h4>
                <button
                  type="button"
                  onClick={() => setShowFormModal(false)}
                  className="text-zinc-400 hover:text-white p-1 rounded-lg cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={handleSaveRaffleForm} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1 sm:col-span-2">
                    <label className="text-xs font-bold text-zinc-300 block">
                      Título do prêmio *
                    </label>
                    <input
                      type="text"
                      required
                      value={formState.title}
                      onChange={(e) =>
                        setFormState((p) => ({ ...p, title: e.target.value }))
                      }
                      placeholder="Ex.: Game Stick Lite 2.4G Sem Fio"
                      className="w-full rounded-xl bg-zinc-950 border border-zinc-700 px-3 py-2.5 text-sm text-white focus:outline-none focus:border-amber-400"
                    />
                  </div>

                  <div className="space-y-1 sm:col-span-2">
                    <label className="text-xs font-bold text-zinc-300 block">
                      Subtítulo / Faixa da cartela
                    </label>
                    <input
                      type="text"
                      value={formState.subtitle}
                      onChange={(e) =>
                        setFormState((p) => ({ ...p, subtitle: e.target.value }))
                      }
                      placeholder="Ex.: Console Retrô com 2 Controles Sem Fio"
                      className="w-full rounded-xl bg-zinc-950 border border-zinc-700 px-3 py-2.5 text-sm text-white focus:outline-none focus:border-amber-400"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-zinc-300 block">
                      Quantidade de números (2 a 2000) *
                    </label>
                    <input
                      type="number"
                      min={2}
                      max={2000}
                      required
                      value={formState.totalNumbers}
                      onChange={(e) =>
                        setFormState((p) => ({
                          ...p,
                          totalNumbers: Number(e.target.value),
                        }))
                      }
                      className="w-full rounded-xl bg-zinc-950 border border-zinc-700 px-3 py-2.5 text-sm text-white font-mono tabular-nums focus:outline-none focus:border-amber-400"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-zinc-300 block">
                      Valor de cada número (R$) *
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="0.50"
                      required
                      value={formState.ticketPrice}
                      onChange={(e) =>
                        setFormState((p) => ({
                          ...p,
                          ticketPrice: Number(e.target.value),
                        }))
                      }
                      className="w-full rounded-xl bg-zinc-950 border border-zinc-700 px-3 py-2.5 text-sm text-white font-mono tabular-nums focus:outline-none focus:border-amber-400"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-zinc-300 block">
                      Data / Informação do sorteio
                    </label>
                    <input
                      type="text"
                      value={formState.drawDateLabel}
                      onChange={(e) =>
                        setFormState((p) => ({
                          ...p,
                          drawDateLabel: e.target.value,
                        }))
                      }
                      placeholder="Ex.: 30/01 ou Ao fechar todos os números"
                      className="w-full rounded-xl bg-zinc-950 border border-zinc-700 px-3 py-2.5 text-sm text-white focus:outline-none focus:border-amber-400"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-zinc-300 block">
                      WhatsApp para reservas (opcional)
                    </label>
                    <input
                      type="text"
                      value={formState.contactPhone}
                      onChange={(e) =>
                        setFormState((p) => ({
                          ...p,
                          contactPhone: e.target.value,
                        }))
                      }
                      placeholder="Ex.: (11) 99999-9999"
                      className="w-full rounded-xl bg-zinc-950 border border-zinc-700 px-3 py-2.5 text-sm text-white focus:outline-none focus:border-amber-400"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-zinc-300 block">
                      Tipo da chave PIX
                    </label>
                    <input
                      type="text"
                      value={formState.pixKeyType}
                      onChange={(e) =>
                        setFormState((p) => ({
                          ...p,
                          pixKeyType: e.target.value,
                        }))
                      }
                      placeholder="Ex.: Chave PIX - Celular"
                      className="w-full rounded-xl bg-zinc-950 border border-zinc-700 px-3 py-2.5 text-sm text-white focus:outline-none focus:border-amber-400"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-zinc-300 block">
                      Chave PIX
                    </label>
                    <input
                      type="text"
                      value={formState.pixKey}
                      onChange={(e) =>
                        setFormState((p) => ({ ...p, pixKey: e.target.value }))
                      }
                      placeholder="Digite sua chave PIX"
                      className="w-full rounded-xl bg-zinc-950 border border-zinc-700 px-3 py-2.5 text-sm text-white focus:outline-none focus:border-amber-400"
                    />
                  </div>
                </div>

                {/* Theme Picker */}
                <div className="space-y-2">
                  <label className="text-xs font-bold text-zinc-300 block">
                    Visual da cartela
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {RAFFLE_THEMES_LIST.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setFormState((p) => ({ ...p, theme: t.id }))}
                        className={`px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-2 cursor-pointer ${
                          formState.theme === t.id
                            ? "border-white bg-zinc-800 text-white"
                            : "border-zinc-700 bg-zinc-950 text-zinc-400 hover:text-white"
                        }`}
                      >
                        <span className={`w-3.5 h-3.5 rounded-full ${t.swatch}`} />
                        <span className="truncate">{t.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Prize Image Upload / URL */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-bold text-zinc-300">
                      Foto do prêmio
                    </label>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setFormState((p) => ({
                            ...p,
                            imageUrl: GAME_STICK_IMAGE_PATH,
                          }))
                        }
                        className="text-[11px] font-semibold text-zinc-400 hover:text-white underline cursor-pointer"
                      >
                        Usar foto Game Stick
                      </button>
                      <button
                        type="button"
                        onClick={() => imageInputRef.current?.click()}
                        disabled={isUploadingImage}
                        className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Upload className="h-3.5 w-3.5" />
                        <span>
                          {isUploadingImage ? "Processando..." : "Enviar foto"}
                        </span>
                      </button>
                    </div>
                  </div>
                  <input
                    type="text"
                    value={formState.imageUrl}
                    onChange={(e) =>
                      setFormState((p) => ({ ...p, imageUrl: e.target.value }))
                    }
                    placeholder="Ou cole o link da imagem..."
                    className="w-full rounded-xl bg-zinc-950 border border-zinc-700 px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
                  />
                  {formState.imageUrl && (
                    <div className="flex items-center gap-3 p-2 rounded-xl bg-zinc-950 border border-zinc-800">
                      <img
                        src={formState.imageUrl}
                        alt="Prévia do prêmio"
                        className="w-16 h-16 rounded-lg object-cover shrink-0"
                        referrerPolicy="no-referrer"
                      />
                      <div className="text-xs text-zinc-400 flex-1 min-w-0 truncate">
                        Prévia da foto da rifa
                      </div>
                      <button
                        type="button"
                        onClick={() => setFormState((p) => ({ ...p, imageUrl: "" }))}
                        className="text-xs font-bold text-red-400 hover:text-red-300 px-2 cursor-pointer"
                      >
                        Remover
                      </button>
                    </div>
                  )}
                </div>

                {/* Description */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-zinc-300 block">
                    Descrição / Texto de divulgação
                  </label>
                  <textarea
                    rows={5}
                    value={formState.description}
                    onChange={(e) =>
                      setFormState((p) => ({
                        ...p,
                        description: e.target.value,
                      }))
                    }
                    placeholder="Descreva os detalhes do prêmio e regras da rifa..."
                    className="w-full rounded-xl bg-zinc-950 border border-zinc-700 px-3 py-2.5 text-sm text-white focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-zinc-800">
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => setShowFormModal(false)}
                    className="text-zinc-400 hover:text-white text-xs font-bold cursor-pointer"
                  >
                    Cancelar
                  </Button>
                  <Button
                    type="submit"
                    disabled={isSavingForm}
                    className="rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-black px-5 cursor-pointer"
                  >
                    {isSavingForm
                      ? "Salvando..."
                      : isEditingForm
                      ? "Salvar Alterações"
                      : "Publicar Rifa"}
                  </Button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* DRAW / SORTEIO MODAL (Owner Only) */}
      <AnimatePresence>
        {showDrawModal && isOwner && (
          <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="w-full max-w-md rounded-3xl bg-zinc-900 border border-amber-500/40 p-6 space-y-5 shadow-2xl text-white text-center"
            >
              <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
                <h4 className="text-base font-black flex items-center gap-2">
                  <Trophy className="h-5 w-5 text-amber-400" />
                  <span>Sorteio da Rifa</span>
                </h4>
                <button
                  type="button"
                  onClick={() => !isSpinning && setShowDrawModal(false)}
                  className="text-zinc-400 hover:text-white p-1 rounded-lg cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-2 text-left">
                <label className="text-xs font-bold text-zinc-300 block">
                  Quais números entram no sorteio?
                </label>
                <div className="grid grid-cols-1 gap-2">
                  {(
                    [
                      {
                        id: "paid",
                        label: `Somente números PAGOS (${paidPoolCount})`,
                      },
                      {
                        id: "marked",
                        label: `Pagos + Reservados (${markedPoolCount})`,
                      },
                      {
                        id: "all",
                        label: `Todos os números de 1 a ${stats.total}`,
                      },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={isSpinning}
                      onClick={() => {
                        setDrawPool(opt.id);
                        setDrawnCandidate(null);
                      }}
                      className={`px-3.5 py-2.5 rounded-xl border text-xs font-bold text-left cursor-pointer ${
                        drawPool === opt.id
                          ? "bg-amber-500/20 border-amber-400 text-amber-200"
                          : "bg-zinc-950 border-zinc-800 text-zinc-300 hover:border-zinc-600"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Roulette Display */}
              <div className="rounded-3xl bg-zinc-950 border-2 border-amber-500/40 py-8 px-4 flex flex-col items-center justify-center gap-2">
                <div className="w-24 h-24 rounded-full bg-amber-400 text-zinc-950 flex items-center justify-center text-4xl font-black tabular-nums shadow-lg">
                  {rouletteDisplay ?? "?"}
                </div>
                {drawnCandidate ? (
                  <div className="space-y-1 pt-2">
                    <p className="text-xs font-bold text-amber-400">
                      Número sorteado!
                    </p>
                    <p className="text-lg font-black text-white">
                      {drawnCandidate.name}
                    </p>
                  </div>
                ) : isSpinning ? (
                  <p className="text-xs font-bold text-zinc-400 pt-2">
                    Sorteando número...
                  </p>
                ) : (
                  <p className="text-xs text-zinc-500 pt-2">
                    Clique em Sortear Agora para gerar o vencedor
                  </p>
                )}
              </div>

              <div className="flex flex-col gap-2">
                {drawnCandidate ? (
                  <>
                    <Button
                      type="button"
                      onClick={handleSaveDrawResult}
                      className="w-full bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-black text-xs rounded-xl py-3 cursor-pointer"
                    >
                      Publicar Resultado Oficial na Cartela
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={handleStartDraw}
                      className="w-full border-zinc-700 bg-zinc-950 hover:bg-zinc-800 text-zinc-200 font-bold text-xs rounded-xl py-2.5 cursor-pointer"
                    >
                      Sortear Novamente
                    </Button>
                  </>
                ) : (
                  <Button
                    type="button"
                    disabled={isSpinning}
                    onClick={handleStartDraw}
                    className="w-full bg-amber-500 hover:bg-amber-400 text-zinc-950 font-black text-sm rounded-xl py-3 gap-2 cursor-pointer"
                  >
                    <Shuffle className="h-4 w-4" />
                    <span>{isSpinning ? "Sorteando..." : "Sortear Agora"}</span>
                  </Button>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* DELETE CONFIRMATION MODAL */}
      <AnimatePresence>
        {confirmDeleteRaffle && isOwner && (
          <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="w-full max-w-sm rounded-2xl bg-zinc-900 border border-red-500/40 p-5 space-y-4 text-white">
              <h4 className="text-base font-black text-red-400">Excluir rifa?</h4>
              <p className="text-xs text-zinc-300 leading-relaxed">
                Deseja excluir permanentemente a rifa{" "}
                <strong>{confirmDeleteRaffle.title}</strong> e todos os números marcados?
              </p>
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setConfirmDeleteRaffle(null)}
                  className="text-zinc-400 hover:text-white text-xs font-bold cursor-pointer"
                >
                  Cancelar
                </Button>
                <Button
                  type="button"
                  disabled={isDeleting}
                  onClick={handleConfirmDelete}
                  className="bg-red-600 hover:bg-red-500 text-white text-xs font-black rounded-xl px-4 cursor-pointer"
                >
                  {isDeleting ? "Excluindo..." : "Excluir"}
                </Button>
              </div>
            </div>
          </div>
        )}
      </AnimatePresence>

      {/* WHATSAPP POSTER EXPORT MODAL */}
      <AnimatePresence>
        {showExportModal && (
          <div className="fixed inset-0 z-[55] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="w-full max-w-2xl max-h-[92vh] flex flex-col rounded-3xl bg-zinc-900 border border-zinc-700 shadow-2xl text-white overflow-hidden my-auto"
            >
              <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-4 shrink-0">
                <div>
                  <h4 className="text-base sm:text-lg font-black">
                    Baixar Imagem para WhatsApp
                  </h4>
                  <p className="text-xs text-zinc-400">
                    Escolha o que deseja mostrar na arte atualizada da rifa
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowExportModal(false)}
                  className="text-zinc-400 hover:text-white p-1.5 rounded-lg cursor-pointer"
                  aria-label="Fechar janela de exportação"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="p-5 space-y-4 overflow-y-auto flex-1">
                {/* Export Mode Picker */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {(
                    [
                      {
                        id: "full",
                        title: "Cartela Completa",
                        desc: "Todos os números marcados e livres",
                      },
                      {
                        id: "available",
                        title: "Só Disponíveis",
                        desc: `${stats.available} número(s) livre(s)`,
                      },
                      {
                        id: "marked",
                        title: "Só Marcados",
                        desc: `${stats.paid + stats.reserved} pago(s)/reservado(s)`,
                      },
                    ] as const
                  ).map((opt) => {
                    const active = exportMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setExportMode(opt.id)}
                        className={`rounded-2xl border p-3 text-left transition-colors cursor-pointer ${
                          active
                            ? "bg-emerald-500/15 border-emerald-400 text-white"
                            : "bg-zinc-950 border-zinc-800 text-zinc-300 hover:border-zinc-600"
                        }`}
                      >
                        <p className="text-xs font-black">{opt.title}</p>
                        <p className="text-[11px] text-zinc-400 mt-0.5">{opt.desc}</p>
                      </button>
                    );
                  })}
                </div>

                {/* Privacy Toggle for buyer names */}
                {exportMode !== "available" && (
                  <label className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={exportShowNames}
                      onChange={(e) => setExportShowNames(e.target.checked)}
                      className="w-4 h-4 accent-emerald-500 rounded cursor-pointer"
                    />
                    <span className="text-xs font-semibold text-zinc-200">
                      Incluir lista com os nomes dos participantes (sem telefones)
                    </span>
                  </label>
                )}

                {/* Live Preview */}
                <div className="rounded-2xl bg-zinc-950 border border-zinc-800 p-3 flex items-center justify-center min-h-[280px]">
                  {isGeneratingPoster ? (
                    <div className="flex flex-col items-center gap-2 py-12 text-zinc-400">
                      <Loader2 className="h-7 w-7 animate-spin text-emerald-400" />
                      <span className="text-xs font-semibold">
                        Gerando imagem em alta qualidade...
                      </span>
                    </div>
                  ) : generatedPoster ? (
                    <img
                      src={generatedPoster.dataUrl}
                      alt={`Prévia da rifa ${activeRaffle.title}`}
                      className="max-h-[420px] w-auto object-contain rounded-xl shadow-lg"
                    />
                  ) : (
                    <p className="text-xs text-zinc-500 py-10">
                      Não foi possível gerar a prévia.
                    </p>
                  )}
                </div>
              </div>

              <div className="border-t border-zinc-800 px-5 py-4 flex flex-wrap items-center justify-end gap-2 shrink-0 bg-zinc-900">
                <Button
                  type="button"
                  variant="outline"
                  disabled={isGeneratingPoster || !generatedPoster}
                  onClick={handleCopyPosterImage}
                  className="rounded-xl border-zinc-700 bg-zinc-950 hover:bg-zinc-800 text-zinc-100 text-xs font-bold px-3.5 py-2.5 gap-1.5 cursor-pointer"
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span>Copiar Imagem</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={isGeneratingPoster || !generatedPoster}
                  onClick={handleSharePosterWhatsApp}
                  className="rounded-xl border-emerald-500/50 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 text-xs font-bold px-3.5 py-2.5 gap-1.5 cursor-pointer"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  <span>Enviar no WhatsApp</span>
                </Button>
                <Button
                  type="button"
                  disabled={isGeneratingPoster || !generatedPoster}
                  onClick={handleDownloadPoster}
                  className="rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-black px-5 py-2.5 gap-1.5 cursor-pointer"
                >
                  <Download className="h-4 w-4" />
                  <span>Baixar Imagem (PNG)</span>
                </Button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* IMAGE LIGHTBOX */}
      <AnimatePresence>
        {lightboxImage && (
          <div
            className="fixed inset-0 z-[60] bg-black/90 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setLightboxImage(null)}
          >
            <div
              className="relative max-w-2xl w-full"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => setLightboxImage(null)}
                className="absolute -top-11 right-0 p-2 rounded-full bg-zinc-900 text-white hover:bg-zinc-800 cursor-pointer"
                aria-label="Fechar imagem"
              >
                <X className="h-5 w-5" />
              </button>
              <img
                src={lightboxImage.url}
                alt={lightboxImage.title}
                className="w-full max-h-[82vh] object-contain rounded-2xl border border-zinc-800 bg-zinc-950"
                referrerPolicy="no-referrer"
              />
            </div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
