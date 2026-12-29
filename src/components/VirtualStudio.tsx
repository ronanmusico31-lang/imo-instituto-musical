import React, { useState, useEffect, useRef, useCallback } from "react";
import { Button } from "./ui/button";
import { FlipbookViewer } from "./FlipbookViewer";
import { BAIXO_BOOK_COVER_URL, BAIXO_BOOK_SENTINEL, CORDAS_BOOK_SENTINEL, GUITARRA1_BOOK_SENTINEL, GUITARRA2_BOOK_SENTINEL, GUITARRA3_BOOK_SENTINEL, GUITARRA4_BOOK_SENTINEL, MUSICALIZACAO_BOOK_SENTINEL, TECLADO_BOOK_SENTINEL, TEORIA_BOOK_SENTINEL, UKULELE_BOOK_COVER_URL, UKULELE_BOOK_SENTINEL, getInternalFlipbookConfig, isInternalFlipbookUrl } from "../lib/baixoBook";
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  Music,
  Video,
  VideoOff,
  MessageSquare,
  Send,
  Settings,
  Maximize2,
  Users,
  CheckCircle,
  Clock,
  Mic,
  MicOff,
  Share2,
  Disc,
  Plus,
  X,
  Search,
  User,
  Sliders,
  Check,
  FileText,
  BookOpen,
  ExternalLink,
  Trash2,
  Lock,
  Upload,
  FileMusic,
  GraduationCap,
  UserCheck,
  Columns2,
  Eye,
  Minus,
  Minimize2,
  Image as ImageIcon,
  Sparkles,
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { toast } from "sonner";
import { db } from "../lib/firebase";
import { isStudentEnrolled } from "../lib/studentEnrollment";
import { isInsanosUserRecord } from "../lib/insanosAccess";
import { isGborgesUserRecord } from "../lib/gborgesAccess";
import { collection, doc, onSnapshot, query, serverTimestamp, setDoc, where } from "firebase/firestore";
import { PracticeToolsPanel } from "./PracticeToolsPanel";
import { isSystemAdminEmail } from "../lib/adminAccess";
import {
  StudioInstruments,
  InstrumentType,
  StringInstrumentType,
  INSTRUMENT_TABS,
} from "./StudioInstruments";
import {
  ScoreWhiteboard,
  ScoreState,
  INITIAL_SCORE_STATE,
} from "./ScoreWhiteboard";
import {
  ALL_TIME_SIGNATURES,
  SIMPLE_TIME_SIGNATURES,
  COMPOUND_TIME_SIGNATURES,
  IRREGULAR_TIME_SIGNATURES,
  SUBDIVISION_OPTIONS,
  buildCustomTimeSignature,
  getSecondaryAccentBeats,
  type MeterCategory,
  type TimeSignatureSpec,
} from "../lib/metronomeConfig";
import {
  createVirtualBackgroundProcessor,
  VIRTUAL_BG_PRESETS,
  type VirtualBackgroundController,
  type VirtualBgConfig,
  type VirtualBgMode,
} from "../lib/virtualBackground";

export interface AppBookletItem {
  id: string;
  title: string;
  category: string;
  description?: string;
  cover?: string;
  pdfUrl: string;
  paymentUrl?: string;
}

const DEFAULT_IMO_BOOKLETS: AppBookletItem[] = [
  {
    id: "musicalizacao",
    title: "Musicalização na Educação Infantil",
    category: "Iniciação e Teoria",
    description: "Material didático completo para musicalização de crianças.",
    cover: "https://lh3.googleusercontent.com/d/1fX6XC0NTfu_5UenQYJJR_9QHNyw6DSDX",
    pdfUrl: MUSICALIZACAO_BOOK_SENTINEL,
    paymentUrl: "https://mpago.la/1z2UBSr",
  },
  {
    id: "teoria",
    title: "Teoria Musical: Método e Evolução",
    category: "Iniciação e Teoria",
    description: "Harmonia, percepção e leitura de partitura.",
    cover: "https://i.ibb.co/qTLpxVR/PROFESSOR-RONAN-BARBOSA-M-TODO-E-EVOLU-O-1.png",
    pdfUrl: TEORIA_BOOK_SENTINEL,
    paymentUrl: "https://mpago.la/1VAfEEU",
  },
  {
    id: "guitarra1",
    title: "Guitarra Master - Nível 1",
    category: "Guitarra Master",
    description: "Técnicas avançadas, escalas e improvisação.",
    cover: "https://i.ibb.co/TxCvVbDm/Untitled-design-4.jpg",
    pdfUrl: GUITARRA1_BOOK_SENTINEL,
    paymentUrl: "https://mpago.la/2ztYAjZ",
  },
  {
    id: "guitarra2",
    title: "Guitarra Master - Nível 2",
    category: "Guitarra Master",
    description: "Técnicas avançadas, escalas e improvisação - Módulo II.",
    cover: "https://i.ibb.co/FLRDTkM0/Untitled-design-3.jpg",
    pdfUrl: GUITARRA2_BOOK_SENTINEL,
    paymentUrl: "https://mpago.la/1Cq6N6P",
  },
  {
    id: "guitarra3",
    title: "Guitarra Master - Nível 3",
    category: "Guitarra Master",
    description: "Técnicas avançadas, escalas e improvisação - Módulo III.",
    cover: "https://i.ibb.co/RTX0fXgs/Untitled-design-5.jpg",
    pdfUrl: GUITARRA3_BOOK_SENTINEL,
    paymentUrl: "https://mpago.la/13CCuWu",
  },
  {
    id: "guitarra4",
    title: "Guitarra Master - Nível 4",
    category: "Guitarra Master",
    description: "Técnicas avançadas, escalas e improvisação - Módulo IV.",
    cover: "https://i.ibb.co/5NKHhHf/Untitled-design-6.jpg",
    pdfUrl: GUITARRA4_BOOK_SENTINEL,
    paymentUrl: "https://mpago.la/2YRvTsy",
  },
  {
    id: "teclado",
    title: "Apostila de Teclado (Teoria + Prática)",
    category: "Teclado e Cordas Populares",
    description: "Fundamentos, acordes e repertório popular.",
    cover: "https://i.ibb.co/rfqqXWBy/PROFESSOR-RONAN-BARBOSA-M-TODO-E-EVOLU-O.jpg",
    pdfUrl: TECLADO_BOOK_SENTINEL,
    paymentUrl: "https://mpago.la/1cq8ikc",
  },
  {
    id: "edicaolimitada",
    title: "Método de Cordas Populares (Violão e Guitarra)",
    category: "Teclado e Cordas Populares",
    description: "Ritmos, batidas e acompanhamento.",
    cover: "https://i.ibb.co/WN8SzJVz/PROFESSOR-RONAN-BARBOSA-M-TODO-E-EVOLU-O.png",
    pdfUrl: CORDAS_BOOK_SENTINEL,
    paymentUrl: "https://mpago.la/1P3nYTV",
  },
  {
    id: "baixo",
    title: "Apostila de Baixo Elétrico (Método e Evolução)",
    category: "Teclado e Cordas Populares",
    description: "Fundamentos, groove, escalas, técnicas e acompanhamento no baixo elétrico.",
    cover: BAIXO_BOOK_COVER_URL,
    pdfUrl: BAIXO_BOOK_SENTINEL,
  },
  {
    id: "ukulele",
    title: "Apostila de Ukulele",
    category: "Teclado e Cordas Populares",
    description: "Anatomia, afinação, cifras, acordes, tablatura e repertório completo.",
    cover: UKULELE_BOOK_COVER_URL,
    pdfUrl: UKULELE_BOOK_SENTINEL,
  },
];

interface VideoStreamPlayerProps {
  stream: MediaStream | null;
  className?: string;
  muted?: boolean;
  mirrored?: boolean;
}

function VideoStreamPlayer({
  stream,
  className,
  muted = false,
  mirrored = false,
}: VideoStreamPlayerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (stream) {
      if (el.srcObject !== stream) {
        el.srcObject = stream;
      }
      el.play().catch((err) => {
        console.warn("[VideoStreamPlayer] Autoplay aguardando interação:", err);
      });
    } else {
      el.srcObject = null;
    }
  }, [stream]);

  return (
    <video
      ref={videoRef}
      autoPlay
      playsInline
      muted={muted}
      className={`${className || ""} ${mirrored ? "scale-x-[-1]" : ""}`}
    />
  );
}

interface DeviceAudioTrack {
  id: string;
  title: string;
  url: string;
  size: string;
  mimeType: string;
  waveformBars: number[];
}

interface LocalPdfItem {
  id: string;
  title: string;
  size: string;
  url: string;
  category: string;
  sourceType: "device-pdf" | "link";
}

interface SharedBookletPayload {
  id: string;
  title: string;
  category: string;
  pdfUrl?: string;
  cover?: string;
  currentPage?: number;
  pages?: string[];
}

interface StudioSyncPayload {
  instrument: InstrumentType;
  pinnedFrets: Partial<Record<StringInstrumentType, string[]>>;
  scoreState: ScoreState;
  dockPanel: "instrument" | "score" | "pdf" | "split";
}

interface VirtualStudioProps {
  currentUser: {
    email: string;
    name: string;
    uid: string;
    role?: string;
  };
  appBooklets?: AppBookletItem[];
  purchasedBooks?: string[];
  onOpenShop?: () => void;
  isTeacherOverride?: boolean;
  roomCollectionName?: string;
  roomIdPrefix?: string;
  roomSessionStorageKey?: string;
  studentsOverride?: Array<{
    id: string;
    uid?: string;
    name: string;
    email: string;
    phone?: string;
    instrument?: string;
    [key: string]: any;
  }>;
  fullBookAccessOverride?: boolean;
  useDefaultBooklets?: boolean;
  studioTitle?: string;
  teacherDisplayName?: string;
  teacherRoleLabel?: string;
  teacherShortLabel?: string;
  materialLabel?: string;
  shortBrandLabel?: string;
  hideInstrumentsAndMetronome?: boolean;
  hideScore?: boolean;
  hideTuner?: boolean;
  devicePdfOnly?: boolean;
}

function formatSeconds(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return "00:00";
  const mins = Math.floor(sec / 60);
  const secs = Math.floor(sec % 60);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

const DEFAULT_IDLE_WAVEFORM = [
  18, 28, 42, 34, 62, 74, 48, 86, 64, 52, 70, 92, 56, 38, 66, 80, 44, 60, 88, 72, 46, 58, 78, 50,
  36, 62, 84, 68, 42, 74, 90, 54, 40, 66, 76, 48, 34, 58, 70, 44, 30, 52, 64, 38, 26, 42, 30, 20,
];

async function extractWaveformFromFile(file: File, actx: AudioContext): Promise<number[]> {
  try {
    const buffer = await file.arrayBuffer();
    const audioBuffer = await actx.decodeAudioData(buffer);
    const channelData = audioBuffer.getChannelData(0);
    const bars = 48;
    const blockSize = Math.max(1, Math.floor(channelData.length / bars));
    const heights: number[] = [];
    for (let i = 0; i < bars; i++) {
      let sum = 0;
      const start = i * blockSize;
      const step = Math.max(1, Math.floor(blockSize / 64));
      let count = 0;
      for (let j = 0; j < blockSize; j += step) {
        sum += Math.abs(channelData[start + j] || 0);
        count++;
      }
      const avg = count > 0 ? sum / count : 0;
      heights.push(Math.max(14, Math.min(100, Math.round(avg * 260))));
    }
    return heights;
  } catch {
    return DEFAULT_IDLE_WAVEFORM;
  }
}

export function VirtualStudio({
  currentUser,
  appBooklets,
  purchasedBooks = [],
  onOpenShop,
  isTeacherOverride,
  roomCollectionName,
  roomIdPrefix,
  roomSessionStorageKey,
  studentsOverride,
  fullBookAccessOverride = false,
  useDefaultBooklets = true,
  studioTitle,
  teacherDisplayName,
  teacherRoleLabel,
  teacherShortLabel,
  materialLabel,
  shortBrandLabel,
  hideInstrumentsAndMetronome = false,
  hideScore = false,
  hideTuner = false,
  devicePdfOnly = false,
}: VirtualStudioProps) {
  const activeRoomCollection = roomCollectionName || "live_rooms";
  const activeRoomPrefix = roomIdPrefix || "imo-aula-";
  const activeSessionStorageKey = roomSessionStorageKey || "imo_received_room_id";
  const effectiveStudioTitle = studioTitle || "Estúdio Musical IMO";
  const effectiveMaterialLabel = materialLabel || "Apostilas IMO";
  const effectiveBrandShort = shortBrandLabel || "IMO";

  const imoBooklets =
    appBooklets && appBooklets.length > 0
      ? appBooklets
      : useDefaultBooklets
      ? DEFAULT_IMO_BOOKLETS
      : [];
  const userRoleLower = (currentUser?.role || "").toLowerCase().trim();
  const isTeacher =
    typeof isTeacherOverride === "boolean"
      ? isTeacherOverride
      : userRoleLower === "teacher" ||
        (userRoleLower === "admin" && isSystemAdminEmail(currentUser?.email));

  // Video stage layout mode ("Lado a Lado", "Focar Professor", "Focar Aluno")
  const [videoLayoutMode, setVideoLayoutMode] = useState<"split" | "teacher" | "student">("split");
  const [showViewMenu, setShowViewMenu] = useState(false);

  // Sync perspective button (Aluno / Professor) matching screenshot left dock column
  const [syncRoleMode, setSyncRoleMode] = useState<"student" | "teacher">(
    isTeacher ? "teacher" : "student"
  );

  // Right Dock mode: Instrument only (default like photo), Blank Staff, PDF/Apostilas, or Split (Instrument + Pauta/PDF together)
  const [dockPanel, setDockPanel] = useState<"instrument" | "score" | "pdf" | "split">(
    hideInstrumentsAndMetronome ? "pdf" : "instrument"
  );
  const [splitSecondaryMode, setSplitSecondaryMode] = useState<"score" | "pdf">("score");

  // Interactive Instrument & Persistent String Chord Highlights (synced in real time)
  const [selectedInstrument, setSelectedInstrument] = useState<InstrumentType>("teclado");
  const [pinnedFrets, setPinnedFrets] = useState<Partial<Record<StringInstrumentType, string[]>>>({});

  // Blank Interactive Music Staff State (synced in real time)
  const [scoreState, setScoreState] = useState<ScoreState>(INITIAL_SCORE_STATE);

  // Enrolled Students & Live Rooms
  const [studentsList, setStudentsList] = useState<any[]>([]);
  const [selectedStudents, setSelectedStudents] = useState<string[]>([]);
  const [isLoadingStudents, setIsLoadingStudents] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [activeRooms, setActiveRooms] = useState<any[]>([]);

  // Call & Media States
  const [classStarted, setClassStarted] = useState(false);
  const [showStartModal, setShowStartModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [classType, setClassType] = useState<"individual" | "group">("individual");
  const [isCamOn, setIsCamOn] = useState(false);
  const [isMicOn, setIsMicOn] = useState(false);
  const [rawLocalStream, setRawLocalStream] = useState<MediaStream | null>(null);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [availableCams, setAvailableCams] = useState<MediaDeviceInfo[]>([]);
  const [selectedCam, setSelectedCam] = useState<string>("");
  const [webrtcRemoteStream, setWebrtcRemoteStream] = useState<MediaStream | null>(null);
  const [isSelfViewFloatingOpen, setIsSelfViewFloatingOpen] = useState(false);
  const [selfViewMirror, setSelfViewMirror] = useState(true);
  const peerConnectionRef = useRef<RTCPeerConnection | null>(null);
  const [currentRoomId, setCurrentRoomId] = useState<string | null>(null);

  // Virtual Background & Background Blur States (IMO + English online classrooms)
  const [bgMode, setBgMode] = useState<VirtualBgMode>("none");
  const [bgBlurRadius, setBgBlurRadius] = useState<number>(14);
  const [bgImageUrl, setBgImageUrl] = useState<string | null>(
    VIRTUAL_BG_PRESETS[0]?.url || null
  );
  const [bgImageBlur, setBgImageBlur] = useState<number>(0);
  const [customBgImages, setCustomBgImages] = useState<
    Array<{ id: string; label: string; url: string }>
  >([]);
  const [bgEffectStatus, setBgEffectStatus] = useState<
    "idle" | "loading" | "ready" | "error"
  >("idle");
  const [showBgModal, setShowBgModal] = useState(false);
  const bgImageInputRef = useRef<HTMLInputElement | null>(null);
  const rawLocalStreamRef = useRef<MediaStream | null>(null);
  const bgProcessorRef = useRef<VirtualBackgroundController | null>(null);
  const bgProcessorSourceRef = useRef<MediaStream | null>(null);

  // Always-Visible Metronome States + Popover
  const [metronomePitch, setMetronomePitch] = useState<number>(5);
  const [tempo, setTempo] = useState<number>(110);
  const [metronomeVolume, setMetronomeVolume] = useState<number>(80);
  const [metronomeMeterTab, setMetronomeMeterTab] = useState<MeterCategory>("simples");
  const [metronomeTimeSig, setMetronomeTimeSig] = useState<TimeSignatureSpec>(
    () => ALL_TIME_SIGNATURES.find((s) => s.id === "4/4") || SIMPLE_TIME_SIGNATURES[3]
  );
  const [metronomeSubdivision, setMetronomeSubdivision] = useState<number>(1);
  const [customMeterNum, setCustomMeterNum] = useState<number>(5);
  const [customMeterDen, setCustomMeterDen] = useState<1 | 2 | 4 | 8 | 16>(4);
  const [isPlayingMetronome, setIsPlayingMetronome] = useState(false);
  const [currentBeat, setCurrentBeat] = useState(0);
  const [showMetronomePopover, setShowMetronomePopover] = useState(false);
  const [showTunerModal, setShowTunerModal] = useState(false);
  const studioMetronomeRafRef = useRef<number | null>(null);
  const studioAutoCompoundRef = useRef(false);

  const studioTempoRef = useRef(tempo);
  const studioPitchRef = useRef(metronomePitch);
  const studioVolumeRef = useRef(metronomeVolume);
  const studioTimeSigRef = useRef(metronomeTimeSig);
  const studioSubdivisionRef = useRef(metronomeSubdivision);

  studioTempoRef.current = tempo;
  studioPitchRef.current = metronomePitch;
  studioVolumeRef.current = metronomeVolume;
  studioTimeSigRef.current = metronomeTimeSig;
  studioSubdivisionRef.current = metronomeSubdivision;

  // Real Device Audio Player State (ZERO preset tracks)
  const [deviceAudioTracks, setDeviceAudioTracks] = useState<DeviceAudioTrack[]>([]);
  const [activeAudioId, setActiveAudioId] = useState<string | null>(null);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [audioCurrentTime, setAudioCurrentTime] = useState(0);
  const [audioDuration, setAudioDuration] = useState(0);
  const [audioSpeed, setAudioSpeed] = useState<number>(1.0);
  const [audioPitchSemitones, setAudioPitchSemitones] = useState<number>(0);
  const [audioVolume, setAudioVolume] = useState<number>(85);
  const backingAudioRef = useRef<HTMLAudioElement | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);

  // Real Device PDFs + Official App Apostilas State (ZERO preset studio PDFs)
  const [localPdfFiles, setLocalPdfFiles] = useState<LocalPdfItem[]>([]);
  const [activeLocalViewer, setActiveLocalViewer] = useState<{
    title: string;
    url: string;
    subtitle: string;
    isOfficialBooklet?: boolean;
    bookletObj?: AppBookletItem;
  } | null>(null);
  const [showCenterPdfStage, setShowCenterPdfStage] = useState<boolean>(false);
  const [centerStageExpanded, setCenterStageExpanded] = useState<boolean>(false);
  const [expandedViewerModal, setExpandedViewerModal] = useState<{
    title: string;
    url: string;
    isYouTube?: boolean;
  } | null>(null);
  const [activeSharedBooklet, setActiveSharedBooklet] = useState<SharedBookletPayload | null>(null);
  const [materialSearch, setMaterialSearch] = useState("");
  const pdfInputRef = useRef<HTMLInputElement | null>(null);

  // Recording, Chat, WhatsApp Phone Modal
  const [isRecording, setIsRecording] = useState(false);
  const [recordingDuration, setRecordingDuration] = useState(0);
  const [showChatPane, setShowChatPane] = useState(false);
  const [chatMessages, setChatMessages] = useState<
    Array<{ sender: string; text: string; time: string; role: "teacher" | "student" | "system" }>
  >([
    {
      sender: effectiveStudioTitle,
      text: "Sala pronta para iniciar a aula.",
      time: new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }),
      role: "system",
    },
  ]);
  const [newChatMessage, setNewChatMessage] = useState("");
  const [whatsappPromptStudent, setWhatsappPromptStudent] = useState<any | null>(null);
  const [manualPhoneInput, setManualPhoneInput] = useState("");

  // Shared Refs & Fullscreen Mode
  const studioRootRef = useRef<HTMLDivElement | null>(null);
  const [isStudioFullscreen, setIsStudioFullscreen] = useState(false);
  const audioContextRef = useRef<AudioContext | null>(null);
  const metronomeIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const recordingIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const createdObjectUrlsRef = useRef<string[]>([]);
  const syncTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const enterStudioFullscreen = useCallback(() => {
    setIsStudioFullscreen(true);
    try {
      const el = studioRootRef.current;
      if (el && !document.fullscreenElement && el.requestFullscreen) {
        el.requestFullscreen().catch(() => {
          // CSS fixed fullscreen remains active when iframe/browser restricts Fullscreen API
        });
      }
    } catch {
      // ignore
    }
  }, []);

  const exitStudioFullscreen = useCallback(() => {
    setIsStudioFullscreen(false);
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(() => {
          // ignore
        });
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (classStarted) {
      setIsStudioFullscreen(true);
    } else {
      exitStudioFullscreen();
    }
  }, [classStarted, exitStudioFullscreen]);

  const getAudioContext = useCallback(() => {
    if (!audioContextRef.current) {
      audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
    if (audioContextRef.current.state === "suspended") {
      audioContextRef.current.resume();
    }
    return audioContextRef.current;
  }, []);

  useEffect(() => {
    return () => {
      createdObjectUrlsRef.current.forEach((url) => {
        try {
          URL.revokeObjectURL(url);
        } catch {
          // ignore
        }
      });
    };
  }, []);

  // Observe active rooms in Firestore
  useEffect(() => {
    const q = query(collection(db, activeRoomCollection), where("active", "==", true));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const rooms: any[] = [];
        snapshot.forEach((docSnap) => {
          const room = docSnap.data();
          if (room.active) rooms.push(room);
        });
        setActiveRooms(rooms);
      },
      (error) => console.warn("Erro ao ler status das salas ao vivo:", error)
    );
    return () => unsubscribe();
  }, [activeRoomCollection]);

  // Auto-sync live session for students
  useEffect(() => {
    if (!isTeacher) {
      const q = query(collection(db, activeRoomCollection), where("active", "==", true));
      const unsubscribe = onSnapshot(
        q,
        (snapshot) => {
          let isAnyActive = false;
          let matchedRoomId: string | null = null;
          let matchedRoomBooklet: SharedBookletPayload | null = null;
          const studentReceivedRoomId = sessionStorage.getItem(activeSessionStorageKey);

          snapshot.forEach((docSnap) => {
            const r = docSnap.data();
            if (r.active) {
              const invited = r.invitedStudents || [];
              const isExplicitlyInvited = invited.some((inv: string) => {
                if (!inv) return false;
                const cleanInv = inv.toLowerCase().trim();
                const cleanEmail = (currentUser.email || "").toLowerCase().trim();
                const cleanUid = (currentUser.uid || "").toLowerCase().trim();
                return cleanInv === cleanEmail || cleanInv === cleanUid;
              });
              const isThisRoom = studentReceivedRoomId && r.roomId === studentReceivedRoomId;
              const startedAt = r.startedAt?.toDate
                ? r.startedAt.toDate()
                : r.startedAt
                ? new Date(r.startedAt)
                : null;
              const isRecent = startedAt ? Date.now() - startedAt.getTime() < 4 * 60 * 60 * 1000 : true;

              if ((isThisRoom || isExplicitlyInvited) && isRecent) {
                isAnyActive = true;
                matchedRoomId = docSnap.id;
                matchedRoomBooklet = r.activeSharedBooklet || null;
              }
            }
          });

          setClassStarted(isAnyActive);
          setCurrentRoomId(matchedRoomId);
          if (isAnyActive) {
            setIsCamOn(true);
            if (matchedRoomBooklet) {
              setActiveSharedBooklet(matchedRoomBooklet);
              setShowCenterPdfStage(true);
            }
          } else {
            setIsCamOn(false);
            setActiveSharedBooklet(null);
            setShowCenterPdfStage(false);
          }
        },
        (error) => console.warn("Erro ao ler salas ativas no estúdio do aluno:", error)
      );
      return () => unsubscribe();
    }
  }, [isTeacher, currentUser, activeRoomCollection, activeSessionStorageKey]);

  // Load enrolled students for teacher (isolated override takes precedence so non-IMO studios never read `users`)
  useEffect(() => {
    if (studentsOverride) {
      setStudentsList(studentsOverride);
      setIsLoadingStudents(false);
      return;
    }
    if (isTeacher) {
      setIsLoadingStudents(true);
      const usersRef = collection(db, "users");
      const unsubscribe = onSnapshot(
        usersRef,
        (snapshot) => {
          const list: any[] = [];
          snapshot.forEach((docSnap) => {
            const u = docSnap.data();
            const r = (u.role || "").toLowerCase().trim();
            if (r !== "teacher" && r !== "admin" && !isInsanosUserRecord(u) && !isGborgesUserRecord(u) && docSnap.id !== currentUser.uid && isStudentEnrolled(u)) {
              list.push({ id: docSnap.id, ...u });
            }
          });
          setStudentsList(list);
          setIsLoadingStudents(false);
        },
        (error) => {
          console.error("Erro ao carregar alunos matriculados:", error);
          setIsLoadingStudents(false);
        }
      );
      return () => unsubscribe();
    }
  }, [isTeacher, currentUser, studentsOverride]);

  useEffect(() => {
    if (isTeacher) {
      setCurrentRoomId(`${activeRoomPrefix}${currentUser.uid.substring(0, 6)}`);
    }
  }, [isTeacher, currentUser.uid, activeRoomPrefix]);

  const updateSharedBooklet = async (booklet: SharedBookletPayload | null) => {
    const roomId = currentRoomId || (isTeacher ? `${activeRoomPrefix}${currentUser.uid.substring(0, 6)}` : null);
    if (!roomId) return;
    try {
      await setDoc(
        doc(db, activeRoomCollection, roomId),
        {
          roomId,
          teacherUid: currentUser.uid,
          activeSharedBooklet: booklet,
        },
        { merge: true }
      );
    } catch (e) {
      console.error("Erro ao sincronizar material no Firestore:", e);
    }
  };

  // Real-time Firestore listener for shared booklet + live instrument/chord pins/score whiteboard
  useEffect(() => {
    if (!currentRoomId || !classStarted) return;
    const docRef = doc(db, activeRoomCollection, currentRoomId);
    const unsubscribe = onSnapshot(
      docRef,
      (docSnap) => {
        if (!docSnap.exists()) return;
        const roomData = docSnap.data();
        if (roomData.activeSharedBooklet !== undefined) {
          setActiveSharedBooklet(roomData.activeSharedBooklet);
          if (roomData.activeSharedBooklet) {
            setShowCenterPdfStage(true);
          } else if (!isTeacher) {
            setShowCenterPdfStage(false);
          }
        }
        if (!isTeacher && roomData.studioSync) {
          const sync = roomData.studioSync as StudioSyncPayload;
          if (sync.instrument) setSelectedInstrument(sync.instrument);
          if (sync.pinnedFrets) setPinnedFrets(sync.pinnedFrets);
          if (sync.scoreState) setScoreState(sync.scoreState);
          if (sync.dockPanel) {
            const nextPanel =
              (hideInstrumentsAndMetronome && sync.dockPanel === "instrument") ||
              (hideScore && sync.dockPanel === "score") ||
              (hideInstrumentsAndMetronome && hideScore && sync.dockPanel === "split")
                ? "pdf"
                : sync.dockPanel;
            setDockPanel(nextPanel);
          }
        }
      },
      (error) => console.warn("Erro ao ler dados da sala:", error)
    );
    return () => unsubscribe();
  }, [currentRoomId, classStarted, isTeacher, activeRoomCollection, hideInstrumentsAndMetronome, hideScore]);

  useEffect(() => {
    if (hideInstrumentsAndMetronome) {
      setIsPlayingMetronome(false);
      setShowMetronomePopover(false);
    }
    if (hideTuner) {
      setShowTunerModal(false);
    }
    setDockPanel((prev) => {
      if (hideInstrumentsAndMetronome && hideScore) return "pdf";
      if (hideInstrumentsAndMetronome && prev === "instrument") return "pdf";
      if (hideScore && prev === "score") return hideInstrumentsAndMetronome ? "pdf" : "instrument";
      return prev;
    });
  }, [hideInstrumentsAndMetronome, hideScore, hideTuner]);

  // Teacher broadcasts instrument, pinned chord frets, and blank score whiteboard to student in real time
  useEffect(() => {
    if (!isTeacher || !classStarted) return;
    const roomId = currentRoomId || `${activeRoomPrefix}${currentUser.uid.substring(0, 6)}`;
    if (!roomId) return;

    if (syncTimeoutRef.current) clearTimeout(syncTimeoutRef.current);
    syncTimeoutRef.current = setTimeout(() => {
      const payload: StudioSyncPayload = {
        instrument: selectedInstrument,
        pinnedFrets,
        scoreState,
        dockPanel,
      };
      setDoc(
        doc(db, activeRoomCollection, roomId),
        {
          roomId,
          teacherUid: currentUser.uid,
          studioSync: payload,
        },
        { merge: true }
      ).catch((err) => {
        console.warn("Erro ao sincronizar instrumento/partitura:", err);
      });
    }, 120);

    return () => {
      if (syncTimeoutRef.current) clearTimeout(syncTimeoutRef.current);
    };
  }, [
    isTeacher,
    classStarted,
    currentRoomId,
    currentUser.uid,
    activeRoomCollection,
    activeRoomPrefix,
    selectedInstrument,
    pinnedFrets,
    scoreState,
    dockPanel,
  ]);

  // WebRTC Signaling Manager
  useEffect(() => {
    if (!currentRoomId || !classStarted) {
      if (peerConnectionRef.current) {
        try {
          peerConnectionRef.current.close();
        } catch {
          // ignore
        }
        peerConnectionRef.current = null;
      }
      setWebrtcRemoteStream(null);
      return;
    }

    const roomId = currentRoomId;
    const pc = new RTCPeerConnection({
      iceServers: [
        { urls: "stun:stun.l.google.com:19302" },
        { urls: "stun:stun1.l.google.com:19302" },
        { urls: "stun:stun2.l.google.com:19302" },
      ],
    });
    peerConnectionRef.current = pc;

    pc.addTransceiver("video", { direction: "sendrecv" });
    pc.addTransceiver("audio", { direction: "sendrecv" });

    if (localStream) {
      const videoTrack = localStream.getVideoTracks()[0];
      const audioTrack = localStream.getAudioTracks()[0];
      pc.getTransceivers().forEach((transceiver) => {
        const kind = transceiver.sender.track?.kind || transceiver.receiver.track.kind;
        if (kind === "video" && videoTrack) {
          transceiver.sender.replaceTrack(videoTrack).catch(() => {});
        }
        if (kind === "audio" && audioTrack) {
          transceiver.sender.replaceTrack(audioTrack).catch(() => {});
        }
      });
    }

    pc.ontrack = (event) => {
      setWebrtcRemoteStream((prevStream) => {
        const stream = prevStream || new MediaStream();
        if (!stream.getTracks().some((t) => t.id === event.track.id)) {
          stream.addTrack(event.track);
        }
        if (event.streams && event.streams[0]) {
          event.streams[0].getTracks().forEach((track) => {
            if (!stream.getTracks().some((t) => t.id === track.id)) {
              stream.addTrack(track);
            }
          });
        }
        return new MediaStream(stream.getTracks());
      });
    };

    const handshakeDocRef = doc(db, activeRoomCollection, roomId, "webrtc_handshake", "session");
    const iceCandidatesQueue: any[] = [];
    const processQueuedCandidates = async () => {
      while (iceCandidatesQueue.length > 0) {
        const candidate = iceCandidatesQueue.shift();
        if (candidate) {
          try {
            await pc.addIceCandidate(new RTCIceCandidate(candidate));
          } catch (err) {
            console.warn("[WebRTC] Erro candidate fila:", err);
          }
        }
      }
    };

    pc.onicecandidate = async (event) => {
      if (event.candidate) {
        try {
          const candJson = event.candidate.toJSON();
          const targetCol = isTeacher ? "teacher_candidates" : "student_candidates";
          const candDocRef = doc(
            db,
            activeRoomCollection,
            roomId,
            targetCol,
            `cand-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`
          );
          await setDoc(candDocRef, candJson);
        } catch (err) {
          console.warn("[WebRTC] Erro ao salvar ICE candidate:", err);
        }
      }
    };

    if (isTeacher) {
      const initiateCalling = async () => {
        try {
          const offer = await pc.createOffer({
            offerToReceiveAudio: true,
            offerToReceiveVideo: true,
          });
          await pc.setLocalDescription(offer);
          await setDoc(
            handshakeDocRef,
            {
              offer: { type: offer.type, sdp: offer.sdp },
              answer: null,
              startedBy: "teacher",
              updatedAt: Date.now(),
            },
            { merge: true }
          );
        } catch (err) {
          console.error("[WebRTC] Erro oferta professor:", err);
        }
      };
      initiateCalling();
    }

    const unsubscribeHandshake = onSnapshot(handshakeDocRef, async (snapshot) => {
      if (!snapshot.exists()) return;
      const data = snapshot.data();
      if (!isTeacher && data.offer && !pc.remoteDescription) {
        try {
          await pc.setRemoteDescription(new RTCSessionDescription(data.offer));
          await processQueuedCandidates();
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          await setDoc(
            handshakeDocRef,
            {
              answer: { type: answer.type, sdp: answer.sdp },
              updatedAt: Date.now(),
            },
            { merge: true }
          );
        } catch (err) {
          console.error("[WebRTC] Erro resposta aluno:", err);
        }
      }
      if (isTeacher && data.answer && !pc.remoteDescription) {
        try {
          await pc.setRemoteDescription(new RTCSessionDescription(data.answer));
          await processQueuedCandidates();
        } catch (err) {
          console.error("[WebRTC] Erro answer professor:", err);
        }
      }
    });

    const oppositeCandidateCol = isTeacher ? "student_candidates" : "teacher_candidates";
    const qCandidates = collection(db, activeRoomCollection, roomId, oppositeCandidateCol);
    const unsubscribeCandidates = onSnapshot(qCandidates, (snapshot) => {
      snapshot.docChanges().forEach(async (change) => {
        if (change.type === "added") {
          const candData = change.doc.data();
          if (pc.remoteDescription) {
            try {
              await pc.addIceCandidate(new RTCIceCandidate(candData as RTCIceCandidateInit));
            } catch (err) {
              console.warn("[WebRTC] Erro addIceCandidate:", err);
            }
          } else {
            iceCandidatesQueue.push(candData);
          }
        }
      });
    });

    return () => {
      unsubscribeHandshake();
      unsubscribeCandidates();
      pc.close();
      peerConnectionRef.current = null;
      setWebrtcRemoteStream(null);
    };
  }, [currentRoomId, classStarted, isTeacher, activeRoomCollection]);

  useEffect(() => {
    const pc = peerConnectionRef.current;
    if (!pc) return;
    const videoTrack = isCamOn && localStream ? localStream.getVideoTracks()[0] || null : null;
    const audioTrack = isMicOn && localStream ? localStream.getAudioTracks()[0] || null : null;

    pc.getTransceivers().forEach((transceiver) => {
      const kind = transceiver.sender.track?.kind || transceiver.receiver.track.kind;
      if (kind === "video") {
        transceiver.sender.replaceTrack(videoTrack).catch(() => {});
      } else if (kind === "audio") {
        transceiver.sender.replaceTrack(audioTrack).catch(() => {});
      }
    });
  }, [localStream, isCamOn, isMicOn]);

  useEffect(() => {
    if (navigator.mediaDevices && navigator.mediaDevices.enumerateDevices) {
      navigator.mediaDevices
        .enumerateDevices()
        .then((devices) => {
          const videoDevices = devices.filter((d) => d.kind === "videoinput");
          setAvailableCams(videoDevices);
          if (videoDevices.length > 0) setSelectedCam(videoDevices[0].deviceId);
        })
        .catch(() => {});
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    const stopRawStream = () => {
      if (rawLocalStreamRef.current) {
        rawLocalStreamRef.current.getTracks().forEach((t) => {
          try {
            t.stop();
          } catch {
            // ignore
          }
        });
        rawLocalStreamRef.current = null;
      }
      setRawLocalStream(null);
      if ((window as any)._imo_room_timer) {
        cancelAnimationFrame((window as any)._imo_room_timer);
        (window as any)._imo_room_timer = null;
      }
    };

    if (isCamOn && classStarted) {
      const videoConstraints: MediaTrackConstraints = selectedCam
        ? { deviceId: { exact: selectedCam } }
        : {};

      navigator.mediaDevices
        .getUserMedia({ video: selectedCam ? videoConstraints : true, audio: true })
        .catch(() => navigator.mediaDevices.getUserMedia({ video: true, audio: true }))
        .catch(() => navigator.mediaDevices.getUserMedia({ video: selectedCam ? videoConstraints : true }))
        .catch(() => navigator.mediaDevices.getUserMedia({ video: true }))
        .then((stream) => {
          if (cancelled) {
            stream.getTracks().forEach((t) => t.stop());
            return;
          }
          if (rawLocalStreamRef.current && rawLocalStreamRef.current !== stream) {
            rawLocalStreamRef.current.getTracks().forEach((t) => t.stop());
          }
          rawLocalStreamRef.current = stream;
          setRawLocalStream(stream);
          setIsMicOn(stream.getAudioTracks().length > 0);

          if (navigator.mediaDevices && navigator.mediaDevices.enumerateDevices) {
            navigator.mediaDevices
              .enumerateDevices()
              .then((devices) => {
                if (cancelled) return;
                const videoDevices = devices.filter((d) => d.kind === "videoinput");
                setAvailableCams(videoDevices);
                if (videoDevices.length > 0 && !selectedCam) setSelectedCam(videoDevices[0].deviceId);
              })
              .catch(() => {});
          }
        })
        .catch(() => {
          if (cancelled) return;
          toast.info("Câmera física indisponível. Modo de áudio visual ativado.");
          let frame = 0;
          const canvas = document.createElement("canvas");
          canvas.width = 640;
          canvas.height = 360;
          const ctx = canvas.getContext("2d");
          if (ctx) {
            const drawFrame = () => {
              if (cancelled) return;
              ctx.fillStyle = "#090d16";
              ctx.fillRect(0, 0, 640, 360);
              ctx.strokeStyle = "rgba(37, 99, 235, 0.55)";
              ctx.lineWidth = 3;
              ctx.beginPath();
              for (let i = 0; i < 640; i += 8) {
                const y = Math.sin(i / 25 + frame / 5) * 30 + 180;
                if (i === 0) ctx.moveTo(i, y);
                else ctx.lineTo(i, y);
              }
              ctx.stroke();
              ctx.fillStyle = "#ffffff";
              ctx.font = "bold 16px sans-serif";
              ctx.textAlign = "center";
              ctx.fillText(effectiveStudioTitle.toUpperCase(), 320, 145);
              ctx.fillStyle = "#94a3b8";
              ctx.font = "12px sans-serif";
              ctx.fillText(currentUser.name, 320, 172);
              frame++;
              (window as any)._imo_room_timer = requestAnimationFrame(drawFrame);
            };
            drawFrame();
            const captureStream: MediaStream = (canvas as any).captureStream(30);
            rawLocalStreamRef.current = captureStream;
            setRawLocalStream(captureStream);
            setIsMicOn(true);
          }
        });
    } else {
      stopRawStream();
      setIsMicOn(false);
    }

    return () => {
      cancelled = true;
      stopRawStream();
    };
  }, [isCamOn, classStarted, selectedCam]);

  // Apply real-time background blur or virtual background image without restarting hardware camera
  useEffect(() => {
    const nextConfig: VirtualBgConfig = {
      mode: bgMode,
      blurRadius: bgBlurRadius,
      imageUrl: bgImageUrl,
      imageBlur: bgImageBlur,
    };

    if (!rawLocalStream) {
      if (bgProcessorRef.current) {
        bgProcessorRef.current.stop();
        bgProcessorRef.current = null;
        bgProcessorSourceRef.current = null;
      }
      setLocalStream(null);
      setBgEffectStatus("idle");
      return;
    }

    if (bgMode === "none") {
      if (bgProcessorRef.current) {
        bgProcessorRef.current.stop();
        bgProcessorRef.current = null;
        bgProcessorSourceRef.current = null;
      }
      setBgEffectStatus("idle");
      setLocalStream(rawLocalStream);
      return;
    }

    // Fast path: processor is already running for this raw stream — update live without dropping WebRTC track
    if (bgProcessorRef.current && bgProcessorSourceRef.current === rawLocalStream) {
      bgProcessorRef.current.updateConfig(nextConfig);
      return;
    }

    let cancelled = false;
    if (bgProcessorRef.current) {
      bgProcessorRef.current.stop();
      bgProcessorRef.current = null;
      bgProcessorSourceRef.current = null;
    }

    createVirtualBackgroundProcessor(rawLocalStream, nextConfig, (status, msg) => {
      if (cancelled) return;
      setBgEffectStatus(status);
      if (status === "error" && msg) {
        toast.error(msg);
      }
    })
      .then((controller) => {
        if (cancelled) {
          controller.stop();
          return;
        }
        bgProcessorRef.current = controller;
        bgProcessorSourceRef.current = rawLocalStream;
        setLocalStream(controller.stream);
      })
      .catch(() => {
        if (cancelled) return;
        setBgEffectStatus("error");
        setLocalStream(rawLocalStream);
        setBgMode("none");
      });

    return () => {
      cancelled = true;
    };
  }, [rawLocalStream, bgMode, bgBlurRadius, bgImageUrl, bgImageBlur]);

  useEffect(() => {
    return () => {
      if (bgProcessorRef.current) {
        bgProcessorRef.current.stop();
        bgProcessorRef.current = null;
        bgProcessorSourceRef.current = null;
      }
    };
  }, []);

  const handleDeviceBgImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const file = files[0];
    if (!file.type.startsWith("image/")) {
      toast.error("Selecione um arquivo de imagem válido (JPG, PNG, WEBP).");
      return;
    }
    const objectUrl = URL.createObjectURL(file);
    createdObjectUrlsRef.current.push(objectUrl);
    const label = file.name.replace(/\.[^/.]+$/, "") || "Imagem do aparelho";
    const id = `custom-bg-${Date.now()}`;
    setCustomBgImages((prev) => [{ id, label, url: objectUrl }, ...prev]);
    setBgImageUrl(objectUrl);
    setBgMode("image");
    toast.success(`Imagem de fundo "${label}" aplicada!`);
    e.target.value = "";
  };

  const handleRemoveCustomBgImage = (id: string, url: string) => {
    setCustomBgImages((prev) => prev.filter((item) => item.id !== id));
    if (bgImageUrl === url) {
      const fallbackUrl = VIRTUAL_BG_PRESETS[0]?.url || null;
      setBgImageUrl(fallbackUrl);
      if (!fallbackUrl) setBgMode("none");
    }
  };

  const handleSelectStudioMeter = useCallback(
    (spec: TimeSignatureSpec) => {
      const wasComp = metronomeTimeSig.category === "composto";
      const nextComp = spec.category === "composto";
      setMetronomeTimeSig(spec);
      if (nextComp && !wasComp && metronomeSubdivision === 1) {
        setMetronomeSubdivision(3);
        studioAutoCompoundRef.current = true;
      } else if (!nextComp && wasComp && studioAutoCompoundRef.current && metronomeSubdivision === 3) {
        setMetronomeSubdivision(1);
        studioAutoCompoundRef.current = false;
      }
    },
    [metronomeTimeSig.category, metronomeSubdivision]
  );

  // Digital Metronome (Ref-driven Web Audio lookahead scheduler + rAF visual sync; never restarts on UI ticks)
  useEffect(() => {
    const cleanupTimers = () => {
      if (metronomeIntervalRef.current) {
        clearTimeout(metronomeIntervalRef.current);
        metronomeIntervalRef.current = null;
      }
      if (studioMetronomeRafRef.current !== null) {
        cancelAnimationFrame(studioMetronomeRafRef.current);
        studioMetronomeRafRef.current = null;
      }
    };

    if (!isPlayingMetronome) {
      cleanupTimers();
      setCurrentBeat(0);
      return;
    }

    const actx = getAudioContext();
    const visualQueue: Array<{ time: number; beat: number }> = [];
    const lookaheadMs = 25;
    const scheduleAheadTime = 0.14;

    let beatCounter = 0;
    let subCounter = 0;
    let nextNoteTime = actx.currentTime + 0.04;
    let active = true;
    let lastUiBeat = -1;

    const scheduler = () => {
      if (!active) return;

      if (actx.state === "suspended") {
        actx.resume().catch(() => {});
        nextNoteTime = actx.currentTime + 0.05;
        metronomeIntervalRef.current = setTimeout(scheduler, lookaheadMs);
        return;
      }

      if (nextNoteTime < actx.currentTime - 0.15) {
        nextNoteTime = actx.currentTime + 0.02;
      }

      const safeTempo = Math.max(30, Math.min(240, studioTempoRef.current));
      const safeSub = Math.max(1, studioSubdivisionRef.current);
      const activeSig = studioTimeSigRef.current;
      const beatsPerBar = Math.max(1, activeSig.beatsPerBar);
      const secondaryAccents = getSecondaryAccentBeats(activeSig);
      const activePitch = studioPitchRef.current;
      const activeVol = studioVolumeRef.current;
      const secondsPerSub = 60 / safeTempo / safeSub;

      while (nextNoteTime < actx.currentTime + scheduleAheadTime) {
        if (subCounter >= safeSub) subCounter = 0;
        if (beatCounter >= beatsPerBar) beatCounter = 0;

        const beatNum = beatCounter + 1;
        const subNum = subCounter + 1;

        try {
          const osc = actx.createOscillator();
          const gainNode = actx.createGain();
          const baseFreq = 400 + activePitch * 120;

          let freq = baseFreq * 0.72;
          let relGain = 0.14;
          let dur = 0.038;

          if (subNum === 1) {
            if (beatNum === 1) {
              freq = baseFreq * 1.5;
              relGain = 0.36;
              dur = 0.075;
            } else if (secondaryAccents.has(beatNum)) {
              freq = baseFreq * 1.2;
              relGain = 0.28;
              dur = 0.065;
            } else {
              freq = baseFreq;
              relGain = 0.24;
              dur = 0.06;
            }
          }

          const safeWhen = Math.max(nextNoteTime, actx.currentTime + 0.002);
          osc.frequency.setValueAtTime(freq, safeWhen);
          const calculatedVolume = Math.max(0.002, (activeVol / 100) * relGain);
          gainNode.gain.setValueAtTime(calculatedVolume, safeWhen);
          gainNode.gain.exponentialRampToValueAtTime(0.001, safeWhen + dur);
          osc.connect(gainNode);
          gainNode.connect(actx.destination);
          osc.start(safeWhen);
          osc.stop(safeWhen + dur + 0.015);
        } catch {
          // ignore scheduling errors
        }

        if (subNum === 1) {
          visualQueue.push({ time: nextNoteTime, beat: beatNum });
        }

        nextNoteTime += secondsPerSub;
        subCounter++;
        if (subCounter >= safeSub) {
          subCounter = 0;
          beatCounter = (beatCounter + 1) % beatsPerBar;
        }
      }

      metronomeIntervalRef.current = setTimeout(scheduler, lookaheadMs);
    };

    const drawVisualBeat = () => {
      if (!active) return;
      const now = actx.currentTime;
      let latestBeat = lastUiBeat;
      while (visualQueue.length > 0 && visualQueue[0].time <= now + 0.015) {
        latestBeat = visualQueue.shift()!.beat;
      }
      if (latestBeat !== lastUiBeat) {
        lastUiBeat = latestBeat;
        setCurrentBeat(latestBeat);
      }
      studioMetronomeRafRef.current = requestAnimationFrame(drawVisualBeat);
    };

    scheduler();
    studioMetronomeRafRef.current = requestAnimationFrame(drawVisualBeat);

    return () => {
      active = false;
      cleanupTimers();
    };
  }, [isPlayingMetronome, getAudioContext]);

  // Recording timer
  useEffect(() => {
    if (isRecording) {
      recordingIntervalRef.current = setInterval(() => setRecordingDuration((p) => p + 1), 1000);
    } else {
      if (recordingIntervalRef.current) clearInterval(recordingIntervalRef.current);
      setRecordingDuration(0);
    }
    return () => {
      if (recordingIntervalRef.current) clearInterval(recordingIntervalRef.current);
    };
  }, [isRecording]);

  // Sync HTMLAudioElement volume, speed, and tonalidade (semitones)
  useEffect(() => {
    const el = backingAudioRef.current;
    if (!el) return;
    el.volume = Math.max(0, Math.min(1, audioVolume / 100));
    const pitchFactor = Math.pow(2, audioPitchSemitones / 12);
    if ("preservesPitch" in el) {
      (el as any).preservesPitch = audioPitchSemitones === 0;
    }
    el.playbackRate = Math.max(0.4, Math.min(2.2, audioSpeed * pitchFactor));
  }, [audioVolume, audioSpeed, audioPitchSemitones, activeAudioId]);

  const activeAudioTrack = deviceAudioTracks.find((t) => t.id === activeAudioId) || null;

  // Device Audio Picker Handler (ANY audio file from device, ZERO presets)
  const handleDeviceAudioSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const actx = getAudioContext();
    const fileArr = Array.from(files) as File[];
    const added: DeviceAudioTrack[] = [];

    for (const file of fileArr) {
      const url = URL.createObjectURL(file);
      createdObjectUrlsRef.current.push(url);
      const sizeMB = (file.size / (1024 * 1024)).toFixed(1);
      const bars = await extractWaveformFromFile(file, actx);
      added.push({
        id: `audio-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        title: file.name.replace(/\.[^/.]+$/, ""),
        url,
        size: `${sizeMB} MB`,
        mimeType: file.type || "audio/*",
        waveformBars: bars,
      });
    }

    setDeviceAudioTracks((prev) => [...added, ...prev]);
    if (added.length > 0) {
      const first = added[0];
      setActiveAudioId(first.id);
      setAudioCurrentTime(0);
      setAudioDuration(0);
      setIsPlayingAudio(false);
      setTimeout(() => {
        if (backingAudioRef.current) {
          backingAudioRef.current.src = first.url;
          backingAudioRef.current.load();
          backingAudioRef.current
            .play()
            .then(() => setIsPlayingAudio(true))
            .catch(() => {});
        }
      }, 40);
      toast.success(
        added.length === 1
          ? `Áudio "${first.title}" carregado do aparelho!`
          : `${added.length} áudios carregados do aparelho!`
      );
    }
    e.target.value = "";
  };

  const togglePlayActiveAudio = (track?: DeviceAudioTrack) => {
    const el = backingAudioRef.current;
    if (!el) return;

    if (track && track.id !== activeAudioId) {
      setActiveAudioId(track.id);
      setAudioCurrentTime(0);
      el.src = track.url;
      el.load();
      el.play()
        .then(() => setIsPlayingAudio(true))
        .catch(() => toast.error("Não foi possível reproduzir este áudio."));
      return;
    }

    if (!activeAudioTrack) {
      audioInputRef.current?.click();
      return;
    }

    if (isPlayingAudio) {
      el.pause();
      setIsPlayingAudio(false);
    } else {
      el.play()
        .then(() => setIsPlayingAudio(true))
        .catch(() => toast.error("Clique para liberar o áudio."));
    }
  };

  // Device PDF Picker Handler (ANY PDF file from device, ZERO preset PDFs)
  const handleDevicePdfSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const added: LocalPdfItem[] = [];
    (Array.from(files) as File[]).forEach((file) => {
      const url = URL.createObjectURL(file);
      createdObjectUrlsRef.current.push(url);
      const sizeMB = (file.size / (1024 * 1024)).toFixed(1);
      added.push({
        id: `pdf-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        title: file.name,
        size: `${sizeMB} MB`,
        url,
        category: "PDF do Aparelho",
        sourceType: "device-pdf",
      });
    });

    setLocalPdfFiles((prev) => [...added, ...prev]);
    if (added.length > 0) {
      const first = added[0];
      setActiveLocalViewer({
        title: first.title,
        url: first.url,
        subtitle: `PDF do aparelho · ${first.size}`,
        isOfficialBooklet: false,
      });
      setShowCenterPdfStage(true);
      toast.success(`PDF "${first.title}" aberto entre as telas!`);
    }
    e.target.value = "";
  };

  const removeLocalPdf = (id: string) => {
    const target = localPdfFiles.find((p) => p.id === id);
    if (target?.sourceType === "device-pdf") {
      try {
        URL.revokeObjectURL(target.url);
      } catch {
        // ignore
      }
    }
    if (target && activeLocalViewer?.url === target.url) {
      setActiveLocalViewer(null);
      setShowCenterPdfStage(false);
    }
    setLocalPdfFiles((prev) => prev.filter((p) => p.id !== id));
  };

  const hasBookletAccess = (bookId: string) => {
    if (isTeacher || fullBookAccessOverride) return true;
    if (bookId === "musicalizacao") return true;
    return purchasedBooks.includes(bookId);
  };

  const handleOpenOfficialBooklet = async (book: AppBookletItem, shareWithClass = false) => {
    if (!hasBookletAccess(book.id)) {
      toast.info("Este material está disponível na loja ou matrícula do aplicativo.");
      return;
    }

    if (!book.pdfUrl) {
      toast.info("O PDF desta apostila ainda está sendo adicionado. Em breve estará disponível para leitura!");
      return;
    }

    setActiveLocalViewer({
      title: book.title,
      url: book.pdfUrl,
      subtitle: `${effectiveMaterialLabel} · ${book.category}`,
      isOfficialBooklet: true,
      bookletObj: book,
    });
    setShowCenterPdfStage(true);

    if (shareWithClass && isTeacher) {
      const payload: SharedBookletPayload = {
        id: book.id,
        title: book.title,
        category: book.category,
        pdfUrl: book.pdfUrl,
        cover: book.cover,
      };
      setActiveSharedBooklet(payload);
      await updateSharedBooklet(payload);
      toast.success(`Material "${book.title}" aberto em tempo real entre as telas!`);
    }
  };

  const handleCopyLink = () => {
    const roomSlug = currentRoomId || `${activeRoomPrefix}${currentUser.uid.substring(0, 6)}`;
    const inviteLink = `${window.location.origin}/?room=${roomSlug}`;
    navigator.clipboard.writeText(inviteLink);
    toast.success("Link de convite da sala copiado!");
  };

  const buildWhatsAppHref = (studentName: string, rawPhone: string) => {
    const roomSlug = currentRoomId || `${activeRoomPrefix}${currentUser.uid.substring(0, 6)}`;
    const inviteLink = `${window.location.origin}/?room=${roomSlug}`;
    const hostTitle =
      teacherDisplayName ||
      `o Professor ${currentUser.name || "Ronan"}`;
    const textMessage = `Olá, ${studentName}! ${hostTitle} está aguardando você no ${effectiveStudioTitle} para a aula ao vivo.\n\nAcesse pelo link:\n${inviteLink}`;
    const cleanPhone = rawPhone.replace(/\D/g, "");
    const formattedPhone = cleanPhone.length <= 11 ? `55${cleanPhone}` : cleanPhone;
    return `https://wa.me/${formattedPhone}?text=${encodeURIComponent(textMessage)}`;
  };

  const handleSendChatMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newChatMessage.trim()) return;
    const timeString = new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
    setChatMessages((prev) => [
      ...prev,
      {
        sender: currentUser.name,
        text: newChatMessage.trim(),
        time: timeString,
        role: isTeacher ? "teacher" : "student",
      },
    ]);
    setNewChatMessage("");
  };

  const filteredBooklets = imoBooklets.filter(
    (b) =>
      b.title.toLowerCase().includes(materialSearch.toLowerCase()) ||
      b.category.toLowerCase().includes(materialSearch.toLowerCase())
  );

  // Waveform progress percentage
  const audioProgressRatio =
    audioDuration > 0 ? Math.max(0, Math.min(1, audioCurrentTime / audioDuration)) : 0;
  const activeWaveform = activeAudioTrack?.waveformBars || DEFAULT_IDLE_WAVEFORM;

  const effectivePdfViewer = activeLocalViewer
    ? {
        title: activeLocalViewer.title,
        subtitle: activeLocalViewer.subtitle,
        url: activeLocalViewer.url,
        isShared: false,
        pages: undefined as string[] | undefined,
      }
    : activeSharedBooklet
    ? {
        title: activeSharedBooklet.title,
        subtitle: `Compartilhada na aula · ${activeSharedBooklet.category}`,
        url: activeSharedBooklet.pdfUrl || "",
        isShared: true,
        pages: activeSharedBooklet.pages,
      }
    : null;

  const isCenterReaderActive = showCenterPdfStage && !!effectivePdfViewer;

  // Render PDF & IMO Booklets Selector List inside the white dock
  const renderPdfStage = () => {
    return (
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => pdfInputRef.current?.click()}
              className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              Escolher PDF do Aparelho
            </button>

            {effectivePdfViewer && (
              <button
                type="button"
                onClick={() => setShowCenterPdfStage((prev) => !prev)}
                className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                  isCenterReaderActive
                    ? "bg-emerald-50 border-emerald-300 text-emerald-800"
                    : "bg-slate-900 border-slate-900 text-white"
                }`}
              >
                {isCenterReaderActive ? "Visível entre Câmeras" : "Abrir entre Câmeras"}
              </button>
            )}

            {localPdfFiles.length > 0 && (
              <select
                value=""
                onChange={(e) => {
                  const found = localPdfFiles.find((p) => p.id === e.target.value);
                  if (found) {
                    setActiveLocalViewer({
                      title: found.title,
                      url: found.url,
                      subtitle: `PDF do aparelho · ${found.size}`,
                    });
                    setShowCenterPdfStage(true);
                  }
                }}
                className="border border-slate-200 bg-white rounded-lg px-2 py-1 text-[11px] text-slate-700 max-w-[160px]"
              >
                <option value="">Seus PDFs ({localPdfFiles.length})</option>
                {localPdfFiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
            )}
          </div>

          {!devicePdfOnly && (
            <input
              type="text"
              placeholder="Filtrar apostilas..."
              value={materialSearch}
              onChange={(e) => setMaterialSearch(e.target.value)}
              className="border border-slate-200 bg-slate-50 rounded-lg px-2.5 py-1 text-[11px] text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-500 w-36 sm:w-44"
            />
          )}
        </div>

        {/* Local PDFs chips if uploaded */}
        {localPdfFiles.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {localPdfFiles.map((pdf) => {
              const isCurrent = activeLocalViewer?.url === pdf.url;
              return (
                <div
                  key={pdf.id}
                  className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[10.5px] ${
                    isCurrent
                      ? "bg-blue-600 border-blue-600 text-white"
                      : "bg-blue-50 border-blue-200 text-blue-900"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setActiveLocalViewer({
                        title: pdf.title,
                        url: pdf.url,
                        subtitle: `PDF do aparelho · ${pdf.size}`,
                      });
                      setShowCenterPdfStage(true);
                    }}
                    className="font-semibold hover:underline truncate max-w-[140px] cursor-pointer"
                  >
                    {pdf.title}
                  </button>
                  <button
                    type="button"
                    onClick={() => removeLocalPdf(pdf.id)}
                    className={isCurrent ? "text-blue-100 hover:text-white cursor-pointer" : "text-blue-600 hover:text-red-600 cursor-pointer"}
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {/* Official Booklets / Study Materials grid (hidden in devicePdfOnly mode) */}
        {!devicePdfOnly && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-[118px] overflow-y-auto pr-1">
            {filteredBooklets.length === 0 ? (
              <div className="col-span-full rounded-lg border border-dashed border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-500 text-center">
                Nenhum material listado ainda. Clique em <strong>Escolher PDF do Aparelho</strong> acima para exibir seu PDF entre as câmeras.
              </div>
            ) : (
              filteredBooklets.map((book) => {
                const unlocked = hasBookletAccess(book.id);
                const isOpen = activeLocalViewer?.bookletObj?.id === book.id && isCenterReaderActive;
                return (
                  <div
                    key={book.id}
                    className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-left ${
                      isOpen ? "bg-blue-50 border-blue-300" : "bg-slate-50 border-slate-200"
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold text-slate-900 truncate">{book.title}</p>
                      <p className="text-[9.5px] text-slate-500 truncate">{book.category}</p>
                    </div>
                    {unlocked ? (
                      <button
                        type="button"
                        onClick={() => handleOpenOfficialBooklet(book, isTeacher && classStarted)}
                        className={`px-2 py-1 rounded-md text-[10px] font-semibold shrink-0 cursor-pointer ${
                          isOpen
                            ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                            : "bg-blue-600 hover:bg-blue-700 text-white"
                        }`}
                      >
                        {isOpen ? "Aberta" : "Abrir"}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          if (onOpenShop) onOpenShop();
                          else toast.info("Disponível na Loja de Apostilas do aplicativo.");
                        }}
                        className="px-2 py-1 rounded-md bg-white border border-slate-300 text-amber-700 text-[10px] font-semibold shrink-0 flex items-center gap-1 cursor-pointer"
                      >
                        <Lock className="w-2.5 h-2.5" />
                        Loja
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>
    );
  };

  const profStream = isTeacher ? localStream : webrtcRemoteStream;
  const isProfCamActive = isTeacher ? isCamOn && !!localStream : !!webrtcRemoteStream;
  const studStream = isTeacher ? webrtcRemoteStream : localStream;
  const isStudCamActive = isTeacher ? !!webrtcRemoteStream : isCamOn && !!localStream;

  return (
    <div
      ref={studioRootRef}
      id="virtual-studio-root"
      className={
        isStudioFullscreen
          ? "fixed inset-0 z-[100] w-screen h-[100dvh] bg-[#F8FAFC] text-slate-900 rounded-none border-0 overflow-hidden flex flex-col select-none"
          : "w-full bg-[#F8FAFC] text-slate-900 rounded-2xl border border-slate-200 overflow-hidden flex flex-col shadow-xl relative select-none"
      }
    >
      {/* Hidden Global Audio Element + Device Pickers */}
      <audio
        ref={backingAudioRef}
        onTimeUpdate={(e) => setAudioCurrentTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setAudioDuration(e.currentTarget.duration || 0)}
        onEnded={() => setIsPlayingAudio(false)}
        onPlay={() => setIsPlayingAudio(true)}
        onPause={() => setIsPlayingAudio(false)}
      />
      <input
        ref={audioInputRef}
        type="file"
        accept="audio/*,.mp3,.wav,.ogg,.m4a,.aac,.flac"
        multiple
        className="hidden"
        onChange={handleDeviceAudioSelect}
      />
      <input
        ref={pdfInputRef}
        type="file"
        accept="application/pdf,.pdf"
        multiple
        className="hidden"
        onChange={handleDevicePdfSelect}
      />
      <input
        ref={bgImageInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleDeviceBgImageSelect}
      />

      {/* 1. CLEAN MINIMAL TOP CHROME BAR (Like Screenshot) */}
      <header className="bg-white border-b border-slate-200 px-3 sm:px-4 h-10 flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xs sm:text-sm font-bold text-slate-900 whitespace-nowrap">
            {effectiveStudioTitle}
          </span>
          <span className="text-slate-300" aria-hidden="true">
            ·
          </span>
          <span className="text-xs text-slate-500 truncate">
            {isTeacher
              ? teacherRoleLabel || `Professor ${currentUser.name}`
              : `Aluno ${currentUser.name}`}
          </span>
          {classStarted && (
            <>
              <span className="text-slate-300" aria-hidden="true">
                ·
              </span>
              <span className="text-[11px] font-semibold text-emerald-700 whitespace-nowrap">
                Ao vivo
              </span>
            </>
          )}
        </div>

        {/* Right Top Action: Visualizar Layout Switcher */}
        <div className="relative flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setIsSelfViewFloatingOpen((p) => !p)}
            className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              isSelfViewFloatingOpen
                ? "bg-blue-50 text-blue-700 border border-blue-200"
                : "text-slate-600 hover:bg-slate-100"
            }`}
            title="Ativar janela flutuante de retorno"
          >
            Retorno
          </button>

          <button
            type="button"
            onClick={() => (isStudioFullscreen ? exitStudioFullscreen() : enterStudioFullscreen())}
            className={`px-2 py-1 rounded-md text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
              isStudioFullscreen
                ? "bg-slate-900 text-white"
                : "text-slate-600 hover:bg-slate-100"
            }`}
            title={isStudioFullscreen ? "Sair da tela cheia" : "Expandir em tela cheia"}
          >
            {isStudioFullscreen ? (
              <Minimize2 className="w-3.5 h-3.5" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" />
            )}
            <span className="hidden sm:inline">{isStudioFullscreen ? "Minimizar" : "Tela Cheia"}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowViewMenu((p) => !p)}
            className="px-2.5 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Eye className="w-3.5 h-3.5 text-slate-500" />
            <span>Visualizar</span>
          </button>

          {showViewMenu && (
            <div className="absolute right-0 top-9 w-48 bg-white border border-slate-200 rounded-xl shadow-lg p-1.5 z-40 text-left">
              {[
                { id: "split" as const, label: "Lado a Lado (Padrão)" },
                { id: "teacher" as const, label: "Focar no Professor" },
                { id: "student" as const, label: "Focar no Aluno" },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setVideoLayoutMode(opt.id);
                    setShowViewMenu(false);
                  }}
                  className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer flex items-center justify-between ${
                    videoLayoutMode === opt.id
                      ? "bg-blue-50 text-blue-700 font-semibold"
                      : "text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <span>{opt.label}</span>
                  {videoLayoutMode === opt.id && <Check className="w-3.5 h-3.5" />}
                </button>
              ))}
            </div>
          )}
        </div>
      </header>

      {/* 2. MAIN VIDEO CALL STAGE (+ LARGE CENTER READER BETWEEN PROFESSOR & ALUNO WHEN A PDF OR APOSTILA IS OPEN) */}
      <div
        className={`bg-[#EEF2F6] p-2 sm:p-2.5 relative ${
          isStudioFullscreen ? "flex-1 min-h-0 flex flex-col overflow-y-auto md:overflow-hidden" : ""
        }`}
      >
        <div
          className={`grid gap-2.5 items-stretch ${isStudioFullscreen ? "flex-1 min-h-0" : ""} ${
            isCenterReaderActive
              ? "grid-cols-1 md:grid-cols-12"
              : videoLayoutMode === "split"
              ? "grid-cols-1 md:grid-cols-2"
              : "grid-cols-1"
          }`}
        >
          {/* TILE 1: PROFESSOR (LEFT) */}
          {(isCenterReaderActive || videoLayoutMode === "split" || videoLayoutMode === "teacher") && (
            <div
              className={`relative rounded-xl overflow-hidden bg-slate-900 border border-slate-300/70 flex items-center justify-center order-1 ${
                isStudioFullscreen
                  ? isCenterReaderActive
                    ? centerStageExpanded
                      ? "md:col-span-2 h-[150px] sm:h-[180px] md:h-full"
                      : "md:col-span-3 h-[160px] sm:h-[190px] md:h-full"
                    : "h-[190px] sm:h-[240px] md:h-full"
                  : isCenterReaderActive
                  ? centerStageExpanded
                    ? "md:col-span-2 h-[170px] sm:h-[200px] md:h-[480px] lg:h-[520px]"
                    : "md:col-span-3 h-[180px] sm:h-[220px] md:h-[440px] lg:h-[470px]"
                  : "h-[220px] sm:h-[285px] lg:h-[330px]"
              }`}
            >
              {isProfCamActive ? (
                <VideoStreamPlayer
                  stream={profStream}
                  className="w-full h-full object-cover"
                  muted={isTeacher}
                />
              ) : (
                <div className="flex flex-col items-center justify-center text-center space-y-2 p-4">
                  <div className="w-12 h-12 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center text-slate-400">
                    <VideoOff className="w-5 h-5" />
                  </div>
                  <p className="text-xs sm:text-sm font-bold text-white">
                    {isTeacher
                      ? teacherRoleLabel || `Professor ${currentUser.name}`
                      : teacherDisplayName || "Professor Ronan"}
                  </p>
                  {!isCenterReaderActive && (
                    <p className="text-xs text-slate-400">
                      {classStarted ? "Aguardando câmera do professor" : "Clique em Começar Aula na barra inferior"}
                    </p>
                  )}
                </div>
              )}

              <div className="absolute bottom-2.5 left-2.5 bg-black/60 backdrop-blur-sm text-white px-2.5 py-1 rounded-md text-xs font-medium">
                {isTeacher
                  ? `${teacherShortLabel || currentUser.name} (Prof)`
                  : teacherShortLabel || "Prof. Ronan"}
              </div>
            </div>
          )}

          {/* CENTER STAGE: LARGE LEGIBLE PDF / APOSTILA IMO RIGHT BETWEEN PROFESSOR & ALUNO */}
          {isCenterReaderActive && effectivePdfViewer && (
            <div
              className={`order-2 rounded-xl overflow-hidden bg-white border border-slate-300 shadow-lg flex flex-col ${
                isStudioFullscreen
                  ? centerStageExpanded
                    ? "md:col-span-8 h-[360px] sm:h-[420px] md:h-full"
                    : "md:col-span-6 h-[340px] sm:h-[400px] md:h-full"
                  : centerStageExpanded
                  ? "md:col-span-8 h-[420px] sm:h-[480px] lg:h-[520px]"
                  : "md:col-span-6 h-[400px] sm:h-[440px] lg:h-[470px]"
              }`}
            >
              {/* Reader Header */}
              <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
                <div className="min-w-0 text-left flex-1">
                  <p className="text-xs sm:text-sm font-bold text-slate-900 truncate" title={effectivePdfViewer.title}>
                    {effectivePdfViewer.title}
                  </p>
                  <p className="text-[10.5px] text-slate-500 truncate">{effectivePdfViewer.subtitle}</p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => pdfInputRef.current?.click()}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-[11px] font-semibold text-blue-600 cursor-pointer"
                  >
                    Trocar PDF
                  </button>

                  {activeLocalViewer?.isOfficialBooklet && activeLocalViewer.bookletObj && isTeacher && (
                    <button
                      type="button"
                      onClick={() => handleOpenOfficialBooklet(activeLocalViewer.bookletObj!, true)}
                      className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-[11px] font-semibold text-white cursor-pointer"
                    >
                      Sincronizar
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setCenterStageExpanded((p) => !p)}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                      centerStageExpanded
                        ? "bg-slate-900 border-slate-900 text-white"
                        : "bg-white border-slate-200 text-slate-700 hover:bg-slate-100"
                    }`}
                    title={centerStageExpanded ? "Largura padrão" : "Ampliar leitura"}
                  >
                    {centerStageExpanded ? "Padrão" : "Ampliar"}
                  </button>

                  {effectivePdfViewer.url && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedViewerModal({
                            title: effectivePdfViewer.title,
                            url: effectivePdfViewer.url,
                          })
                        }
                        className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 cursor-pointer"
                        title="Abrir em Tela Cheia"
                      >
                        <Maximize2 className="w-3.5 h-3.5" />
                      </button>
                      {!isInternalFlipbookUrl(effectivePdfViewer.url) && (
                        <a
                          href={effectivePdfViewer.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700"
                          title="Abrir em nova guia"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </>
                  )}

                  <button
                    type="button"
                    onClick={async () => {
                      setShowCenterPdfStage(false);
                      if (effectivePdfViewer.isShared && isTeacher) {
                        setActiveSharedBooklet(null);
                        await updateSharedBooklet(null);
                      }
                    }}
                    className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-red-50 text-slate-600 hover:text-red-600 cursor-pointer"
                    title="Fechar leitor entre telas"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Large Clear Document Viewport */}
              <div className="flex-1 bg-white min-h-0">
                {(() => {
                  const internalBook = getInternalFlipbookConfig(effectivePdfViewer.url);
                  if (internalBook) {
                    return (
                      <FlipbookViewer
                        title={internalBook.title}
                        pageUrls={internalBook.pageUrls}
                        embedded
                      />
                    );
                  }
                  if (effectivePdfViewer.url) {
                    return (
                      <iframe
                        title={effectivePdfViewer.title}
                        src={effectivePdfViewer.url}
                        className="w-full h-full border-0 bg-white"
                        allowFullScreen
                      />
                    );
                  }
                  if (effectivePdfViewer.pages && effectivePdfViewer.pages.length > 0) {
                    return (
                      <div className="p-5 text-sm font-mono text-slate-800 whitespace-pre-wrap overflow-y-auto h-full text-left leading-relaxed">
                        {effectivePdfViewer.pages[0]}
                      </div>
                    );
                  }
                  return null;
                })()}
              </div>
            </div>
          )}

          {/* TILE 2: ALUNO (RIGHT) */}
          {(isCenterReaderActive || videoLayoutMode === "split" || videoLayoutMode === "student") && (
            <div
              className={`relative rounded-xl overflow-hidden bg-slate-900 border border-slate-300/70 flex items-center justify-center order-3 ${
                isStudioFullscreen
                  ? isCenterReaderActive
                    ? centerStageExpanded
                      ? "md:col-span-2 h-[150px] sm:h-[180px] md:h-full"
                      : "md:col-span-3 h-[160px] sm:h-[190px] md:h-full"
                    : "h-[190px] sm:h-[240px] md:h-full"
                  : isCenterReaderActive
                  ? centerStageExpanded
                    ? "md:col-span-2 h-[170px] sm:h-[200px] md:h-[480px] lg:h-[520px]"
                    : "md:col-span-3 h-[180px] sm:h-[220px] md:h-[440px] lg:h-[470px]"
                  : "h-[220px] sm:h-[285px] lg:h-[330px]"
              }`}
            >
              {isStudCamActive ? (
                <VideoStreamPlayer
                  stream={studStream}
                  className="w-full h-full object-cover"
                  muted={!isTeacher}
                  mirrored={true}
                />
              ) : (
                <div className="flex flex-col items-center justify-center text-center space-y-2 p-4">
                  <div className="w-12 h-12 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center text-slate-400">
                    <Users className="w-5 h-5" />
                  </div>
                  <p className="text-xs sm:text-sm font-bold text-white">
                    {!isTeacher ? currentUser.name : "Aluno Conectado"}
                  </p>
                  {!isCenterReaderActive && (
                    <p className="text-xs text-slate-400">
                      {classStarted ? "Aguardando câmera do aluno" : "Convidar alunos em Participantes"}
                    </p>
                  )}
                </div>
              )}

              <div className="absolute bottom-2.5 left-2.5 bg-black/60 backdrop-blur-sm text-white px-2.5 py-1 rounded-md text-xs font-medium">
                {!isTeacher ? `${currentUser.name} (Você)` : "Aluno"}
              </div>
            </div>
          )}
        </div>

        {/* Optional Draggable Self-View Monitor */}
        <AnimatePresence>
          {isSelfViewFloatingOpen && classStarted && (
            <motion.div
              drag
              dragMomentum={false}
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="absolute top-4 right-4 z-30 bg-slate-950/95 border border-slate-700 rounded-xl shadow-2xl p-1.5 cursor-move"
              style={{ touchAction: "none" }}
            >
              <div className="flex items-center justify-between gap-2 mb-1 px-1">
                <span className="text-[10px] font-semibold text-white">Retorno</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelfViewMirror((p) => !p);
                    }}
                    className="p-0.5 rounded bg-slate-800 text-slate-300 cursor-pointer"
                    title="Espelhar"
                  >
                    <Sliders className="w-2.5 h-2.5" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setIsSelfViewFloatingOpen(false);
                    }}
                    className="p-0.5 rounded bg-red-600/80 text-white cursor-pointer"
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                </div>
              </div>
              <div className="w-28 aspect-video rounded-lg overflow-hidden bg-black">
                {isCamOn && localStream ? (
                  <VideoStreamPlayer
                    stream={localStream}
                    className="w-full h-full object-cover"
                    muted={true}
                    mirrored={selfViewMirror}
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-slate-500">
                    <VideoOff className="w-4 h-4" />
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* 3. MIDDLE CRISP WHITE TOOL DOCK (SYNC + WAVEFORM AUDIO + METRONOME + INSTRUMENT/PAUTA/PDF) */}
      <div
        className={`bg-white border-t border-slate-200 px-3 py-2.5 text-slate-900 shrink-0 ${
          isStudioFullscreen ? "max-h-[42dvh] overflow-y-auto md:max-h-none md:overflow-visible" : ""
        }`}
      >
        <div className="flex flex-col xl:flex-row items-stretch gap-3">
          {/* ZONE A + B + C: Sync Selector + Audio Player + Metronome */}
          <div className="flex flex-col md:flex-row items-stretch gap-3 xl:w-[54%] shrink-0">
            {/* ZONE A: Aluno / Professor Modo de Sincronização (matching left column of photo) */}
            <div className="flex md:flex-col items-center justify-between md:justify-center gap-1.5 md:w-[104px] shrink-0 md:pr-3 md:border-r border-slate-200">
              <div className="flex md:flex-col gap-1.5 w-full">
                <button
                  type="button"
                  onClick={() => setSyncRoleMode("student")}
                  className={`flex-1 px-2.5 py-1.5 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                    syncRoleMode === "student"
                      ? "bg-emerald-50 border-emerald-300 text-emerald-800"
                      : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>Aluno</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSyncRoleMode("teacher")}
                  className={`flex-1 px-2.5 py-1.5 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                    syncRoleMode === "teacher"
                      ? "bg-blue-50 border-blue-300 text-blue-800"
                      : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  <GraduationCap className="w-3.5 h-3.5" />
                  <span>Professor</span>
                </button>
              </div>
              <span className="text-[10px] text-slate-500 text-center leading-tight hidden md:block">
                Modo de sincronização
              </span>
            </div>

            {/* ZONE B: Device Audio Player with Real Waveform + Volume / Tempo / Tonalidade */}
            <div className="flex-1 min-w-0 flex flex-col justify-between gap-1.5 md:pr-3 md:border-r border-slate-200">
              {/* Top row: Blue Play circle + Track Name + "Selecionar áudio" */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => togglePlayActiveAudio()}
                    className="w-9 h-9 rounded-full bg-blue-600 hover:bg-blue-700 text-white flex items-center justify-center shrink-0 shadow-sm cursor-pointer transition-colors"
                    title={isPlayingAudio ? "Pausar áudio" : "Tocar áudio"}
                  >
                    {isPlayingAudio ? (
                      <Pause className="w-4 h-4 fill-current" />
                    ) : (
                      <Play className="w-4 h-4 fill-current ml-0.5" />
                    )}
                  </button>

                  <div className="min-w-0 text-left">
                    <p className="text-xs font-bold text-slate-900 truncate">
                      {activeAudioTrack ? activeAudioTrack.title : "Escolher áudio do aparelho"}
                    </p>
                    <p className="text-[10.5px] text-slate-500 truncate">
                      {activeAudioTrack
                        ? `${activeAudioTrack.size} · ${
                            deviceAudioTracks.length > 1
                              ? `${deviceAudioTracks.length} faixas`
                              : "Arquivo local"
                          }`
                        : "MP3, WAV, M4A dos seus arquivos"}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {deviceAudioTracks.length > 1 && (
                    <select
                      value={activeAudioId || ""}
                      onChange={(e) => {
                        const next = deviceAudioTracks.find((t) => t.id === e.target.value);
                        if (next) togglePlayActiveAudio(next);
                      }}
                      className="border border-slate-200 bg-slate-50 rounded-lg px-1.5 py-1 text-[10.5px] text-slate-700 max-w-[90px]"
                    >
                      {deviceAudioTracks.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.title}
                        </option>
                      ))}
                    </select>
                  )}

                  <button
                    type="button"
                    onClick={() => audioInputRef.current?.click()}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700 flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <Music className="w-3 h-3 text-blue-600" />
                    <span>Selecionar áudio</span>
                  </button>
                </div>
              </div>

              {/* Waveform Bar Timeline + Time Readout (like photo) */}
              <div className="flex items-center gap-2">
                <div
                  className="flex-1 h-7 flex items-center gap-[2px] cursor-pointer"
                  onClick={(e) => {
                    if (!backingAudioRef.current || !audioDuration) return;
                    const rect = e.currentTarget.getBoundingClientRect();
                    const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                    const nextTime = pct * audioDuration;
                    backingAudioRef.current.currentTime = nextTime;
                    setAudioCurrentTime(nextTime);
                  }}
                  title="Clique na onda sonora para avançar ou voltar"
                >
                  {activeWaveform.map((barHeight, idx) => {
                    const barRatio = idx / activeWaveform.length;
                    const isPlayed = activeAudioTrack && barRatio <= audioProgressRatio;
                    return (
                      <div
                        key={idx}
                        style={{ height: `${Math.max(16, barHeight)}%` }}
                        className={`flex-1 rounded-full transition-colors ${
                          isPlayed ? "bg-blue-600" : "bg-slate-300"
                        }`}
                      />
                    );
                  })}
                </div>

                <span className="text-[10.5px] font-mono tabular-nums text-slate-600 whitespace-nowrap shrink-0">
                  {formatSeconds(audioCurrentTime)} / {formatSeconds(audioDuration)}
                </span>
              </div>

              {/* 3 Sliders: Volume | Tempo | Tonalidade (matching photo) */}
              <div className="grid grid-cols-3 gap-3 pt-0.5">
                <div className="space-y-0.5">
                  <div className="flex items-center justify-between text-[10px] font-semibold text-slate-600">
                    <span>Volume</span>
                    <span className="tabular-nums text-slate-500">{audioVolume}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={audioVolume}
                    onChange={(e) => setAudioVolume(Number(e.target.value))}
                    className="w-full accent-blue-600 h-1 bg-slate-200 rounded-full cursor-pointer"
                  />
                </div>

                <div className="space-y-0.5">
                  <div className="flex items-center justify-between text-[10px] font-semibold text-slate-600">
                    <span>Tempo</span>
                    <span className="tabular-nums text-slate-500">{audioSpeed.toFixed(2)}x</span>
                  </div>
                  <input
                    type="range"
                    min={50}
                    max={150}
                    value={Math.round(audioSpeed * 100)}
                    onChange={(e) => setAudioSpeed(Number(e.target.value) / 100)}
                    className="w-full accent-blue-600 h-1 bg-slate-200 rounded-full cursor-pointer"
                  />
                </div>

                <div className="space-y-0.5">
                  <div className="flex items-center justify-between text-[10px] font-semibold text-slate-600">
                    <span>Tonalidade</span>
                    <span className="tabular-nums text-slate-500">
                      {audioPitchSemitones > 0 ? `+${audioPitchSemitones}` : audioPitchSemitones} st
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-11}
                    max={11}
                    step={1}
                    value={audioPitchSemitones}
                    onChange={(e) => setAudioPitchSemitones(Number(e.target.value))}
                    className="w-full accent-blue-600 h-1 bg-slate-200 rounded-full cursor-pointer"
                  />
                </div>
              </div>
            </div>

            {/* ZONE C: Vertical Metrônomo Tile + Fine Controls Popover + Afinador */}
            {!(hideInstrumentsAndMetronome && hideTuner) && (
              <div className="relative flex md:flex-col items-center justify-between md:justify-center gap-1.5 md:w-[98px] shrink-0 md:pr-3 md:border-r border-slate-200">
                {!hideInstrumentsAndMetronome && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        getAudioContext();
                        setIsPlayingMetronome((p) => !p);
                      }}
                      className={`w-full py-2 px-2 rounded-xl border flex flex-row md:flex-col items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                        isPlayingMetronome
                          ? "bg-blue-600 border-blue-600 text-white shadow-sm"
                          : "bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-800"
                      }`}
                      title="Ligar / desligar metrônomo"
                    >
                      <Clock className="w-4 h-4" />
                      <div className="text-center leading-tight">
                        <span className="block text-[11px] font-bold">Metrônomo</span>
                        <span className="block text-[10px] font-mono tabular-nums opacity-85">
                          {metronomeTimeSig.label} · {tempo}
                        </span>
                      </div>
                    </button>

                    {/* Beat dots + quick BPM/meter settings button */}
                    <div className="flex flex-wrap items-center justify-center gap-1 w-full">
                      {Array.from({ length: Math.min(metronomeTimeSig.beatsPerBar, 7) }, (_, idx) => {
                        const beat = idx + 1;
                        return (
                          <span
                            key={beat}
                            className={`w-1.5 h-1.5 rounded-full transition-colors ${
                              currentBeat === beat
                                ? beat === 1
                                  ? "bg-amber-500"
                                  : "bg-blue-600"
                                : "bg-slate-200"
                            }`}
                          />
                        );
                      })}
                      <button
                        type="button"
                        onClick={() => setShowMetronomePopover((p) => !p)}
                        className="ml-0.5 p-1 rounded border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 cursor-pointer"
                        title="Ajustar compasso, subdivisões, BPM e volume do metrônomo"
                      >
                        <Sliders className="w-3 h-3" />
                      </button>
                    </div>
                  </>
                )}

                {!hideTuner && (
                  <button
                    type="button"
                    onClick={() => setShowTunerModal(true)}
                    className="w-full py-1.5 px-2 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors whitespace-nowrap"
                    title="Abrir afinador cromático e de ouvido"
                  >
                    <Music className="w-3.5 h-3.5" />
                    <span>Afinador</span>
                  </button>
                )}

              {!hideInstrumentsAndMetronome && showMetronomePopover && (
                <div className="absolute bottom-full mb-2 left-0 md:left-auto md:right-0 w-72 sm:w-80 bg-white border border-slate-200 rounded-xl shadow-2xl p-3.5 z-40 space-y-3 text-left max-h-[75vh] overflow-y-auto">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900">
                      Ajustes do Metrônomo ({metronomeTimeSig.label})
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowMetronomePopover(false)}
                      className="text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] font-semibold text-slate-700">
                      <span>Andamento</span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setTempo((t) => Math.max(30, t - 2))}
                          className="p-0.5 rounded border border-slate-200 hover:bg-slate-100 cursor-pointer"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="font-mono tabular-nums w-14 text-center">{tempo} BPM</span>
                        <button
                          type="button"
                          onClick={() => setTempo((t) => Math.min(240, t + 2))}
                          className="p-0.5 rounded border border-slate-200 hover:bg-slate-100 cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                    <input
                      type="range"
                      min={30}
                      max={240}
                      value={tempo}
                      onChange={(e) => setTempo(Number(e.target.value))}
                      className="w-full accent-blue-600 h-1 bg-slate-200 rounded-full cursor-pointer"
                    />
                  </div>

                  {/* Fórmula de Compasso */}
                  <div className="space-y-1.5 border-t border-slate-100 pt-2">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[10px] font-bold uppercase text-slate-600">Compasso</span>
                      <div className="flex gap-0.5 bg-slate-100 p-0.5 rounded-lg">
                        {[
                          { id: "simples" as const, label: "Simp." },
                          { id: "composto" as const, label: "Comp." },
                          { id: "irregular" as const, label: "Ímp." },
                          { id: "personalizado" as const, label: "Outro" },
                        ].map((tab) => (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => setMetronomeMeterTab(tab.id)}
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                              metronomeMeterTab === tab.id
                                ? "bg-blue-600 text-white"
                                : "text-slate-600 hover:text-slate-900"
                            }`}
                          >
                            {tab.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {metronomeMeterTab === "personalizado" ? (
                      <div className="flex items-center gap-1.5 bg-slate-50 p-1.5 rounded-lg border border-slate-200">
                        <input
                          type="number"
                          min={1}
                          max={16}
                          value={customMeterNum}
                          onChange={(e) => {
                            const val = Math.max(1, Math.min(16, Number(e.target.value) || 1));
                            setCustomMeterNum(val);
                            handleSelectStudioMeter(buildCustomTimeSignature(val, customMeterDen));
                          }}
                          className="w-11 px-1.5 py-1 rounded border border-slate-300 text-xs font-mono font-bold text-center text-slate-900"
                        />
                        <span className="text-slate-400 font-bold">/</span>
                        <div className="flex gap-1">
                          {([1, 2, 4, 8, 16] as const).map((den) => (
                            <button
                              key={den}
                              type="button"
                              onClick={() => {
                                setCustomMeterDen(den);
                                handleSelectStudioMeter(buildCustomTimeSignature(customMeterNum, den));
                              }}
                              className={`px-1.5 py-1 rounded text-[10px] font-mono font-bold cursor-pointer ${
                                customMeterDen === den
                                  ? "bg-blue-600 text-white"
                                  : "bg-white border border-slate-200 text-slate-700"
                              }`}
                            >
                              {den}
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-4 gap-1">
                        {(metronomeMeterTab === "simples"
                          ? SIMPLE_TIME_SIGNATURES
                          : metronomeMeterTab === "composto"
                          ? COMPOUND_TIME_SIGNATURES
                          : IRREGULAR_TIME_SIGNATURES
                        ).map((sig) => (
                          <button
                            key={sig.id}
                            type="button"
                            onClick={() => handleSelectStudioMeter(sig)}
                            title={sig.description}
                            className={`py-1 rounded text-[10px] font-mono font-bold cursor-pointer ${
                              metronomeTimeSig.id === sig.id
                                ? "bg-blue-600 text-white"
                                : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                            }`}
                          >
                            {sig.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Subdivisões / Quiálteras */}
                  <div className="space-y-1.5 border-t border-slate-100 pt-2">
                    <div className="flex items-center justify-between text-[10px] font-bold text-slate-600">
                      <span className="uppercase">Subdivisão / Quiáltera</span>
                      <span className="text-blue-600">
                        {SUBDIVISION_OPTIONS.find((s) => s.value === metronomeSubdivision)?.tag}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                      {SUBDIVISION_OPTIONS.map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => {
                            studioAutoCompoundRef.current = false;
                            setMetronomeSubdivision(opt.value);
                          }}
                          className={`py-1 px-1.5 rounded text-[10px] font-bold cursor-pointer truncate ${
                            metronomeSubdivision === opt.value
                              ? "bg-blue-600 text-white"
                              : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 border-t border-slate-100 pt-2">
                    <div>
                      <div className="flex justify-between text-[10px] font-semibold text-slate-600">
                        <span>Tom</span>
                        <span className="tabular-nums">{metronomePitch}</span>
                      </div>
                      <input
                        type="range"
                        min={1}
                        max={10}
                        value={metronomePitch}
                        onChange={(e) => setMetronomePitch(Number(e.target.value))}
                        className="w-full accent-blue-600 h-1 bg-slate-200 rounded-full cursor-pointer"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between text-[10px] font-semibold text-slate-600">
                        <span>Volume</span>
                        <span className="tabular-nums">{metronomeVolume}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={metronomeVolume}
                        onChange={(e) => setMetronomeVolume(Number(e.target.value))}
                        className="w-full accent-blue-600 h-1 bg-slate-200 rounded-full cursor-pointer"
                      />
                    </div>
                  </div>
                </div>
              )}
              </div>
            )}
          </div>

          {/* ZONE D: RIGHT INTERACTIVE INSTRUMENT / PAUTA EM BRANCO / PDF DECK */}
          <div className="flex-1 min-w-0 flex flex-col gap-1.5">
            {/* Compact Deck Switcher Header */}
            <div className={`flex flex-wrap items-center gap-1.5 ${hideInstrumentsAndMetronome ? "justify-end" : "justify-between"}`}>
              {/* Instrument Switch Tabs (Hidden when hideInstrumentsAndMetronome is true) */}
              {!hideInstrumentsAndMetronome && (
                <div className="inline-flex items-center gap-0.5 p-0.5 bg-slate-100 border border-slate-200 rounded-lg overflow-x-auto max-w-full">
                  {INSTRUMENT_TABS.map((inst) => {
                    const isActive =
                      (dockPanel === "instrument" || dockPanel === "split") &&
                      selectedInstrument === inst.id;
                    return (
                      <button
                        key={inst.id}
                        type="button"
                        onClick={() => {
                          setSelectedInstrument(inst.id);
                          if (dockPanel !== "split") setDockPanel("instrument");
                        }}
                        className={`px-2 py-0.5 rounded-md text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                          isActive
                            ? "bg-white text-slate-900 shadow-sm border border-slate-200"
                            : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        {inst.label}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Direct Board Switches: Pauta em Branco | PDF / Apostila | Dividir */}
              {!(hideInstrumentsAndMetronome && hideScore && devicePdfOnly) && (
                <div className="flex items-center gap-1 shrink-0">
                  {!hideScore && (
                    <button
                      type="button"
                      onClick={() => {
                        if (dockPanel === "split" && !hideInstrumentsAndMetronome) setSplitSecondaryMode("score");
                        else setDockPanel("score");
                      }}
                      className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                        dockPanel === "score" ||
                        (dockPanel === "split" && (hideInstrumentsAndMetronome || splitSecondaryMode === "score"))
                          ? "bg-blue-600 text-white border-blue-600"
                          : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      <FileMusic className="w-3 h-3" />
                      <span>Pauta</span>
                    </button>
                  )}

                  {!devicePdfOnly && (
                    <button
                      type="button"
                      onClick={() => {
                        if (dockPanel === "split" && !hideInstrumentsAndMetronome && !hideScore) {
                          setSplitSecondaryMode("pdf");
                        } else {
                          setDockPanel("pdf");
                        }
                      }}
                      className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                        dockPanel === "pdf" ||
                        (hideInstrumentsAndMetronome && hideScore) ||
                        (dockPanel === "split" && (hideInstrumentsAndMetronome || splitSecondaryMode === "pdf"))
                          ? "bg-blue-600 text-white border-blue-600"
                          : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      <FileText className="w-3 h-3" />
                      <span>PDF / Apostila</span>
                    </button>
                  )}

                  {!(hideInstrumentsAndMetronome && hideScore) && (
                    <button
                      type="button"
                      onClick={() =>
                        setDockPanel((p) =>
                          p === "split" ? (hideInstrumentsAndMetronome ? "pdf" : "instrument") : "split"
                        )
                      }
                      className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                        dockPanel === "split"
                          ? "bg-slate-900 text-white border-slate-900"
                          : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
                      }`}
                      title={
                        hideInstrumentsAndMetronome
                          ? "Mostrar Pauta e PDF/Apostila juntos ao mesmo tempo"
                          : "Mostrar Instrumento e Pauta/PDF juntos ao mesmo tempo"
                      }
                    >
                      <Columns2 className="w-3 h-3" />
                      <span className="hidden sm:inline">Dividir</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Deck Content */}
            {!hideInstrumentsAndMetronome && dockPanel === "instrument" && (
              <StudioInstruments
                selectedInstrument={selectedInstrument}
                onSelectInstrument={setSelectedInstrument}
                getAudioContext={getAudioContext}
                pinnedFrets={pinnedFrets}
                onPinnedFretsChange={setPinnedFrets}
                theme="light"
                hideInstrumentTabs={true}
              />
            )}

            {!hideScore && dockPanel === "score" && (
              <ScoreWhiteboard
                scoreState={scoreState}
                onChange={setScoreState}
                getAudioContext={getAudioContext}
                tempo={tempo}
                readOnly={!isTeacher && classStarted}
                compact={true}
                theme="light"
              />
            )}

            {(dockPanel === "pdf" ||
              (hideInstrumentsAndMetronome && dockPanel === "instrument") ||
              (hideScore && dockPanel === "score") ||
              (hideInstrumentsAndMetronome && hideScore)) &&
              renderPdfStage()}

            {dockPanel === "split" && !(hideInstrumentsAndMetronome && hideScore) && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 items-start">
                {hideInstrumentsAndMetronome ? (
                  <>
                    {!hideScore && (
                      <ScoreWhiteboard
                        scoreState={scoreState}
                        onChange={setScoreState}
                        getAudioContext={getAudioContext}
                        tempo={tempo}
                        readOnly={!isTeacher && classStarted}
                        compact={true}
                        theme="light"
                      />
                    )}
                    {renderPdfStage()}
                  </>
                ) : (
                  <>
                    <StudioInstruments
                      selectedInstrument={selectedInstrument}
                      onSelectInstrument={setSelectedInstrument}
                      getAudioContext={getAudioContext}
                      pinnedFrets={pinnedFrets}
                      onPinnedFretsChange={setPinnedFrets}
                      theme="light"
                      hideInstrumentTabs={true}
                    />

                    {!hideScore && splitSecondaryMode === "score" ? (
                      <ScoreWhiteboard
                        scoreState={scoreState}
                        onChange={setScoreState}
                        getAudioContext={getAudioContext}
                        tempo={tempo}
                        readOnly={!isTeacher && classStarted}
                        compact={true}
                        theme="light"
                      />
                    ) : (
                      renderPdfStage()
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 4. BOTTOM DARK NAVY ACTION BAR (Exact Match to Screenshot Toolbar) */}
      <footer className="bg-[#101828] text-slate-200 px-2 sm:px-5 py-2 flex items-center justify-between gap-2 overflow-x-auto shrink-0">
        <div className="flex items-center gap-1 sm:gap-3">
          {/* Som */}
          <button
            type="button"
            onClick={() => {
              setIsMicOn((p) => !p);
              toast.success(isMicOn ? "Microfone mutado" : "Microfone ativado");
            }}
            className={`px-2.5 py-1 rounded-lg flex flex-col items-center justify-center gap-0.5 text-[10.5px] font-medium cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
              isMicOn ? "text-white hover:bg-white/10" : "text-red-400 hover:bg-red-500/10"
            }`}
          >
            {isMicOn ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
            <span>Som</span>
          </button>

          {/* Câmera */}
          <button
            type="button"
            onClick={() => {
              setIsCamOn((p) => !p);
              toast.success(isCamOn ? "Câmera desativada" : "Câmera ativada");
            }}
            className={`px-2.5 py-1 rounded-lg flex flex-col items-center justify-center gap-0.5 text-[10.5px] font-medium cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
              isCamOn ? "text-white hover:bg-white/10" : "text-red-400 hover:bg-red-500/10"
            }`}
          >
            {isCamOn ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
            <span>Câmera</span>
          </button>

          {/* Fundo e Desfoque */}
          <button
            type="button"
            onClick={() => setShowBgModal(true)}
            className={`px-2.5 py-1 rounded-lg flex flex-col items-center justify-center gap-0.5 text-[10.5px] font-medium cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
              bgMode !== "none"
                ? "bg-blue-600 text-white"
                : "text-slate-200 hover:text-white hover:bg-white/10"
            }`}
            title="Colocar imagem de fundo ou desfocar o fundo da câmera"
          >
            <Sparkles className="w-4 h-4" />
            <span>Fundo</span>
          </button>

          {/* Convidar */}
          <button
            type="button"
            onClick={() => {
              if (isTeacher) setShowInviteModal(true);
              else handleCopyLink();
            }}
            className="px-2.5 py-1 rounded-lg flex flex-col items-center justify-center gap-0.5 text-[10.5px] font-medium text-slate-200 hover:text-white hover:bg-white/10 cursor-pointer transition-colors whitespace-nowrap shrink-0"
          >
            <Share2 className="w-4 h-4" />
            <span>Convidar</span>
          </button>

          {/* Participantes */}
          <button
            type="button"
            onClick={() => {
              if (isTeacher) setShowStartModal(true);
              else toast.info(classStarted ? "Você está conectado com o professor." : "Aguardando professor iniciar.");
            }}
            className="px-2.5 py-1 rounded-lg flex flex-col items-center justify-center gap-0.5 text-[10.5px] font-medium text-slate-200 hover:text-white hover:bg-white/10 cursor-pointer transition-colors whitespace-nowrap shrink-0"
          >
            <Users className="w-4 h-4" />
            <span>Participantes</span>
          </button>

          {/* Compartilhar PDF / Apostila */}
          <button
            type="button"
            onClick={() => {
              if (devicePdfOnly) {
                setDockPanel("pdf");
                pdfInputRef.current?.click();
                return;
              }
              setDockPanel((p) => {
                if (hideInstrumentsAndMetronome && hideScore) return "pdf";
                return p === "pdf" ? (hideInstrumentsAndMetronome ? "score" : "instrument") : "pdf";
              });
            }}
            className={`px-2.5 py-1 rounded-lg flex flex-col items-center justify-center gap-0.5 text-[10.5px] font-medium cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
              dockPanel === "pdf" || (hideInstrumentsAndMetronome && hideScore)
                ? "bg-blue-600 text-white"
                : "text-slate-200 hover:text-white hover:bg-white/10"
            }`}
          >
            <BookOpen className="w-4 h-4" />
            <span>{devicePdfOnly ? "PDF" : "PDF / Apostila"}</span>
          </button>

          {/* Pauta em Branco */}
          {!hideScore && (
            <button
              type="button"
              onClick={() =>
                setDockPanel((p) =>
                  p === "score" ? (hideInstrumentsAndMetronome ? "pdf" : "instrument") : "score"
                )
              }
              className={`px-2.5 py-1 rounded-lg flex flex-col items-center justify-center gap-0.5 text-[10.5px] font-medium cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                dockPanel === "score" ? "bg-blue-600 text-white" : "text-slate-200 hover:text-white hover:bg-white/10"
              }`}
            >
              <FileMusic className="w-4 h-4" />
              <span>Pauta</span>
            </button>
          )}

          {/* Chat */}
          <button
            type="button"
            onClick={() => setShowChatPane((p) => !p)}
            className={`px-2.5 py-1 rounded-lg flex flex-col items-center justify-center gap-0.5 text-[10.5px] font-medium cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
              showChatPane ? "bg-blue-600 text-white" : "text-slate-200 hover:text-white hover:bg-white/10"
            }`}
          >
            <MessageSquare className="w-4 h-4" />
            <span>Chat</span>
          </button>

          {/* Gravar */}
          <button
            type="button"
            onClick={() => {
              if (isRecording) {
                setIsRecording(false);
                toast.success("Gravação encerrada.");
              } else {
                setIsRecording(true);
                toast.info("Gravando sessão...");
              }
            }}
            className={`px-2.5 py-1 rounded-lg flex flex-col items-center justify-center gap-0.5 text-[10.5px] font-medium cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
              isRecording ? "text-red-400 bg-red-500/15" : "text-slate-200 hover:text-white hover:bg-white/10"
            }`}
          >
            <Disc className="w-4 h-4" />
            <span className="tabular-nums">{isRecording ? formatSeconds(recordingDuration) : "Gravar"}</span>
          </button>

          {/* Mais / Ajustes */}
          <button
            type="button"
            onClick={() => setShowSettingsModal(true)}
            className="px-2.5 py-1 rounded-lg flex flex-col items-center justify-center gap-0.5 text-[10.5px] font-medium text-slate-200 hover:text-white hover:bg-white/10 cursor-pointer transition-colors whitespace-nowrap shrink-0"
          >
            <Settings className="w-4 h-4" />
            <span>Ajustes</span>
          </button>
        </div>

        {/* Right Primary Call CTA matching screenshot's red "Encerrar aula" slot */}
        <div className="shrink-0 pl-2">
          {isTeacher ? (
            !classStarted ? (
              <button
                type="button"
                onClick={() => setShowStartModal(true)}
                className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
              >
                Começar aula
              </button>
            ) : (
              <button
                type="button"
                onClick={async () => {
                  setClassStarted(false);
                  setIsCamOn(false);
                  setIsPlayingMetronome(false);
                  exitStudioFullscreen();
                  toast.success("Aula encerrada!");
                  try {
                    const roomId = currentRoomId || `${activeRoomPrefix}${currentUser.uid.substring(0, 6)}`;
                    await setDoc(
                      doc(db, activeRoomCollection, roomId),
                      { roomId, teacherUid: currentUser.uid, active: false, endedAt: new Date() },
                      { merge: true }
                    );
                  } catch (err) {
                    console.error("Erro ao finalizar sala:", err);
                  }
                }}
                className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white flex flex-col items-center justify-center gap-0.5 text-[10.5px] font-bold cursor-pointer whitespace-nowrap"
              >
                <X className="w-4 h-4" />
                <span>Encerrar aula</span>
              </button>
            )
          ) : (
            classStarted && (
              <button
                type="button"
                onClick={() => {
                  setClassStarted(false);
                  setIsCamOn(false);
                  setIsPlayingMetronome(false);
                  exitStudioFullscreen();
                  toast.success("Você saiu da transmissão.");
                }}
                className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white flex flex-col items-center justify-center gap-0.5 text-[10.5px] font-bold cursor-pointer whitespace-nowrap"
              >
                <X className="w-4 h-4" />
                <span>Sair da aula</span>
              </button>
            )
          )}
        </div>
      </footer>

      {/* INTEGRATED CHAT SIDE DRAWER */}
      <AnimatePresence>
        {showChatPane && (
          <motion.div
            initial={{ x: 320, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 320, opacity: 0 }}
            className="fixed sm:absolute right-0 top-0 bottom-0 w-80 max-w-full bg-white border-l border-slate-200 flex flex-col justify-between p-4 z-40 shadow-2xl text-slate-900"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <span className="text-xs font-bold uppercase text-slate-900 flex items-center gap-1.5">
                <MessageSquare className="w-4 h-4 text-blue-600" />
                Chat da Aula {effectiveBrandShort}
              </span>
              <button
                type="button"
                onClick={() => setShowChatPane(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto py-4 space-y-3">
              {chatMessages.map((msg, index) => (
                <div key={index} className={`space-y-1 ${msg.role === "system" ? "text-center" : "text-left"}`}>
                  {msg.role !== "system" && (
                    <span className="text-[10px] font-semibold text-slate-500 block">
                      {msg.sender} · {msg.time}
                    </span>
                  )}
                  <div
                    className={`p-2.5 rounded-xl text-xs inline-block max-w-[90%] ${
                      msg.role === "system"
                        ? "bg-slate-100 text-slate-600 text-[11px] px-3"
                        : msg.role === (isTeacher ? "teacher" : "student")
                        ? "bg-blue-600 text-white rounded-tr-none ml-auto block text-right"
                        : "bg-slate-100 text-slate-800 rounded-tl-none"
                    }`}
                  >
                    {msg.text}
                  </div>
                </div>
              ))}
            </div>

            <form onSubmit={handleSendChatMessage} className="flex items-center gap-2 pt-3 border-t border-slate-200">
              <input
                type="text"
                placeholder="Escreva uma mensagem..."
                value={newChatMessage}
                onChange={(e) => setNewChatMessage(e.target.value)}
                className="flex-1 bg-slate-50 border border-slate-200 px-3 py-2 rounded-xl text-xs text-slate-900 focus:outline-none focus:border-blue-500"
              />
              <button
                type="submit"
                className="p-2.5 bg-blue-600 hover:bg-blue-700 rounded-xl text-white cursor-pointer"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* AFINADOR MODAL (LIVE STUDIO) */}
      <AnimatePresence>
        {!hideTuner && showTunerModal && (
          <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-4 overflow-y-auto">
            <div className="bg-zinc-950 border border-zinc-800 rounded-3xl max-w-xl w-full p-4 sm:p-6 space-y-4 shadow-2xl my-auto">
              <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
                <h4 className="text-sm font-black text-white uppercase tracking-wider flex items-center gap-2">
                  <Music className="w-4 h-4 text-emerald-400" />
                  <span>Afinador do Estúdio</span>
                </h4>
                <button
                  type="button"
                  onClick={() => setShowTunerModal(false)}
                  className="text-zinc-400 hover:text-white p-1 rounded-lg cursor-pointer"
                  title="Fechar afinador"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <PracticeToolsPanel compact initialTool="tuner" />
            </div>
          </div>
        )}
      </AnimatePresence>

      {/* INVITE STUDENTS MODAL */}
      <AnimatePresence>
        {showInviteModal && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
            <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-5 space-y-4 text-left shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h4 className="text-sm font-bold text-slate-900">Convidar para a Sala Ao Vivo</h4>
                <button
                  type="button"
                  onClick={() => setShowInviteModal(false)}
                  className="text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  onClick={handleCopyLink}
                  className="flex-1 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5 mr-1.5" />
                  Copiar Link da Sala
                </Button>
              </div>

              <div className="space-y-1.5 max-h-52 overflow-y-auto">
                <p className="text-[11px] font-semibold text-slate-500">Enviar pelo WhatsApp:</p>
                {studentsList.length === 0 ? (
                  <p className="text-xs text-slate-500 py-2">Nenhum aluno matriculado encontrado.</p>
                ) : (
                  studentsList.map((student) => (
                    <div
                      key={student.id}
                      className="flex items-center justify-between gap-2 p-2 rounded-lg bg-slate-50 border border-slate-200"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 truncate">
                          {student.name || student.email}
                        </p>
                        <p className="text-[10.5px] text-slate-500 truncate">{student.email}</p>
                      </div>
                      {student.phone ? (
                        <a
                          href={buildWhatsAppHref(student.name || "Aluno", student.phone)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10.5px] font-semibold shrink-0"
                        >
                          WhatsApp
                        </a>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setShowInviteModal(false);
                            setWhatsappPromptStudent(student);
                            setManualPhoneInput("");
                          }}
                          className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10.5px] font-semibold shrink-0 cursor-pointer"
                        >
                          WhatsApp
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </AnimatePresence>

      {/* CAMERA & AUDIO SETTINGS MODAL */}
      <AnimatePresence>
        {showSettingsModal && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
            <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-5 space-y-4 text-left shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h4 className="text-sm font-bold text-slate-900">Ajustes de Câmera e Áudio</h4>
                <button
                  type="button"
                  onClick={() => setShowSettingsModal(false)}
                  className="text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 block">Câmera</label>
                  <select
                    value={selectedCam}
                    onChange={(e) => setSelectedCam(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 text-xs text-slate-900 rounded-xl p-2.5 focus:outline-none"
                  >
                    {availableCams.map((cam) => (
                      <option key={cam.deviceId} value={cam.deviceId}>
                        {cam.label || "Dispositivo de Captura de Vídeo"}
                      </option>
                    ))}
                    {availableCams.length === 0 && (
                      <option value="">Câmera padrão / modo de áudio visual</option>
                    )}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 block">Qualidade de Áudio</label>
                  <select className="w-full bg-slate-50 border border-slate-200 text-xs text-slate-900 rounded-xl p-2.5 focus:outline-none">
                    <option value="48khz">Estúdio Estéreo (48kHz Opus)</option>
                    <option value="44khz">Música Acústica Padrão (44.1kHz)</option>
                  </select>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <span className="text-xs font-semibold text-slate-700">Retorno Flutuante</span>
                  <button
                    type="button"
                    onClick={() => setIsSelfViewFloatingOpen((p) => !p)}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                      isSelfViewFloatingOpen
                        ? "bg-blue-600 text-white"
                        : "bg-slate-100 text-slate-700"
                    }`}
                  >
                    {isSelfViewFloatingOpen ? "Ativo" : "Desligado"}
                  </button>
                </div>

                <div className="flex items-center justify-between pt-1 border-t border-slate-100">
                  <div>
                    <span className="text-xs font-semibold text-slate-700 block">
                      Fundo Virtual e Desfoque
                    </span>
                    <span className="text-[11px] text-slate-500">
                      {bgMode === "none"
                        ? "Normal (sem efeito)"
                        : bgMode === "blur"
                        ? `Desfoque ativado (${bgBlurRadius} px)`
                        : "Imagem de fundo ativada"}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setShowSettingsModal(false);
                      setShowBgModal(true);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                  >
                    Configurar
                  </button>
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <Button
                  type="button"
                  onClick={() => setShowSettingsModal(false)}
                  className="bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-xl px-4 cursor-pointer"
                >
                  Fechar
                </Button>
              </div>
            </div>
          </div>
        )}
      </AnimatePresence>

      {/* VIRTUAL BACKGROUND & BLUR MODAL */}
      <AnimatePresence>
        {showBgModal && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
            <div className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-5 space-y-4 text-left shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-blue-600" />
                  <h4 className="text-sm font-bold text-slate-900">
                    Imagem de Fundo e Desfoque
                  </h4>
                </div>
                <button
                  type="button"
                  onClick={() => setShowBgModal(false)}
                  className="text-slate-400 hover:text-slate-700 cursor-pointer"
                  title="Fechar"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Preview Strip when camera is active */}
              {classStarted && isCamOn && localStream && (
                <div className="relative rounded-xl overflow-hidden bg-slate-900 aspect-video border border-slate-200">
                  <VideoStreamPlayer
                    stream={localStream}
                    className="w-full h-full object-cover"
                    muted={true}
                    mirrored={selfViewMirror}
                  />
                  {bgEffectStatus === "loading" && (
                    <div className="absolute inset-0 bg-slate-950/60 flex items-center justify-center">
                      <span className="text-xs font-semibold text-white">
                        Preparando efeito da câmera...
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* Mode Selector: Normal | Desfocar | Imagem */}
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setBgMode("none")}
                  className={`p-2.5 rounded-xl border text-center cursor-pointer transition-colors flex flex-col items-center justify-center gap-1 ${
                    bgMode === "none"
                      ? "bg-blue-50 border-blue-600 text-blue-800"
                      : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  <Video className="w-4 h-4" />
                  <span className="text-xs font-bold whitespace-nowrap">Normal</span>
                </button>

                <button
                  type="button"
                  onClick={() => setBgMode("blur")}
                  className={`p-2.5 rounded-xl border text-center cursor-pointer transition-colors flex flex-col items-center justify-center gap-1 ${
                    bgMode === "blur"
                      ? "bg-blue-50 border-blue-600 text-blue-800"
                      : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  <Sparkles className="w-4 h-4" />
                  <span className="text-xs font-bold whitespace-nowrap">Desfocar Fundo</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (!bgImageUrl) {
                      const first = customBgImages[0]?.url || VIRTUAL_BG_PRESETS[0]?.url || null;
                      setBgImageUrl(first);
                    }
                    setBgMode("image");
                  }}
                  className={`p-2.5 rounded-xl border text-center cursor-pointer transition-colors flex flex-col items-center justify-center gap-1 ${
                    bgMode === "image"
                      ? "bg-blue-50 border-blue-600 text-blue-800"
                      : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  <ImageIcon className="w-4 h-4" />
                  <span className="text-xs font-bold whitespace-nowrap">Imagem de Fundo</span>
                </button>
              </div>

              {/* Blur Controls */}
              {bgMode === "blur" && (
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                    <label htmlFor="studio-bg-blur-slider">Intensidade do Desfoque</label>
                    <span className="font-mono tabular-nums text-blue-700">
                      {bgBlurRadius} px
                    </span>
                  </div>
                  <input
                    id="studio-bg-blur-slider"
                    type="range"
                    min={4}
                    max={24}
                    step={1}
                    value={bgBlurRadius}
                    onChange={(e) => setBgBlurRadius(Number(e.target.value))}
                    className="w-full accent-blue-600 h-1.5 bg-slate-200 rounded-full cursor-pointer"
                  />
                  <div className="grid grid-cols-3 gap-1.5">
                    {[
                      { label: "Leve (8 px)", val: 8 },
                      { label: "Médio (14 px)", val: 14 },
                      { label: "Forte (22 px)", val: 22 },
                    ].map((preset) => (
                      <button
                        key={preset.val}
                        type="button"
                        onClick={() => setBgBlurRadius(preset.val)}
                        className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold cursor-pointer border whitespace-nowrap ${
                          bgBlurRadius === preset.val
                            ? "bg-blue-600 border-blue-600 text-white"
                            : "bg-white border-slate-200 text-slate-700 hover:bg-slate-100"
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Image Background Controls */}
              {bgMode === "image" && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-700">
                      Escolha uma imagem ou envie do aparelho
                    </span>
                    <button
                      type="button"
                      onClick={() => bgImageInputRef.current?.click()}
                      className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>Escolher do aparelho</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {customBgImages.map((item) => {
                      const active = bgImageUrl === item.url;
                      return (
                        <div
                          key={item.id}
                          className={`relative rounded-xl overflow-hidden border-2 transition-all group ${
                            active ? "border-blue-600 ring-2 ring-blue-200" : "border-slate-200"
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setBgImageUrl(item.url);
                              setBgMode("image");
                            }}
                            className="w-full block text-left cursor-pointer"
                          >
                            <img
                              src={item.url}
                              alt={item.label}
                              className="w-full h-16 object-cover"
                            />
                            <div className="px-1.5 py-1 bg-white text-[10px] font-semibold text-slate-800 truncate">
                              {item.label}
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveCustomBgImage(item.id, item.url)}
                            className="absolute top-1 right-1 p-1 rounded-md bg-black/65 text-white hover:bg-red-600 cursor-pointer"
                            title="Remover imagem"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                          {active && (
                            <div className="absolute top-1 left-1 w-4 h-4 rounded-full bg-blue-600 text-white flex items-center justify-center">
                              <Check className="w-2.5 h-2.5" />
                            </div>
                          )}
                        </div>
                      );
                    })}

                    {VIRTUAL_BG_PRESETS.map((preset) => {
                      const active = bgImageUrl === preset.url;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => {
                            setBgImageUrl(preset.url);
                            setBgMode("image");
                          }}
                          className={`relative rounded-xl overflow-hidden border-2 text-left cursor-pointer transition-all ${
                            active ? "border-blue-600 ring-2 ring-blue-200" : "border-slate-200 hover:border-slate-300"
                          }`}
                        >
                          <img
                            src={preset.url}
                            alt={preset.label}
                            className="w-full h-16 object-cover"
                          />
                          <div className="px-1.5 py-1 bg-white text-[10px] font-semibold text-slate-800 truncate">
                            {preset.label}
                          </div>
                          {active && (
                            <div className="absolute top-1 left-1 w-4 h-4 rounded-full bg-blue-600 text-white flex items-center justify-center">
                              <Check className="w-2.5 h-2.5" />
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {/* Optional Soft Blur on Custom Background Image */}
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                      <label htmlFor="studio-bg-image-blur-slider">
                        Suavizar / Desfocar Imagem de Fundo
                      </label>
                      <span className="font-mono tabular-nums text-blue-700">
                        {bgImageBlur} px
                      </span>
                    </div>
                    <input
                      id="studio-bg-image-blur-slider"
                      type="range"
                      min={0}
                      max={12}
                      step={1}
                      value={bgImageBlur}
                      onChange={(e) => setBgImageBlur(Number(e.target.value))}
                      className="w-full accent-blue-600 h-1.5 bg-slate-200 rounded-full cursor-pointer"
                    />
                  </div>
                </div>
              )}

              {(!classStarted || !isCamOn) && (
                <p className="text-[11px] text-slate-500 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
                  Sua escolha já fica salva e será aplicada automaticamente assim que você ativar a câmera na aula.
                </p>
              )}

              <div className="flex justify-end pt-1">
                <Button
                  type="button"
                  onClick={() => setShowBgModal(false)}
                  className="bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-xl px-4 cursor-pointer"
                >
                  Concluir
                </Button>
              </div>
            </div>
          </div>
        )}
      </AnimatePresence>

      {/* START CLASS / PARTICIPANTS MODAL */}
      <AnimatePresence>
        {showStartModal && (
          <div className="fixed inset-0 bg-black/65 backdrop-blur-sm flex items-center justify-center z-50 p-4">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto shadow-2xl p-6 space-y-4 text-center text-slate-900"
            >
              <div className="space-y-1">
                <h3 className="text-lg font-bold text-slate-900">Iniciar Aula ao Vivo</h3>
                <p className="text-xs text-slate-500">Selecione o formato e os alunos convidados</p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setClassType("individual")}
                  className={`p-4 rounded-xl border flex flex-col items-center justify-center gap-2 cursor-pointer transition-colors ${
                    classType === "individual"
                      ? "bg-blue-50 border-blue-500 text-blue-900"
                      : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  <User className="w-5 h-5 text-blue-600" />
                  <div>
                    <p className="text-xs font-bold">Aula Individual</p>
                    <p className="text-[11px] text-slate-500">Professor e 1 aluno</p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setClassType("group")}
                  className={`p-4 rounded-xl border flex flex-col items-center justify-center gap-2 cursor-pointer transition-colors ${
                    classType === "group"
                      ? "bg-blue-50 border-blue-500 text-blue-900"
                      : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  <Users className="w-5 h-5 text-blue-600" />
                  <div>
                    <p className="text-xs font-bold">Aula em Grupo</p>
                    <p className="text-[11px] text-slate-500">Até 5 alunos conectados</p>
                  </div>
                </button>
              </div>

              <div className="text-left space-y-2 border-t border-slate-200 pt-3">
                <label className="text-xs font-bold text-slate-700 block">
                  Selecionar Alunos Matriculados
                </label>
                <div className="relative">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Buscar aluno por nome ou e-mail..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-4 py-2 text-xs text-slate-900 focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div className="max-h-36 overflow-y-auto space-y-1.5 p-2 bg-slate-50 rounded-xl border border-slate-200">
                  {isLoadingStudents ? (
                    <p className="text-xs text-slate-500 text-center py-2">Carregando alunos...</p>
                  ) : studentsList.filter(
                      (s) =>
                        (s.name || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
                        (s.email || "").toLowerCase().includes(searchTerm.toLowerCase())
                    ).length === 0 ? (
                    <p className="text-xs text-slate-500 text-center py-2">Nenhum aluno encontrado.</p>
                  ) : (
                    studentsList
                      .filter(
                        (s) =>
                          (s.name || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
                          (s.email || "").toLowerCase().includes(searchTerm.toLowerCase())
                      )
                      .map((student) => {
                        const id = student.uid || student.id;
                        const isSelected = selectedStudents.includes(id);
                        return (
                          <div
                            key={id}
                            onClick={() => {
                              if (isSelected) setSelectedStudents((p) => p.filter((u) => u !== id));
                              else setSelectedStudents((p) => [...p, id]);
                            }}
                            className={`flex items-center justify-between p-2 rounded-lg cursor-pointer ${
                              isSelected
                                ? "bg-blue-50 border border-blue-300"
                                : "bg-white border border-slate-200 hover:bg-slate-50"
                            }`}
                          >
                            <div className="text-left min-w-0">
                              <p className="text-xs font-bold text-slate-900 truncate">
                                {student.name || student.email}
                              </p>
                              <p className="text-[10.5px] text-slate-500 truncate">{student.email}</p>
                            </div>
                            <div
                              className={`w-4 h-4 rounded border flex items-center justify-center ${
                                isSelected ? "bg-blue-600 border-blue-600 text-white" : "border-slate-300"
                              }`}
                            >
                              {isSelected && <Check className="w-3 h-3" />}
                            </div>
                          </div>
                        );
                      })
                  )}
                </div>
              </div>

              <div className="flex items-center justify-center gap-3 pt-2">
                <Button
                  type="button"
                  onClick={() => setShowStartModal(false)}
                  className="bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl px-5 cursor-pointer"
                >
                  Cancelar
                </Button>
                <Button
                  type="button"
                  onClick={async () => {
                    setShowStartModal(false);
                    enterStudioFullscreen();
                    const roomId = `${activeRoomPrefix}${currentUser.uid.substring(0, 6)}`;
                    const invitedIdsAndEmails: string[] = [];
                    selectedStudents.forEach((id) => {
                      invitedIdsAndEmails.push(id);
                      const found = studentsList.find((s) => s.uid === id || s.id === id);
                      if (found?.email) {
                        const clean = found.email.trim().toLowerCase();
                        if (clean && !invitedIdsAndEmails.includes(clean)) {
                          invitedIdsAndEmails.push(clean);
                        }
                      }
                    });
                    try {
                      await setDoc(doc(db, activeRoomCollection, roomId), {
                        roomId,
                        teacherUid: currentUser.uid,
                        teacherName: teacherDisplayName || currentUser.name || "Professor Ronan",
                        active: true,
                        classType,
                        invitedStudents: invitedIdsAndEmails,
                        startedAt: serverTimestamp(),
                      });
                    } catch (e) {
                      console.error("Erro ao iniciar sala no Firestore:", e);
                    }
                    setCurrentRoomId(roomId);
                    setClassStarted(true);
                    setIsCamOn(true);
                    toast.success("Aula ao vivo iniciada em tela cheia!");
                  }}
                  className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl px-6 cursor-pointer"
                >
                  Iniciar Aula
                </Button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* EXPANDED FULLSCREEN PDF / BOOKLET MODAL */}
      <AnimatePresence>
        {expandedViewerModal && (() => {
          const internalBook = getInternalFlipbookConfig(expandedViewerModal.url);
          if (internalBook) {
            return (
              <div className="fixed inset-0 bg-black flex items-center justify-center z-50">
                <FlipbookViewer
                  title={internalBook.title}
                  pageUrls={internalBook.pageUrls}
                  onClose={() => setExpandedViewerModal(null)}
                />
              </div>
            );
          }

          return (
            <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-50 p-4">
              <motion.div
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.96 }}
                className="bg-white border border-slate-200 rounded-2xl overflow-hidden max-w-5xl w-full h-[85vh] flex flex-col shadow-2xl"
              >
                <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3">
                  <h3 className="text-sm font-bold text-slate-900 truncate">{expandedViewerModal.title}</h3>
                  <div className="flex items-center gap-2 shrink-0">
                    <a
                      href={expandedViewerModal.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-slate-700 flex items-center gap-1.5"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Abrir em Nova Guia
                    </a>
                    <button
                      type="button"
                      onClick={() => setExpandedViewerModal(null)}
                      className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-600 hover:text-slate-900 cursor-pointer"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                </div>
                <div className="flex-1 bg-white">
                  <iframe
                    title={expandedViewerModal.title}
                    src={expandedViewerModal.url}
                    className="w-full h-full border-0"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                </div>
              </motion.div>
            </div>
          );
        })()}
      </AnimatePresence>

      {/* INLINE WHATSAPP PHONE INPUT MODAL */}
      <AnimatePresence>
        {whatsappPromptStudent && (
          <div className="fixed inset-0 bg-black/65 backdrop-blur-sm flex items-center justify-center z-50 p-4">
            <div className="bg-white border border-slate-200 rounded-2xl max-w-sm w-full p-5 space-y-4 text-left shadow-2xl">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-slate-900">Enviar Link pelo WhatsApp</h4>
                <button
                  type="button"
                  onClick={() => setWhatsappPromptStudent(null)}
                  className="text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-slate-600">
                Digite o número com DDD de{" "}
                <strong className="text-slate-900">
                  {whatsappPromptStudent.name || whatsappPromptStudent.email}
                </strong>
                :
              </p>
              <input
                type="tel"
                placeholder="Ex: 11999999999"
                value={manualPhoneInput}
                onChange={(e) => setManualPhoneInput(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-sm text-slate-900 focus:outline-none focus:border-emerald-500"
              />
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  onClick={() => setWhatsappPromptStudent(null)}
                  className="bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl cursor-pointer"
                >
                  Cancelar
                </Button>
                {manualPhoneInput.replace(/\D/g, "").length >= 10 && (
                  <a
                    href={buildWhatsAppHref(
                      whatsappPromptStudent.name || whatsappPromptStudent.email || "Aluno",
                      manualPhoneInput
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setWhatsappPromptStudent(null)}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    Abrir WhatsApp
                  </a>
                )}
              </div>
            </div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
