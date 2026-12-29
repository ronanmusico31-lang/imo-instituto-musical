import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  DollarSign,
  Edit3,
  HeartHandshake,
  Image as ImageIcon,
  Lock,
  Music,
  Percent,
  Phone,
  Plus,
  Save,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  User,
  UserCheck,
  Users,
  Wallet,
  X,
  AlertTriangle,
  ClipboardCheck,
  Unlock,
  Mail,
  Ban,
  MessageSquare,
} from "lucide-react";
import {
  AttendanceSheetBoard,
  type AttendanceStatus,
  type SchoolClosureEntry,
} from "./AttendanceSheetBoard";
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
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
  SCHOOL_DAYS,
  SCHOOL_HOUR_RANGES,
  countWeekdayOccurrencesInMonth,
  getScheduleSlotDocId,
  isGborgesOwnerEmail,
  parseSlotDocId,
} from "../lib/gborgesAccess";
import { isSystemAdminEmail } from "../lib/adminAccess";
import {
  ALL_IMO_BOOK_IDS,
  IMO_BASE_PLANS_FOR_INSANOS,
  INSANOS_DISCOUNT_PERCENT,
  INSANOS_FLYER_IMAGE,
  INSANOS_MEMBER_GROUPS,
  INSANOS_WHATSAPP,
  INSANOS_WHATSAPP_WA,
  calculateInsanosDiscountedValue,
  isInsanosOwnerEmail,
  type InsanosMemberGroup,
  type InsanosMembershipRequest,
  type InsanosPlanId,
} from "../lib/insanosAccess";
import {
  PrivateSchoolChat,
  getExclusiveChatRoomId,
  type ExclusiveChatContact,
  type ExclusiveSchoolChatMessage,
} from "./PrivateSchoolChat";
import { MultiCoursePicker } from "./MultiCoursePicker";
import {
  WORKSPACE_COURSE_PRESETS,
  formatCoursesSummary,
  parseCoursesList,
  sanitizeCoursesList,
} from "../lib/studentCourses";
import {
  encodeSlotStudentEntry,
  hasRecurringStudentInSlotEntries,
  hasRegisteredStudentInSlotEntries,
  isSameSlotStudentTarget,
  parseSlotStudentEntry,
  resolveSlotEntryInstrument,
  setSlotEntryLessonType,
  type SlotLessonType,
} from "../lib/scheduleSlotEntries";
import { DueMonthPicker } from "./DueMonthPicker";
import {
  formatMonthLabel,
  getCurrentMonthKey,
  getDefaultNextMonthKey,
  isValidMonthKey,
  resolveEffectiveFirstDueMonth,
  shiftMonthKey,
} from "../lib/billingSchedule";

export interface InsanosStudent {
  id: string;
  name: string;
  phone?: string;
  email?: string;
  linkedUserUid?: string;
  courses?: string[];
  instrument?: string;
  memberGroup: InsanosMemberGroup;
  titularName?: string;
  division?: string;
  modality: "Online" | "Presencial";
  isInclusive?: boolean;
  planId: InsanosPlanId;
  billingType: "mensal" | "por_aula";
  baseImoValue: number;
  discountPercent: number;
  tuitionValue: number;
  dueDay?: number;
  firstDueMonth?: string;
  status: "Ativo" | "Pausado" | "Encerrado";
  weeklySlots?: string[];
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface InsanosScheduleSlot {
  id: string;
  day: string;
  hourRange: string;
  activity?: string;
  notes?: string;
  studentIds: string[];
  manualBlock?: boolean;
  updatedAt?: string;
}

export interface InsanosMonthlyPayment {
  id: string;
  monthKey: string;
  studentId: string;
  studentName: string;
  billingType: "mensal" | "por_aula";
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

interface InsanosWorkspaceProps {
  currentUser: {
    uid: string;
    email: string;
    name?: string;
    role?: string;
  };
  onBackToImo: () => void;
}

const INSTRUMENTS = [
  "Violão",
  "Guitarra",
  "Teclado / Piano",
  "Contrabaixo",
  "Bateria",
  "Canto / Técnica Vocal",
  "Musicalização Infantil",
  "Teoria Musical",
  "Violino / Cordas",
  "Sopro / Metais",
  "Outro",
];

const PAYMENT_METHODS = ["Pix", "Dinheiro", "Cartão", "Transferência", "Outro"];

const formatBRL = (value: number) =>
  new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(Number.isFinite(value) ? value : 0);

const estimateMonthlyLessonsForStudent = (
  student: InsanosStudent,
  monthKey: string
): number => {
  const slots = student.weeklySlots || [];
  if (slots.length === 0) return 4;
  let total = 0;
  slots.forEach((slotId) => {
    const parsed = parseSlotDocId(slotId);
    if (parsed) {
      total += countWeekdayOccurrencesInMonth(monthKey, parsed.day);
    } else {
      total += 4;
    }
  });
  return total > 0 ? total : 4;
};

export function InsanosWorkspace({ currentUser, onBackToImo }: InsanosWorkspaceProps) {
  const isOwner = isInsanosOwnerEmail(currentUser?.email);
  const isPrivateSchoolsOwner = isGborgesOwnerEmail(currentUser?.email);

  const [activeTab, setActiveTab] = useState<"finance" | "students" | "schedule" | "attendance" | "chat">("finance");
  const [students, setStudents] = useState<InsanosStudent[]>([]);
  const [scheduleSlots, setScheduleSlots] = useState<Record<string, InsanosScheduleSlot>>({});
  const [paymentsById, setPaymentsById] = useState<Record<string, InsanosMonthlyPayment>>({});
  const [insanosAttendance, setInsanosAttendance] = useState<Record<string, Record<string, string>>>({});
  const [insanosClosures, setInsanosClosures] = useState<Record<string, SchoolClosureEntry>>({});
  const [imoSchedules, setImoSchedules] = useState<Record<string, any>>({});
  const [gborgesSchedules, setGborgesSchedules] = useState<Record<string, any>>({});
  const [mellodiasSchedules, setMellodiasSchedules] = useState<Record<string, any>>({});
  const [membershipRequests, setMembershipRequests] = useState<InsanosMembershipRequest[]>([]);
  const [requestPlanMap, setRequestPlanMap] = useState<Record<string, InsanosPlanId>>({});
  const [requestLinkStudentMap, setRequestLinkStudentMap] = useState<Record<string, string>>({});
  const [processingRequestId, setProcessingRequestId] = useState<string | null>(null);
  const [togglingLockStudentId, setTogglingLockStudentId] = useState<string | null>(null);
  const [showRejectedRequests, setShowRejectedRequests] = useState(false);
  const [insanosChatMessages, setInsanosChatMessages] = useState<ExclusiveSchoolChatMessage[]>([]);
  const [chatReadMap, setChatReadMap] = useState<Record<string, number>>(() => {
    try {
      const raw = localStorage.getItem(`imo_insanos_chat_read_${currentUser?.uid || "owner"}`);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });
  const chatReadMapRef = useRef(chatReadMap);
  chatReadMapRef.current = chatReadMap;
  const [activeChatRoomId, setActiveChatRoomId] = useState<string | null>(null);
  const [initialChatStudentKey, setInitialChatStudentKey] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [showFlyerModal, setShowFlyerModal] = useState(false);

  // Finance filters & modal
  const [selectedMonth, setSelectedMonth] = useState<string>(getCurrentMonthKey);
  const [financeStatusFilter, setFinanceStatusFilter] = useState<"todos" | "pendente" | "pago">("todos");
  const [editingPaymentRow, setEditingPaymentRow] = useState<{
    studentId: string;
    studentName: string;
    billingType: "mensal" | "por_aula";
    unitValue: number;
    lessonsCount: number;
    expectedAmount: number;
    paidAmount: number;
    dueDay: number;
    dueMonth: string;
    status: "pago" | "pendente" | "parcial";
    paymentMethod: string;
    notes: string;
    applyToStudent: boolean;
  } | null>(null);

  // Students filters & modal
  const [studentSearch, setStudentSearch] = useState("");
  const [studentStatusFilter, setStudentStatusFilter] = useState<"Todos" | "Ativo" | "Pausado" | "Encerrado">("Todos");
  const [studentGroupFilter, setStudentGroupFilter] = useState<"Todos" | InsanosMemberGroup>("Todos");
  const [showStudentModal, setShowStudentModal] = useState(false);
  const [editingStudentId, setEditingStudentId] = useState<string | null>(null);
  const [confirmDeleteTarget, setConfirmDeleteTarget] = useState<
    | { kind: "student"; student: InsanosStudent }
    | { kind: "request"; req: InsanosMembershipRequest }
    | { kind: "orphan_payment"; studentId: string; studentName: string }
    | null
  >(null);
  const [isDeletingTarget, setIsDeletingTarget] = useState(false);

  const [studentForm, setStudentForm] = useState({
    name: "",
    phone: "",
    courses: ["Guitarra"] as string[],
    instrument: "Guitarra",
    memberGroup: "Insanos MC" as InsanosMemberGroup,
    titularName: "",
    division: "",
    modality: "Online" as "Online" | "Presencial",
    isInclusive: false,
    planId: "mensal_online" as InsanosPlanId,
    billingType: "mensal" as "mensal" | "por_aula",
    baseImoValue: "150",
    discountPercent: String(INSANOS_DISCOUNT_PERCENT),
    tuitionValue: "105",
    dueDay: "10",
    firstDueMonth: getDefaultNextMonthKey(),
    status: "Ativo" as "Ativo" | "Pausado" | "Encerrado",
    weeklySlots: [] as string[],
    notes: "",
  });

  const [pickerDay, setPickerDay] = useState<string>(SCHOOL_DAYS[0]);
  const [pickerHour, setPickerHour] = useState<string>("20:00 - 21:00");
  const [isSavingStudent, setIsSavingStudent] = useState(false);

  // Schedule Grid state
  const [selectedDayFilter, setSelectedDayFilter] = useState<string>("Todos");
  const [editingSlot, setEditingSlot] = useState<{ day: string; hour: string } | null>(null);
  const [slotActivity, setSlotActivity] = useState("");
  const [slotNotes, setSlotNotes] = useState("");
  const [slotStudentIds, setSlotStudentIds] = useState<string[]>([]);
  const [slotManualBlock, setSlotManualBlock] = useState(false);
  const [selectedStudentToAdd, setSelectedStudentToAdd] = useState("");
  const [customStudentName, setCustomStudentName] = useState("");
  const [customStudentInstrument, setCustomStudentInstrument] = useState("");
  const [lessonTypeEntry, setLessonTypeEntry] = useState<SlotLessonType>("normal");
  const [showDeleteSlotConfirm, setShowDeleteSlotConfirm] = useState(false);

  useEffect(() => {
    if (!isOwner) return;

    let loadedCount = 0;
    const markLoaded = () => {
      loadedCount += 1;
      if (loadedCount >= 3) setLoading(false);
    };

    const unsubStudents = onSnapshot(
      collection(db, "insanos_students"),
      (snap) => {
        const list: InsanosStudent[] = [];
        snap.forEach((d) => {
          const data = d.data() as InsanosStudent;
          list.push({ ...data, id: data.id || d.id });
        });
        list.sort((a, b) => (a.name || "").localeCompare(b.name || ""));
        setStudents(list);
        markLoaded();
      },
      (err) => {
        console.error("Erro ao carregar alunos Insanos:", err);
        toast.error("Erro ao carregar alunos do convênio Insanos.");
        markLoaded();
      }
    );

    const unsubSchedules = onSnapshot(
      collection(db, "insanos_schedules"),
      (snap) => {
        const map: Record<string, InsanosScheduleSlot> = {};
        snap.forEach((d) => {
          const data = d.data() as InsanosScheduleSlot;
          map[d.id] = { ...data, id: data.id || d.id };
        });
        setScheduleSlots(map);
        markLoaded();
      },
      (err) => {
        console.error("Erro ao carregar horários Insanos:", err);
        toast.error("Erro ao carregar horários Insanos.");
        markLoaded();
      }
    );

    const unsubPayments = onSnapshot(
      collection(db, "insanos_payments"),
      (snap) => {
        const map: Record<string, InsanosMonthlyPayment> = {};
        snap.forEach((d) => {
          const data = d.data() as InsanosMonthlyPayment;
          map[d.id] = { ...data, id: data.id || d.id };
        });
        setPaymentsById(map);
        markLoaded();
      },
      (err) => {
        console.error("Erro ao carregar financeiro Insanos:", err);
        toast.error("Erro ao carregar financeiro Insanos.");
        markLoaded();
      }
    );

    const unsubAttendance = onSnapshot(
      collection(db, "insanos_attendance"),
      (snap) => {
        const map: Record<string, Record<string, string>> = {};
        snap.forEach((d) => {
          const data = d.data() || {};
          if (data.records && typeof data.records === "object") {
            map[d.id] = data.records as Record<string, string>;
          }
        });
        setInsanosAttendance(map);
      },
      (err) => {
        console.error("Erro ao carregar quadro de presença Insanos:", err);
      }
    );

    const unsubClosures = onSnapshot(
      collection(db, "insanos_closures"),
      (snap) => {
        const map: Record<string, SchoolClosureEntry> = {};
        snap.forEach((d) => {
          const data = d.data() as SchoolClosureEntry;
          map[d.id] = {
            id: data.id || d.id,
            dateStr: data.dateStr || d.id,
            reason: data.reason || "Feriado / Recesso",
          };
        });
        setInsanosClosures(map);
      },
      (err) => {
        console.error("Erro ao carregar feriados Insanos:", err);
      }
    );

    // Read-only awareness of IMO, Gborges & Mellodias schedules to prevent double-booking
    const unsubImoSchedules = onSnapshot(
      collection(db, "schedules"),
      (snap) => {
        const map: Record<string, any> = {};
        snap.forEach((d) => {
          map[d.id] = d.data();
        });
        setImoSchedules(map);
      },
      () => {}
    );

    // Read-only awareness of private Gborges & Mellodias schedules (strictly for ronanmusico31@gmail.com only)
    const unsubGborgesSchedules = isPrivateSchoolsOwner
      ? onSnapshot(
          collection(db, "gborges_schedules"),
          (snap) => {
            const map: Record<string, any> = {};
            snap.forEach((d) => {
              map[d.id] = d.data();
            });
            setGborgesSchedules(map);
          },
          () => {}
        )
      : () => {};

    const unsubMellodiasSchedules = isPrivateSchoolsOwner
      ? onSnapshot(
          collection(db, "mellodias_schedules"),
          (snap) => {
            const map: Record<string, any> = {};
            snap.forEach((d) => {
              map[d.id] = d.data();
            });
            setMellodiasSchedules(map);
          },
          () => {}
        )
      : () => {};

    const unsubRequests = onSnapshot(
      collection(db, "insanos_requests"),
      (snap) => {
        const list: InsanosMembershipRequest[] = [];
        snap.forEach((d) => {
          const data = d.data() as InsanosMembershipRequest;
          list.push({ ...data, id: data.id || d.id, uid: data.uid || d.id });
        });
        list.sort((a, b) => {
          const order = (s: string) => (s === "pending" ? 0 : s === "approved" ? 1 : 2);
          const diff = order(a.status) - order(b.status);
          if (diff !== 0) return diff;
          return (b.updatedAt || b.createdAt || "").localeCompare(
            a.updatedAt || a.createdAt || ""
          );
        });
        setMembershipRequests(list);
      },
      (err) => {
        console.error("Erro ao carregar solicitações Insanos:", err);
      }
    );

    const unsubChats = onSnapshot(
      collection(db, "insanos_chats"),
      (snap) => {
        const list: ExclusiveSchoolChatMessage[] = [];
        snap.forEach((d) => {
          list.push({
            id: d.id,
            ...(d.data() as any),
          });
        });
        setInsanosChatMessages(list);
      },
      (err) => {
        console.error("Erro ao carregar bate-papo Insanos:", err);
      }
    );

    return () => {
      unsubStudents();
      unsubSchedules();
      unsubPayments();
      unsubAttendance();
      unsubClosures();
      unsubImoSchedules();
      unsubGborgesSchedules();
      unsubMellodiasSchedules();
      unsubRequests();
      unsubChats();
    };
  }, [isOwner, isPrivateSchoolsOwner]);

  // Strict privacy guard
  if (!isOwner) {
    return null;
  }

  const getSlotExternalConflicts = (slotId: string) => {
    const imoSlot = imoSchedules[slotId];
    const hasImo =
      Array.isArray(imoSlot?.studentIds) && imoSlot.studentIds.length > 0;
    const gborgesSlot = isPrivateSchoolsOwner ? gborgesSchedules[slotId] : undefined;
    const hasGborges =
      isPrivateSchoolsOwner &&
      ((Array.isArray(gborgesSlot?.studentIds) && gborgesSlot.studentIds.length > 0) ||
        Boolean(gborgesSlot?.manualBlock));
    const mellodiasSlot = isPrivateSchoolsOwner ? mellodiasSchedules[slotId] : undefined;
    const hasMellodias =
      isPrivateSchoolsOwner &&
      ((Array.isArray(mellodiasSlot?.studentIds) && mellodiasSlot.studentIds.length > 0) ||
        Boolean(mellodiasSlot?.manualBlock));

    const labels: string[] = [];
    if (hasImo) labels.push("IMO");
    if (hasGborges) labels.push("Gborges");
    if (hasMellodias) labels.push("Mellodias");

    return {
      hasImo,
      hasGborges,
      hasMellodias,
      hasAny: hasImo || hasGborges || hasMellodias,
      labels,
      labelText: labels.join(" / "),
    };
  };

  // Sync Insanos schedule slot AND ronan_availability_locks safely (without unblocking Gborges slots)
  const writeInsanosSlotAndSyncLock = async (params: {
    day: string;
    hourRange: string;
    activity: string;
    notes: string;
    studentIds: string[];
    manualBlock: boolean;
  }) => {
    const slotId = getScheduleSlotDocId(params.day, params.hourRange);
    const shouldLockInImo = params.studentIds.length > 0 || params.manualBlock;
    const nowIso = new Date().toISOString();

    const releaseAvailabilityLockIfUnusedElsewhere = async () => {
      if (!isPrivateSchoolsOwner) return;
      for (const externalCol of ["gborges_schedules", "mellodias_schedules"] as const) {
        try {
          const extSnap = await getDoc(doc(db, externalCol, slotId));
          if (extSnap.exists()) {
            const extData = extSnap.data() as any;
            const extBusy =
              (Array.isArray(extData?.studentIds) && extData.studentIds.length > 0) ||
              Boolean(extData?.manualBlock);
            if (extBusy) return;
          }
        } catch {
          // ignore check failure
        }
      }
      await deleteDoc(doc(db, "ronan_availability_locks", slotId)).catch(() => {});
    };

    if (!shouldLockInImo && !params.activity.trim() && !params.notes.trim()) {
      await Promise.all([
        deleteDoc(doc(db, "insanos_schedules", slotId)).catch(() => {}),
        releaseAvailabilityLockIfUnusedElsewhere(),
      ]);
      return;
    }

    const slotPayload: InsanosScheduleSlot = {
      id: slotId,
      day: params.day,
      hourRange: params.hourRange,
      activity: params.activity.trim().slice(0, 120),
      notes: params.notes.trim().slice(0, 1000),
      studentIds: params.studentIds.slice(0, 20),
      manualBlock: Boolean(params.manualBlock),
      updatedAt: nowIso,
    };

    await setDoc(doc(db, "insanos_schedules", slotId), slotPayload);

    if (isPrivateSchoolsOwner) {
      if (shouldLockInImo) {
        await setDoc(doc(db, "ronan_availability_locks", slotId), {
          id: slotId,
          day: params.day,
          hourRange: params.hourRange,
          blocked: true,
          updatedAt: nowIso,
        });
      } else {
        await releaseAvailabilityLockIfUnusedElsewhere();
      }
    }
  };

  // Monthly finance rows combining active students + saved records in selectedMonth
  const monthlyRows = useMemo(() => {
    const studentMap = new Map<string, InsanosStudent>();
    students.forEach((s) => studentMap.set(s.id, s));

    const monthPaymentsForStudents = new Map<string, InsanosMonthlyPayment>();
    (Object.values(paymentsById) as InsanosMonthlyPayment[]).forEach((p) => {
      if (p.monthKey === selectedMonth) {
        monthPaymentsForStudents.set(p.studentId, p);
      }
    });

    const relevantStudentIds = new Set<string>();
    students.forEach((s) => {
      if (s.status === "Ativo") {
        const effectiveFirstDue = resolveEffectiveFirstDueMonth(s.firstDueMonth, s.createdAt);
        if (!effectiveFirstDue || selectedMonth >= effectiveFirstDue) {
          relevantStudentIds.add(s.id);
        }
      }
    });
    monthPaymentsForStudents.forEach((_, sId) => relevantStudentIds.add(sId));

    const rows = Array.from(relevantStudentIds).map((sId) => {
      const student = studentMap.get(sId);
      const saved = monthPaymentsForStudents.get(sId);

      const billingType = saved?.billingType || student?.billingType || "mensal";
      const unitValue =
        saved !== undefined ? Number(saved.unitValue) : Number(student?.tuitionValue || 0);
      const defaultLessons = student
        ? estimateMonthlyLessonsForStudent(student, selectedMonth)
        : 4;
      const lessonsCount =
        saved !== undefined ? Number(saved.lessonsCount) : defaultLessons;
      const calculatedExpected =
        billingType === "por_aula" ? unitValue * lessonsCount : unitValue;
      const expectedAmount =
        saved !== undefined ? Number(saved.expectedAmount) : calculatedExpected;
      const paidAmount = saved !== undefined ? Number(saved.paidAmount) : 0;
      const status: "pago" | "pendente" | "parcial" = saved?.status || "pendente";

      const baseUnit = Number(student?.baseImoValue || 0);
      const baseExpected =
        baseUnit > 0
          ? billingType === "por_aula"
            ? baseUnit * lessonsCount
            : baseUnit
          : expectedAmount;
      const discountGranted = Math.max(0, baseExpected - expectedAmount);

      const rowCourses = parseCoursesList(student?.courses, student?.instrument, "Música");
      return {
        studentId: sId,
        studentName: student?.name || saved?.studentName || "Aluno Removido",
        memberGroup: student?.memberGroup || "Insanos MC",
        titularName: student?.titularName || "",
        modality: student?.modality || "Online",
        isInclusive: Boolean(student?.isInclusive),
        courses: rowCourses,
        instrument: formatCoursesSummary(rowCourses, "Música", 400),
        dueDay: Number(saved?.dueDay || student?.dueDay || 10),
        dueMonth: isValidMonthKey(saved?.dueMonth) ? saved.dueMonth : selectedMonth,
        weeklySlots: student?.weeklySlots || [],
        studentStatus: student?.status || "Encerrado",
        billingType,
        baseImoValue: baseUnit,
        discountPercent: Number(student?.discountPercent ?? INSANOS_DISCOUNT_PERCENT),
        discountGranted,
        unitValue,
        lessonsCount,
        expectedAmount,
        paidAmount,
        status,
        paymentMethod: saved?.paymentMethod || "Pix",
        paidAt: saved?.paidAt || "",
        notes: saved?.notes || "",
        hasSavedRecord: Boolean(saved),
      };
    });

    return rows.sort((a, b) => a.studentName.localeCompare(b.studentName));
  }, [students, paymentsById, selectedMonth]);

  const deferredStartInfo = useMemo(() => {
    const savedSet = new Set<string>();
    (Object.values(paymentsById) as InsanosMonthlyPayment[]).forEach((p) => {
      if (p.monthKey === selectedMonth) savedSet.add(p.studentId);
    });
    const deferred = students
      .filter((s) => {
        if (s.status !== "Ativo" || savedSet.has(s.id)) return false;
        const eff = resolveEffectiveFirstDueMonth(s.firstDueMonth, s.createdAt);
        return Boolean(eff && eff > selectedMonth);
      })
      .map((s) => resolveEffectiveFirstDueMonth(s.firstDueMonth, s.createdAt) as string)
      .sort();
    return {
      count: deferred.length,
      earliestDueMonth: deferred[0] || null,
    };
  }, [students, paymentsById, selectedMonth]);

  const financeSummary = useMemo(() => {
    let expected = 0;
    let received = 0;
    let discountTotal = 0;
    let pendingCount = 0;
    let paidCount = 0;

    monthlyRows.forEach((r) => {
      expected += r.expectedAmount;
      received += r.paidAmount;
      discountTotal += r.discountGranted;
      if (r.status === "pago") paidCount += 1;
      else pendingCount += 1;
    });

    const pendingAmount = Math.max(0, expected - received);
    const activeStudentsCount = students.filter((s) => s.status === "Ativo").length;
    const weeklyClassesCount = (Object.values(scheduleSlots) as InsanosScheduleSlot[]).reduce(
      (acc, slot) => acc + (slot.studentIds?.length || 0),
      0
    );

    return {
      expected,
      received,
      pendingAmount,
      discountTotal,
      pendingCount,
      paidCount,
      activeStudentsCount,
      weeklyClassesCount,
    };
  }, [monthlyRows, students, scheduleSlots]);

  const filteredFinanceRows = useMemo(() => {
    return monthlyRows.filter((row) => {
      if (financeStatusFilter === "pago") return row.status === "pago";
      if (financeStatusFilter === "pendente") return row.status !== "pago";
      return true;
    });
  }, [monthlyRows, financeStatusFilter]);

  const filteredStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    return students.filter((s) => {
      if (studentStatusFilter !== "Todos" && s.status !== studentStatusFilter) {
        return false;
      }
      if (studentGroupFilter !== "Todos" && s.memberGroup !== studentGroupFilter) {
        return false;
      }
      if (!q) return true;
      const coursesText = parseCoursesList(s.courses, s.instrument, "").join(" ").toLowerCase();
      return (
        s.name.toLowerCase().includes(q) ||
        coursesText.includes(q) ||
        (s.instrument || "").toLowerCase().includes(q) ||
        (s.memberGroup || "").toLowerCase().includes(q) ||
        (s.titularName || "").toLowerCase().includes(q) ||
        (s.division || "").toLowerCase().includes(q) ||
        (s.phone || "").toLowerCase().includes(q)
      );
    });
  }, [students, studentSearch, studentStatusFilter, studentGroupFilter]);

  const pendingRequests = useMemo(
    () => membershipRequests.filter((r) => r.status === "pending"),
    [membershipRequests]
  );

  const rejectedRequests = useMemo(
    () => membershipRequests.filter((r) => r.status === "rejected"),
    [membershipRequests]
  );

  const requestByUid = useMemo(() => {
    const map = new Map<string, InsanosMembershipRequest>();
    membershipRequests.forEach((r) => {
      map.set(r.uid || r.id, r);
    });
    return map;
  }, [membershipRequests]);

  const unreadInsanosByRoom = useMemo(() => {
    const counts: Record<string, number> = {};
    insanosChatMessages.forEach((msg) => {
      if (msg.senderId === currentUser.uid || msg.senderRole === "owner") return;
      const roomId = msg.chatRoomId || getExclusiveChatRoomId("insanos", msg.studentUid);
      if (activeTab === "chat" && activeChatRoomId === roomId) return;
      const ts = msg.createdAt?.seconds
        ? msg.createdAt.seconds * 1000
        : msg.createdAt
          ? new Date(msg.createdAt).getTime()
          : 0;
      const lastRead = chatReadMap[roomId] || 0;
      if (ts > lastRead) {
        counts[roomId] = (counts[roomId] || 0) + 1;
      }
    });
    return counts;
  }, [insanosChatMessages, currentUser.uid, activeTab, activeChatRoomId, chatReadMap]);

  const totalInsanosUnread = useMemo(
    () => (Object.values(unreadInsanosByRoom) as number[]).reduce((acc, n) => acc + n, 0),
    [unreadInsanosByRoom]
  );

  const persistInsanosReadMap = useCallback(
    (next: Record<string, number>) => {
      try {
        localStorage.setItem(
          `imo_insanos_chat_read_${currentUser?.uid || "owner"}`,
          JSON.stringify(next)
        );
        window.dispatchEvent(new CustomEvent("imo-exclusive-chat-read-sync"));
      } catch {
        // ignore
      }
    },
    [currentUser?.uid]
  );

  const markInsanosRoomRead = useCallback(
    (roomId: string) => {
      if (!roomId) return;
      const nowMs = Date.now();
      const prevTs = chatReadMapRef.current[roomId] || 0;
      if (prevTs >= nowMs) return;
      const next = { ...chatReadMapRef.current, [roomId]: nowMs + 2000 };
      chatReadMapRef.current = next;
      setChatReadMap(next);
      persistInsanosReadMap(next);
    },
    [persistInsanosReadMap]
  );

  const markAllInsanosRoomsRead = useCallback(() => {
    const now = Date.now() + 2000;
    const next = { ...chatReadMapRef.current };
    Object.keys(unreadInsanosByRoom).forEach((roomId) => {
      next[roomId] = now;
    });
    insanosChatMessages.forEach((msg) => {
      const roomId = msg.chatRoomId || getExclusiveChatRoomId("insanos", msg.studentUid);
      next[roomId] = now;
    });
    chatReadMapRef.current = next;
    setChatReadMap(next);
    persistInsanosReadMap(next);
  }, [unreadInsanosByRoom, insanosChatMessages, persistInsanosReadMap]);

  const insanosChatContacts = useMemo<ExclusiveChatContact[]>(() => {
    const map = new Map<string, ExclusiveChatContact>();
    students.forEach((s) => {
      const targetUid = s.linkedUserUid || s.id;
      map.set(targetUid, {
        id: s.id,
        targetUid,
        name: s.name,
        email: s.email,
        phone: s.phone,
        instrument: formatCoursesSummary(parseCoursesList(s.courses, s.instrument, "Música"), "Música", 400),
        subtitle: [s.memberGroup, s.modality, s.division].filter(Boolean).join(" • "),
        isLinkedToApp: Boolean(s.linkedUserUid),
        status: s.status,
      });
    });
    membershipRequests
      .filter((r) => r.status === "approved")
      .forEach((r) => {
        if (!map.has(r.uid)) {
          map.set(r.uid, {
            id: r.linkedStudentId || r.uid,
            targetUid: r.uid,
            name: r.name,
            email: r.email,
            phone: r.phone,
            instrument: formatCoursesSummary(parseCoursesList(r.courses, r.instrument, "Guitarra"), "Guitarra", 400),
            subtitle: [r.memberGroup, r.modality].filter(Boolean).join(" • "),
            isLinkedToApp: true,
            status: "Ativo",
          });
        }
      });
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [students, membershipRequests]);

  const openChatWithInsanosStudent = (student: InsanosStudent) => {
    const targetKey = student.linkedUserUid || student.id;
    setInitialChatStudentKey(targetKey);
    setActiveTab("chat");
    markInsanosRoomRead(getExclusiveChatRoomId("insanos", targetKey));
  };

  const handleApproveMembershipRequest = async (req: InsanosMembershipRequest) => {
    setProcessingRequestId(req.uid);
    try {
      const nowIso = new Date().toISOString();
      const chosenPlanId: InsanosPlanId =
        requestPlanMap[req.uid] ||
        (req.modality === "Presencial" ? "mensal_presencial" : "mensal_online");
      const preset =
        IMO_BASE_PLANS_FOR_INSANOS.find((p) => p.id === chosenPlanId) ||
        IMO_BASE_PLANS_FOR_INSANOS[0];
      const baseVal = preset.baseImoValue;
      const finalVal = calculateInsanosDiscountedValue(baseVal, INSANOS_DISCOUNT_PERCENT);

      const selectedLinkId = requestLinkStudentMap[req.uid];
      const existingStudent =
        (selectedLinkId ? students.find((s) => s.id === selectedLinkId) : undefined) ||
        students.find(
          (s) => s.id === req.linkedStudentId || s.linkedUserUid === req.uid
        );
      const studentId = existingStudent?.id || req.linkedStudentId || `app_${req.uid}`;

      const resolvedCourses = parseCoursesList(
        existingStudent?.courses?.length ? existingStudent.courses : req.courses,
        existingStudent?.instrument || req.instrument,
        "Guitarra"
      );
      const resolvedInstrument = formatCoursesSummary(resolvedCourses, "Guitarra", 400);

      const studentPayload: InsanosStudent = {
        id: studentId,
        name: (existingStudent?.name || req.name || "Membro MC").trim().slice(0, 150),
        phone: (existingStudent?.phone || req.phone || "").trim().slice(0, 40),
        email: (req.email || existingStudent?.email || "").toLowerCase().trim().slice(0, 200),
        linkedUserUid: req.uid,
        courses: resolvedCourses,
        instrument: resolvedInstrument,
        memberGroup: existingStudent?.memberGroup || req.memberGroup || "Insanos MC",
        titularName: (existingStudent?.titularName || req.titularName || "").trim().slice(0, 120),
        division: (existingStudent?.division || req.division || "").trim().slice(0, 80),
        modality: preset.modality,
        isInclusive: Boolean(existingStudent?.isInclusive ?? req.isInclusive),
        planId: preset.id,
        billingType: preset.billingType,
        baseImoValue: baseVal,
        discountPercent: INSANOS_DISCOUNT_PERCENT,
        tuitionValue: finalVal,
        dueDay: existingStudent?.dueDay || 10,
        firstDueMonth:
          resolveEffectiveFirstDueMonth(existingStudent?.firstDueMonth, existingStudent?.createdAt) ||
          getDefaultNextMonthKey(),
        status: "Ativo",
        weeklySlots: existingStudent?.weeklySlots || [],
        notes: (req.notes || existingStudent?.notes || "Cadastro validado via acesso Sou Insanos / Lokas MC.").slice(0, 1000),
        createdAt: existingStudent?.createdAt || req.createdAt || nowIso,
        updatedAt: nowIso,
      };

      await setDoc(doc(db, "insanos_students", studentId), studentPayload);

      await setDoc(
        doc(db, "insanos_requests", req.uid),
        {
          id: req.uid,
          uid: req.uid,
          name: studentPayload.name,
          email: studentPayload.email || req.email,
          phone: studentPayload.phone || "",
          memberGroup: studentPayload.memberGroup,
          titularName: studentPayload.titularName || "",
          division: studentPayload.division || "",
          courses: resolvedCourses,
          instrument: resolvedInstrument,
          modality: studentPayload.modality,
          isInclusive: Boolean(studentPayload.isInclusive),
          status: "approved",
          notes: (req.notes || "").slice(0, 500),
          linkedStudentId: studentId,
          reviewedBy: (currentUser.email || "ronanmusico31@gmail.com").slice(0, 200),
          reviewedAt: nowIso,
          createdAt: req.createdAt || nowIso,
          updatedAt: nowIso,
        },
        { merge: true }
      );

      await setDoc(
        doc(db, "users", req.uid),
        {
          uid: req.uid,
          name: studentPayload.name,
          email: (req.email || "").toLowerCase().trim(),
          phone: studentPayload.phone || "",
          role: "student",
          isInsanosMember: true,
          accountType: "insanos",
          insanosApprovalStatus: "approved",
          insanosFullAccess: true,
          insanosGroup: studentPayload.memberGroup,
          insanosDivision: studentPayload.division || "",
          insanosTitularName: studentPayload.titularName || "",
          courses: resolvedCourses,
          instrument: resolvedInstrument,
          modality: studentPayload.modality,
          isInclusive: Boolean(studentPayload.isInclusive),
          discountPercent: INSANOS_DISCOUNT_PERCENT,
          isEnrolled: true,
          enrollmentStatus: "Ativa",
          monthlyPaymentStatus: "paid",
          tuitionValue: finalVal,
          purchasedBooks: [...ALL_IMO_BOOK_IDS],
          updatedAt: nowIso,
        },
        { merge: true }
      );

      if (existingStudent && existingStudent.id !== req.uid) {
        try {
          const oldChatsSnap = await getDocs(
            query(collection(db, "insanos_chats"), where("studentUid", "==", existingStudent.id))
          );
          const nextRoomId = getExclusiveChatRoomId("insanos", req.uid);
          for (const chatDoc of oldChatsSnap.docs) {
            await updateDoc(doc(db, "insanos_chats", chatDoc.id), {
              studentUid: req.uid,
              studentRecordId: studentId,
              chatRoomId: nextRoomId,
              senderId: currentUser.uid,
            }).catch(() => {});
          }
        } catch (migErr) {
          console.warn("Aviso ao migrar mensagens Insanos:", migErr);
        }
      }

      toast.success(
        `${studentPayload.name} aprovado! Aplicativo liberado integralmente e 30% OFF aplicado (${formatBRL(finalVal)}).`
      );
    } catch (err: any) {
      console.error("Erro ao aprovar solicitação Insanos:", err);
      toast.error(`Erro ao aprovar membro: ${err?.message || "Erro desconhecido"}`);
    } finally {
      setProcessingRequestId(null);
    }
  };

  const handleRejectMembershipRequest = async (req: InsanosMembershipRequest) => {
    setProcessingRequestId(req.uid);
    try {
      const nowIso = new Date().toISOString();
      await setDoc(
        doc(db, "insanos_requests", req.uid),
        {
          id: req.uid,
          uid: req.uid,
          name: (req.name || "Cadastro").slice(0, 150),
          email: (req.email || "").toLowerCase().trim().slice(0, 200),
          phone: (req.phone || "").slice(0, 40),
          memberGroup: req.memberGroup || "Insanos MC",
          titularName: (req.titularName || "").slice(0, 120),
          division: (req.division || "").slice(0, 80),
          courses: parseCoursesList(req.courses, req.instrument, "Guitarra"),
          instrument: formatCoursesSummary(
            parseCoursesList(req.courses, req.instrument, "Guitarra"),
            "Guitarra",
            400
          ),
          modality: req.modality === "Presencial" ? "Presencial" : "Online",
          isInclusive: Boolean(req.isInclusive),
          status: "rejected",
          notes: (req.notes || "").slice(0, 500),
          ...(req.linkedStudentId ? { linkedStudentId: req.linkedStudentId } : {}),
          reviewedBy: (currentUser.email || "ronanmusico31@gmail.com").slice(0, 200),
          reviewedAt: nowIso,
          createdAt: req.createdAt || nowIso,
          updatedAt: nowIso,
        },
        { merge: true }
      );

      await setDoc(
        doc(db, "users", req.uid),
        {
          uid: req.uid,
          role: "student",
          isInsanosMember: true,
          accountType: "insanos",
          insanosApprovalStatus: "rejected",
          insanosFullAccess: false,
          isEnrolled: false,
          enrollmentStatus: "Não Matriculado",
          monthlyPaymentStatus: "not_enrolled",
          purchasedBooks: [],
          updatedAt: nowIso,
        },
        { merge: true }
      );

      if (req.linkedStudentId) {
        await updateDoc(doc(db, "insanos_students", req.linkedStudentId), {
          status: "Pausado",
          updatedAt: nowIso,
        }).catch(() => {});
      }

      toast.info(`Acesso de ${req.name} bloqueado/recusado.`);
    } catch (err: any) {
      console.error("Erro ao recusar solicitação Insanos:", err);
      toast.error(`Erro ao recusar: ${err?.message || "Erro desconhecido"}`);
    } finally {
      setProcessingRequestId(null);
    }
  };

  const handleToggleStudentAppLock = async (student: InsanosStudent, shouldLock: boolean) => {
    if (!student.linkedUserUid) return;
    const uid = student.linkedUserUid;
    setTogglingLockStudentId(student.id);
    try {
      const nowIso = new Date().toISOString();
      await setDoc(
        doc(db, "users", uid),
        shouldLock
          ? {
              isInsanosMember: true,
              accountType: "insanos",
              insanosApprovalStatus: "pending",
              insanosFullAccess: false,
              isEnrolled: false,
              enrollmentStatus: "Não Matriculado",
              monthlyPaymentStatus: "not_enrolled",
              purchasedBooks: [],
              updatedAt: nowIso,
            }
          : {
              isInsanosMember: true,
              accountType: "insanos",
              insanosApprovalStatus: "approved",
              insanosFullAccess: true,
              isEnrolled: true,
              enrollmentStatus: "Ativa",
              monthlyPaymentStatus: "paid",
              purchasedBooks: [...ALL_IMO_BOOK_IDS],
              updatedAt: nowIso,
            },
        { merge: true }
      );

      await setDoc(
        doc(db, "insanos_requests", uid),
        {
          id: uid,
          uid,
          name: student.name.slice(0, 150),
          email: (student.email || "").toLowerCase().trim().slice(0, 200) || `${uid}@insanos.imo`,
          phone: (student.phone || "").slice(0, 40),
          memberGroup: student.memberGroup || "Insanos MC",
          titularName: (student.titularName || "").slice(0, 120),
          division: (student.division || "").slice(0, 80),
          courses: parseCoursesList(student.courses, student.instrument, "Guitarra"),
          instrument: formatCoursesSummary(
            parseCoursesList(student.courses, student.instrument, "Guitarra"),
            "Guitarra",
            400
          ),
          modality: student.modality || "Online",
          isInclusive: Boolean(student.isInclusive),
          status: shouldLock ? "pending" : "approved",
          linkedStudentId: student.id,
          reviewedBy: (currentUser.email || "ronanmusico31@gmail.com").slice(0, 200),
          reviewedAt: nowIso,
          updatedAt: nowIso,
        },
        { merge: true }
      );

      await updateDoc(doc(db, "insanos_students", student.id), {
        status: shouldLock ? "Pausado" : "Ativo",
        updatedAt: nowIso,
      });

      toast.success(
        shouldLock
          ? `Acesso ao app de ${student.name} travado novamente.`
          : `Acesso completo liberado novamente para ${student.name}!`
      );
    } catch (err: any) {
      console.error("Erro ao alternar bloqueio:", err);
      toast.error(`Erro ao atualizar bloqueio: ${err?.message || "Erro desconhecido"}`);
    } finally {
      setTogglingLockStudentId(null);
    }
  };

  const handleToggleQuickPaid = async (row: (typeof monthlyRows)[number]) => {
    const paymentId = `${selectedMonth}__${row.studentId}`;
    const isNowPaid = row.status !== "pago";
    const nowIso = new Date().toISOString();

    const payload: InsanosMonthlyPayment = {
      id: paymentId,
      monthKey: selectedMonth,
      studentId: row.studentId,
      studentName: row.studentName.slice(0, 150),
      billingType: row.billingType,
      unitValue: Number(row.unitValue) || 0,
      lessonsCount: Number(row.lessonsCount) || 0,
      expectedAmount: Number(row.expectedAmount) || 0,
      paidAmount: isNowPaid ? Number(row.expectedAmount) || 0 : 0,
      dueDay: Math.min(31, Math.max(1, Number(row.dueDay) || 10)),
      dueMonth: isValidMonthKey(row.dueMonth) ? row.dueMonth : selectedMonth,
      status: isNowPaid ? "pago" : "pendente",
      paymentMethod: (row.paymentMethod || "Pix").slice(0, 60),
      paidAt: isNowPaid ? nowIso.slice(0, 10) : "",
      notes: (row.notes || "").slice(0, 500),
      updatedAt: nowIso,
    };

    try {
      await setDoc(doc(db, "insanos_payments", paymentId), payload);
      toast.success(
        isNowPaid
          ? `Recebimento de ${row.studentName} confirmado (${formatBRL(payload.paidAmount)})!`
          : `Lançamento de ${row.studentName} reaberto como pendente.`
      );
    } catch (err: any) {
      console.error("Erro ao atualizar pagamento Insanos:", err);
      toast.error(`Erro ao salvar pagamento: ${err?.message || "Tente novamente"}`);
    }
  };

  const handleSaveEditedPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPaymentRow) return;
    const paymentId = `${selectedMonth}__${editingPaymentRow.studentId}`;
    const nowIso = new Date().toISOString();

    const nextUnitValue = Math.max(0, Number(editingPaymentRow.unitValue) || 0);
    const nextDueDay = Math.min(31, Math.max(1, Number(editingPaymentRow.dueDay) || 10));
    const nextDueMonth = isValidMonthKey(editingPaymentRow.dueMonth)
      ? editingPaymentRow.dueMonth
      : selectedMonth;
    const expected = Math.max(0, Number(editingPaymentRow.expectedAmount) || 0);
    const paid = Math.max(0, Number(editingPaymentRow.paidAmount) || 0);
    let computedStatus: "pago" | "pendente" | "parcial" = editingPaymentRow.status;
    if (paid >= expected && expected > 0) computedStatus = "pago";
    else if (paid > 0 && paid < expected) computedStatus = "parcial";
    else if (paid === 0 && editingPaymentRow.status === "pago") computedStatus = "pago";

    const payload: InsanosMonthlyPayment = {
      id: paymentId,
      monthKey: selectedMonth,
      studentId: editingPaymentRow.studentId,
      studentName: editingPaymentRow.studentName.slice(0, 150),
      billingType: editingPaymentRow.billingType,
      unitValue: nextUnitValue,
      lessonsCount: Math.max(0, Math.min(100, Number(editingPaymentRow.lessonsCount) || 0)),
      expectedAmount: expected,
      paidAmount: paid,
      dueDay: nextDueDay,
      dueMonth: nextDueMonth,
      status: computedStatus,
      paymentMethod: (editingPaymentRow.paymentMethod || "Pix").slice(0, 60),
      paidAt: computedStatus === "pago" ? nowIso.slice(0, 10) : "",
      notes: (editingPaymentRow.notes || "").slice(0, 500),
      updatedAt: nowIso,
    };

    try {
      await setDoc(doc(db, "insanos_payments", paymentId), payload);

      if (editingPaymentRow.applyToStudent) {
        const linkedStudent = students.find((s) => s.id === editingPaymentRow.studentId);
        if (linkedStudent) {
          await updateDoc(doc(db, "insanos_students", editingPaymentRow.studentId), {
            billingType: editingPaymentRow.billingType,
            tuitionValue: nextUnitValue,
            dueDay: nextDueDay,
            updatedAt: nowIso,
          }).catch(() => {});
          if (linkedStudent.linkedUserUid) {
            await updateDoc(doc(db, "users", linkedStudent.linkedUserUid), {
              tuitionValue: nextUnitValue,
              dueDay: nextDueDay,
              updatedAt: nowIso,
            }).catch(() => {});
          }
        }
      }

      toast.success(`Financeiro de ${editingPaymentRow.studentName} atualizado!`);
      setEditingPaymentRow(null);
    } catch (err: any) {
      console.error("Erro ao salvar lançamento:", err);
      toast.error(`Erro ao salvar lançamento: ${err?.message || "Erro desconhecido"}`);
    }
  };

  // Automatic 30% discount helpers for the student modal
  const applyPlanPreset = (planId: InsanosPlanId) => {
    const preset = IMO_BASE_PLANS_FOR_INSANOS.find((p) => p.id === planId);
    if (!preset) return;
    setStudentForm((prev) => {
      const baseNum = planId === "personalizado"
        ? Math.max(0, Number(prev.baseImoValue) || preset.baseImoValue)
        : preset.baseImoValue;
      const discNum = Math.min(100, Math.max(0, Number(prev.discountPercent) || INSANOS_DISCOUNT_PERCENT));
      const finalVal = calculateInsanosDiscountedValue(baseNum, discNum);
      return {
        ...prev,
        planId,
        billingType: planId === "personalizado" ? prev.billingType : preset.billingType,
        modality: planId === "personalizado" ? prev.modality : preset.modality,
        baseImoValue: String(baseNum),
        tuitionValue: String(finalVal),
      };
    });
  };

  const handleBaseImoValueChange = (valStr: string) => {
    const baseNum = Math.max(0, Number(valStr) || 0);
    setStudentForm((prev) => {
      const discNum = Math.min(100, Math.max(0, Number(prev.discountPercent) || 0));
      const finalVal = calculateInsanosDiscountedValue(baseNum, discNum);
      return {
        ...prev,
        baseImoValue: valStr,
        tuitionValue: String(finalVal),
      };
    });
  };

  const handleDiscountPercentChange = (discStr: string) => {
    const discNum = Math.min(100, Math.max(0, Number(discStr) || 0));
    setStudentForm((prev) => {
      const baseNum = Math.max(0, Number(prev.baseImoValue) || 0);
      const finalVal = calculateInsanosDiscountedValue(baseNum, discNum);
      return {
        ...prev,
        discountPercent: discStr,
        tuitionValue: String(finalVal),
      };
    });
  };

  const handleModalityQuickSwitch = (modality: "Online" | "Presencial") => {
    setStudentForm((prev) => {
      // If using standard IMO monthly plans, auto-adjust base IMO price (150 online / 200 presencial) & 30% discount
      if (prev.planId === "mensal_online" || prev.planId === "mensal_presencial") {
        const nextPlanId: InsanosPlanId =
          modality === "Presencial" ? "mensal_presencial" : "mensal_online";
        const nextBase = modality === "Presencial" ? 200 : 150;
        const discNum = Math.min(100, Math.max(0, Number(prev.discountPercent) || INSANOS_DISCOUNT_PERCENT));
        const finalVal = calculateInsanosDiscountedValue(nextBase, discNum);
        return {
          ...prev,
          modality,
          planId: nextPlanId,
          billingType: "mensal",
          baseImoValue: String(nextBase),
          tuitionValue: String(finalVal),
        };
      }
      return { ...prev, modality };
    });
  };

  const openCreateStudentModal = () => {
    setEditingStudentId(null);
    const defaultBase = 150;
    const defaultFinal = calculateInsanosDiscountedValue(defaultBase, INSANOS_DISCOUNT_PERCENT);
    setStudentForm({
      name: "",
      phone: "",
      courses: ["Guitarra"],
      instrument: "Guitarra",
      memberGroup: "Insanos MC",
      titularName: "",
      division: "",
      modality: "Online",
      isInclusive: false,
      planId: "mensal_online",
      billingType: "mensal",
      baseImoValue: String(defaultBase),
      discountPercent: String(INSANOS_DISCOUNT_PERCENT),
      tuitionValue: String(defaultFinal),
      dueDay: "10",
      firstDueMonth: getDefaultNextMonthKey(),
      status: "Ativo",
      weeklySlots: [],
      notes: "",
    });
    setShowStudentModal(true);
  };

  const openEditStudentModal = (student: InsanosStudent) => {
    setEditingStudentId(student.id);
    const parsedCourses = parseCoursesList(student.courses, student.instrument, "Guitarra");
    const disc = student.discountPercent ?? INSANOS_DISCOUNT_PERCENT;
    const base =
      student.baseImoValue ??
      (disc < 100
        ? Math.round((Number(student.tuitionValue || 0) / (1 - disc / 100)) * 100) / 100
        : Number(student.tuitionValue || 0));
    setStudentForm({
      name: student.name || "",
      phone: student.phone || "",
      courses: parsedCourses,
      instrument: formatCoursesSummary(parsedCourses, "Guitarra", 400),
      memberGroup: student.memberGroup || "Insanos MC",
      titularName: student.titularName || "",
      division: student.division || "",
      modality: student.modality || "Online",
      isInclusive: Boolean(student.isInclusive),
      planId: student.planId || "mensal_online",
      billingType: student.billingType || "mensal",
      baseImoValue: String(base),
      discountPercent: String(disc),
      tuitionValue: String(student.tuitionValue ?? calculateInsanosDiscountedValue(base, disc)),
      dueDay: String(student.dueDay ?? 10),
      firstDueMonth:
        resolveEffectiveFirstDueMonth(student.firstDueMonth, student.createdAt) ||
        getDefaultNextMonthKey(),
      status: student.status || "Ativo",
      weeklySlots: student.weeklySlots || [],
      notes: student.notes || "",
    });
    setShowStudentModal(true);
  };

  const handleAddSlotToStudentForm = () => {
    const slotId = getScheduleSlotDocId(pickerDay, pickerHour);
    const conflicts = getSlotExternalConflicts(slotId);
    if (conflicts.hasAny) {
      toast.error(
        `Horário indisponível: já existe aula marcada em ${conflicts.labelText} neste horário (${pickerDay} ${pickerHour}).`
      );
      return;
    }
    if (studentForm.weeklySlots.includes(slotId)) {
      toast.info("Este horário já foi adicionado para este aluno.");
      return;
    }
    setStudentForm((prev) => ({
      ...prev,
      weeklySlots: [...prev.weeklySlots, slotId],
    }));
  };

  const handleRemoveSlotFromStudentForm = (slotId: string) => {
    setStudentForm((prev) => ({
      ...prev,
      weeklySlots: prev.weeklySlots.filter((id) => id !== slotId),
    }));
  };

  const handleSaveStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = studentForm.name.trim();
    if (!cleanName) {
      toast.error("Informe o nome do aluno.");
      return;
    }
    const cleanCourses = sanitizeCoursesList(studentForm.courses);
    if (cleanCourses.length === 0) {
      toast.error("Selecione ao menos 1 curso/instrumento para o aluno.");
      return;
    }
    const formattedInstrument = formatCoursesSummary(cleanCourses, "Música", 400);

    const previousStudent = editingStudentId
      ? students.find((s) => s.id === editingStudentId)
      : undefined;
    const prevSlots = previousStudent?.weeklySlots || [];
    const nextSlots =
      studentForm.status === "Encerrado" ? [] : studentForm.weeklySlots;

    if (studentForm.status === "Ativo") {
      const newlyAddedSlots = nextSlots.filter((slotId) => !prevSlots.includes(slotId));
      for (const slotId of newlyAddedSlots) {
        const conf = getSlotExternalConflicts(slotId);
        if (conf.hasAny) {
          const parsedSlot = parseSlotDocId(slotId);
          toast.error(
            `O horário ${parsedSlot ? `${parsedSlot.day} ${parsedSlot.hourRange}` : slotId} está indisponível (${conf.labelText}). Remova-o antes de salvar.`
          );
          return;
        }
      }
    }

    setIsSavingStudent(true);
    try {
      const nowIso = new Date().toISOString();
      const studentId =
        editingStudentId ||
        `ins_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

      const baseVal = Math.max(0, Number(studentForm.baseImoValue) || 0);
      const discPct = Math.min(100, Math.max(0, Number(studentForm.discountPercent) || 0));
      const finalVal = Math.max(
        0,
        Number(studentForm.tuitionValue) || calculateInsanosDiscountedValue(baseVal, discPct)
      );

      const payload: InsanosStudent = {
        id: studentId,
        name: cleanName.slice(0, 150),
        phone: studentForm.phone.trim().slice(0, 40),
        ...(previousStudent?.email ? { email: previousStudent.email } : {}),
        ...(previousStudent?.linkedUserUid ? { linkedUserUid: previousStudent.linkedUserUid } : {}),
        courses: cleanCourses,
        instrument: formattedInstrument,
        memberGroup: studentForm.memberGroup,
        titularName: studentForm.titularName.trim().slice(0, 120),
        division: studentForm.division.trim().slice(0, 80),
        modality: studentForm.modality,
        isInclusive: Boolean(studentForm.isInclusive),
        planId: studentForm.planId,
        billingType: studentForm.billingType,
        baseImoValue: baseVal,
        discountPercent: discPct,
        tuitionValue: finalVal,
        dueDay: Math.min(31, Math.max(1, Number(studentForm.dueDay) || 10)),
        firstDueMonth: isValidMonthKey(studentForm.firstDueMonth)
          ? studentForm.firstDueMonth
          : getDefaultNextMonthKey(),
        status: studentForm.status,
        weeklySlots: nextSlots.slice(0, 30),
        notes: studentForm.notes.trim().slice(0, 1000),
        createdAt: previousStudent?.createdAt || nowIso,
        updatedAt: nowIso,
      };

      await setDoc(doc(db, "insanos_students", studentId), payload);

      // Synchronize affected schedule slots & IMO locks
      const affectedSlotIds = Array.from(new Set([...prevSlots, ...nextSlots]));
      for (const slotId of affectedSlotIds) {
        const parsed = parseSlotDocId(slotId);
        if (!parsed) continue;
        const existingSlot = scheduleSlots[slotId];
        const currentIds = existingSlot?.studentIds || [];

        const shouldBeInSlot =
          payload.status === "Ativo" && nextSlots.includes(slotId);

        let updatedIds: string[];
        if (shouldBeInSlot) {
          updatedIds = currentIds.includes(studentId)
            ? currentIds
            : [...currentIds, studentId];
        } else {
          updatedIds = currentIds.filter((id) => id !== studentId);
        }

        await writeInsanosSlotAndSyncLock({
          day: parsed.day,
          hourRange: parsed.hourRange,
          activity: existingSlot?.activity || "",
          notes: existingSlot?.notes || "",
          studentIds: updatedIds,
          manualBlock: Boolean(existingSlot?.manualBlock),
        });
      }

      toast.success(
        editingStudentId
          ? `Cadastro de ${payload.name} atualizado (${discPct}% OFF aplicado)!`
          : `${payload.name} cadastrado com ${discPct}% OFF (${formatBRL(finalVal)})!`
      );
      setShowStudentModal(false);
    } catch (err: any) {
      console.error("Erro ao salvar aluno Insanos:", err);
      toast.error(`Erro ao salvar aluno: ${err?.message || "Erro desconhecido"}`);
    } finally {
      setIsSavingStudent(false);
    }
  };

  const safeDeleteLinkedUserDoc = async (uid?: string, email?: string) => {
    if (!uid || uid === currentUser.uid || isSystemAdminEmail(email)) return;
    try {
      const userSnap = await getDoc(doc(db, "users", uid));
      if (!userSnap.exists()) return;
      const uData = userSnap.data() as any;
      const uEmail = uData?.email || email;
      const uRole = String(uData?.role || "").toLowerCase();
      if (isSystemAdminEmail(uEmail) || uRole === "admin" || uRole === "teacher") {
        return;
      }
      await deleteDoc(doc(db, "users", uid));
    } catch {
      // ignore safe user cleanup failures
    }
  };

  const cleanupStudentCascade = async (student: InsanosStudent) => {
    // 1. Remove student from Insanos schedule slots & release IMO locks if empty
    const affectedSlots = new Set<string>(student.weeklySlots || []);
    (Object.values(scheduleSlots) as InsanosScheduleSlot[]).forEach((slot) => {
      if (hasRegisteredStudentInSlotEntries(slot.studentIds, student.id)) {
        affectedSlots.add(slot.id);
      }
    });

    for (const slotId of affectedSlots) {
      const existingSlot = scheduleSlots[slotId];
      const parsed = parseSlotDocId(slotId);
      if (!existingSlot || !parsed) continue;
      const nextIds = (existingSlot.studentIds || []).filter(
        (id) => parseSlotStudentEntry(id).baseId !== student.id
      );
      await writeInsanosSlotAndSyncLock({
        day: parsed.day,
        hourRange: parsed.hourRange,
        activity: existingSlot.activity || "",
        notes: existingSlot.notes || "",
        studentIds: nextIds,
        manualBlock: Boolean(existingSlot.manualBlock),
      });
    }

    // 2. Remove attendance doc
    await deleteDoc(doc(db, "insanos_attendance", student.id)).catch(() => {});

    // 3. Remove all monthly payments for this student
    try {
      const paySnap = await getDocs(
        query(collection(db, "insanos_payments"), where("studentId", "==", student.id))
      );
      for (const pDoc of paySnap.docs) {
        await deleteDoc(doc(db, "insanos_payments", pDoc.id)).catch(() => {});
      }
    } catch {
      await deleteDoc(doc(db, "insanos_payments", `${selectedMonth}__${student.id}`)).catch(() => {});
    }

    // 4. Clean linked request, user doc & exclusive chats
    const chatUidsToClean = Array.from(
      new Set([student.id, ...(student.linkedUserUid ? [student.linkedUserUid] : [])])
    );
    for (const cUid of chatUidsToClean) {
      try {
        const chatsSnap = await getDocs(
          query(collection(db, "insanos_chats"), where("studentUid", "==", cUid))
        );
        for (const cDoc of chatsSnap.docs) {
          await deleteDoc(doc(db, "insanos_chats", cDoc.id)).catch(() => {});
        }
      } catch {
        // ignore chat cleanup errors
      }
    }

    if (student.linkedUserUid) {
      await deleteDoc(doc(db, "insanos_requests", student.linkedUserUid)).catch(() => {});
      await safeDeleteLinkedUserDoc(student.linkedUserUid, student.email);
    }

    // 5. Delete student doc
    await deleteDoc(doc(db, "insanos_students", student.id));
  };

  const handleDeleteStudent = (student: InsanosStudent) => {
    setConfirmDeleteTarget({ kind: "student", student });
  };

  const handleDeleteMembershipRequest = (req: InsanosMembershipRequest) => {
    setConfirmDeleteTarget({ kind: "request", req });
  };

  const handleConfirmDeleteTarget = async () => {
    if (!confirmDeleteTarget) return;
    setIsDeletingTarget(true);

    try {
      if (confirmDeleteTarget.kind === "student") {
        const { student } = confirmDeleteTarget;
        await cleanupStudentCascade(student);
        if (editingStudentId === student.id) {
          setShowStudentModal(false);
          setEditingStudentId(null);
        }
        toast.success(`Cadastro de ${student.name} excluído definitivamente do convênio Insanos.`);
      } else if (confirmDeleteTarget.kind === "request") {
        const { req } = confirmDeleteTarget;
        const linkedStudent =
          students.find((s) => s.id === req.linkedStudentId || s.linkedUserUid === req.uid) || null;

        if (linkedStudent) {
          if (linkedStudent.id.startsWith("app_")) {
            await cleanupStudentCascade(linkedStudent);
          } else {
            await updateDoc(doc(db, "insanos_students", linkedStudent.id), {
              linkedUserUid: deleteField(),
              updatedAt: new Date().toISOString(),
            }).catch(() => {});
          }
        }

        try {
          const chatsSnap = await getDocs(
            query(collection(db, "insanos_chats"), where("studentUid", "==", req.uid))
          );
          for (const cDoc of chatsSnap.docs) {
            await deleteDoc(doc(db, "insanos_chats", cDoc.id)).catch(() => {});
          }
        } catch {
          // ignore chat cleanup errors
        }

        await deleteDoc(doc(db, "insanos_requests", req.uid)).catch(() => {});
        await safeDeleteLinkedUserDoc(req.uid, req.email);
        toast.success(`Cadastro de ${req.name} excluído definitivamente.`);
      } else if (confirmDeleteTarget.kind === "orphan_payment") {
        const { studentId, studentName } = confirmDeleteTarget;
        try {
          const paySnap = await getDocs(
            query(collection(db, "insanos_payments"), where("studentId", "==", studentId))
          );
          for (const pDoc of paySnap.docs) {
            await deleteDoc(doc(db, "insanos_payments", pDoc.id)).catch(() => {});
          }
        } catch {
          await deleteDoc(doc(db, "insanos_payments", `${selectedMonth}__${studentId}`)).catch(() => {});
        }
        toast.success(`Lançamento financeiro de ${studentName} excluído.`);
      }

      setConfirmDeleteTarget(null);
    } catch (err: any) {
      console.error("Erro ao excluir cadastro Insanos:", err);
      toast.error(`Erro ao excluir: ${err?.message || "Erro desconhecido"}`);
    } finally {
      setIsDeletingTarget(false);
    }
  };

  // Schedule Grid modal actions
  const openEditSlot = (day: string, hour: string) => {
    const slotId = getScheduleSlotDocId(day, hour);
    const existing = scheduleSlots[slotId];
    setEditingSlot({ day, hour });
    setSlotActivity(existing?.activity || "");
    setSlotNotes(existing?.notes || "");
    setSlotStudentIds(existing?.studentIds || []);
    setSlotManualBlock(Boolean(existing?.manualBlock));
    setSelectedStudentToAdd("");
    setCustomStudentName("");
    setCustomStudentInstrument("");
    setLessonTypeEntry("normal");
    setShowDeleteSlotConfirm(false);
  };

  const addStudentToEditingSlot = (mode: "registered" | "custom") => {
    if (!editingSlot) return;
    const slotId = getScheduleSlotDocId(editingSlot.day, editingSlot.hour);
    const conflicts = getSlotExternalConflicts(slotId);
    if (conflicts.hasAny) {
      toast.error(`Horário indisponível: já existe aula marcada em ${conflicts.labelText}.`);
      return;
    }

    if (mode === "registered") {
      if (!selectedStudentToAdd) return;
      const encoded = encodeSlotStudentEntry({
        isCustom: false,
        lessonType: lessonTypeEntry,
        baseId: selectedStudentToAdd,
      });
      if (slotStudentIds.some((entry) => isSameSlotStudentTarget(entry, encoded))) {
        toast.error("Este aluno já está neste horário.");
        return;
      }
      setSlotStudentIds((prev) => [...prev, encoded]);
      setSelectedStudentToAdd("");
      setLessonTypeEntry("normal");
    } else {
      const clean = customStudentName.trim();
      if (!clean) return;
      const val = encodeSlotStudentEntry({
        isCustom: true,
        lessonType: lessonTypeEntry,
        customName: clean,
        customInstrument: customStudentInstrument,
      });
      if (slotStudentIds.some((entry) => isSameSlotStudentTarget(entry, val))) {
        toast.error("Este nome avulso já está neste horário.");
        return;
      }
      setSlotStudentIds((prev) => [...prev, val]);
      setCustomStudentName("");
      setCustomStudentInstrument("");
      setLessonTypeEntry("normal");
    }
  };

  const changeStudentLessonTypeInEditingSlot = (
    rawEntry: string,
    nextType: SlotLessonType
  ) => {
    setSlotStudentIds((prev) =>
      prev.map((entry) =>
        entry === rawEntry ? setSlotEntryLessonType(entry, nextType) : entry
      )
    );
  };

  const handleSaveScheduleSlot = async () => {
    if (!editingSlot) return;
    const slotId = getScheduleSlotDocId(editingSlot.day, editingSlot.hour);
    const prevIds = scheduleSlots[slotId]?.studentIds || [];
    const conflicts = getSlotExternalConflicts(slotId);

    const nextIds = [...slotStudentIds];
    if (!conflicts.hasAny) {
      if (selectedStudentToAdd) {
        const encoded = encodeSlotStudentEntry({
          isCustom: false,
          lessonType: lessonTypeEntry,
          baseId: selectedStudentToAdd,
        });
        if (!nextIds.some((entry) => isSameSlotStudentTarget(entry, encoded))) {
          nextIds.push(encoded);
        }
      }
      if (customStudentName.trim()) {
        const customVal = encodeSlotStudentEntry({
          isCustom: true,
          lessonType: lessonTypeEntry,
          customName: customStudentName.trim(),
          customInstrument: customStudentInstrument,
        });
        if (!nextIds.some((entry) => isSameSlotStudentTarget(entry, customVal))) {
          nextIds.push(customVal);
        }
      }
    }

    const addedNewStudent = nextIds.some((id) => !prevIds.includes(id));
    const addedManualBlock =
      slotManualBlock && !Boolean(scheduleSlots[slotId]?.manualBlock);
    if (conflicts.hasAny && (addedNewStudent || addedManualBlock)) {
      toast.error(
        `Horário indisponível: já existe aula em ${conflicts.labelText} neste horário.`
      );
      return;
    }

    try {
      await writeInsanosSlotAndSyncLock({
        day: editingSlot.day,
        hourRange: editingSlot.hour,
        activity: slotActivity,
        notes: slotNotes,
        studentIds: nextIds,
        manualBlock: slotManualBlock,
      });

      const touchedStudentIds = Array.from(
        new Set(
          [...prevIds, ...nextIds]
            .map((entry) => parseSlotStudentEntry(entry))
            .filter((p) => !p.isCustom && Boolean(p.baseId))
            .map((p) => p.baseId)
        )
      );
      for (const stId of touchedStudentIds) {
        const stObj = students.find((s) => s.id === stId);
        if (!stObj) continue;
        const currWeekly = stObj.weeklySlots || [];
        const isRecurringInSlot = hasRecurringStudentInSlotEntries(nextIds, stId);
        const alreadyHas = currWeekly.includes(slotId);
        if (isRecurringInSlot && !alreadyHas) {
          await updateDoc(doc(db, "insanos_students", stId), {
            weeklySlots: [...currWeekly, slotId],
            updatedAt: new Date().toISOString(),
          });
        } else if (!isRecurringInSlot && alreadyHas) {
          await updateDoc(doc(db, "insanos_students", stId), {
            weeklySlots: currWeekly.filter((id) => id !== slotId),
            updatedAt: new Date().toISOString(),
          });
        }
      }

      toast.success(
        nextIds.length > 0 || slotManualBlock
          ? "Horário salvo no Insanos MC e bloqueado automaticamente nas demais escolas!"
          : "Horário salvo e liberado nas demais escolas!"
      );
      setEditingSlot(null);
      setCustomStudentName("");
      setCustomStudentInstrument("");
      setSelectedStudentToAdd("");
      setLessonTypeEntry("normal");
    } catch (err: any) {
      console.error("Erro ao salvar horário Insanos:", err);
      toast.error(`Erro ao salvar horário: ${err?.message || "Erro desconhecido"}`);
    }
  };

  const handleDeleteScheduleSlot = async () => {
    if (!editingSlot) return;
    if (!showDeleteSlotConfirm) {
      setShowDeleteSlotConfirm(true);
      toast.warning("Clique novamente para limpar este horário e liberá-lo na IMO.");
      return;
    }

    const slotId = getScheduleSlotDocId(editingSlot.day, editingSlot.hour);
    const prevIds = scheduleSlots[slotId]?.studentIds || [];

    try {
      await writeInsanosSlotAndSyncLock({
        day: editingSlot.day,
        hourRange: editingSlot.hour,
        activity: "",
        notes: "",
        studentIds: [],
        manualBlock: false,
      });

      const affectedIds: string[] = Array.from(
        new Set<string>(
          prevIds
            .map((entry) => parseSlotStudentEntry(entry))
            .filter((p) => !p.isCustom && Boolean(p.baseId))
            .map((p) => p.baseId)
        )
      );
      for (const stId of affectedIds) {
        const stObj = students.find((s) => s.id === stId);
        if (stObj && (stObj.weeklySlots || []).includes(slotId)) {
          await updateDoc(doc(db, "insanos_students", stId), {
            weeklySlots: (stObj.weeklySlots || []).filter((id) => id !== slotId),
            updatedAt: new Date().toISOString(),
          });
        }
      }

      toast.success("Horário limpo no Insanos MC e liberado!");
      setEditingSlot(null);
      setShowDeleteSlotConfirm(false);
    } catch (err: any) {
      console.error("Erro ao limpar horário Insanos:", err);
      toast.error(`Erro ao limpar horário: ${err?.message || "Erro desconhecido"}`);
    }
  };

  const activeStudentsList = useMemo(
    () => students.filter((s) => s.status !== "Encerrado"),
    [students]
  );

  const insanosAttendanceRows = useMemo(
    () =>
      activeStudentsList.map((st) => {
        const slotLabels = (st.weeklySlots || [])
          .map((sId) => {
            const p = parseSlotDocId(sId);
            return p ? `${p.day} ${p.hourRange}` : sId;
          })
          .join(" • ");
        return {
          id: st.id,
          name: st.name,
          subtitle: [
            st.memberGroup,
            st.instrument,
            st.modality,
            st.isInclusive ? "Inclusivo" : "",
            slotLabels,
          ]
            .filter(Boolean)
            .join(" • "),
          records: insanosAttendance[st.id] || {},
        };
      }),
    [activeStudentsList, insanosAttendance]
  );

  const handleSetInsanosAttendance = async (
    studentId: string,
    dateStr: string,
    status: AttendanceStatus | null
  ) => {
    const existing = { ...(insanosAttendance[studentId] || {}) };
    if (status === null) {
      delete existing[dateStr];
    } else {
      existing[dateStr] = status;
    }
    await setDoc(doc(db, "insanos_attendance", studentId), {
      id: studentId,
      studentId,
      records: existing,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleToggleInsanosClosure = async (
    dateStr: string,
    reason: string | null
  ) => {
    if (reason === null) {
      await deleteDoc(doc(db, "insanos_closures", dateStr));
    } else {
      await setDoc(doc(db, "insanos_closures", dateStr), {
        id: dateStr,
        dateStr,
        reason: reason.trim().slice(0, 150) || "Feriado / Recesso",
        updatedAt: new Date().toISOString(),
      });
    }
  };

  const currentFormSavedDiscount = Math.max(
    0,
    (Number(studentForm.baseImoValue) || 0) - (Number(studentForm.tuitionValue) || 0)
  );

  return (
    <div className="rounded-3xl bg-zinc-950 border border-zinc-400/35 shadow-[0_25px_70px_-15px_rgba(244,244,245,0.12)] overflow-hidden text-zinc-100">
      {/* Isolated Insanos MC & Lokas MC Header */}
      <div className="bg-gradient-to-r from-zinc-950 via-zinc-900 to-zinc-950 border-b border-zinc-400/25 p-5 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-4">
          <button
            type="button"
            onClick={() => setShowFlyerModal(true)}
            title="Clique para ampliar o banner da campanha Insanos MC & Lokas MC"
            className="h-16 w-14 rounded-2xl overflow-hidden border-2 border-zinc-300/60 shrink-0 shadow-lg hover:scale-105 transition-transform cursor-pointer bg-zinc-900"
          >
            <img
              src={INSANOS_FLYER_IMAGE}
              alt="IMO x Insanos MC e Lokas MC"
              className="w-full h-full object-cover"
            />
          </button>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-black uppercase tracking-widest bg-zinc-100 text-zinc-950 px-2.5 py-0.5 rounded-full">
                30% OFF CONVÊNIO IMO
              </span>
              <span className="text-[10px] font-bold uppercase tracking-wider bg-zinc-200/15 text-zinc-200 border border-zinc-400/35 px-2.5 py-0.5 rounded-full">
                Insanos MC & Lokas MC + Cônjuges e Filhos
              </span>
              <span className="text-[10px] font-bold uppercase tracking-wider bg-zinc-900 text-zinc-200 border border-zinc-400/40 px-2.5 py-0.5 rounded-full flex items-center gap-1">
                <Lock className="h-3 w-3" />
                Convênio IMO • ADM
              </span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white mt-1.5 uppercase">
              Insanos MC & Lokas MC • Convênio IMO
            </h2>
            <p className="text-xs sm:text-sm text-zinc-300 mt-0.5">
              Aulas Online, Presenciais e Inclusivas com <strong className="text-amber-400">30% de desconto automático</strong> sobre a tabela IMO • WhatsApp {INSANOS_WHATSAPP}.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            type="button"
            onClick={() => setShowFlyerModal(true)}
            className="bg-zinc-200/15 hover:bg-zinc-200/25 text-zinc-100 border border-zinc-400/45 rounded-xl px-4 py-5 text-xs font-black uppercase tracking-wider flex items-center gap-2 cursor-pointer"
          >
            <ImageIcon className="h-4 w-4" />
            <span>Ver Banner</span>
          </Button>
          <Button
            type="button"
            onClick={onBackToImo}
            className="bg-zinc-900 hover:bg-zinc-800 text-zinc-100 border border-zinc-700 rounded-xl px-4 py-5 text-xs font-black uppercase tracking-wider flex items-center gap-2 cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4 text-zinc-200" />
            <span>Voltar para o IMO</span>
          </Button>
        </div>
      </div>

      {/* Sub-navigation tabs */}
      <div className="px-5 sm:px-7 pt-5 pb-3 border-b border-zinc-900 bg-zinc-950/80 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setActiveTab("finance")}
          className={`px-4 py-3 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-2 transition-all cursor-pointer ${
            activeTab === "finance"
              ? "bg-zinc-100 text-zinc-950 shadow-lg shadow-white/10"
              : "bg-zinc-900 text-zinc-400 hover:text-white border border-zinc-800"
          }`}
        >
          <Wallet className="h-4 w-4" />
          <span>Ganhos do Mês</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("students")}
          className={`px-4 py-3 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-2 transition-all cursor-pointer ${
            activeTab === "students"
              ? "bg-zinc-100 text-zinc-950 shadow-lg shadow-white/10"
              : "bg-zinc-900 text-zinc-400 hover:text-white border border-zinc-800"
          }`}
        >
          <Users className="h-4 w-4" />
          <span>Alunos Insanos ({students.length})</span>
          {pendingRequests.length > 0 && (
            <span className="ml-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-400 text-zinc-950 animate-pulse">
              {pendingRequests.length} pendente{pendingRequests.length > 1 ? "s" : ""}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("schedule")}
          className={`px-4 py-3 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-2 transition-all cursor-pointer ${
            activeTab === "schedule"
              ? "bg-zinc-100 text-zinc-950 shadow-lg shadow-white/10"
              : "bg-zinc-900 text-zinc-400 hover:text-white border border-zinc-800"
          }`}
        >
          <Calendar className="h-4 w-4" />
          <span>Quadro de Horários</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("attendance")}
          className={`px-4 py-3 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-2 transition-all cursor-pointer ${
            activeTab === "attendance"
              ? "bg-zinc-100 text-zinc-950 shadow-lg shadow-white/10"
              : "bg-zinc-900 text-zinc-400 hover:text-white border border-zinc-800"
          }`}
        >
          <ClipboardCheck className="h-4 w-4" />
          <span>Quadro de Presença</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("chat")}
          className={`px-4 py-3 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-2 transition-all cursor-pointer ${
            activeTab === "chat"
              ? "bg-zinc-100 text-zinc-950 shadow-lg shadow-white/10"
              : "bg-zinc-900 text-zinc-400 hover:text-white border border-zinc-800"
          }`}
        >
          <MessageSquare className="h-4 w-4" />
          <span>Bate-Papo Insanos</span>
          {totalInsanosUnread > 0 && (
            <span className="ml-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-400 text-zinc-950 animate-pulse">
              {totalInsanosUnread}
            </span>
          )}
        </button>
      </div>

      {/* Body */}
      <div className="p-5 sm:p-7 space-y-6">
        {loading ? (
          <div className="py-16 flex flex-col items-center justify-center text-zinc-400 gap-3">
            <Clock className="h-10 w-10 text-zinc-200 animate-spin" />
            <span className="text-xs font-black uppercase tracking-widest">
              Carregando ambiente particular Insanos MC...
            </span>
          </div>
        ) : null}

        {!loading && pendingRequests.length > 0 && activeTab !== "students" && (
          <div className="rounded-2xl border border-amber-400/50 bg-amber-500/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Lock className="h-5 w-5 text-amber-300 shrink-0 animate-pulse" />
              <div className="text-xs">
                <p className="font-black uppercase text-amber-200">
                  {pendingRequests.length}{" "}
                  {pendingRequests.length === 1
                    ? "novo membro Insanos / Lokas MC aguardando liberação"
                    : "novos membros Insanos / Lokas MC aguardando liberação"}
                </p>
                <p className="text-zinc-300">
                  O aplicativo permanece travado para essas contas até você confirmar o vínculo e clicar em Aprovar.
                </p>
              </div>
            </div>
            <Button
              type="button"
              onClick={() => setActiveTab("students")}
              className="bg-amber-400 hover:bg-amber-300 text-zinc-950 font-black text-xs uppercase rounded-xl h-9 px-4 shrink-0"
            >
              Ver Solicitações
            </Button>
          </div>
        )}

        {/* TAB 1: MONTHLY FINANCE & EARNINGS CONTROL */}
        {!loading && activeTab === "finance" && (
          <div className="space-y-6">
            {/* Month Switcher */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-zinc-900/80 border border-zinc-800 rounded-2xl p-4">
              <div>
                <span className="text-[10px] font-black uppercase tracking-widest text-amber-400 block">
                  Controle Financeiro • Convênio IMO (Valores já com 30% OFF)
                </span>
                <h3 className="text-xl font-black text-white capitalize">
                  {formatMonthLabel(selectedMonth)}
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  onClick={() => setSelectedMonth((m) => shiftMonthKey(m, -1))}
                  className="bg-zinc-800 hover:bg-zinc-700 text-white rounded-xl h-10 px-3"
                  title="Mês anterior"
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <Button
                  type="button"
                  onClick={() => setSelectedMonth(getCurrentMonthKey())}
                  className="bg-zinc-800 hover:bg-zinc-700 text-amber-300 font-bold text-xs uppercase rounded-xl h-10 px-4"
                >
                  Mês Atual
                </Button>
                <Button
                  type="button"
                  onClick={() => setSelectedMonth((m) => shiftMonthKey(m, 1))}
                  className="bg-zinc-800 hover:bg-zinc-700 text-white rounded-xl h-10 px-3"
                  title="Próximo mês"
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>

            {/* KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-zinc-900 border border-zinc-400/30 rounded-2xl p-5 space-y-1.5">
                <span className="text-[10px] font-black uppercase tracking-widest text-zinc-400 flex items-center gap-1.5">
                  <DollarSign className="h-3.5 w-3.5 text-amber-400" />
                  Previsão Total do Mês
                </span>
                <p className="text-2xl font-black text-white tabular-nums">
                  {formatBRL(financeSummary.expected)}
                </p>
                <p className="text-[11px] text-zinc-500">
                  Economia de {formatBRL(financeSummary.discountTotal)} concedida (30%)
                </p>
              </div>

              <div className="bg-emerald-950/30 border border-emerald-500/35 rounded-2xl p-5 space-y-1.5">
                <span className="text-[10px] font-black uppercase tracking-widest text-emerald-400 flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Já Recebido no Mês
                </span>
                <p className="text-2xl font-black text-emerald-300 tabular-nums">
                  {formatBRL(financeSummary.received)}
                </p>
                <p className="text-[11px] text-emerald-400/70">
                  {financeSummary.paidCount}{" "}
                  {financeSummary.paidCount === 1 ? "aluno quitado" : "alunos quitados"}
                </p>
              </div>

              <div className="bg-amber-950/20 border border-amber-500/30 rounded-2xl p-5 space-y-1.5">
                <span className="text-[10px] font-black uppercase tracking-widest text-amber-400 flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5" />
                  Falta Receber
                </span>
                <p className="text-2xl font-black text-amber-300 tabular-nums">
                  {formatBRL(financeSummary.pendingAmount)}
                </p>
                <p className="text-[11px] text-amber-400/70">
                  {financeSummary.pendingCount}{" "}
                  {financeSummary.pendingCount === 1 ? "pendente" : "pendentes"}
                </p>
              </div>

              <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-1.5">
                <span className="text-[10px] font-black uppercase tracking-widest text-zinc-400 flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5 text-zinc-200" />
                  Base Insanos / Lokas
                </span>
                <p className="text-2xl font-black text-white tabular-nums">
                  {financeSummary.activeStudentsCount}{" "}
                  <span className="text-sm font-bold text-zinc-400">ativos</span>
                </p>
                <p className="text-[11px] text-zinc-500">
                  {financeSummary.weeklyClassesCount} horários semanais na grade
                </p>
              </div>
            </div>

            {/* Filter & Quick Add */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                {(
                  [
                    { id: "todos", label: "Todos" },
                    { id: "pendente", label: "Pendentes" },
                    { id: "pago", label: "Pagos" },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFinanceStatusFilter(f.id)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer ${
                      financeStatusFilter === f.id
                        ? "bg-zinc-100 text-zinc-950"
                        : "bg-zinc-900 text-zinc-400 hover:text-white border border-zinc-800"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <Button
                type="button"
                onClick={openCreateStudentModal}
                className="bg-zinc-100 hover:bg-white text-zinc-950 font-black text-xs uppercase tracking-wider rounded-xl h-10 px-4 flex items-center gap-2"
              >
                <Plus className="h-4 w-4" />
                <span>Cadastrar Aluno Insanos (-30%)</span>
              </Button>
            </div>

            {deferredStartInfo.count > 0 && deferredStartInfo.earliestDueMonth && (
              <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <span className="text-amber-200 font-semibold">
                  📅 <strong>{deferredStartInfo.count}</strong>{" "}
                  {deferredStartInfo.count === 1 ? "aluno cadastrado iniciará" : "alunos cadastrados iniciarão"} a mensalidade somente a partir de{" "}
                  <strong className="text-white">{formatMonthLabel(deferredStartInfo.earliestDueMonth)}</strong>.
                </span>
                <Button
                  type="button"
                  onClick={() => setSelectedMonth(deferredStartInfo.earliestDueMonth!)}
                  className="bg-zinc-100 hover:bg-white text-zinc-950 font-black text-[11px] uppercase rounded-xl h-8 px-3 shrink-0"
                >
                  Ver {formatMonthLabel(deferredStartInfo.earliestDueMonth)}
                </Button>
              </div>
            )}

            {/* Monthly Receivables List */}
            {filteredFinanceRows.length === 0 ? (
              <div className="bg-zinc-900/60 border border-zinc-800 rounded-2xl p-10 text-center space-y-3">
                <Wallet className="h-10 w-10 text-zinc-600 mx-auto" />
                <h4 className="text-base font-black text-zinc-200">
                  {monthlyRows.length === 0
                    ? deferredStartInfo.count > 0
                      ? `Nenhuma mensalidade vence em ${formatMonthLabel(selectedMonth)}`
                      : "Nenhum membro Insanos / Lokas cadastrado ainda"
                    : "Nenhum lançamento neste filtro"}
                </h4>
                <p className="text-xs text-zinc-500 max-w-md mx-auto">
                  {monthlyRows.length === 0 && deferredStartInfo.count > 0
                    ? `Os alunos cadastrados recentemente têm o primeiro vencimento programado a partir de ${formatMonthLabel(deferredStartInfo.earliestDueMonth!)}.`
                    : "Cadastre os membros do Insanos MC, Lokas MC, cônjuges e filhos com cálculo automático de 30% de desconto sobre os valores da IMO."}
                </p>
                {monthlyRows.length === 0 && deferredStartInfo.count === 0 && (
                  <Button
                    type="button"
                    onClick={openCreateStudentModal}
                    className="bg-zinc-100 hover:bg-white text-zinc-950 font-black text-xs uppercase rounded-xl px-5 py-2.5"
                  >
                    + Cadastrar Primeiro Aluno (-30%)
                  </Button>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                {filteredFinanceRows.map((row) => {
                  const slotLabels = row.weeklySlots
                    .map((sId) => {
                      const p = parseSlotDocId(sId);
                      return p ? `${p.day} ${p.hourRange}` : sId;
                    })
                    .join(" • ");

                  return (
                    <div
                      key={row.studentId}
                      className={`rounded-2xl border p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 transition-all ${
                        row.status === "pago"
                          ? "bg-emerald-950/20 border-emerald-500/30"
                          : row.status === "parcial"
                            ? "bg-amber-950/15 border-amber-500/30"
                            : "bg-zinc-900/90 border-zinc-800"
                      }`}
                    >
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-base font-black text-white">
                            {row.studentName}
                          </span>
                          <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-zinc-200/15 text-zinc-100 border border-zinc-400/40">
                            {row.memberGroup}
                          </span>
                          <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-200 border border-zinc-700">
                            {row.modality}
                          </span>
                          {row.isInclusive && (
                            <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
                              Inclusiva
                            </span>
                          )}
                          {row.courses.map((course) => (
                            <span
                              key={course}
                              className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-300"
                            >
                              {course}
                            </span>
                          ))}
                          <span
                            className={`text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full ${
                              row.status === "pago"
                                ? "bg-emerald-500 text-zinc-950"
                                : row.status === "parcial"
                                  ? "bg-amber-400 text-zinc-950"
                                  : "bg-rose-500/15 text-rose-300 border border-rose-500/30"
                            }`}
                          >
                            {row.status === "pago"
                              ? "Pago"
                              : row.status === "parcial"
                                ? "Parcial"
                                : "Pendente"}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-400">
                          <span>
                            Cobrança:{" "}
                            <strong className="text-zinc-200">
                              {row.billingType === "por_aula"
                                ? `${formatBRL(row.unitValue)} / aula × ${row.lessonsCount} aulas`
                                : `Mensalidade (${formatBRL(row.unitValue)})`}
                            </strong>
                          </span>
                          {row.baseImoValue > row.unitValue && (
                            <span className="text-amber-400 font-bold">
                              Tabela IMO {formatBRL(row.baseImoValue)} (-{row.discountPercent}%)
                            </span>
                          )}
                          <span className="text-amber-300 font-semibold">
                            Venc. {String(row.dueDay).padStart(2, "0")} de {formatMonthLabel(row.dueMonth)}
                          </span>
                          {slotLabels && (
                            <span className="text-zinc-200 font-semibold">
                              ⏰ {slotLabels}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 sm:gap-4 justify-between lg:justify-end">
                        <div className="text-left lg:text-right">
                          <span className="text-[10px] font-bold uppercase text-zinc-500 block">
                            Valor c/ Desconto
                          </span>
                          <span className="text-lg font-black text-white tabular-nums">
                            {formatBRL(row.expectedAmount)}
                          </span>
                          {row.paidAmount > 0 && row.status !== "pago" && (
                            <span className="text-[11px] text-emerald-400 block">
                              Recebido: {formatBRL(row.paidAmount)}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <Button
                            type="button"
                            onClick={() =>
                              setEditingPaymentRow({
                                studentId: row.studentId,
                                studentName: row.studentName,
                                billingType: row.billingType,
                                unitValue: row.unitValue,
                                lessonsCount: row.lessonsCount,
                                expectedAmount: row.expectedAmount,
                                paidAmount: row.paidAmount,
                                dueDay: row.dueDay || 10,
                                dueMonth: row.dueMonth || selectedMonth,
                                status: row.status,
                                paymentMethod: row.paymentMethod || "Pix",
                                notes: row.notes || "",
                                applyToStudent: true,
                              })
                            }
                            className="bg-zinc-800 hover:bg-zinc-700 text-zinc-200 rounded-xl h-10 px-3 text-xs font-bold flex items-center gap-1.5"
                            title="Ajustar valor, vencimento e aulas"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            <span>Ajustar</span>
                          </Button>

                          <Button
                            type="button"
                            onClick={() => handleToggleQuickPaid(row)}
                            className={`rounded-xl h-10 px-4 text-xs font-black uppercase tracking-wider flex items-center gap-1.5 ${
                              row.status === "pago"
                                ? "bg-zinc-800 hover:bg-zinc-700 text-amber-300 border border-zinc-700"
                                : "bg-emerald-500 hover:bg-emerald-400 text-zinc-950"
                            }`}
                          >
                            <CheckCircle2 className="h-4 w-4" />
                            <span>
                              {row.status === "pago" ? "Reabrir" : "Confirmar Pago"}
                            </span>
                          </Button>

                          {!students.some((s) => s.id === row.studentId) && (
                            <Button
                              type="button"
                              onClick={() =>
                                setConfirmDeleteTarget({
                                  kind: "orphan_payment",
                                  studentId: row.studentId,
                                  studentName: row.studentName,
                                })
                              }
                              className="bg-red-500/15 hover:bg-red-600 text-red-300 hover:text-white border border-red-500/30 rounded-xl h-10 px-3 text-xs font-bold flex items-center gap-1.5"
                              title="Excluir registro financeiro de aluno removido"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>Excluir</span>
                            </Button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: INSANOS / LOKAS STUDENTS REGISTRY */}
        {!loading && activeTab === "students" && (
          <div className="space-y-5">
            {/* Pending Verification Queue */}
            {pendingRequests.length > 0 && (
              <div className="rounded-2xl border border-amber-400/45 bg-gradient-to-br from-amber-500/10 via-zinc-900 to-zinc-950 p-4 sm:p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="h-9 w-9 rounded-xl bg-amber-400 text-zinc-950 flex items-center justify-center shrink-0">
                      <Lock className="h-4 w-4" />
                    </div>
                    <div>
                      <h3 className="text-sm sm:text-base font-black uppercase text-white">
                        Solicitações Aguardando Liberação (-30% OFF)
                      </h3>
                      <p className="text-xs text-zinc-300">
                        Confirme se é realmente membro do Insanos MC, Lokas MC, cônjuge ou filho antes de desbloquear o aplicativo.
                      </p>
                    </div>
                  </div>
                  <span className="text-[11px] font-black uppercase bg-amber-400 text-zinc-950 px-3 py-1 rounded-full self-start sm:self-center">
                    {pendingRequests.length} travado{pendingRequests.length > 1 ? "s" : ""}
                  </span>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                  {pendingRequests.map((req) => {
                    const selectedPlanId: InsanosPlanId =
                      requestPlanMap[req.uid] ||
                      (req.modality === "Presencial" ? "mensal_presencial" : "mensal_online");
                    const preset =
                      IMO_BASE_PLANS_FOR_INSANOS.find((p) => p.id === selectedPlanId) ||
                      IMO_BASE_PLANS_FOR_INSANOS[0];
                    const discounted = calculateInsanosDiscountedValue(
                      preset.baseImoValue,
                      INSANOS_DISCOUNT_PERCENT
                    );
                    const cleanPhoneDigits = (req.phone || "").replace(/\D/g, "");
                    const waUrl = cleanPhoneDigits
                      ? `https://wa.me/${cleanPhoneDigits.startsWith("55") ? cleanPhoneDigits : `55${cleanPhoneDigits}`}?text=${encodeURIComponent(
                          `Olá ${req.name}! Aqui é o Prof. Ronan do IMO. Recebi seu cadastro pelo convênio Insanos MC / Lokas MC para confirmar seu vínculo e liberar o aplicativo com 30% de desconto.`
                        )}`
                      : null;

                    return (
                      <div
                        key={req.uid}
                        className="rounded-2xl bg-zinc-950/90 border border-zinc-700 p-4 space-y-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-950">
                                {req.memberGroup}
                              </span>
                              <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-200 border border-zinc-700">
                                {req.modality}
                              </span>
                              {req.isInclusive && (
                                <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
                                  Inclusiva
                                </span>
                              )}
                              <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-400/40">
                                Travado
                              </span>
                            </div>
                            <h4 className="text-base font-black text-white">{req.name}</h4>
                            <p className="text-xs text-zinc-400 flex items-center gap-1.5 break-all">
                              <Mail className="h-3.5 w-3.5 shrink-0" />
                              {req.email}
                            </p>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs text-zinc-300 bg-zinc-900/80 rounded-xl p-2.5 border border-zinc-800">
                          <div>
                            <span className="text-zinc-500">WhatsApp:</span>{" "}
                            <strong className="text-white">{req.phone || "Não informado"}</strong>
                          </div>
                          <div>
                            <span className="text-zinc-500">Cursos / Instrumentos:</span>{" "}
                            <strong className="text-white">
                              {formatCoursesSummary(parseCoursesList(req.courses, req.instrument, "Guitarra"), "Guitarra", 400)}
                            </strong>
                          </div>
                          {req.division && (
                            <div>
                              <span className="text-zinc-500">Divisão:</span>{" "}
                              <strong className="text-zinc-200">{req.division}</strong>
                            </div>
                          )}
                          {req.titularName && (
                            <div>
                              <span className="text-zinc-500">Titular MC:</span>{" "}
                              <strong className="text-amber-300">{req.titularName}</strong>
                            </div>
                          )}
                        </div>

                        {req.notes && (
                          <p className="text-[11px] text-zinc-400 italic">Obs: {req.notes}</p>
                        )}

                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-zinc-400 block">
                            Plano ao aprovar (já aplica -30% sobre a tabela IMO):
                          </label>
                          <select
                            value={selectedPlanId}
                            onChange={(e) =>
                              setRequestPlanMap((prev) => ({
                                ...prev,
                                [req.uid]: e.target.value as InsanosPlanId,
                              }))
                            }
                            className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-3 h-9 text-xs font-bold text-white focus:outline-none focus:border-zinc-300"
                          >
                            {IMO_BASE_PLANS_FOR_INSANOS.filter((p) => p.id !== "personalizado").map(
                              (p) => (
                                <option key={p.id} value={p.id}>
                                  {p.label} — IMO {formatBRL(p.baseImoValue)} →{" "}
                                  {formatBRL(
                                    calculateInsanosDiscountedValue(
                                      p.baseImoValue,
                                      INSANOS_DISCOUNT_PERCENT
                                    )
                                  )}
                                </option>
                              )
                            )}
                          </select>
                        </div>

                        {students.some((s) => !s.linkedUserUid) && (
                          <div className="space-y-1">
                            <label className="text-[11px] font-bold text-zinc-400 block">
                              Vincular a ficha já cadastrada no Insanos (opcional):
                            </label>
                            <select
                              value={requestLinkStudentMap[req.uid] || ""}
                              onChange={(e) =>
                                setRequestLinkStudentMap((prev) => ({
                                  ...prev,
                                  [req.uid]: e.target.value,
                                }))
                              }
                              className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-3 h-9 text-xs font-bold text-white focus:outline-none focus:border-zinc-300"
                            >
                              <option value="">Criar nova ficha automaticamente</option>
                              {students
                                .filter((s) => !s.linkedUserUid)
                                .map((st) => (
                                  <option key={st.id} value={st.id}>
                                    Vincular a: {st.name} ({st.memberGroup})
                                  </option>
                                ))}
                            </select>
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <Button
                            type="button"
                            disabled={processingRequestId === req.uid}
                            onClick={() => handleApproveMembershipRequest(req)}
                            className="bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-black text-xs uppercase rounded-xl h-9 px-3.5 flex items-center gap-1.5 flex-1 min-w-[180px]"
                          >
                            <Unlock className="h-3.5 w-3.5" />
                            <span>
                              {processingRequestId === req.uid
                                ? "Liberando..."
                                : `Aprovar & Liberar (${formatBRL(discounted)})`}
                            </span>
                          </Button>

                          {waUrl && (
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center justify-center gap-1.5 bg-zinc-800 hover:bg-zinc-700 text-emerald-300 border border-zinc-700 font-bold text-xs rounded-xl h-9 px-3"
                              title="Confirmar vínculo pelo WhatsApp"
                            >
                              <Phone className="h-3.5 w-3.5" />
                              <span>WhatsApp</span>
                            </a>
                          )}

                          <Button
                            type="button"
                            disabled={processingRequestId === req.uid}
                            onClick={() => handleRejectMembershipRequest(req)}
                            className="bg-amber-500/15 hover:bg-amber-600 text-amber-300 hover:text-white border border-amber-500/30 font-bold text-xs rounded-xl h-9 px-3 flex items-center gap-1"
                          >
                            <Ban className="h-3.5 w-3.5" />
                            <span>Recusar</span>
                          </Button>

                          <Button
                            type="button"
                            disabled={processingRequestId === req.uid}
                            onClick={() => handleDeleteMembershipRequest(req)}
                            className="bg-red-500/15 hover:bg-red-600 text-red-300 hover:text-white border border-red-500/30 font-bold text-xs rounded-xl h-9 px-3 flex items-center gap-1"
                            title="Excluir definitivamente este cadastro"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Excluir</span>
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Rejected requests toggle (in case Prof. Ronan wants to unblock a previously rejected user) */}
            {rejectedRequests.length > 0 && (
              <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-zinc-400">
                    Cadastros recusados / bloqueados ({rejectedRequests.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowRejectedRequests((v) => !v)}
                    className="text-xs font-black uppercase text-zinc-200 hover:text-white underline cursor-pointer"
                  >
                    {showRejectedRequests ? "Ocultar" : "Visualizar / Desbloquear"}
                  </button>
                </div>
                {showRejectedRequests && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {rejectedRequests.map((req) => (
                      <div
                        key={req.uid}
                        className="rounded-xl bg-zinc-950 border border-zinc-800 p-3 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-black text-white truncate">{req.name}</p>
                          <p className="text-[11px] text-zinc-400 truncate">
                            {req.email} • {req.memberGroup}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <Button
                            type="button"
                            disabled={processingRequestId === req.uid}
                            onClick={() => handleApproveMembershipRequest(req)}
                            className="bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-black text-[11px] uppercase rounded-lg h-8 px-3"
                          >
                            Aprovar e Liberar
                          </Button>
                          <Button
                            type="button"
                            disabled={processingRequestId === req.uid}
                            onClick={() => handleDeleteMembershipRequest(req)}
                            className="bg-red-500/15 hover:bg-red-600 text-red-300 hover:text-white border border-red-500/30 font-bold text-[11px] rounded-lg h-8 px-2.5 flex items-center gap-1"
                            title="Excluir cadastro definitivamente"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Excluir</span>
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
            <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
              <div className="flex flex-col sm:flex-row gap-2.5 flex-1">
                <div className="relative flex-1 max-w-md">
                  <Search className="h-4 w-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={studentSearch}
                    onChange={(e) => setStudentSearch(e.target.value)}
                    placeholder="Buscar membro, cônjuge, filho(a), divisão, curso ou instrumento..."
                    className="w-full bg-zinc-900 border border-zinc-800 rounded-xl pl-10 pr-4 h-11 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-zinc-300"
                  />
                </div>
                <select
                  value={studentGroupFilter}
                  onChange={(e) =>
                    setStudentGroupFilter(
                      e.target.value as "Todos" | InsanosMemberGroup
                    )
                  }
                  className="bg-zinc-900 border border-zinc-800 rounded-xl px-3.5 h-11 text-xs font-bold text-zinc-200 focus:outline-none focus:border-zinc-300"
                >
                  <option value="Todos">Todos Vínculos MC</option>
                  {INSANOS_MEMBER_GROUPS.map((grp) => (
                    <option key={grp} value={grp}>
                      {grp}
                    </option>
                  ))}
                </select>
                <select
                  value={studentStatusFilter}
                  onChange={(e) =>
                    setStudentStatusFilter(
                      e.target.value as "Todos" | "Ativo" | "Pausado" | "Encerrado"
                    )
                  }
                  className="bg-zinc-900 border border-zinc-800 rounded-xl px-3.5 h-11 text-xs font-bold text-zinc-200 focus:outline-none focus:border-zinc-300"
                >
                  <option value="Todos">Todos Status</option>
                  <option value="Ativo">Ativos</option>
                  <option value="Pausado">Pausados</option>
                  <option value="Encerrado">Encerrados</option>
                </select>
              </div>

              <Button
                type="button"
                onClick={openCreateStudentModal}
                className="bg-zinc-100 hover:bg-white text-zinc-950 font-black text-xs uppercase tracking-wider rounded-xl h-11 px-5 flex items-center gap-2 shrink-0"
              >
                <Plus className="h-4 w-4" />
                <span>Novo Aluno Insanos (-30%)</span>
              </Button>
            </div>

            {filteredStudents.length === 0 ? (
              <div className="bg-zinc-900/60 border border-zinc-800 rounded-2xl p-10 text-center space-y-3">
                <Users className="h-10 w-10 text-zinc-600 mx-auto" />
                <p className="text-sm font-bold text-zinc-300">
                  Nenhum aluno encontrado no convênio particular Insanos MC / Lokas MC.
                </p>
                <p className="text-xs text-zinc-500">
                  Estes alunos pertencem à IMO com 30% de desconto e ficam visíveis apenas para você.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredStudents.map((student) => {
                  const slotsReadable = (student.weeklySlots || []).map((sId) => {
                    const parsed = parseSlotDocId(sId);
                    return parsed ? `${parsed.day} • ${parsed.hourRange}` : sId;
                  });
                  return (
                    <div
                      key={student.id}
                      className="bg-zinc-900/90 border border-zinc-800 hover:border-zinc-300/50 rounded-2xl p-5 flex flex-col justify-between gap-4 transition-all"
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-zinc-200/15 text-zinc-100 border border-zinc-400/40">
                                {student.memberGroup}
                              </span>
                              <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-200 border border-zinc-700">
                                {student.modality}
                              </span>
                              {student.isInclusive && (
                                <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 flex items-center gap-1">
                                  <HeartHandshake className="h-3 w-3" />
                                  Inclusiva
                                </span>
                              )}
                              <span
                                className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${
                                  student.status === "Ativo"
                                    ? "bg-emerald-500/15 text-emerald-300"
                                    : student.status === "Pausado"
                                      ? "bg-amber-500/15 text-amber-300"
                                      : "bg-zinc-800 text-zinc-400"
                                }`}
                              >
                                {student.status}
                              </span>
                            </div>
                            <h4 className="text-lg font-black text-white mt-1.5">
                              {student.name}
                            </h4>
                            <div className="flex flex-wrap items-center gap-1.5 mt-1">
                              {parseCoursesList(student.courses, student.instrument, "Música").map((course) => (
                                <span
                                  key={course}
                                  className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-zinc-800 text-zinc-200 border border-zinc-700"
                                >
                                  {course}
                                </span>
                              ))}
                              {student.phone && (
                                <span className="text-xs text-zinc-400">• {student.phone}</span>
                              )}
                            </div>
                            {(student.titularName || student.division) && (
                              <p className="text-[11px] text-amber-300/90 mt-0.5">
                                {student.titularName ? `Titular MC: ${student.titularName}` : ""}
                                {student.titularName && student.division ? " • " : ""}
                                {student.division ? `Divisão: ${student.division}` : ""}
                              </p>
                            )}
                          </div>

                          <div className="text-right shrink-0">
                            <span className="text-[10px] font-black uppercase text-amber-400 block">
                              -{student.discountPercent ?? 30}% OFF ({student.billingType === "por_aula" ? "Aula" : "Mês"})
                            </span>
                            {Number(student.baseImoValue) > Number(student.tuitionValue) && (
                              <span className="text-[11px] text-zinc-500 line-through block tabular-nums">
                                IMO {formatBRL(student.baseImoValue)}
                              </span>
                            )}
                            <span className="text-base font-black text-emerald-400 tabular-nums">
                              {formatBRL(student.tuitionValue)}
                            </span>
                          </div>
                        </div>

                        {slotsReadable.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {slotsReadable.map((lbl, idx) => (
                              <span
                                key={idx}
                                className="text-[11px] font-bold bg-zinc-950 border border-zinc-400/35 text-zinc-200 px-2.5 py-1 rounded-lg flex items-center gap-1"
                              >
                                <Clock className="h-3 w-3" />
                                {lbl}
                              </span>
                            ))}
                          </div>
                        )}

                        {student.notes && (
                          <p className="text-xs text-zinc-400 italic bg-zinc-950/60 p-2.5 rounded-xl border border-zinc-800/70">
                            {student.notes}
                          </p>
                        )}
                      </div>

                      <div className="pt-3 border-t border-zinc-800 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[11px] text-zinc-400">
                            {(() => {
                              const effMonth = resolveEffectiveFirstDueMonth(
                                student.firstDueMonth,
                                student.createdAt
                              );
                              return `Vencimento dia ${student.dueDay || 10}${
                                effMonth ? ` • A partir de ${formatMonthLabel(effMonth)}` : ""
                              }`;
                            })()}
                          </span>
                          {student.linkedUserUid && (() => {
                            const linkedReq = requestByUid.get(student.linkedUserUid);
                            const isAppUnlocked =
                              linkedReq ? linkedReq.status === "approved" : student.status === "Ativo";
                            return (
                              <span
                                className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full flex items-center gap-1 ${
                                  isAppUnlocked
                                    ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                                    : "bg-amber-500/15 text-amber-300 border border-amber-500/30"
                                }`}
                              >
                                {isAppUnlocked ? (
                                  <>
                                    <Unlock className="h-3 w-3" />
                                    App Liberado
                                  </>
                                ) : (
                                  <>
                                    <Lock className="h-3 w-3" />
                                    App Travado
                                  </>
                                )}
                              </span>
                            );
                          })()}
                        </div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <Button
                            type="button"
                            onClick={() => openChatWithInsanosStudent(student)}
                            className="bg-zinc-200/15 hover:bg-zinc-200/25 text-zinc-100 border border-zinc-400/35 rounded-xl h-9 px-3 text-xs font-bold flex items-center gap-1.5"
                          >
                            <MessageSquare className="h-3.5 w-3.5" />
                            <span>Chat</span>
                          </Button>
                          {student.linkedUserUid && (() => {
                            const linkedReq = requestByUid.get(student.linkedUserUid);
                            const isAppUnlocked =
                              linkedReq ? linkedReq.status === "approved" : student.status === "Ativo";
                            return (
                              <Button
                                type="button"
                                disabled={togglingLockStudentId === student.id}
                                onClick={() => handleToggleStudentAppLock(student, isAppUnlocked)}
                                className={`rounded-xl h-9 px-3 text-xs font-bold flex items-center gap-1.5 ${
                                  isAppUnlocked
                                    ? "bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30"
                                    : "bg-emerald-500 hover:bg-emerald-400 text-zinc-950"
                                }`}
                              >
                                {isAppUnlocked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                                <span>{isAppUnlocked ? "Travar App" : "Liberar App"}</span>
                              </Button>
                            );
                          })()}
                          <Button
                            type="button"
                            onClick={() => openEditStudentModal(student)}
                            className="bg-zinc-800 hover:bg-zinc-700 text-zinc-100 rounded-xl h-9 px-3 text-xs font-bold flex items-center gap-1.5"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            <span>Editar</span>
                          </Button>
                          <Button
                            type="button"
                            onClick={() => handleDeleteStudent(student)}
                            className="rounded-xl h-9 px-3 text-xs font-bold flex items-center gap-1.5 bg-red-500/15 hover:bg-red-600 hover:text-white text-red-400 border border-red-500/30"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Excluir</span>
                          </Button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: INSANOS SCHEDULE GRID (SYNCED WITH IMO AVAILABILITY LOCKS) */}
        {!loading && activeTab === "schedule" && (
          <div className="space-y-4">
            <div className="bg-zinc-200/10 border border-zinc-400/35 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 text-xs text-zinc-200">
                <ShieldCheck className="h-5 w-5 text-zinc-100 shrink-0 mt-0.5" />
                <div>
                  <p className="font-black uppercase tracking-wider text-white">
                    Bloqueio Mútuo entre Escolas Ativo
                  </p>
                  <p className="text-zinc-300 mt-0.5">
                    Qualquer horário com aluno marcado aqui no <strong>Insanos MC</strong> bloqueia automaticamente o mesmo horário na <strong>IMO</strong>, <strong>Gborges</strong> e <strong>Mellodias</strong> — e horários ocupados nessas escolas aparecem bloqueados como <strong>Indisponível</strong> aqui.
                  </p>
                </div>
              </div>
            </div>

            {/* Legend & Day Filter */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold">
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1.5 text-zinc-200">
                  <span className="h-2.5 w-2.5 rounded-full bg-zinc-200 inline-block" />
                  Aula Regular
                </span>
                <span className="inline-flex items-center gap-1.5 text-sky-300">
                  <span className="h-2.5 w-2.5 rounded-full bg-sky-500 inline-block" />
                  Reposição de Aula
                </span>
                <span className="inline-flex items-center gap-1.5 text-violet-300">
                  <span className="h-2.5 w-2.5 rounded-full bg-violet-500 inline-block" />
                  Aula Experimental
                </span>
                <span className="inline-flex items-center gap-1.5 text-rose-300">
                  <span className="h-2.5 w-2.5 rounded-full bg-rose-500 inline-block" />
                  Indisponível (IMO / Gborges / Mellodias)
                </span>
              </div>
            </div>

            <div className="flex flex-row overflow-x-auto gap-1.5 pb-1">
              <button
                type="button"
                onClick={() => setSelectedDayFilter("Todos")}
                className={`py-2 px-3.5 rounded-xl text-xs font-black uppercase tracking-wider whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedDayFilter === "Todos"
                    ? "bg-zinc-100 text-zinc-950"
                    : "bg-zinc-900 text-zinc-400 border border-zinc-800"
                }`}
              >
                Semana Completa
              </button>
              {SCHOOL_DAYS.map((day) => (
                <button
                  key={day}
                  type="button"
                  onClick={() => setSelectedDayFilter(day)}
                  className={`py-2 px-3.5 rounded-xl text-xs font-black uppercase tracking-wider whitespace-nowrap shrink-0 cursor-pointer ${
                    selectedDayFilter === day
                      ? "bg-zinc-100 text-zinc-950"
                      : "bg-zinc-900 text-zinc-400 border border-zinc-800"
                  }`}
                >
                  {day}
                </button>
              ))}
            </div>

            <div className="w-full overflow-x-auto border border-zinc-800 rounded-2xl bg-zinc-900/60 shadow-xl">
              <table
                className={`w-full text-left border-collapse ${
                  selectedDayFilter === "Todos" ? "min-w-[1050px]" : "w-full"
                }`}
              >
                <thead>
                  <tr className="bg-zinc-800/95 text-zinc-100 border-b border-zinc-400/35">
                    <th className="py-3.5 px-3 text-center text-xs font-black uppercase tracking-wider w-[135px] border-r border-zinc-500/25">
                      ⏰ Horário
                    </th>
                    {SCHOOL_DAYS.filter(
                      (d) => selectedDayFilter === "Todos" || selectedDayFilter === d
                    ).map((day) => (
                      <th
                        key={day}
                        className="py-3.5 px-3 text-center text-xs font-black uppercase tracking-wider border-r border-zinc-500/25"
                      >
                        {day}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800 text-xs">
                  {SCHOOL_HOUR_RANGES.map((hourRange) => (
                    <tr key={hourRange} className="hover:bg-zinc-900/60 transition-colors">
                      <td className="py-3 px-2.5 text-center border-r border-zinc-800 bg-zinc-950/80 font-mono font-black text-zinc-100">
                        {hourRange}
                      </td>
                      {SCHOOL_DAYS.filter(
                        (d) => selectedDayFilter === "Todos" || selectedDayFilter === d
                      ).map((day) => {
                        const slotId = getScheduleSlotDocId(day, hourRange);
                        const slot = scheduleSlots[slotId];
                        const ids = slot?.studentIds || [];
                        const isBlocked = ids.length > 0 || Boolean(slot?.manualBlock);
                        const parsedEntries = ids.map((id) => parseSlotStudentEntry(id));
                        const hasMakeup = parsedEntries.some((p) => p.lessonType === "reposicao");
                        const hasTrial = parsedEntries.some((p) => p.lessonType === "experimental");
                        const hasRegular = parsedEntries.some((p) => p.lessonType === "normal");
                        const conflicts = getSlotExternalConflicts(slotId);

                        return (
                          <td
                            key={day}
                            onClick={() => openEditSlot(day, hourRange)}
                            className={`p-2.5 border-r border-zinc-800 align-top cursor-pointer min-h-[88px] h-[92px] transition-all relative group ${
                              isBlocked
                                ? hasTrial && !hasRegular && !hasMakeup
                                  ? "bg-violet-500/10 border-l-2 border-l-violet-500 hover:bg-violet-500/15"
                                  : hasMakeup && !hasRegular && !hasTrial
                                    ? "bg-sky-500/10 border-l-2 border-l-sky-500 hover:bg-sky-500/15"
                                    : hasTrial
                                      ? "bg-zinc-200/10 border-l-2 border-l-violet-500 hover:bg-zinc-200/15"
                                      : hasMakeup
                                        ? "bg-zinc-200/10 border-l-2 border-l-sky-500 hover:bg-zinc-200/15"
                                        : "bg-zinc-200/10 border-l-2 border-l-zinc-200 hover:bg-zinc-200/15"
                                : conflicts.hasAny
                                  ? "bg-rose-950/35 border-l-2 border-l-rose-500 hover:bg-rose-950/50"
                                  : "hover:bg-zinc-800/50"
                            }`}
                          >
                            <div className="space-y-1.5">
                              {slot?.activity ? (
                                <span className="inline-block text-[10px] font-black uppercase px-2 py-0.5 rounded bg-zinc-800 text-zinc-100">
                                  {slot.activity}
                                </span>
                              ) : !isBlocked && !conflicts.hasAny ? (
                                <span className="text-[10px] text-zinc-600 italic">
                                  Livre
                                </span>
                              ) : null}

                              {slot?.manualBlock && ids.length === 0 && (
                                <div className="text-[10px] font-black uppercase text-zinc-100 bg-zinc-200/20 px-2 py-1 rounded flex items-center gap-1">
                                  <Lock className="h-3 w-3 shrink-0" />
                                  <span>Reservado Insanos</span>
                                </div>
                              )}

                              {ids.length > 0 && (
                                <div className="space-y-1">
                                  {ids.map((stId) => {
                                    const parsed = parseSlotStudentEntry(stId);
                                    const st = parsed.isCustom
                                      ? null
                                      : students.find((s) => s.id === parsed.baseId);
                                    const label = parsed.isCustom
                                      ? parsed.customName
                                      : st?.name || "Aluno";
                                    const instrumentLabel = resolveSlotEntryInstrument(parsed, st);
                                    return (
                                      <div
                                        key={stId}
                                        className={`flex flex-col gap-0.5 px-1.5 py-1 rounded font-bold text-[11px] ${
                                          parsed.lessonType === "experimental"
                                            ? "bg-violet-500/20 text-violet-100 border border-violet-400/45"
                                            : parsed.lessonType === "reposicao"
                                              ? "bg-sky-500/20 text-sky-100 border border-sky-400/45"
                                              : "bg-zinc-200/20 text-zinc-100"
                                        }`}
                                        title={`${label}${instrumentLabel ? ` • ${instrumentLabel}` : ""}${
                                          parsed.lessonType === "experimental"
                                            ? " (Aula Experimental)"
                                            : parsed.lessonType === "reposicao"
                                              ? " (Reposição de Aula)"
                                              : ""
                                        }`}
                                      >
                                        <div className="flex items-center gap-1 min-w-0">
                                          <User className="h-2.5 w-2.5 shrink-0" />
                                          <span className="truncate flex-1">{label}</span>
                                          {parsed.lessonType === "reposicao" && (
                                            <span className="text-[8px] font-black uppercase px-1 py-0.5 rounded bg-sky-500 text-zinc-950 leading-none shrink-0">
                                              Reposição
                                            </span>
                                          )}
                                          {parsed.lessonType === "experimental" && (
                                            <span className="text-[8px] font-black uppercase px-1 py-0.5 rounded bg-violet-500 text-white leading-none shrink-0">
                                              Experimental
                                            </span>
                                          )}
                                        </div>
                                        {instrumentLabel && (
                                          <div
                                            className={`flex items-center gap-1 pl-3.5 text-[9.5px] font-semibold leading-tight min-w-0 ${
                                              parsed.lessonType === "experimental"
                                                ? "text-violet-200/90"
                                                : parsed.lessonType === "reposicao"
                                                  ? "text-sky-200/90"
                                                  : "text-zinc-300/85"
                                            }`}
                                          >
                                            <Music className="h-2.5 w-2.5 shrink-0 opacity-80" />
                                            <span className="truncate">{instrumentLabel}</span>
                                          </div>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              )}

                              {conflicts.hasAny && (
                                <div
                                  className="text-[9.5px] font-black uppercase px-1.5 py-1 rounded bg-rose-500/20 text-rose-200 border border-rose-500/40 flex items-center gap-1"
                                  title={`Horário indisponível: ocupado em ${conflicts.labelText}`}
                                >
                                  <Lock className="h-2.5 w-2.5 shrink-0 text-rose-300" />
                                  <span className="truncate">
                                    Indisponível ({conflicts.labelText})
                                  </span>
                                </div>
                              )}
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

        {/* TAB 4: ISOLATED INSANOS ATTENDANCE SHEET */}
        {!loading && activeTab === "attendance" && (
          <AttendanceSheetBoard
            schoolVariant="insanos"
            schoolTitle="IMO • Convênio Insanos MC & Lokas MC"
            schoolSubtitle="Diário de Classe • Convênio IMO — Membros, Cônjuges e Filhos (30% OFF)"
            logoUrl={INSANOS_FLYER_IMAGE}
            teacherLabel={currentUser?.name || "Prof. Ronan Barbosa"}
            turmaLabel="Convênio Insanos MC & Lokas MC"
            students={insanosAttendanceRows}
            closures={insanosClosures}
            onSetAttendance={handleSetInsanosAttendance}
            onToggleClosure={handleToggleInsanosClosure}
          />
        )}

        {/* TAB 5: EXCLUSIVE INSANOS MC CHAT */}
        {!loading && activeTab === "chat" && (
          <PrivateSchoolChat
            school="insanos"
            currentUser={{
              uid: currentUser.uid,
              email: currentUser.email,
              name: currentUser.name,
            }}
            isOwnerView={true}
            contacts={insanosChatContacts}
            initialStudentKey={initialChatStudentKey}
            unreadByRoom={unreadInsanosByRoom}
            totalUnreadCount={totalInsanosUnread}
            onActiveRoomChange={setActiveChatRoomId}
            onMarkRoomRead={markInsanosRoomRead}
            onMarkAllRead={markAllInsanosRoomsRead}
          />
        )}
      </div>

      {/* MODAL: OFFICIAL FLYER PREVIEW */}
      {showFlyerModal && (
        <div className="fixed inset-0 z-[140] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/85 backdrop-blur-sm"
            onClick={() => setShowFlyerModal(false)}
          />
          <div className="relative z-10 w-full max-w-lg bg-zinc-950 border border-zinc-400/45 rounded-3xl p-5 shadow-2xl space-y-4">
            <button
              type="button"
              onClick={() => setShowFlyerModal(false)}
              className="absolute right-4 top-4 text-zinc-400 hover:text-white p-1.5 rounded-full hover:bg-zinc-800"
            >
              <X className="h-5 w-5" />
            </button>

            <div>
              <span className="text-[10px] font-black uppercase tracking-widest bg-zinc-100 text-zinc-950 px-2.5 py-0.5 rounded-full">
                CAMPANHA OFICIAL • IMO
              </span>
              <h3 className="text-lg font-black text-white mt-1.5">
                Convênio Insanos MC & Lokas MC (30% OFF)
              </h3>
            </div>

            <div className="rounded-2xl overflow-hidden border border-zinc-800 max-h-[65vh] flex items-center justify-center bg-black">
              <img
                src={INSANOS_FLYER_IMAGE}
                alt="Banner Oficial IMO Insanos MC e Lokas MC"
                className="max-h-[62vh] w-auto object-contain"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="text-xs text-zinc-400 space-y-0.5">
                <p className="font-bold text-amber-400">
                  • Online: R$ 150 → R$ 105 | Presencial: R$ 200 → R$ 140
                </p>
                <p>• Avulsa: R$ 69,90 → R$ 48,93 | Cônjuges e Filhos inclusos</p>
              </div>
              <a
                href={`https://wa.me/${INSANOS_WHATSAPP_WA}?text=${encodeURIComponent(
                  "Olá! Sou membro do Insanos MC / Lokas MC e gostaria de informações sobre as aulas com 30% de desconto na IMO."
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs uppercase px-4 py-2.5 rounded-xl"
              >
                <Phone className="h-3.5 w-3.5" />
                <span>WhatsApp {INSANOS_WHATSAPP}</span>
              </a>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: ADD / EDIT INSANOS STUDENT (WITH AUTOMATIC 30% IMO DISCOUNT) */}
      {showStudentModal && (
        <div className="fixed inset-0 z-[130] flex items-center justify-center p-3 sm:p-4">
          <div
            className="absolute inset-0 bg-black/75 backdrop-blur-sm"
            onClick={() => setShowStudentModal(false)}
          />
          <div className="relative z-10 w-full max-w-2xl bg-zinc-900 border border-zinc-400/40 rounded-3xl p-6 shadow-2xl max-h-[92vh] overflow-y-auto space-y-5">
            <button
              type="button"
              onClick={() => setShowStudentModal(false)}
              className="absolute right-4 top-4 text-zinc-400 hover:text-white p-1.5 rounded-full hover:bg-zinc-800"
            >
              <X className="h-4 w-4" />
            </button>

            <div>
              <span className="text-[10px] font-black uppercase tracking-widest bg-zinc-200/15 text-zinc-100 border border-zinc-400/40 px-2.5 py-0.5 rounded-full">
                CONVÊNIO INSANOS MC & LOKAS MC • 30% OFF
              </span>
              <h3 className="text-xl font-black text-white mt-1.5">
                {editingStudentId ? "Editar Aluno Insanos" : "Novo Aluno Insanos (Desconto 30% Automático)"}
              </h3>
            </div>

            <form onSubmit={handleSaveStudent} className="space-y-4 text-xs">
              {/* Personal & Club details */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1 sm:col-span-2">
                  <label className="font-bold text-zinc-400">Nome do Aluno *</label>
                  <input
                    type="text"
                    required
                    value={studentForm.name}
                    onChange={(e) =>
                      setStudentForm((p) => ({ ...p, name: e.target.value }))
                    }
                    placeholder="Ex: Carlos Eduardo (ou nome do cônjuge/filho)"
                    className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3.5 h-10 text-sm font-bold text-white focus:outline-none focus:border-zinc-300"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-bold text-zinc-400">Vínculo no Moto Clube *</label>
                  <select
                    value={studentForm.memberGroup}
                    onChange={(e) =>
                      setStudentForm((p) => ({
                        ...p,
                        memberGroup: e.target.value as InsanosMemberGroup,
                      }))
                    }
                    className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3 h-10 text-sm font-bold text-white focus:outline-none focus:border-zinc-300"
                  >
                    {INSANOS_MEMBER_GROUPS.map((grp) => (
                      <option key={grp} value={grp}>
                        {grp}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="font-bold text-zinc-400">WhatsApp / Telefone</label>
                  <input
                    type="text"
                    value={studentForm.phone}
                    onChange={(e) =>
                      setStudentForm((p) => ({ ...p, phone: e.target.value }))
                    }
                    placeholder="(11) 99999-9999"
                    className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3.5 h-10 text-sm text-white focus:outline-none focus:border-zinc-300"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-bold text-zinc-400">
                    Membro Titular (se Cônjuge / Filho)
                  </label>
                  <input
                    type="text"
                    value={studentForm.titularName}
                    onChange={(e) =>
                      setStudentForm((p) => ({ ...p, titularName: e.target.value }))
                    }
                    placeholder="Ex: Nome/Apelido do membro titular"
                    className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3.5 h-10 text-sm text-white focus:outline-none focus:border-zinc-300"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-bold text-zinc-400">Divisão / Regional</label>
                  <input
                    type="text"
                    value={studentForm.division}
                    onChange={(e) =>
                      setStudentForm((p) => ({ ...p, division: e.target.value }))
                    }
                    placeholder="Ex: Zona Sul, ABC, Regional SP..."
                    className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3.5 h-10 text-sm text-white focus:outline-none focus:border-zinc-300"
                  />
                </div>

                <div className="sm:col-span-2">
                  <MultiCoursePicker
                    selectedCourses={studentForm.courses}
                    onChange={(nextCourses) =>
                      setStudentForm((p) => ({
                        ...p,
                        courses: nextCourses,
                        instrument: formatCoursesSummary(nextCourses, "", 400),
                      }))
                    }
                    presetOptions={WORKSPACE_COURSE_PRESETS}
                    variant="insanos"
                    label="Cursos / Instrumentos Estudados *"
                    helperText="Adicione quantos cursos quiser para este aluno (ex: Violão + Guitarra, Teclado + Guitarra)."
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-bold text-zinc-400">Status</label>
                  <select
                    value={studentForm.status}
                    onChange={(e) =>
                      setStudentForm((p) => ({
                        ...p,
                        status: e.target.value as "Ativo" | "Pausado" | "Encerrado",
                      }))
                    }
                    className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3 h-10 text-sm font-semibold text-white focus:outline-none focus:border-zinc-300"
                  >
                    <option value="Ativo">Ativo</option>
                    <option value="Pausado">Pausado</option>
                    <option value="Encerrado">Encerrado</option>
                  </select>
                </div>
              </div>

              {/* Modality & Inclusive Teaching */}
              <div className="bg-zinc-950/70 border border-zinc-800 rounded-2xl p-4 space-y-3">
                <span className="text-[11px] font-black uppercase tracking-wider text-zinc-300 block">
                  Modalidade e Atendimento (Conforme Banner IMO)
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleModalityQuickSwitch("Online")}
                    className={`py-2.5 px-3 rounded-xl border text-xs font-black uppercase cursor-pointer transition-all ${
                      studentForm.modality === "Online"
                        ? "bg-zinc-100 text-zinc-950 border-white"
                        : "bg-zinc-900 text-zinc-400 border-zinc-800"
                    }`}
                  >
                    Aulas Online
                  </button>
                  <button
                    type="button"
                    onClick={() => handleModalityQuickSwitch("Presencial")}
                    className={`py-2.5 px-3 rounded-xl border text-xs font-black uppercase cursor-pointer transition-all ${
                      studentForm.modality === "Presencial"
                        ? "bg-zinc-100 text-zinc-950 border-white"
                        : "bg-zinc-900 text-zinc-400 border-zinc-800"
                    }`}
                  >
                    Aulas Presenciais
                  </button>
                  <label
                    className={`py-2.5 px-3 rounded-xl border text-xs font-black uppercase flex items-center justify-center gap-2 cursor-pointer transition-all ${
                      studentForm.isInclusive
                        ? "bg-amber-500/20 text-amber-300 border-amber-500/50"
                        : "bg-zinc-900 text-zinc-400 border-zinc-800"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={studentForm.isInclusive}
                      onChange={(e) =>
                        setStudentForm((p) => ({ ...p, isInclusive: e.target.checked }))
                      }
                      className="h-4 w-4 accent-amber-500"
                    />
                    <span>Aula Inclusiva</span>
                  </label>
                </div>
              </div>

              {/* Automatic 30% IMO Discount Calculator */}
              <div className="bg-gradient-to-br from-zinc-800/40 via-zinc-950 to-zinc-900/60 border border-zinc-400/40 rounded-2xl p-4 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-black uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
                    <Percent className="h-3.5 w-3.5" />
                    Tabela IMO + Desconto Automático de 30%
                  </span>
                  <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-amber-500 text-zinc-950">
                    Cálculo Automático
                  </span>
                </div>

                {/* Preset Plans */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {IMO_BASE_PLANS_FOR_INSANOS.map((preset) => {
                    const isSelected = studentForm.planId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => applyPlanPreset(preset.id)}
                        className={`text-left p-3 rounded-xl border transition-all cursor-pointer ${
                          isSelected
                            ? "bg-zinc-200/20 border-zinc-100 text-white ring-1 ring-white/40"
                            : "bg-zinc-900/90 border-zinc-800 text-zinc-300 hover:border-zinc-700"
                        }`}
                      >
                        <p className="font-black text-xs uppercase">{preset.label}</p>
                        <p className="text-[11px] text-amber-300/90 mt-0.5">
                          {preset.description}
                        </p>
                      </button>
                    );
                  })}
                </div>

                {/* Billing Type */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setStudentForm((p) => ({ ...p, billingType: "mensal" }))
                    }
                    className={`py-2 px-3 rounded-xl border text-xs font-black uppercase cursor-pointer ${
                      studentForm.billingType === "mensal"
                        ? "bg-amber-500 text-zinc-950 border-amber-400"
                        : "bg-zinc-900 text-zinc-400 border-zinc-800"
                    }`}
                  >
                    Mensalidade Fixa
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setStudentForm((p) => ({ ...p, billingType: "por_aula" }))
                    }
                    className={`py-2 px-3 rounded-xl border text-xs font-black uppercase cursor-pointer ${
                      studentForm.billingType === "por_aula"
                        ? "bg-amber-500 text-zinc-950 border-amber-400"
                        : "bg-zinc-900 text-zinc-400 border-zinc-800"
                    }`}
                  >
                    Valor por Aula
                  </button>
                </div>

                {/* Numeric Fields */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="space-y-1">
                    <label className="font-bold text-zinc-400">Valor Tabela IMO (R$)</label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      required
                      value={studentForm.baseImoValue}
                      onChange={(e) => handleBaseImoValueChange(e.target.value)}
                      className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-3 h-10 text-sm font-bold text-zinc-200 focus:outline-none focus:border-amber-400"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-bold text-zinc-400">Desconto (%)</label>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      step="1"
                      required
                      value={studentForm.discountPercent}
                      onChange={(e) => handleDiscountPercentChange(e.target.value)}
                      className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-3 h-10 text-sm font-black text-amber-400 focus:outline-none focus:border-amber-400"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-bold text-emerald-400">
                      Final c/ Desconto (R$)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      required
                      value={studentForm.tuitionValue}
                      onChange={(e) =>
                        setStudentForm((p) => ({ ...p, tuitionValue: e.target.value }))
                      }
                      className="w-full bg-zinc-900 border border-emerald-500/50 rounded-xl px-3 h-10 text-sm font-black text-emerald-400 focus:outline-none focus:border-emerald-400"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-bold text-zinc-400">Dia Vencimento (1–31)</label>
                    <input
                      type="number"
                      min="1"
                      max="31"
                      required
                      value={studentForm.dueDay}
                      onChange={(e) =>
                        setStudentForm((p) => ({ ...p, dueDay: e.target.value }))
                      }
                      className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-3 h-10 text-sm font-black text-white focus:outline-none focus:border-zinc-300"
                    />
                  </div>
                </div>

                <DueMonthPicker
                  variant="insanos"
                  label="Mês / Ano do 1º Vencimento"
                  value={studentForm.firstDueMonth}
                  onChange={(nextMonthKey) =>
                    setStudentForm((p) => ({ ...p, firstDueMonth: nextMonthKey }))
                  }
                  helperText={`Cadastrado neste mês → 1º vencimento padrão em ${formatMonthLabel(getDefaultNextMonthKey())}.`}
                />

                {/* Live Discount Summary Strip */}
                <div className="bg-zinc-950/90 border border-emerald-500/25 rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-zinc-400 flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5 text-amber-400" />
                    Tabela IMO: <strong className="text-zinc-200">{formatBRL(Number(studentForm.baseImoValue) || 0)}</strong>
                    {" • "}
                    Desconto ({studentForm.discountPercent}%):{" "}
                    <strong className="text-amber-400">-{formatBRL(currentFormSavedDiscount)}</strong>
                  </span>
                  <span className="font-black text-emerald-400 text-sm">
                    Valor Final: {formatBRL(Number(studentForm.tuitionValue) || 0)}
                    {studentForm.billingType === "por_aula" ? "/aula" : "/mês"}
                  </span>
                </div>
              </div>

              {/* Weekly Slot Picker */}
              <div className="bg-zinc-950/80 border border-zinc-800 rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-black uppercase tracking-wider text-zinc-200">
                    Horário Semanal (Bloqueia IMO, Gborges e Mellodias)
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <select
                    value={pickerDay}
                    onChange={(e) => setPickerDay(e.target.value)}
                    className="sm:col-span-5 bg-zinc-900 border border-zinc-700 rounded-xl px-2.5 h-10 text-xs font-bold text-white"
                  >
                    {SCHOOL_DAYS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                  <select
                    value={pickerHour}
                    onChange={(e) => setPickerHour(e.target.value)}
                    className="sm:col-span-5 bg-zinc-900 border border-zinc-700 rounded-xl px-2.5 h-10 text-xs font-bold text-white"
                  >
                    {SCHOOL_HOUR_RANGES.map((h) => {
                      const conf = getSlotExternalConflicts(getScheduleSlotDocId(pickerDay, h));
                      return (
                        <option key={h} value={h} disabled={conf.hasAny}>
                          {h}{conf.hasAny ? ` — Indisponível (${conf.labelText})` : ""}
                        </option>
                      );
                    })}
                  </select>
                  <Button
                    type="button"
                    disabled={getSlotExternalConflicts(getScheduleSlotDocId(pickerDay, pickerHour)).hasAny}
                    onClick={handleAddSlotToStudentForm}
                    className="sm:col-span-2 bg-zinc-100 hover:bg-white text-zinc-950 font-black text-xs rounded-xl h-10 disabled:opacity-40"
                  >
                    + Add
                  </Button>
                </div>

                {(() => {
                  const candidateId = getScheduleSlotDocId(pickerDay, pickerHour);
                  const conf = getSlotExternalConflicts(candidateId);
                  if (!conf.hasAny) return null;
                  return (
                    <div className="text-[11px] text-rose-200 bg-rose-500/15 border border-rose-500/40 rounded-xl p-2.5 flex items-center gap-2">
                      <Lock className="h-4 w-4 shrink-0 text-rose-300" />
                      <span>
                        Horário indisponível: já existe aula marcada em <strong>{conf.labelText}</strong> neste horário ({pickerDay} {pickerHour}).
                      </span>
                    </div>
                  );
                })()}

                {studentForm.weeklySlots.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {studentForm.weeklySlots.map((slotId) => {
                      const p = parseSlotDocId(slotId);
                      return (
                        <span
                          key={slotId}
                          className="inline-flex items-center gap-1.5 bg-zinc-200/15 text-zinc-100 border border-zinc-400/40 px-2.5 py-1 rounded-lg text-[11px] font-bold"
                        >
                          <span>{p ? `${p.day} • ${p.hourRange}` : slotId}</span>
                          <button
                            type="button"
                            onClick={() => handleRemoveSlotFromStudentForm(slotId)}
                            className="hover:text-white"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="space-y-1">
                <label className="font-bold text-zinc-400">Observações / Necessidades Inclusivas</label>
                <textarea
                  rows={2}
                  value={studentForm.notes}
                  onChange={(e) =>
                    setStudentForm((p) => ({ ...p, notes: e.target.value }))
                  }
                  placeholder="Repertório, adaptações inclusivas, combinado de reposição..."
                  className="w-full bg-zinc-950 border border-zinc-700 rounded-xl p-3 text-xs text-white focus:outline-none focus:border-zinc-300 resize-none"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-800">
                <div>
                  {editingStudentId && (() => {
                    const currentEditingStudent = students.find((s) => s.id === editingStudentId);
                    if (!currentEditingStudent) return null;
                    return (
                      <Button
                        type="button"
                        onClick={() => handleDeleteStudent(currentEditingStudent)}
                        className="bg-red-500/15 hover:bg-red-600 text-red-400 hover:text-white border border-red-500/30 rounded-xl text-xs font-bold px-3.5 h-10 flex items-center gap-1.5"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Excluir Cadastro</span>
                      </Button>
                    );
                  })()}
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => setShowStudentModal(false)}
                    className="rounded-xl text-xs font-bold text-zinc-400"
                  >
                    Cancelar
                  </Button>
                  <Button
                    type="submit"
                    disabled={isSavingStudent}
                    className="bg-zinc-100 hover:bg-white text-zinc-950 font-black text-xs uppercase tracking-wider rounded-xl px-5 h-10 flex items-center gap-1.5"
                  >
                    <Save className="h-4 w-4" />
                    <span>{isSavingStudent ? "Salvando..." : "Salvar Aluno (-30%)"}</span>
                  </Button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ADJUST MONTHLY PAYMENT */}
      {editingPaymentRow && (
        <div className="fixed inset-0 z-[130] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/75 backdrop-blur-sm"
            onClick={() => setEditingPaymentRow(null)}
          />
          <div className="relative z-10 w-full max-w-md bg-zinc-900 border border-zinc-400/40 rounded-3xl p-6 shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto">
            <button
              type="button"
              onClick={() => setEditingPaymentRow(null)}
              className="absolute right-4 top-4 text-zinc-400 hover:text-white p-1.5 rounded-full hover:bg-zinc-800"
            >
              <X className="h-4 w-4" />
            </button>

            <div>
              <span className="text-[10px] font-black uppercase tracking-widest text-amber-400">
                {formatMonthLabel(selectedMonth)}
              </span>
              <h3 className="text-lg font-black text-white mt-1">
                {editingPaymentRow.studentName}
              </h3>
            </div>

            <form onSubmit={handleSaveEditedPayment} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setEditingPaymentRow((p) =>
                      p
                        ? {
                            ...p,
                            billingType: "mensal",
                            expectedAmount: p.unitValue,
                          }
                        : p
                    )
                  }
                  className={`py-2 px-3 rounded-xl border text-[11px] font-black uppercase cursor-pointer ${
                    editingPaymentRow.billingType === "mensal"
                      ? "bg-amber-500 text-zinc-950 border-amber-400"
                      : "bg-zinc-950 text-zinc-400 border-zinc-800"
                  }`}
                >
                  Mensalidade Fixa
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setEditingPaymentRow((p) =>
                      p
                        ? {
                            ...p,
                            billingType: "por_aula",
                            expectedAmount: Math.round(p.unitValue * p.lessonsCount * 100) / 100,
                          }
                        : p
                    )
                  }
                  className={`py-2 px-3 rounded-xl border text-[11px] font-black uppercase cursor-pointer ${
                    editingPaymentRow.billingType === "por_aula"
                      ? "bg-amber-500 text-zinc-950 border-amber-400"
                      : "bg-zinc-950 text-zinc-400 border-zinc-800"
                  }`}
                >
                  Valor por Aula
                </button>
              </div>

              <div className={`grid gap-3 ${editingPaymentRow.billingType === "por_aula" ? "grid-cols-3" : "grid-cols-2"}`}>
                <div className="space-y-1">
                  <label className="font-bold text-zinc-400">
                    {editingPaymentRow.billingType === "por_aula" ? "Valor / Aula (R$)" : "Valor Base (R$)"}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={editingPaymentRow.unitValue}
                    onChange={(e) => {
                      const unit = Number(e.target.value) || 0;
                      setEditingPaymentRow((p) =>
                        p
                          ? {
                              ...p,
                              unitValue: unit,
                              expectedAmount:
                                p.billingType === "por_aula"
                                  ? Math.round(unit * p.lessonsCount * 100) / 100
                                  : unit,
                            }
                          : p
                      );
                    }}
                    className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3 h-10 font-bold text-white"
                  />
                </div>
                {editingPaymentRow.billingType === "por_aula" && (
                  <div className="space-y-1">
                    <label className="font-bold text-zinc-400">Aulas</label>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      value={editingPaymentRow.lessonsCount}
                      onChange={(e) => {
                        const count = Number(e.target.value) || 0;
                        setEditingPaymentRow((p) =>
                          p
                            ? {
                                ...p,
                                lessonsCount: count,
                                expectedAmount: Math.round(p.unitValue * count * 100) / 100,
                              }
                            : p
                        );
                      }}
                      className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3 h-10 font-bold text-white"
                    />
                  </div>
                )}
                <div className="space-y-1">
                  <label className="font-bold text-zinc-400">Dia Vencimento</label>
                  <input
                    type="number"
                    min="1"
                    max="31"
                    value={editingPaymentRow.dueDay}
                    onChange={(e) =>
                      setEditingPaymentRow((p) =>
                        p
                          ? { ...p, dueDay: Math.min(31, Math.max(1, Number(e.target.value) || 1)) }
                          : p
                      )
                    }
                    className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3 h-10 font-black text-amber-300"
                  />
                </div>
              </div>

              <DueMonthPicker
                variant="insanos"
                label="Mês / Ano de Vencimento desta Cobrança"
                value={editingPaymentRow.dueMonth}
                onChange={(nextMonthKey) =>
                  setEditingPaymentRow((p) => (p ? { ...p, dueMonth: nextMonthKey } : p))
                }
              />

              <div className="text-[11px] text-amber-300/90 bg-amber-500/10 border border-amber-500/25 rounded-xl px-3 py-2">
                Vencimento: <strong>dia {String(editingPaymentRow.dueDay || 10).padStart(2, "0")} de {formatMonthLabel(editingPaymentRow.dueMonth || selectedMonth)}</strong>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-bold text-zinc-400">Valor Previsto (R$)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={editingPaymentRow.expectedAmount}
                    onChange={(e) =>
                      setEditingPaymentRow((p) =>
                        p ? { ...p, expectedAmount: Number(e.target.value) || 0 } : p
                      )
                    }
                    className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3 h-10 font-black text-white"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-bold text-zinc-400">Valor Recebido (R$)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={editingPaymentRow.paidAmount}
                    onChange={(e) =>
                      setEditingPaymentRow((p) =>
                        p ? { ...p, paidAmount: Number(e.target.value) || 0 } : p
                      )
                    }
                    className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3 h-10 font-black text-emerald-400"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-bold text-zinc-400">Status</label>
                  <select
                    value={editingPaymentRow.status}
                    onChange={(e) => {
                      const nextSt = e.target.value as "pago" | "pendente" | "parcial";
                      setEditingPaymentRow((p) =>
                        p
                          ? {
                              ...p,
                              status: nextSt,
                              paidAmount:
                                nextSt === "pago"
                                  ? p.expectedAmount
                                  : nextSt === "pendente"
                                    ? 0
                                    : p.paidAmount,
                            }
                          : p
                      );
                    }}
                    className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3 h-10 font-bold text-white"
                  >
                    <option value="pendente">Pendente</option>
                    <option value="parcial">Parcial</option>
                    <option value="pago">Pago</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="font-bold text-zinc-400">Forma</label>
                  <select
                    value={editingPaymentRow.paymentMethod}
                    onChange={(e) =>
                      setEditingPaymentRow((p) =>
                        p ? { ...p, paymentMethod: e.target.value } : p
                      )
                    }
                    className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3 h-10 font-bold text-white"
                  >
                    {PAYMENT_METHODS.map((pm) => (
                      <option key={pm} value={pm}>
                        {pm}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="font-bold text-zinc-400">Observação</label>
                <input
                  type="text"
                  value={editingPaymentRow.notes}
                  onChange={(e) =>
                    setEditingPaymentRow((p) => (p ? { ...p, notes: e.target.value } : p))
                  }
                  placeholder="Ex: Pix convênio Insanos MC..."
                  className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3 h-10 text-white"
                />
              </div>

              <label className="flex items-start gap-2.5 bg-zinc-950 border border-zinc-800 rounded-xl p-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editingPaymentRow.applyToStudent}
                  onChange={(e) =>
                    setEditingPaymentRow((p) =>
                      p ? { ...p, applyToStudent: e.target.checked } : p
                    )
                  }
                  className="h-4 w-4 mt-0.5 accent-amber-500"
                />
                <span className="text-[11px] font-semibold text-zinc-300 leading-snug">
                  Atualizar também o <strong>valor base e dia de vencimento padrão</strong> na ficha do aluno (para os próximos meses)
                </span>
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setEditingPaymentRow(null)}
                  className="text-zinc-400 text-xs font-bold rounded-xl"
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  className="bg-zinc-100 hover:bg-white text-zinc-950 font-black text-xs uppercase rounded-xl px-5 h-10"
                >
                  Salvar Lançamento
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: EDIT INSANOS SCHEDULE SLOT */}
      {editingSlot && (
        <div className="fixed inset-0 z-[130] flex items-center justify-center p-3 sm:p-4">
          <div
            className="absolute inset-0 bg-black/75 backdrop-blur-sm"
            onClick={() => setEditingSlot(null)}
          />
          <div className="relative z-10 w-full max-w-lg bg-zinc-900 border border-zinc-400/40 rounded-3xl p-5 sm:p-6 shadow-2xl max-h-[92vh] overflow-y-auto space-y-4">
            <button
              type="button"
              onClick={() => setEditingSlot(null)}
              className="absolute right-4 top-4 text-zinc-400 hover:text-white p-1.5 rounded-full hover:bg-zinc-800"
            >
              <X className="h-4 w-4" />
            </button>

            <div>
              <span className="text-[10px] font-black uppercase tracking-widest bg-zinc-200/15 text-zinc-100 border border-zinc-400/35 px-2.5 py-0.5 rounded-full">
                HORÁRIO INSANOS MC
              </span>
              <h3 className="text-lg font-black text-white mt-2 flex items-center gap-2">
                <Clock className="h-5 w-5 text-amber-400" />
                <span>
                  {editingSlot.day} • {editingSlot.hour}
                </span>
              </h3>
            </div>

            {(() => {
              const slotId = getScheduleSlotDocId(editingSlot.day, editingSlot.hour);
              const editingConflicts = getSlotExternalConflicts(slotId);
              return (
                <>
                  {editingConflicts.hasAny && (
                    <div className="bg-rose-500/15 border border-rose-500/40 rounded-xl p-3 text-xs text-rose-200 flex items-start gap-2">
                      <Lock className="h-4 w-4 text-rose-300 shrink-0 mt-0.5" />
                      <span>
                        Horário indisponível no Insanos MC: já existe aula agendada em{" "}
                        <strong>{editingConflicts.labelText}</strong> neste mesmo horário. Desocupe lá primeiro para liberar novos agendamentos aqui.
                      </span>
                    </div>
                  )}

                  <div className="space-y-3 text-xs">
                    <div className="space-y-1">
                      <label className="font-bold text-zinc-400">Atividade / Disciplina</label>
                      <input
                        type="text"
                        value={slotActivity}
                        onChange={(e) => setSlotActivity(e.target.value)}
                        placeholder="Ex: Guitarra, Violão, Teclado..."
                        className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3.5 h-10 text-sm font-bold text-white"
                      />
                    </div>

                    <div className="bg-zinc-950/80 border border-zinc-800 rounded-2xl p-3.5 space-y-3">
                      <div className="flex flex-col gap-2">
                        <span className="font-black uppercase text-[10px] tracking-wider text-amber-400 flex items-center gap-1.5">
                          <UserCheck className="h-3.5 w-3.5" />
                          Alocar Aluno Insanos MC / Lokas MC
                        </span>
                        {!editingConflicts.hasAny && (
                          <div className="grid grid-cols-3 gap-1.5 bg-zinc-900/90 p-1 rounded-xl border border-zinc-800">
                            <button
                              type="button"
                              onClick={() => setLessonTypeEntry("normal")}
                              className={`py-1.5 px-2 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                                lessonTypeEntry === "normal"
                                  ? "bg-zinc-100 text-zinc-950 shadow-sm"
                                  : "text-zinc-400 hover:text-zinc-200"
                              }`}
                            >
                              Aula Normal
                            </button>
                            <button
                              type="button"
                              onClick={() => setLessonTypeEntry("reposicao")}
                              className={`py-1.5 px-2 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                                lessonTypeEntry === "reposicao"
                                  ? "bg-sky-500 text-zinc-950 shadow-sm"
                                  : "text-zinc-400 hover:text-sky-300"
                              }`}
                            >
                              Reposição
                            </button>
                            <button
                              type="button"
                              onClick={() => setLessonTypeEntry("experimental")}
                              className={`py-1.5 px-2 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                                lessonTypeEntry === "experimental"
                                  ? "bg-violet-500 text-white shadow-sm"
                                  : "text-zinc-400 hover:text-violet-300"
                              }`}
                            >
                              Experimental
                            </button>
                          </div>
                        )}
                      </div>

                      {editingConflicts.hasAny ? (
                        <div className="text-[11px] text-rose-200 bg-rose-950/40 border border-rose-500/30 rounded-xl p-3 flex items-center gap-2">
                          <Lock className="h-4 w-4 shrink-0 text-rose-300" />
                          <span>
                            Agendamento bloqueado neste horário porque já está ocupado em{" "}
                            <strong>{editingConflicts.labelText}</strong>.
                          </span>
                        </div>
                      ) : (
                        <>
                          <div className="flex gap-2">
                            <select
                              value={selectedStudentToAdd}
                              onChange={(e) => setSelectedStudentToAdd(e.target.value)}
                              className="flex-1 bg-zinc-900 border border-zinc-700 rounded-xl px-3 h-10 text-xs font-bold text-white"
                            >
                              <option value="">-- Escolher aluno cadastrado --</option>
                              {activeStudentsList.map((st) => {
                                const isAlreadyHere = hasRegisteredStudentInSlotEntries(slotStudentIds, st.id);
                                const inst = formatCoursesSummary(
                                  parseCoursesList(st.courses, st.instrument, ""),
                                  "",
                                  50
                                );
                                return (
                                  <option key={st.id} value={st.id} disabled={isAlreadyHere}>
                                    {st.name}{inst ? ` — ${inst}` : ""} ({st.memberGroup}) {isAlreadyHere ? "(Já neste horário)" : ""}
                                  </option>
                                );
                              })}
                            </select>
                            <Button
                              type="button"
                              disabled={!selectedStudentToAdd}
                              onClick={() => addStudentToEditingSlot("registered")}
                              className={`${
                                lessonTypeEntry === "experimental"
                                  ? "bg-violet-500 hover:bg-violet-400 text-white"
                                  : lessonTypeEntry === "reposicao"
                                    ? "bg-sky-500 hover:bg-sky-400 text-zinc-950"
                                    : "bg-zinc-100 hover:bg-white text-zinc-950"
                              } font-black text-xs rounded-xl h-10 px-3.5 shrink-0`}
                            >
                              {lessonTypeEntry === "experimental"
                                ? "+ Experimental"
                                : lessonTypeEntry === "reposicao"
                                  ? "+ Reposição"
                                  : "+ Encaixar"}
                            </Button>
                          </div>

                          <div className="flex flex-col sm:flex-row gap-2">
                            <input
                              type="text"
                              value={customStudentName}
                              onChange={(e) => setCustomStudentName(e.target.value)}
                              placeholder="Ou digite um nome avulso..."
                              className="flex-1 bg-zinc-900 border border-zinc-700 rounded-xl px-3 h-10 text-xs text-white"
                            />
                            <input
                              type="text"
                              value={customStudentInstrument}
                              onChange={(e) => setCustomStudentInstrument(e.target.value)}
                              placeholder="Instrumento (ex: Violão)"
                              className="sm:w-40 bg-zinc-900 border border-zinc-700 rounded-xl px-3 h-10 text-xs text-white"
                            />
                            <Button
                              type="button"
                              disabled={!customStudentName.trim()}
                              onClick={() => addStudentToEditingSlot("custom")}
                              className={`${
                                lessonTypeEntry === "experimental"
                                  ? "bg-violet-500 hover:bg-violet-400 text-white font-black"
                                  : lessonTypeEntry === "reposicao"
                                    ? "bg-sky-500 hover:bg-sky-400 text-zinc-950 font-black"
                                    : "bg-zinc-800 hover:bg-zinc-700 text-white font-bold"
                              } text-xs rounded-xl h-10 px-3.5 shrink-0`}
                            >
                              {lessonTypeEntry === "experimental"
                                ? "+ Experimental"
                                : lessonTypeEntry === "reposicao"
                                  ? "+ Reposição"
                                  : "+ Avulso"}
                            </Button>
                          </div>
                        </>
                      )}

                      <div className="divide-y divide-zinc-800 border border-zinc-800 rounded-xl overflow-hidden bg-zinc-900/60">
                        {slotStudentIds.length === 0 ? (
                          <p className="p-3 text-center text-zinc-500 italic">
                            Nenhum aluno alocado neste horário.
                          </p>
                        ) : (
                          slotStudentIds.map((id) => {
                            const parsed = parseSlotStudentEntry(id);
                            const st = parsed.isCustom
                              ? null
                              : students.find((s) => s.id === parsed.baseId);
                            const inst = resolveSlotEntryInstrument(parsed, st);
                            return (
                              <div
                                key={id}
                                className={`p-2.5 px-3 flex items-center justify-between gap-2 ${
                                  parsed.lessonType === "experimental"
                                    ? "bg-violet-500/10"
                                    : parsed.lessonType === "reposicao"
                                      ? "bg-sky-500/10"
                                      : ""
                                }`}
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="font-bold text-white truncate">
                                      {parsed.isCustom ? parsed.customName : st?.name || "Aluno"}
                                    </span>
                                    {parsed.lessonType === "reposicao" && (
                                      <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-sky-500 text-zinc-950">
                                        Reposição
                                      </span>
                                    )}
                                    {parsed.lessonType === "experimental" && (
                                      <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-violet-500 text-white">
                                        Experimental
                                      </span>
                                    )}
                                  </div>
                                  <div className="flex flex-wrap items-center gap-2 text-[10px] text-zinc-400">
                                    {inst && (
                                      <span className="inline-flex items-center gap-1 font-bold text-zinc-200">
                                        <Music className="h-2.5 w-2.5" />
                                        {inst}
                                      </span>
                                    )}
                                    <span className="text-zinc-500">
                                      ({parsed.isCustom ? "Avulso" : st?.memberGroup || "Insanos MC"})
                                    </span>
                                  </div>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <div className="inline-flex items-center rounded-md border border-zinc-700 overflow-hidden bg-zinc-900">
                                    <button
                                      type="button"
                                      onClick={() => changeStudentLessonTypeInEditingSlot(id, "normal")}
                                      className={`px-1.5 py-1 text-[9px] font-black uppercase transition-colors cursor-pointer ${
                                        parsed.lessonType === "normal"
                                          ? "bg-zinc-200 text-zinc-950"
                                          : "text-zinc-400 hover:text-white"
                                      }`}
                                      title="Definir como aula regular"
                                    >
                                      Normal
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => changeStudentLessonTypeInEditingSlot(id, "reposicao")}
                                      className={`px-1.5 py-1 text-[9px] font-black uppercase transition-colors cursor-pointer ${
                                        parsed.lessonType === "reposicao"
                                          ? "bg-sky-500 text-zinc-950"
                                          : "text-zinc-400 hover:text-sky-300"
                                      }`}
                                      title="Definir como reposição de aula"
                                    >
                                      Rep.
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => changeStudentLessonTypeInEditingSlot(id, "experimental")}
                                      className={`px-1.5 py-1 text-[9px] font-black uppercase transition-colors cursor-pointer ${
                                        parsed.lessonType === "experimental"
                                          ? "bg-violet-500 text-white"
                                          : "text-zinc-400 hover:text-violet-300"
                                      }`}
                                      title="Definir como aula experimental"
                                    >
                                      Exp.
                                    </button>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setSlotStudentIds((prev) => prev.filter((x) => x !== id))
                                    }
                                    className="text-red-400 hover:text-red-300 p-1"
                                    title="Remover deste horário"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>

                    <label
                      className={`flex items-center gap-2.5 bg-zinc-950 border border-zinc-800 rounded-xl p-3 ${
                        editingConflicts.hasAny && !slotManualBlock && slotStudentIds.length === 0
                          ? "opacity-50 cursor-not-allowed"
                          : "cursor-pointer"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={slotManualBlock || slotStudentIds.length > 0}
                        disabled={
                          slotStudentIds.length > 0 ||
                          (editingConflicts.hasAny && !slotManualBlock)
                        }
                        onChange={(e) => setSlotManualBlock(e.target.checked)}
                        className="h-4 w-4 accent-zinc-200"
                      />
                      <span className="text-xs font-bold text-zinc-200">
                        Bloquear este horário automaticamente nas demais escolas (IMO, Gborges e Mellodias)
                      </span>
                    </label>

                    <div className="space-y-1">
                      <label className="font-bold text-zinc-400">Observações</label>
                      <textarea
                        rows={2}
                        value={slotNotes}
                        onChange={(e) => setSlotNotes(e.target.value)}
                        placeholder="Notas particulares deste horário..."
                        className="w-full bg-zinc-950 border border-zinc-700 rounded-xl p-3 text-xs text-white resize-none"
                      />
                    </div>
                  </div>
                </>
              );
            })()}

            <div className="flex items-center justify-between gap-2 pt-3 border-t border-zinc-800">
              <Button
                type="button"
                onClick={handleDeleteScheduleSlot}
                className={`rounded-xl h-10 px-3.5 text-xs font-black uppercase flex items-center gap-1.5 ${
                  showDeleteSlotConfirm
                    ? "bg-red-600 text-white"
                    : "bg-red-500/10 text-red-400 hover:bg-red-600 hover:text-white"
                }`}
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>{showDeleteSlotConfirm ? "Confirmar Limpeza" : "Limpar Horário"}</span>
              </Button>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setEditingSlot(null)}
                  className="text-zinc-400 text-xs font-bold rounded-xl"
                >
                  Voltar
                </Button>
                <Button
                  type="button"
                  onClick={handleSaveScheduleSlot}
                  className="bg-zinc-100 hover:bg-white text-zinc-950 font-black text-xs uppercase rounded-xl px-5 h-10 flex items-center gap-1.5"
                >
                  <Save className="h-4 w-4" />
                  <span>Salvar Horário</span>
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: CONFIRM DELETE INSANOS RECORD */}
      {confirmDeleteTarget && (
        <div className="fixed inset-0 z-[150] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/80 backdrop-blur-sm"
            onClick={() => !isDeletingTarget && setConfirmDeleteTarget(null)}
          />
          <div className="relative z-10 w-full max-w-md bg-zinc-900 border border-red-500/40 rounded-3xl p-6 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="h-11 w-11 rounded-2xl bg-red-500/15 border border-red-500/30 text-red-400 flex items-center justify-center shrink-0">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <span className="text-[10px] font-black uppercase tracking-widest text-red-400">
                  Exclusão Definitiva • Insanos MC / Lokas MC
                </span>
                <h3 className="text-lg font-black text-white leading-tight">
                  {confirmDeleteTarget.kind === "student"
                    ? `Excluir cadastro de ${confirmDeleteTarget.student.name}?`
                    : confirmDeleteTarget.kind === "request"
                      ? `Excluir solicitação de ${confirmDeleteTarget.req.name}?`
                      : `Excluir lançamento de ${confirmDeleteTarget.studentName}?`}
                </h3>
                {(confirmDeleteTarget.kind === "student"
                  ? confirmDeleteTarget.student.email
                  : confirmDeleteTarget.kind === "request"
                    ? confirmDeleteTarget.req.email
                    : "") && (
                  <p className="text-xs text-zinc-400 break-all">
                    {confirmDeleteTarget.kind === "student"
                      ? confirmDeleteTarget.student.email
                      : confirmDeleteTarget.kind === "request"
                        ? confirmDeleteTarget.req.email
                        : ""}
                  </p>
                )}
              </div>
            </div>

            <p className="text-xs text-zinc-300 leading-relaxed bg-zinc-950/80 border border-zinc-800 rounded-2xl p-3.5">
              {confirmDeleteTarget.kind === "student"
                ? "Esta ação remove a ficha do aluno, seus horários na grade (liberando na IMO), histórico financeiro, frequência e acesso vinculado ao app."
                : confirmDeleteTarget.kind === "request"
                  ? "Esta ação remove definitivamente o cadastro e solicitação deste usuário da fila Insanos / Lokas."
                  : "Esta ação remove os registros financeiros pendentes/antigos deste aluno removido."}
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <Button
                type="button"
                variant="ghost"
                disabled={isDeletingTarget}
                onClick={() => setConfirmDeleteTarget(null)}
                className="rounded-xl text-xs font-bold text-zinc-400 hover:text-white"
              >
                Cancelar
              </Button>
              <Button
                type="button"
                disabled={isDeletingTarget}
                onClick={handleConfirmDeleteTarget}
                className="bg-red-600 hover:bg-red-700 text-white font-black text-xs uppercase rounded-xl px-5 h-10 flex items-center gap-1.5"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>{isDeletingTarget ? "Excluindo..." : "Excluir Cadastro"}</span>
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
