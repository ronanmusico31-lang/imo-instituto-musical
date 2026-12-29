import React, { useState, useEffect, useMemo } from "react";
import {
  ArrowLeft,
  BookOpen,
  Calendar,
  CalendarCheck,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Clock,
  DollarSign,
  Edit3,
  ExternalLink,
  Eye,
  FileText,
  Film,
  Globe,
  GraduationCap,
  Headphones,
  Languages,
  Lock,
  MessageCircle,
  Music,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Trash2,
  Unlock,
  User,
  UserCheck,
  Users,
  Video,
  Wallet,
  X,
} from "lucide-react";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { db } from "../lib/firebase";
import { Button } from "./ui/button";
import { toast } from "sonner";
import {
  AttendanceSheetBoard,
  type AttendanceStatus,
  type SchoolClosureEntry,
} from "./AttendanceSheetBoard";
import { DueMonthPicker } from "./DueMonthPicker";
import {
  SCHOOL_DAYS,
  SCHOOL_HOUR_RANGES,
  countWeekdayOccurrencesInMonth,
  getScheduleSlotDocId,
  parseSlotDocId,
} from "../lib/gborgesAccess";
import {
  formatMonthLabel,
  formatShortMonthName,
  getCurrentMonthKey,
  getDefaultNextMonthKey,
  isValidMonthKey,
  resolveEffectiveFirstDueMonth,
  shiftMonthKey,
} from "../lib/billingSchedule";
import {
  encodeSlotStudentEntry,
  hasRecurringStudentInSlotEntries,
  hasRegisteredStudentInSlotEntries,
  isSameSlotStudentTarget,
  parseSlotStudentEntry,
  toggleSlotEntryMakeup,
} from "../lib/scheduleSlotEntries";
import { isEnglishAdminEmail } from "../lib/adminAccess";
import { VirtualStudio, type AppBookletItem } from "./VirtualStudio";

export type EnglishLevel = "A1" | "A2" | "B1";
export type EnglishModality =
  | "Ao Vivo • Particular"
  | "Ao Vivo • Dupla"
  | "Videoaulas Gravadas"
  | "Combo Videoaulas + Ao Vivo";
export type EnglishBillingType = "mensal" | "por_aula" | "pacote";
export type EnglishSlotMode =
  | "disponivel_particular"
  | "disponivel_dupla"
  | "ocupado"
  | "bloqueado";

export interface EnglishLessonItem {
  id: string;
  season: string;
  order: number;
  title: string;
  songTitle: string;
  artistName: string;
  level: EnglishLevel;
  durationMin: number;
  videoUrl: string;
  pdfUrl?: string;
  originalTrackUrl?: string;
  connectedSpeechNotes?: string;
  vocabularyNotes?: string;
  accessType: "free_imo" | "enrolled_only";
  published: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface EnglishStudent {
  id: string;
  name: string;
  email: string;
  phone?: string;
  modality: EnglishModality;
  level: EnglishLevel;
  billingType: EnglishBillingType;
  tuitionValue: number;
  dueDay?: number;
  firstDueMonth?: string;
  status: "Ativo" | "Pausado" | "Encerrado";
  hasRecordedAccess: boolean;
  weeklySlots?: string[];
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface EnglishScheduleSlot {
  id: string;
  day: string;
  hourRange: string;
  slotMode: EnglishSlotMode;
  activity?: string;
  notes?: string;
  studentIds: string[];
  manualBlock?: boolean;
  updatedAt?: string;
}

export interface EnglishPublicSlot {
  id: string;
  day: string;
  hourRange: string;
  availability: "open_private" | "open_pair" | "booked" | "blocked";
  bookedCount: number;
  maxCapacity: number;
  label?: string;
  updatedAt?: string;
}

export interface EnglishBookingRequest {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  phone?: string;
  modality: EnglishModality;
  level: EnglishLevel;
  preferredDay?: string;
  preferredHourRange?: string;
  notes?: string;
  status: "pending" | "approved" | "rejected";
  linkedStudentId?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface EnglishMonthlyPayment {
  id: string;
  monthKey: string;
  studentId: string;
  studentName: string;
  billingType: EnglishBillingType;
  unitValue: number;
  lessonsCount: number;
  expectedAmount: number;
  paidAmount: number;
  dueDay?: number;
  dueMonth?: string;
  status: "pago" | "pendente" | "parcial";
  paymentMethod?: string;
  paidAt?: string;
  notes?: string;
  updatedAt?: string;
}

export interface EnglishSettingsConfig {
  teacherName: string;
  headline: string;
  subtitle: string;
  levelRangeLabel: string;
  targetAudienceLabel: string;
  recordedPriceLabel: string;
  livePrivatePriceLabel: string;
  livePairPriceLabel: string;
  whatsappNumber: string;
  enrollmentNotes: string;
  updatedAt?: string;
  updatedBy?: string;
}

interface EnglishManagerDoc {
  email: string;
  active: boolean;
  name?: string;
  updatedAt?: string;
  updatedBy?: string;
}

interface EnglishMilenneWorkspaceProps {
  currentUser: {
    uid: string;
    email: string;
    name?: string;
    role?: string;
  };
  isAdmin: boolean;
  isExclusiveEnglishAdmin?: boolean;
  onOpenMilennePreview?: () => void;
  onBack: () => void;
}

const DEFAULT_MILENNE_WHATSAPP = "11947394792";

const toBrazilWhatsAppHref = (raw?: string, text?: string): string => {
  const digits = (raw || DEFAULT_MILENNE_WHATSAPP).replace(/\D/g, "");
  if (!digits) return "";
  const withCountry =
    digits.startsWith("55") && digits.length >= 12
      ? digits
      : digits.length <= 11
        ? `55${digits}`
        : digits;
  const msg =
    text ||
    "Olá Teacher Milenne! Vim pela aba de Aulas de Inglês do app IMO e gostaria de saber mais.";
  return `https://wa.me/${withCountry}?text=${encodeURIComponent(msg)}`;
};

const DEFAULT_ENGLISH_SETTINGS: EnglishSettingsConfig = {
  teacherName: "Teacher Milenne",
  headline: "Inglês com Música & Conversação",
  subtitle:
    "Aprenda inglês de forma prática e musical: temporadas curtas com análise de refrões, pronúncia real (Connected Speech) e aulas ao vivo exclusivas com a Teacher Milenne.",
  levelRangeLabel: "Níveis A1 a B1 (Iniciante e Intermediário)",
  targetAudienceLabel: "Músicos, jovens e adultos conectados ao universo IMO",
  recordedPriceLabel: "Consultar valores na matrícula",
  livePrivatePriceLabel: "A combinar na matrícula",
  livePairPriceLabel: "A combinar na matrícula (Duplas)",
  whatsappNumber: DEFAULT_MILENNE_WHATSAPP,
  enrollmentNotes:
    "Valores e matrículas são combinados manualmente na aba de Inglês após sua solicitação.",
};

const LEVEL_OPTIONS: Array<{ value: EnglishLevel; label: string }> = [
  { value: "A1", label: "A1 • Iniciante" },
  { value: "A2", label: "A2 • Básico" },
  { value: "B1", label: "B1 • Intermediário" },
];

const MODALITY_OPTIONS: EnglishModality[] = [
  "Ao Vivo • Particular",
  "Ao Vivo • Dupla",
  "Videoaulas Gravadas",
  "Combo Videoaulas + Ao Vivo",
];

const PAYMENT_METHODS = ["Pix", "Cartão", "Dinheiro", "Transferência", "Outro"];

const formatBRL = (value: number) =>
  new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(Number.isFinite(value) ? value : 0);

const sanitizeHttpUrl = (raw?: string): string => {
  const trimmed = (raw || "").trim();
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed.slice(0, 600);
  if (trimmed.includes(".")) return `https://${trimmed}`.slice(0, 600);
  return "";
};

const resolveEmbedMedia = (
  rawUrl?: string
): { kind: "iframe" | "video" | "link"; src: string } | null => {
  const clean = sanitizeHttpUrl(rawUrl);
  if (!clean) return null;

  try {
    const u = new URL(clean);
    const host = u.hostname.toLowerCase();

    if (host.includes("youtube.com") || host.includes("youtu.be")) {
      let videoId = "";
      if (host.includes("youtu.be")) {
        videoId = u.pathname.replace(/^\/+/, "").split("/")[0];
      } else if (u.pathname.includes("/shorts/")) {
        videoId = u.pathname.split("/shorts/")[1]?.split("/")[0] || "";
      } else if (u.pathname.includes("/embed/")) {
        videoId = u.pathname.split("/embed/")[1]?.split("/")[0] || "";
      } else {
        videoId = u.searchParams.get("v") || "";
      }
      if (videoId) {
        return {
          kind: "iframe",
          src: `https://www.youtube.com/embed/${videoId}?rel=0`,
        };
      }
    }

    if (host.includes("vimeo.com")) {
      const match = u.pathname.match(/\/([0-9]+)/);
      if (match?.[1]) {
        return {
          kind: "iframe",
          src: `https://player.vimeo.com/video/${match[1]}`,
        };
      }
    }

    if (host.includes("drive.google.com")) {
      const fileMatch = u.pathname.match(/\/file\/d\/([^/]+)/);
      const fileId = fileMatch?.[1] || u.searchParams.get("id");
      if (fileId) {
        return {
          kind: "iframe",
          src: `https://drive.google.com/file/d/${fileId}/preview`,
        };
      }
    }

    if (/\.(mp4|webm|ogg|mov)(\?.*)?$/i.test(clean)) {
      return { kind: "video", src: clean };
    }

    return { kind: "link", src: clean };
  } catch {
    return { kind: "link", src: clean };
  }
};

const resolvePdfPreviewUrl = (rawUrl?: string): string => {
  const clean = sanitizeHttpUrl(rawUrl);
  if (!clean) return "";
  if (clean.includes("drive.google.com")) {
    const fileMatch = clean.match(/\/file\/d\/([^/]+)/);
    if (fileMatch?.[1]) {
      return `https://drive.google.com/file/d/${fileMatch[1]}/preview`;
    }
  }
  return clean;
};

const buildPublicSlotFromSchedule = (
  day: string,
  hourRange: string,
  slotData: {
    slotMode: EnglishSlotMode;
    studentIds: string[];
    activity?: string;
    manualBlock?: boolean;
  }
): EnglishPublicSlot | null => {
  const id = getScheduleSlotDocId(day, hourRange);
  const bookedCount = slotData.studentIds.length;

  if (slotData.slotMode === "bloqueado" || slotData.manualBlock) {
    return {
      id,
      day,
      hourRange,
      availability: "blocked",
      bookedCount,
      maxCapacity: 0,
      label: "Indisponível",
      updatedAt: new Date().toISOString(),
    };
  }

  if (slotData.slotMode === "disponivel_dupla") {
    const maxCapacity = 2;
    const isFull = bookedCount >= maxCapacity;
    return {
      id,
      day,
      hourRange,
      availability: isFull ? "booked" : "open_pair",
      bookedCount,
      maxCapacity,
      label: isFull
        ? "Dupla Preenchida"
        : bookedCount === 1
          ? "Dupla • 1 vaga livre"
          : "Disponível • Dupla",
      updatedAt: new Date().toISOString(),
    };
  }

  if (slotData.slotMode === "ocupado" || bookedCount > 0) {
    return {
      id,
      day,
      hourRange,
      availability: "booked",
      bookedCount: Math.max(1, bookedCount),
      maxCapacity: 1,
      label: "Horário Ocupado",
      updatedAt: new Date().toISOString(),
    };
  }

  if (slotData.slotMode === "disponivel_particular") {
    return {
      id,
      day,
      hourRange,
      availability: "open_private",
      bookedCount: 0,
      maxCapacity: 1,
      label: "Disponível • Particular",
      updatedAt: new Date().toISOString(),
    };
  }

  return null;
};

export function EnglishMilenneWorkspace({
  currentUser,
  isAdmin,
  isExclusiveEnglishAdmin = false,
  onOpenMilennePreview,
  onBack,
}: EnglishMilenneWorkspaceProps) {
  const normalizedUserEmail = (currentUser.email || "").toLowerCase().trim();
  const isEnglishOnlyAdmin =
    isExclusiveEnglishAdmin || isEnglishAdminEmail(normalizedUserEmail);

  // Check if current logged-in user is explicitly authorized as Teacher Milenne manager
  const [managerAuthDoc, setManagerAuthDoc] = useState<EnglishManagerDoc | null>(null);
  const [allManagers, setAllManagers] = useState<EnglishManagerDoc[]>([]);

  useEffect(() => {
    if (!normalizedUserEmail || isEnglishOnlyAdmin) {
      setManagerAuthDoc(null);
      return;
    }
    const unsub = onSnapshot(
      doc(db, "english_managers", normalizedUserEmail),
      (snap) => {
        if (snap.exists()) {
          setManagerAuthDoc(snap.data() as EnglishManagerDoc);
        } else {
          setManagerAuthDoc(null);
        }
      },
      () => {
        setManagerAuthDoc(null);
      }
    );
    return () => unsub();
  }, [normalizedUserEmail, isEnglishOnlyAdmin]);

  useEffect(() => {
    if (!isAdmin) {
      setAllManagers([]);
      return;
    }
    const unsub = onSnapshot(
      collection(db, "english_managers"),
      (snapshot) => {
        const list: EnglishManagerDoc[] = [];
        snapshot.forEach((d) => {
          list.push(d.data() as EnglishManagerDoc);
        });
        setAllManagers(list.sort((a, b) => a.email.localeCompare(b.email)));
      },
      () => {
        setAllManagers([]);
      }
    );
    return () => unsub();
  }, [isAdmin]);

  const isEnglishManager =
    isAdmin ||
    isEnglishOnlyAdmin ||
    Boolean(managerAuthDoc && managerAuthDoc.active === true);

  // Audience mode toggle (managers can switch between Manager console & Student preview)
  const [workspaceMode, setWorkspaceMode] = useState<"student" | "manager">("student");
  const [hasInitializedMode, setHasInitializedMode] = useState(false);

  useEffect(() => {
    if (!hasInitializedMode && isEnglishManager) {
      setWorkspaceMode("manager");
      setHasInitializedMode(true);
    } else if (!isEnglishManager && workspaceMode === "manager") {
      setWorkspaceMode("student");
    }
  }, [isEnglishManager, hasInitializedMode, workspaceMode]);

  const effectiveManagerView = isEnglishManager && workspaceMode === "manager";

  // Navigation sub-tabs
  const [studentTrackTab, setStudentTrackTab] = useState<"recorded" | "live">(
    "recorded"
  );
  const [managerTab, setManagerTab] = useState<
    "lessons" | "schedule" | "students" | "attendance" | "studio"
  >("schedule");
  const [studentsSubView, setStudentsSubView] = useState<"registry" | "payments">(
    "registry"
  );

  // Isolated Live Online Studio state for English students
  const [englishReceivedRoomId, setEnglishReceivedRoomId] = useState<string | null>(
    () => sessionStorage.getItem("imo_english_received_room_id")
  );
  const [isEnglishLiveActive, setIsEnglishLiveActive] = useState(false);
  const [englishLiveRoomData, setEnglishLiveRoomData] = useState<any>(null);
  const [showStudentEnglishStudio, setShowStudentEnglishStudio] = useState<boolean>(
    () => Boolean(sessionStorage.getItem("imo_english_received_room_id"))
  );

  // Shared Firestore State
  const [settings, setSettings] = useState<EnglishSettingsConfig>(
    DEFAULT_ENGLISH_SETTINGS
  );
  const [lessons, setLessons] = useState<EnglishLessonItem[]>([]);
  const [publicSlotsMap, setPublicSlotsMap] = useState<
    Record<string, EnglishPublicSlot>
  >({});

  // Student-scoped state (own enrollment + own booking requests only)
  const [myEnglishStudents, setMyEnglishStudents] = useState<EnglishStudent[]>([]);
  const [myRequests, setMyRequests] = useState<EnglishBookingRequest[]>([]);

  // Manager-scoped state
  const [students, setStudents] = useState<EnglishStudent[]>([]);
  const [schedulesMap, setSchedulesMap] = useState<
    Record<string, EnglishScheduleSlot>
  >({});
  const [allRequests, setAllRequests] = useState<EnglishBookingRequest[]>([]);
  const [paymentsMap, setPaymentsMap] = useState<
    Record<string, EnglishMonthlyPayment>
  >({});
  const [attendanceMap, setAttendanceMap] = useState<
    Record<string, Record<string, string>>
  >({});
  const [closuresMap, setClosuresMap] = useState<
    Record<string, SchoolClosureEntry>
  >({});

  // Filters & search
  const [selectedSeason, setSelectedSeason] = useState<string>("Todas");
  const [selectedLevelFilter, setSelectedLevelFilter] = useState<string>("Todos");
  const [lessonSearch, setLessonSearch] = useState("");
  const [studentSearch, setStudentSearch] = useState("");
  const [selectedCompetenceMonth, setSelectedCompetenceMonth] = useState<string>(
    getCurrentMonthKey
  );

  // Interactive Modals (Student)
  const [playingLesson, setPlayingLesson] = useState<EnglishLessonItem | null>(
    null
  );
  const [viewingPdfLesson, setViewingPdfLesson] =
    useState<EnglishLessonItem | null>(null);
  const [bookingModalOpen, setBookingModalOpen] = useState(false);
  const [bookingForm, setBookingForm] = useState<{
    modality: EnglishModality;
    level: EnglishLevel;
    preferredDay: string;
    preferredHourRange: string;
    phone: string;
    notes: string;
  }>({
    modality: "Ao Vivo • Particular",
    level: "A1",
    preferredDay: "",
    preferredHourRange: "",
    phone: "",
    notes: "",
  });
  const [isSubmittingBooking, setIsSubmittingBooking] = useState(false);

  // Interactive Modals (Manager)
  const [lessonModalOpen, setLessonModalOpen] = useState(false);
  const [editingLesson, setEditingLesson] = useState<EnglishLessonItem | null>(
    null
  );
  const [lessonForm, setLessonForm] = useState({
    season: "Temporada 1 • Inglês com Música",
    order: "1",
    title: "",
    songTitle: "",
    artistName: "",
    level: "A1" as EnglishLevel,
    durationMin: "10",
    videoUrl: "",
    pdfUrl: "",
    originalTrackUrl: "",
    connectedSpeechNotes: "",
    vocabularyNotes: "",
    accessType: "enrolled_only" as "free_imo" | "enrolled_only",
    published: true,
  });
  const [isSavingLesson, setIsSavingLesson] = useState(false);

  const [studentModalOpen, setStudentModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<EnglishStudent | null>(null);
  const [linkingRequestId, setLinkingRequestId] = useState<string | null>(null);
  const [studentForm, setStudentForm] = useState({
    name: "",
    email: "",
    phone: "",
    modality: "Ao Vivo • Particular" as EnglishModality,
    level: "A1" as EnglishLevel,
    billingType: "mensal" as EnglishBillingType,
    tuitionValue: "180",
    dueDay: "10",
    firstDueMonth: getDefaultNextMonthKey(),
    status: "Ativo" as "Ativo" | "Pausado" | "Encerrado",
    hasRecordedAccess: true,
    notes: "",
    weeklySlots: [] as string[],
  });
  const [slotPickerDay, setSlotPickerDay] = useState<string>("Segunda");
  const [slotPickerHour, setSlotPickerHour] = useState<string>("18:00 - 19:00");
  const [isSavingStudent, setIsSavingStudent] = useState(false);

  const [activeSlotModal, setActiveSlotModal] = useState<{
    day: string;
    hourRange: string;
  } | null>(null);
  const [slotSlotMode, setSlotSlotMode] =
    useState<EnglishSlotMode>("disponivel_particular");
  const [slotStudentIds, setSlotStudentIds] = useState<string[]>([]);
  const [slotActivity, setSlotActivity] = useState("");
  const [slotNotes, setSlotNotes] = useState("");
  const [selectedStudentToAdd, setSelectedStudentToAdd] = useState("");
  const [customStudentName, setCustomStudentName] = useState("");
  const [markNewAsMakeup, setMarkNewAsMakeup] = useState(false);
  const [isSavingSlot, setIsSavingSlot] = useState(false);

  const [paymentModalStudent, setPaymentModalStudent] = useState<{
    student: EnglishStudent;
    lessonsCount: number;
    expectedAmount: number;
  } | null>(null);
  const [paymentPaidAmount, setPaymentPaidAmount] = useState("");
  const [paymentStatus, setPaymentStatus] = useState<
    "pago" | "pendente" | "parcial"
  >("pago");
  const [paymentMethod, setPaymentMethod] = useState("Pix");
  const [paymentNotes, setPaymentNotes] = useState("");
  const [isSavingPayment, setIsSavingPayment] = useState(false);

  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [settingsForm, setSettingsForm] = useState<EnglishSettingsConfig>(
    DEFAULT_ENGLISH_SETTINGS
  );
  const [newManagerEmail, setNewManagerEmail] = useState("");
  const [newManagerName, setNewManagerName] = useState("Teacher Milenne");
  const [isSavingSettings, setIsSavingSettings] = useState(false);

  // 1. Public-to-IMO Listeners (Settings, Lessons catalog, Sanitized public schedule slots)
  useEffect(() => {
    const unsubSettings = onSnapshot(
      doc(db, "english_settings", "config"),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as Partial<EnglishSettingsConfig>;
          const savedDigits = (data.whatsappNumber || "").replace(/\D/g, "");
          setSettings({
            ...DEFAULT_ENGLISH_SETTINGS,
            ...data,
            whatsappNumber:
              savedDigits.length >= 10
                ? savedDigits
                : DEFAULT_MILENNE_WHATSAPP,
          });
        } else {
          setSettings(DEFAULT_ENGLISH_SETTINGS);
        }
      },
      (err) => console.warn("Erro ao carregar configurações de Inglês:", err)
    );

    const unsubLessons = onSnapshot(
      collection(db, "english_lessons"),
      (snapshot) => {
        const list: EnglishLessonItem[] = [];
        snapshot.forEach((docSnap) => {
          list.push({ id: docSnap.id, ...(docSnap.data() as Omit<EnglishLessonItem, "id">) });
        });
        list.sort((a, b) => {
          const sCmp = (a.season || "").localeCompare(b.season || "");
          if (sCmp !== 0) return sCmp;
          return (Number(a.order) || 0) - (Number(b.order) || 0);
        });
        setLessons(list);
      },
      (err) => console.warn("Erro ao carregar aulas de Inglês:", err)
    );

    const unsubPublicSlots = onSnapshot(
      collection(db, "english_public_slots"),
      (snapshot) => {
        const map: Record<string, EnglishPublicSlot> = {};
        snapshot.forEach((docSnap) => {
          map[docSnap.id] = {
            id: docSnap.id,
            ...(docSnap.data() as Omit<EnglishPublicSlot, "id">),
          };
        });
        setPublicSlotsMap(map);
      },
      (err) => console.warn("Erro ao carregar disponibilidade pública:", err)
    );

    return () => {
      unsubSettings();
      unsubLessons();
      unsubPublicSlots();
    };
  }, []);

  // 2. Student-Scoped Listeners (Own enrollment by email + own booking requests by UID)
  useEffect(() => {
    if (!normalizedUserEmail || !currentUser.uid) return;

    const qMyStudent = query(
      collection(db, "english_students"),
      where("email", "==", normalizedUserEmail)
    );
    const unsubMyStudent = onSnapshot(
      qMyStudent,
      (snapshot) => {
        const list: EnglishStudent[] = [];
        snapshot.forEach((docSnap) => {
          list.push({
            id: docSnap.id,
            ...(docSnap.data() as Omit<EnglishStudent, "id">),
          });
        });
        setMyEnglishStudents(list);
      },
      (err) => console.warn("Erro ao consultar matrícula de Inglês do aluno:", err)
    );

    const qMyRequests = query(
      collection(db, "english_booking_requests"),
      where("userId", "==", currentUser.uid)
    );
    const unsubMyRequests = onSnapshot(
      qMyRequests,
      (snapshot) => {
        const list: EnglishBookingRequest[] = [];
        snapshot.forEach((docSnap) => {
          list.push({
            id: docSnap.id,
            ...(docSnap.data() as Omit<EnglishBookingRequest, "id">),
          });
        });
        list.sort((a, b) =>
          (b.createdAt || "").localeCompare(a.createdAt || "")
        );
        setMyRequests(list);
      },
      (err) => console.warn("Erro ao consultar solicitações de Inglês:", err)
    );

    return () => {
      unsubMyStudent();
      unsubMyRequests();
    };
  }, [normalizedUserEmail, currentUser.uid]);

  // 3. Manager-Only Listeners (PII, Schedule, Payments, Attendance, Closures, All Requests)
  useEffect(() => {
    if (!isEnglishManager) {
      setStudents([]);
      setSchedulesMap({});
      setAllRequests([]);
      setPaymentsMap({});
      setAttendanceMap({});
      setClosuresMap({});
      return;
    }

    const unsubStudents = onSnapshot(
      collection(db, "english_students"),
      (snapshot) => {
        const list: EnglishStudent[] = [];
        snapshot.forEach((docSnap) => {
          list.push({
            id: docSnap.id,
            ...(docSnap.data() as Omit<EnglishStudent, "id">),
          });
        });
        list.sort((a, b) => (a.name || "").localeCompare(b.name || ""));
        setStudents(list);
      },
      (err) => console.warn("Erro ao carregar alunos de Inglês:", err)
    );

    const unsubSchedules = onSnapshot(
      collection(db, "english_schedules"),
      (snapshot) => {
        const map: Record<string, EnglishScheduleSlot> = {};
        snapshot.forEach((docSnap) => {
          map[docSnap.id] = {
            id: docSnap.id,
            ...(docSnap.data() as Omit<EnglishScheduleSlot, "id">),
          };
        });
        setSchedulesMap(map);
      },
      (err) => console.warn("Erro ao carregar grade da Teacher Milenne:", err)
    );

    const unsubRequests = onSnapshot(
      collection(db, "english_booking_requests"),
      (snapshot) => {
        const list: EnglishBookingRequest[] = [];
        snapshot.forEach((docSnap) => {
          list.push({
            id: docSnap.id,
            ...(docSnap.data() as Omit<EnglishBookingRequest, "id">),
          });
        });
        list.sort((a, b) =>
          (b.createdAt || "").localeCompare(a.createdAt || "")
        );
        setAllRequests(list);
      },
      (err) => console.warn("Erro ao carregar fila de solicitações:", err)
    );

    const unsubPayments = onSnapshot(
      collection(db, "english_payments"),
      (snapshot) => {
        const map: Record<string, EnglishMonthlyPayment> = {};
        snapshot.forEach((docSnap) => {
          map[docSnap.id] = {
            id: docSnap.id,
            ...(docSnap.data() as Omit<EnglishMonthlyPayment, "id">),
          };
        });
        setPaymentsMap(map);
      },
      (err) => console.warn("Erro ao carregar pagamentos de Inglês:", err)
    );

    const unsubAttendance = onSnapshot(
      collection(db, "english_attendance"),
      (snapshot) => {
        const map: Record<string, Record<string, string>> = {};
        snapshot.forEach((docSnap) => {
          const data = docSnap.data();
          if (data?.records && typeof data.records === "object") {
            map[docSnap.id] = data.records as Record<string, string>;
          }
        });
        setAttendanceMap(map);
      },
      (err) => console.warn("Erro ao carregar presença de Inglês:", err)
    );

    const unsubClosures = onSnapshot(
      collection(db, "english_closures"),
      (snapshot) => {
        const map: Record<string, SchoolClosureEntry> = {};
        snapshot.forEach((docSnap) => {
          const data = docSnap.data() as SchoolClosureEntry;
          map[docSnap.id] = {
            id: data.id || docSnap.id,
            dateStr: data.dateStr || docSnap.id,
            reason: data.reason || "Feriado / Recesso",
          };
        });
        setClosuresMap(map);
      },
      (err) => console.warn("Erro ao carregar feriados de Inglês:", err)
    );

    return () => {
      unsubStudents();
      unsubSchedules();
      unsubRequests();
      unsubPayments();
      unsubAttendance();
      unsubClosures();
    };
  }, [isEnglishManager]);

  // 4. Student Live Online Classroom Listener (strictly isolated to `english_live_rooms`)
  useEffect(() => {
    if (effectiveManagerView) {
      setIsEnglishLiveActive(false);
      setEnglishLiveRoomData(null);
      return;
    }

    const qRooms = query(
      collection(db, "english_live_rooms"),
      where("active", "==", true)
    );
    const unsub = onSnapshot(
      qRooms,
      (snapshot) => {
        let live = false;
        let data: any = null;
        const storedRoomId = sessionStorage.getItem("imo_english_received_room_id");

        snapshot.forEach((docSnap) => {
          const room = docSnap.data();
          if (room.active) {
            const invited = Array.isArray(room.invitedStudents)
              ? room.invitedStudents
              : [];
            const isExplicitlyInvited = invited.some((inv: string) => {
              if (!inv) return false;
              const cleanInv = String(inv).toLowerCase().trim();
              const cleanUid = (currentUser.uid || "").toLowerCase().trim();
              return cleanInv === normalizedUserEmail || cleanInv === cleanUid;
            });
            const isThisRoom =
              Boolean(storedRoomId) &&
              (room.roomId === storedRoomId || docSnap.id === storedRoomId);
            const startedAt = room.startedAt?.toDate
              ? room.startedAt.toDate()
              : room.startedAt
                ? new Date(room.startedAt)
                : null;
            const isRecent = startedAt
              ? Date.now() - startedAt.getTime() < 4 * 60 * 60 * 1000
              : true;

            if ((isExplicitlyInvited || isThisRoom) && isRecent) {
              live = true;
              data = room;
            }
          }
        });

        setIsEnglishLiveActive(live);
        setEnglishLiveRoomData(data);
        if (!live && storedRoomId) {
          sessionStorage.removeItem("imo_english_received_room_id");
          setEnglishReceivedRoomId(null);
        }
      },
      (err) => console.warn("Erro ao consultar sala ao vivo de inglês:", err)
    );
    return () => unsub();
  }, [effectiveManagerView, normalizedUserEmail, currentUser.uid, englishReceivedRoomId]);

  const englishBooklets = useMemo<AppBookletItem[]>(
    () =>
      lessons
        .filter((l) => Boolean(sanitizeHttpUrl(l.pdfUrl)))
        .map((l) => ({
          id: l.id,
          title: l.title,
          category: `${l.season} (${l.level})`,
          description: `${l.songTitle} — ${l.artistName}`,
          pdfUrl: resolvePdfPreviewUrl(l.pdfUrl),
        })),
    [lessons]
  );

  const englishStudioStudents = useMemo(
    () =>
      students
        .filter((s) => s.status !== "Encerrado")
        .map((s) => ({
          id: s.id,
          name: s.name,
          email: s.email,
          phone: s.phone || "",
          instrument: `${s.level} • ${s.modality}`,
        })),
    [students]
  );

  const activeMyStudent = useMemo(
    () =>
      myEnglishStudents.find((s) => s.status === "Ativo") ||
      myEnglishStudents[0] ||
      null,
    [myEnglishStudents]
  );

  const hasRecordedUnlock =
    isEnglishManager ||
    Boolean(
      activeMyStudent &&
        activeMyStudent.status === "Ativo" &&
        activeMyStudent.hasRecordedAccess !== false
    );

  const visibleLessons = useMemo(() => {
    const q = lessonSearch.trim().toLowerCase();
    return lessons.filter((l) => {
      if (!effectiveManagerView && !l.published) return false;
      if (selectedSeason !== "Todas" && l.season !== selectedSeason) return false;
      if (selectedLevelFilter !== "Todos" && l.level !== selectedLevelFilter)
        return false;
      if (!q) return true;
      return (
        l.title.toLowerCase().includes(q) ||
        l.songTitle.toLowerCase().includes(q) ||
        l.artistName.toLowerCase().includes(q) ||
        l.season.toLowerCase().includes(q)
      );
    });
  }, [
    lessons,
    effectiveManagerView,
    selectedSeason,
    selectedLevelFilter,
    lessonSearch,
  ]);

  const seasonsList = useMemo(() => {
    const set = new Set<string>();
    lessons.forEach((l) => {
      if ((effectiveManagerView || l.published) && l.season) {
        set.add(l.season);
      }
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [lessons, effectiveManagerView]);

  const studentsById = useMemo(() => {
    const map: Record<string, EnglishStudent> = {};
    students.forEach((s) => {
      map[s.id] = s;
    });
    return map;
  }, [students]);

  const pendingRequests = useMemo(
    () => allRequests.filter((r) => r.status === "pending"),
    [allRequests]
  );

  // Save/Clear English schedule slot AND sanitized public availability projection
  // NOTE: Completely isolated from prof. Ronan's IMO/Gborges/Mellodias/Insanos locks.
  const writeEnglishScheduleSlot = async (
    day: string,
    hourRange: string,
    payload: {
      slotMode: EnglishSlotMode;
      studentIds: string[];
      activity?: string;
      notes?: string;
      manualBlock?: boolean;
    } | null
  ) => {
    const slotId = getScheduleSlotDocId(day, hourRange);
    if (!payload) {
      await Promise.all([
        deleteDoc(doc(db, "english_schedules", slotId)),
        deleteDoc(doc(db, "english_public_slots", slotId)),
      ]);
      return;
    }

    const fullDoc: EnglishScheduleSlot = {
      id: slotId,
      day,
      hourRange,
      slotMode: payload.slotMode,
      activity: (payload.activity || "").trim().slice(0, 120),
      notes: (payload.notes || "").trim().slice(0, 1000),
      studentIds: payload.studentIds,
      manualBlock: Boolean(payload.manualBlock || payload.slotMode === "bloqueado"),
      updatedAt: new Date().toISOString(),
    };

    const publicDoc = buildPublicSlotFromSchedule(day, hourRange, {
      slotMode: fullDoc.slotMode,
      studentIds: fullDoc.studentIds,
      activity: fullDoc.activity,
      manualBlock: fullDoc.manualBlock,
    });

    await setDoc(doc(db, "english_schedules", slotId), fullDoc);
    if (publicDoc) {
      await setDoc(doc(db, "english_public_slots", slotId), publicDoc);
    } else {
      await deleteDoc(doc(db, "english_public_slots", slotId));
    }
  };

  // Student booking request submission
  const handleOpenBookingModal = (preset?: {
    day?: string;
    hourRange?: string;
    modality?: EnglishModality;
  }) => {
    setBookingForm({
      modality: preset?.modality || "Ao Vivo • Particular",
      level: activeMyStudent?.level || "A1",
      preferredDay: preset?.day || "",
      preferredHourRange: preset?.hourRange || "",
      phone: activeMyStudent?.phone || "",
      notes: "",
    });
    setBookingModalOpen(true);
  };

  const handleSubmitBookingRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser.uid || !normalizedUserEmail) return;
    setIsSubmittingBooking(true);
    try {
      const reqId = `req_${currentUser.uid}_${Date.now()}`;
      const payload: EnglishBookingRequest = {
        id: reqId,
        userId: currentUser.uid,
        userName: (currentUser.name || normalizedUserEmail).slice(0, 150),
        userEmail: normalizedUserEmail.slice(0, 200),
        phone: bookingForm.phone.trim().slice(0, 40),
        modality: bookingForm.modality,
        level: bookingForm.level,
        preferredDay: bookingForm.preferredDay.slice(0, 20),
        preferredHourRange: bookingForm.preferredHourRange.slice(0, 30),
        notes: bookingForm.notes.trim().slice(0, 800),
        status: "pending",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      await setDoc(doc(db, "english_booking_requests", reqId), payload);
      toast.success(
        "Solicitação enviada para a Teacher Milenne! Assim que confirmada, seu acesso/horário aparece aqui."
      );
      setBookingModalOpen(false);
    } catch (err) {
      console.error("Erro ao enviar solicitação de aula de inglês:", err);
      toast.error("Não foi possível enviar a solicitação. Tente novamente.");
    } finally {
      setIsSubmittingBooking(false);
    }
  };

  const handleCancelMyRequest = async (reqId: string) => {
    try {
      await deleteDoc(doc(db, "english_booking_requests", reqId));
      toast.success("Solicitação cancelada.");
    } catch {
      toast.error("Erro ao cancelar solicitação.");
    }
  };

  // Manager: Video lesson CRUD
  const openCreateLessonModal = () => {
    setEditingLesson(null);
    setLessonForm({
      season:
        selectedSeason !== "Todas"
          ? selectedSeason
          : "Temporada 1 • Inglês com Música",
      order: String(lessons.length + 1),
      title: "",
      songTitle: "",
      artistName: "",
      level: "A1",
      durationMin: "10",
      videoUrl: "",
      pdfUrl: "",
      originalTrackUrl: "",
      connectedSpeechNotes: "",
      vocabularyNotes: "",
      accessType: "enrolled_only",
      published: true,
    });
    setLessonModalOpen(true);
  };

  const openEditLessonModal = (lesson: EnglishLessonItem) => {
    setEditingLesson(lesson);
    setLessonForm({
      season: lesson.season || "Temporada 1 • Inglês com Música",
      order: String(lesson.order || 1),
      title: lesson.title || "",
      songTitle: lesson.songTitle || "",
      artistName: lesson.artistName || "",
      level: lesson.level || "A1",
      durationMin: String(lesson.durationMin || 10),
      videoUrl: lesson.videoUrl || "",
      pdfUrl: lesson.pdfUrl || "",
      originalTrackUrl: lesson.originalTrackUrl || "",
      connectedSpeechNotes: lesson.connectedSpeechNotes || "",
      vocabularyNotes: lesson.vocabularyNotes || "",
      accessType: lesson.accessType || "enrolled_only",
      published: lesson.published !== false,
    });
    setLessonModalOpen(true);
  };

  const handleSaveLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = lessonForm.title.trim();
    const songTitle = lessonForm.songTitle.trim();
    const videoUrl = sanitizeHttpUrl(lessonForm.videoUrl);
    if (!title || !songTitle || !videoUrl) {
      toast.error("Informe Título da Aula, Música e Link da Videoaula (https://...).");
      return;
    }

    setIsSavingLesson(true);
    try {
      const lessonId = editingLesson?.id || `eng_lesson_${Date.now()}`;
      const payload: EnglishLessonItem = {
        id: lessonId,
        season:
          lessonForm.season.trim().slice(0, 120) ||
          "Temporada 1 • Inglês com Música",
        order: Math.max(1, Number(lessonForm.order) || 1),
        title: title.slice(0, 160),
        songTitle: songTitle.slice(0, 160),
        artistName: lessonForm.artistName.trim().slice(0, 120) || "Artista",
        level: lessonForm.level,
        durationMin: Math.max(1, Math.min(180, Number(lessonForm.durationMin) || 10)),
        videoUrl,
        pdfUrl: sanitizeHttpUrl(lessonForm.pdfUrl),
        originalTrackUrl: sanitizeHttpUrl(lessonForm.originalTrackUrl),
        connectedSpeechNotes: lessonForm.connectedSpeechNotes.trim().slice(0, 800),
        vocabularyNotes: lessonForm.vocabularyNotes.trim().slice(0, 800),
        accessType: lessonForm.accessType,
        published: lessonForm.published,
        createdAt: editingLesson?.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      await setDoc(doc(db, "english_lessons", lessonId), payload);
      toast.success(
        editingLesson
          ? "Videoaula atualizada!"
          : "Videoaula adicionada à Trilha 1!"
      );
      setLessonModalOpen(false);
    } catch (err) {
      console.error("Erro ao salvar videoaula:", err);
      toast.error("Erro ao salvar videoaula.");
    } finally {
      setIsSavingLesson(false);
    }
  };

  const handleDeleteLesson = async (lesson: EnglishLessonItem) => {
    try {
      await deleteDoc(doc(db, "english_lessons", lesson.id));
      toast.success(`Aula "${lesson.title}" removida.`);
    } catch {
      toast.error("Erro ao excluir videoaula.");
    }
  };

  // Manager: Student CRUD + Weekly Slot Sync
  const openCreateStudentModal = (fromRequest?: EnglishBookingRequest) => {
    setEditingStudent(null);
    setLinkingRequestId(fromRequest?.id || null);
    const initialSlots: string[] = [];
    if (fromRequest?.preferredDay && fromRequest?.preferredHourRange) {
      initialSlots.push(
        getScheduleSlotDocId(
          fromRequest.preferredDay,
          fromRequest.preferredHourRange
        )
      );
    }
    setStudentForm({
      name: fromRequest?.userName || "",
      email: (fromRequest?.userEmail || "").toLowerCase().trim(),
      phone: fromRequest?.phone || "",
      modality: fromRequest?.modality || "Ao Vivo • Particular",
      level: fromRequest?.level || "A1",
      billingType: "mensal",
      tuitionValue:
        fromRequest?.modality === "Ao Vivo • Dupla"
          ? "120"
          : fromRequest?.modality === "Videoaulas Gravadas"
            ? "69"
            : "180",
      dueDay: "10",
      firstDueMonth: getDefaultNextMonthKey(),
      status: "Ativo",
      hasRecordedAccess: true,
      notes: fromRequest?.notes || "",
      weeklySlots: initialSlots,
    });
    setStudentModalOpen(true);
  };

  const openEditStudentModal = (student: EnglishStudent) => {
    setEditingStudent(student);
    setLinkingRequestId(null);
    setStudentForm({
      name: student.name || "",
      email: (student.email || "").toLowerCase().trim(),
      phone: student.phone || "",
      modality: student.modality || "Ao Vivo • Particular",
      level: student.level || "A1",
      billingType: student.billingType || "mensal",
      tuitionValue: String(student.tuitionValue ?? 0),
      dueDay: String(student.dueDay ?? 10),
      firstDueMonth: isValidMonthKey(student.firstDueMonth)
        ? student.firstDueMonth
        : getDefaultNextMonthKey(),
      status: student.status || "Ativo",
      hasRecordedAccess: student.hasRecordedAccess !== false,
      notes: student.notes || "",
      weeklySlots: Array.isArray(student.weeklySlots)
        ? student.weeklySlots
        : [],
    });
    setStudentModalOpen(true);
  };

  const syncStudentWithScheduleSlots = async (
    studentId: string,
    targetSlots: string[],
    previousSlots: string[],
    modality: EnglishModality
  ) => {
    const added = targetSlots.filter((s) => !previousSlots.includes(s));
    const removed = previousSlots.filter((s) => !targetSlots.includes(s));

    for (const slotId of added) {
      const parsed = parseSlotDocId(slotId);
      if (!parsed) continue;
      const existing = schedulesMap[slotId];
      const prevIds = existing?.studentIds || [];
      const nextIds = hasRegisteredStudentInSlotEntries(prevIds, studentId)
        ? prevIds
        : [...prevIds, studentId];
      const nextMode: EnglishSlotMode =
        modality === "Ao Vivo • Dupla" && nextIds.length < 2
          ? "disponivel_dupla"
          : "ocupado";
      await writeEnglishScheduleSlot(parsed.day, parsed.hourRange, {
        slotMode: nextMode,
        studentIds: nextIds,
        activity: existing?.activity || modality,
        notes: existing?.notes || "",
        manualBlock: false,
      });
    }

    for (const slotId of removed) {
      const parsed = parseSlotDocId(slotId);
      if (!parsed) continue;
      const existing = schedulesMap[slotId];
      if (!existing) continue;
      const nextIds = (existing.studentIds || []).filter((entry) => {
        const p = parseSlotStudentEntry(entry);
        return p.isCustom || p.baseId !== studentId;
      });
      if (nextIds.length === 0 && !existing.notes && !existing.manualBlock) {
        await writeEnglishScheduleSlot(parsed.day, parsed.hourRange, null);
      } else {
        const nextMode: EnglishSlotMode = existing.manualBlock
          ? "bloqueado"
          : nextIds.length === 0
            ? "disponivel_particular"
            : existing.slotMode;
        await writeEnglishScheduleSlot(parsed.day, parsed.hourRange, {
          slotMode: nextMode,
          studentIds: nextIds,
          activity: existing.activity || "",
          notes: existing.notes || "",
          manualBlock: existing.manualBlock || false,
        });
      }
    }
  };

  const handleSaveStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = studentForm.name.trim();
    const cleanEmail = studentForm.email.toLowerCase().trim();
    if (!cleanName || !cleanEmail) {
      toast.error("Nome e E-mail IMO do aluno são obrigatórios.");
      return;
    }

    const numericValue = Number(
      String(studentForm.tuitionValue).replace(",", ".")
    );
    if (!Number.isFinite(numericValue) || numericValue < 0) {
      toast.error("Informe um valor válido em R$.");
      return;
    }

    setIsSavingStudent(true);
    try {
      const studentId = editingStudent?.id || `eng_stu_${Date.now()}`;
      const previousSlots = editingStudent?.weeklySlots || [];
      const payload: EnglishStudent = {
        id: studentId,
        name: cleanName.slice(0, 150),
        email: cleanEmail.slice(0, 200),
        phone: studentForm.phone.trim().slice(0, 40),
        modality: studentForm.modality,
        level: studentForm.level,
        billingType: studentForm.billingType,
        tuitionValue: numericValue,
        dueDay: Math.min(31, Math.max(1, Number(studentForm.dueDay) || 10)),
        firstDueMonth: isValidMonthKey(studentForm.firstDueMonth)
          ? studentForm.firstDueMonth
          : getDefaultNextMonthKey(),
        status: studentForm.status,
        hasRecordedAccess: studentForm.hasRecordedAccess,
        weeklySlots: studentForm.weeklySlots,
        notes: studentForm.notes.trim().slice(0, 1000),
        createdAt: editingStudent?.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      await setDoc(doc(db, "english_students", studentId), payload);
      await syncStudentWithScheduleSlots(
        studentId,
        studentForm.weeklySlots,
        previousSlots,
        studentForm.modality
      );

      if (linkingRequestId) {
        await updateDoc(doc(db, "english_booking_requests", linkingRequestId), {
          status: "approved",
          linkedStudentId: studentId,
          reviewedBy: normalizedUserEmail,
          reviewedAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
      }

      toast.success(
        editingStudent
          ? "Cadastro de aluno atualizado!"
          : "Aluno matriculado em Inglês com sucesso!"
      );
      setStudentModalOpen(false);
    } catch (err) {
      console.error("Erro ao salvar aluno de inglês:", err);
      toast.error("Erro ao salvar cadastro do aluno.");
    } finally {
      setIsSavingStudent(false);
    }
  };

  const handleDeleteStudent = async (student: EnglishStudent) => {
    try {
      await syncStudentWithScheduleSlots(
        student.id,
        [],
        student.weeklySlots || [],
        student.modality
      );
      await deleteDoc(doc(db, "english_students", student.id));
      toast.success(`Aluno ${student.name} removido da lista de Inglês.`);
    } catch {
      toast.error("Erro ao excluir aluno.");
    }
  };

  const handleRejectRequest = async (req: EnglishBookingRequest) => {
    try {
      await updateDoc(doc(db, "english_booking_requests", req.id), {
        status: "rejected",
        reviewedBy: normalizedUserEmail,
        reviewedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
      toast.success(`Solicitação de ${req.userName} marcada como recusada.`);
    } catch {
      toast.error("Erro ao atualizar solicitação.");
    }
  };

  // Manager: Schedule Slot Editor
  const openSlotEditor = (day: string, hourRange: string) => {
    const slotId = getScheduleSlotDocId(day, hourRange);
    const existing = schedulesMap[slotId];
    setActiveSlotModal({ day, hourRange });
    setSlotSlotMode(existing?.slotMode || "disponivel_particular");
    setSlotStudentIds(existing?.studentIds || []);
    setSlotActivity(existing?.activity || "");
    setSlotNotes(existing?.notes || "");
    setSelectedStudentToAdd("");
    setCustomStudentName("");
    setMarkNewAsMakeup(false);
  };

  const handleAddStudentToSlot = () => {
    if (selectedStudentToAdd) {
      const encoded = encodeSlotStudentEntry({
        isCustom: false,
        isMakeup: markNewAsMakeup,
        baseId: selectedStudentToAdd,
      });
      setSlotStudentIds((prev) =>
        prev.some((entry) => isSameSlotStudentTarget(entry, encoded))
          ? prev
          : [...prev, encoded]
      );
      if (slotSlotMode === "disponivel_particular") {
        setSlotSlotMode("ocupado");
      }
      setSelectedStudentToAdd("");
      setMarkNewAsMakeup(false);
      return;
    }

    const customTrim = customStudentName.trim();
    if (customTrim) {
      const encoded = encodeSlotStudentEntry({
        isCustom: true,
        isMakeup: markNewAsMakeup,
        customName: customTrim,
        customInstrument: "Inglês",
      });
      setSlotStudentIds((prev) =>
        prev.some((entry) => isSameSlotStudentTarget(entry, encoded))
          ? prev
          : [...prev, encoded]
      );
      if (slotSlotMode === "disponivel_particular") {
        setSlotSlotMode("ocupado");
      }
      setCustomStudentName("");
      setMarkNewAsMakeup(false);
    }
  };

  const handleSaveScheduleSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSlotModal) return;
    setIsSavingSlot(true);
    try {
      await writeEnglishScheduleSlot(
        activeSlotModal.day,
        activeSlotModal.hourRange,
        {
          slotMode: slotSlotMode,
          studentIds: slotStudentIds,
          activity: slotActivity,
          notes: slotNotes,
          manualBlock: slotSlotMode === "bloqueado",
        }
      );
      toast.success(
        `Horário ${activeSlotModal.day} (${activeSlotModal.hourRange}) salvo na grade da Teacher Milenne!`
      );
      setActiveSlotModal(null);
    } catch (err) {
      console.error("Erro ao salvar horário:", err);
      toast.error("Erro ao salvar horário.");
    } finally {
      setIsSavingSlot(false);
    }
  };

  const handleClearScheduleSlot = async () => {
    if (!activeSlotModal) return;
    setIsSavingSlot(true);
    try {
      await writeEnglishScheduleSlot(
        activeSlotModal.day,
        activeSlotModal.hourRange,
        null
      );
      toast.success("Horário limpo da grade.");
      setActiveSlotModal(null);
    } catch {
      toast.error("Erro ao limpar horário.");
    } finally {
      setIsSavingSlot(false);
    }
  };

  // Financial helpers for English
  const countMonthlyLessonsForStudent = (student: EnglishStudent): number => {
    let total = 0;
    const seen = new Set<string>();
    (student.weeklySlots || []).forEach((slotId) => {
      if (seen.has(slotId)) return;
      seen.add(slotId);
      const parsed = parseSlotDocId(slotId);
      if (parsed) {
        total += countWeekdayOccurrencesInMonth(
          selectedCompetenceMonth,
          parsed.day
        );
      }
    });
    if (total === 0) {
      (Object.values(schedulesMap) as EnglishScheduleSlot[]).forEach((slot) => {
        if (hasRecurringStudentInSlotEntries(slot.studentIds, student.id)) {
          total += countWeekdayOccurrencesInMonth(
            selectedCompetenceMonth,
            slot.day
          );
        }
      });
    }
    return total;
  };

  const financialRows = useMemo(() => {
    return students
      .filter((s) => s.status !== "Encerrado")
      .map((student) => {
        const effectiveFirstDue = resolveEffectiveFirstDueMonth(
          student.firstDueMonth,
          student.createdAt
        );
        const beforeFirstDue = Boolean(
          effectiveFirstDue && selectedCompetenceMonth < effectiveFirstDue
        );
        const lessonsCount = countMonthlyLessonsForStudent(student);
        const expectedAmount = beforeFirstDue
          ? 0
          : student.billingType === "por_aula"
            ? (Number(student.tuitionValue) || 0) * lessonsCount
            : Number(student.tuitionValue) || 0;
        const payId = `${selectedCompetenceMonth}__${student.id}`;
        const existingPay = paymentsMap[payId];
        return {
          student,
          payId,
          beforeFirstDue,
          effectiveFirstDue,
          lessonsCount,
          expectedAmount,
          payment: existingPay || null,
          status: existingPay?.status || ("pendente" as const),
          paidAmount: existingPay?.paidAmount || 0,
        };
      });
  }, [students, paymentsMap, selectedCompetenceMonth, schedulesMap]);

  const financialKpis = useMemo(() => {
    let expected = 0;
    let received = 0;
    let pending = 0;
    financialRows.forEach((row) => {
      if (row.beforeFirstDue) return;
      expected += row.expectedAmount;
      received += row.paidAmount;
      if (row.status !== "pago") {
        pending += Math.max(0, row.expectedAmount - row.paidAmount);
      }
    });
    return { expected, received, pending };
  }, [financialRows]);

  const handleQuickMarkPaid = async (row: (typeof financialRows)[number]) => {
    try {
      const payload: EnglishMonthlyPayment = {
        id: row.payId,
        monthKey: selectedCompetenceMonth,
        studentId: row.student.id,
        studentName: row.student.name,
        billingType: row.student.billingType,
        unitValue: Number(row.student.tuitionValue) || 0,
        lessonsCount: row.lessonsCount,
        expectedAmount: row.expectedAmount,
        paidAmount: row.expectedAmount,
        dueDay: row.student.dueDay || 10,
        dueMonth: selectedCompetenceMonth,
        status: "pago",
        paymentMethod: row.payment?.paymentMethod || "Pix",
        paidAt: new Date().toISOString().slice(0, 10),
        notes: row.payment?.notes || "",
        updatedAt: new Date().toISOString(),
      };
      await setDoc(doc(db, "english_payments", row.payId), payload);
      toast.success(`Pagamento de ${row.student.name} confirmado!`);
    } catch {
      toast.error("Erro ao confirmar pagamento.");
    }
  };

  const handleQuickReopenPayment = async (row: (typeof financialRows)[number]) => {
    try {
      await deleteDoc(doc(db, "english_payments", row.payId));
      toast.success(`Pagamento de ${row.student.name} reaberto para pendente.`);
    } catch {
      toast.error("Erro ao reabrir cobrança.");
    }
  };

  const openPaymentEditorModal = (row: (typeof financialRows)[number]) => {
    setPaymentModalStudent({
      student: row.student,
      lessonsCount: row.lessonsCount,
      expectedAmount: row.expectedAmount,
    });
    setPaymentPaidAmount(
      String(row.payment ? row.payment.paidAmount : row.expectedAmount)
    );
    setPaymentStatus(row.payment?.status || "pago");
    setPaymentMethod(row.payment?.paymentMethod || "Pix");
    setPaymentNotes(row.payment?.notes || "");
  };

  const handleSavePaymentModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentModalStudent) return;
    const paidNum = Number(String(paymentPaidAmount).replace(",", "."));
    if (!Number.isFinite(paidNum) || paidNum < 0) {
      toast.error("Valor pago inválido.");
      return;
    }
    setIsSavingPayment(true);
    try {
      const payId = `${selectedCompetenceMonth}__${paymentModalStudent.student.id}`;
      const payload: EnglishMonthlyPayment = {
        id: payId,
        monthKey: selectedCompetenceMonth,
        studentId: paymentModalStudent.student.id,
        studentName: paymentModalStudent.student.name,
        billingType: paymentModalStudent.student.billingType,
        unitValue: Number(paymentModalStudent.student.tuitionValue) || 0,
        lessonsCount: paymentModalStudent.lessonsCount,
        expectedAmount: paymentModalStudent.expectedAmount,
        paidAmount: paidNum,
        dueDay: paymentModalStudent.student.dueDay || 10,
        dueMonth: selectedCompetenceMonth,
        status: paymentStatus,
        paymentMethod,
        paidAt:
          paymentStatus === "pago"
            ? new Date().toISOString().slice(0, 10)
            : "",
        notes: paymentNotes.trim().slice(0, 500),
        updatedAt: new Date().toISOString(),
      };
      await setDoc(doc(db, "english_payments", payId), payload);
      toast.success("Registro financeiro salvo!");
      setPaymentModalStudent(null);
    } catch {
      toast.error("Erro ao salvar pagamento.");
    } finally {
      setIsSavingPayment(false);
    }
  };

  // Attendance callbacks for AttendanceSheetBoard
  const handleSetAttendance = async (
    studentId: string,
    dateStr: string,
    status: AttendanceStatus | null
  ) => {
    const existing = attendanceMap[studentId] || {};
    const nextRecords = { ...existing };
    if (status === null) {
      delete nextRecords[dateStr];
    } else {
      nextRecords[dateStr] = status;
    }
    await setDoc(doc(db, "english_attendance", studentId), {
      id: studentId,
      studentId,
      records: nextRecords,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleToggleClosure = async (dateStr: string, reason: string | null) => {
    if (reason === null) {
      await deleteDoc(doc(db, "english_closures", dateStr));
    } else {
      await setDoc(doc(db, "english_closures", dateStr), {
        id: dateStr,
        dateStr,
        reason,
        updatedAt: new Date().toISOString(),
      });
    }
  };

  const attendanceRows = useMemo(
    () =>
      students
        .filter((s) => s.status !== "Encerrado")
        .map((s) => ({
          id: s.id,
          name: s.name,
          subtitle: `${s.level} • ${s.modality}`,
          teacher: settings.teacherName || "Teacher Milenne",
          records: attendanceMap[s.id] || {},
        })),
    [students, attendanceMap, settings.teacherName]
  );

  // Settings modal handlers
  const openSettingsModal = () => {
    setSettingsForm({ ...settings });
    setSettingsModalOpen(true);
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingSettings(true);
    try {
      const payload: EnglishSettingsConfig = {
        teacherName:
          settingsForm.teacherName.trim().slice(0, 100) || "Teacher Milenne",
        headline:
          settingsForm.headline.trim().slice(0, 160) ||
          DEFAULT_ENGLISH_SETTINGS.headline,
        subtitle:
          settingsForm.subtitle.trim().slice(0, 500) ||
          DEFAULT_ENGLISH_SETTINGS.subtitle,
        levelRangeLabel:
          settingsForm.levelRangeLabel.trim().slice(0, 120) ||
          DEFAULT_ENGLISH_SETTINGS.levelRangeLabel,
        targetAudienceLabel:
          settingsForm.targetAudienceLabel.trim().slice(0, 160) ||
          DEFAULT_ENGLISH_SETTINGS.targetAudienceLabel,
        recordedPriceLabel:
          settingsForm.recordedPriceLabel.trim().slice(0, 100) ||
          DEFAULT_ENGLISH_SETTINGS.recordedPriceLabel,
        livePrivatePriceLabel:
          settingsForm.livePrivatePriceLabel.trim().slice(0, 100) ||
          DEFAULT_ENGLISH_SETTINGS.livePrivatePriceLabel,
        livePairPriceLabel:
          settingsForm.livePairPriceLabel.trim().slice(0, 100) ||
          DEFAULT_ENGLISH_SETTINGS.livePairPriceLabel,
        whatsappNumber:
          settingsForm.whatsappNumber.replace(/\D/g, "").slice(0, 20) ||
          DEFAULT_MILENNE_WHATSAPP,
        enrollmentNotes: settingsForm.enrollmentNotes.trim().slice(0, 600),
        updatedAt: new Date().toISOString(),
        updatedBy: normalizedUserEmail,
      };
      await setDoc(doc(db, "english_settings", "config"), payload);
      toast.success("Informações da aba de Inglês salvas!");
      setSettingsModalOpen(false);
    } catch (err) {
      console.error("Erro ao salvar configurações:", err);
      toast.error("Erro ao salvar configurações.");
    } finally {
      setIsSavingSettings(false);
    }
  };

  const handleAuthorizeManagerEmail = async () => {
    if (!isAdmin) return;
    const clean = newManagerEmail.toLowerCase().trim();
    if (!clean || !clean.includes("@")) {
      toast.error("Digite um e-mail válido para autorizar.");
      return;
    }
    try {
      await setDoc(doc(db, "english_managers", clean), {
        email: clean,
        active: true,
        name: newManagerName.trim().slice(0, 100) || "Teacher Milenne",
        updatedAt: new Date().toISOString(),
        updatedBy: normalizedUserEmail,
      });
      setNewManagerEmail("");
      toast.success(`Acesso de professora liberado para ${clean}!`);
    } catch {
      toast.error("Erro ao autorizar e-mail da professora.");
    }
  };

  const handleRevokeManagerEmail = async (email: string) => {
    if (!isAdmin) return;
    try {
      await deleteDoc(doc(db, "english_managers", email));
      toast.success(`Acesso removido para ${email}.`);
    } catch {
      toast.error("Erro ao remover acesso.");
    }
  };

  const filteredStudentsRegistry = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        s.modality.toLowerCase().includes(q) ||
        s.level.toLowerCase().includes(q)
    );
  }, [students, studentSearch]);

  const activeStudentsCount = useMemo(
    () => students.filter((s) => s.status === "Ativo").length,
    [students]
  );

  const openSlotsCount = useMemo(
    () =>
      (Object.values(publicSlotsMap) as EnglishPublicSlot[]).filter(
        (s) => s.availability === "open_private" || s.availability === "open_pair"
      ).length,
    [publicSlotsMap]
  );

  return (
    <div className="space-y-6 pb-16">
      {/* Top Action Strip */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          {!isEnglishOnlyAdmin && (
            <Button
              type="button"
              variant="ghost"
              onClick={onBack}
              className="text-zinc-300 hover:text-white hover:bg-zinc-800/80 rounded-xl px-3.5 h-10 text-xs font-bold flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Voltar ao IMO</span>
            </Button>
          )}

          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-500/15 border border-indigo-400/35 text-indigo-300 text-[11px] font-black uppercase tracking-wider whitespace-nowrap">
            <Languages className="h-3.5 w-3.5" />
            <span>
              {isEnglishOnlyAdmin
                ? "Painel Exclusivo • Teacher Milenne"
                : "Exclusivo para Membros IMO"}
            </span>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isEnglishManager && (
            <div className="inline-flex items-center bg-zinc-900 border border-zinc-800 rounded-xl p-1 gap-1">
              <button
                type="button"
                onClick={() => setWorkspaceMode("student")}
                className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap ${
                  workspaceMode === "student"
                    ? "bg-indigo-500 text-white shadow"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                Visão do Aluno
              </button>
              <button
                type="button"
                onClick={() => setWorkspaceMode("manager")}
                className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                  workspaceMode === "manager"
                    ? "bg-indigo-500 text-white shadow"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                <span>Gestão Teacher Milenne</span>
                {pendingRequests.length > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-black tabular-nums">
                    {pendingRequests.length}
                  </span>
                )}
              </button>
            </div>
          )}

          {effectiveManagerView && (
            <Button
              type="button"
              onClick={openSettingsModal}
              className="bg-zinc-900 hover:bg-zinc-800 text-indigo-300 border border-indigo-500/35 rounded-xl h-10 px-3.5 text-xs font-black uppercase tracking-wider flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Settings className="h-4 w-4" />
              <span>Configurações</span>
            </Button>
          )}

          {onOpenMilennePreview && !isEnglishOnlyAdmin && (
            <Button
              type="button"
              onClick={onOpenMilennePreview}
              className="bg-amber-500/15 hover:bg-amber-500 text-amber-300 hover:text-zinc-950 border border-amber-500/40 rounded-xl h-10 px-3.5 text-xs font-black uppercase tracking-wider flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              title="Visualizar exatamente a tela que a Teacher Milenne vê ao entrar no app"
            >
              <Eye className="h-4 w-4" />
              <span>Ver como Teacher Milenne</span>
            </Button>
          )}
        </div>
      </div>

      {/* Hero Header Banner */}
      <section className="rounded-3xl bg-gradient-to-br from-[#0f172a] via-[#13112b] to-[#09090b] border border-indigo-500/35 p-6 sm:p-8 shadow-2xl">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-3 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-3 py-1 rounded-full bg-indigo-500/20 border border-indigo-400/35 text-indigo-200 text-[11px] font-black uppercase tracking-wider">
                {settings.teacherName}
              </span>
              <span className="px-3 py-1 rounded-full bg-zinc-900/90 border border-zinc-700 text-zinc-200 text-[11px] font-bold">
                {settings.levelRangeLabel}
              </span>
            </div>

            <h2 className="text-2xl sm:text-4xl font-black text-white tracking-tight">
              {settings.headline}
            </h2>
            <p className="text-sm sm:text-base text-zinc-300 leading-relaxed">
              {settings.subtitle}
            </p>
            <p className="text-xs text-indigo-300 font-semibold">
              {settings.targetAudienceLabel} • {settings.enrollmentNotes}
            </p>
          </div>

          {/* Summary Quick Box */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-1 gap-2.5 lg:min-w-[250px] shrink-0">
            <div className="rounded-2xl bg-zinc-950/80 border border-zinc-800 px-4 py-3">
              <span className="text-[10px] font-black uppercase tracking-wider text-zinc-400 block">
                Trilha 1 • Videoaulas Gravadas
              </span>
              <span className="text-sm font-black text-white mt-0.5 block">
                {settings.recordedPriceLabel}
              </span>
            </div>
            <div className="rounded-2xl bg-zinc-950/80 border border-zinc-800 px-4 py-3">
              <span className="text-[10px] font-black uppercase tracking-wider text-zinc-400 block">
                Trilha 2 • Ao Vivo (Particular / Dupla)
              </span>
              <span className="text-sm font-black text-indigo-300 mt-0.5 block">
                {settings.livePrivatePriceLabel}
              </span>
            </div>
            {!effectiveManagerView && (
              <div className="col-span-2 sm:col-span-3 lg:col-span-1 flex flex-col gap-2">
                <Button
                  type="button"
                  onClick={() => handleOpenBookingModal()}
                  className="w-full bg-indigo-500 hover:bg-indigo-400 text-white font-black text-xs uppercase tracking-wider rounded-2xl h-11 px-4 flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  <CalendarCheck className="h-4 w-4" />
                  <span>Solicitar Aula / Matrícula</span>
                </Button>
                {toBrazilWhatsAppHref(settings.whatsappNumber) && (
                  <a
                    href={toBrazilWhatsAppHref(settings.whatsappNumber)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs uppercase tracking-wider rounded-2xl h-11 px-4 flex items-center justify-center gap-2 transition-colors whitespace-nowrap shadow-md"
                  >
                    <MessageCircle className="h-4 w-4 shrink-0" />
                    <span>Falar com Teacher Milenne</span>
                  </a>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* STUDENT EXPERIENCE (All logged-in IMO users + Manager Preview Mode) */}
      {/* =================================================================== */}
      {!effectiveManagerView && (
        <div className="space-y-6">
          {/* Real-time English Live Classroom Invitation Banner */}
          {isEnglishLiveActive && !showStudentEnglishStudio && (
            <div className="bg-gradient-to-r from-emerald-600 to-teal-700 text-white rounded-3xl p-4 sm:p-5 shadow-[0_0_25px_rgba(16,185,129,0.35)] flex flex-col sm:flex-row items-center justify-between gap-4 border border-emerald-400/30">
              <div className="flex items-center gap-4 text-center sm:text-left">
                <div className="w-12 h-12 rounded-full bg-white/15 flex items-center justify-center shrink-0 animate-bounce">
                  <Video className="w-6 h-6 text-white" />
                </div>
                <div>
                  <span className="bg-emerald-500/30 text-emerald-100 border border-emerald-300/20 px-3 py-0.5 rounded-full text-[10px] font-black tracking-widest uppercase inline-block mb-1">
                    AULA AO VIVO DE INGLÊS ATIVA
                  </span>
                  <h4 className="text-base font-black tracking-tight text-white">
                    {englishLiveRoomData?.teacherName || settings.teacherName || "Teacher Milenne"} iniciou sua aula de inglês agora!
                  </h4>
                  <p className="text-emerald-100/85 text-xs">
                    Toque no botão ao lado para entrar no Estúdio Online ao Vivo e participar com câmera, áudio e PDFs.
                  </p>
                </div>
              </div>
              <Button
                type="button"
                onClick={() => {
                  if (englishLiveRoomData?.roomId) {
                    sessionStorage.setItem(
                      "imo_english_received_room_id",
                      englishLiveRoomData.roomId
                    );
                    setEnglishReceivedRoomId(englishLiveRoomData.roomId);
                  }
                  setShowStudentEnglishStudio(true);
                }}
                className="bg-white hover:bg-zinc-100 text-emerald-950 font-black px-5 h-11 rounded-xl text-xs uppercase tracking-wider flex items-center gap-2 shadow-md w-full sm:w-auto shrink-0 cursor-pointer"
              >
                <Video className="w-4 h-4 text-emerald-950" />
                <span>Entrar na Aula Agora</span>
              </Button>
            </div>
          )}

          {/* Student Enrollment & Request Status Banner */}
          {(activeMyStudent || myRequests.length > 0) && (
            <div className="rounded-2xl bg-zinc-900/90 border border-indigo-500/30 p-5 space-y-4">
              {activeMyStudent && (
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                          activeMyStudent.status === "Ativo"
                            ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/35"
                            : "bg-amber-500/20 text-amber-300 border border-amber-500/35"
                        }`}
                      >
                        Matrícula de Inglês: {activeMyStudent.status}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-indigo-500/20 text-indigo-200 border border-indigo-400/30 text-[10px] font-black uppercase">
                        Nível {activeMyStudent.level} • {activeMyStudent.modality}
                      </span>
                    </div>
                    <h3 className="text-lg font-black text-white">
                      Olá, {activeMyStudent.name}
                    </h3>
                    <p className="text-xs text-zinc-400">
                      Valor combinado:{" "}
                      <strong className="text-white tabular-nums">
                        {formatBRL(activeMyStudent.tuitionValue)}
                      </strong>{" "}
                      ({activeMyStudent.billingType === "por_aula"
                        ? "por aula"
                        : activeMyStudent.billingType === "pacote"
                          ? "pacote"
                          : "mensal"}
                      )
                      {activeMyStudent.dueDay
                        ? ` • Vencimento todo dia ${activeMyStudent.dueDay}`
                        : ""}
                    </p>
                  </div>

                  {activeMyStudent.weeklySlots &&
                    activeMyStudent.weeklySlots.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {activeMyStudent.weeklySlots.map((slotId) => {
                          const p = parseSlotDocId(slotId);
                          if (!p) return null;
                          return (
                            <span
                              key={slotId}
                              className="px-3 py-1.5 rounded-xl bg-indigo-500/20 border border-indigo-400/35 text-xs font-black text-indigo-200"
                            >
                              {p.day} • {p.hourRange}
                            </span>
                          );
                        })}
                      </div>
                    )}
                </div>
              )}

              {myRequests.length > 0 && (
                <div className="pt-3 border-t border-zinc-800 space-y-2">
                  <p className="text-[11px] font-black uppercase tracking-wider text-zinc-400">
                    Minhas Solicitações de Inglês
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {myRequests.map((req) => (
                      <div
                        key={req.id}
                        className="rounded-xl bg-zinc-950 border border-zinc-800 px-3.5 py-2.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-black text-white truncate">
                            {req.modality} ({req.level})
                          </p>
                          <p className="text-[11px] text-zinc-400 truncate">
                            {req.preferredDay && req.preferredHourRange
                              ? `${req.preferredDay} • ${req.preferredHourRange}`
                              : "Horário a combinar"}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                              req.status === "approved"
                                ? "bg-emerald-500/20 text-emerald-300"
                                : req.status === "rejected"
                                  ? "bg-rose-500/20 text-rose-300"
                                  : "bg-amber-500/20 text-amber-300"
                            }`}
                          >
                            {req.status === "approved"
                              ? "Confirmado"
                              : req.status === "rejected"
                                ? "Indisponível"
                                : "Aguardando"}
                          </span>
                          {req.status === "pending" && (
                            <button
                              type="button"
                              onClick={() => handleCancelMyRequest(req.id)}
                              className="text-zinc-500 hover:text-rose-400 p-1 cursor-pointer"
                              title="Cancelar solicitação"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Track Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-zinc-900/90 border border-zinc-800 rounded-2xl p-2">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setStudentTrackTab("recorded")}
                className={`px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
                  studentTrackTab === "recorded"
                    ? "bg-indigo-500 text-white shadow"
                    : "text-zinc-400 hover:text-white hover:bg-zinc-800"
                }`}
              >
                <Film className="h-4 w-4" />
                <span>Trilha 1 • Videoaulas ("Inglês com Música")</span>
              </button>

              <button
                type="button"
                onClick={() => setStudentTrackTab("live")}
                className={`px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
                  studentTrackTab === "live"
                    ? "bg-indigo-500 text-white shadow"
                    : "text-zinc-400 hover:text-white hover:bg-zinc-800"
                }`}
              >
                <Calendar className="h-4 w-4" />
                <span>
                  Trilha 2 • Horários ao Vivo ({openSlotsCount} livres)
                </span>
              </button>
            </div>

            {toBrazilWhatsAppHref(settings.whatsappNumber) && (
              <a
                href={toBrazilWhatsAppHref(settings.whatsappNumber)}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3.5 py-2 rounded-xl bg-emerald-600/20 hover:bg-emerald-600 text-emerald-300 hover:text-white border border-emerald-500/35 text-xs font-black uppercase tracking-wider inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                <span>Falar com Teacher Milenne</span>
              </a>
            )}
          </div>

          {/* TRILHA 1: VIDEOAULAS GRAVADAS ("INGLÊS COM MÚSICA") */}
          {studentTrackTab === "recorded" && (
            <div className="space-y-5">
              {/* Filter Bar */}
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-zinc-900/70 border border-zinc-800 rounded-2xl p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={selectedSeason}
                    onChange={(e) => setSelectedSeason(e.target.value)}
                    className="bg-zinc-950 border border-zinc-700 rounded-xl px-3 h-10 text-xs font-bold text-white focus:outline-none focus:border-indigo-500"
                  >
                    <option value="Todas">Todas as Temporadas / Módulos</option>
                    {seasonsList.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>

                  <select
                    value={selectedLevelFilter}
                    onChange={(e) => setSelectedLevelFilter(e.target.value)}
                    className="bg-zinc-950 border border-zinc-700 rounded-xl px-3 h-10 text-xs font-bold text-white focus:outline-none focus:border-indigo-500"
                  >
                    <option value="Todos">Todos os Níveis (A1–B1)</option>
                    {LEVEL_OPTIONS.map((lv) => (
                      <option key={lv.value} value={lv.value}>
                        {lv.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="relative min-w-[220px]">
                  <Search className="h-4 w-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={lessonSearch}
                    onChange={(e) => setLessonSearch(e.target.value)}
                    placeholder="Buscar música, artista ou aula..."
                    className="w-full bg-zinc-950 border border-zinc-700 rounded-xl pl-9 pr-3 h-10 text-xs font-bold text-white placeholder-zinc-500 focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              {visibleLessons.length === 0 ? (
                <div className="rounded-3xl bg-zinc-900/70 border border-dashed border-zinc-700 p-10 text-center space-y-3">
                  <Film className="h-10 w-10 text-indigo-400 mx-auto" />
                  <h3 className="text-lg font-black text-white">
                    Módulos de "Inglês com Música" em Preparação
                  </h3>
                  <p className="text-xs sm:text-sm text-zinc-400 max-w-xl mx-auto">
                    As primeiras temporadas com análise de refrões, pronúncia (Connected Speech) e PDFs de apoio estão sendo publicadas pela Teacher Milenne. Enquanto isso, você já pode solicitar sua vaga ou conferir os horários ao vivo na Trilha 2.
                  </p>
                  <div className="pt-2 flex justify-center gap-3">
                    <Button
                      type="button"
                      onClick={() => setStudentTrackTab("live")}
                      className="bg-indigo-500 hover:bg-indigo-400 text-white text-xs font-black uppercase rounded-xl px-5 h-10 cursor-pointer"
                    >
                      Ver Horários ao Vivo
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {visibleLessons.map((lesson) => {
                    const isUnlocked =
                      lesson.accessType === "free_imo" || hasRecordedUnlock;
                    return (
                      <div
                        key={lesson.id}
                        className="rounded-2xl bg-zinc-900/90 border border-zinc-800 hover:border-indigo-500/45 p-5 flex flex-col justify-between gap-4 transition-colors"
                      >
                        <div className="space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-400/30">
                              {lesson.level} •{" "}
                              <span className="tabular-nums">
                                {lesson.durationMin} min
                              </span>
                            </span>
                            <span
                              className={`text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full ${
                                lesson.accessType === "free_imo"
                                  ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                                  : isUnlocked
                                    ? "bg-sky-500/20 text-sky-300 border border-sky-500/30"
                                    : "bg-zinc-800 text-zinc-400 border border-zinc-700"
                              }`}
                            >
                              {lesson.accessType === "free_imo"
                                ? "Prévia IMO"
                                : isUnlocked
                                  ? "Liberado"
                                  : "Alunos Inglês"}
                            </span>
                          </div>

                          <div>
                            <p className="text-[11px] font-bold text-indigo-400 uppercase tracking-wider truncate">
                              {lesson.season} • Aula {lesson.order}
                            </p>
                            <h4 className="text-base font-black text-white leading-snug mt-0.5">
                              {lesson.title}
                            </h4>
                            <p className="text-xs font-semibold text-zinc-300 mt-1 flex items-center gap-1.5">
                              <Music className="h-3.5 w-3.5 text-indigo-400 shrink-0" />
                              <span className="truncate">
                                {lesson.songTitle} — {lesson.artistName}
                              </span>
                            </p>
                          </div>

                          {lesson.connectedSpeechNotes && (
                            <div className="rounded-xl bg-zinc-950/90 border border-zinc-800/80 p-3 space-y-1">
                              <span className="text-[10px] font-black uppercase tracking-wider text-indigo-300 block">
                                Pronúncia & Connected Speech
                              </span>
                              <p className="text-xs text-zinc-300 line-clamp-2">
                                {lesson.connectedSpeechNotes}
                              </p>
                            </div>
                          )}

                          {lesson.vocabularyNotes && (
                            <p className="text-xs text-zinc-400 line-clamp-2">
                              <strong className="text-zinc-200">
                                Vocabulário:
                              </strong>{" "}
                              {lesson.vocabularyNotes}
                            </p>
                          )}
                        </div>

                        <div className="space-y-2 pt-3 border-t border-zinc-800">
                          <div className="flex items-center gap-2">
                            {isUnlocked ? (
                              <Button
                                type="button"
                                onClick={() => setPlayingLesson(lesson)}
                                className="flex-1 bg-indigo-500 hover:bg-indigo-400 text-white font-black text-xs uppercase rounded-xl h-10 flex items-center justify-center gap-1.5 cursor-pointer"
                              >
                                <Play className="h-3.5 w-3.5" />
                                <span>Assistir Aula</span>
                              </Button>
                            ) : (
                              <Button
                                type="button"
                                onClick={() =>
                                  handleOpenBookingModal({
                                    modality: "Videoaulas Gravadas",
                                  })
                                }
                                className="flex-1 bg-zinc-800 hover:bg-indigo-600 text-zinc-200 hover:text-white font-black text-xs uppercase rounded-xl h-10 flex items-center justify-center gap-1.5 cursor-pointer"
                              >
                                <Lock className="h-3.5 w-3.5" />
                                <span>Solicitar Acesso</span>
                              </Button>
                            )}

                            {lesson.pdfUrl && isUnlocked && (
                              <Button
                                type="button"
                                onClick={() => setViewingPdfLesson(lesson)}
                                className="bg-zinc-800 hover:bg-zinc-700 text-white font-bold text-xs rounded-xl h-10 px-3 flex items-center gap-1.5 cursor-pointer shrink-0"
                                title="Abrir PDF de Apoio (Letra Comentada + Exercício)"
                              >
                                <FileText className="h-3.5 w-3.5 text-indigo-300" />
                                <span>PDF</span>
                              </Button>
                            )}
                          </div>

                          {lesson.originalTrackUrl && (
                            <a
                              href={lesson.originalTrackUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="w-full py-2 px-3 rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-[11px] font-bold text-zinc-300 flex items-center justify-between transition-colors"
                              title="Direitos autorais: ouça a faixa original no Spotify ou YouTube"
                            >
                              <span className="flex items-center gap-1.5 truncate">
                                <Headphones className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                                <span className="truncate">
                                  Ouvir faixa original (Spotify / YouTube)
                                </span>
                              </span>
                              <ExternalLink className="h-3 w-3 text-zinc-400 shrink-0" />
                            </a>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TRILHA 2: HORÁRIOS AO VIVO EXCLUSIVOS DA TEACHER MILENNE (SEM PII) */}
          {studentTrackTab === "live" && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-zinc-900/90 border border-zinc-800 p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1">
                  <h3 className="text-base sm:text-lg font-black text-white flex items-center gap-2">
                    <Clock className="h-5 w-5 text-indigo-400" />
                    <span>Agenda Exclusiva • {settings.teacherName}</span>
                  </h3>
                  <p className="text-xs text-zinc-400">
                    Horários separados das aulas de música. Clique em qualquer horário{" "}
                    <strong className="text-emerald-300">Disponível (Particular ou Dupla)</strong>{" "}
                    para solicitar seu agendamento.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                  <Button
                    type="button"
                    onClick={() => setShowStudentEnglishStudio(true)}
                    className="px-3.5 py-2 h-9 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-white font-black uppercase tracking-wider inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Video className="h-3.5 w-3.5" />
                    <span>Entrar no Estúdio ao Vivo</span>
                  </Button>
                  {toBrazilWhatsAppHref(settings.whatsappNumber) && (
                    <a
                      href={toBrazilWhatsAppHref(
                        settings.whatsappNumber,
                        "Olá Teacher Milenne! Gostaria de agendar uma aula de inglês ao vivo."
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-black uppercase tracking-wider inline-flex items-center gap-1.5 transition-colors"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      <span>Falar com Teacher Milenne</span>
                    </a>
                  )}
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                    Particular Livre
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-sky-500/15 text-sky-300 border border-sky-500/30">
                    Dupla Livre
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-indigo-500/20 text-indigo-200 border border-indigo-400/40">
                    Seu Horário
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-zinc-800 text-zinc-400 border border-zinc-700">
                    Ocupado
                  </span>
                </div>
              </div>

              <div className="rounded-2xl border border-zinc-800 bg-zinc-950/90 overflow-x-auto">
                <table className="w-full min-w-[920px] border-collapse text-xs">
                  <thead>
                    <tr className="bg-zinc-900 border-b border-zinc-800">
                      <th className="p-3 text-left font-black text-zinc-400 uppercase tracking-wider w-28 sticky left-0 bg-zinc-900 z-10 border-r border-zinc-800">
                        Horário
                      </th>
                      {SCHOOL_DAYS.map((day) => (
                        <th
                          key={day}
                          className="p-3 text-center font-black text-white uppercase tracking-wider border-r border-zinc-800 last:border-r-0"
                        >
                          {day}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/80">
                    {SCHOOL_HOUR_RANGES.map((hourRange) => (
                      <tr key={hourRange} className="hover:bg-zinc-900/40">
                        <td className="p-2.5 font-black text-zinc-300 tabular-nums sticky left-0 bg-zinc-950 z-10 border-r border-zinc-800">
                          {hourRange}
                        </td>
                        {SCHOOL_DAYS.map((day) => {
                          const slotId = getScheduleSlotDocId(day, hourRange);
                          const pub = publicSlotsMap[slotId];
                          const isMySlot = Boolean(
                            activeMyStudent?.weeklySlots?.includes(slotId)
                          );

                          if (isMySlot) {
                            return (
                              <td
                                key={slotId}
                                className="p-1.5 border-r border-zinc-800/80 last:border-r-0 align-middle"
                              >
                                <div className="rounded-xl bg-indigo-500/20 border border-indigo-400/50 px-2 py-2 text-center">
                                  <span className="text-[10px] font-black uppercase text-indigo-200 block">
                                    Seu Horário
                                  </span>
                                  <span className="text-[10px] text-indigo-300 font-semibold">
                                    Confirmado
                                  </span>
                                </div>
                              </td>
                            );
                          }

                          if (pub?.availability === "open_private") {
                            return (
                              <td
                                key={slotId}
                                className="p-1.5 border-r border-zinc-800/80 last:border-r-0 align-middle"
                              >
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleOpenBookingModal({
                                      day,
                                      hourRange,
                                      modality: "Ao Vivo • Particular",
                                    })
                                  }
                                  className="w-full rounded-xl bg-emerald-500/15 hover:bg-emerald-500/30 border border-emerald-500/35 px-2 py-2 text-center transition-colors cursor-pointer"
                                >
                                  <span className="text-[10px] font-black uppercase text-emerald-300 block">
                                    Disponível
                                  </span>
                                  <span className="text-[10px] text-emerald-200">
                                    Particular
                                  </span>
                                </button>
                              </td>
                            );
                          }

                          if (pub?.availability === "open_pair") {
                            return (
                              <td
                                key={slotId}
                                className="p-1.5 border-r border-zinc-800/80 last:border-r-0 align-middle"
                              >
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleOpenBookingModal({
                                      day,
                                      hourRange,
                                      modality: "Ao Vivo • Dupla",
                                    })
                                  }
                                  className="w-full rounded-xl bg-sky-500/15 hover:bg-sky-500/30 border border-sky-500/35 px-2 py-2 text-center transition-colors cursor-pointer"
                                >
                                  <span className="text-[10px] font-black uppercase text-sky-300 block">
                                    Disponível
                                  </span>
                                  <span className="text-[10px] text-sky-200">
                                    {pub.bookedCount === 1
                                      ? "Dupla (1 vaga)"
                                      : "Dupla"}
                                  </span>
                                </button>
                              </td>
                            );
                          }

                          if (pub?.availability === "booked") {
                            return (
                              <td
                                key={slotId}
                                className="p-1.5 border-r border-zinc-800/80 last:border-r-0 align-middle"
                              >
                                <div className="rounded-xl bg-zinc-900 border border-zinc-800 px-2 py-2 text-center">
                                  <span className="text-[10px] font-bold uppercase text-zinc-500 block">
                                    Ocupado
                                  </span>
                                </div>
                              </td>
                            );
                          }

                          return (
                            <td
                              key={slotId}
                              className="p-1.5 border-r border-zinc-800/80 last:border-r-0 align-middle"
                            >
                              <div className="rounded-xl px-2 py-2 text-center text-zinc-700">
                                —
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* MANAGER CONSOLE (Admin + Authorized Teacher Milenne ONLY)           */}
      {/* =================================================================== */}
      {effectiveManagerView && (
        <div className="space-y-6">
          {/* Manager Navigation Tabs */}
          <div className="flex flex-wrap items-center gap-2 bg-zinc-900/90 border border-zinc-800 p-2 rounded-2xl">
            <button
              type="button"
              onClick={() => setManagerTab("schedule")}
              className={`px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
                managerTab === "schedule"
                  ? "bg-indigo-500 text-white shadow"
                  : "text-zinc-400 hover:text-white hover:bg-zinc-800"
              }`}
            >
              <Calendar className="h-4 w-4" />
              <span>Quadro de Horários</span>
              {pendingRequests.length > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-black tabular-nums">
                  {pendingRequests.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setManagerTab("students")}
              className={`px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
                managerTab === "students"
                  ? "bg-indigo-500 text-white shadow"
                  : "text-zinc-400 hover:text-white hover:bg-zinc-800"
              }`}
            >
              <Users className="h-4 w-4" />
              <span>Alunos & Valores ({activeStudentsCount})</span>
            </button>

            <button
              type="button"
              onClick={() => setManagerTab("lessons")}
              className={`px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
                managerTab === "lessons"
                  ? "bg-indigo-500 text-white shadow"
                  : "text-zinc-400 hover:text-white hover:bg-zinc-800"
              }`}
            >
              <Film className="h-4 w-4" />
              <span>Videoaulas & PDFs ({lessons.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setManagerTab("attendance")}
              className={`px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
                managerTab === "attendance"
                  ? "bg-indigo-500 text-white shadow"
                  : "text-zinc-400 hover:text-white hover:bg-zinc-800"
              }`}
            >
              <ClipboardCheck className="h-4 w-4" />
              <span>Quadro de Presença</span>
            </button>

            <button
              type="button"
              onClick={() => setManagerTab("studio")}
              className={`px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
                managerTab === "studio"
                  ? "bg-emerald-600 text-white shadow"
                  : "text-emerald-300 hover:text-white hover:bg-emerald-600/25 border border-emerald-500/30"
              }`}
            >
              <Video className="h-4 w-4" />
              <span>Sala Online (Ao Vivo)</span>
            </button>
          </div>

          {/* SUB-TAB: QUADRO DE HORÁRIOS SEPARADO (TEACHER MILENNE) */}
          {managerTab === "schedule" && (
            <div className="space-y-5">
              {/* Incoming Student Requests Queue */}
              {pendingRequests.length > 0 && (
                <div className="rounded-2xl bg-indigo-950/35 border border-indigo-500/40 p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-black uppercase tracking-wider text-indigo-200 flex items-center gap-2">
                      <CalendarCheck className="h-4 w-4 text-indigo-400" />
                      <span>
                        Solicitações Pendentes de Alunos ({pendingRequests.length})
                      </span>
                    </h3>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {pendingRequests.map((req) => (
                      <div
                        key={req.id}
                        className="rounded-2xl bg-zinc-950 border border-zinc-800 p-4 space-y-3"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-black text-white truncate">
                              {req.userName}
                            </p>
                            <p className="text-xs text-zinc-400 truncate">
                              {req.userEmail}
                              {req.phone ? ` • ${req.phone}` : ""}
                            </p>
                          </div>
                          <span className="px-2.5 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 text-[10px] font-black uppercase shrink-0">
                            {req.level}
                          </span>
                        </div>

                        <div className="text-xs text-zinc-300 space-y-1">
                          <p>
                            <strong>Modalidade:</strong> {req.modality}
                          </p>
                          {req.preferredDay && req.preferredHourRange && (
                            <p className="text-emerald-300 font-bold">
                              Horário pedido: {req.preferredDay} •{" "}
                              {req.preferredHourRange}
                            </p>
                          )}
                          {req.notes && (
                            <p className="text-zinc-400 italic">"{req.notes}"</p>
                          )}
                        </div>

                        <div className="flex items-center gap-2 pt-1">
                          <Button
                            type="button"
                            onClick={() => openCreateStudentModal(req)}
                            className="flex-1 bg-indigo-500 hover:bg-indigo-400 text-white font-black text-xs uppercase rounded-xl h-9 cursor-pointer"
                          >
                            Aprovar & Cadastrar
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            onClick={() => handleRejectRequest(req)}
                            className="text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 text-xs font-bold rounded-xl h-9 px-3 cursor-pointer"
                          >
                            Recusar
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Weekly Schedule Header */}
              <div className="rounded-2xl bg-zinc-900/90 border border-zinc-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-black text-white">
                    Quadro de Horários Exclusivo • {settings.teacherName}
                  </h3>
                  <p className="text-xs text-zinc-400">
                    Grade 100% independente dos horários de música. Clique em qualquer célula para abrir vaga (Particular/Dupla), alocar aluno ou marcar Reposição.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-[10px] font-black uppercase">
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                    Livre Particular
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-sky-500/15 text-sky-300 border border-sky-500/30">
                    Livre Dupla
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-indigo-500/20 text-indigo-200 border border-indigo-400/40">
                    Confirmada
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-sky-600/25 text-sky-200 border border-sky-400/45">
                    Reposição
                  </span>
                </div>
              </div>

              {/* Weekly Grid */}
              <div className="rounded-2xl border border-zinc-800 bg-zinc-950/90 overflow-x-auto">
                <table className="w-full min-w-[980px] border-collapse text-xs">
                  <thead>
                    <tr className="bg-zinc-900 border-b border-zinc-800">
                      <th className="p-3 text-left font-black text-zinc-400 uppercase tracking-wider w-28 sticky left-0 bg-zinc-900 z-10 border-r border-zinc-800">
                        Horário
                      </th>
                      {SCHOOL_DAYS.map((day) => (
                        <th
                          key={day}
                          className="p-3 text-center font-black text-white uppercase tracking-wider border-r border-zinc-800 last:border-r-0"
                        >
                          {day}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/80">
                    {SCHOOL_HOUR_RANGES.map((hourRange) => (
                      <tr key={hourRange} className="hover:bg-zinc-900/40">
                        <td className="p-2.5 font-black text-zinc-300 tabular-nums sticky left-0 bg-zinc-950 z-10 border-r border-zinc-800">
                          {hourRange}
                        </td>
                        {SCHOOL_DAYS.map((day) => {
                          const slotId = getScheduleSlotDocId(day, hourRange);
                          const slot = schedulesMap[slotId];
                          const mode = slot?.slotMode;
                          const entries = slot?.studentIds || [];

                          return (
                            <td
                              key={slotId}
                              onClick={() => openSlotEditor(day, hourRange)}
                              className="p-1.5 border-r border-zinc-800/80 last:border-r-0 align-top cursor-pointer transition-colors hover:bg-zinc-900"
                            >
                              {!slot ? (
                                <div className="min-h-[48px] rounded-xl border border-dashed border-zinc-800/80 flex items-center justify-center text-zinc-600 hover:text-indigo-400 hover:border-indigo-500/40 text-[10px] font-bold">
                                  + Abrir / Editar
                                </div>
                              ) : (
                                <div
                                  className={`min-h-[48px] rounded-xl p-2 space-y-1 border ${
                                    mode === "bloqueado" || slot.manualBlock
                                      ? "bg-zinc-900 border-zinc-700 text-zinc-400"
                                      : mode === "disponivel_particular" &&
                                          entries.length === 0
                                        ? "bg-emerald-500/10 border-emerald-500/35 text-emerald-200"
                                        : mode === "disponivel_dupla" &&
                                            entries.length < 2
                                          ? "bg-sky-500/10 border-sky-500/35 text-sky-200"
                                          : "bg-indigo-500/15 border-indigo-400/40 text-indigo-100"
                                  }`}
                                >
                                  <div className="text-[10px] font-black uppercase tracking-wider truncate">
                                    {mode === "bloqueado" || slot.manualBlock
                                      ? "Indisponível"
                                      : mode === "disponivel_particular" &&
                                          entries.length === 0
                                        ? "Livre • Particular"
                                        : mode === "disponivel_dupla"
                                          ? `Dupla (${entries.length}/2)`
                                          : slot.activity || "Aula Confirmada"}
                                  </div>

                                  {entries.map((rawEntry) => {
                                    const parsed = parseSlotStudentEntry(rawEntry);
                                    const stu = parsed.isCustom
                                      ? null
                                      : studentsById[parsed.baseId];
                                    const displayName = parsed.isCustom
                                      ? parsed.customName
                                      : stu?.name || "Aluno";
                                    const levelTag = stu?.level ? ` (${stu.level})` : "";
                                    return (
                                      <div
                                        key={rawEntry}
                                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold truncate ${
                                          parsed.isMakeup
                                            ? "bg-sky-500/30 text-sky-100 border border-sky-400/40"
                                            : "bg-zinc-950/80 text-white"
                                        }`}
                                      >
                                        {parsed.isMakeup ? "[Rep] " : ""}
                                        {displayName}
                                        {levelTag}
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* SUB-TAB: ALUNOS & VALORES (MANUAL) + FINANCEIRO */}
          {managerTab === "students" && (
            <div className="space-y-5">
              {/* Top Bar */}
              <div className="rounded-2xl bg-zinc-900/90 border border-zinc-800 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setStudentsSubView("registry")}
                    className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer ${
                      studentsSubView === "registry"
                        ? "bg-indigo-500 text-white"
                        : "bg-zinc-950 text-zinc-400 hover:text-white border border-zinc-800"
                    }`}
                  >
                    Cadastro de Alunos ({students.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setStudentsSubView("payments")}
                    className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer ${
                      studentsSubView === "payments"
                        ? "bg-indigo-500 text-white"
                        : "bg-zinc-950 text-zinc-400 hover:text-white border border-zinc-800"
                    }`}
                  >
                    Valores & Mensalidades
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="relative min-w-[200px] flex-1 sm:flex-initial">
                    <Search className="h-4 w-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={studentSearch}
                      onChange={(e) => setStudentSearch(e.target.value)}
                      placeholder="Buscar aluno ou e-mail..."
                      className="w-full bg-zinc-950 border border-zinc-700 rounded-xl pl-9 pr-3 h-10 text-xs font-bold text-white placeholder-zinc-500 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                  <Button
                    type="button"
                    onClick={() => openCreateStudentModal()}
                    className="bg-indigo-500 hover:bg-indigo-400 text-white font-black text-xs uppercase rounded-xl h-10 px-4 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="h-4 w-4" />
                    <span>Novo Aluno</span>
                  </Button>
                </div>
              </div>

              {studentsSubView === "registry" ? (
                filteredStudentsRegistry.length === 0 ? (
                  <div className="rounded-3xl bg-zinc-900/70 border border-dashed border-zinc-700 p-10 text-center space-y-3">
                    <Users className="h-10 w-10 text-indigo-400 mx-auto" />
                    <h4 className="text-lg font-black text-white">
                      Nenhum aluno cadastrado em Inglês ainda
                    </h4>
                    <p className="text-xs text-zinc-400 max-w-md mx-auto">
                      Cadastre seus alunos manualmente informando o e-mail IMO para liberar automaticamente a Trilha 1 (Videoaulas + PDFs) e controlar valores e horários.
                    </p>
                    <Button
                      type="button"
                      onClick={() => openCreateStudentModal()}
                      className="bg-indigo-500 hover:bg-indigo-400 text-white font-black text-xs uppercase rounded-xl h-10 px-5 cursor-pointer"
                    >
                      Cadastrar Primeiro Aluno
                    </Button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {filteredStudentsRegistry.map((student) => (
                      <div
                        key={student.id}
                        className="rounded-2xl bg-zinc-900/90 border border-zinc-800 p-5 space-y-4"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5 mb-1">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                                  student.status === "Ativo"
                                    ? "bg-emerald-500/20 text-emerald-300"
                                    : student.status === "Pausado"
                                      ? "bg-amber-500/20 text-amber-300"
                                      : "bg-zinc-700 text-zinc-300"
                                }`}
                              >
                                {student.status}
                              </span>
                              <span className="px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-200 text-[10px] font-black uppercase">
                                {student.level}
                              </span>
                              {student.hasRecordedAccess !== false && (
                                <span className="px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-300 text-[10px] font-bold">
                                  Trilha 1 Liberada
                                </span>
                              )}
                            </div>
                            <h4 className="text-base font-black text-white truncate">
                              {student.name}
                            </h4>
                            <p className="text-xs text-zinc-400 truncate">
                              {student.email}
                              {student.phone ? ` • ${student.phone}` : ""}
                            </p>
                          </div>

                          <div className="text-right shrink-0">
                            <p className="text-sm font-black text-indigo-300 tabular-nums">
                              {formatBRL(student.tuitionValue)}
                            </p>
                            <p className="text-[10px] font-bold text-zinc-400 uppercase">
                              {student.billingType === "por_aula"
                                ? "Por Aula"
                                : student.billingType === "pacote"
                                  ? "Pacote"
                                  : `Mensal • Dia ${student.dueDay || 10}`}
                            </p>
                          </div>
                        </div>

                        <div className="text-xs text-zinc-300 space-y-1.5">
                          <p>
                            <strong>Modalidade:</strong> {student.modality}
                          </p>
                          {student.weeklySlots && student.weeklySlots.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                              {student.weeklySlots.map((slotId) => {
                                const parsed = parseSlotDocId(slotId);
                                if (!parsed) return null;
                                return (
                                  <span
                                    key={slotId}
                                    className="px-2 py-0.5 rounded-lg bg-zinc-950 border border-zinc-700 text-[11px] font-bold text-zinc-200"
                                  >
                                    {parsed.day} • {parsed.hourRange}
                                  </span>
                                );
                              })}
                            </div>
                          )}
                          {student.notes && (
                            <p className="text-[11px] text-zinc-400 italic">
                              {student.notes}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center justify-end gap-2 pt-2 border-t border-zinc-800">
                          <Button
                            type="button"
                            onClick={() => openEditStudentModal(student)}
                            className="bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-bold rounded-xl h-9 px-3.5 flex items-center gap-1.5 cursor-pointer"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            <span>Editar</span>
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            onClick={() => handleDeleteStudent(student)}
                            className="text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 text-xs font-bold rounded-xl h-9 px-3 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )
              ) : (
                /* Monthly Finance View */
                <div className="space-y-4">
                  <div className="rounded-2xl bg-zinc-900/90 border border-zinc-800 p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        onClick={() =>
                          setSelectedCompetenceMonth((m) => shiftMonthKey(m, -1))
                        }
                        className="bg-zinc-800 hover:bg-zinc-700 text-white rounded-xl h-10 px-3 cursor-pointer"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </Button>
                      <div className="px-4 py-2 rounded-xl bg-zinc-950 border border-zinc-700 text-xs sm:text-sm font-black text-white uppercase">
                        {formatMonthLabel(selectedCompetenceMonth)}
                      </div>
                      <Button
                        type="button"
                        onClick={() =>
                          setSelectedCompetenceMonth((m) => shiftMonthKey(m, 1))
                        }
                        className="bg-zinc-800 hover:bg-zinc-700 text-white rounded-xl h-10 px-3 cursor-pointer"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </Button>
                    </div>

                    <div className="grid grid-cols-3 gap-2.5">
                      <div className="rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-2">
                        <span className="text-[10px] font-black uppercase text-zinc-400 block">
                          Previsto
                        </span>
                        <span className="text-sm font-black text-white tabular-nums">
                          {formatBRL(financialKpis.expected)}
                        </span>
                      </div>
                      <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-3 py-2">
                        <span className="text-[10px] font-black uppercase text-emerald-300 block">
                          Recebido
                        </span>
                        <span className="text-sm font-black text-emerald-200 tabular-nums">
                          {formatBRL(financialKpis.received)}
                        </span>
                      </div>
                      <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 px-3 py-2">
                        <span className="text-[10px] font-black uppercase text-amber-300 block">
                          Pendente
                        </span>
                        <span className="text-sm font-black text-amber-200 tabular-nums">
                          {formatBRL(financialKpis.pending)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    {financialRows.length === 0 ? (
                      <div className="rounded-2xl bg-zinc-900/70 border border-zinc-800 p-8 text-center text-xs text-zinc-400">
                        Nenhum aluno ativo encontrado para faturamento.
                      </div>
                    ) : (
                      financialRows.map((row) => (
                        <div
                          key={row.student.id}
                          className="rounded-2xl bg-zinc-900/90 border border-zinc-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="space-y-0.5 min-w-0">
                            <p className="text-sm font-black text-white truncate">
                              {row.student.name}
                            </p>
                            <p className="text-xs text-zinc-400">
                              {row.student.modality} • {row.student.level}
                              {row.student.billingType === "por_aula"
                                ? ` • ${row.lessonsCount} aula(s) no mês`
                                : ` • Venc. dia ${row.student.dueDay || 10}`}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2.5">
                            {row.beforeFirstDue ? (
                              <span className="px-3 py-1 rounded-xl bg-zinc-800 text-zinc-400 text-xs font-bold">
                                Início em{" "}
                                {formatShortMonthName(
                                  row.effectiveFirstDue || selectedCompetenceMonth
                                )}
                              </span>
                            ) : (
                              <>
                                <div className="text-right mr-1">
                                  <p className="text-sm font-black text-white tabular-nums">
                                    {formatBRL(row.expectedAmount)}
                                  </p>
                                  <span
                                    className={`text-[10px] font-black uppercase ${
                                      row.status === "pago"
                                        ? "text-emerald-400"
                                        : row.status === "parcial"
                                          ? "text-sky-400"
                                          : "text-amber-400"
                                    }`}
                                  >
                                    {row.status === "pago"
                                      ? `Pago (${formatBRL(row.paidAmount)})`
                                      : row.status === "parcial"
                                        ? `Parcial (${formatBRL(row.paidAmount)})`
                                        : "Pendente"}
                                  </span>
                                </div>

                                {row.status !== "pago" ? (
                                  <Button
                                    type="button"
                                    onClick={() => handleQuickMarkPaid(row)}
                                    className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black uppercase rounded-xl h-9 px-3 cursor-pointer"
                                  >
                                    Confirmar Pago
                                  </Button>
                                ) : (
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    onClick={() => handleQuickReopenPayment(row)}
                                    className="text-zinc-400 hover:text-white text-xs font-bold rounded-xl h-9 px-3 cursor-pointer"
                                  >
                                    Reabrir
                                  </Button>
                                )}

                                <Button
                                  type="button"
                                  onClick={() => openPaymentEditorModal(row)}
                                  className="bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-bold rounded-xl h-9 px-3 cursor-pointer"
                                >
                                  Editar
                                </Button>
                              </>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* SUB-TAB: VIDEOAULAS & PDFs (TRILHA 1) */}
          {managerTab === "lessons" && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-zinc-900/90 border border-zinc-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-black text-white">
                    Trilha 1 • Videoaulas Gravadas ("Inglês com Música")
                  </h3>
                  <p className="text-xs text-zinc-400">
                    Organize temporadas de 4 a 6 aulas curtas (8–12 min) com análise de refrão, pronúncia (Connected Speech), PDF de apoio e link externo da faixa original.
                  </p>
                </div>
                <Button
                  type="button"
                  onClick={openCreateLessonModal}
                  className="bg-indigo-500 hover:bg-indigo-400 text-white font-black text-xs uppercase rounded-xl h-10 px-4 flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
                >
                  <Plus className="h-4 w-4" />
                  <span>Nova Videoaula</span>
                </Button>
              </div>

              {lessons.length === 0 ? (
                <div className="rounded-3xl bg-zinc-900/70 border border-dashed border-zinc-700 p-10 text-center space-y-3">
                  <Film className="h-10 w-10 text-indigo-400 mx-auto" />
                  <h4 className="text-lg font-black text-white">
                    Nenhuma videoaula cadastrada
                  </h4>
                  <p className="text-xs text-zinc-400 max-w-md mx-auto">
                    Cadastre a primeira videoaula com link (YouTube, Google Drive ou Vimeo), PDF de apoio e faixa original no Spotify/YouTube.
                  </p>
                  <Button
                    type="button"
                    onClick={openCreateLessonModal}
                    className="bg-indigo-500 hover:bg-indigo-400 text-white font-black text-xs uppercase rounded-xl h-10 px-5 cursor-pointer"
                  >
                    Adicionar Primeira Videoaula
                  </Button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {lessons.map((lesson) => (
                    <div
                      key={lesson.id}
                      className="rounded-2xl bg-zinc-900/90 border border-zinc-800 p-5 flex flex-col justify-between gap-4"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300">
                            {lesson.level} • {lesson.durationMin} min
                          </span>
                          <span
                            className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${
                              lesson.published
                                ? "bg-emerald-500/20 text-emerald-300"
                                : "bg-amber-500/20 text-amber-300"
                            }`}
                          >
                            {lesson.published ? "Publicada" : "Rascunho"}
                          </span>
                        </div>
                        <p className="text-[11px] font-bold text-indigo-400 truncate">
                          {lesson.season} • Aula {lesson.order}
                        </p>
                        <h4 className="text-base font-black text-white leading-snug">
                          {lesson.title}
                        </h4>
                        <p className="text-xs text-zinc-300 truncate">
                          {lesson.songTitle} — {lesson.artistName}
                        </p>
                        <p className="text-[11px] text-zinc-400">
                          Acesso:{" "}
                          <strong className="text-zinc-200">
                            {lesson.accessType === "free_imo"
                              ? "Prévia Gratuita IMO"
                              : "Exclusivo Alunos de Inglês"}
                          </strong>
                        </p>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-3 border-t border-zinc-800">
                        <Button
                          type="button"
                          onClick={() => setPlayingLesson(lesson)}
                          className="bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-bold rounded-xl h-9 px-3 cursor-pointer"
                        >
                          Prévia
                        </Button>
                        <div className="flex items-center gap-1.5">
                          <Button
                            type="button"
                            onClick={() => openEditLessonModal(lesson)}
                            className="bg-indigo-500/20 hover:bg-indigo-500 text-indigo-200 hover:text-white text-xs font-bold rounded-xl h-9 px-3 cursor-pointer"
                          >
                            Editar
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            onClick={() => handleDeleteLesson(lesson)}
                            className="text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 rounded-xl h-9 px-2.5 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* SUB-TAB: QUADRO DE PRESENÇA (INGLÊS IMO) */}
          {managerTab === "attendance" && (
            <AttendanceSheetBoard
              schoolVariant="english"
              schoolTitle="IMO • Aulas de Inglês"
              schoolSubtitle={`Diário de Classe • ${settings.teacherName} (${settings.levelRangeLabel})`}
              logoUrl="https://i.ibb.co/WpdzQc0m/Untitled-design-1.jpg"
              teacherLabel={settings.teacherName || "Teacher Milenne"}
              turmaLabel="Alunos de Inglês IMO"
              students={attendanceRows}
              closures={closuresMap}
              onSetAttendance={handleSetAttendance}
              onToggleClosure={handleToggleClosure}
            />
          )}

          {/* SUB-TAB: SALA ONLINE AO VIVO (TEACHER MILENNE) */}
          {managerTab === "studio" && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-zinc-900/90 border border-emerald-500/35 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-black text-white flex items-center gap-2">
                    <Video className="h-4 w-4 text-emerald-400" />
                    <span>Estúdio Online Ao Vivo • {settings.teacherName || "Teacher Milenne"}</span>
                  </h3>
                  <p className="text-xs text-zinc-400">
                    Transmita ao vivo com câmera, áudio do aparelho, PDFs compartilhados entre as telas, gravação, chat e convite direto para seus alunos de inglês.
                  </p>
                </div>
                <span className="px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 text-[10px] font-black uppercase tracking-wider shrink-0">
                  Sala Exclusiva Inglês
                </span>
              </div>

              <VirtualStudio
                currentUser={{
                  uid: currentUser.uid,
                  email: currentUser.email,
                  name: currentUser.name || settings.teacherName || "Teacher Milenne",
                  role: currentUser.role,
                }}
                isTeacherOverride={true}
                roomCollectionName="english_live_rooms"
                roomIdPrefix="english-aula-"
                roomSessionStorageKey="imo_english_received_room_id"
                studentsOverride={englishStudioStudents}
                appBooklets={englishBooklets}
                useDefaultBooklets={false}
                fullBookAccessOverride={true}
                studioTitle="Estúdio Ao Vivo • Inglês IMO"
                teacherDisplayName={settings.teacherName || "Teacher Milenne"}
                teacherRoleLabel={settings.teacherName || "Teacher Milenne"}
                teacherShortLabel={settings.teacherName || "Teacher Milenne"}
                materialLabel="PDFs & Materiais de Inglês"
                shortBrandLabel="Inglês IMO"
                hideInstrumentsAndMetronome={true}
                hideScore={true}
                hideTuner={true}
                devicePdfOnly={true}
              />
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* MODALS                                                              */}
      {/* =================================================================== */}

      {/* Video Player Modal */}
      {playingLesson && (
        <div className="fixed inset-0 z-[150] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/85 backdrop-blur-sm"
            onClick={() => setPlayingLesson(null)}
          />
          <div className="relative z-10 w-full max-w-4xl bg-zinc-900 border border-indigo-500/35 rounded-3xl p-5 sm:p-6 shadow-2xl space-y-4 text-white max-h-[92vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[11px] font-black uppercase tracking-wider text-indigo-300">
                  {playingLesson.season} • Nível {playingLesson.level} •{" "}
                  {playingLesson.durationMin} min
                </p>
                <h3 className="text-xl font-black mt-0.5">
                  {playingLesson.title}
                </h3>
                <p className="text-xs text-zinc-400">
                  Música analisada: {playingLesson.songTitle} —{" "}
                  {playingLesson.artistName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPlayingLesson(null)}
                className="p-2 rounded-full text-zinc-400 hover:text-white hover:bg-zinc-800 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {(() => {
              const media = resolveEmbedMedia(playingLesson.videoUrl);
              if (!media) return null;
              if (media.kind === "iframe") {
                return (
                  <div className="aspect-video w-full rounded-2xl overflow-hidden bg-black border border-zinc-800">
                    <iframe
                      src={media.src}
                      title={playingLesson.title}
                      className="w-full h-full border-none"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    />
                  </div>
                );
              }
              if (media.kind === "video") {
                return (
                  <video
                    controls
                    src={media.src}
                    className="w-full aspect-video rounded-2xl bg-black border border-zinc-800"
                  />
                );
              }
              return (
                <div className="rounded-2xl bg-zinc-950 border border-zinc-800 p-6 text-center space-y-3">
                  <p className="text-sm text-zinc-300">
                    Este vídeo abre em player externo seguro.
                  </p>
                  <a
                    href={media.src}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white text-xs font-black uppercase"
                  >
                    <span>Assistir Videoaula</span>
                    <ExternalLink className="h-4 w-4" />
                  </a>
                </div>
              );
            })()}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              {playingLesson.connectedSpeechNotes && (
                <div className="rounded-2xl bg-zinc-950 border border-zinc-800 p-4 space-y-1">
                  <p className="font-black uppercase text-indigo-300 text-[10px]">
                    Pronúncia (Connected Speech)
                  </p>
                  <p className="text-zinc-200 whitespace-pre-wrap">
                    {playingLesson.connectedSpeechNotes}
                  </p>
                </div>
              )}
              {playingLesson.vocabularyNotes && (
                <div className="rounded-2xl bg-zinc-950 border border-zinc-800 p-4 space-y-1">
                  <p className="font-black uppercase text-indigo-300 text-[10px]">
                    Vocabulário & Expressões Idiomáticas
                  </p>
                  <p className="text-zinc-200 whitespace-pre-wrap">
                    {playingLesson.vocabularyNotes}
                  </p>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-zinc-800">
              {playingLesson.originalTrackUrl ? (
                <a
                  href={playingLesson.originalTrackUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600/20 hover:bg-emerald-600 text-emerald-300 hover:text-white border border-emerald-500/35 text-xs font-black uppercase transition-colors"
                >
                  <Headphones className="h-4 w-4" />
                  <span>Ouvir Faixa Original (Spotify / YouTube)</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              ) : (
                <div />
              )}

              {playingLesson.pdfUrl && (
                <Button
                  type="button"
                  onClick={() => {
                    const target = playingLesson;
                    setPlayingLesson(null);
                    setViewingPdfLesson(target);
                  }}
                  className="bg-indigo-500 hover:bg-indigo-400 text-white text-xs font-black uppercase rounded-xl h-10 px-4 flex items-center gap-1.5 cursor-pointer"
                >
                  <FileText className="h-4 w-4" />
                  <span>Abrir PDF de Apoio</span>
                </Button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* PDF Support Viewer Modal */}
      {viewingPdfLesson && viewingPdfLesson.pdfUrl && (
        <div className="fixed inset-0 z-[155] bg-black/95 flex flex-col">
          <div className="bg-zinc-900 border-b border-zinc-800 p-4 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-[10px] font-black uppercase text-indigo-300">
                PDF de Apoio • Letra Comentada + Exercício Rápido
              </p>
              <h4 className="text-sm sm:text-base font-black text-white truncate">
                {viewingPdfLesson.title} ({viewingPdfLesson.songTitle})
              </h4>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <a
                href={viewingPdfLesson.pdfUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3.5 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-bold text-white flex items-center gap-1.5"
              >
                <span>Abrir em Nova Guia</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
              <button
                type="button"
                onClick={() => setViewingPdfLesson(null)}
                className="p-2 rounded-xl bg-zinc-800 hover:bg-rose-600 text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
          <div className="flex-1 bg-zinc-950">
            <iframe
              src={resolvePdfPreviewUrl(viewingPdfLesson.pdfUrl)}
              title={`PDF ${viewingPdfLesson.title}`}
              className="w-full h-full border-none"
            />
          </div>
        </div>
      )}

      {/* Student Booking Request Modal */}
      {bookingModalOpen && (
        <div className="fixed inset-0 z-[140] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/75 backdrop-blur-sm"
            onClick={() => setBookingModalOpen(false)}
          />
          <form
            onSubmit={handleSubmitBookingRequest}
            className="relative z-10 w-full max-w-lg bg-zinc-900 border border-indigo-500/35 rounded-3xl p-6 shadow-2xl space-y-4 text-white max-h-[90vh] overflow-y-auto"
          >
            <button
              type="button"
              onClick={() => setBookingModalOpen(false)}
              className="absolute right-4 top-4 text-zinc-400 hover:text-white p-1.5 rounded-full hover:bg-zinc-800 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>

            <div>
              <span className="text-[10px] font-black uppercase tracking-wider bg-indigo-500/20 text-indigo-300 px-2.5 py-0.5 rounded-full">
                Aulas de Inglês IMO
              </span>
              <h3 className="text-lg font-black mt-2">
                Solicitar Aula / Matrícula com {settings.teacherName}
              </h3>
              <p className="text-xs text-zinc-400 mt-1">
                Valores e confirmação de vaga são combinados diretamente na aba de Inglês após seu envio.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="space-y-1">
                <label className="font-bold text-zinc-300">Modalidade</label>
                <select
                  value={bookingForm.modality}
                  onChange={(e) =>
                    setBookingForm((f) => ({
                      ...f,
                      modality: e.target.value as EnglishModality,
                    }))
                  }
                  className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3 h-10 font-bold text-white"
                >
                  {MODALITY_OPTIONS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="font-bold text-zinc-300">Seu Nível Atual</label>
                <select
                  value={bookingForm.level}
                  onChange={(e) =>
                    setBookingForm((f) => ({
                      ...f,
                      level: e.target.value as EnglishLevel,
                    }))
                  }
                  className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3 h-10 font-bold text-white"
                >
                  {LEVEL_OPTIONS.map((lv) => (
                    <option key={lv.value} value={lv.value}>
                      {lv.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="font-bold text-zinc-300">Dia Preferido</label>
                <select
                  value={bookingForm.preferredDay}
                  onChange={(e) =>
                    setBookingForm((f) => ({
                      ...f,
                      preferredDay: e.target.value,
                    }))
                  }
                  className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3 h-10 font-bold text-white"
                >
                  <option value="">Flexível / A combinar</option>
                  {SCHOOL_DAYS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="font-bold text-zinc-300">Horário Preferido</label>
                <select
                  value={bookingForm.preferredHourRange}
                  onChange={(e) =>
                    setBookingForm((f) => ({
                      ...f,
                      preferredHourRange: e.target.value,
                    }))
                  }
                  className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3 h-10 font-bold text-white"
                >
                  <option value="">Flexível / A combinar</option>
                  {SCHOOL_HOUR_RANGES.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1 text-xs">
              <label className="font-bold text-zinc-300">WhatsApp para Contato</label>
              <input
                type="text"
                value={bookingForm.phone}
                onChange={(e) =>
                  setBookingForm((f) => ({ ...f, phone: e.target.value }))
                }
                placeholder="(11) 99999-9999"
                className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3.5 h-10 font-bold text-white"
              />
            </div>

            <div className="space-y-1 text-xs">
              <label className="font-bold text-zinc-300">
                Objetivo (música, conversação, viagem, letras...)
              </label>
              <textarea
                rows={3}
                value={bookingForm.notes}
                onChange={(e) =>
                  setBookingForm((f) => ({ ...f, notes: e.target.value }))
                }
                placeholder="Conte um pouco sobre seu objetivo com o inglês..."
                className="w-full bg-zinc-950 border border-zinc-700 rounded-xl p-3 text-white resize-none"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              {toBrazilWhatsAppHref(settings.whatsappNumber) ? (
                <a
                  href={toBrazilWhatsAppHref(
                    settings.whatsappNumber,
                    `Olá Teacher Milenne! Quero tirar dúvidas sobre aulas de inglês (${bookingForm.modality}).`
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-black text-emerald-300 hover:text-emerald-200 underline"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  <span>Falar com Teacher Milenne</span>
                </a>
              ) : (
                <span />
              )}
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setBookingModalOpen(false)}
                  className="text-zinc-400 text-xs font-bold rounded-xl"
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  disabled={isSubmittingBooking}
                  className="bg-indigo-500 hover:bg-indigo-400 text-white font-black text-xs uppercase rounded-xl px-5 h-10 cursor-pointer"
                >
                  {isSubmittingBooking ? "Enviando..." : "Enviar Solicitação"}
                </Button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Manager: Create/Edit Video Lesson Modal */}
      {lessonModalOpen && (
        <div className="fixed inset-0 z-[140] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/75 backdrop-blur-sm"
            onClick={() => setLessonModalOpen(false)}
          />
          <form
            onSubmit={handleSaveLesson}
            className="relative z-10 w-full max-w-2xl bg-zinc-900 border border-indigo-500/35 rounded-3xl p-6 shadow-2xl space-y-4 text-white max-h-[92vh] overflow-y-auto"
          >
            <button
              type="button"
              onClick={() => setLessonModalOpen(false)}
              className="absolute right-4 top-4 text-zinc-400 hover:text-white p-1.5 rounded-full hover:bg-zinc-800 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>

            <h3 className="text-lg font-black">
              {editingLesson
                ? "Editar Videoaula (Trilha 1)"
                : "Nova Videoaula • Inglês com Música"}
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="sm:col-span-2 space-y-1">
                <label className="font-bold text-zinc-300">
                  Temporada / Módulo *
                </label>
                <input
                  type="text"
                  required
                  value={lessonForm.season}
                  onChange={(e) =>
                    setLessonForm((f) => ({ ...f, season: e.target.value }))
                  }
                  placeholder="Ex: Temporada 1 • Clássicos do Rock"
                  className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3 h-10 font-bold text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="font-bold text-zinc-300">Nº da Aula</label>
                <input
                  type="number"
                  min={1}
                  value={lessonForm.order}
                  onChange={(e) =>
                    setLessonForm((f) => ({ ...f, order: e.target.value }))
                  }
                  className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3 h-10 font-bold text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="sm:col-span-2 space-y-1">
                <label className="font-bold text-zinc-300">
                  Título da Aula *
                </label>
                <input
                  type="text"
                  required
                  value={lessonForm.title}
                  onChange={(e) =>
                    setLessonForm((f) => ({ ...f, title: e.target.value }))
                  }
                  placeholder="Ex: Connected Speech no Refrão"
                  className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3 h-10 font-bold text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="font-bold text-zinc-300">Duração (min)</label>
                <input
                  type="number"
                  min={1}
                  max={180}
                  value={lessonForm.durationMin}
                  onChange={(e) =>
                    setLessonForm((f) => ({ ...f, durationMin: e.target.value }))
                  }
                  className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3 h-10 font-bold text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="space-y-1">
                <label className="font-bold text-zinc-300">Música *</label>
                <input
                  type="text"
                  required
                  value={lessonForm.songTitle}
                  onChange={(e) =>
                    setLessonForm((f) => ({ ...f, songTitle: e.target.value }))
                  }
                  placeholder="Ex: Come Together"
                  className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3 h-10 font-bold text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="font-bold text-zinc-300">Artista / Banda</label>
                <input
                  type="text"
                  value={lessonForm.artistName}
                  onChange={(e) =>
                    setLessonForm((f) => ({ ...f, artistName: e.target.value }))
                  }
                  placeholder="Ex: The Beatles"
                  className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3 h-10 font-bold text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="font-bold text-zinc-300">Nível</label>
                <select
                  value={lessonForm.level}
                  onChange={(e) =>
                    setLessonForm((f) => ({
                      ...f,
                      level: e.target.value as EnglishLevel,
                    }))
                  }
                  className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3 h-10 font-bold text-white"
                >
                  {LEVEL_OPTIONS.map((lv) => (
                    <option key={lv.value} value={lv.value}>
                      {lv.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 text-xs">
              <div className="space-y-1">
                <label className="font-bold text-zinc-300">
                  Link do Vídeo (YouTube, Google Drive ou Vimeo) *
                </label>
                <input
                  type="url"
                  required
                  value={lessonForm.videoUrl}
                  onChange={(e) =>
                    setLessonForm((f) => ({ ...f, videoUrl: e.target.value }))
                  }
                  placeholder="https://www.youtube.com/watch?v=... ou https://drive.google.com/file/d/..."
                  className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3 h-10 font-bold text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-bold text-zinc-300">
                    Link do PDF de Apoio (Letra + Exercício)
                  </label>
                  <input
                    type="url"
                    value={lessonForm.pdfUrl}
                    onChange={(e) =>
                      setLessonForm((f) => ({ ...f, pdfUrl: e.target.value }))
                    }
                    placeholder="https://drive.google.com/file/d/..."
                    className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3 h-10 font-bold text-white"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-bold text-zinc-300">
                    Faixa Original (Spotify / YouTube — Direitos Autorais)
                  </label>
                  <input
                    type="url"
                    value={lessonForm.originalTrackUrl}
                    onChange={(e) =>
                      setLessonForm((f) => ({
                        ...f,
                        originalTrackUrl: e.target.value,
                      }))
                    }
                    placeholder="https://open.spotify.com/track/..."
                    className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3 h-10 font-bold text-white"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="space-y-1">
                <label className="font-bold text-zinc-300">
                  Dicas de Pronúncia (Connected Speech)
                </label>
                <textarea
                  rows={2}
                  value={lessonForm.connectedSpeechNotes}
                  onChange={(e) =>
                    setLessonForm((f) => ({
                      ...f,
                      connectedSpeechNotes: e.target.value,
                    }))
                  }
                  className="w-full bg-zinc-950 border border-zinc-700 rounded-xl p-2.5 text-white resize-none"
                />
              </div>
              <div className="space-y-1">
                <label className="font-bold text-zinc-300">
                  Vocabulário & Expressões
                </label>
                <textarea
                  rows={2}
                  value={lessonForm.vocabularyNotes}
                  onChange={(e) =>
                    setLessonForm((f) => ({
                      ...f,
                      vocabularyNotes: e.target.value,
                    }))
                  }
                  className="w-full bg-zinc-950 border border-zinc-700 rounded-xl p-2.5 text-white resize-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs items-center">
              <div className="space-y-1">
                <label className="font-bold text-zinc-300">Quem pode assistir</label>
                <select
                  value={lessonForm.accessType}
                  onChange={(e) =>
                    setLessonForm((f) => ({
                      ...f,
                      accessType: e.target.value as "free_imo" | "enrolled_only",
                    }))
                  }
                  className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3 h-10 font-bold text-white"
                >
                  <option value="enrolled_only">
                    Exclusivo Alunos de Inglês
                  </option>
                  <option value="free_imo">
                    Prévia Gratuita (Todos os usuários do IMO)
                  </option>
                </select>
              </div>

              <label className="flex items-center gap-2.5 pt-4 cursor-pointer">
                <input
                  type="checkbox"
                  checked={lessonForm.published}
                  onChange={(e) =>
                    setLessonForm((f) => ({ ...f, published: e.target.checked }))
                  }
                  className="h-4 w-4 rounded accent-indigo-500"
                />
                <span className="font-bold text-zinc-200">
                  Publicada (visível na aba de Inglês)
                </span>
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setLessonModalOpen(false)}
                className="text-zinc-400 text-xs font-bold rounded-xl"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={isSavingLesson}
                className="bg-indigo-500 hover:bg-indigo-400 text-white font-black text-xs uppercase rounded-xl px-5 h-10 cursor-pointer"
              >
                {isSavingLesson ? "Salvando..." : "Salvar Videoaula"}
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* Manager: Create/Edit Student & Manual Pricing Modal */}
      {studentModalOpen && (
        <div className="fixed inset-0 z-[140] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/75 backdrop-blur-sm"
            onClick={() => setStudentModalOpen(false)}
          />
          <form
            onSubmit={handleSaveStudent}
            className="relative z-10 w-full max-w-2xl bg-zinc-900 border border-indigo-500/35 rounded-3xl p-6 shadow-2xl space-y-4 text-white max-h-[92vh] overflow-y-auto"
          >
            <button
              type="button"
              onClick={() => setStudentModalOpen(false)}
              className="absolute right-4 top-4 text-zinc-400 hover:text-white p-1.5 rounded-full hover:bg-zinc-800 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>

            <h3 className="text-lg font-black">
              {editingStudent
                ? `Editar Aluno • ${editingStudent.name}`
                : "Novo Cadastro Manual • Aulas de Inglês"}
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="space-y-1">
                <label className="font-bold text-zinc-300">Nome Completo *</label>
                <input
                  type="text"
                  required
                  value={studentForm.name}
                  onChange={(e) =>
                    setStudentForm((f) => ({ ...f, name: e.target.value }))
                  }
                  className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3 h-10 font-bold text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="font-bold text-zinc-300">
                  E-mail IMO do Aluno * (libera videoaulas)
                </label>
                <input
                  type="email"
                  required
                  value={studentForm.email}
                  onChange={(e) =>
                    setStudentForm((f) => ({ ...f, email: e.target.value }))
                  }
                  placeholder="aluno@email.com"
                  className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3 h-10 font-bold text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="font-bold text-zinc-300">WhatsApp / Telefone</label>
                <input
                  type="text"
                  value={studentForm.phone}
                  onChange={(e) =>
                    setStudentForm((f) => ({ ...f, phone: e.target.value }))
                  }
                  className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3 h-10 font-bold text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="font-bold text-zinc-300">Status</label>
                <select
                  value={studentForm.status}
                  onChange={(e) =>
                    setStudentForm((f) => ({
                      ...f,
                      status: e.target.value as "Ativo" | "Pausado" | "Encerrado",
                    }))
                  }
                  className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3 h-10 font-bold text-white"
                >
                  <option value="Ativo">Ativo</option>
                  <option value="Pausado">Pausado</option>
                  <option value="Encerrado">Encerrado</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="font-bold text-zinc-300">Modalidade</label>
                <select
                  value={studentForm.modality}
                  onChange={(e) =>
                    setStudentForm((f) => ({
                      ...f,
                      modality: e.target.value as EnglishModality,
                    }))
                  }
                  className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3 h-10 font-bold text-white"
                >
                  {MODALITY_OPTIONS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="font-bold text-zinc-300">Nível</label>
                <select
                  value={studentForm.level}
                  onChange={(e) =>
                    setStudentForm((f) => ({
                      ...f,
                      level: e.target.value as EnglishLevel,
                    }))
                  }
                  className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3 h-10 font-bold text-white"
                >
                  {LEVEL_OPTIONS.map((lv) => (
                    <option key={lv.value} value={lv.value}>
                      {lv.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Manual Values */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs pt-2 border-t border-zinc-800">
              <div className="space-y-1">
                <label className="font-bold text-zinc-300">Cobrança</label>
                <select
                  value={studentForm.billingType}
                  onChange={(e) =>
                    setStudentForm((f) => ({
                      ...f,
                      billingType: e.target.value as EnglishBillingType,
                    }))
                  }
                  className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3 h-10 font-bold text-white"
                >
                  <option value="mensal">Mensalidade Fixa</option>
                  <option value="por_aula">Por Aula Realizada</option>
                  <option value="pacote">Pacote / Temporada</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="font-bold text-zinc-300">Valor (R$)</label>
                <input
                  type="text"
                  required
                  value={studentForm.tuitionValue}
                  onChange={(e) =>
                    setStudentForm((f) => ({ ...f, tuitionValue: e.target.value }))
                  }
                  className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3 h-10 font-bold text-white tabular-nums"
                />
              </div>

              <div className="space-y-1">
                <label className="font-bold text-zinc-300">Dia Vencimento</label>
                <input
                  type="number"
                  min={1}
                  max={31}
                  value={studentForm.dueDay}
                  onChange={(e) =>
                    setStudentForm((f) => ({ ...f, dueDay: e.target.value }))
                  }
                  className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3 h-10 font-bold text-white"
                />
              </div>
            </div>

            <DueMonthPicker
              variant="english"
              label="Primeiro Mês de Cobrança"
              value={studentForm.firstDueMonth}
              onChange={(next) =>
                setStudentForm((f) => ({ ...f, firstDueMonth: next }))
              }
            />

            <label className="flex items-center gap-2.5 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={studentForm.hasRecordedAccess}
                onChange={(e) =>
                  setStudentForm((f) => ({
                    ...f,
                    hasRecordedAccess: e.target.checked,
                  }))
                }
                className="h-4 w-4 rounded accent-indigo-500"
              />
              <span className="font-bold text-zinc-200">
                Liberar acesso às Videoaulas Gravadas e PDFs de Apoio (Trilha 1)
              </span>
            </label>

            {/* Weekly Slots Builder */}
            <div className="space-y-2 pt-2 border-t border-zinc-800 text-xs">
              <label className="font-bold text-zinc-300 block">
                Horários Fixos na Grade da Teacher Milenne
              </label>
              <div className="flex flex-wrap gap-2">
                <select
                  value={slotPickerDay}
                  onChange={(e) => setSlotPickerDay(e.target.value)}
                  className="bg-zinc-950 border border-zinc-700 rounded-xl px-3 h-9 font-bold text-white"
                >
                  {SCHOOL_DAYS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
                <select
                  value={slotPickerHour}
                  onChange={(e) => setSlotPickerHour(e.target.value)}
                  className="bg-zinc-950 border border-zinc-700 rounded-xl px-3 h-9 font-bold text-white"
                >
                  {SCHOOL_HOUR_RANGES.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
                <Button
                  type="button"
                  onClick={() => {
                    const id = getScheduleSlotDocId(slotPickerDay, slotPickerHour);
                    setStudentForm((f) => ({
                      ...f,
                      weeklySlots: f.weeklySlots.includes(id)
                        ? f.weeklySlots
                        : [...f.weeklySlots, id],
                    }));
                  }}
                  className="bg-indigo-500 hover:bg-indigo-400 text-white text-xs font-black rounded-xl h-9 px-3 cursor-pointer"
                >
                  + Adicionar Horário
                </Button>
              </div>

              {studentForm.weeklySlots.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {studentForm.weeklySlots.map((slotId) => {
                    const p = parseSlotDocId(slotId);
                    if (!p) return null;
                    return (
                      <span
                        key={slotId}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-500/20 border border-indigo-400/35 text-[11px] font-bold text-indigo-200"
                      >
                        <span>
                          {p.day} • {p.hourRange}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setStudentForm((f) => ({
                              ...f,
                              weeklySlots: f.weeklySlots.filter((x) => x !== slotId),
                            }))
                          }
                          className="hover:text-white cursor-pointer"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="space-y-1 text-xs">
              <label className="font-bold text-zinc-300">Observações</label>
              <textarea
                rows={2}
                value={studentForm.notes}
                onChange={(e) =>
                  setStudentForm((f) => ({ ...f, notes: e.target.value }))
                }
                className="w-full bg-zinc-950 border border-zinc-700 rounded-xl p-2.5 text-white resize-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setStudentModalOpen(false)}
                className="text-zinc-400 text-xs font-bold rounded-xl"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={isSavingStudent}
                className="bg-indigo-500 hover:bg-indigo-400 text-white font-black text-xs uppercase rounded-xl px-5 h-10 cursor-pointer"
              >
                {isSavingStudent ? "Salvando..." : "Salvar Aluno"}
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* Manager: Schedule Slot Editor Modal */}
      {activeSlotModal && (
        <div className="fixed inset-0 z-[140] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/75 backdrop-blur-sm"
            onClick={() => setActiveSlotModal(null)}
          />
          <form
            onSubmit={handleSaveScheduleSlot}
            className="relative z-10 w-full max-w-lg bg-zinc-900 border border-indigo-500/35 rounded-3xl p-6 shadow-2xl space-y-4 text-white max-h-[90vh] overflow-y-auto"
          >
            <button
              type="button"
              onClick={() => setActiveSlotModal(null)}
              className="absolute right-4 top-4 text-zinc-400 hover:text-white p-1.5 rounded-full hover:bg-zinc-800 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>

            <div>
              <span className="text-[10px] font-black uppercase tracking-wider bg-indigo-500/20 text-indigo-300 px-2.5 py-0.5 rounded-full">
                Agenda Separada • {settings.teacherName}
              </span>
              <h3 className="text-lg font-black mt-2">
                {activeSlotModal.day} • {activeSlotModal.hourRange}
              </h3>
            </div>

            <div className="space-y-1 text-xs">
              <label className="font-bold text-zinc-300">
                Disponibilidade Visível aos Alunos (sem dados privados)
              </label>
              <select
                value={slotSlotMode}
                onChange={(e) =>
                  setSlotSlotMode(e.target.value as EnglishSlotMode)
                }
                className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3 h-10 font-bold text-white"
              >
                <option value="disponivel_particular">
                  Disponível • Aula Particular
                </option>
                <option value="disponivel_dupla">
                  Disponível • Aula em Dupla (até 2 vagas)
                </option>
                <option value="ocupado">Aula Confirmada / Ocupado</option>
                <option value="bloqueado">Horário Indisponível / Pausa</option>
              </select>
            </div>

            {/* Assigned Students */}
            <div className="space-y-2 pt-2 border-t border-zinc-800 text-xs">
              <label className="font-bold text-zinc-300 block">
                Alunos Neste Horário
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <select
                  value={selectedStudentToAdd}
                  onChange={(e) => setSelectedStudentToAdd(e.target.value)}
                  className="flex-1 bg-zinc-950 border border-zinc-700 rounded-xl px-3 h-10 font-bold text-white"
                >
                  <option value="">Selecionar aluno cadastrado...</option>
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.level})
                    </option>
                  ))}
                </select>
                <Button
                  type="button"
                  onClick={handleAddStudentToSlot}
                  className="bg-indigo-500 hover:bg-indigo-400 text-white text-xs font-black rounded-xl h-10 px-4 cursor-pointer"
                >
                  Adicionar
                </Button>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={customStudentName}
                  onChange={(e) => setCustomStudentName(e.target.value)}
                  placeholder="Ou digite nome avulso / experimental..."
                  className="flex-1 bg-zinc-950 border border-zinc-700 rounded-xl px-3 h-9 font-bold text-white"
                />
                <label className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-300 cursor-pointer px-2">
                  <input
                    type="checkbox"
                    checked={markNewAsMakeup}
                    onChange={(e) => setMarkNewAsMakeup(e.target.checked)}
                    className="h-4 w-4 accent-sky-500"
                  />
                  <span>Reposição</span>
                </label>
              </div>

              {slotStudentIds.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  {slotStudentIds.map((entry) => {
                    const parsed = parseSlotStudentEntry(entry);
                    const stu = parsed.isCustom
                      ? null
                      : studentsById[parsed.baseId];
                    const name = parsed.isCustom
                      ? parsed.customName
                      : stu?.name || "Aluno";
                    return (
                      <div
                        key={entry}
                        className={`rounded-xl px-3 py-2 flex items-center justify-between gap-2 border ${
                          parsed.isMakeup
                            ? "bg-sky-500/20 border-sky-400/40"
                            : "bg-zinc-950 border-zinc-800"
                        }`}
                      >
                        <span className="font-bold truncate">
                          {parsed.isMakeup ? "[Reposição] " : ""}
                          {name}
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setSlotStudentIds((prev) =>
                                prev.map((x) =>
                                  x === entry ? toggleSlotEntryMakeup(x) : x
                                )
                              )
                            }
                            className="px-2 py-1 rounded-lg bg-zinc-800 hover:bg-sky-600 text-[10px] font-black uppercase cursor-pointer"
                          >
                            {parsed.isMakeup ? "Normal" : "Reposição"}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setSlotStudentIds((prev) =>
                                prev.filter((x) => x !== entry)
                              )
                            }
                            className="text-rose-400 hover:text-rose-300 p-1 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 text-xs">
              <div className="space-y-1">
                <label className="font-bold text-zinc-300">
                  Descrição Interna (ex: Conversação B1, Dupla A1)
                </label>
                <input
                  type="text"
                  value={slotActivity}
                  onChange={(e) => setSlotActivity(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3 h-10 font-bold text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="font-bold text-zinc-300">Anotações</label>
                <textarea
                  rows={2}
                  value={slotNotes}
                  onChange={(e) => setSlotNotes(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-700 rounded-xl p-2.5 text-white resize-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-2">
              <Button
                type="button"
                variant="ghost"
                disabled={isSavingSlot}
                onClick={handleClearScheduleSlot}
                className="text-rose-400 hover:text-rose-300 text-xs font-bold rounded-xl"
              >
                Limpar Horário
              </Button>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setActiveSlotModal(null)}
                  className="text-zinc-400 text-xs font-bold rounded-xl"
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  disabled={isSavingSlot}
                  className="bg-indigo-500 hover:bg-indigo-400 text-white font-black text-xs uppercase rounded-xl px-5 h-10 cursor-pointer"
                >
                  {isSavingSlot ? "Salvando..." : "Salvar Horário"}
                </Button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Manager: Payment Modal */}
      {paymentModalStudent && (
        <div className="fixed inset-0 z-[140] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/75 backdrop-blur-sm"
            onClick={() => setPaymentModalStudent(null)}
          />
          <form
            onSubmit={handleSavePaymentModal}
            className="relative z-10 w-full max-w-md bg-zinc-900 border border-indigo-500/35 rounded-3xl p-6 shadow-2xl space-y-4 text-white"
          >
            <button
              type="button"
              onClick={() => setPaymentModalStudent(null)}
              className="absolute right-4 top-4 text-zinc-400 hover:text-white p-1.5 rounded-full hover:bg-zinc-800 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>

            <div>
              <h3 className="text-lg font-black">
                {paymentModalStudent.student.name}
              </h3>
              <p className="text-xs text-zinc-400">
                Competência: {formatMonthLabel(selectedCompetenceMonth)} • Previsto:{" "}
                {formatBRL(paymentModalStudent.expectedAmount)}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="space-y-1">
                <label className="font-bold text-zinc-300">Valor Pago (R$)</label>
                <input
                  type="text"
                  required
                  value={paymentPaidAmount}
                  onChange={(e) => setPaymentPaidAmount(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3 h-10 font-bold text-white tabular-nums"
                />
              </div>
              <div className="space-y-1">
                <label className="font-bold text-zinc-300">Status</label>
                <select
                  value={paymentStatus}
                  onChange={(e) =>
                    setPaymentStatus(
                      e.target.value as "pago" | "pendente" | "parcial"
                    )
                  }
                  className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3 h-10 font-bold text-white"
                >
                  <option value="pago">Pago</option>
                  <option value="parcial">Parcial</option>
                  <option value="pendente">Pendente</option>
                </select>
              </div>
            </div>

            <div className="space-y-1 text-xs">
              <label className="font-bold text-zinc-300">Forma de Pagamento</label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3 h-10 font-bold text-white"
              >
                {PAYMENT_METHODS.map((pm) => (
                  <option key={pm} value={pm}>
                    {pm}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1 text-xs">
              <label className="font-bold text-zinc-300">Observação</label>
              <input
                type="text"
                value={paymentNotes}
                onChange={(e) => setPaymentNotes(e.target.value)}
                className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3 h-10 font-bold text-white"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setPaymentModalStudent(null)}
                className="text-zinc-400 text-xs font-bold rounded-xl"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={isSavingPayment}
                className="bg-indigo-500 hover:bg-indigo-400 text-white font-black text-xs uppercase rounded-xl px-5 h-10 cursor-pointer"
              >
                {isSavingPayment ? "Salvando..." : "Salvar Pagamento"}
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* Manager Settings & Teacher Access Modal */}
      {settingsModalOpen && (
        <div className="fixed inset-0 z-[140] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/75 backdrop-blur-sm"
            onClick={() => setSettingsModalOpen(false)}
          />
          <div className="relative z-10 w-full max-w-2xl bg-zinc-900 border border-indigo-500/35 rounded-3xl p-6 shadow-2xl space-y-5 text-white max-h-[92vh] overflow-y-auto">
            <button
              type="button"
              onClick={() => setSettingsModalOpen(false)}
              className="absolute right-4 top-4 text-zinc-400 hover:text-white p-1.5 rounded-full hover:bg-zinc-800 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>

            <h3 className="text-lg font-black">
              Configurações da Aba • Aulas de Inglês IMO
            </h3>

            <form onSubmit={handleSaveSettings} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-bold text-zinc-300">
                    Nome da Professora
                  </label>
                  <input
                    type="text"
                    value={settingsForm.teacherName}
                    onChange={(e) =>
                      setSettingsForm((f) => ({
                        ...f,
                        teacherName: e.target.value,
                      }))
                    }
                    className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3 h-10 font-bold text-white"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-bold text-zinc-300">
                    Níveis Atendidos
                  </label>
                  <input
                    type="text"
                    value={settingsForm.levelRangeLabel}
                    onChange={(e) =>
                      setSettingsForm((f) => ({
                        ...f,
                        levelRangeLabel: e.target.value,
                      }))
                    }
                    className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3 h-10 font-bold text-white"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="font-bold text-zinc-300">Título Principal</label>
                <input
                  type="text"
                  value={settingsForm.headline}
                  onChange={(e) =>
                    setSettingsForm((f) => ({ ...f, headline: e.target.value }))
                  }
                  className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3 h-10 font-bold text-white"
                />
              </div>

              <div className="space-y-1">
                <label className="font-bold text-zinc-300">Descrição</label>
                <textarea
                  rows={2}
                  value={settingsForm.subtitle}
                  onChange={(e) =>
                    setSettingsForm((f) => ({ ...f, subtitle: e.target.value }))
                  }
                  className="w-full bg-zinc-950 border border-zinc-700 rounded-xl p-2.5 text-white resize-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="font-bold text-zinc-300">
                    Rótulo Valor Videoaulas
                  </label>
                  <input
                    type="text"
                    value={settingsForm.recordedPriceLabel}
                    onChange={(e) =>
                      setSettingsForm((f) => ({
                        ...f,
                        recordedPriceLabel: e.target.value,
                      }))
                    }
                    className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3 h-10 font-bold text-white"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-bold text-zinc-300">
                    Rótulo Valor Ao Vivo
                  </label>
                  <input
                    type="text"
                    value={settingsForm.livePrivatePriceLabel}
                    onChange={(e) =>
                      setSettingsForm((f) => ({
                        ...f,
                        livePrivatePriceLabel: e.target.value,
                      }))
                    }
                    className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3 h-10 font-bold text-white"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-bold text-zinc-300">
                    WhatsApp da Teacher Milenne (DDD + Nº)
                  </label>
                  <input
                    type="text"
                    value={settingsForm.whatsappNumber}
                    onChange={(e) =>
                      setSettingsForm((f) => ({
                        ...f,
                        whatsappNumber: e.target.value,
                      }))
                    }
                    placeholder="11947394792"
                    className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3 h-10 font-bold text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-bold text-zinc-300">
                    Público-Alvo
                  </label>
                  <input
                    type="text"
                    value={settingsForm.targetAudienceLabel}
                    onChange={(e) =>
                      setSettingsForm((f) => ({
                        ...f,
                        targetAudienceLabel: e.target.value,
                      }))
                    }
                    className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3 h-10 font-bold text-white"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-bold text-zinc-300">
                    Aviso de Matrícula / Valores
                  </label>
                  <input
                    type="text"
                    value={settingsForm.enrollmentNotes}
                    onChange={(e) =>
                      setSettingsForm((f) => ({
                        ...f,
                        enrollmentNotes: e.target.value,
                      }))
                    }
                    className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3 h-10 font-bold text-white"
                  />
                </div>
              </div>

              <div className="flex justify-end pt-1">
                <Button
                  type="submit"
                  disabled={isSavingSettings}
                  className="bg-indigo-500 hover:bg-indigo-400 text-white font-black text-xs uppercase rounded-xl px-5 h-10 cursor-pointer"
                >
                  {isSavingSettings ? "Salvando..." : "Salvar Informações"}
                </Button>
              </div>
            </form>

            {/* Admin-Only Teacher Milenne Email Authorization */}
            {isAdmin && (
              <div className="pt-4 border-t border-zinc-800 space-y-3 text-xs">
                <div>
                  <h4 className="font-black text-indigo-300 uppercase tracking-wider">
                    Acesso da Teacher Milenne ao Painel de Inglês
                  </h4>
                  <p className="text-zinc-400 mt-0.5">
                    Adicione o e-mail de login da Teacher Milenne para que ela gerencie horários, videoaulas, alunos e presença sem ter acesso às outras escolas do app.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="email"
                    value={newManagerEmail}
                    onChange={(e) => setNewManagerEmail(e.target.value)}
                    placeholder="email.milenne@gmail.com"
                    className="sm:col-span-2 bg-zinc-950 border border-zinc-700 rounded-xl px-3 h-10 font-bold text-white"
                  />
                  <Button
                    type="button"
                    onClick={handleAuthorizeManagerEmail}
                    className="bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs uppercase rounded-xl h-10 cursor-pointer"
                  >
                    Autorizar E-mail
                  </Button>
                </div>

                {allManagers.length > 0 && (
                  <div className="space-y-1.5">
                    {allManagers.map((m) => (
                      <div
                        key={m.email}
                        className="rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-2 flex items-center justify-between gap-2"
                      >
                        <span className="font-bold text-zinc-200 truncate">
                          {m.email}
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          onClick={() => handleRevokeManagerEmail(m.email)}
                          className="text-rose-400 hover:text-rose-300 text-[11px] font-bold h-8 px-2.5 cursor-pointer"
                        >
                          Remover
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* STUDENT FULLSCREEN LIVE STUDIO OVERLAY (ENGLISH IMO) */}
      {showStudentEnglishStudio && !effectiveManagerView && (
        <div className="fixed inset-0 z-[125] bg-zinc-950 flex flex-col overflow-hidden">
          <div className="bg-[#0e1629] p-4 flex items-center justify-between border-b border-zinc-800 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-ping shrink-0" />
              <span className="text-white font-black text-xs sm:text-sm uppercase tracking-widest truncate">
                Estúdio Online de Inglês • {settings.teacherName || "Teacher Milenne"}
              </span>
            </div>
            <Button
              type="button"
              onClick={() => setShowStudentEnglishStudio(false)}
              className="bg-red-600 hover:bg-red-700 text-white font-extrabold text-xs uppercase tracking-wider px-4 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <X className="h-4 w-4" />
              <span>Fechar Estúdio</span>
            </Button>
          </div>
          <div className="flex-1 overflow-y-auto p-2 sm:p-4">
            <VirtualStudio
              currentUser={{
                uid: currentUser.uid,
                email: currentUser.email,
                name: currentUser.name || currentUser.email,
                role: currentUser.role,
              }}
              isTeacherOverride={false}
              roomCollectionName="english_live_rooms"
              roomIdPrefix="english-aula-"
              roomSessionStorageKey="imo_english_received_room_id"
              appBooklets={englishBooklets}
              useDefaultBooklets={false}
              fullBookAccessOverride={hasRecordedUnlock}
              studioTitle="Estúdio Ao Vivo • Inglês IMO"
              teacherDisplayName={settings.teacherName || "Teacher Milenne"}
              teacherRoleLabel={settings.teacherName || "Teacher Milenne"}
              teacherShortLabel={settings.teacherName || "Teacher Milenne"}
              materialLabel="PDFs & Materiais de Inglês"
              shortBrandLabel="Inglês IMO"
              hideInstrumentsAndMetronome={true}
              hideScore={true}
              hideTuner={true}
              devicePdfOnly={true}
            />
          </div>
        </div>
      )}
    </div>
  );
}
