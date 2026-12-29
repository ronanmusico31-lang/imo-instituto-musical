import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { Button } from "./ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { FlipbookViewer } from "./FlipbookViewer";
import { BAIXO_BOOK_COVER_URL, BAIXO_BOOK_PRICE, BAIXO_BOOK_SENTINEL, CORDAS_BOOK_SENTINEL, GUITARRA1_BOOK_SENTINEL, GUITARRA2_BOOK_SENTINEL, GUITARRA3_BOOK_SENTINEL, GUITARRA4_BOOK_SENTINEL, MUSICALIZACAO_BOOK_SENTINEL, TECLADO_BOOK_SENTINEL, TEORIA_BOOK_SENTINEL, UKULELE_BOOK_COVER_URL, UKULELE_BOOK_PRICE, UKULELE_BOOK_SENTINEL, getInternalFlipbookConfig } from "../lib/baixoBook";
import { BookOpen, Video, Radio, LogOut, User, Music, Lock, X, MessageCircle, MessageSquare, Star, CreditCard, Presentation, FileText, Gamepad2, FolderOpen, Sparkles, Youtube, Facebook, Instagram, Globe, Users, CheckCircle, Search, AlertCircle, Calendar, Shield, Trash2, Share2, Copy, Link, QrCode, Download, BarChart2, Eye, ShoppingBag, ExternalLink, Send, Save, GraduationCap, ArrowLeft, ArrowRight, ClipboardCheck, Minimize2, Maximize2, Target, HeartHandshake, Tv, Languages, Ticket, Award } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { auth, db } from "../lib/firebase";
import { onAuthStateChanged } from "firebase/auth";
import { doc, setDoc, updateDoc, deleteDoc, arrayUnion, arrayRemove, collection, query, where, getDocs, getDocsFromServer, onSnapshot } from "firebase/firestore";
import { toast } from "sonner";
import { extractTimestampMillis } from "../lib/userProfileSync";
import { StudentManagement } from "./StudentManagement";
import { BookReleasePanel } from "./BookReleasePanel";
import { ScheduleBoard } from "./ScheduleBoard";
import { TeacherManagement } from "./TeacherManagement";
import { VirtualStudio } from "./VirtualStudio";
import { StudentScheduleBoard } from "./StudentScheduleBoard";
import { AnalyticsPanel } from "./AnalyticsPanel";
import { TeacherStudentChat } from "./TeacherStudentChat";
import { PracticeToolsPanel } from "./PracticeToolsPanel";
import { CifraClubPanel } from "./CifraClubPanel";
import { GborgesWorkspace } from "./GborgesWorkspace";
import { MellodiasWorkspace } from "./MellodiasWorkspace";
import { InsanosWorkspace } from "./InsanosWorkspace";
import { InsanosPendingGate } from "./InsanosPendingGate";
import { GborgesPendingGate } from "./GborgesPendingGate";
import {
  PrivateSchoolChat,
  getExclusiveChatCollection,
  getExclusiveChatRoomId,
} from "./PrivateSchoolChat";
import { AttendanceSheetBoard, type AttendanceStatus, type SchoolClosureEntry } from "./AttendanceSheetBoard";
import { AcademicCalendar } from "./AcademicCalendar";
import { OngImoPortal } from "./OngImoPortal";
import { OngImoAdminPanel } from "./OngImoAdminPanel";
import { TvCastSenderModal } from "./TvCastStudio";
import { EnglishMilenneWorkspace } from "./EnglishMilenneWorkspace";
import { RaffleBoard } from "./RaffleBoard";
import { GAME_STICK_IMAGE_PATH } from "../lib/raffles";
import { isOngOwnerEmail } from "../lib/ongScfvData";
import { getSessionLoginMode, isEnglishAdminEmail, isSystemAdminEmail } from "../lib/adminAccess";
import {
  isGborgesApprovedMember,
  isGborgesOwnerEmail,
  isGborgesUserRecord,
} from "../lib/gborgesAccess";
import {
  ALL_IMO_BOOK_IDS,
  isInsanosApprovedMember,
  isInsanosUserRecord,
} from "../lib/insanosAccess";
import {
  getImoRegisteredBadgeInfo,
  isStudentEnrolled,
  isStudentPayingIMO,
} from "../lib/studentEnrollment";
import { PWAInstallButton, PWAForceUpdateButton } from "./PWAControls";
import { initChatAudioUnlock, playChatNotificationSound } from "../lib/chatNotificationSound";
import {
  getAdminIdentitySets,
  isAdminSender,
  isLegacyAdminStudentMessage,
  resolveChatRoomId,
} from "../lib/chatRooms";
import { getAttachmentSummaryLabel } from "../lib/chatAttachments";

interface ImageWithFallbackProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  src: string;
  alt: string;
  fallbackTitle?: string;
  fallbackIcon?: React.ReactNode;
  fallbackClass?: string;
  className?: string;
}

function getGoogleDriveThumbnail(src: string): string {
  if (!src) return "";
  let processedSrc = src;
  let driveId = null;
  
  if (src.includes("lh3.googleusercontent.com/d/")) {
    const parts = src.split("lh3.googleusercontent.com/d/");
    if (parts[1]) {
      driveId = parts[1].split(/[/?]/)[0];
    }
  } else if (src.includes("drive.google.com/file/d/")) {
    const parts = src.split("drive.google.com/file/d/");
    if (parts[1]) {
      driveId = parts[1].split(/[/?]/)[0];
    }
  } else if (src.includes("id=")) {
    const match = src.match(/id=([^&?]+)/);
    if (match) {
      driveId = match[1];
    }
  }
  
  if (driveId) {
    processedSrc = `https://drive.google.com/thumbnail?id=${driveId}&sz=w1000`;
  }
  return processedSrc;
}

function ImageWithFallback({ 
  src, 
  alt, 
  fallbackTitle, 
  fallbackIcon, 
  fallbackClass = "",
  className = "", 
  ...props 
}: ImageWithFallbackProps) {
  const [error, setError] = useState(false);

  useEffect(() => {
    setError(false);
  }, [src]);

  if (error || !src) {
    return (
      <div className={`w-full h-full flex flex-col items-center justify-center p-4 bg-gradient-to-br from-zinc-800 to-zinc-950 border border-zinc-700/50 text-center relative overflow-hidden select-none ${fallbackClass}`}>
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-zinc-700/20 via-zinc-900/40 to-black/50 pointer-events-none" />
        <div className="text-[#9D00FF]/40 dark:text-[#9D00FF]/30 mb-3 animate-pulse">
          {fallbackIcon || <BookOpen className="h-10 w-10 text-[#9D00FF]" />}
        </div>
        <p className="text-zinc-100 font-extrabold text-xs uppercase tracking-wider line-clamp-3 px-1 relative z-10 font-sans">
          {fallbackTitle || alt}
        </p>
        <span className="absolute bottom-3 text-[9px] uppercase tracking-widest font-black text-[#9D00FF] px-2 py-0.5 rounded-full border border-[#9D00FF]/25 bg-[#9D00FF]/10 z-10 font-sans">
          Método IMO
        </span>
      </div>
    );
  }

  const imgSrc = getGoogleDriveThumbnail(src);

  return (
    <img
      src={imgSrc || undefined}
      alt={alt}
      className={className}
      onError={() => setError(true)}
      referrerPolicy="no-referrer"
      {...props}
    />
  );
}

interface DashboardProps {
  user: { 
    email: string; 
    name: string; 
    uid: string; 
    role?: string; 
    teacher?: string;
    teacherId?: string;
    instrument?: string;
    purchasedBooks?: string[];
    monthlyPaymentStatus?: string;
    [key: string]: any;
  };
  onLogout: () => void;
  onOpenTvMode?: () => void;
}

// Admin access is strictly enforced via isSystemAdminEmail imported from ../lib/adminAccess

export function Dashboard({ user, onLogout, onOpenTvMode }: DashboardProps) {
  const [showLockModal, setShowLockModal] = useState(false);
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [infoModal, setInfoModal] = useState<{ isOpen: boolean; title: string; content: string }>({
    isOpen: false,
    title: "",
    content: ""
  });
  const initialRoleLower = (user.role || "").toLowerCase().trim();
  const initialIsAdmin = initialRoleLower === 'admin' && isSystemAdminEmail(user.email);
  const initialIsTeacher = initialRoleLower === 'teacher';
  const [view, setView] = useState<'home' | 'shop' | 'classroom' | 'other-services' | 'service-maya' | 'service-shows' | 'service-arranjos' | 'service-melodia' | 'service-vs' | 'masterclass' | 'admin-panel' | 'study-schedule' | 'chat' | 'academic-calendar' | 'gborges' | 'mellodias' | 'insanos' | 'ong-imo' | 'english-imo' | 'raffles'>(
    (initialIsTeacher || initialIsAdmin) ? 'admin-panel' : 'home'
  );
  const [adminTab, setAdminTab] = useState<'students' | 'schedule' | 'study-schedule' | 'attendance' | 'academic-calendar' | 'ong-imo-adm' | 'books' | 'teachers' | 'studio' | 'analytics' | 'chat' | 'social'>('students');
  const [classroomTab, setClassroomTab] = useState<'studio-books' | 'practice-tools' | 'cifra-club' | 'study-schedule' | 'academic-calendar' | 'chat'>('studio-books');
  const [studyScheduleStudentId, setStudyScheduleStudentId] = useState<string>("");
  const [studyScheduleSearch, setStudyScheduleSearch] = useState<string>("");
  const [selectedChatStudentId, setSelectedChatStudentId] = useState<string | null>(null);
  const [selectedChatTeacherId, setSelectedChatTeacherId] = useState<string | null>(null);
  const [isStripeLoading, setIsStripeLoading] = useState(false);
  const [melodiaDetail, setMelodiaDetail] = useState<'diferenciais' | 'repertorio' | null>(null);
  const [notes, setNotes] = useState("");
  const [theme, setTheme] = useState<'light' | 'dark'>('dark');
  const [adminUnlockEmail, setAdminUnlockEmail] = useState("");
  const [adminUnlockBookId, setAdminUnlockBookId] = useState("");
  const [isAdminUnlocking, setIsAdminUnlocking] = useState(false);
  const [selectedPdfUrl, setSelectedPdfUrl] = useState<string | null>(null);
  const [usersList, setUsersList] = useState<any[]>([]);
  const [imoClosures, setImoClosures] = useState<Record<string, SchoolClosureEntry>>({});
  const [isFetchUsersLoading, setIsFetchUsersLoading] = useState(false);
  const [usersSearch, setUsersSearch] = useState("");

  // Sharing & QR Code States
  const [showShareModal, setShowShareModal] = useState(false);
  const [shareUrl, setShareUrl] = useState(() => {
    const SCHOOL_PATH = "/instituto-musical-online";
    if (typeof window !== "undefined") {
      const origin = window.location.origin;
      if (origin.includes("localhost") || origin.includes("127.0.0.1")) {
        return `https://ais-pre-7xoidsnze2l5unlzgybhcf-222973396357.us-west1.run.app${SCHOOL_PATH}`;
      }
      return `${origin}${SCHOOL_PATH}`;
    }
    return `https://ais-pre-7xoidsnze2l5unlzgybhcf-222973396357.us-west1.run.app${SCHOOL_PATH}`;
  });

  const downloadQRCode = async (url: string) => {
    try {
      const response = await fetch(url);
      const blob = await response.blob();
      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = blobUrl;
      link.download = "imo-qrcode-compartilhar.png";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(blobUrl);
      toast.success("QR Code baixado com sucesso! 🎵");
    } catch (error) {
      console.error("Erro ao baixar o QR Code:", error);
      window.open(url, "_blank");
    }
  };

  const [receivedRoomId, setReceivedRoomId] = useState<string | null>(() => {
    return sessionStorage.getItem("imo_received_room_id");
  });
  const [isClassLive, setIsClassLive] = useState(false);
  const [liveRoomData, setLiveRoomData] = useState<any>(null);
  const [showStudentStudio, setShowStudentStudio] = useState(false);
  const [isBannerDismissed, setIsBannerDismissed] = useState(false);
  const [isEnglishClassLive, setIsEnglishClassLive] = useState(false);
  const [englishLiveRoomData, setEnglishLiveRoomData] = useState<any>(null);
  const [isEnglishBannerDismissed, setIsEnglishBannerDismissed] = useState(false);
  const [showRadioPlayer, setShowRadioPlayer] = useState(false);
  const [isRadioMinimized, setIsRadioMinimized] = useState(false);
  const [showTvCastModal, setShowTvCastModal] = useState(false);
  const [previewMilenneScreen, setPreviewMilenneScreen] = useState(false);

  const defaultSocialLinks = {
    youtube: "https://www.youtube.com/@IMOInstitutoMusicalOn-Line",
    radio: "https://conanradioweb.web.app/",
    instagram: "https://www.instagram.com/melodiaeternaronan/",
    facebook: "https://www.facebook.com/profile.php?id=61586513970528",
    tiktok: "https://www.tiktok.com/@ronanbarbosadejesus",
    telegram: "",
    website: "https://melodia-eterna-44dc4b.webnode.page/"
  };

  type SocialPlatformKey = keyof typeof defaultSocialLinks;

  const normalizeSocialUrl = (platform: SocialPlatformKey, rawValue: string): string => {
    const trimmed = (rawValue || "").trim();
    if (!trimmed) return "";
    const lower = trimmed.toLowerCase();
    if (lower.startsWith("javascript:") || lower.startsWith("data:") || lower.startsWith("vbscript:")) {
      return "";
    }
    if (/^https?:\/\//i.test(trimmed)) {
      return trimmed.slice(0, 500);
    }
    if (trimmed.startsWith("@")) {
      const handle = trimmed.slice(1).trim();
      if (!handle) return "";
      if (platform === "tiktok") return `https://www.tiktok.com/@${handle}`.slice(0, 500);
      if (platform === "instagram") return `https://www.instagram.com/${handle}/`.slice(0, 500);
      if (platform === "telegram") return `https://t.me/${handle}`.slice(0, 500);
      if (platform === "youtube") return `https://www.youtube.com/@${handle}`.slice(0, 500);
    }
    if (trimmed.includes(".")) {
      return `https://${trimmed}`.slice(0, 500);
    }
    if (platform === "tiktok") return `https://www.tiktok.com/@${trimmed}`.slice(0, 500);
    if (platform === "instagram") return `https://www.instagram.com/${trimmed}/`.slice(0, 500);
    if (platform === "telegram") return `https://t.me/${trimmed}`.slice(0, 500);
    if (platform === "youtube") return `https://www.youtube.com/@${trimmed}`.slice(0, 500);
    return `https://${trimmed}`.slice(0, 500);
  };

  const [socialLinks, setSocialLinks] = useState(defaultSocialLinks);
  const [socialLinksForm, setSocialLinksForm] = useState(defaultSocialLinks);
  const [isSavingSocialLinks, setIsSavingSocialLinks] = useState(false);

  const isEnglishOnlyAdmin = isEnglishAdminEmail(user.email);

  useEffect(() => {
    if (isEnglishOnlyAdmin) return;
    const settingsRef = doc(db, "school_settings", "social_links");
    const unsubscribe = onSnapshot(
      settingsRef,
      (docSnap) => {
        if (docSnap.exists()) {
          const data = docSnap.data() || {};
          const merged = {
            youtube: typeof data.youtube === "string" ? data.youtube : defaultSocialLinks.youtube,
            radio: typeof data.radio === "string" ? data.radio : defaultSocialLinks.radio,
            instagram: typeof data.instagram === "string" ? data.instagram : defaultSocialLinks.instagram,
            facebook: typeof data.facebook === "string" ? data.facebook : defaultSocialLinks.facebook,
            tiktok: typeof data.tiktok === "string" ? data.tiktok : defaultSocialLinks.tiktok,
            telegram: typeof data.telegram === "string" ? data.telegram : defaultSocialLinks.telegram,
            website: typeof data.website === "string" ? data.website : defaultSocialLinks.website
          };
          setSocialLinks(merged);
          setSocialLinksForm(merged);
        }
      },
      (error) => {
        console.warn("Erro ao carregar links sociais da escola:", error);
      }
    );
    return () => unsubscribe();
  }, [isEnglishOnlyAdmin]);

  const handleSaveSocialLinks = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingSocialLinks(true);
    try {
      const payload = {
        youtube: normalizeSocialUrl("youtube", socialLinksForm.youtube),
        radio: normalizeSocialUrl("radio", socialLinksForm.radio),
        instagram: normalizeSocialUrl("instagram", socialLinksForm.instagram),
        facebook: normalizeSocialUrl("facebook", socialLinksForm.facebook),
        tiktok: normalizeSocialUrl("tiktok", socialLinksForm.tiktok),
        telegram: normalizeSocialUrl("telegram", socialLinksForm.telegram),
        website: normalizeSocialUrl("website", socialLinksForm.website),
        updatedAt: new Date().toISOString(),
        updatedBy: (user.email || "admin").slice(0, 200)
      };
      await setDoc(doc(db, "school_settings", "social_links"), payload);
      setSocialLinksForm({
        youtube: payload.youtube,
        radio: payload.radio,
        instagram: payload.instagram,
        facebook: payload.facebook,
        tiktok: payload.tiktok,
        telegram: payload.telegram,
        website: payload.website
      });
      toast.success("Links das redes sociais atualizados com sucesso!");
    } catch (error) {
      console.error("Erro ao salvar links sociais:", error);
      toast.error("Não foi possível salvar os links. Tente novamente.");
    } finally {
      setIsSavingSocialLinks(false);
    }
  };

  // Clear received room ID if the class is finished or inactive
  useEffect(() => {
    if (receivedRoomId && !isClassLive && liveRoomData && liveRoomData.active === false) {
      sessionStorage.removeItem("imo_received_room_id");
      setReceivedRoomId(null);
    }
  }, [isClassLive, liveRoomData, receivedRoomId]);

  useEffect(() => {
    if (isEnglishOnlyAdmin) return;
    const q = collection(db, "live_rooms");
    const unsubscribe = onSnapshot(q, (snapshot) => {
      let live = false;
      let data = null;
      snapshot.forEach(docSnap => {
        const room = docSnap.data();
        if (room.active) {
          const invited = room.invitedStudents || [];
          
          // Strict case-insensitive & trimmed check to see if student is explicitly invited
          const isExplicitlyInvited = invited.some((inv: string) => {
            if (!inv) return false;
            const cleanInv = inv.toLowerCase().trim();
            const cleanUserEmail = (user.email || "").toLowerCase().trim();
            const cleanUserUid = (user.uid || "").toLowerCase().trim();
            return cleanInv === cleanUserEmail || cleanInv === cleanUserUid;
          });
          
          // Check if room was started recently as safety (within 2 hours) to avoid showing stale rooms
          const startedAt = room.startedAt?.toDate ? room.startedAt.toDate() : (room.startedAt ? new Date(room.startedAt) : null);
          const isRecent = startedAt ? (Date.now() - startedAt.getTime() < 2 * 60 * 60 * 1000) : true;

          // The notification is active ONLY if:
          // 1. Student has been explicitly invited by the teacher in this active session
          // 2. AND the room was started recently (safety fallback)
          if (isExplicitlyInvited && isRecent) {
            live = true;
            data = room;
          }
        }
      });
      setIsClassLive(live);
      setLiveRoomData(data);
    }, (error) => {
      console.warn("Erro ao ler salas ativas:", error);
    });
    return () => unsubscribe();
  }, [user, receivedRoomId, isEnglishOnlyAdmin]);

  // Listen for active English live classes (`english_live_rooms`) for invited students
  useEffect(() => {
    const isExclusiveSchoolAccount =
      !isSystemAdminEmail(user.email) &&
      (isGborgesApprovedMember(user) || isInsanosApprovedMember(user));
    if (isEnglishOnlyAdmin || isExclusiveSchoolAccount) return;
    const qEng = query(collection(db, "english_live_rooms"), where("active", "==", true));
    const unsubscribe = onSnapshot(qEng, (snapshot) => {
      let live = false;
      let data: any = null;
      const storedEngRoomId = sessionStorage.getItem("imo_english_received_room_id");
      const cleanUserEmail = (user.email || "").toLowerCase().trim();
      const cleanUserUid = (user.uid || "").toLowerCase().trim();

      snapshot.forEach((docSnap) => {
        const room = docSnap.data();
        if (room.active) {
          const invited = Array.isArray(room.invitedStudents) ? room.invitedStudents : [];
          const isExplicitlyInvited = invited.some((inv: string) => {
            if (!inv) return false;
            const cleanInv = String(inv).toLowerCase().trim();
            return cleanInv === cleanUserEmail || cleanInv === cleanUserUid;
          });
          const isThisRoom = Boolean(storedEngRoomId) && (room.roomId === storedEngRoomId || docSnap.id === storedEngRoomId);
          const startedAt = room.startedAt?.toDate ? room.startedAt.toDate() : (room.startedAt ? new Date(room.startedAt) : null);
          const isRecent = startedAt ? (Date.now() - startedAt.getTime() < 4 * 60 * 60 * 1000) : true;

          if ((isExplicitlyInvited || isThisRoom) && isRecent) {
            live = true;
            data = room;
          }
        }
      });
      setIsEnglishClassLive(live);
      setEnglishLiveRoomData(data);
    }, (error) => {
      console.warn("Erro ao ler salas ao vivo de inglês:", error);
    });
    return () => unsubscribe();
  }, [user, isEnglishOnlyAdmin]);

  // Read URL query parameters for live classrooms and direct chat redirection
  useEffect(() => {
    if (isEnglishOnlyAdmin) return;
    const isExclusiveSchoolAccount =
      !isSystemAdminEmail(user.email) &&
      (isGborgesApprovedMember(user) || isInsanosApprovedMember(user));
    const params = new URLSearchParams(window.location.search);
    const roomParam = params.get('room');
    const viewParam = params.get('view');
    const tabParam = params.get('tab');
    const chatParam = params.get('chat');

    if (viewParam === 'chat' || tabParam === 'chat' || chatParam === 'true' || chatParam === '1') {
      setView('chat');
    }

    if (roomParam) {
      if (roomParam.startsWith('english-aula-') && !isExclusiveSchoolAccount) {
        sessionStorage.setItem("imo_english_received_room_id", roomParam);
        setView('english-imo');
        toast.success("Direcionando você para a Sala Ao Vivo de Inglês!");
        const cleanUrl = window.location.pathname;
        window.history.replaceState({}, document.title, cleanUrl);
        return;
      }

      const currentRole = (user.role || "").toLowerCase().trim();
      if (currentRole === 'student') {
        sessionStorage.setItem("imo_received_room_id", roomParam);
        setReceivedRoomId(roomParam);
        setShowStudentStudio(true);
        toast.success("Direcionando você para o Estúdio Virtual da IMO!");
        // Clear query parameters from URL so refreshes don't auto-open it again
        const cleanUrl = window.location.pathname;
        window.history.replaceState({}, document.title, cleanUrl);
      } else if (currentRole === 'teacher' || currentRole === 'admin' || currentRole === 'secretaria') {
        setView('admin-panel');
        setAdminTab('studio');
        toast.success("Direcionando você para o Estúdio de Transmissão!");
        const cleanUrl = window.location.pathname;
        window.history.replaceState({}, document.title, cleanUrl);
      }
    }
  }, [user, isEnglishOnlyAdmin]);

  const [selectedMasterclass, setSelectedMasterclass] = useState<string | null>(null);
  const [freeContentTab, setFreeContentTab] = useState<'videos' | 'games'>('videos');

  const masterclasses = {
    'musicalizacao': {
      id: 'musicalizacao',
      title: 'Musicalização Infantil',
      description: 'Conheça os detalhes do nosso método focado no desenvolvimento musical das crianças.',
      video: 'https://drive.google.com/file/d/1Zlyr8r0Xd2Baa32xhyY8nzFwx4_lcE3X/preview',
      podcast: 'https://drive.google.com/file/d/1iN9bKe1125qECMYUXJs2EWite2V0lA3i/preview',
      cover: 'https://lh3.googleusercontent.com/d/1fX6XC0NTfu_5UenQYJJR_9QHNyw6DSDX',
      pdf: 'https://drive.google.com/file/d/1fX6XC0NTfu_5UenQYJJR_9QHNyw6DSDX/view?usp=drive_link',
      podcastTitle: 'A Jornada da Aprendizagem',
      buttonText: 'GOSTEI! QUERO ADQUIRIR ESTA APOSTILA'
    },
    'trajetoria': {
      id: 'trajetoria',
      title: 'Minha Trajetória',
      description: 'Conheça a história e os bastidores da jornada musical do Professor Ronan Barbosa.',
      video: 'https://drive.google.com/file/d/14OOst-e5S_pGZU-3HCeebVkyD0WpGhEt/preview',
      podcast: 'https://drive.google.com/file/d/1fVGdgSVrwuLJbMGT3FTdMJELL33gOuv8/preview',
      cover: 'https://lh3.googleusercontent.com/d/1_f3l0DKfYmnHlp4LzlsLBy364HdWGmvs',
      pdf: 'https://drive.google.com/file/d/1p9C_hsOeGoGjLjunNAwahmKMsa2zk_G3/view?usp=drive_link',
      podcastTitle: 'A Vida na Música',
      buttonText: 'QUERO COMEÇAR MINHA JORNADA'
    },
    'melodiaeterna': {
      id: 'melodiaeterna',
      title: 'Grupo Melodia Eterna',
      description: 'Conheça o trabalho de excelência do Grupo Melodia Eterna, especializado em momentos memoráveis.',
      video: 'https://drive.google.com/file/d/12Zev7cEcGq-qHkLfwBV9tc_Gk7vVW43E/preview',
      podcast: 'https://drive.google.com/file/d/1BTkAQxtPamNYdZng4PsJoMSw5JqnzAkL/preview',
      cover: 'https://lh3.googleusercontent.com/d/1V0cgvbiaD2VMBUobx6O24kqxDvwCfCt2',
      pdf: 'https://drive.google.com/file/d/1GqH8WC-xlzxggj6zu8q4DJ7lpuwaFUjn/view?usp=drive_link',
      podcastTitle: 'Música para Sempre',
      buttonText: 'QUERO SABER MAIS SOBRE O GRUPO'
    },
    'teclado': {
      id: 'teclado',
      title: 'Apostila de Teclado',
      description: 'Domine o teclado com nosso método prático e evolutivo, focado em resultados reais.',
      video: 'https://drive.google.com/file/d/1c-GrGk_2l8dG12PtpsVwtglUvmwzJnbx/preview',
      podcast: 'https://drive.google.com/file/d/1PVBGlUUucXjPHFDzPYUQXSlZ9hz31hEf/preview',
      cover: 'https://lh3.googleusercontent.com/d/1ukd0qZYeEsTM0osQfc0yW8ZqNTgzvFiB',
      pdf: 'https://drive.google.com/file/d/1aRxHr90KhNtpNLXYjAxRZVvkWJSMMXaY/view?usp=drive_link',
      ppt: 'https://docs.google.com/presentation/d/1fOl_pSdN4dfOCa1yRdl2qCI3y3ulFhFl/edit?usp=sharing',
      podcastTitle: 'Harmonia nas Teclas',
      buttonText: 'QUERO COMEÇAR NO TECLADO'
    },
    'teoria': {
      id: 'teoria',
      title: 'Teoria Musical',
      description: 'Aprenda a fundamentação necessária para se tornar um músico completo.',
      video: 'https://drive.google.com/file/d/1qSrugv92DCuCf4qfyJX-55S8yk-PONJO/preview',
      podcast: 'https://drive.google.com/file/d/12-fJW-KJPgjlg8WfTx9ZNz06fHYDxHuY/preview',
      cover: 'https://lh3.googleusercontent.com/d/1lBP6D5AdzF4VZZB-6Oerp7qpPIFQljx5',
      pdf: 'https://drive.google.com/file/d/1Cjb1NvSdNWeA1zJcc-7Q3Iso0mitHvaI/view?usp=sharing',
      ppt: 'https://docs.google.com/presentation/d/1Iylwu5dUE-gx2a0kZn5CiNnakRCS4dCU/edit?usp=sharing',
      podcastTitle: 'Teoria na Prática',
      buttonText: 'QUERO DOMINAR A TEORIA'
    },
    'violao': {
      id: 'violao',
      title: 'Violão e Guitarra',
      description: 'Aprenda do zero ao avançado com nosso método focado no domínio das cordas.',
      video: 'https://drive.google.com/file/d/1rrLtEDIg1LET7Puk16YbcLQokWZhYnPk/preview',
      podcast: 'https://drive.google.com/file/d/1NjAokb3WVP-L4hchuPEcOx8r0RPVVeig/preview',
      cover: 'https://lh3.googleusercontent.com/d/1Z9WRSwwr9EnjQN7ES8RMQRVQZlwme3je',
      pdf: 'https://drive.google.com/file/d/1PExhHawLTv2GQVP-aQ1vkvklzCBYqzMC/view?usp=sharing',
      podcastTitle: 'Domínio das Cordas',
      buttonText: 'QUERO TOCAR AGORA'
    },
    'guitarra_master': {
      id: 'guitarra_master',
      title: 'Guitarra Master - Nível 1',
      description: 'Técnicas fundamentais e evolução na guitarra master.',
      video: 'https://drive.google.com/file/d/1ZTUbMRVrd-irGYsjm1F9qYEFQ7EaqFoE/preview',
      podcast: 'https://drive.google.com/file/d/1vr7yErVQKEPgYd-o8qxQIZW584hySjpt/preview',
      cover: 'https://lh3.googleusercontent.com/d/1LP85e3yo_xfZvCM92j0XikgHaV7lZ6-Q',
      pdf: 'https://drive.google.com/file/d/1m584SPK3LomHqlnSOHN_nrLzBn_56J8a/view?usp=sharing',
      podcastTitle: 'Evolução na Guitarra',
      buttonText: 'QUERO SER UM MASTER'
    },
    'guitarra_master_2': {
      id: 'guitarra_master_2',
      title: 'Guitarra Master - Nível 2',
      description: 'Avance nas técnicas e improvisação com o Nível 2 do nosso método Master.',
      video: 'https://drive.google.com/file/d/12_F1w1M5OF0ZoWer54Tly_m9u6wIqERr/preview',
      podcast: 'https://drive.google.com/file/d/1oehVpJwYlcdFUfDC_SnyT5sN5ZbzoIk6/preview',
      cover: 'https://lh3.googleusercontent.com/d/1H2Cf105pi6Gkuya0RdHbMt_hJiXHKgXU',
      pdf: 'https://drive.google.com/file/d/1t6WUOxwA2Ew2G75OcBcS0Hm7tBcxfKy8/view?usp=sharing',
      podcastTitle: 'Técnicas Avançadas',
      buttonText: 'QUERO CONTINUAR MINHA EVOLUÇÃO'
    },
    'guitarra_master_3': {
      id: 'guitarra_master_3',
      title: 'Guitarra Master - Nível 3',
      description: 'Aprofunde seus conhecimentos e técnicas avançadas com o Nível 3 do nosso método Master.',
      video: 'https://drive.google.com/file/d/11NiOb8_b5-JKcd3PpTpaZuU2SHHmpLCQ/preview',
      podcast: 'https://drive.google.com/file/d/1BybvsFUfnLdkQaR_Jqpyo8YBNhZmXUQb/preview',
      cover: 'https://lh3.googleusercontent.com/d/1UxZ69id-aMahOwToVHCNdgtwTpII9e0R',
      pdf: 'https://drive.google.com/file/d/15MdLfCfphVEQ_8TELPQFT6YKU3V7WBbz/view?usp=sharing',
      podcastTitle: 'Domínio Total',
      buttonText: 'QUERO ALCANÇAR O TOQUE MESTRE'
    },
    'guitarra_master_4': {
      id: 'guitarra_master_4',
      title: 'Guitarra Master - Nível 4',
      description: 'Conclua sua jornada master com técnicas avançadas e refinamento artístico no Nível 4.',
      video: 'https://drive.google.com/file/d/1pmuPgCL7kpOsLcuheo0rw0fvu4l-B1xc/preview',
      podcast: 'https://drive.google.com/file/d/1iOW6R1oQNByEGaeC-QB2i6dPvbwldzgN/preview',
      cover: 'https://lh3.googleusercontent.com/d/1DQjCkLvtmdJqebhVmBKKRACHwdg8mmOQ',
      pdf: 'https://drive.google.com/file/d/1kmONDKn2Cg1yE0FNZ1KlNyNd9HMzzsYi/view?usp=sharing',
      podcastTitle: 'Refinamento Artístico',
      buttonText: 'QUERO SER UM GUITARRISTA COMPLETO'
    }
  };

  const userRoleLower = (user.role || "").toLowerCase().trim();
  const isAdmin = userRoleLower === 'admin' && isSystemAdminEmail(user.email);
  const isTeacher = userRoleLower === 'teacher';
  const hasConsoleAccess = isAdmin || isTeacher;
  const isGborgesOwner = isAdmin && isGborgesOwnerEmail(user.email);
  const isOngOwner = isAdmin && isOngOwnerEmail(user.email);
  const sessionMode = getSessionLoginMode(user.email);
  const isInsanosAccount = isInsanosUserRecord(user);
  const isGborgesAccount = isGborgesUserRecord(user);
  const isApprovedInsanosUser =
    !isAdmin && !isTeacher && isInsanosApprovedMember(user);
  const isApprovedGborgesUser =
    !isAdmin && !isTeacher && isGborgesApprovedMember(user);
  const isInsanosLocked =
    !isAdmin &&
    !isTeacher &&
    (isInsanosAccount || sessionMode === "insanos") &&
    user.insanosApprovalStatus !== "approved";
  const isGborgesLocked =
    !isAdmin &&
    !isTeacher &&
    !isInsanosAccount &&
    isGborgesAccount &&
    user.gborgesApprovalStatus !== "approved";
  const exclusiveSchool: "gborges" | "insanos" | null = isApprovedGborgesUser
    ? "gborges"
    : isApprovedInsanosUser
      ? "insanos"
      : null;
  const isExclusiveSchoolStudent = exclusiveSchool !== null;
  const isInsanosChatStudent = exclusiveSchool === "insanos";
  const isGborgesNoChatStudent = exclusiveSchool === "gborges";
  const hasFullBookAccess =
    isAdmin ||
    isTeacher ||
    (isApprovedInsanosUser && user.insanosFullAccess !== false) ||
    (isApprovedGborgesUser && user.gborgesFullAccess !== false);
  const userPurchasedBooks = hasFullBookAccess
    ? [...ALL_IMO_BOOK_IDS]
    : user.purchasedBooks || [];

  useEffect(() => {
    if (!hasConsoleAccess && (view === 'admin-panel' || view === 'gborges' || view === 'mellodias' || view === 'insanos')) {
      setView('home');
    }
    if (!isGborgesOwner && previewMilenneScreen) {
      setPreviewMilenneScreen(false);
    }
    if (isGborgesNoChatStudent && view === 'chat') {
      setView('home');
    }
    if (isGborgesNoChatStudent && classroomTab === 'chat') {
      setClassroomTab('studio-books');
    }
  }, [hasConsoleAccess, isGborgesOwner, previewMilenneScreen, isGborgesNoChatStudent, view, classroomTab]);

  const handleManualUnlock = async () => {
    if (!adminUnlockEmail || !adminUnlockBookId) {
      toast.error("Preencha o e-mail e escolha a apostila.");
      return;
    }

    setIsAdminUnlocking(true);
    try {
      const q = query(collection(db, "users"), where("email", "==", adminUnlockEmail.toLowerCase().trim()));
      const querySnapshot = await getDocs(q);

      if (querySnapshot.empty) {
        toast.error("Usuário não encontrado com este e-mail.");
        setIsAdminUnlocking(false);
        return;
      }

      const studentDoc = querySnapshot.docs[0];
      await updateDoc(doc(db, "users", studentDoc.id), {
        purchasedBooks: arrayUnion(adminUnlockBookId)
      });

      toast.success(`Apostila liberada para ${adminUnlockEmail}!`);
      setAdminUnlockEmail("");
    } catch (err) {
      console.error("Unlock error:", err);
      toast.error("Erro ao liberar apostila.");
    } finally {
      setIsAdminUnlocking(false);
    }
  };

  const sortUsersNewestFirst = useCallback((list: any[]) => {
    return [...list].sort((a, b) => {
      const dateA = extractTimestampMillis(a.createdAt, a.updatedAt);
      const dateB = extractTimestampMillis(b.createdAt, b.updatedAt);
      if (dateA !== dateB) return dateB - dateA;
      return (a.name || "").localeCompare(b.name || "");
    });
  }, []);

  const [authReadyUid, setAuthReadyUid] = useState<string | null>(() => auth.currentUser?.uid || null);

  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, (fbUser) => {
      setAuthReadyUid(fbUser?.uid || null);
    });
    return () => unsubAuth();
  }, []);

  const refreshUsersFromServer = useCallback(
    async (showFeedback = false) => {
      if (!hasConsoleAccess) return;
      if (!auth.currentUser) {
        if (showFeedback) {
          toast.error("Sessão expirada ou desconectada. Faça login novamente para sincronizar.");
        }
        return;
      }
      setIsFetchUsersLoading(true);
      try {
        const usersRef = collection(db, "users");
        let snapshot;
        try {
          snapshot = await getDocsFromServer(usersRef);
        } catch (serverErr: any) {
          if (serverErr?.code === "permission-denied" && auth.currentUser) {
            try {
              await auth.currentUser.getIdToken(true);
              snapshot = await getDocsFromServer(usersRef);
            } catch {
              snapshot = await getDocs(usersRef);
            }
          } else {
            snapshot = await getDocs(usersRef);
          }
        }
        const list: any[] = [];
        snapshot.forEach((docSnap) => {
          list.push({ id: docSnap.id, ...docSnap.data() });
        });
        const sorted = sortUsersNewestFirst(list);
        setUsersList(sorted);
        if (showFeedback) {
          toast.success(`Quadro de alunos sincronizado (${sorted.length} registros).`);
        }
      } catch (err: any) {
        console.warn("Erro ao sincronizar usuários do servidor:", err?.code || err?.message || err);
        if (showFeedback) {
          if (err?.code === "resource-exhausted") {
            toast.error("Limite diário de leituras do banco atingido. Tente novamente amanhã.");
          } else if (typeof navigator !== "undefined" && !navigator.onLine) {
            toast.error("Sem conexão com a internet para atualizar a lista agora.");
          } else {
            toast.error("Não foi possível atualizar a lista do servidor agora.");
          }
        }
      } finally {
        setIsFetchUsersLoading(false);
      }
    },
    [hasConsoleAccess, sortUsersNewestFirst]
  );

  useEffect(() => {
    if (!hasConsoleAccess) return;
    if (!authReadyUid) {
      setIsFetchUsersLoading(false);
      return;
    }

    let cancelled = false;
    let unsubscribe: (() => void) | null = null;
    let retryTimer: number | null = null;
    let retryAttempt = 0;
    let notifiedError = false;
    const usersRef = collection(db, "users");

    const clearRetryTimer = () => {
      if (retryTimer !== null) {
        window.clearTimeout(retryTimer);
        retryTimer = null;
      }
    };

    const loadCachedFallback = async () => {
      try {
        const snap = await getDocs(usersRef);
        if (cancelled) return;
        const list: any[] = [];
        snap.forEach((docSnap) => {
          list.push({ id: docSnap.id, ...docSnap.data() });
        });
        if (list.length > 0) {
          setUsersList(sortUsersNewestFirst(list));
        }
      } catch {
        // Ignore cache fallback errors
      }
    };

    const subscribeUsers = () => {
      if (cancelled || !auth.currentUser) return;
      clearRetryTimer();
      setIsFetchUsersLoading(true);

      unsubscribe = onSnapshot(
        usersRef,
        (snapshot) => {
          if (cancelled) return;
          retryAttempt = 0;
          notifiedError = false;
          const list: any[] = [];
          snapshot.forEach((docSnap) => {
            list.push({ id: docSnap.id, ...docSnap.data() });
          });

          setUsersList(sortUsersNewestFirst(list));
          setIsFetchUsersLoading(false);
        },
        async (error: any) => {
          if (cancelled) return;
          const code = error?.code || "";
          console.warn("Falha temporária ao sincronizar usuários:", code, error?.message || error);

          if (unsubscribe) {
            unsubscribe();
            unsubscribe = null;
          }

          await loadCachedFallback();
          setIsFetchUsersLoading(false);

          if (typeof navigator !== "undefined" && !navigator.onLine) {
            return;
          }

          if (code === "resource-exhausted") {
            if (!notifiedError) {
              notifiedError = true;
              toast.error("Limite diário de leitura do banco atingido. Os dados voltam ao normal amanhã.");
            }
            return;
          }

          if (code === "permission-denied" && auth.currentUser) {
            try {
              await auth.currentUser.getIdToken(true);
            } catch {
              // ignore refresh error
            }
          }

          if (retryAttempt < 4) {
            const delayMs = Math.min(15000, 2500 * Math.pow(2, retryAttempt));
            retryAttempt += 1;
            retryTimer = window.setTimeout(() => {
              subscribeUsers();
            }, delayMs);
          } else if (!notifiedError) {
            notifiedError = true;
            toast.error("Não foi possível sincronizar os usuários agora. Toque em Atualizar quando a internet estabilizar.");
          }
        }
      );
    };

    subscribeUsers();

    const handleVisibilityOrOnline = () => {
      if (document.visibilityState === "visible" && navigator.onLine && auth.currentUser) {
        retryAttempt = 0;
        if (!unsubscribe) {
          subscribeUsers();
        } else {
          void refreshUsersFromServer(false);
        }
      }
    };
    window.addEventListener("online", handleVisibilityOrOnline);
    document.addEventListener("visibilitychange", handleVisibilityOrOnline);

    return () => {
      cancelled = true;
      clearRetryTimer();
      if (unsubscribe) unsubscribe();
      window.removeEventListener("online", handleVisibilityOrOnline);
      document.removeEventListener("visibilitychange", handleVisibilityOrOnline);
    };
  }, [hasConsoleAccess, authReadyUid, sortUsersNewestFirst, refreshUsersFromServer]);

  useEffect(() => {
    if (!hasConsoleAccess || !authReadyUid) return;
    if (view === "admin-panel" && adminTab === "students") {
      void refreshUsersFromServer(false);
    }
  }, [hasConsoleAccess, authReadyUid, view, adminTab, refreshUsersFromServer]);

  useEffect(() => {
    if (!hasConsoleAccess) return;
    const unsubscribe = onSnapshot(
      collection(db, "imo_school_closures"),
      (snapshot) => {
        const map: Record<string, SchoolClosureEntry> = {};
        snapshot.forEach((docSnap) => {
          const data = docSnap.data() as SchoolClosureEntry;
          map[docSnap.id] = {
            id: data.id || docSnap.id,
            dateStr: data.dateStr || docSnap.id,
            reason: data.reason || "Feriado / Escola Fechada",
          };
        });
        setImoClosures(map);
      },
      (error) => {
        console.warn("Erro ao carregar feriados do IMO:", error);
      }
    );
    return () => unsubscribe();
  }, [hasConsoleAccess]);

  const imoAttendanceRows = useMemo(() => {
    const simplifyTeacher = (name: string) =>
      name
        .toLowerCase()
        .replace(/\b(prof\.?|professor|professora)\b/g, "")
        .replace(/\s+/g, " ")
        .trim();

    const myNameSimplified = simplifyTeacher(user.name || "");

    return usersList
      .filter((u) => {
        const role = (u.role || "").toLowerCase();
        if (role === "teacher" || role === "admin" || role === "secretaria") return false;
        if (isInsanosUserRecord(u) || isGborgesUserRecord(u)) return false;
        if (!isStudentEnrolled(u)) return false;
        if (isTeacher && !isAdmin) {
          if (u.teacherId && u.teacherId === user.uid) return true;
          const stTeacher = simplifyTeacher(u.teacher || "Prof. Ronan Barbosa");
          if (!myNameSimplified) return false;
          return (
            stTeacher === myNameSimplified ||
            stTeacher.includes(myNameSimplified) ||
            myNameSimplified.includes(stTeacher)
          );
        }
        return true;
      })
      .map((u) => ({
        id: u.id || u.uid,
        name: u.name || u.email || "Aluno IMO",
        subtitle: [u.instrument, u.modality].filter(Boolean).join(" • "),
        teacher: u.teacher || "Prof. Ronan Barbosa",
        records: (u.attendanceRecord && typeof u.attendanceRecord === "object"
          ? u.attendanceRecord
          : {}) as Record<string, string>,
      }));
  }, [usersList, isTeacher, isAdmin, user.uid, user.name]);

  const imoTeacherFilterOptions = useMemo(() => {
    if (!isAdmin) return undefined;
    const set = new Set<string>();
    imoAttendanceRows.forEach((r) => {
      if (r.teacher) set.add(r.teacher);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [isAdmin, imoAttendanceRows]);

  const studyScheduleStudents = useMemo(() => {
    const simplifyTeacher = (name: string) =>
      name
        .toLowerCase()
        .replace(/\b(prof\.?|professor|professora)\b/g, "")
        .replace(/\s+/g, " ")
        .trim();

    const myNameSimplified = simplifyTeacher(user.name || "");

    return usersList
      .filter((u) => {
        const role = (u.role || "").toLowerCase();
        if (role === "teacher" || role === "admin" || role === "secretaria") return false;
        if (isInsanosUserRecord(u) || isGborgesUserRecord(u)) return false;
        if (!isStudentEnrolled(u)) return false;
        if (isTeacher && !isAdmin) {
          if (u.teacherId && u.teacherId === user.uid) return true;
          const stTeacher = simplifyTeacher(u.teacher || "Prof. Ronan Barbosa");
          if (!myNameSimplified) return false;
          return (
            stTeacher === myNameSimplified ||
            stTeacher.includes(myNameSimplified) ||
            myNameSimplified.includes(stTeacher)
          );
        }
        return true;
      })
      .sort((a, b) => (a.name || "").localeCompare(b.name || ""));
  }, [usersList, isTeacher, isAdmin, user.uid, user.name]);

  const filteredStudyScheduleStudents = useMemo(() => {
    const q = studyScheduleSearch.trim().toLowerCase();
    if (!q) return studyScheduleStudents;
    return studyScheduleStudents.filter((st) => {
      const extraCourses = Array.isArray((st as any).courses) ? (st as any).courses.join(" ") : "";
      return `${st.name || ""} ${st.email || ""} ${st.instrument || ""} ${extraCourses} ${st.teacher || ""}`
        .toLowerCase()
        .includes(q);
    });
  }, [studyScheduleStudents, studyScheduleSearch]);

  const selectedStudyStudent = useMemo(() => {
    const pool = filteredStudyScheduleStudents.length > 0 ? filteredStudyScheduleStudents : studyScheduleStudents;
    if (pool.length === 0) return null;
    const found = pool.find(
      (st) => (st.id || st.uid) === studyScheduleStudentId
    );
    return found || pool[0];
  }, [filteredStudyScheduleStudents, studyScheduleStudents, studyScheduleStudentId]);

  const handleSetImoAttendance = useCallback(
    async (studentId: string, dateStr: string, status: AttendanceStatus | null) => {
      const target = usersList.find((u) => (u.id || u.uid) === studentId);
      const nextRecords = { ...(target?.attendanceRecord || {}) };
      if (status === null) {
        delete nextRecords[dateStr];
      } else {
        nextRecords[dateStr] = status;
      }
      await updateDoc(doc(db, "users", studentId), {
        attendanceRecord: nextRecords,
      });
    },
    [usersList]
  );

  const handleToggleImoClosure = useCallback(
    async (dateStr: string, reason: string | null) => {
      if (reason === null) {
        await deleteDoc(doc(db, "imo_school_closures", dateStr));
      } else {
        await setDoc(doc(db, "imo_school_closures", dateStr), {
          id: dateStr,
          dateStr,
          reason: reason.trim().slice(0, 150) || "Feriado / Escola Fechada",
          updatedAt: new Date().toISOString(),
          updatedBy: (user.email || "admin").slice(0, 200),
        });
      }
    },
    [user.email]
  );

  useEffect(() => {
    const root = window.document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem('theme', theme);
  }, [theme]);

  // Garante que o professor (que não é administrador geral) fique exclusivamente no painel de professor (ou visite a vitrine da ONG IMO)
  useEffect(() => {
    if (isTeacher && !isAdmin && view !== 'admin-panel' && view !== 'ong-imo') {
      setView('admin-panel');
    }
  }, [isTeacher, isAdmin, view]);

  // Real-time IMO Chat Notifications (Sound + Unread Counter Badge)
  const chatReadStorageKey = `imo_chat_read_${user.uid}`;
  const [chatReadState, setChatReadState] = useState<{ global: number; rooms: Record<string, number> }>(() => {
    try {
      const saved = localStorage.getItem(chatReadStorageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        return {
          global: typeof parsed.global === "number" ? parsed.global : 0,
          rooms: parsed.rooms && typeof parsed.rooms === "object" ? parsed.rooms : {},
        };
      }
    } catch {
      // ignore storage errors
    }
    return { global: 0, rooms: {} };
  });

  useEffect(() => {
    try {
      const saved = localStorage.getItem(chatReadStorageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        setChatReadState({
          global: typeof parsed.global === "number" ? parsed.global : 0,
          rooms: parsed.rooms && typeof parsed.rooms === "object" ? parsed.rooms : {},
        });
      } else {
        setChatReadState({ global: 0, rooms: {} });
      }
    } catch {
      setChatReadState({ global: 0, rooms: {} });
    }
  }, [chatReadStorageKey]);

  const persistChatReadState = useCallback(
    (next: { global: number; rooms: Record<string, number> }) => {
      try {
        localStorage.setItem(chatReadStorageKey, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
    },
    [chatReadStorageKey]
  );

  const [activeOpenChatRoomId, setActiveOpenChatRoomId] = useState<string | null>(null);
  const activeOpenChatRoomRef = useRef<string | null>(null);
  const isChatScreenOpen =
    view === 'chat' ||
    (view === 'admin-panel' && adminTab === 'chat') ||
    (view === 'classroom' && classroomTab === 'chat');
  const isChatScreenOpenRef = useRef(isChatScreenOpen);

  useEffect(() => {
    isChatScreenOpenRef.current = isChatScreenOpen;
    if (!isChatScreenOpen) {
      setActiveOpenChatRoomId(null);
      activeOpenChatRoomRef.current = null;
    }
  }, [isChatScreenOpen]);

  useEffect(() => {
    activeOpenChatRoomRef.current = activeOpenChatRoomId;
  }, [activeOpenChatRoomId]);

  const markChatRoomRead = useCallback(
    (roomId: string) => {
      if (!roomId) return;
      const nowMs = Date.now() + 2000;
      setChatReadState((prev) => {
        const currentRoomTs = prev.rooms[roomId] || 0;
        if (Date.now() - currentRoomTs < 400 && currentRoomTs >= Date.now()) return prev;
        const next = {
          global: prev.global,
          rooms: { ...prev.rooms, [roomId]: nowMs },
        };
        persistChatReadState(next);
        return next;
      });
    },
    [persistChatReadState]
  );

  const markAllChatRoomsRead = useCallback(() => {
    const nowMs = Date.now() + 2000;
    setChatReadState((prev) => {
      const next = {
        global: nowMs,
        rooms: prev.rooms,
      };
      persistChatReadState(next);
      return next;
    });
    toast.success("Todas as mensagens marcadas como lidas.");
  }, [persistChatReadState]);

  const [rawPrivateChatDocs, setRawPrivateChatDocs] = useState<Array<{ id: string; arrivalTs: number; data: any }>>([]);
  const [rawAdminStudentChatDocs, setRawAdminStudentChatDocs] = useState<Array<{ id: string; arrivalTs: number; data: any }>>([]);
  const [rawInsanosStudentChatDocs, setRawInsanosStudentChatDocs] = useState<Array<{ id: string; arrivalTs: number; data: any }>>([]);
  const [rawOwnerInsanosChatDocs, setRawOwnerInsanosChatDocs] = useState<Array<{ id: string; arrivalTs: number; data: any }>>([]);
  const [ownerInsanosReadMap, setOwnerInsanosReadMap] = useState<Record<string, number>>(() => {
    try {
      const raw = localStorage.getItem(`imo_insanos_chat_read_${user?.uid || "owner"}`);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    if (!isAdmin || !user?.uid) return;
    const syncMap = () => {
      try {
        const raw = localStorage.getItem(`imo_insanos_chat_read_${user.uid}`);
        setOwnerInsanosReadMap(raw ? JSON.parse(raw) : {});
      } catch {
        setOwnerInsanosReadMap({});
      }
    };
    syncMap();
    window.addEventListener("imo-exclusive-chat-read-sync", syncMap);
    window.addEventListener("storage", syncMap);
    return () => {
      window.removeEventListener("imo-exclusive-chat-read-sync", syncMap);
      window.removeEventListener("storage", syncMap);
    };
  }, [isAdmin, user?.uid, view]);

  const rawChatDocs = useMemo(
    () => [...rawPrivateChatDocs, ...rawAdminStudentChatDocs],
    [rawPrivateChatDocs, rawAdminStudentChatDocs]
  );
  const seenChatIdsRef = useRef<Set<string>>(new Set());
  const isInitialPrivateSnapRef = useRef<boolean>(true);
  const isInitialAdminSnapRef = useRef<boolean>(true);
  const isInitialInsanosStudentSnapRef = useRef<boolean>(true);
  const isInitialOwnerInsanosSnapRef = useRef<boolean>(true);
  const docArrivalTsMapRef = useRef<Map<string, number>>(new Map());
  const viewRef = useRef(view);
  useEffect(() => {
    viewRef.current = view;
  }, [view]);

  const adminIdentity = useMemo(() => getAdminIdentitySets(usersList), [usersList]);

  const { legacyAdminStudentIds, legacyTeacherAllowedStudentIds } = useMemo(() => {
    const legacyAdminSet = new Set<string>();
    const legacyTeacherSet = new Set<string>();
    const byStudent = new Map<string, any[]>();

    rawPrivateChatDocs.forEach(({ data: msg }) => {
      if (!msg || msg.channel || !msg.studentId || msg.studentId === "admin_direct") return;
      if (typeof msg.chatRoomId === "string" && msg.chatRoomId.startsWith("room_teacher_")) return;
      const list = byStudent.get(msg.studentId) || [];
      list.push(msg);
      byStudent.set(msg.studentId, list);
    });

    byStudent.forEach((msgs, sId) => {
      const hasAdmin = msgs.some((m) =>
        isAdminSender(m, adminIdentity.adminIds, adminIdentity.adminEmails)
      );
      const nonAdminTeacherIds = new Set<string>();
      msgs.forEach((m) => {
        if (
          m.senderRole === "teacher" &&
          !isAdminSender(m, adminIdentity.adminIds, adminIdentity.adminEmails) &&
          m.senderId
        ) {
          nonAdminTeacherIds.add(m.senderId);
        }
      });

      if (!hasAdmin && nonAdminTeacherIds.size > 0) {
        if (!isTeacher || isAdmin || nonAdminTeacherIds.has(user.uid)) {
          legacyTeacherSet.add(sId);
        }
      } else {
        legacyAdminSet.add(sId);
      }
    });

    return {
      legacyAdminStudentIds: legacyAdminSet,
      legacyTeacherAllowedStudentIds: legacyTeacherSet,
    };
  }, [rawPrivateChatDocs, adminIdentity, isTeacher, isAdmin, user.uid]);

  const assignedStudentIdsForTeacher = useMemo(() => {
    const set = new Set<string>();
    if (!isTeacher || isAdmin) return set;
    const normalizeName = (n: string) =>
      n
        .toLowerCase()
        .replace(/\b(prof\.?|professor|professora)\b/g, "")
        .replace(/\s+/g, " ")
        .trim();
    const myName = normalizeName(user.name || "");
    usersList.forEach((u) => {
      if (u.role === "teacher" || u.role === "admin") return;
      if (isInsanosUserRecord(u) || isGborgesUserRecord(u)) return;
      const sId = u.id || u.uid;
      if (!sId) return;
      if (u.teacherId && u.teacherId === user.uid) {
        set.add(sId);
        return;
      }
      const sTeacher = normalizeName(u.teacher || "");
      if (
        sTeacher &&
        myName &&
        myName.length >= 3 &&
        (sTeacher === myName || sTeacher.includes(myName) || myName.includes(sTeacher))
      ) {
        set.add(sId);
      }
    });
    return set;
  }, [isTeacher, isAdmin, usersList, user.uid, user.name]);

  const exclusiveStudentIdsSet = useMemo(() => {
    const set = new Set<string>();
    usersList.forEach((u) => {
      if (isInsanosUserRecord(u) || isGborgesUserRecord(u)) {
        if (u.id) set.add(u.id);
        if (u.uid) set.add(u.uid);
      }
    });
    return set;
  }, [usersList]);

  const isChatMessageRelevant = useCallback(
    (msg: any): boolean => {
      if (!msg) return false;
      if (isExclusiveSchoolStudent) return false;
      if (msg.studentId && exclusiveStudentIdsSet.has(msg.studentId)) {
        return false;
      }
      if (!hasConsoleAccess) {
        return msg.studentId === user.uid;
      }
      if (isAdmin) {
        return true;
      }
      // Teacher (non-admin): NEVER receive notifications or unread badges for private Admin <-> Student messages
      if (isLegacyAdminStudentMessage(msg, adminIdentity.adminIds, adminIdentity.adminEmails)) {
        return false;
      }
      const isTeacherDirectRoom =
        msg.studentId === "admin_direct" ||
        (typeof msg.chatRoomId === "string" && msg.chatRoomId.startsWith("room_teacher_"));

      if (!isTeacherDirectRoom) {
        if (!msg.channel && msg.studentId && !legacyTeacherAllowedStudentIds.has(msg.studentId)) {
          return false;
        }
      }

      const myEmail = (user.email || "").toLowerCase().trim();
      const myName = (user.name || "").toLowerCase().trim();
      const msgTeacherEmail = (msg.teacherEmail || "").toLowerCase().trim();
      const msgTeacherName = (msg.teacherName || "").toLowerCase().trim();
      if (msg.teacherId === user.uid) return true;
      if (myEmail && msgTeacherEmail && msgTeacherEmail === myEmail) return true;
      if (msg.studentId && assignedStudentIdsForTeacher.has(msg.studentId)) return true;
      if (msg.chatRoomId === `room_teacher_${user.uid}`) return true;
      if (myEmail && msg.chatRoomId === `room_teacher_pre_teacher_${myEmail}`) return true;
      if (myEmail.includes("ronan") && msg.chatRoomId === "room_teacher_prof_ronan_barbosa") return true;
      if (myName && msgTeacherName && (msgTeacherName.includes(myName) || myName.includes(msgTeacherName))) return true;
      return false;
    },
    [
      hasConsoleAccess,
      isAdmin,
      isExclusiveSchoolStudent,
      exclusiveStudentIdsSet,
      adminIdentity,
      legacyTeacherAllowedStudentIds,
      user.uid,
      user.email,
      user.name,
      assignedStudentIdsForTeacher,
    ]
  );

  const isChatMessageRelevantRef = useRef(isChatMessageRelevant);
  useEffect(() => {
    isChatMessageRelevantRef.current = isChatMessageRelevant;
  }, [isChatMessageRelevant]);

  const adminIdentityRef = useRef(adminIdentity);
  useEffect(() => {
    adminIdentityRef.current = adminIdentity;
  }, [adminIdentity]);

  const legacyAdminStudentIdsRef = useRef(legacyAdminStudentIds);
  useEffect(() => {
    legacyAdminStudentIdsRef.current = legacyAdminStudentIds;
  }, [legacyAdminStudentIds]);

  useEffect(() => {
    initChatAudioUnlock();
  }, []);

  useEffect(() => {
    if (!user?.uid || isEnglishOnlyAdmin) return;

    seenChatIdsRef.current = new Set();
    isInitialPrivateSnapRef.current = true;
    isInitialAdminSnapRef.current = true;
    isInitialInsanosStudentSnapRef.current = true;
    isInitialOwnerInsanosSnapRef.current = true;

    // 1a. Gborges students are managed manually without in-app chat
    if (isGborgesNoChatStudent) {
      setRawPrivateChatDocs([]);
      setRawAdminStudentChatDocs([]);
      setRawInsanosStudentChatDocs([]);
      setRawOwnerInsanosChatDocs([]);
      return;
    }

    // 1b. Insanos MC students use exclusively the Insanos MC chat (separated from IMO)
    if (isInsanosChatStudent) {
      setRawPrivateChatDocs([]);
      setRawAdminStudentChatDocs([]);
      setRawOwnerInsanosChatDocs([]);

      const colName = getExclusiveChatCollection("insanos");
      const qInsanos = query(
        collection(db, colName),
        where("studentUid", "==", user.uid)
      );

      const unsubInsanos = onSnapshot(
        qInsanos,
        (snapshot) => {
          const nowMs = Date.now();
          const docsList: Array<{ id: string; arrivalTs: number; data: any }> = [];

          snapshot.forEach((docSnap) => {
            const mapKey = `ex_insanos_${docSnap.id}`;
            if (!docArrivalTsMapRef.current.has(mapKey)) {
              docArrivalTsMapRef.current.set(
                mapKey,
                isInitialInsanosStudentSnapRef.current ? 0 : nowMs
              );
            }
            const arrivalTs = docArrivalTsMapRef.current.get(mapKey) || 0;
            if (isInitialInsanosStudentSnapRef.current) {
              seenChatIdsRef.current.add(mapKey);
            }
            docsList.push({ id: docSnap.id, arrivalTs, data: docSnap.data() });
          });

          if (isInitialInsanosStudentSnapRef.current) {
            isInitialInsanosStudentSnapRef.current = false;
          } else {
            snapshot.docChanges().forEach((change) => {
              const mapKey = `ex_insanos_${change.doc.id}`;
              if (change.type === "added" && !seenChatIdsRef.current.has(mapKey)) {
                seenChatIdsRef.current.add(mapKey);
                const msg = change.doc.data();
                if (!msg || msg.senderId === user.uid) return;
                playChatNotificationSound();
                const roomId = getExclusiveChatRoomId("insanos", user.uid);
                const viewingSameRoom =
                  isChatScreenOpenRef.current &&
                  activeOpenChatRoomRef.current === roomId;
                if (!viewingSameRoom) {
                  const previewText = (msg.text || "").trim() || getAttachmentSummaryLabel(msg.attachment);
                  toast.info(
                    previewText
                      ? `💬 Prof. Ronan (Insanos MC): ${previewText.slice(0, 60)}${previewText.length > 60 ? "..." : ""}`
                      : "💬 Nova mensagem do Prof. Ronan no Bate-Papo Insanos MC"
                  );
                }
              }
            });
          }

          setRawInsanosStudentChatDocs(docsList);
        },
        (error) => {
          console.warn("Erro ao monitorar bate-papo Insanos MC:", error);
        }
      );

      return () => {
        unsubInsanos();
      };
    }

    setRawInsanosStudentChatDocs([]);

    // 2. IMO Users / Console (Teachers & Admins)
    const chatsCol = collection(db, "private_chats");
    const qPrivate = hasConsoleAccess
      ? chatsCol
      : query(chatsCol, where("studentId", "==", user.uid));

    const handleNewDocNotification = (docId: string, msg: any) => {
      if (!msg || msg.senderId === user.uid) return;
      if (!isChatMessageRelevantRef.current(msg)) return;

      playChatNotificationSound();

      const roomId = resolveChatRoomId(
        msg,
        adminIdentityRef.current.adminIds,
        adminIdentityRef.current.adminEmails,
        legacyAdminStudentIdsRef.current
      );
      const viewingSameRoom =
        isChatScreenOpenRef.current && activeOpenChatRoomRef.current === roomId;

      if (!viewingSameRoom) {
        const senderLabel = msg.senderName || "Bate-Papo IMO";
        const previewText = (msg.text || "").trim() || getAttachmentSummaryLabel(msg.attachment);
        toast.info(
          previewText
            ? `💬 ${senderLabel}: ${previewText.slice(0, 60)}${previewText.length > 60 ? "..." : ""}`
            : `💬 Nova mensagem de ${senderLabel} no Bate-Papo IMO`
        );
      }
    };

    const unsubPrivate = onSnapshot(
      qPrivate,
      (snapshot) => {
        const nowMs = Date.now();
        const docsList: Array<{ id: string; arrivalTs: number; data: any }> = [];

        snapshot.forEach((docSnap) => {
          const mapKey = `p_${docSnap.id}`;
          if (!docArrivalTsMapRef.current.has(mapKey)) {
            docArrivalTsMapRef.current.set(mapKey, isInitialPrivateSnapRef.current ? 0 : nowMs);
          }
          const arrivalTs = docArrivalTsMapRef.current.get(mapKey) || 0;
          if (isInitialPrivateSnapRef.current) {
            seenChatIdsRef.current.add(mapKey);
          }
          docsList.push({ id: docSnap.id, arrivalTs, data: docSnap.data() });
        });

        if (isInitialPrivateSnapRef.current) {
          isInitialPrivateSnapRef.current = false;
        } else {
          snapshot.docChanges().forEach((change) => {
            const mapKey = `p_${change.doc.id}`;
            if (change.type === "added" && !seenChatIdsRef.current.has(mapKey)) {
              seenChatIdsRef.current.add(mapKey);
              handleNewDocNotification(change.doc.id, change.doc.data());
            }
          });
        }

        setRawPrivateChatDocs(docsList);
      },
      (error) => {
        console.warn("Erro ao monitorar notificações do bate-papo:", error);
      }
    );

    // Only Admins and IMO Students themselves subscribe to private admin_student_chats (Teachers never subscribe)
    let unsubAdminChats: (() => void) | null = null;
    if (isAdmin || !hasConsoleAccess) {
      const adminChatsCol = collection(db, "admin_student_chats");
      const qAdminChats = isAdmin
        ? adminChatsCol
        : query(adminChatsCol, where("studentId", "==", user.uid));

      unsubAdminChats = onSnapshot(
        qAdminChats,
        (snapshot) => {
          const nowMs = Date.now();
          const docsList: Array<{ id: string; arrivalTs: number; data: any }> = [];

          snapshot.forEach((docSnap) => {
            const mapKey = `a_${docSnap.id}`;
            if (!docArrivalTsMapRef.current.has(mapKey)) {
              docArrivalTsMapRef.current.set(mapKey, isInitialAdminSnapRef.current ? 0 : nowMs);
            }
            const arrivalTs = docArrivalTsMapRef.current.get(mapKey) || 0;
            if (isInitialAdminSnapRef.current) {
              seenChatIdsRef.current.add(mapKey);
            }
            docsList.push({ id: docSnap.id, arrivalTs, data: docSnap.data() });
          });

          if (isInitialAdminSnapRef.current) {
            isInitialAdminSnapRef.current = false;
          } else {
            snapshot.docChanges().forEach((change) => {
              const mapKey = `a_${change.doc.id}`;
              if (change.type === "added" && !seenChatIdsRef.current.has(mapKey)) {
                seenChatIdsRef.current.add(mapKey);
                handleNewDocNotification(change.doc.id, change.doc.data());
              }
            });
          }

          setRawAdminStudentChatDocs(docsList);
        },
        (error) => {
          console.warn("Erro ao monitorar notificações particulares ADM-Aluno:", error);
        }
      );
    } else {
      setRawAdminStudentChatDocs([]);
    }

    // 3. IMO Admins: background listener for Insanos MC / Lokas MC chat
    let unsubOwnerInsanos: (() => void) | null = null;
    if (isAdmin) {
      unsubOwnerInsanos = onSnapshot(
        collection(db, "insanos_chats"),
        (snapshot) => {
          const nowMs = Date.now();
          const docsList: Array<{ id: string; arrivalTs: number; data: any }> = [];
          snapshot.forEach((docSnap) => {
            const mapKey = `oi_${docSnap.id}`;
            if (!docArrivalTsMapRef.current.has(mapKey)) {
              docArrivalTsMapRef.current.set(
                mapKey,
                isInitialOwnerInsanosSnapRef.current ? 0 : nowMs
              );
            }
            const arrivalTs = docArrivalTsMapRef.current.get(mapKey) || 0;
            if (isInitialOwnerInsanosSnapRef.current) {
              seenChatIdsRef.current.add(mapKey);
            }
            docsList.push({ id: docSnap.id, arrivalTs, data: docSnap.data() });
          });
          if (isInitialOwnerInsanosSnapRef.current) {
            isInitialOwnerInsanosSnapRef.current = false;
          } else {
            snapshot.docChanges().forEach((change) => {
              const mapKey = `oi_${change.doc.id}`;
              if (change.type === "added" && !seenChatIdsRef.current.has(mapKey)) {
                seenChatIdsRef.current.add(mapKey);
                const msg = change.doc.data();
                if (!msg || msg.senderId === user.uid) return;
                playChatNotificationSound();
                if (viewRef.current !== "insanos") {
                  const preview = (msg.text || "").trim() || getAttachmentSummaryLabel(msg.attachment);
                  toast.info(
                    preview
                      ? `💬 [Insanos MC] ${msg.senderName || "Membro"}: ${preview.slice(0, 60)}${preview.length > 60 ? "..." : ""}`
                      : `💬 Nova mensagem de ${msg.senderName || "Membro"} no Bate-Papo Insanos MC`
                  );
                }
              }
            });
          }
          setRawOwnerInsanosChatDocs(docsList);
        },
        (error) => {
          console.warn("Erro ao monitorar chat Insanos MC:", error);
        }
      );
    } else {
      setRawOwnerInsanosChatDocs([]);
    }

    return () => {
      unsubPrivate();
      unsubAdminChats?.();
      unsubOwnerInsanos?.();
    };
  }, [user?.uid, isEnglishOnlyAdmin, hasConsoleAccess, isAdmin, isGborgesNoChatStudent, isInsanosChatStudent, isGborgesOwner]);

  const { unreadByRoom, unreadChatCount } = useMemo(() => {
    const byRoom: Record<string, number> = {};
    let total = 0;

    rawChatDocs.forEach(({ arrivalTs, data: msg }) => {
      if (!msg || msg.senderId === user.uid) return;
      if (!isChatMessageRelevant(msg)) return;

      const roomId = resolveChatRoomId(
        msg,
        adminIdentity.adminIds,
        adminIdentity.adminEmails,
        legacyAdminStudentIds
      );

      if (isChatScreenOpen && activeOpenChatRoomId === roomId) {
        return;
      }

      const ts = msg.createdAt;
      let msgTimeMs = 0;
      if (ts?.seconds) msgTimeMs = ts.seconds * 1000;
      else if (ts?.toMillis) msgTimeMs = ts.toMillis();
      else if (ts) {
        const parsed = new Date(ts).getTime();
        msgTimeMs = Number.isFinite(parsed) ? parsed : arrivalTs;
      } else {
        msgTimeMs = arrivalTs;
      }

      const lastReadForRoom = Math.max(chatReadState.global || 0, chatReadState.rooms[roomId] || 0);
      if (msgTimeMs > lastReadForRoom) {
        byRoom[roomId] = (byRoom[roomId] || 0) + 1;
        total += 1;
      }
    });

    return { unreadByRoom: byRoom, unreadChatCount: total };
  }, [rawChatDocs, user.uid, isChatMessageRelevant, chatReadState, isChatScreenOpen, activeOpenChatRoomId, adminIdentity, legacyAdminStudentIds]);

  const insanosStudentUnreadCount = useMemo(() => {
    if (!isInsanosChatStudent) return 0;
    const roomId = getExclusiveChatRoomId("insanos", user.uid);
    if (isChatScreenOpen && activeOpenChatRoomId === roomId) return 0;
    const lastRead = Math.max(chatReadState.global || 0, chatReadState.rooms[roomId] || 0);
    let count = 0;
    rawInsanosStudentChatDocs.forEach(({ arrivalTs, data: msg }) => {
      if (!msg || msg.senderId === user.uid) return;
      const ts = msg.createdAt;
      let msgTimeMs = 0;
      if (ts?.seconds) msgTimeMs = ts.seconds * 1000;
      else if (ts?.toMillis) msgTimeMs = ts.toMillis();
      else if (ts) {
        const parsed = new Date(ts).getTime();
        msgTimeMs = Number.isFinite(parsed) ? parsed : arrivalTs;
      } else {
        msgTimeMs = arrivalTs;
      }
      if (msgTimeMs > lastRead) count += 1;
    });
    return count;
  }, [
    isInsanosChatStudent,
    user.uid,
    isChatScreenOpen,
    activeOpenChatRoomId,
    chatReadState,
    rawInsanosStudentChatDocs,
  ]);

  const ownerInsanosUnreadCount = useMemo(() => {
    if (!isAdmin) return 0;
    let count = 0;
    rawOwnerInsanosChatDocs.forEach(({ arrivalTs, data: msg }) => {
      if (!msg || msg.senderId === user.uid) return;
      const roomId =
        msg.chatRoomId || getExclusiveChatRoomId("insanos", msg.studentUid || "");
      const lastRead = ownerInsanosReadMap[roomId] || 0;
      const ts = msg.createdAt;
      let msgTimeMs = 0;
      if (ts?.seconds) msgTimeMs = ts.seconds * 1000;
      else if (ts?.toMillis) msgTimeMs = ts.toMillis();
      else if (ts) {
        const parsed = new Date(ts).getTime();
        msgTimeMs = Number.isFinite(parsed) ? parsed : arrivalTs;
      } else {
        msgTimeMs = arrivalTs;
      }
      if (msgTimeMs > lastRead) count += 1;
    });
    return count;
  }, [isAdmin, rawOwnerInsanosChatDocs, ownerInsanosReadMap, user.uid]);

  const displayedUnreadChatCount = isInsanosChatStudent
    ? insanosStudentUnreadCount
    : unreadChatCount;

  const shopMatriculasSectionRef = useRef<HTMLDivElement | null>(null);
  const pendingScrollToMatriculasRef = useRef(false);

  const openShopMatriculas = useCallback(() => {
    if (view === "shop") {
      shopMatriculasSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      pendingScrollToMatriculasRef.current = false;
    } else {
      pendingScrollToMatriculasRef.current = true;
      setView("shop");
    }
  }, [view]);

  // Rola a página para o topo ao carregar o aplicativo ou alternar de tela
  useEffect(() => {
    if (view === "shop" && pendingScrollToMatriculasRef.current) {
      return;
    }
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [view, classroomTab, selectedPdfUrl, selectedMasterclass, melodiaDetail]);

  const toggleTheme = () => {};

  const tracks = [
    {
      name: "Iniciação e Teoria",
      books: [
        {
          id: "musicalizacao",
          title: "Musicalização na Educação Infantil",
          description: "Material didático completo para musicalização de crianças.",
          icon: <BookOpen className="h-8 w-8" />,
          cover: "https://lh3.googleusercontent.com/d/1fX6XC0NTfu_5UenQYJJR_9QHNyw6DSDX",
          fit: "object-contain" as const,
          color: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
          pdfUrl: MUSICALIZACAO_BOOK_SENTINEL,
          paymentUrl: "https://mpago.la/1z2UBSr",
        },
        {
          id: "teoria",
          title: "Teoria Musical: Método e Evolução",
          description: "Harmonia, percepção e leitura de partitura.",
          icon: <BookOpen className="h-8 w-8" />,
          cover: "https://i.ibb.co/qTLpxVR/PROFESSOR-RONAN-BARBOSA-M-TODO-E-EVOLU-O-1.png",
          fit: "object-contain" as const,
          color: "bg-emerald-900/40 text-emerald-100 border-emerald-500/30",
          pdfUrl: TEORIA_BOOK_SENTINEL,
          paymentUrl: "https://mpago.la/1VAfEEU",
          isLocked: isAdmin ? false : true,
        },
      ]
    },
    {
      name: "Guitarra Master",
      books: [
        {
          id: "guitarra1",
          title: "Guitarra Master - Nível 1",
          description: "Técnicas avançadas, escalas e improvisação.",
          icon: <BookOpen className="h-8 w-8" />,
          cover: "https://i.ibb.co/TxCvVbDm/Untitled-design-4.jpg",
          fit: "object-contain" as const,
          color: "bg-blue-900 text-white border-blue-500/20",
          pdfUrl: GUITARRA1_BOOK_SENTINEL,
          paymentUrl: "https://mpago.la/2ztYAjZ",
          isLocked: isAdmin ? false : true,
        },
        {
          id: "guitarra2",
          title: "Guitarra Master - Nível 2",
          description: "Técnicas avançadas, escalas e improvisação - Módulo II.",
          icon: <BookOpen className="h-8 w-8" />,
          cover: "https://i.ibb.co/FLRDTkM0/Untitled-design-3.jpg",
          fit: "object-contain" as const,
          color: "bg-blue-600/20 text-blue-300 border-blue-500/30",
          pdfUrl: GUITARRA2_BOOK_SENTINEL,
          paymentUrl: "https://mpago.la/1Cq6N6P",
          isLocked: isAdmin ? false : true,
        },
        {
          id: "guitarra3",
          title: "Guitarra Master - Nível 3",
          description: "Técnicas avançadas, escalas e improvisação - Módulo III.",
          icon: <BookOpen className="h-8 w-8" />,
          cover: "https://i.ibb.co/RTX0fXgs/Untitled-design-5.jpg",
          fit: "object-contain" as const,
          color: "bg-blue-700/20 text-blue-200 border-blue-600/30",
          pdfUrl: GUITARRA3_BOOK_SENTINEL,
          paymentUrl: "https://mpago.la/13CCuWu",
          isLocked: isAdmin ? false : true,
        },
        {
          id: "guitarra4",
          title: "Guitarra Master - Nível 4",
          description: "Técnicas avançadas, escalas e improvisação - Módulo IV.",
          icon: <BookOpen className="h-8 w-8" />,
          cover: "https://i.ibb.co/5NKHhHf/Untitled-design-6.jpg",
          fit: "object-contain" as const,
          color: "bg-blue-800/20 text-blue-100 border-blue-700/30",
          pdfUrl: GUITARRA4_BOOK_SENTINEL,
          paymentUrl: "https://mpago.la/2YRvTsy",
          isLocked: isAdmin ? false : true,
        },
      ]
    },
    {
      name: "Teclado e Cordas Populares",
      books: [
        {
          id: "teclado",
          title: "Apostila de Teclado (Teoria + Prática)",
          description: "Fundamentos, acordes e repertório popular.",
          icon: <BookOpen className="h-8 w-8" />,
          cover: "https://i.ibb.co/rfqqXWBy/PROFESSOR-RONAN-BARBOSA-M-TODO-E-EVOLU-O.jpg",
          fit: "object-contain" as const,
          color: "bg-purple-500/10 text-purple-400 border-purple-500/20",
          pdfUrl: TECLADO_BOOK_SENTINEL,
          paymentUrl: "https://mpago.la/1cq8ikc",
          isLocked: isAdmin ? false : true,
        },
        {
          id: "edicaolimitada",
          title: "Método de Cordas Populares (Violão e Guitarra)",
          description: "Ritmos, batidas e acompanhamento.",
          icon: <BookOpen className="h-8 w-8" />,
          cover: "https://i.ibb.co/WN8SzJVz/PROFESSOR-RONAN-BARBOSA-M-TODO-E-EVOLU-O.png",
          fit: "object-contain" as const,
          color: "bg-orange-500/10 text-orange-400 border-orange-500/20",
          pdfUrl: CORDAS_BOOK_SENTINEL,
          paymentUrl: "https://mpago.la/1P3nYTV",
          isLocked: isAdmin ? false : true,
        },
        {
          id: "baixo",
          title: "Apostila de Baixo Elétrico (Método e Evolução)",
          description: "Fundamentos, groove, escalas, técnicas e acompanhamento no baixo elétrico.",
          icon: <BookOpen className="h-8 w-8" />,
          cover: BAIXO_BOOK_COVER_URL,
          fit: "object-contain" as const,
          color: "bg-cyan-500/10 text-cyan-400 border-cyan-500/20",
          pdfUrl: BAIXO_BOOK_SENTINEL,
          isLocked: isAdmin ? false : true,
        },
        {
          id: "ukulele",
          title: "Apostila de Ukulele",
          description: "Anatomia, afinação, cifras, acordes, tablatura e repertório completo.",
          icon: <BookOpen className="h-8 w-8" />,
          cover: UKULELE_BOOK_COVER_URL,
          fit: "object-contain" as const,
          color: "bg-amber-500/10 text-amber-400 border-amber-500/20",
          pdfUrl: UKULELE_BOOK_SENTINEL,
          isLocked: isAdmin ? false : true,
        },
      ]
    },
    {
      name: "Serviços e Mensalidades",
      books: [
        {
          id: "aulasavulsas",
          title: "Aulas Avulsas",
          description: "Agende sua aula individual personalizada.",
          icon: <Video className="h-8 w-8" />,
          cover: "https://i.ibb.co/WpdzQc0m/Untitled-design-1.jpg",
          fit: "object-contain" as const,
          color: "bg-zinc-800 text-white border-zinc-700",
          paymentUrl: "https://mpago.la/2tiKcgg",
        },
        {
          id: "mensalidade",
          title: "Aula Online (Mensalidade IMO)",
          description: "Aulas online, acesso completo ao portal e suporte VIP.",
          icon: <CreditCard className="h-8 w-8" />,
          cover: "https://i.ibb.co/WpdzQc0m/Untitled-design-1.jpg",
          fit: "object-contain" as const,
          color: "bg-emerald-900 text-emerald-100 border-emerald-800",
          paymentUrl: "https://mpago.la/1duyTHe",
        },
        {
          id: "aulapresencial",
          title: "Aula Presencial",
          description: "Aulas presenciais individuais com acompanhamento direto.",
          icon: <Users className="h-8 w-8" />,
          cover: "https://i.ibb.co/WpdzQc0m/Untitled-design-1.jpg",
          fit: "object-contain" as const,
          color: "bg-amber-900 text-amber-100 border-amber-800",
          paymentUrl: `https://wa.me/5511988322480?text=${encodeURIComponent("Olá Professor Ronan! Gostaria de agendar uma Aula Presencial (R$ 200,00).")}`,
        }
      ]
    }
  ];

  const handleBookClick = (book: any) => {
    const hasAccess = hasFullBookAccess || userPurchasedBooks.includes(book.id) || isSystemAdminEmail(user.email);

    if (hasAccess && book.pdfUrl) {
      setSelectedPdfUrl(book.pdfUrl);
    } else if (hasAccess && !book.pdfUrl) {
      toast.info("O PDF desta apostila está sendo adicionado. Em breve estará disponível para leitura!");
    } else {
      setShowLockModal(true);
    }
  };

  if (isInsanosLocked) {
    return <InsanosPendingGate user={user} onLogout={onLogout} />;
  }

  if (isGborgesLocked) {
    return <GborgesPendingGate user={user} onLogout={onLogout} />;
  }

  const isOwnerPreviewingMilenne = Boolean(isGborgesOwner && previewMilenneScreen);

  if (isEnglishOnlyAdmin || isOwnerPreviewingMilenne) {
    return (
      <div
        className="min-h-screen p-4 sm:p-6 md:p-10 flex flex-col"
        onContextMenu={(e) => e.preventDefault()}
      >
        {isOwnerPreviewingMilenne && (
          <div className="mb-5 rounded-2xl bg-amber-500/15 border border-amber-400/40 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-amber-200 text-xs font-bold">
              <Eye className="h-4 w-4 text-amber-300 shrink-0" />
              <span>
                Pré-visualização Exclusiva ({user.email}): você está vendo exatamente a tela que a Teacher Milenne (milenne.css@gmail.com) acessa ao entrar no app.
              </span>
            </div>
            <Button
              type="button"
              onClick={() => setPreviewMilenneScreen(false)}
              className="bg-amber-500 hover:bg-amber-400 text-zinc-950 font-black text-xs uppercase tracking-wider rounded-xl h-9 px-4 flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Voltar ao Meu Painel IMO</span>
            </Button>
          </div>
        )}

        <header className="mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-indigo-500/20 pb-5">
          <div className="flex items-center gap-3.5">
            <div className="h-11 w-11 rounded-2xl bg-indigo-500/20 border border-indigo-400/40 flex items-center justify-center text-indigo-300 shrink-0 shadow-lg">
              <Languages className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-white uppercase tracking-tight">
                Aulas de Inglês • IMO
              </h1>
              <p className="text-indigo-300 text-[11px] font-bold uppercase tracking-widest">
                Painel Administrativo Exclusivo • Teacher Milenne
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 bg-zinc-900 p-2 pr-4 rounded-full border border-zinc-800 shadow-sm self-start sm:self-auto">
            <div className="h-10 w-10 rounded-full bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center text-indigo-300">
              <User className="h-5 w-5" />
            </div>
            <div className="hidden sm:block">
              <p className="text-sm font-medium text-zinc-100 flex items-center gap-2">
                {isOwnerPreviewingMilenne ? "Teacher Milenne" : (user.name || "Teacher Milenne")}
                <span className="text-[10px] bg-indigo-500/20 text-indigo-300 px-2.5 py-0.5 rounded-full border border-indigo-400/35 uppercase tracking-wider font-black">
                  ADM Inglês
                </span>
              </p>
              <p className="text-xs text-zinc-400">
                {isOwnerPreviewingMilenne ? "milenne.css@gmail.com" : user.email}
              </p>
            </div>
            <Button
              variant="ghost"
              onClick={isOwnerPreviewingMilenne ? () => setPreviewMilenneScreen(false) : onLogout}
              className="text-zinc-400 hover:text-red-400 hover:bg-red-900/20 gap-2 px-4 rounded-full transition-all duration-300 cursor-pointer"
              title={isOwnerPreviewingMilenne ? "Fechar visualização e voltar para o painel IMO" : "Sair da conta"}
            >
              <span className="font-medium">Sair</span>
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </header>

        <main className="max-w-6xl mx-auto w-full flex-1">
          <EnglishMilenneWorkspace
            currentUser={user}
            isAdmin={false}
            isExclusiveEnglishAdmin={true}
            onBack={() => setPreviewMilenneScreen(false)}
          />
        </main>
      </div>
    );
  }

  return (
    <div 
      className="min-h-screen p-4 sm:p-6 md:p-12 flex flex-col"
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Real-time Classroom invitation notification banner */}
      {!hasConsoleAccess && isClassLive && !isBannerDismissed && !showStudentStudio && (
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -20 }}
          className="mb-8 bg-gradient-to-r from-emerald-600 to-teal-700 text-white rounded-3xl p-4 md:p-5 pr-12 md:pr-14 shadow-[0_0_25px_rgba(16,185,129,0.35)] flex flex-col sm:flex-row items-center justify-between gap-4 border border-emerald-400/20 relative overflow-hidden text-left"
        >
          <div className="absolute right-0 top-0 w-32 h-32 bg-white/5 rounded-full blur-xl pointer-events-none" />
          
          {/* Close/Dismiss Button */}
          <button
            onClick={() => {
              setIsBannerDismissed(true);
              toast.info("Abaixo você ainda pode entrar na aula a qualquer momento na seção Estúdio.");
            }}
            className="absolute top-3 right-3 text-white/70 hover:text-white hover:bg-white/15 p-1.5 rounded-full transition-all z-20 focus:outline-none"
            title="Fechar aviso de aula"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-4 text-center sm:text-left">
            <div className="w-12 h-12 rounded-full bg-white/10 flex items-center justify-center shrink-0 animate-bounce">
              <Video className="w-6 h-6 text-white" />
            </div>
            <div>
              <span className="bg-emerald-500/30 text-emerald-100 border border-emerald-300/10 px-3 py-1 rounded-full text-[9px] font-black tracking-widest uppercase inline-block mb-1">
                AULA AO VIVO ATIVA 🎹
              </span>
              <h4 className="text-base font-black tracking-tight text-white">O Professor iniciou sua aula de música agora!</h4>
              <p className="text-emerald-100/80 text-xs">Toque no botão ao lado para entrar no Estúdio Virtual e participar.</p>
            </div>
          </div>
          <Button
            onClick={() => {
              if (liveRoomData && liveRoomData.roomId) {
                sessionStorage.setItem("imo_received_room_id", liveRoomData.roomId);
                setReceivedRoomId(liveRoomData.roomId);
              }
              setShowStudentStudio(true);
            }}
            className="bg-white hover:bg-zinc-100 text-emerald-950 font-extrabold px-5 py-4.5 rounded-xl text-xs uppercase tracking-wider flex items-center gap-1.5 shadow-md w-full sm:w-auto transition-transform active:scale-95 shrink-0"
          >
            <Video className="w-4 h-4 text-emerald-950" />
            Entrar na Aula agora
          </Button>
        </motion.div>
      )}

      {/* Real-time English Live Classroom invitation notification banner */}
      {!hasConsoleAccess && !isExclusiveSchoolStudent && isEnglishClassLive && !isEnglishBannerDismissed && view !== 'english-imo' && !showStudentStudio && (
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -20 }}
          className="mb-8 bg-gradient-to-r from-indigo-600 to-emerald-600 text-white rounded-3xl p-4 md:p-5 pr-12 md:pr-14 shadow-[0_0_25px_rgba(79,70,229,0.35)] flex flex-col sm:flex-row items-center justify-between gap-4 border border-indigo-400/25 relative overflow-hidden text-left"
        >
          <button
            onClick={() => setIsEnglishBannerDismissed(true)}
            className="absolute top-3 right-3 text-white/70 hover:text-white hover:bg-white/15 p-1.5 rounded-full transition-all z-20 focus:outline-none cursor-pointer"
            title="Fechar aviso de aula de inglês"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-4 text-center sm:text-left">
            <div className="w-12 h-12 rounded-full bg-white/15 flex items-center justify-center shrink-0 animate-bounce">
              <Languages className="w-6 h-6 text-white" />
            </div>
            <div>
              <span className="bg-indigo-950/40 text-indigo-100 border border-indigo-200/20 px-3 py-1 rounded-full text-[9px] font-black tracking-widest uppercase inline-block mb-1">
                AULA DE INGLÊS AO VIVO ATIVA
              </span>
              <h4 className="text-base font-black tracking-tight text-white">
                {englishLiveRoomData?.teacherName || "Teacher Milenne"} iniciou sua aula de inglês online!
              </h4>
              <p className="text-indigo-100/85 text-xs">
                Clique ao lado para entrar na sala de inglês ao vivo com câmera, áudio e material de apoio.
              </p>
            </div>
          </div>
          <Button
            onClick={() => {
              if (englishLiveRoomData?.roomId) {
                sessionStorage.setItem("imo_english_received_room_id", englishLiveRoomData.roomId);
              }
              setView('english-imo');
            }}
            className="bg-white hover:bg-zinc-100 text-indigo-950 font-extrabold px-5 py-4.5 rounded-xl text-xs uppercase tracking-wider flex items-center gap-1.5 shadow-md w-full sm:w-auto transition-transform active:scale-95 shrink-0 cursor-pointer"
          >
            <Video className="w-4 h-4 text-indigo-950" />
            Entrar na Aula de Inglês
          </Button>
        </motion.div>
      )}

      {/* Header */}
      <header className="mb-8 md:mb-12 flex flex-col md:flex-row md:items-center justify-between gap-4 md:gap-6">
        <div className="flex items-center gap-3 sm:gap-4">
          <div className="h-11 w-11 sm:h-12 sm:w-12 rounded-full ring-1 ring-white/20 overflow-hidden bg-zinc-900 shrink-0 flex items-center justify-center">
            <img 
              src="https://i.ibb.co/WpdzQc0m/Untitled-design-1.jpg" 
              alt="IMO Logo" 
              className="w-full h-full object-cover"
              referrerPolicy="no-referrer"
              onError={(e) => {
                (e.currentTarget as HTMLElement).style.display = 'none';
              }}
            />
            <Music className="h-5 w-5 text-amber-400" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-white uppercase tracking-tight" translate="no">IMO</h1>
            <p className="text-zinc-400 text-[10px] sm:text-xs font-bold uppercase tracking-widest">Instituto Musical Online</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 sm:gap-4">
          {!(isTeacher && !isAdmin) && !isExclusiveSchoolStudent && (
            <Button
              onClick={openShopMatriculas}
              className={`rounded-full px-5 py-5 text-xs font-black uppercase tracking-wider transition-all duration-300 gap-2 flex items-center cursor-pointer active:scale-95 ${
                view === 'shop'
                  ? 'bg-emerald-500 text-zinc-950 hover:bg-emerald-400 shadow-[0_0_25px_rgba(16,185,129,0.55)] ring-2 ring-emerald-300/60'
                  : 'bg-gradient-to-r from-emerald-400 via-cyan-400 to-[#00FFFF] hover:opacity-95 text-zinc-950 shadow-[0_0_25px_rgba(0,255,255,0.45)] border-2 border-white/70 ring-2 ring-emerald-400/30'
              }`}
              title="Ver valores das mensalidades e fazer matrícula na Loja VIP"
            >
              <GraduationCap className="h-4 w-4 text-zinc-950 shrink-0" />
              <span>QUERO ME MATRICULAR</span>
            </Button>
          )}

          {hasConsoleAccess && (
            <Button
              onClick={() => setView(view === 'admin-panel' ? 'home' : 'admin-panel')}
              className={`rounded-full px-5 py-5 text-xs font-black uppercase tracking-wider transition-all duration-300 gap-2 flex items-center shadow-md ${
                view === 'admin-panel'
                  ? 'bg-amber-500 text-white hover:bg-amber-600 ring-2 ring-amber-500/30'
                  : 'bg-zinc-900 text-amber-500 hover:bg-zinc-800 border border-zinc-800'
              }`}
            >
              <Users className="h-4 w-4" />
              <span>{isAdmin ? "Painel ADM" : "Painel Professor"}</span>
            </Button>
          )}

          {isGborgesOwner && (
            <Button
              onClick={() => setView(view === 'gborges' ? 'admin-panel' : 'gborges')}
              className={`rounded-full px-5 py-5 text-xs font-black uppercase tracking-wider transition-all duration-300 gap-2 flex items-center shadow-md ${
                view === 'gborges'
                  ? 'bg-emerald-500 text-zinc-950 hover:bg-emerald-400 ring-2 ring-emerald-400/40'
                  : 'bg-zinc-900 text-emerald-400 hover:bg-zinc-800 border border-emerald-500/40'
              }`}
              title="Espaço Particular Isolado — Escola Gborges (Visível apenas para você)"
            >
              <Lock className="h-3.5 w-3.5" />
              <span>Gborges</span>
            </Button>
          )}

          {isGborgesOwner && (
            <Button
              onClick={() => setView(view === 'mellodias' ? 'admin-panel' : 'mellodias')}
              className={`rounded-full px-5 py-5 text-xs font-black uppercase tracking-wider transition-all duration-300 gap-2 flex items-center shadow-md ${
                view === 'mellodias'
                  ? 'bg-cyan-500 text-zinc-950 hover:bg-cyan-400 ring-2 ring-cyan-400/40'
                  : 'bg-zinc-900 text-cyan-400 hover:bg-zinc-800 border border-cyan-500/40'
              }`}
              title="Espaço Particular Isolado — Escola de Música Mellodias (Visível apenas para você)"
            >
              <Lock className="h-3.5 w-3.5" />
              <span>Mellodias</span>
            </Button>
          )}

          {isAdmin && (
            <Button
              onClick={() => setView(view === 'insanos' ? 'admin-panel' : 'insanos')}
              className={`rounded-full px-5 py-5 text-xs font-black uppercase tracking-wider transition-all duration-300 gap-2 flex items-center shadow-md ${
                view === 'insanos'
                  ? 'bg-zinc-100 text-zinc-950 hover:bg-white ring-2 ring-zinc-300/60'
                  : 'bg-zinc-900 text-zinc-200 hover:bg-zinc-800 border border-zinc-400/50'
              }`}
              title="Convênio IMO — Insanos MC & Lokas MC (30% OFF)"
            >
              <Award className={`h-3.5 w-3.5 ${view === 'insanos' ? 'text-zinc-950' : 'text-zinc-300'}`} />
              <span>Insanos MC</span>
              {ownerInsanosUnreadCount > 0 && (
                <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center tabular-nums">
                  {ownerInsanosUnreadCount > 99 ? "99+" : ownerInsanosUnreadCount}
                </span>
              )}
            </Button>
          )}

          <Button
            type="button"
            onClick={() => setView(view === 'ong-imo' ? (hasConsoleAccess ? 'admin-panel' : 'home') : 'ong-imo')}
            className={`rounded-full px-5 py-5 text-xs font-black uppercase tracking-wider transition-all duration-300 gap-2 flex items-center shadow-md cursor-pointer ${
              view === 'ong-imo'
                ? 'bg-emerald-500 text-zinc-950 hover:bg-emerald-400 ring-2 ring-emerald-400/50'
                : 'bg-zinc-900 text-emerald-400 hover:bg-zinc-800 border border-emerald-500/40'
            }`}
            title="Conheça a ONG IMO (SCFV), doações, 30% OFF e Mural de Transparência"
          >
            <HeartHandshake className="h-4 w-4" />
            <span>ONG IMO</span>
          </Button>

          {!isExclusiveSchoolStudent && (
            <Button
              type="button"
              onClick={() => setView(view === 'english-imo' ? (hasConsoleAccess ? 'admin-panel' : 'home') : 'english-imo')}
              className={`rounded-full px-5 py-5 text-xs font-black uppercase tracking-wider transition-all duration-300 gap-2 flex items-center shadow-md cursor-pointer ${
                view === 'english-imo'
                  ? 'bg-indigo-500 text-white hover:bg-indigo-400 ring-2 ring-indigo-400/50'
                  : 'bg-zinc-900 text-indigo-300 hover:bg-zinc-800 border border-indigo-500/40'
              }`}
              title="Aulas de Inglês com a Teacher Milenne (exclusivo para membros IMO)"
            >
              <Languages className="h-4 w-4" />
              <span>Aulas de Inglês</span>
            </Button>
          )}

          <Button
            type="button"
            onClick={() => setView(view === 'raffles' ? (hasConsoleAccess ? 'admin-panel' : 'home') : 'raffles')}
            className={`rounded-full px-5 py-5 text-xs font-black uppercase tracking-wider transition-all duration-300 gap-2 flex items-center shadow-md cursor-pointer ${
              view === 'raffles'
                ? 'bg-amber-500 text-zinc-950 hover:bg-amber-400 ring-2 ring-amber-400/50'
                : 'bg-zinc-900 text-amber-300 hover:bg-zinc-800 border border-amber-500/40'
            }`}
            title="Rifas IMO — veja os números disponíveis e acompanhe os sorteios"
          >
            <Ticket className="h-4 w-4" />
            <span>Rifas</span>
          </Button>

          <Button
            type="button"
            onClick={() => {
              if (!showRadioPlayer) {
                setShowRadioPlayer(true);
                setIsRadioMinimized(false);
              } else {
                setIsRadioMinimized((prev) => !prev);
              }
            }}
            className={`rounded-full px-4 py-5 text-xs font-black uppercase tracking-wider transition-all duration-300 gap-2 flex items-center shadow-md cursor-pointer ${
              showRadioPlayer
                ? 'bg-amber-500 text-zinc-950 hover:bg-amber-400 ring-2 ring-amber-400/40'
                : 'bg-zinc-900 text-amber-400 hover:bg-zinc-800 border border-amber-500/30'
            }`}
            title={showRadioPlayer ? (isRadioMinimized ? "Expandir Conan Rádio Web" : "Minimizar Conan Rádio Web (continua tocando)") : "Ouvir Conan Rádio Web no app"}
          >
            <Radio className={`h-4 w-4 ${showRadioPlayer ? "animate-pulse" : ""}`} />
            <span className="hidden sm:inline">{showRadioPlayer ? "Rádio Ao Vivo" : "Rádio"}</span>
          </Button>

          <Button
            type="button"
            onClick={() => setShowTvCastModal(true)}
            className={`rounded-full px-3.5 h-10 text-xs font-black uppercase tracking-wider flex items-center gap-1.5 border transition-all cursor-pointer ${
              showTvCastModal
                ? "bg-amber-500 text-zinc-950 border-amber-300 shadow-lg"
                : "bg-zinc-900 hover:bg-zinc-800 text-amber-400 border-amber-500/35"
            }`}
            title="Transmitir tela do celular, tablet, câmera ou quadro musical para a Smart TV"
          >
            <Tv className="h-4 w-4" />
            <span className="hidden sm:inline">Transmitir TV</span>
          </Button>

          <PWAForceUpdateButton />
          {isAdmin && <PWAInstallButton />}

          <div className="flex items-center gap-4 bg-zinc-900 p-2 pr-4 rounded-full border border-zinc-800 shadow-sm">
            <div className="h-10 w-10 rounded-full bg-zinc-800 flex items-center justify-center text-zinc-400">
              <User className="h-6 w-6" />
            </div>
            <div className="hidden sm:block">
              <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                {user.name}
                {isAdmin && <span className="text-[10px] bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 px-2 py-0.5 rounded-full border border-emerald-500/20 uppercase tracking-wider font-bold">Admin</span>}
                {isTeacher && <span className="text-[10px] bg-violet-500/10 text-violet-600 dark:text-violet-400 px-2 py-0.5 rounded-full border border-violet-500/20 uppercase tracking-wider font-bold">Professor</span>}
                {isApprovedInsanosUser && (
                  <span className="text-[10px] bg-zinc-100 text-zinc-950 px-2.5 py-0.5 rounded-full border border-zinc-300 uppercase tracking-wider font-black">
                    {user.insanosGroup || "Insanos MC"} • 30% OFF
                  </span>
                )}
                {isApprovedGborgesUser && (
                  <span className="text-[10px] bg-emerald-500/15 text-emerald-300 px-2.5 py-0.5 rounded-full border border-emerald-500/35 uppercase tracking-wider font-black">
                    Gborges • Particular
                  </span>
                )}
                {!isAdmin && !isTeacher && !isExclusiveSchoolStudent && isStudentPayingIMO(user) && <span className="text-[10px] bg-blue-500/10 text-blue-600 dark:text-blue-400 px-2 py-0.5 rounded-full border border-blue-500/20 uppercase tracking-wider font-bold">Matriculado • Pago</span>}
                {!isAdmin && !isTeacher && !isExclusiveSchoolStudent && isStudentEnrolled(user) && !isStudentPayingIMO(user) && <span className="text-[10px] bg-amber-500/10 text-amber-500 px-2 py-0.5 rounded-full border border-amber-500/20 uppercase tracking-wider font-bold">Matriculado</span>}
                {!isAdmin && !isTeacher && !isExclusiveSchoolStudent && !isStudentEnrolled(user) && (() => {
                  const regBadge = getImoRegisteredBadgeInfo(user);
                  return (
                    <span className={`text-[10px] px-2 py-0.5 rounded-full border uppercase tracking-wider font-bold ${regBadge.badgeClass}`}>
                      {regBadge.shortLabel}
                    </span>
                  );
                })()}
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">{user.email}</p>
            </div>
            <Button
              variant="ghost"
              onClick={onLogout}
              className="text-zinc-500 dark:text-zinc-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 gap-2 px-4 rounded-full transition-all duration-300"
            >
              <span className="font-medium">Sair</span>
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-6xl mx-auto w-full flex-1 flex flex-col">
        <AnimatePresence mode="wait">
          {view === 'home' && (
            <motion.div
              key="home"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="space-y-12 py-8"
            >
              <div className="text-center space-y-6">
                <motion.div
                  initial={{ scale: 0.9 }}
                  animate={{ scale: 1 }}
                  className="inline-block rounded-full ring-2 ring-white/10 mb-4 shadow-2xl overflow-hidden h-32 w-32"
                >
                  <img 
                    src="https://i.ibb.co/WpdzQc0m/Untitled-design-1.jpg" 
                    alt="IMO Logo" 
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                </motion.div>
                <h2 className="text-4xl md:text-6xl font-black text-white tracking-tighter uppercase">
                  Bem-vindo ao <br />
                  <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#00FFFF] to-[#9D00FF]">
                    Instituto Musical Online
                  </span>
                </h2>
                <p className="text-white text-lg max-w-2xl mx-auto font-bold">
                  Sua jornada musical começa aqui. O método definitivo para a sua evolução.
                </p>
                <div className="pt-2 flex justify-center">
                  <a
                    href="https://imoloja.web.app/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group max-w-2xl w-full flex flex-col sm:flex-row items-center justify-between gap-4 px-6 py-4 rounded-2xl bg-gradient-to-r from-amber-500/20 via-purple-600/25 to-cyan-500/20 hover:from-amber-500/30 hover:via-purple-600/35 hover:to-cyan-500/30 border-2 border-amber-400/60 shadow-[0_0_30px_rgba(245,158,11,0.22)] transition-all duration-300 hover:scale-[1.01] active:scale-95 text-center sm:text-left"
                  >
                    <div className="flex items-center gap-3.5">
                      <div className="w-11 h-11 rounded-xl bg-amber-400 text-zinc-950 flex items-center justify-center shrink-0 shadow-md">
                        <ShoppingBag className="w-5 h-5" />
                      </div>
                      <div>
                        <p className="text-sm sm:text-base font-black text-white uppercase tracking-wide leading-snug">
                          GARANTA JÁ O SEU INSTRUMENTO EM NOSSA IMO LOJA
                        </p>
                        <p className="text-xs font-bold text-amber-300">
                          imoloja.web.app
                        </p>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-400 group-hover:bg-amber-300 text-zinc-950 text-xs font-black uppercase tracking-wider shrink-0 shadow">
                      <span>Acessar Loja</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </span>
                  </a>
                </div>
              </div>

              {/* Professor Section */}
              <Card className="bg-white dark:bg-zinc-900 border-zinc-100 dark:border-zinc-800 shadow-sm overflow-hidden rounded-[40px]">
                <div className="grid md:grid-cols-2 gap-12 p-12 md:p-20 items-center">
                  <div className="aspect-square rounded-[32px] overflow-hidden border border-zinc-100 dark:border-zinc-800 shadow-xl bg-zinc-50 dark:bg-zinc-800">
                    <img 
                      src="https://i.ibb.co/GQPS8QRC/PROFESSOR-RONAN-BARBOSA-M-TODO-E-EVOLU-O-3.png" 
                      alt="Professor Ronan Barbosa" 
                      className="w-full h-full object-cover dark:opacity-90"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                  <div className="space-y-8">
                    <h3 className="text-3xl md:text-4xl font-bold text-zinc-900 dark:text-zinc-100">Quem é o Professor Ronan Barbosa?</h3>
                    <div className="space-y-6 text-zinc-900 dark:text-zinc-100 text-lg leading-relaxed font-bold">
                      <p>
                        Com mais de duas décadas de experiência no ensino musical, o Professor Ronan Barbosa é o fundador do IMO e criador do método "Método e Evolução".
                      </p>
                      <p>
                        Sua missão é democratizar o ensino de música de alta qualidade, unindo técnica apurada, teoria sólida e a paixão que só a música proporciona.
                      </p>
                    </div>
                    <div className="flex flex-col gap-4">
                      <button
                        onClick={() => setInfoModal({
                          isOpen: true,
                          title: "O Método IMO",
                          content: "🚀 O que é o Método IMO?\nO Instituto Musical Online nasceu para democratizar o ensino de música de alta performance. Nosso método foca na \"Evolução Real\", unindo três pilares fundamentais:\n\n1️⃣ Técnica Apurada\nExercícios práticos desenhados para desenvolver agilidade, precisão e sonoridade desde a primeira aula.\n\n2️⃣ Teoria Aplicada\nNada de teoria chata e decorada. Aqui você aprende a teoria que realmente usa para tocar, improvisar e criar.\n\n3️⃣ Acessibilidade Total\nEstude onde e quando quiser. Com nossa plataforma, você tem acesso às apostilas interativas e suporte direto com o professor.\n\n💡 Vantagens\n• Conteúdo estruturado do zero ao avançado.\n• Materiais didáticos exclusivos (estilo livro digital).\n• Foco no repertório que você gosta de ouvir e tocar."
                        })}
                        className="w-full md:w-fit bg-white hover:bg-zinc-100 text-zinc-950 px-8 py-4 rounded-2xl text-sm font-black transition-all duration-300 active:scale-95 text-center shadow-lg border border-zinc-100"
                      >
                        SAIBA MAIS SOBRE O MÉTODO EXCLUSIVO
                      </button>
                    </div>
                  </div>
                </div>
              </Card>

              {/* Sua Trilha Sonora — Conan Rádio Web */}
              <div className="space-y-4 py-8">
                <div className="bg-zinc-900/90 border border-zinc-800 rounded-3xl p-6 md:p-8 shadow-xl space-y-6">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                    <div className="space-y-2">
                      <div className="flex items-center gap-2.5">
                        <div className="h-9 w-9 rounded-full bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shrink-0">
                          <Radio className="h-4 w-4 text-amber-400 animate-pulse" />
                        </div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-lg font-black text-white uppercase tracking-tight">Conan Rádio Web</h3>
                          <span className="text-[10px] font-black uppercase tracking-widest bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 px-2.5 py-0.5 rounded-full">
                            Ao Vivo 24h
                          </span>
                        </div>
                      </div>
                      <p className="text-zinc-300 text-sm md:text-base max-w-xl leading-relaxed font-medium">
                        Sintonize na <strong className="text-amber-400">Conan Rádio Web</strong> para acompanhar seus estudos e treinos musicais.
                        A rádio continua tocando mesmo quando você minimiza ou navega por qualquer outra área do aplicativo!
                      </p>
                    </div>

                    <div className="flex flex-col sm:flex-row md:flex-col items-stretch sm:items-center md:items-end gap-2.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          if (!showRadioPlayer) {
                            setShowRadioPlayer(true);
                            setIsRadioMinimized(false);
                          } else {
                            setIsRadioMinimized(false);
                          }
                        }}
                        className="inline-flex items-center justify-center gap-2 bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 text-zinc-950 font-black py-3.5 px-7 rounded-full text-xs uppercase tracking-wider transition-all duration-300 shadow-lg active:scale-95 whitespace-nowrap cursor-pointer"
                      >
                        <Radio className={`h-4 w-4 ${showRadioPlayer ? "animate-pulse" : ""}`} />
                        <span>
                          {showRadioPlayer
                            ? isRadioMinimized
                              ? "EXPANDIR PLAYER NO APP"
                              : "RÁDIO TOCANDO NO APP"
                            : "OUVIR NO APP (CONTÍNUA)"}
                        </span>
                      </button>
                      <div className="flex items-center justify-center gap-2">
                        {showRadioPlayer && (
                          <button
                            type="button"
                            onClick={() => setShowRadioPlayer(false)}
                            className="inline-flex items-center justify-center gap-1.5 bg-zinc-800 hover:bg-rose-950/60 text-zinc-200 hover:text-rose-300 font-bold py-2 px-4 rounded-full text-[11px] uppercase tracking-wider border border-zinc-700 transition-all cursor-pointer"
                          >
                            <X className="h-3.5 w-3.5" />
                            <span>Desligar Rádio</span>
                          </button>
                        )}
                        <a
                          href={normalizeSocialUrl("radio", socialLinks.radio) || "https://conanradioweb.web.app/"}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center justify-center gap-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-bold py-2 px-4 rounded-full text-[11px] uppercase tracking-wider border border-zinc-700 transition-all"
                        >
                          <span>Abrir em Nova Guia</span>
                          <ExternalLink className="h-3.5 w-3.5 text-amber-400" />
                        </a>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Home Actions */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-8">
                <Button
                  onClick={() => setView('shop')}
                  className="py-10 rounded-3xl bg-zinc-900 dark:bg-zinc-100 hover:bg-zinc-800 dark:hover:bg-zinc-200 text-white dark:text-zinc-900 font-black text-xl md:text-2xl shadow-xl transition-all duration-500"
                >
                  <span translate="no">⭐ SEJA VIP - LOJA IMO</span>
                </Button>
                <Button
                  onClick={() => setView('classroom')}
                  className="py-10 rounded-3xl border-none bg-[#FFD700] hover:bg-[#FDB931] text-black font-black text-xl md:text-2xl shadow-xl transition-all duration-500 active:scale-95"
                >
                  JÁ SOU ALUNO - MINHA SALA
                </Button>
              </div>

              {/* Calendário Acadêmico & Cultural IMO Banner */}
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setView('academic-calendar')}
                  className="w-full rounded-3xl bg-gradient-to-r from-[#140e29] via-zinc-900 to-[#0d1c26] hover:from-[#1b1236] hover:to-[#112633] border border-purple-500/35 hover:border-[#00FFFF]/60 p-6 sm:p-7 flex flex-col sm:flex-row items-center justify-between gap-4 text-left shadow-xl transition-all duration-300 cursor-pointer group"
                >
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-2xl bg-purple-500/20 border border-purple-400/30 flex items-center justify-center text-[#00FFFF] shrink-0 group-hover:scale-105 transition-transform">
                      <Calendar className="h-6 w-6" />
                    </div>
                    <div className="space-y-1">
                      <span className="text-[10px] font-black uppercase tracking-[0.2em] text-[#00FFFF] block">
                        Agenda Cultural &amp; Eventos IMO
                      </span>
                      <h3 className="text-lg sm:text-xl font-black text-white uppercase tracking-tight">
                        Calendário Acadêmico &amp; Eventos da Cidade
                      </h3>
                      <p className="text-xs sm:text-sm text-zinc-300">
                        Confira recitais, workshops, atividades culturais, shows de música e entretenimento selecionados pelo IMO.
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-purple-600 group-hover:bg-purple-500 text-white text-xs font-black uppercase tracking-wider shrink-0 shadow-md">
                    <span>Ver Calendário</span>
                    <ArrowRight className="h-4 w-4" />
                  </span>
                </button>
              </div>

              {/* ONG IMO (SCFV) — Arrecadação Solidária, 30% OFF & Mural de Transparência */}
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setView('ong-imo')}
                  className="w-full rounded-3xl bg-gradient-to-r from-[#071f1a] via-zinc-900 to-[#0e1b2b] hover:from-[#0a2a23] hover:to-[#13263c] border border-emerald-500/40 hover:border-emerald-400/70 p-6 sm:p-7 flex flex-col sm:flex-row items-center justify-between gap-4 text-left shadow-xl transition-all duration-300 cursor-pointer group"
                >
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center text-emerald-300 shrink-0 group-hover:scale-105 transition-transform">
                      <HeartHandshake className="h-6 w-6" />
                    </div>
                    <div className="space-y-1">
                      <span className="text-[10px] font-black uppercase tracking-[0.2em] text-emerald-300 block">
                        Ação Social Independente • ONG IMO (SCFV)
                      </span>
                      <h3 className="text-lg sm:text-xl font-black text-white uppercase tracking-tight">
                        Doe Brinquedos, Alimentos, Roupas ou Agasalhos e Ganhe 30% OFF
                      </h3>
                      <p className="text-xs sm:text-sm text-zinc-300">
                        Válido para alunos na mensalidade e para novos alunos que iniciarem no IMO. Veja o Cronograma SCFV, eventos e Mural de Transparência.
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-emerald-500 group-hover:bg-emerald-400 text-zinc-950 text-xs font-black uppercase tracking-wider shrink-0 shadow-md">
                    <span>Conhecer ONG IMO</span>
                    <ArrowRight className="h-4 w-4" />
                  </span>
                </button>
              </div>

              {/* Novidade IMO: Aulas de Inglês com Teacher Milenne */}
              {!isExclusiveSchoolStudent && (
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => setView('english-imo')}
                    className="w-full rounded-3xl bg-gradient-to-r from-[#0f172a] via-zinc-900 to-[#1e1b4b] hover:from-[#16203a] hover:to-[#282461] border border-indigo-500/40 hover:border-indigo-400/70 p-6 sm:p-7 flex flex-col sm:flex-row items-center justify-between gap-4 text-left shadow-xl transition-all duration-300 cursor-pointer group"
                  >
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 rounded-2xl bg-indigo-500/20 border border-indigo-400/35 flex items-center justify-center text-indigo-300 shrink-0 group-hover:scale-105 transition-transform">
                        <Languages className="h-6 w-6" />
                      </div>
                      <div className="space-y-1">
                        <span className="text-[10px] font-black uppercase tracking-[0.2em] text-indigo-300 block">
                          Novidade IMO • Teacher Milenne (Níveis A1 a B1)
                        </span>
                        <h3 className="text-lg sm:text-xl font-black text-white uppercase tracking-tight">
                          Aulas de Inglês • Inglês com Música &amp; Conversação ao Vivo
                        </h3>
                        <p className="text-xs sm:text-sm text-zinc-300">
                          Temporadas curtas com análise de refrões, pronúncia (Connected Speech), PDFs de apoio e agenda exclusiva de aulas particulares ou em duplas.
                        </p>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-indigo-500 group-hover:bg-indigo-400 text-white text-xs font-black uppercase tracking-wider shrink-0 shadow-md">
                      <span>Acessar Aulas de Inglês</span>
                      <ArrowRight className="h-4 w-4" />
                    </span>
                  </button>
                </div>
              )}

              {/* Banner Rifa IMO — Game Stick Lite 2.4G Sem Fio */}
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setView('raffles')}
                  className="w-full rounded-3xl bg-gradient-to-r from-[#071526] via-[#0c1f35] to-[#1a1608] hover:from-[#0b1f38] hover:to-[#241e0a] border border-amber-500/40 hover:border-amber-400/70 p-5 sm:p-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-left shadow-xl transition-all duration-300 cursor-pointer group"
                >
                  <div className="flex items-center gap-4 min-w-0">
                    <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl overflow-hidden border-2 border-amber-400/60 bg-zinc-950 shrink-0 group-hover:scale-105 transition-transform">
                      <img
                        src={GAME_STICK_IMAGE_PATH}
                        alt="Rifa Game Stick Lite 2.4G Sem Fio"
                        className="w-full h-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                    </div>
                    <div className="space-y-1 min-w-0">
                      <span className="text-[10px] font-black uppercase tracking-[0.2em] text-amber-300 block">
                        Rifa Oficial IMO • R$ 5,00 cada número
                      </span>
                      <h3 className="text-lg sm:text-xl font-black text-white uppercase tracking-tight">
                        Game Stick Lite 2.4G Sem Fio
                      </h3>
                      <p className="text-xs sm:text-sm text-zinc-300">
                        2 controles sem fio, conexão HDMI na TV e jogos clássicos retrô. Veja os números disponíveis na cartela!
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-amber-500 group-hover:bg-amber-400 text-zinc-950 text-xs font-black uppercase tracking-wider shrink-0 shadow-md">
                    <Ticket className="h-4 w-4" />
                    <span>Ver Rifa</span>
                    <ArrowRight className="h-4 w-4" />
                  </span>
                </button>
              </div>

              {/* Nossos Serviços IMO — Visível diretamente na página inicial com página própria para cada serviço */}
              <section className="pt-8 space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                  <div className="space-y-2">
                    <p className="text-[11px] font-black uppercase tracking-[0.22em] text-[#00FFFF]">
                      Soluções Musicais IMO
                    </p>
                    <h3 className="text-2xl md:text-4xl font-black text-white tracking-tight uppercase">
                      Outros Serviços
                    </h3>
                    <p className="text-zinc-400 text-sm md:text-base max-w-2xl">
                      Selecione um serviço abaixo para acessar sua página exclusiva com detalhes completos e atendimento direto.
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setView('other-services')}
                    className="rounded-xl border-zinc-700 bg-zinc-900/80 text-zinc-200 hover:bg-zinc-800 hover:text-white text-xs font-bold uppercase tracking-wider px-5 py-5 shrink-0 cursor-pointer"
                  >
                    <span>Ver Catálogo Completo</span>
                    <ArrowRight className="h-4 w-4 ml-2" />
                  </Button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {[
                    {
                      viewId: 'service-maya' as const,
                      number: '01',
                      title: 'MAYA IA',
                      subtitle: 'Assistente Inteligente 24/7',
                      summary: 'Tire dúvidas musicais e de qualquer assunto com respostas instantâneas por Inteligência Artificial.',
                      badge: 'Acesso Online',
                      cta: 'Abrir Página Maya IA',
                      icon: <Sparkles className="h-6 w-6 text-[#c084fc]" />,
                      iconBox: 'bg-[#9D00FF]/15 border border-[#9D00FF]/30',
                      borderHover: 'hover:border-[#9D00FF]/60',
                      tagColor: 'text-[#c084fc]'
                    },
                    {
                      viewId: 'service-shows' as const,
                      number: '02',
                      title: 'SHOWS E EVENTOS',
                      subtitle: 'Prof. Ronan Barbosa',
                      summary: 'Guitarra instrumental, workshops, masterclasses, gravações e participações ao vivo em bandas.',
                      badge: 'Valor sob consulta',
                      cta: 'Abrir Página Shows e Eventos',
                      icon: <Music className="h-6 w-6 text-amber-400" />,
                      iconBox: 'bg-amber-500/15 border border-amber-500/30',
                      borderHover: 'hover:border-amber-400/60',
                      tagColor: 'text-amber-400'
                    },
                    {
                      viewId: 'service-arranjos' as const,
                      number: '03',
                      title: 'ARRANJOS MUSICAIS',
                      subtitle: 'Sob Medida e Teoria Aplicada',
                      summary: 'Arranjos musicais personalizados com harmonia, estética técnica e execução profissional.',
                      badge: 'A partir de R$ 150,00',
                      cta: 'Abrir Página Arranjos',
                      icon: <FileText className="h-6 w-6 text-emerald-400" />,
                      iconBox: 'bg-emerald-500/15 border border-emerald-500/30',
                      borderHover: 'hover:border-emerald-400/60',
                      tagColor: 'text-emerald-400'
                    },
                    {
                      viewId: 'service-melodia' as const,
                      number: '04',
                      title: 'GRUPO MELODIA ETERNA',
                      subtitle: 'Música para Cerimônias e Casamentos',
                      summary: 'Conjunto musical para cortejos, cerimônias e eventos com repertório 100% personalizado.',
                      badge: 'Cerimônias e Eventos',
                      cta: 'Abrir Página Melodia Eterna',
                      icon: <Star className="h-6 w-6 text-[#00FFFF]" />,
                      iconBox: 'bg-[#00FFFF]/15 border border-[#00FFFF]/30',
                      borderHover: 'hover:border-[#00FFFF]/60',
                      tagColor: 'text-[#00FFFF]'
                    },
                    {
                      viewId: 'service-vs' as const,
                      number: '05',
                      title: 'VENDAS DE VS',
                      subtitle: 'Playbacks Pré-Gravados Profissionais',
                      summary: 'Transforme sua apresentação ao vivo com áudio de alta qualidade, diversos estilos musicais e som envolvente de banda completa.',
                      badge: 'Faça seu Orçamento',
                      cta: 'Abrir Página Vendas de VS',
                      icon: <Radio className="h-6 w-6 text-rose-400" />,
                      iconBox: 'bg-rose-500/15 border border-rose-500/30',
                      borderHover: 'hover:border-rose-400/60',
                      tagColor: 'text-rose-400',
                      fullWidth: true
                    }
                  ].map((item) => (
                    <div
                      key={item.viewId}
                      onClick={() => setView(item.viewId)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setView(item.viewId);
                        }
                      }}
                      className={`group rounded-3xl bg-zinc-900/90 border border-zinc-800 ${item.borderHover} p-6 md:p-7 flex flex-col justify-between gap-6 transition-all duration-300 cursor-pointer shadow-lg hover:bg-zinc-900 ${item.fullWidth ? 'md:col-span-2' : ''}`}
                    >
                      <div className="space-y-4">
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex items-center gap-3.5">
                            <div className={`w-12 h-12 rounded-2xl ${item.iconBox} flex items-center justify-center shrink-0`}>
                              {item.icon}
                            </div>
                            <div>
                              <span className="text-[10px] font-black uppercase tracking-widest text-zinc-500 block">
                                {item.number}. {item.subtitle}
                              </span>
                              <h4 className="text-lg md:text-xl font-black text-white uppercase tracking-tight">
                                {item.title}
                              </h4>
                            </div>
                          </div>
                          <span className={`text-xs font-black uppercase tracking-wider tabular-nums shrink-0 ${item.tagColor}`}>
                            {item.badge}
                          </span>
                        </div>
                        <p className="text-zinc-300 text-sm leading-relaxed">
                          {item.summary}
                        </p>
                      </div>

                      <div className="pt-2 border-t border-zinc-800/80 flex items-center justify-between text-xs font-black uppercase tracking-wider text-white group-hover:text-[#00FFFF] transition-colors">
                        <span>{item.cta}</span>
                        <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* Share the App Section */}
              <Card className="bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 rounded-[32px] p-8 md:p-12 shadow-xl mt-12 overflow-hidden relative">
                {/* Visual Accent Decoration */}
                <div className="absolute top-0 right-0 w-64 h-64 bg-gradient-to-br from-[#9D00FF]/15 to-[#00FFFF]/10 rounded-full blur-3xl pointer-events-none" />
                <div className="absolute -bottom-10 -left-10 w-48 h-48 bg-gradient-to-tr from-[#FFD700]/10 to-red-600/10 rounded-full blur-2xl pointer-events-none" />

                <div className="relative grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch z-10">
                  {/* Left Column: Information and Social Buttons */}
                  <div className="lg:col-span-7 flex flex-col justify-between space-y-6">
                    <div className="space-y-4">
                      <span className="text-[10px] md:text-[11px] font-black uppercase tracking-[0.25em] text-[#9D00FF] dark:text-[#00FFFF] bg-[#9D00FF]/10 dark:bg-[#00FFFF]/10 px-4 py-1.5 rounded-full inline-block border border-zinc-200 dark:border-zinc-700/60 shadow-sm">
                        Espalhe a Música 🎵
                      </span>
                      <h3 className="text-2xl md:text-4xl font-black text-zinc-900 dark:text-zinc-100 tracking-tight leading-none uppercase">
                        Gostou do App? <br />
                        <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#9D00FF] to-[#00FFFF]">
                          Indique e Compartilhe!
                        </span>
                      </h3>
                      <p className="text-zinc-600 dark:text-zinc-400 text-sm md:text-base leading-relaxed font-bold">
                        Compartilhe o aplicativo do IMO (Instituto Musical On-line) com seus amigos, grupos de música e familiares com o QR Code ao lado ou usando as redes sociais abaixo!
                      </p>
                    </div>

                    <div className="space-y-3">
                      <label className="text-[10px] font-black text-zinc-400 uppercase tracking-widest block">Divulgue o app diretamente</label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {/* WhatsApp */}
                        <a
                          href={`https://api.whatsapp.com/send?text=${encodeURIComponent(
                            `Olha só o aplicativo do IMO (Instituto Musical On-line)! 🎶 É simplesmente fantástico para estudar música com apostilas interativas, videoaulas exclusivas, jogos de fixação e muito mais. Estude 24h por dia!\n\nToque no link ou escaneie o QR Code para conhecer e se cadastrar:\n${shareUrl}`
                          )}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-2.5 p-4 rounded-xl bg-[#25D366]/10 text-[#25D366] hover:bg-[#25D366] hover:text-white border border-[#25D366]/20 transition-all duration-300 shadow-sm hover:scale-[1.02] font-bold text-xs uppercase tracking-wider justify-center"
                        >
                          <MessageCircle className="h-4 w-4 shrink-0" />
                          <span>WhatsApp</span>
                        </a>

                        {/* Compartilhar */}
                        <button
                          type="button"
                          onClick={async () => {
                            const shareText = `Olha só o aplicativo do IMO (Instituto Musical On-line)! 🎶 Estude música 24h com apostilas interativas e videoaulas:\n${shareUrl}`;
                            if (typeof navigator !== "undefined" && navigator.share) {
                              try {
                                await navigator.share({
                                  title: "IMO - Instituto Musical On-line",
                                  text: "Estude música 24h com apostilas interativas e videoaulas no app do IMO!",
                                  url: shareUrl
                                });
                                return;
                              } catch (err: any) {
                                if (err?.name === "AbortError") return;
                              }
                            }
                            if (typeof navigator !== "undefined" && navigator.clipboard) {
                              await navigator.clipboard.writeText(shareText);
                              toast.success("Link de divulgação copiado! Cole para compartilhar o app. 🎶");
                            }
                          }}
                          className="flex items-center gap-2.5 p-4 rounded-xl bg-amber-500/10 text-amber-500 hover:bg-amber-500 hover:text-zinc-950 border border-amber-500/20 transition-all duration-300 shadow-sm hover:scale-[1.02] font-bold text-xs uppercase tracking-wider justify-center cursor-pointer"
                        >
                          <Share2 className="h-4 w-4 shrink-0" />
                          <span>Compartilhar</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Right Column: Beautiful High-Fidelity physical QR Code representation */}
                  <div className="lg:col-span-5 flex flex-col items-center justify-center bg-zinc-50 dark:bg-zinc-800/45 border border-zinc-200/50 dark:border-zinc-800/80 rounded-3xl p-6 shadow-inner relative overflow-hidden group/qr">
                    <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-[#9D00FF] via-[#00FFFF] to-amber-500" />
                    
                    {/* The physical scannable QR card inside */}
                    <div className="relative bg-white p-4.5 rounded-2xl shadow-xl flex flex-col items-center justify-center border-4 border-[#9D00FF]/25">
                      {/* Laser scanning line animation overlay purely for design fidelity */}
                      <div className="absolute top-4 left-4 right-4 h-0.5 bg-[#00FFFF] shadow-[0_0_8px_#00FFFF] animate-[bounce_3s_infinite] opacity-60 rounded-full" />
                      
                      <img 
                        src={`https://api.qrserver.com/v1/create-qr-code/?size=200x200&color=20-18-24&data=${encodeURIComponent(shareUrl)}`} 
                        alt="IMO QR Code" 
                        className="w-40 h-40 object-contain selection:bg-transparent"
                        referrerPolicy="no-referrer"
                      />
                      
                      <div className="mt-2.5 px-3 py-1 bg-zinc-950 text-[9px] font-black tracking-widest text-[#00FFFF] uppercase rounded-full flex items-center gap-1.5 shadow">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping" />
                        <span>Escaneie para Abrir</span>
                      </div>
                    </div>

                    {/* Quick copy / edit actions below the QR card */}
                    <div className="w-full mt-5 space-y-3">
                      {/* Current shared Link editable input */}
                      <div className="flex gap-1.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700/80 p-1.5 rounded-xl">
                        <input 
                          type="text" 
                          value={shareUrl}
                          onChange={(e) => setShareUrl(e.target.value)}
                          className="flex-1 bg-transparent px-2.5 text-xs font-bold text-zinc-900 dark:text-zinc-200 border-none outline-none focus:ring-0"
                          placeholder="Link de compartilhamento"
                        />
                        <button
                          onClick={() => {
                            navigator.clipboard.writeText(shareUrl);
                            toast.success("Link do aplicativo copiado! 🎶");
                          }}
                          className="bg-[#9D00FF] hover:bg-[#8300D6] text-white p-2 rounded-lg transition-colors cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {/* Download Button */}
                      <Button
                        onClick={() => downloadQRCode(`https://api.qrserver.com/v1/create-qr-code/?size=500x500&color=20-18-24&data=${encodeURIComponent(shareUrl)}`)}
                        className="w-full bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 text-white dark:text-zinc-900 font-black text-xs uppercase tracking-wider py-4.5 rounded-xl border border-zinc-200/10 dark:border-zinc-800/30 flex items-center justify-center gap-1.5 transition-transform active:scale-[0.98]"
                      >
                        <Download className="w-4 h-4" />
                        <span>Baixar Imagem QR Code</span>
                      </Button>
                    </div>
                  </div>
                </div>
              </Card>
            </motion.div>
          )}

          {view === 'masterclass' && (
            <motion.div
              key="masterclass"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="space-y-12 py-8"
            >
              <div className="flex items-center justify-between gap-4">
                <Button 
                  variant="ghost" 
                  onClick={() => {
                    if (selectedMasterclass) {
                      setSelectedMasterclass(null);
                    } else {
                      setView('shop');
                    }
                  }}
                  className="text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 border border-zinc-200 dark:border-zinc-800 rounded-full px-6"
                >
                  ← {selectedMasterclass ? 'Voltar para Lista' : 'Voltar para Loja'}
                </Button>
                <div className="h-10 w-10 md:h-12 md:w-12 rounded-full overflow-hidden bg-white dark:bg-zinc-900 p-1 ring-1 ring-zinc-200 dark:ring-zinc-800">
                  <img src="https://i.ibb.co/WpdzQc0m/Untitled-design-1.jpg" alt="IMO" className="w-full h-full object-cover" />
                </div>
              </div>

              {!selectedMasterclass ? (
                <div className="space-y-12">
                  <div className="text-center space-y-4">
                    <h3 className="text-3xl md:text-5xl font-black text-zinc-900 dark:text-zinc-100 uppercase tracking-tight">
                      Conteúdo <span className="text-[#9D00FF]">Gratuito</span>
                    </h3>
                    <p className="text-zinc-500 dark:text-zinc-400 text-lg max-w-2xl mx-auto font-medium">
                      Materiais e recursos exclusivos para sua jornada musical.
                    </p>
                  </div>

                  {/* Tabs system */}
                  <div className="flex justify-center border-b border-zinc-200 dark:border-zinc-800 max-w-md mx-auto mb-8">
                    <button
                      onClick={() => setFreeContentTab('videos')}
                      className={`px-8 py-3 font-bold text-sm uppercase tracking-wider border-b-2 transition-all ${
                        freeContentTab === 'videos'
                          ? 'border-[#9D00FF] text-[#9D00FF]'
                          : 'border-transparent text-zinc-500 hover:text-zinc-950 dark:hover:text-zinc-100'
                      }`}
                    >
                      🎓 Masterclasses
                    </button>
                    <button
                      onClick={() => setFreeContentTab('games')}
                      className={`px-8 py-3 font-bold text-sm uppercase tracking-wider border-b-2 transition-all ${
                        freeContentTab === 'games'
                          ? 'border-[#9D00FF] text-[#9D00FF]'
                          : 'border-transparent text-zinc-500 hover:text-zinc-950 dark:hover:text-zinc-100'
                      }`}
                    >
                      🎮 Jogos Musicais
                    </button>
                  </div>

                  {freeContentTab === 'videos' ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 max-w-5xl mx-auto">
                    {/* Musicalização Infantil Button */}
                    <motion.div
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      onClick={() => setSelectedMasterclass('musicalizacao')}
                      className="cursor-pointer group relative aspect-video rounded-[32px] overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-xl"
                    >
                      <img 
                        src={masterclasses.musicalizacao.cover} 
                        alt="Masterclass Musicalização Infantil" 
                        className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700 opacity-90 group-hover:opacity-100"
                        referrerPolicy="no-referrer"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent flex flex-col justify-end p-8">
                        <div className="space-y-2">
                          <span className="bg-[#9D00FF] text-white text-[10px] font-black px-3 py-1 rounded-full uppercase tracking-[0.2em] shadow-lg">
                            Destaque
                          </span>
                          <h4 className="text-2xl font-black text-white uppercase tracking-tight leading-tight">
                            Musicalização <br /> Infantil
                          </h4>
                        </div>
                      </div>
                    </motion.div>

                    {/* Trajetória de Vida Button */}
                    <motion.div
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      onClick={() => setSelectedMasterclass('trajetoria')}
                      className="cursor-pointer group relative aspect-video rounded-[32px] overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-xl"
                    >
                      <img 
                        src={masterclasses.trajetoria.cover} 
                        alt="Masterclass Trajetória de Vida" 
                        className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700 opacity-90 group-hover:opacity-100"
                        referrerPolicy="no-referrer"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent flex flex-col justify-end p-8">
                        <div className="space-y-2">
                          <span className="bg-blue-600 text-white text-[10px] font-black px-3 py-1 rounded-full uppercase tracking-[0.2em] shadow-lg">
                            Biografia
                          </span>
                          <h4 className="text-2xl font-black text-white uppercase tracking-tight leading-tight">
                            Minha <br /> Trajetória
                          </h4>
                        </div>
                      </div>
                    </motion.div>

                    {/* Grupo Melodia Eterna Button */}
                    <motion.div
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      onClick={() => setSelectedMasterclass('melodiaeterna')}
                      className="cursor-pointer group relative aspect-video rounded-[32px] overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-xl"
                    >
                      <img 
                        src={masterclasses.melodiaeterna.cover} 
                        alt="Masterclass Grupo Melodia Eterna" 
                        className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700 opacity-90 group-hover:opacity-100"
                        referrerPolicy="no-referrer"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent flex flex-col justify-end p-8">
                        <div className="space-y-2">
                          <span className="bg-[#00FFFF] text-black text-[10px] font-black px-3 py-1 rounded-full uppercase tracking-[0.2em] shadow-lg">
                            Melodia Eterna
                          </span>
                          <h4 className="text-2xl font-black text-white uppercase tracking-tight leading-tight">
                            Melodia <br /> Eterna
                          </h4>
                        </div>
                      </div>
                    </motion.div>

                    {/* Teclado Masterclass Button */}
                    <motion.div
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      onClick={() => setSelectedMasterclass('teclado')}
                      className="cursor-pointer group relative aspect-video rounded-[32px] overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-xl"
                    >
                      <img 
                        src={masterclasses.teclado.cover} 
                        alt="Masterclass Teclado" 
                        className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700 opacity-90 group-hover:opacity-100"
                        referrerPolicy="no-referrer"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent flex flex-col justify-end p-8">
                        <div className="space-y-2">
                          <span className="bg-purple-600 text-white text-[10px] font-black px-3 py-1 rounded-full uppercase tracking-[0.2em] shadow-lg">
                            Teclado
                          </span>
                          <h4 className="text-2xl font-black text-white uppercase tracking-tight leading-tight">
                            Apostila <br /> de Teclado
                          </h4>
                        </div>
                      </div>
                    </motion.div>

                    {/* Teoria Musical Masterclass Button */}
                    <motion.div
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      onClick={() => setSelectedMasterclass('teoria')}
                      className="cursor-pointer group relative aspect-video rounded-[32px] overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-xl"
                    >
                      <img 
                        src={masterclasses.teoria.cover} 
                        alt="Masterclass Teoria Musical" 
                        className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700 opacity-90 group-hover:opacity-100"
                        referrerPolicy="no-referrer"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent flex flex-col justify-end p-8">
                        <div className="space-y-2">
                          <span className="bg-emerald-600 text-white text-[10px] font-black px-3 py-1 rounded-full uppercase tracking-[0.2em] shadow-lg">
                            Teoria
                          </span>
                          <h4 className="text-2xl font-black text-white uppercase tracking-tight leading-tight">
                            Teoria <br /> Musical
                          </h4>
                        </div>
                      </div>
                    </motion.div>

                    {/* Violão e Guitarra Masterclass Button */}
                    <motion.div
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      onClick={() => setSelectedMasterclass('violao')}
                      className="cursor-pointer group relative aspect-video rounded-[32px] overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-xl"
                    >
                      <img 
                        src={masterclasses.violao.cover} 
                        alt="Masterclass Violão e Guitarra" 
                        className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700 opacity-90 group-hover:opacity-100"
                        referrerPolicy="no-referrer"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent flex flex-col justify-end p-8">
                        <div className="space-y-2">
                          <span className="bg-orange-600 text-white text-[10px] font-black px-3 py-1 rounded-full uppercase tracking-[0.2em] shadow-lg">
                            Cordas
                          </span>
                          <h4 className="text-2xl font-black text-white uppercase tracking-tight leading-tight">
                            Violão e <br /> Guitarra
                          </h4>
                        </div>
                      </div>
                    </motion.div>

                    {/* Guitarra Master Masterclass Button */}
                    <motion.div
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      onClick={() => setSelectedMasterclass('guitarra_master')}
                      className="cursor-pointer group relative aspect-video rounded-[32px] overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-xl"
                    >
                      <img 
                        src={masterclasses.guitarra_master.cover} 
                        alt="Masterclass Guitarra Master" 
                        className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700 opacity-90 group-hover:opacity-100"
                        referrerPolicy="no-referrer"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent flex flex-col justify-end p-8">
                        <div className="space-y-2">
                          <span className="bg-blue-800 text-white text-[10px] font-black px-3 py-1 rounded-full uppercase tracking-[0.2em] shadow-lg">
                            Guitarra Master
                          </span>
                          <h4 className="text-2xl font-black text-white uppercase tracking-tight leading-tight">
                            Guitarra <br /> Nível 1
                          </h4>
                        </div>
                      </div>
                    </motion.div>

                    {/* Guitarra Master 2 Masterclass Button */}
                    <motion.div
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      onClick={() => setSelectedMasterclass('guitarra_master_2')}
                      className="cursor-pointer group relative aspect-video rounded-[32px] overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-xl"
                    >
                      <img 
                        src={masterclasses.guitarra_master_2.cover} 
                        alt="Masterclass Guitarra Master Nível 2" 
                        className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700 opacity-90 group-hover:opacity-100"
                        referrerPolicy="no-referrer"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent flex flex-col justify-end p-8">
                        <div className="space-y-2">
                          <span className="bg-blue-600 text-white text-[10px] font-black px-3 py-1 rounded-full uppercase tracking-[0.2em] shadow-lg">
                            Guitarra Master
                          </span>
                          <h4 className="text-2xl font-black text-white uppercase tracking-tight leading-tight">
                            Guitarra <br /> Nível 2
                          </h4>
                        </div>
                      </div>
                    </motion.div>

                    {/* Guitarra Master 3 Masterclass Button */}
                    <motion.div
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      onClick={() => setSelectedMasterclass('guitarra_master_3')}
                      className="cursor-pointer group relative aspect-video rounded-[32px] overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-xl"
                    >
                      <img 
                        src={masterclasses.guitarra_master_3.cover} 
                        alt="Masterclass Guitarra Master Nível 3" 
                        className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700 opacity-90 group-hover:opacity-100"
                        referrerPolicy="no-referrer"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent flex flex-col justify-end p-8">
                        <div className="space-y-2">
                          <span className="bg-blue-400 text-white text-[10px] font-black px-3 py-1 rounded-full uppercase tracking-[0.2em] shadow-lg">
                            Guitarra Master
                          </span>
                          <h4 className="text-2xl font-black text-white uppercase tracking-tight leading-tight">
                            Guitarra <br /> Nível 3
                          </h4>
                        </div>
                      </div>
                    </motion.div>

                    {/* Guitarra Master 4 Masterclass Button */}
                    <motion.div
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      onClick={() => setSelectedMasterclass('guitarra_master_4')}
                      className="cursor-pointer group relative aspect-video rounded-[32px] overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-xl"
                    >
                      <img 
                        src={masterclasses.guitarra_master_4.cover} 
                        alt="Masterclass Guitarra Master Nível 4" 
                        className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700 opacity-90 group-hover:opacity-100"
                        referrerPolicy="no-referrer"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent flex flex-col justify-end p-8">
                        <div className="space-y-2">
                          <span className="bg-blue-200 text-black text-[10px] font-black px-3 py-1 rounded-full uppercase tracking-[0.2em] shadow-lg">
                            Guitarra Master
                          </span>
                          <h4 className="text-2xl font-black text-white uppercase tracking-tight leading-tight">
                            Guitarra <br /> Nível 4
                          </h4>
                        </div>
                      </div>
                    </motion.div>

                    {/* Placeholder for future masterclasses */}
                    <div className="aspect-video rounded-[32px] border-2 border-dashed border-zinc-200 dark:border-zinc-800 flex flex-col items-center justify-center text-center p-8 space-y-4">
                      <div className="h-12 w-12 rounded-full bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center text-zinc-400">
                        <Video className="h-6 w-6" />
                      </div>
                      <div>
                        <p className="text-zinc-900 dark:text-zinc-100 font-bold uppercase text-sm">Novas Aulas em Breve</p>
                        <p className="text-zinc-500 text-xs">Fique ligado para os próximos conteúdos exclusivos.</p>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="max-w-4xl mx-auto space-y-8">
                    <Card className="bg-zinc-900 border-zinc-800 overflow-hidden rounded-[32px] shadow-2xl">
                      <div className="grid md:grid-cols-2">
                        <div className="aspect-video md:aspect-auto bg-zinc-800 relative group overflow-hidden">
                          <img 
                            src="https://i.ibb.co/WpdzQc0m/Untitled-design-1.jpg" 
                            alt="Jogos Musicais IMO" 
                            className="w-full h-full object-cover opacity-80 group-hover:opacity-100 transition-opacity duration-500"
                            referrerPolicy="no-referrer"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-zinc-900 via-transparent to-transparent" />
                          <div className="absolute top-4 left-4 bg-emerald-600 text-white text-xs font-black px-4 py-1.5 rounded-full shadow-lg flex items-center gap-1.5 uppercase tracking-wider">
                            <Gamepad2 className="h-4 w-4" /> 100% Gratuito
                          </div>
                        </div>
                        <div className="p-8 md:p-12 flex flex-col justify-center space-y-6 text-left">
                          <div className="space-y-4">
                            <h4 className="text-2xl font-black text-white uppercase tracking-tight">
                              Jogos Musicais Pedagógicos 🎮
                            </h4>
                            <p className="text-zinc-300 text-sm leading-relaxed font-semibold">
                              Aprenda teoria musical, harmonia e leitura de notas brincando! Nossa coleção de jogos pedagógicos foi desenvolvida para tornar seu aprendizado de música lúdico, dinâmico e extremamente divertido.
                            </p>
                            <div className="border-l-2 border-[#00FFFF] pl-4 space-y-3">
                              <p className="text-zinc-400 text-xs leading-relaxed uppercase tracking-wider font-bold">
                                O que você vai encontrar na pasta:
                              </p>
                              <ul className="space-y-2 text-xs text-zinc-300 font-bold">
                                <li className="flex items-center gap-2 font-black">
                                  <div className="w-1.5 h-1.5 rounded-full bg-[#00FFFF]" />
                                  Atividades para fixação de notas e pauta
                                </li>
                                <li className="flex items-center gap-2 font-black">
                                  <div className="w-1.5 h-1.5 rounded-full bg-[#00FFFF]" />
                                  Jogos rítmicos interativos e divertidos
                                </li>
                                <li className="flex items-center gap-2 font-black">
                                  <div className="w-1.5 h-1.5 rounded-full bg-[#00FFFF]" />
                                  Baralhos de acordes e cartões de memorização (flashcards)
                                </li>
                                <li className="flex items-center gap-2 font-black">
                                  <div className="w-1.5 h-1.5 rounded-full bg-[#00FFFF]" />
                                  Recursos prontos para imprimir ou jogar online
                                </li>
                              </ul>
                            </div>
                          </div>

                          <Button 
                            onClick={() => window.open(`https://drive.google.com/drive/folders/1kca-mF3Ahubqm3ggBvU5YXVdk1GuOfSQ?usp=drive_link`, "_blank")}
                            className="w-full bg-[#00FFFF] hover:bg-[#00E5FF] text-black font-black py-6 rounded-2xl text-xs md:text-sm shadow-[0_0_20px_rgba(0,255,255,0.2)] transition-all duration-300 uppercase tracking-widest flex items-center justify-center gap-2"
                          >
                            <FolderOpen className="h-5 w-5" />
                            ABRIR PASTA DE JOGOS NO DRIVE
                          </Button>
                        </div>
                      </div>
                    </Card>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                      <div className="p-6 rounded-3xl bg-zinc-900/50 border border-zinc-800 text-center space-y-3">
                        <span className="text-3xl">🧩</span>
                        <h5 className="font-bold text-zinc-100 text-sm uppercase">Lúdico e Eficaz</h5>
                        <p className="text-zinc-500 font-semibold text-xs leading-relaxed">
                          A melhor metodologia para crianças e iniciantes fixarem conceitos teóricos complexos sem cansaço.
                        </p>
                      </div>
                      <div className="p-6 rounded-3xl bg-zinc-900/50 border border-zinc-800 text-center space-y-3">
                        <span className="text-3xl">🎯</span>
                        <h5 className="font-bold text-zinc-100 text-sm uppercase">Foco e Coordenação</h5>
                        <p className="text-zinc-500 font-semibold text-xs leading-relaxed">
                          Desenvolva percepção auditiva, divisão rítmica e agilidade na leitura de forma natural e instintiva.
                        </p>
                      </div>
                      <div className="p-6 rounded-3xl bg-zinc-900/50 border border-zinc-800 text-center space-y-3">
                        <span className="text-3xl">👨‍👩‍👧‍👦</span>
                        <h5 className="font-bold text-zinc-100 text-sm uppercase">Família ou Individual</h5>
                        <p className="text-[#333333] dark:text-zinc-400 font-semibold text-xs leading-relaxed">
                          Divirta-se em família ou treine individualmente para acelerar seus resultados nas aulas regulares de música.
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
              ) : (
                <div className="space-y-12">
                  <div className="text-center space-y-4">
                    <h3 className="text-3xl md:text-5xl font-black text-zinc-900 dark:text-zinc-100 uppercase tracking-tight">
                      Masterclass: <span className="text-[#9D00FF]">{masterclasses[selectedMasterclass as keyof typeof masterclasses].title}</span>
                    </h3>
                    <p className="text-zinc-500 dark:text-zinc-400 text-lg max-w-2xl mx-auto font-medium">
                      {masterclasses[selectedMasterclass as keyof typeof masterclasses].description}
                    </p>
                  </div>

                  {/* Masterclass Content */}
                  <div className="max-w-5xl mx-auto space-y-12">
                    {/* Main Video Section */}
                    <Card className="overflow-hidden border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 rounded-[32px] shadow-2xl">
                      <div className="grid lg:grid-cols-3 gap-0">
                        <div className="lg:col-span-2 aspect-video bg-black relative group">
                          <iframe 
                            src={masterclasses[selectedMasterclass as keyof typeof masterclasses].video} 
                            className="w-full h-full border-none"
                            title={`Vídeo Explicativo - ${masterclasses[selectedMasterclass as keyof typeof masterclasses].title}`}
                            allow="autoplay"
                          />
                        </div>
                        <div className="p-8 lg:p-10 flex flex-col justify-center space-y-8 bg-zinc-50 dark:bg-zinc-900/50">
                          <div className="space-y-4">
                            <div className="flex items-center gap-2 text-[#9D00FF]">
                              <Radio className="h-5 w-5 animate-pulse" />
                              <span className="text-xs font-black uppercase tracking-[0.2em]">Podcast Exclusivo</span>
                            </div>
                            <h4 className="text-xl font-bold text-zinc-900 dark:text-zinc-100 uppercase italic">
                              {masterclasses[selectedMasterclass as keyof typeof masterclasses].podcastTitle}
                            </h4>
                          </div>
                          
                          <div className="aspect-square w-full max-w-[200px] mx-auto lg:mx-0 rounded-2xl overflow-hidden shadow-lg ring-1 ring-zinc-200 dark:ring-zinc-800">
                            <img 
                              src={masterclasses[selectedMasterclass as keyof typeof masterclasses].cover} 
                              alt="Cover" 
                              className="w-full h-full object-cover"
                            />
                          </div>

                          <div className="rounded-xl overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
                            <iframe 
                              src={masterclasses[selectedMasterclass as keyof typeof masterclasses].podcast} 
                              className="w-full h-[150px] border-none"
                              title={`Podcast - ${masterclasses[selectedMasterclass as keyof typeof masterclasses].title}`}
                            />
                          </div>
                        </div>
                      </div>
                    </Card>

                    {/* PDF Sample Download Section */}
                    <div className="grid md:grid-cols-2 gap-8 items-center">
                      <div className="space-y-6">
                        <div className="space-y-2">
                          <h4 className="text-2xl font-black text-zinc-900 dark:text-zinc-100 uppercase tracking-tight">
                            Material de Apoio
                          </h4>
                          <p className="text-zinc-500 dark:text-zinc-400">
                            Baixe uma amostra e veja como o conteúdo é estruturado para facilitar o aprendizado.
                          </p>
                        </div>
                        <div className="space-y-4">
                          <Button 
                            onClick={() => window.open(masterclasses[selectedMasterclass as keyof typeof masterclasses].pdf, "_blank")}
                            className="w-full bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 hover:bg-zinc-800 dark:hover:bg-zinc-200 font-black py-8 px-10 rounded-2xl text-lg flex items-center gap-3 transition-all duration-300 shadow-xl active:scale-95"
                          >
                            <BookOpen className="h-6 w-6" />
                            BAIXAR AMOSTRA PDF
                          </Button>

                          {(masterclasses[selectedMasterclass as keyof typeof masterclasses] as any).ppt && (
                            <Button 
                              onClick={() => window.open((masterclasses[selectedMasterclass as keyof typeof masterclasses] as any).ppt, "_blank")}
                              className="w-full bg-orange-600 hover:bg-orange-700 text-white font-black py-8 px-10 rounded-2xl text-lg flex items-center gap-3 transition-all duration-300 shadow-xl active:scale-95"
                            >
                              <Presentation className="h-6 w-6" />
                              VER APRESENTAÇÃO (PPT)
                            </Button>
                          )}
                        </div>
                      </div>
                      <div className="aspect-[4/3] rounded-3xl overflow-hidden border border-zinc-200 dark:border-zinc-800 shadow-xl bg-white dark:bg-zinc-900 relative group cursor-pointer"
                           onClick={() => window.open(masterclasses[selectedMasterclass as keyof typeof masterclasses].video.replace('/preview', '/view'), "_blank")}>
                        <img 
                          src={masterclasses[selectedMasterclass as keyof typeof masterclasses].cover} 
                          alt={`${masterclasses[selectedMasterclass as keyof typeof masterclasses].title} Preview`} 
                          className="w-full h-full object-cover grayscale-[50%] group-hover:grayscale-0 transition-all duration-500"
                        />
                        <div className="absolute inset-0 bg-black/40 group-hover:bg-black/20 transition-all flex items-center justify-center">
                          <div className="w-20 h-20 rounded-full bg-white/20 backdrop-blur-md flex items-center justify-center border border-white/30 transform group-hover:scale-110 transition-transform">
                            <Video className="h-10 w-10 text-white fill-white" />
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="flex justify-center pt-8">
                    <Button
                      onClick={() => setView('shop')}
                      className="py-10 px-16 rounded-full border-2 border-[#9D00FF] bg-zinc-900 text-white font-black text-xl hover:bg-zinc-800 transition-all duration-300 shadow-2xl active:scale-95"
                    >
                      {masterclasses[selectedMasterclass as keyof typeof masterclasses].buttonText}
                    </Button>
                  </div>
                </div>
              )}
            </motion.div>
          )}

          {view === 'shop' && (
            <motion.div
              key="shop"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="space-y-12 py-8"
            >
              <div className="flex items-center justify-between gap-4 mb-8">
                <Button 
                  variant="ghost" 
                  onClick={() => setView('home')}
                  className="text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                >
                  ← Voltar
                </Button>
                <Button 
                  onClick={() => setView('classroom')}
                  className="bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 hover:bg-zinc-800 dark:hover:bg-zinc-200 font-bold rounded-full px-6"
                >
                  IR PRA SALA DE AULA
                </Button>
              </div>

              <div className="text-center space-y-6">
                <h3 className="text-2xl md:text-4xl font-black text-zinc-900 dark:text-zinc-100">
                  CONHEÇA NOSSOS VALORES!
                </h3>
                
                <div className="mx-[14%] md:mx-[20%] bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-[10px] p-4 shadow-sm">
                  <p className="text-zinc-900 dark:text-zinc-100 font-bold text-sm md:text-base">
                    Invista no seu talento com o melhor material didático online
                  </p>
                </div>

                <div className="max-w-2xl mx-auto pt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Button
                    onClick={() => {
                      setFreeContentTab('videos');
                      setView('masterclass');
                    }}
                    className="w-full py-8 rounded-2xl bg-blue-600 text-white hover:bg-blue-700 font-bold flex flex-col gap-2 h-auto shadow-lg transform hover:scale-105 transition-all"
                  >
                    <Video className="h-6 w-6" />
                    <div className="text-center">
                      <p className="text-xs opacity-70">CONTEÚDO GRATUITO</p>
                      <p className="text-base font-black">🎓 MASTERCLASSES EM VÍDEO</p>
                    </div>
                  </Button>

                  <Button
                    onClick={() => {
                      setFreeContentTab('games');
                      setView('masterclass');
                    }}
                    className="w-full py-8 rounded-2xl bg-emerald-600 text-white hover:bg-emerald-700 font-bold flex flex-col gap-2 h-auto shadow-lg transform hover:scale-105 transition-all"
                  >
                    <Gamepad2 className="h-6 w-6" />
                    <div className="text-center">
                      <p className="text-xs opacity-70">CONTEÚDO GRATUITO</p>
                      <p className="text-base font-black">🎮 JOGOS MUSICAIS (NOVO)</p>
                    </div>
                  </Button>
                </div>
              </div>

              {/* Section: Iniciação e Teoria */}
              <div className="space-y-8">
                <div className="flex items-center gap-4">
                  <div className="h-px flex-1 bg-zinc-200 dark:bg-zinc-800" />
                  <h4 className="text-xl font-black text-zinc-900 dark:text-zinc-100 uppercase tracking-tight">
                    Iniciação e Teoria
                  </h4>
                  <div className="h-px flex-1 bg-zinc-200 dark:bg-zinc-800" />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-2xl mx-auto">
                  {(tracks.reduce((acc: any[], track) => [...acc, ...track.books], []))
                    .filter(book => ["musicalizacao", "teoria"].includes(book.id))
                    .map((book) => {
                      const price = book.id === "musicalizacao" 
                        ? "R$ 96,90"
                        : "R$ 56,90";
                      
                      const displayTitle = book.id === "teoria" ? "Teoria Musical" : book.title;

                      return (
                        <div key={`shop-${book.id}`} className="space-y-4 group w-full">
                          <div className={`${book.id === "musicalizacao" ? "aspect-video" : "aspect-[3/4]"} rounded-2xl overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 relative shadow-sm`}>
                            <ImageWithFallback 
                              src={book.cover} 
                              alt={book.title} 
                              fallbackTitle={book.title}
                              fallbackIcon={book.icon}
                              className={`w-full h-full ${book.id === "musicalizacao" ? "object-contain p-0" : "object-contain p-2"} transition-transform duration-500 group-hover:scale-105 dark:opacity-90`}
                            />
                          </div>
                          <div className="text-center space-y-3">
                            <p className="text-xs font-bold text-zinc-900 dark:text-zinc-100 line-clamp-1">{displayTitle}</p>
                            <div className="flex flex-col items-center">
                              <span className="text-lg font-black text-zinc-900 dark:text-zinc-100">{price}</span>
                            </div>
                            <Button 
                              onClick={() => window.open(book.paymentUrl || `https://wa.me/5511988322480?text=Olá Professor Ronan! Gostaria de liberar o acesso à apostila: ${displayTitle}`, "_blank")}
                              className="w-full bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 hover:bg-zinc-800 dark:hover:bg-zinc-200 font-black text-xs rounded-xl py-5 tracking-widest"
                            >
                              LIBERAR ACESSO
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                </div>
              </div>

              {/* Divider Line */}
              <div className="h-px w-full bg-zinc-200 dark:bg-zinc-800 my-12" />

              {/* Section: Guitarra Master */}
              <div className="space-y-8">
                <div className="flex items-center gap-4">
                  <div className="h-px flex-1 bg-zinc-200 dark:bg-zinc-800" />
                  <h4 className="text-xl font-black text-zinc-900 dark:text-zinc-100 uppercase tracking-tight">
                    Guitarra Master
                  </h4>
                  <div className="h-px flex-1 bg-zinc-200 dark:bg-zinc-800" />
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
                  {(tracks.reduce((acc: any[], track) => [...acc, ...track.books], []))
                    .filter(book => book.id.startsWith("guitarra") && book.id !== "guitarrateste")
                    .map((book) => {
                      const prices: Record<string, string> = {
                        "guitarra1": "R$ 39,90",
                        "guitarra2": "R$ 49,90",
                        "guitarra3": "R$ 59,90",
                        "guitarra4": "R$ 69,90"
                      };
                      
                      const price = prices[book.id];

                      return (
                        <div key={`shop-${book.id}`} className="space-y-4 group w-full">
                          <div className="aspect-[3/4] rounded-2xl overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 relative shadow-sm">
                            <ImageWithFallback 
                              src={book.cover} 
                              alt={book.title} 
                              fallbackTitle={book.title}
                              fallbackIcon={book.icon}
                              className="w-full h-full object-contain p-2 transition-transform duration-500 group-hover:scale-105 dark:opacity-90"
                            />
                          </div>
                          <div className="text-center space-y-3">
                            <p className="text-xs font-bold text-zinc-900 dark:text-zinc-100 line-clamp-1">{book.title}</p>
                            <div className="flex flex-col items-center">
                              <span className="text-lg font-black text-zinc-900 dark:text-zinc-100">{price}</span>
                            </div>
                            <Button 
                              onClick={() => window.open(book.paymentUrl || `https://wa.me/5511988322480?text=Olá Professor Ronan! Gostaria de liberar o acesso à apostila: ${book.title}`, "_blank")}
                              className="w-full bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 hover:bg-zinc-800 dark:hover:bg-zinc-200 font-black text-xs rounded-xl py-5 tracking-widest"
                            >
                              LIBERAR ACESSO
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                </div>
              </div>

              {/* Divider Line */}
              <div className="h-px w-full bg-zinc-200 dark:bg-zinc-800 my-12" />

              {/* Section: Teclado e Cordas Populares */}
              <div className="space-y-8">
                <div className="flex items-center gap-4">
                  <div className="h-px flex-1 bg-zinc-200 dark:bg-zinc-800" />
                  <h4 className="text-xl font-black text-zinc-900 dark:text-zinc-100 uppercase tracking-tight">
                    Teclado e Cordas Populares
                  </h4>
                  <div className="h-px flex-1 bg-zinc-200 dark:bg-zinc-800" />
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-6 max-w-5xl mx-auto">
                  {(tracks.reduce((acc: any[], track) => [...acc, ...track.books], []))
                    .filter(book => ["teclado", "edicaolimitada", "baixo", "ukulele"].includes(book.id))
                    .map((book) => {
                      let priceVal = "R$ 0,00";
                      let displayTitle = book.title;

                      if (book.id === "teclado") {
                        priceVal = "R$ 67,90";
                        displayTitle = "Apostila de Teclado";
                      } else if (book.id === "edicaolimitada") {
                        priceVal = "R$ 96,90";
                        displayTitle = "Apostila de Guitarra e Violão";
                      } else if (book.id === "baixo") {
                        priceVal = BAIXO_BOOK_PRICE;
                        displayTitle = "Apostila de Baixo Elétrico";
                      } else if (book.id === "ukulele") {
                        priceVal = UKULELE_BOOK_PRICE;
                        displayTitle = "Apostila de Ukulele";
                      }

                      return (
                        <div key={`shop-${book.id}`} className="space-y-4 group w-full">
                          <div className="aspect-[3/4] rounded-2xl overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 relative shadow-sm">
                            <ImageWithFallback 
                              src={book.cover} 
                              alt={book.title} 
                              fallbackTitle={book.title}
                              fallbackIcon={book.icon}
                              className="w-full h-full object-contain p-2 transition-transform duration-500 group-hover:scale-105 dark:opacity-90"
                            />
                          </div>
                          <div className="text-center space-y-3">
                            <p className="text-xs font-bold text-zinc-900 dark:text-zinc-100 line-clamp-1">{displayTitle}</p>
                            <div className="flex flex-col items-center">
                              <span className="text-lg font-black text-zinc-900 dark:text-zinc-100">{priceVal}</span>
                            </div>
                            <Button 
                              onClick={() => window.open(book.paymentUrl || `https://wa.me/5511988322480?text=Olá Professor Ronan! Gostaria de liberar o acesso à apostila: ${displayTitle}`, "_blank")}
                              className="w-full bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 hover:bg-zinc-800 dark:hover:bg-zinc-200 font-black text-xs rounded-xl py-5 tracking-widest"
                            >
                              LIBERAR ACESSO
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                </div>

                <div className="mt-12 p-6 rounded-2xl bg-zinc-900/50 border border-zinc-800 text-center max-w-2xl mx-auto">
                  <p className="text-zinc-400 text-sm">
                    Não recebeu sua apostila após o pagamento? 
                    <button 
                      onClick={() => window.open(`https://wa.me/5511988322480?text=Olá Professor Ronan! Fiz o pagamento da apostila mas ela não foi liberada. Meu e-mail é: ${user.email}`, "_blank")}
                      className="text-emerald-500 hover:text-emerald-400 font-bold ml-2 underline"
                    >
                      Clique aqui para suporte via WhatsApp
                    </button>
                  </p>
                </div>
              </div>

              {/* Divider */}
              <div
                id="shop-matriculas-section"
                ref={(el) => {
                  shopMatriculasSectionRef.current = el;
                  if (el && pendingScrollToMatriculasRef.current) {
                    pendingScrollToMatriculasRef.current = false;
                    requestAnimationFrame(() => {
                      el.scrollIntoView({ behavior: "smooth", block: "start" });
                    });
                  }
                }}
                className="flex items-center gap-4 py-8 scroll-mt-6"
              >
                <div className="h-px flex-1 bg-zinc-200 dark:bg-zinc-800" />
                <span className="text-zinc-400 dark:text-zinc-500 font-black tracking-[0.3em] text-xs">MATRICULE-SE JÁ</span>
                <div className="h-px flex-1 bg-zinc-200 dark:bg-zinc-800" />
              </div>

              {/* Section: Serviços e Mensalidades */}
              <div className="space-y-8">
                <div className="flex items-center gap-4">
                  <div className="h-px flex-1 bg-zinc-200 dark:bg-zinc-800" />
                  <h4 className="text-xl font-black text-zinc-900 dark:text-zinc-100 uppercase tracking-tight">
                    Serviços e Mensalidades
                  </h4>
                  <div className="h-px flex-1 bg-zinc-200 dark:bg-zinc-800" />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-8 max-w-6xl mx-auto">
                  {(tracks.reduce((acc: any[], track) => [...acc, ...track.books], []))
                    .filter(book => ["aulasavulsas", "mensalidade", "aulapresencial"].includes(book.id))
                    .map((book) => {
                      const priceVal = book.id === "aulasavulsas"
                        ? "R$ 69,90"
                        : book.id === "aulapresencial"
                          ? "R$ 200,00"
                          : "R$ 150,00";

                      const gradientClass = book.id === "mensalidade"
                        ? "from-blue-600 to-indigo-600"
                        : book.id === "aulapresencial"
                          ? "from-amber-500 to-orange-600"
                          : "from-emerald-600 to-teal-600";

                      const buttonLabel = book.id === "mensalidade"
                        ? "QUERO ME MATRICULAR"
                        : book.id === "aulapresencial"
                          ? "AGENDAR PRESENCIAL"
                          : "AGENDAR AULA";

                      return (
                        <Card key={`shop-${book.id}`} className="bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 overflow-hidden group hover:border-zinc-300 dark:hover:border-zinc-700 transition-all duration-500 shadow-sm flex flex-col justify-between">
                          <div>
                            <div className={`h-2 bg-gradient-to-r ${gradientClass}`} />
                            <CardHeader className="text-center pt-8">
                              <CardTitle className="text-2xl font-black text-zinc-900 dark:text-zinc-100 uppercase">{book.title}</CardTitle>
                              <p className="text-zinc-500 dark:text-zinc-400 text-sm">{book.description}</p>
                            </CardHeader>
                          </div>
                          <CardContent className="text-center space-y-6 pb-10 flex flex-col items-center justify-between flex-1">
                            <div className="space-y-1">
                              <p className="text-4xl font-black text-zinc-900 dark:text-zinc-100">{priceVal}</p>
                              {book.id === 'mensalidade' && (
                                <p className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold uppercase tracking-widest">
                                  BÔNUS: AO SE MATRICULAR, GANHE A APOSTILA DO SEU CURSO!
                                </p>
                              )}
                            </div>
                            <a
                              href={book.paymentUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="mt-auto inline-flex items-center justify-center w-full max-w-xs bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 hover:bg-zinc-800 dark:hover:bg-zinc-200 font-black py-4 px-6 rounded-2xl text-lg transition-colors"
                            >
                              {buttonLabel}
                            </a>
                          </CardContent>
                        </Card>
                      );
                    })}
                </div>
              </div>

            </motion.div>
          )}

          {view === 'other-services' && (
            <motion.div
              key="other-services"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="space-y-12 py-8"
            >
              <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
                <Button 
                  variant="ghost" 
                  onClick={() => setView('home')}
                  className="text-zinc-400 hover:text-zinc-100 cursor-pointer"
                >
                  <ArrowLeft className="h-4 w-4 mr-2" />
                  Voltar para Início
                </Button>
                <Button 
                  variant="ghost" 
                  onClick={() => setView('shop')}
                  className="text-zinc-400 hover:text-zinc-100 cursor-pointer"
                >
                  Ir para Seja VIP - Loja IMO →
                </Button>
              </div>

              <div className="text-center space-y-4">
                <h3 className="text-3xl md:text-5xl font-black text-zinc-900 dark:text-zinc-100" translate="no">
                  OUTROS SERVIÇOS IMO
                </h3>
                <p className="text-zinc-500 dark:text-zinc-400 text-lg max-w-2xl mx-auto">
                  Cada serviço possui sua própria página dedicada. Escolha abaixo para ver detalhes completos.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-5xl mx-auto">
                {[
                  {
                    viewId: 'service-maya' as const,
                    title: "MAYA IA",
                    tag: "Assistente 24/7",
                    summary: "Sua assistente inteligente com Inteligência Artificial para ajudar nos estudos, tirar dúvidas e conversar sobre qualquer assunto.",
                    highlights: ["Respostas instantâneas", "Esclarece qualquer assunto", "Suporte inteligente 24/7"],
                    icon: <Sparkles className="h-7 w-7 text-[#c084fc]" />,
                    color: "bg-[#9D00FF]/15 text-[#c084fc]",
                    buttonText: "ABRIR PÁGINA MAYA IA"
                  },
                  {
                    viewId: 'service-shows' as const,
                    title: "SHOWS E EVENTOS",
                    tag: "Valor sob consulta",
                    summary: "Contratação do Prof. Ronan Barbosa para apresentações de Guitarra Instrumental, Workshops, Gravações e participações em Bandas.",
                    highlights: ["Guitarra Instrumental", "Workshops & Masterclasses", "Gravações & Shows"],
                    icon: <Music className="h-7 w-7 text-amber-400" />,
                    color: "bg-amber-500/15 text-amber-400",
                    buttonText: "ABRIR PÁGINA SHOWS E EVENTOS"
                  },
                  {
                    viewId: 'service-arranjos' as const,
                    title: "ARRANJOS MUSICAIS",
                    tag: "A partir de R$ 150,00",
                    summary: "Arranjos musicais personalizados, desenvolvidos com base em teoria musical, harmonia e estética técnica.",
                    highlights: ["Arranjo personalizado", "Estilo Profissional", "Execução Real"],
                    icon: <FileText className="h-7 w-7 text-emerald-400" />,
                    color: "bg-emerald-500/15 text-emerald-400",
                    buttonText: "ABRIR PÁGINA ARRANJOS"
                  },
                  {
                    viewId: 'service-melodia' as const,
                    title: "GRUPO MUSICAL MELODIA ETERNA",
                    tag: "Cerimônias e Eventos",
                    summary: "Experiência musical única para cerimônias e casamentos, unindo sensibilidade, elegância e repertório 100% personalizado.",
                    highlights: ["Música para cortejos", "Repertório Clássico e Gospel", "Formação com músicos experientes"],
                    icon: <Star className="h-7 w-7 text-[#00FFFF]" />,
                    color: "bg-[#00FFFF]/15 text-[#00FFFF]",
                    buttonText: "ABRIR PÁGINA MELODIA ETERNA"
                  },
                  {
                    viewId: 'service-vs' as const,
                    title: "VENDAS DE VS",
                    tag: "Playbacks Pré-Gravados",
                    summary: "Transforme sua apresentação com playbacks profissionais! Áudio de alta qualidade para tocar ao vivo como uma banda completa.",
                    highlights: ["Áudio de alta qualidade", "Diversos estilos musicais", "Prontos para usar"],
                    icon: <Radio className="h-7 w-7 text-rose-400" />,
                    color: "bg-rose-500/15 text-rose-400",
                    buttonText: "ABRIR PÁGINA VENDAS DE VS",
                    fullWidth: true
                  }
                ].map((service) => (
                  <Card key={service.viewId} className={`bg-zinc-900 border-zinc-800 hover:border-zinc-700 transition-all duration-300 flex flex-col justify-between rounded-3xl ${service.fullWidth ? 'md:col-span-2' : ''}`}>
                    <CardHeader className="space-y-4">
                      <div className="flex items-center justify-between gap-3">
                        <div className={`w-14 h-14 rounded-2xl ${service.color} flex items-center justify-center shrink-0`}>
                          {service.icon}
                        </div>
                        <span className="text-xs font-black uppercase tracking-wider text-zinc-400 tabular-nums">
                          {service.tag}
                        </span>
                      </div>
                      <CardTitle className="text-xl font-black text-zinc-100">{service.title}</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-6 flex-1 flex flex-col justify-between">
                      <div className="space-y-4 text-zinc-300 text-sm leading-relaxed">
                        <p>{service.summary}</p>
                        <ul className="space-y-1.5 text-xs font-bold uppercase tracking-wider text-zinc-400">
                          {service.highlights.map((h) => (
                            <li key={h} className="flex items-center gap-2">
                              <CheckCircle className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                              <span>{h}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                      <Button 
                        onClick={() => setView(service.viewId)}
                        className="w-full bg-zinc-100 text-zinc-900 hover:bg-white font-black rounded-xl py-6 mt-auto cursor-pointer"
                      >
                        <span>{service.buttonText}</span>
                        <ArrowRight className="h-4 w-4 ml-2" />
                      </Button>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </motion.div>
          )}

          {/* Página Dedicada: Maya IA */}
          {view === 'service-maya' && (
            <motion.div
              key="service-maya"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="space-y-10 py-8 max-w-5xl mx-auto w-full"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Button variant="ghost" onClick={() => setView('home')} className="text-zinc-400 hover:text-white cursor-pointer">
                    <ArrowLeft className="h-4 w-4 mr-2" />
                    Voltar ao Início
                  </Button>
                  <Button variant="ghost" onClick={() => setView('other-services')} className="text-zinc-500 hover:text-zinc-200 cursor-pointer text-xs">
                    Todos os Serviços
                  </Button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {([
                    { id: 'service-maya', label: 'Maya IA' },
                    { id: 'service-shows', label: 'Shows e Eventos' },
                    { id: 'service-arranjos', label: 'Arranjos' },
                    { id: 'service-melodia', label: 'Melodia Eterna' },
                    { id: 'service-vs', label: 'Vendas de VS' }
                  ] as const).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setView(tab.id)}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer ${
                        view === tab.id
                          ? 'bg-[#9D00FF] text-white'
                          : 'bg-zinc-900 text-zinc-400 hover:text-white border border-zinc-800'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-[32px] bg-zinc-900 border border-zinc-800 p-8 md:p-12 space-y-8 shadow-2xl">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                  <div className="space-y-3 max-w-2xl">
                    <div className="inline-flex items-center gap-2 text-xs font-black uppercase tracking-[0.2em] text-[#c084fc]">
                      <Sparkles className="h-4 w-4" />
                      <span>Assistente Virtual Completa IMO</span>
                    </div>
                    <h2 className="text-3xl md:text-5xl font-black text-white tracking-tight uppercase">
                      Maya IA
                    </h2>
                    <p className="text-zinc-300 text-base md:text-lg leading-relaxed">
                      Sua assistente inteligente com Inteligência Artificial para ajudar nos seus estudos musicais, tirar dúvidas teóricas ou práticas e conversar sobre qualquer assunto de forma rápida.
                    </p>
                  </div>
                  <div className="w-20 h-20 rounded-3xl bg-[#9D00FF]/15 border border-[#9D00FF]/30 flex items-center justify-center shrink-0">
                    <Sparkles className="h-10 w-10 text-[#c084fc]" />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {[
                    { num: '01', title: 'Respostas Instantâneas', text: 'Tire dúvidas em segundos enquanto estuda seu instrumento ou revisa a apostila.' },
                    { num: '02', title: 'Qualquer Assunto', text: 'Apoio em teoria musical, escalas, harmonia, técnicas de estudo e temas gerais.' },
                    { num: '03', title: 'Suporte 24 Horas', text: 'Disponível 24/7 para acompanhar sua rotina de estudos no seu próprio ritmo.' }
                  ].map((item) => (
                    <div key={item.num} className="rounded-2xl bg-zinc-950/80 border border-zinc-800 p-6 space-y-2">
                      <span className="text-xs font-black text-[#c084fc] tracking-widest">{item.num}</span>
                      <h3 className="text-base font-black text-white uppercase">{item.title}</h3>
                      <p className="text-sm text-zinc-400 leading-relaxed">{item.text}</p>
                    </div>
                  ))}
                </div>

                <div className="pt-4 border-t border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-black uppercase tracking-widest text-zinc-400">Plataforma Integrada</p>
                    <p className="text-sm text-zinc-300 font-medium">Acesso direto pelo navegador em mayamasterapp.web.app</p>
                  </div>
                  <Button
                    onClick={() => window.open("https://mayamasterapp.web.app", "_blank")}
                    className="bg-[#9D00FF] hover:bg-[#8200d6] text-white font-black px-8 py-6 rounded-2xl text-sm uppercase tracking-wider cursor-pointer shrink-0"
                  >
                    <span>ACESSAR MAYA IA</span>
                    <ExternalLink className="h-4 w-4 ml-2" />
                  </Button>
                </div>
              </div>
            </motion.div>
          )}

          {/* Página Dedicada: Shows e Eventos */}
          {view === 'service-shows' && (
            <motion.div
              key="service-shows"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="space-y-10 py-8 max-w-5xl mx-auto w-full"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Button variant="ghost" onClick={() => setView('home')} className="text-zinc-400 hover:text-white cursor-pointer">
                    <ArrowLeft className="h-4 w-4 mr-2" />
                    Voltar ao Início
                  </Button>
                  <Button variant="ghost" onClick={() => setView('other-services')} className="text-zinc-500 hover:text-zinc-200 cursor-pointer text-xs">
                    Todos os Serviços
                  </Button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {([
                    { id: 'service-maya', label: 'Maya IA' },
                    { id: 'service-shows', label: 'Shows e Eventos' },
                    { id: 'service-arranjos', label: 'Arranjos' },
                    { id: 'service-melodia', label: 'Melodia Eterna' },
                    { id: 'service-vs', label: 'Vendas de VS' }
                  ] as const).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setView(tab.id)}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer ${
                        view === tab.id
                          ? 'bg-amber-400 text-zinc-950'
                          : 'bg-zinc-900 text-zinc-400 hover:text-white border border-zinc-800'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              <Card className="bg-zinc-900 border-zinc-800 overflow-hidden rounded-[32px] shadow-2xl">
                <div className="grid md:grid-cols-2 items-stretch">
                  <div className="bg-zinc-950 relative overflow-hidden flex items-center justify-center">
                    <img
                      src="/assets/aistudio/O_Melhor_do_Rock_Nacional_1f352894.webp"
                      alt="Prof. Ronan Barbosa - O Melhor do Rock Nacional - Shows e Eventos"
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <div className="p-8 md:p-10 flex flex-col justify-between space-y-6">
                    <div className="space-y-4">
                      <div className="inline-flex items-center gap-2 text-xs font-black uppercase tracking-[0.2em] text-amber-400">
                        <Music className="h-4 w-4" />
                        <span>Prof. Ronan Barbosa</span>
                      </div>
                      <h2 className="text-3xl md:text-4xl font-black text-white tracking-tight uppercase">
                        Shows e Eventos
                      </h2>
                      <p className="text-zinc-300 text-base leading-relaxed">
                        Contratação do Prof. Ronan Barbosa para apresentações de Guitarra Instrumental, repertório especial <strong className="text-white">O Melhor do Rock Nacional</strong>, Workshops, Gravações profissionais e participações em Bandas e Eventos.
                      </p>
                    </div>

                    <div className="rounded-2xl bg-amber-500/10 border border-amber-500/30 px-6 py-4 flex items-center justify-between gap-4">
                      <div>
                        <p className="text-[11px] font-black uppercase tracking-widest text-amber-300">Investimento</p>
                        <p className="text-xl font-black text-white mt-0.5">Valor sob consulta</p>
                      </div>
                    </div>

                    <div className="space-y-3 pt-2 border-t border-zinc-800">
                      <p className="text-xs font-medium text-zinc-400">
                        Envie data, local e formato do evento diretamente pelo WhatsApp.
                      </p>
                      <Button
                        onClick={() => window.open("https://wa.me/5511988322480?text=Olá Professor Ronan! Gostaria de solicitar um orçamento para Shows e Eventos.", "_blank")}
                        className="w-full bg-amber-400 hover:bg-amber-300 text-zinc-950 font-black px-8 py-6 rounded-2xl text-sm uppercase tracking-wider cursor-pointer"
                      >
                        <MessageCircle className="h-4 w-4 mr-2" />
                        <span>SOLICITAR ORÇAMENTO</span>
                      </Button>
                    </div>
                  </div>
                </div>
              </Card>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {[
                  { num: '01', title: 'Guitarra Instrumental', text: 'Apresentações solo ou em conjunto com repertório técnico e expressivo para eventos.' },
                  { num: '02', title: 'Workshops & Masterclasses', text: 'Encontros presenciais ou online sobre técnica, improvisação, harmonia e método de estudo.' },
                  { num: '03', title: 'Gravações & Bandas', text: 'Participações em estúdio, gravação de linhas de guitarra e shows com bandas.' }
                ].map((item) => (
                  <div key={item.num} className="rounded-2xl bg-zinc-900 border border-zinc-800 p-6 space-y-2">
                    <span className="text-xs font-black text-amber-400 tracking-widest">{item.num}</span>
                    <h3 className="text-base font-black text-white uppercase">{item.title}</h3>
                    <p className="text-sm text-zinc-400 leading-relaxed">{item.text}</p>
                  </div>
                ))}
              </div>
            </motion.div>
          )}

          {/* Página Dedicada: Arranjos Musicais */}
          {view === 'service-arranjos' && (
            <motion.div
              key="service-arranjos"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="space-y-10 py-8 max-w-5xl mx-auto w-full"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Button variant="ghost" onClick={() => setView('home')} className="text-zinc-400 hover:text-white cursor-pointer">
                    <ArrowLeft className="h-4 w-4 mr-2" />
                    Voltar ao Início
                  </Button>
                  <Button variant="ghost" onClick={() => setView('other-services')} className="text-zinc-500 hover:text-zinc-200 cursor-pointer text-xs">
                    Todos os Serviços
                  </Button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {([
                    { id: 'service-maya', label: 'Maya IA' },
                    { id: 'service-shows', label: 'Shows e Eventos' },
                    { id: 'service-arranjos', label: 'Arranjos' },
                    { id: 'service-melodia', label: 'Melodia Eterna' },
                    { id: 'service-vs', label: 'Vendas de VS' }
                  ] as const).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setView(tab.id)}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer ${
                        view === tab.id
                          ? 'bg-emerald-500 text-zinc-950'
                          : 'bg-zinc-900 text-zinc-400 hover:text-white border border-zinc-800'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              <Card className="bg-zinc-900 border-zinc-800 overflow-hidden rounded-[32px] shadow-2xl">
                <div className="grid md:grid-cols-2 items-stretch">
                  <div className="bg-zinc-950 relative overflow-hidden flex items-center justify-center">
                    <img
                      src="/assets/aistudio/Partituras___Venda__Realize_Seu_Som_efa0946b.webp"
                      alt="Partituras à Venda - Arranjos Musicais - Realize seu som"
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <div className="p-8 md:p-10 flex flex-col justify-between space-y-6">
                    <div className="space-y-4">
                      <div className="inline-flex items-center gap-2 text-xs font-black uppercase tracking-[0.2em] text-emerald-400">
                        <FileText className="h-4 w-4" />
                        <span>Produção e Escrita Musical</span>
                      </div>
                      <h2 className="text-3xl md:text-4xl font-black text-white tracking-tight uppercase">
                        Arranjos Musicais
                      </h2>
                      <p className="text-zinc-300 text-base leading-relaxed">
                        Arranjos musicais e partituras personalizadas, desenvolvidas sob medida com base sólida em teoria musical, harmonia funcional e estética técnica para você tocar suas músicas favoritas com qualidade e clareza.
                      </p>
                    </div>

                    <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/30 px-6 py-4 flex items-center justify-between gap-4">
                      <div>
                        <p className="text-[11px] font-black uppercase tracking-widest text-emerald-300">Valor Inicial</p>
                        <p className="text-2xl font-black text-white mt-0.5 tabular-nums">A partir de R$ 150,00</p>
                      </div>
                    </div>

                    <div className="space-y-3 pt-2 border-t border-zinc-800">
                      <p className="text-xs font-medium text-zinc-400">
                        Conte qual música e formação deseja para receber o prazo e o orçamento exato pelo WhatsApp.
                      </p>
                      <Button
                        onClick={() => window.open("https://wa.me/5511988322480?text=Olá Professor Ronan! Gostaria de solicitar um orçamento para Arranjos Musicais.", "_blank")}
                        className="w-full bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-black px-8 py-6 rounded-2xl text-sm uppercase tracking-wider cursor-pointer"
                      >
                        <MessageCircle className="h-4 w-4 mr-2" />
                        <span>SOLICITAR ORÇAMENTO</span>
                      </Button>
                    </div>
                  </div>
                </div>
              </Card>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {[
                  { num: '01', title: 'Arranjo Personalizado', text: 'Criado conforme a formação instrumental, tonalidade e estilo que você precisa.' },
                  { num: '02', title: 'Estilo Profissional', text: 'Construção harmônica refinada com leitura clara e organização musical precisa.' },
                  { num: '03', title: 'Execução Real', text: 'Pensado na prática para soar natural ao vivo, em gravações ou em cultos e eventos.' }
                ].map((item) => (
                  <div key={item.num} className="rounded-2xl bg-zinc-900 border border-zinc-800 p-6 space-y-2">
                    <span className="text-xs font-black text-emerald-400 tracking-widest">{item.num}</span>
                    <h3 className="text-base font-black text-white uppercase">{item.title}</h3>
                    <p className="text-sm text-zinc-400 leading-relaxed">{item.text}</p>
                  </div>
                ))}
              </div>
            </motion.div>
          )}

          {/* Página Dedicada: Grupo Musical Melodia Eterna */}
          {view === 'service-melodia' && (
            <motion.div
              key="service-melodia"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="space-y-10 py-8 max-w-6xl mx-auto w-full"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Button variant="ghost" onClick={() => setView('home')} className="text-zinc-400 hover:text-white cursor-pointer">
                    <ArrowLeft className="h-4 w-4 mr-2" />
                    Voltar ao Início
                  </Button>
                  <Button variant="ghost" onClick={() => setView('other-services')} className="text-zinc-500 hover:text-zinc-200 cursor-pointer text-xs">
                    Todos os Serviços
                  </Button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {([
                    { id: 'service-maya', label: 'Maya IA' },
                    { id: 'service-shows', label: 'Shows e Eventos' },
                    { id: 'service-arranjos', label: 'Arranjos' },
                    { id: 'service-melodia', label: 'Melodia Eterna' },
                    { id: 'service-vs', label: 'Vendas de VS' }
                  ] as const).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setView(tab.id)}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer ${
                        view === tab.id
                          ? 'bg-[#00FFFF] text-zinc-950'
                          : 'bg-zinc-900 text-zinc-400 hover:text-white border border-zinc-800'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              <Card className="bg-zinc-900 border-zinc-800 overflow-hidden rounded-[32px] shadow-2xl">
                <div className="grid md:grid-cols-2">
                  <div className="aspect-video md:aspect-auto bg-zinc-800 relative group min-h-[300px]">
                    <img 
                      src="https://i.ibb.co/tpDMzKXg/Whats-App-Image-2026-04-14-at-08-57-08.jpg" 
                      alt="Grupo Musical Melodia Eterna" 
                      className="w-full h-full object-cover opacity-90 group-hover:opacity-100 transition-opacity duration-500"
                      referrerPolicy="no-referrer"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-zinc-900 via-transparent to-transparent" />
                  </div>
                  <div className="p-8 md:p-12 flex flex-col justify-center space-y-6">
                    <div className="space-y-3">
                      <span className="text-xs font-black uppercase tracking-[0.2em] text-[#00FFFF]">
                        Cerimônias & Momentos Marcantes
                      </span>
                      <h2 className="text-3xl md:text-4xl font-black text-white uppercase tracking-tight">
                        Grupo Musical Melodia Eterna
                      </h2>
                    </div>

                    <p className="text-zinc-100 text-lg leading-relaxed font-medium">
                      O Melodia Eterna oferece uma experiência musical única para cerimônias, unindo sensibilidade e elegância para eternizar o seu momento.
                    </p>
                    <p className="text-zinc-400 text-base leading-relaxed italic border-l-2 border-[#00FFFF] pl-4">
                      "O Melodia Eterna é formado por músicos experientes, apaixonados por música e por momentos que marcam vidas."
                    </p>
                    <p className="text-zinc-400 text-sm italic">
                      "Porque alguns momentos merecem ser eternos."
                    </p>

                    <Button 
                      onClick={() => window.open(`https://wa.me/5511988322480?text=Olá! Gostaria de solicitar um orçamento para o Grupo Melodia Eterna.`, "_blank")}
                      className="w-full bg-[#00FFFF] hover:bg-[#00E5FF] text-black font-black py-6 px-6 rounded-2xl text-sm shadow-[0_0_20px_rgba(0,255,255,0.2)] transition-all duration-300 uppercase tracking-widest flex items-center justify-center cursor-pointer"
                    >
                      <MessageCircle className="h-4 w-4 mr-2" />
                      <span>ORÇAMENTO VIA WHATSAPP</span>
                    </Button>
                  </div>
                </div>
              </Card>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="bg-zinc-900 border border-zinc-800 rounded-3xl p-8 space-y-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[#00FFFF]/15 flex items-center justify-center">
                      <Star className="h-5 w-5 text-[#00FFFF]" />
                    </div>
                    <h3 className="text-xl font-black text-white uppercase tracking-tight">Diferenciais</h3>
                  </div>
                  <ul className="space-y-3 text-sm text-zinc-300">
                    <li className="flex items-center gap-2.5">
                      <CheckCircle className="h-4 w-4 text-[#00FFFF] shrink-0" />
                      <span>Interpretação sensível e refinada</span>
                    </li>
                    <li className="flex items-center gap-2.5">
                      <CheckCircle className="h-4 w-4 text-[#00FFFF] shrink-0" />
                      <span>Harmonia perfeita entre os músicos</span>
                    </li>
                    <li className="flex items-center gap-2.5">
                      <CheckCircle className="h-4 w-4 text-[#00FFFF] shrink-0" />
                      <span>Arranjos elegantes</span>
                    </li>
                    <li className="flex items-center gap-2.5">
                      <CheckCircle className="h-4 w-4 text-[#00FFFF] shrink-0" />
                      <span>Postura profissional e pontualidade</span>
                    </li>
                    <li className="flex items-center gap-2.5">
                      <CheckCircle className="h-4 w-4 text-[#00FFFF] shrink-0" />
                      <span>Atenção total aos detalhes da cerimônia</span>
                    </li>
                    <li className="pt-2 font-bold text-zinc-100 border-t border-zinc-800">
                      Serviços: Música para cortejos (Padrinhos, Noivos, Alianças).
                    </li>
                  </ul>
                </div>

                <div className="bg-zinc-900 border border-zinc-800 rounded-3xl p-8 space-y-4 flex flex-col justify-between">
                  <div className="space-y-4">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-amber-500/15 flex items-center justify-center">
                        <Music className="h-5 w-5 text-amber-400" />
                      </div>
                      <h3 className="text-xl font-black text-white uppercase tracking-tight">Repertório</h3>
                    </div>
                    <ul className="space-y-3 text-sm text-zinc-300">
                      <li className="flex items-start gap-2.5">
                        <CheckCircle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
                        <span>Clássicos românticos, Trilhas de Filmes, Músicas Nacionais e Internacionais.</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <CheckCircle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
                        <span>Repertório Gospel Nacional e Internacional.</span>
                      </li>
                      <li className="pt-2 font-bold text-zinc-100 border-t border-zinc-800">
                        Tudo 100% personalizado para o casal.
                      </li>
                    </ul>
                  </div>

                  <div className="pt-4">
                    <Button 
                      onClick={() => window.open(`https://wa.me/5511988322480?text=Olá! Gostaria de solicitar um orçamento para o Grupo Melodia Eterna.`, "_blank")}
                      variant="outline"
                      className="w-full border-[#00FFFF]/40 text-[#00FFFF] hover:bg-[#00FFFF] hover:text-zinc-950 font-black py-5 rounded-xl text-xs uppercase tracking-wider cursor-pointer"
                    >
                      Consultar Disponibilidade de Data
                    </Button>
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {/* Página Dedicada: Vendas de VS (Playbacks Pré-Gravados) */}
          {view === 'service-vs' && (
            <motion.div
              key="service-vs"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="space-y-10 py-8 max-w-6xl mx-auto w-full"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Button variant="ghost" onClick={() => setView('home')} className="text-zinc-400 hover:text-white cursor-pointer">
                    <ArrowLeft className="h-4 w-4 mr-2" />
                    Voltar ao Início
                  </Button>
                  <Button variant="ghost" onClick={() => setView('other-services')} className="text-zinc-500 hover:text-zinc-200 cursor-pointer text-xs">
                    Todos os Serviços
                  </Button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {([
                    { id: 'service-maya', label: 'Maya IA' },
                    { id: 'service-shows', label: 'Shows e Eventos' },
                    { id: 'service-arranjos', label: 'Arranjos' },
                    { id: 'service-melodia', label: 'Melodia Eterna' },
                    { id: 'service-vs', label: 'Vendas de VS' }
                  ] as const).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setView(tab.id)}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer ${
                        view === tab.id
                          ? 'bg-rose-500 text-white'
                          : 'bg-zinc-900 text-zinc-400 hover:text-white border border-zinc-800'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              <Card className="bg-zinc-900 border-zinc-800 overflow-hidden rounded-[32px] shadow-2xl">
                <div className="grid md:grid-cols-2 items-stretch">
                  <div className="bg-zinc-950 relative overflow-hidden flex items-center justify-center p-2">
                    <img
                      src="/assets/aistudio/Playbacks_Profissionais_em_Destaque_b6d791ce.webp"
                      alt="VSs Pré-Gravados Playbacks Profissionais - Vendas de VS"
                      className="w-full h-full object-contain rounded-2xl"
                    />
                  </div>
                  <div className="p-8 md:p-10 flex flex-col justify-between space-y-6">
                    <div className="space-y-4">
                      <div className="inline-flex items-center gap-2 text-xs font-black uppercase tracking-[0.2em] text-rose-400">
                        <Radio className="h-4 w-4" />
                        <span>Vendas de VS · Playbacks Pré-Gravados</span>
                      </div>
                      <h2 className="text-2xl md:text-4xl font-black text-white tracking-tight uppercase leading-tight">
                        🎸 Transforme sua Apresentação com Playbacks Profissionais! 🎶
                      </h2>
                      <p className="text-zinc-200 text-base leading-relaxed font-medium">
                        Quer tocar ao vivo com a sensação de estar acompanhado por uma banda completa?
                      </p>
                      <p className="text-zinc-300 text-base leading-relaxed">
                        Com as <strong className="text-white">VSs (Playbacks Pré-Gravados)</strong>, você ganha mais qualidade, presença e profissionalismo nas suas apresentações!
                      </p>
                    </div>

                    <div className="rounded-2xl bg-zinc-950/90 border border-zinc-800 p-6 space-y-3">
                      <p className="text-sm font-black uppercase tracking-wider text-amber-400">
                        🔥 Vantagens:
                      </p>
                      <ul className="space-y-2.5 text-sm text-zinc-200">
                        {[
                          "Áudio de alta qualidade.",
                          "Diversos estilos musicais.",
                          "Prontos para usar.",
                          "Mais praticidade para seus shows.",
                          "Som envolvente para suas apresentações."
                        ].map((adv) => (
                          <li key={adv} className="flex items-center gap-2.5">
                            <CheckCircle className="h-4 w-4 text-emerald-400 shrink-0" />
                            <span>{adv}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="space-y-4 pt-2 border-t border-zinc-800">
                      <p className="text-sm text-zinc-200 font-bold leading-relaxed">
                        🎤 Ideal para músicos solo, bandas, igrejas, estúdios, eventos e apresentações em geral!
                      </p>
                      <p className="text-sm text-zinc-400 font-medium">
                        Não deixe sua música perder força por falta de acompanhamento!
                      </p>
                      <Button
                        onClick={() =>
                          window.open(
                            "https://wa.me/5511988322480?text=Olá Professor Ronan! Gostaria de fazer um orçamento para Vendas de VS (Playbacks Pré-Gravados).",
                            "_blank"
                          )
                        }
                        className="w-full bg-rose-500 hover:bg-rose-400 text-white font-black px-8 py-6 rounded-2xl text-sm uppercase tracking-wider cursor-pointer shadow-lg"
                      >
                        <MessageCircle className="h-4 w-4 mr-2" />
                        <span>📲 FAÇA SEU ORÇAMENTO!</span>
                      </Button>
                    </div>
                  </div>
                </div>
              </Card>
            </motion.div>
          )}

          {view === 'classroom' && (
            <motion.div
              key="classroom"
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 20 }}
              className="space-y-12 py-8"
            >
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 pb-6 border-b border-zinc-200/50 dark:border-zinc-800">
                <div className="flex items-center gap-4">
                  <Button 
                    variant="ghost" 
                    onClick={() => setView('home')}
                    className="text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                  >
                    ← Voltar
                  </Button>
                  <h2 className="text-2xl font-black text-zinc-900 dark:text-zinc-100 tracking-tight uppercase">Minha Sala de Aula</h2>
                </div>

                {/* Sliding tab selector for Study Schedule and Practice Tools inside Classroom */}
                <div className="flex flex-wrap bg-zinc-100 dark:bg-zinc-900 p-1 rounded-2xl border border-zinc-200/50 dark:border-zinc-800 w-fit shrink-0 gap-1">
                  <button
                    onClick={() => setClassroomTab('studio-books')}
                    className={`py-2 px-4 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap ${
                      classroomTab === 'studio-books'
                        ? 'bg-amber-500 text-black font-black shadow'
                        : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100'
                    }`}
                  >
                    🎵 Estúdio & Apostilas
                  </button>
                  <button
                    onClick={() => setClassroomTab('practice-tools')}
                    className={`py-2 px-4 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap ${
                      classroomTab === 'practice-tools'
                        ? 'bg-emerald-500 text-zinc-950 font-black shadow'
                        : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100'
                    }`}
                  >
                    🎼 Metrônomo & Afinador
                  </button>
                  <button
                    onClick={() => setClassroomTab('cifra-club')}
                    className={`py-2 px-4 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap ${
                      classroomTab === 'cifra-club'
                        ? 'bg-orange-500 text-zinc-950 font-black shadow'
                        : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100'
                    }`}
                  >
                    🎸 Cifra Club
                  </button>
                  <button
                    onClick={() => setClassroomTab('study-schedule')}
                    className={`py-2 px-4 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap ${
                      classroomTab === 'study-schedule'
                        ? 'bg-purple-600 text-white font-black shadow'
                        : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100'
                    }`}
                  >
                    📅 Cronograma de Estudos
                  </button>
                  <button
                    onClick={() => setClassroomTab('academic-calendar')}
                    className={`py-2 px-4 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap ${
                      classroomTab === 'academic-calendar'
                        ? 'bg-cyan-500 text-zinc-950 font-black shadow'
                        : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100'
                    }`}
                  >
                    🗓️ Calendário Acadêmico
                  </button>
                  {!isExclusiveSchoolStudent && (
                    <button
                      onClick={() => setView('english-imo')}
                      className="py-2 px-4 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap text-indigo-300 hover:text-white hover:bg-indigo-500/20"
                    >
                      Aulas de Inglês
                    </button>
                  )}
                </div>
              </div>

              {classroomTab === 'studio-books' ? (
                <div className="space-y-12">

              {/* Classroom Actions */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <Button
                  onClick={() => {
                    const SEU_NUMERO = "5511988322480"; 
                    const message = "Oi, sou aluno e vim pelo app!";
                    window.open(`https://wa.me/${SEU_NUMERO}?text=${encodeURIComponent(message)}`, "_blank");
                  }}
                  className="py-8 rounded-2xl bg-emerald-600 text-white hover:bg-emerald-700 font-bold flex flex-col gap-2 h-auto shadow-sm"
                >
                  <MessageCircle className="h-6 w-6" />
                  <div className="text-center">
                    <p className="text-xs opacity-70">SUPORTE VIP</p>
                    <p className="text-sm">AULAS EM TEMPO REAL</p>
                  </div>
                </Button>
                <Button
                  onClick={() => {
                    setView('masterclass');
                  }}
                  className="py-8 rounded-2xl bg-zinc-900 text-white hover:bg-zinc-800 font-bold flex flex-col gap-2 h-auto shadow-sm"
                >
                  <Video className="h-6 w-6" />
                  <div className="text-center">
                    <p className="text-xs opacity-70">CONTEÚDO EXTRA</p>
                    <p className="text-sm">ASSISTIR VIDEOAULAS</p>
                  </div>
                </Button>
              </div>

              {/* Estúdio Virtual IMO Card Section (Only visible to students!) */}
              {!hasConsoleAccess && (
                <div className="bg-gradient-to-br from-[#0c101f] via-[#080c18] to-[#04060c] rounded-[32px] border border-zinc-800 p-8 shadow-xl relative overflow-hidden space-y-6 text-left">
                  {/* Subtle design soundwave lines inside the card background */}
                  <div className="absolute right-6 top-6 flex items-end gap-1 opacity-20 pointer-events-none">
                    {[3,6,2,8,4,9,5].map((h, i) => (
                      <div key={i} className="w-1 bg-[#3b82f6] rounded-full" style={{ height: `${h * 3}px` }} />
                    ))}
                  </div>

                  <div className="space-y-2">
                    <span className="bg-[#9D00FF]/15 text-[#c178ff] border border-purple-500/10 px-4 py-1.5 rounded-full text-[10px] font-black tracking-widest uppercase inline-block">
                      Estúdio Musical HD
                    </span>
                    <h3 className="text-2xl font-black text-white tracking-tight">Estúdio Virtual IMO</h3>
                    <p className="text-zinc-400 text-xs max-w-2xl leading-relaxed">
                      Entre no estúdio para praticar no piano virtual integrado, treinar com metrônomo e reproduzir suas faixas de estudo, ou aguarde o convite em tempo real do seu professor para iniciar a aula.
                    </p>
                  </div>

                  <div className="pt-4 border-t border-[#0c101f] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="text-xs font-bold">
                      {isClassLive ? (
                        <span className="text-emerald-400 flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                          AULA INICIADA: O professor está na sala! Toque no botão para participar agora.
                        </span>
                      ) : (
                        <span className="text-blue-400 flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-full bg-blue-500" />
                          MODO LIVRE: O estúdio está disponível para você praticar e treinar!
                        </span>
                      )}
                    </div>

                    <Button
                      onClick={() => {
                        if (isClassLive && liveRoomData && liveRoomData.roomId) {
                          sessionStorage.setItem("imo_received_room_id", liveRoomData.roomId);
                          setReceivedRoomId(liveRoomData.roomId);
                        }
                        setShowStudentStudio(true);
                      }}
                      className={`font-extrabold px-6 py-4 rounded-xl text-xs uppercase tracking-wider flex items-center gap-2 shadow-lg hover:scale-105 transition-all duration-300 active:scale-95 border-none cursor-pointer text-white ${
                        isClassLive 
                          ? "bg-emerald-600 hover:bg-emerald-700 animate-bounce" 
                          : "bg-[#2563eb] hover:bg-blue-600"
                      }`}
                    >
                      <Video className="w-4 h-4" />
                      {isClassLive ? "Participar da Aula" : "Entrar para Praticar"}
                    </Button>
                  </div>
                </div>
              )}

              {/* Ferramentas de Estudo Solo: Metrônomo & Afinador */}
              <div className="rounded-[28px] bg-zinc-900/90 border border-zinc-800 p-6 md:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6 shadow-xl">
                <div className="space-y-2 max-w-2xl">
                  <p className="text-[11px] font-black uppercase tracking-[0.2em] text-emerald-400">
                    Prática Individual · Uso Livre 24h
                  </p>
                  <h3 className="text-xl md:text-2xl font-black text-white tracking-tight uppercase">
                    Metrônomo & Afinador de Estudo
                  </h3>
                  <p className="text-zinc-300 text-sm leading-relaxed">
                    Afine seu instrumento pelo microfone ou por som de referência e treine ritmo e velocidade com o metrônomo sempre que estiver estudando sozinho, sem depender de aula ao vivo.
                  </p>
                </div>
                <Button
                  type="button"
                  onClick={() => setClassroomTab('practice-tools')}
                  className="bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-black px-7 py-6 rounded-2xl text-xs uppercase tracking-wider shrink-0 cursor-pointer whitespace-nowrap"
                >
                  <Music className="h-4 w-4 mr-2" />
                  <span>Abrir Metrônomo e Afinador</span>
                </Button>
              </div>

              {/* Cifra Club: Busca de Cifras & Tablaturas */}
              <div className="rounded-[28px] bg-zinc-900/90 border border-zinc-800 p-6 md:p-8 space-y-5 shadow-xl">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
                  <div className="space-y-2 max-w-2xl">
                    <p className="text-[11px] font-black uppercase tracking-[0.2em] text-orange-400">
                      Cifras &amp; Tablaturas · Cifra Club Oficial
                    </p>
                    <h3 className="text-xl md:text-2xl font-black text-white tracking-tight uppercase">
                      Procurar Cifras no Cifra Club
                    </h3>
                    <p className="text-zinc-300 text-sm leading-relaxed">
                      Pesquise músicas, artistas e cifras direto pela sua Sala de Aula ou salve seu repertório semanal na aba Cifra Club.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 shrink-0">
                    <Button
                      type="button"
                      onClick={() => setClassroomTab('cifra-club')}
                      className="bg-orange-500 hover:bg-orange-400 text-zinc-950 font-black px-6 py-5 rounded-2xl text-xs uppercase tracking-wider cursor-pointer whitespace-nowrap"
                    >
                      <Search className="h-4 w-4 mr-2" />
                      <span>Abrir Área Cifra Club</span>
                    </Button>
                    <a
                      href="https://www.cifraclub.com.br/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-2xl bg-zinc-800 hover:bg-zinc-700 text-zinc-100 font-bold text-xs uppercase tracking-wider border border-zinc-700 transition-colors whitespace-nowrap"
                    >
                      <span>Site Oficial</span>
                      <ExternalLink className="h-4 w-4 text-orange-400" />
                    </a>
                  </div>
                </div>

                <form
                  action="https://www.cifraclub.com.br/"
                  method="get"
                  target="_blank"
                  onSubmit={(e) => {
                    const input = e.currentTarget.elements.namedItem("q") as HTMLInputElement | null;
                    if (!input || !input.value.trim()) {
                      e.preventDefault();
                      toast.info("Digite o nome da música ou artista para buscar no Cifra Club.");
                    }
                  }}
                  className="flex flex-col sm:flex-row gap-3 pt-1"
                >
                  <div className="relative flex-1">
                    <Search className="h-4 w-4 text-zinc-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      name="q"
                      placeholder="Buscar música ou artista no Cifra Club (ex: Evidências, Legião Urbana)..."
                      aria-label="Buscar música ou artista no Cifra Club"
                      className="w-full pl-11 pr-4 py-3 rounded-2xl bg-zinc-950 border border-zinc-700 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-orange-500/70 focus:border-orange-500 transition-all"
                    />
                  </div>
                  <Button
                    type="submit"
                    className="bg-white hover:bg-zinc-200 text-zinc-950 font-black px-6 py-3 h-auto rounded-2xl text-xs uppercase tracking-wider whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Buscar Cifra
                  </Button>
                </form>
              </div>

              {/* Books Gallery */}
              <div className="space-y-12">
                {(() => {
                  const filteredTracks = tracks
                    .filter(track => track.name !== "Serviços e Mensalidades")
                    .map(track => ({
                      ...track,
                      books: track.books.filter(book => {
                        const isSysAdmin = isAdmin || isSystemAdminEmail(user.email);
                        if (book.id === "musicalizacao" && !isSysAdmin) {
                          return false;
                        }
                        return isSysAdmin || hasFullBookAccess || userPurchasedBooks.includes(book.id);
                      })
                    }))
                    .filter(track => track.books.length > 0);

                  if (filteredTracks.length === 0) {
                    return (
                      <div className="text-center py-20 space-y-6 bg-white dark:bg-zinc-900 rounded-3xl border border-zinc-200 dark:border-zinc-800 shadow-sm">
                        <div className="inline-flex items-center justify-center w-20 h-20 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-400 dark:text-zinc-500">
                          <BookOpen className="h-10 w-10" />
                        </div>
                        <div className="space-y-2">
                          <p className="text-xl font-bold text-zinc-900 dark:text-zinc-100">Sua sala de aula está vazia.</p>
                          <p className="text-zinc-500 dark:text-zinc-400">Visite a Loja <span translate="no">IMO</span> para adquirir seus materiais.</p>
                        </div>
                        <Button 
                          onClick={() => setView('shop')}
                          className="bg-zinc-900 dark:bg-zinc-100 hover:bg-zinc-800 dark:hover:bg-zinc-200 text-white dark:text-zinc-900 font-bold px-8 py-6 rounded-2xl"
                        >
                          <span translate="no">IR PARA A LOJA IMO</span>
                        </Button>
                      </div>
                    );
                  }

                  return filteredTracks.map((track) => (
                    <div key={track.name} className="space-y-6">
                      <div className="flex items-center gap-3">
                        <div className="h-px flex-1 bg-zinc-200 dark:bg-zinc-800" />
                        <h3 className="text-sm font-bold text-zinc-500 dark:text-zinc-400 uppercase tracking-widest px-4 py-1 rounded-full border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-sm">
                          {track.name}
                        </h3>
                        <div className="h-px flex-1 bg-zinc-200 dark:bg-zinc-800" />
                      </div>
                      
                      <div className="flex flex-wrap justify-center md:justify-start gap-8 pb-4 overflow-x-auto scrollbar-hide">
                        {track.books.map((book, index) => {
                          const hasAccess = hasFullBookAccess || userPurchasedBooks.includes(book.id) || isSystemAdminEmail(user.email);
                          
                          return (
                            <motion.div
                              key={book.id}
                              initial={{ opacity: 0, y: 20 }}
                              animate={{ opacity: 1, y: 0 }}
                              transition={{ delay: index * 0.1 }}
                              whileHover={{ scale: 1.05 }}
                              whileTap={{ scale: 0.95 }}
                              className="w-[200px] shrink-0"
                            >
                              <Card
                                className={`${book.id === "musicalizacao" ? "aspect-video" : "aspect-[3/4]"} cursor-pointer transition-all duration-500 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-zinc-300 dark:hover:border-zinc-700 group shadow-sm overflow-hidden relative flex flex-col p-0 ${
                                  !hasAccess ? "opacity-75 grayscale-[0.5]" : ""
                                }`}
                                onClick={() => handleBookClick(book)}
                              >
                                {book.cover ? (
                                  <div className="absolute inset-0 flex items-center justify-center bg-zinc-50 dark:bg-zinc-800">
                            <ImageWithFallback 
                              src={book.cover} 
                              alt={book.title} 
                              fallbackTitle={book.title}
                              fallbackIcon={book.icon}
                              className={`h-full w-full ${book.id === "musicalizacao" ? "object-contain p-0" : book.fit || "object-cover"} transition-transform duration-700 group-hover:scale-110 dark:opacity-90`}
                            />
                                    <div className="absolute inset-0 bg-gradient-to-t from-black/20 to-transparent opacity-40" />
                                    {!hasAccess && (
                                      <div className="absolute inset-0 bg-white/60 dark:bg-black/60 flex items-center justify-center backdrop-blur-[2px]">
                                        <div className="bg-white dark:bg-zinc-900 p-3 rounded-full border border-zinc-200 dark:border-zinc-800 shadow-xl">
                                          <Lock className="h-8 w-8 text-zinc-900 dark:text-zinc-100" />
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                ) : (
                                  <div className="h-full w-full bg-zinc-50 dark:bg-zinc-800 flex items-center justify-center relative">
                                    <div className={`rounded-2xl p-6 border ${book.color} shadow-inner`}>
                                      {book.icon}
                                    </div>
                                    {!hasAccess && (
                                      <div className="absolute inset-0 bg-white/60 dark:bg-black/60 flex items-center justify-center backdrop-blur-[2px]">
                                        <div className="bg-white dark:bg-zinc-900 p-3 rounded-full border border-zinc-200 dark:border-zinc-800 shadow-xl">
                                          <Lock className="h-8 w-8 text-zinc-900 dark:text-zinc-100" />
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                )}
                                
                                <div className="relative mt-auto p-4 space-y-1 z-10 bg-white dark:bg-zinc-900 border-t border-zinc-100 dark:border-zinc-800">
                                  <CardTitle className="text-sm font-bold text-zinc-900 dark:text-zinc-100 group-hover:text-zinc-950 dark:group-hover:text-white transition-colors flex items-center justify-between gap-2">
                                    <span className="line-clamp-2">{book.title}</span>
                                    {!hasAccess && <Lock className="h-3 w-3 text-zinc-400 dark:text-zinc-500 shrink-0" />}
                                  </CardTitle>
                                </div>
                              </Card>
                            </motion.div>
                          );
                        })}
                      </div>
                    </div>
                  ));
                })()}
              </div>

              {/* Caderno de Anotações */}
              <div className="space-y-6 pt-12">
                <h3 className="text-xl font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-3">
                  <BookOpen className="h-6 w-6 text-amber-600 dark:text-amber-500" />
                  Meu Caderno de Anotações
                </h3>
                <div className="relative group">
                  <textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="O que você aprendeu hoje? Rascunhe suas dúvidas aqui..."
                    className="relative w-full h-64 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:outline-none focus:ring-2 focus:ring-amber-500/50 shadow-sm resize-none transition-all duration-300"
                  />
                </div>
              </div>
                </div>
              ) : classroomTab === 'practice-tools' ? (
                <div className="space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <p className="text-xs font-black uppercase tracking-widest text-emerald-400">
                        Ferramentas de Estudo Individual
                      </p>
                      <h3 className="text-2xl font-black text-white uppercase tracking-tight">
                        Metrônomo & Afinador IMO
                      </h3>
                      <p className="text-sm text-zinc-400">
                        Use livremente para afinar seu instrumento e praticar tempo e precisão fora do horário de aula.
                      </p>
                    </div>
                  </div>
                  <PracticeToolsPanel />
                </div>
              ) : classroomTab === 'cifra-club' ? (
                <div className="space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <p className="text-xs font-black uppercase tracking-widest text-orange-400">
                        Biblioteca de Cifras &amp; Tablaturas
                      </p>
                      <h3 className="text-2xl font-black text-white uppercase tracking-tight">
                        Cifra Club na Sala de Aula IMO
                      </h3>
                      <p className="text-sm text-zinc-400">
                        Procure qualquer cifra no Cifra Club oficial e organize seu repertório de músicas favoritas.
                      </p>
                    </div>
                  </div>
                  <CifraClubPanel
                    userUid={user.uid}
                    onOpenPracticeTools={() => setClassroomTab('practice-tools')}
                    onOpenStudioBooks={() => setClassroomTab('studio-books')}
                  />
                </div>
              ) : classroomTab === 'chat' && !isGborgesNoChatStudent ? (
                <div className="py-2">
                  {isInsanosChatStudent ? (
                    <PrivateSchoolChat
                      school="insanos"
                      currentUser={{
                        uid: user.uid,
                        email: user.email,
                        name: user.name,
                        instrument: user.instrument,
                      }}
                      isOwnerView={false}
                      onBack={() => setClassroomTab('studio-books')}
                      onActiveRoomChange={setActiveOpenChatRoomId}
                      onMarkRoomRead={markChatRoomRead}
                    />
                  ) : (
                    <TeacherStudentChat
                      currentUser={user}
                      usersList={usersList}
                      isAdmin={isAdmin}
                      forceStudentView={!hasConsoleAccess}
                      onBack={() => setClassroomTab('studio-books')}
                      unreadByRoom={unreadByRoom}
                      totalUnreadCount={unreadChatCount}
                      onActiveRoomChange={setActiveOpenChatRoomId}
                      onMarkRoomRead={markChatRoomRead}
                      onMarkAllRead={markAllChatRoomsRead}
                    />
                  )}
                </div>
              ) : classroomTab === 'academic-calendar' ? (
                <div className="py-2">
                  <AcademicCalendar
                    isAdmin={isAdmin}
                    currentUserEmail={user.email}
                  />
                </div>
              ) : (
                <div className="bg-[#18181b]/20 dark:bg-zinc-950/40 p-4 md:p-8 rounded-[32px] border border-zinc-200/50 dark:border-zinc-800 shadow-xl space-y-6">
                  <div className="space-y-2 text-left">
                    <span className="bg-purple-500/10 text-purple-400 border border-purple-500/20 px-3 py-1 rounded-full text-[10px] font-black tracking-widest uppercase inline-block">
                      CRONOGRAMA DE TREINO INDIVIDUAL
                    </span>
                    <h3 className="text-xl font-bold text-zinc-900 dark:text-zinc-100">Seu Planejamento Musical</h3>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      Monte seu roteiro diário de estudos em conjunto com seu professor e acompanhe as tarefas e orientações combinadas em tempo real.
                    </p>
                  </div>
                  <StudentScheduleBoard
                    studentId={user.uid}
                    studentName={user.name || "Aluno"}
                    studentEmail={user.email}
                    isEditableByCurrentUser={true}
                    currentUserRole={user.role || "student"}
                    currentUserId={user.uid}
                    currentUserName={user.name || "Aluno"}
                  />
                </div>
              )}
            </motion.div>
          )}

          {view === 'academic-calendar' && (
            <motion.div
              key="academic-calendar"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              className="py-4"
            >
              <AcademicCalendar
                isAdmin={isAdmin}
                currentUserEmail={user.email}
                onBack={() => setView('home')}
              />
            </motion.div>
          )}

          {view === 'ong-imo' && (
            <motion.div
              key="ong-imo"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              className="py-4"
            >
              <OngImoPortal
                currentUserEmail={user.email}
                onBack={() => setView(hasConsoleAccess ? 'admin-panel' : 'home')}
                onOpenAdminPanel={
                  isOngOwner
                    ? () => {
                        setView('admin-panel');
                        setAdminTab('ong-imo-adm');
                      }
                    : undefined
                }
                onOpenAcademicCalendar={() => setView('academic-calendar')}
              />
            </motion.div>
          )}

          {view === 'english-imo' && !isExclusiveSchoolStudent && (
            <motion.div
              key="english-imo"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              className="py-4"
            >
              <EnglishMilenneWorkspace
                currentUser={user}
                isAdmin={isAdmin}
                onOpenMilennePreview={
                  isGborgesOwner ? () => setPreviewMilenneScreen(true) : undefined
                }
                onBack={() => setView(hasConsoleAccess ? 'admin-panel' : 'home')}
              />
            </motion.div>
          )}

          {view === 'raffles' && (
            <motion.div
              key="raffles"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              className="py-4"
            >
              <RaffleBoard
                currentUser={user}
                onBack={() => setView(hasConsoleAccess ? 'admin-panel' : 'home')}
              />
            </motion.div>
          )}

          {view === 'chat' && !isGborgesNoChatStudent && (
            <motion.div
              key="chat"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              className="space-y-4 py-4"
            >
              <div className="flex items-center justify-between pb-3 border-b border-zinc-800">
                <Button 
                  variant="ghost" 
                  onClick={() => setView('home')}
                  className="text-zinc-400 hover:text-white flex items-center gap-1.5 text-xs font-bold"
                >
                  ← Voltar para a Página Inicial
                </Button>
                <div className="flex items-center gap-2">
                  {isInsanosChatStudent ? (
                    <span className="text-xs px-3 py-1 rounded-full font-black uppercase tracking-wider border bg-zinc-200/15 text-zinc-100 border-zinc-400/40">
                      💬 Bate-Papo Exclusivo • Insanos MC
                    </span>
                  ) : (
                    <span className="text-xs bg-purple-500/20 text-purple-300 border border-purple-500/30 px-3 py-1 rounded-full font-black uppercase tracking-wider">
                      💬 Bate-Papo IMO
                    </span>
                  )}
                </div>
              </div>

              {isInsanosChatStudent ? (
                <PrivateSchoolChat
                  school="insanos"
                  currentUser={{
                    uid: user.uid,
                    email: user.email,
                    name: user.name,
                    instrument: user.instrument,
                  }}
                  isOwnerView={false}
                  onBack={() => setView('home')}
                  onActiveRoomChange={setActiveOpenChatRoomId}
                  onMarkRoomRead={markChatRoomRead}
                />
              ) : (
                <TeacherStudentChat
                  currentUser={user}
                  usersList={usersList}
                  isAdmin={isAdmin}
                  initialTeacherId={selectedChatTeacherId}
                  forceStudentView={!hasConsoleAccess}
                  onBack={() => setView('home')}
                  unreadByRoom={unreadByRoom}
                  totalUnreadCount={unreadChatCount}
                  onActiveRoomChange={setActiveOpenChatRoomId}
                  onMarkRoomRead={markChatRoomRead}
                  onMarkAllRead={markAllChatRoomsRead}
                />
              )}
            </motion.div>
          )}

          {view === 'admin-panel' && hasConsoleAccess && (
            <motion.div
              key="admin-panel"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="space-y-6 text-zinc-900 dark:text-zinc-100"
            >
              {/* Tab Selector for Admin View options */}
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 bg-zinc-100 dark:bg-zinc-900/80 p-1.5 rounded-2xl border border-zinc-200 dark:border-zinc-800 w-full max-w-4xl">
                <Button
                  onClick={() => setAdminTab('students')}
                  className={`rounded-xl px-4 py-3 text-xs font-black uppercase tracking-wider transition-all duration-200 flex items-center gap-2 ${
                    adminTab === 'students'
                      ? 'bg-amber-500 text-zinc-950 hover:bg-amber-600 shadow-md ring-2 ring-amber-500/10 font-extrabold'
                      : 'bg-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 shadow-none hover:bg-zinc-200/50 dark:hover:bg-zinc-800/60'
                  }`}
                >
                  <Users className="h-4 w-4" />
                  <span>Controle de Alunos</span>
                </Button>

                <Button
                  onClick={() => setAdminTab('schedule')}
                  className={`rounded-xl px-4 py-3 text-xs font-black uppercase tracking-wider transition-all duration-200 flex items-center gap-2 ${
                    adminTab === 'schedule'
                      ? 'bg-amber-500 text-zinc-950 hover:bg-amber-600 shadow-md ring-2 ring-amber-500/10 font-extrabold'
                      : 'bg-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 shadow-none hover:bg-zinc-200/50 dark:hover:bg-zinc-850/55'
                  }`}
                >
                  <Calendar className="h-4 w-4" />
                  <span>Quadro de Horários</span>
                </Button>

                <Button
                  onClick={() => setAdminTab('study-schedule')}
                  className={`rounded-xl px-4 py-3 text-xs font-black uppercase tracking-wider transition-all duration-200 flex items-center gap-2 ${
                    adminTab === 'study-schedule'
                      ? 'bg-amber-500 text-zinc-950 hover:bg-amber-600 shadow-md ring-2 ring-amber-500/10 font-extrabold'
                      : 'bg-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 shadow-none hover:bg-zinc-200/50 dark:hover:bg-zinc-850/55'
                  }`}
                >
                  <Target className="h-4 w-4" />
                  <span>Cronograma de Estudos</span>
                </Button>

                <Button
                  onClick={() => setAdminTab('attendance')}
                  className={`rounded-xl px-4 py-3 text-xs font-black uppercase tracking-wider transition-all duration-200 flex items-center gap-2 ${
                    adminTab === 'attendance'
                      ? 'bg-amber-500 text-zinc-950 hover:bg-amber-600 shadow-md ring-2 ring-amber-500/10 font-extrabold'
                      : 'bg-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 shadow-none hover:bg-zinc-200/50 dark:hover:bg-zinc-850/55'
                  }`}
                >
                  <ClipboardCheck className="h-4 w-4" />
                  <span>Quadro de Presença</span>
                </Button>

                <Button
                  onClick={() => setAdminTab('academic-calendar')}
                  className={`rounded-xl px-4 py-3 text-xs font-black uppercase tracking-wider transition-all duration-200 flex items-center gap-2 ${
                    adminTab === 'academic-calendar'
                      ? 'bg-amber-500 text-zinc-950 hover:bg-amber-600 shadow-md ring-2 ring-amber-500/10 font-extrabold'
                      : 'bg-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 shadow-none hover:bg-zinc-200/50 dark:hover:bg-zinc-850/55'
                  }`}
                >
                  <Calendar className="h-4 w-4" />
                  <span>Calendário Acadêmico</span>
                </Button>

                <Button
                  onClick={() => setAdminTab('studio')}
                  className={`rounded-xl px-4 py-3 text-xs font-black uppercase tracking-wider transition-all duration-200 flex items-center gap-2 ${
                    adminTab === 'studio'
                      ? 'bg-amber-500 text-zinc-950 hover:bg-amber-600 shadow-md ring-2 ring-amber-500/10 font-extrabold'
                      : 'bg-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 shadow-none hover:bg-zinc-200/50 dark:hover:bg-zinc-850/55'
                  }`}
                >
                  <Radio className="h-4 w-4 text-amber-500" />
                  <span>Estúdio Virtual IMO</span>
                </Button>

                {isAdmin && (
                  <Button
                    onClick={() => setAdminTab('books')}
                    className={`rounded-xl px-4 py-3 text-xs font-black uppercase tracking-wider transition-all duration-200 flex items-center gap-2 ${
                      adminTab === 'books'
                        ? 'bg-amber-500 text-zinc-950 hover:bg-amber-600 shadow-md ring-2 ring-amber-500/10 font-extrabold'
                        : 'bg-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 shadow-none hover:bg-zinc-200/50 dark:hover:bg-zinc-850/55'
                    }`}
                  >
                    <BookOpen className="h-4 w-4" />
                    <span>Liberar Apostilas</span>
                  </Button>
                )}

                {isAdmin && (
                  <Button
                    onClick={() => setAdminTab('teachers')}
                    className={`rounded-xl px-4 py-3 text-xs font-black uppercase tracking-wider transition-all duration-200 flex items-center gap-2 ${
                      adminTab === 'teachers'
                        ? 'bg-amber-500 text-zinc-950 hover:bg-amber-600 shadow-md ring-2 ring-amber-500/10 font-extrabold'
                        : 'bg-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 shadow-none hover:bg-zinc-200/50 dark:hover:bg-zinc-850/55'
                    }`}
                  >
                    <Shield className="h-4 w-4" />
                    <span>Professores</span>
                  </Button>
                )}

                {isAdmin && (
                  <Button
                    onClick={() => setAdminTab('analytics')}
                    className={`rounded-xl px-4 py-3 text-xs font-black uppercase tracking-wider transition-all duration-200 flex items-center gap-2 ${
                      adminTab === 'analytics'
                        ? 'bg-amber-500 text-zinc-950 hover:bg-amber-600 shadow-md ring-2 ring-amber-500/10 font-extrabold'
                        : 'bg-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 shadow-none hover:bg-zinc-200/50 dark:hover:bg-zinc-850/55'
                    }`}
                  >
                    <BarChart2 className="h-4 w-4 text-amber-500" />
                    <span>Visualizações (Views)</span>
                  </Button>
                )}

                {isAdmin && (
                  <Button
                    onClick={() => setAdminTab('social')}
                    className={`rounded-xl px-4 py-3 text-xs font-black uppercase tracking-wider transition-all duration-200 flex items-center gap-2 ${
                      adminTab === 'social'
                        ? 'bg-amber-500 text-zinc-950 hover:bg-amber-600 shadow-md ring-2 ring-amber-500/10 font-extrabold'
                        : 'bg-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 shadow-none hover:bg-zinc-200/50 dark:hover:bg-zinc-850/55'
                    }`}
                  >
                    <Globe className="h-4 w-4 text-emerald-500" />
                    <span>Redes Sociais</span>
                  </Button>
                )}

                {isOngOwner && (
                  <Button
                    onClick={() => setAdminTab('ong-imo-adm')}
                    className={`rounded-xl px-4 py-3 text-xs font-black uppercase tracking-wider transition-all duration-200 flex items-center gap-2 ${
                      adminTab === 'ong-imo-adm'
                        ? 'bg-emerald-500 text-zinc-950 hover:bg-emerald-400 shadow-md ring-2 ring-emerald-400/30 font-extrabold'
                        : 'bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25 border border-emerald-500/30 shadow-none'
                    }`}
                  >
                    <HeartHandshake className="h-4 w-4" />
                    <span>ONG IMO (ADM)</span>
                  </Button>
                )}

                <Button
                  onClick={() => setView('english-imo')}
                  className="rounded-xl px-4 py-3 text-xs font-black uppercase tracking-wider transition-all duration-200 flex items-center gap-2 bg-indigo-500/15 text-indigo-300 hover:bg-indigo-500 hover:text-white border border-indigo-500/35 shadow-none"
                >
                  <Languages className="h-4 w-4" />
                  <span>Aulas de Inglês (Milenne)</span>
                </Button>

                {isGborgesOwner && (
                  <Button
                    onClick={() => setView('gborges')}
                    className="rounded-xl px-4 py-3 text-xs font-black uppercase tracking-wider transition-all duration-200 flex items-center gap-2 bg-emerald-500/15 text-emerald-500 hover:bg-emerald-500 hover:text-zinc-950 border border-emerald-500/30 shadow-none"
                  >
                    <Lock className="h-3.5 w-3.5" />
                    <span>Gborges (Particular)</span>
                  </Button>
                )}

                {isGborgesOwner && (
                  <Button
                    onClick={() => setView('mellodias')}
                    className="rounded-xl px-4 py-3 text-xs font-black uppercase tracking-wider transition-all duration-200 flex items-center gap-2 bg-cyan-500/15 text-cyan-400 hover:bg-cyan-500 hover:text-zinc-950 border border-cyan-500/30 shadow-none"
                  >
                    <Lock className="h-3.5 w-3.5" />
                    <span>Mellodias (Particular)</span>
                  </Button>
                )}

                {isAdmin && (
                  <Button
                    onClick={() => setView('insanos')}
                    className="rounded-xl px-4 py-3 text-xs font-black uppercase tracking-wider transition-all duration-200 flex items-center gap-2 bg-zinc-200/15 text-zinc-100 hover:bg-zinc-100 hover:text-zinc-950 border border-zinc-400/45 shadow-none"
                  >
                    <Award className="h-3.5 w-3.5 text-zinc-300" />
                    <span>Insanos MC (-30% Convênio IMO)</span>
                    {ownerInsanosUnreadCount > 0 && (
                      <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center tabular-nums">
                        {ownerInsanosUnreadCount > 99 ? "99+" : ownerInsanosUnreadCount}
                      </span>
                    )}
                  </Button>
                )}

                <Button
                  type="button"
                  onClick={() => setView('raffles')}
                  className="rounded-xl px-4 py-3 text-xs font-black uppercase tracking-wider transition-all duration-200 flex items-center gap-2 bg-amber-500/15 text-amber-300 hover:bg-amber-500 hover:text-zinc-950 border border-amber-500/40 shadow-none cursor-pointer"
                >
                  <Ticket className="h-4 w-4" />
                  <span>Rifas IMO</span>
                </Button>
              </div>

              {/* Sub-tab views container */}
              <div className="space-y-6">
                {adminTab === 'students' && (
                  <StudentManagement 
                    usersList={usersList} 
                    currentUser={user} 
                    isAdmin={isAdmin} 
                    onClose={() => setView('home')} 
                    onRefreshUsers={() => refreshUsersFromServer(true)}
                    isRefreshingUsers={isFetchUsersLoading}
                    onOpenChat={(studentId) => {
                      setSelectedChatStudentId(studentId);
                      setAdminTab('chat');
                    }}
                  />
                )}

                {adminTab === 'schedule' && (
                  <ScheduleBoard usersList={usersList} isAdmin={isAdmin} currentUser={user} />
                )}

                {adminTab === 'study-schedule' && (
                  <Card className="bg-white dark:bg-zinc-900/90 border border-zinc-200 dark:border-zinc-800 rounded-3xl shadow-xl">
                    <CardHeader className="border-b border-zinc-100 dark:border-zinc-800 pb-4">
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                        <div>
                          <CardTitle className="text-xl font-black flex items-center gap-2 text-zinc-900 dark:text-zinc-100">
                            <Target className="h-5 w-5 text-amber-500" />
                            Cronograma Diário de Estudos (Professor + Aluno)
                          </CardTitle>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                            Selecione um aluno matriculado para montar junto com ele o roteiro diário de estudos sem modelos prontos.
                          </p>
                        </div>

                        <div className="flex flex-col sm:flex-row gap-2 w-full md:w-auto">
                          <div className="relative">
                            <Search className="h-3.5 w-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                            <input
                              type="text"
                              value={studyScheduleSearch}
                              onChange={(e) => setStudyScheduleSearch(e.target.value)}
                              placeholder="Filtrar aluno..."
                              className="w-full sm:w-48 pl-8 pr-3 py-2 text-xs font-bold rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                            />
                          </div>

                          <select
                            value={selectedStudyStudent ? (selectedStudyStudent.id || selectedStudyStudent.uid) : ""}
                            onChange={(e) => setStudyScheduleStudentId(e.target.value)}
                            className="w-full sm:w-64 px-3 py-2 text-xs font-black rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                          >
                            {filteredStudyScheduleStudents.length === 0 ? (
                              <option value="">Nenhum aluno encontrado</option>
                            ) : (
                              filteredStudyScheduleStudents.map((st) => {
                                const stId = st.id || st.uid;
                                return (
                                  <option key={stId} value={stId}>
                                    {st.name || st.email} {st.instrument ? `(${st.instrument})` : ""}
                                  </option>
                                );
                              })
                            )}
                          </select>
                        </div>
                      </div>
                    </CardHeader>

                    <CardContent className="pt-6">
                      {selectedStudyStudent ? (
                        <StudentScheduleBoard
                          studentId={selectedStudyStudent.id || selectedStudyStudent.uid}
                          studentName={selectedStudyStudent.name || "Aluno"}
                          studentEmail={selectedStudyStudent.email || ""}
                          isEditableByCurrentUser={true}
                          currentUserRole={isAdmin ? "admin" : "teacher"}
                          currentUserId={user.uid}
                          currentUserName={user.name || (isAdmin ? "Administração IMO" : "Professor")}
                        />
                      ) : (
                        <div className="p-10 text-center text-zinc-500 dark:text-zinc-400 space-y-2 border-2 border-dashed border-zinc-200 dark:border-zinc-800 rounded-2xl">
                          <Users className="h-8 w-8 mx-auto text-zinc-400" />
                          <p className="text-sm font-bold">Nenhum aluno matriculado vinculado no momento.</p>
                          <p className="text-xs">Quando houver alunos matriculados, eles aparecerão aqui para montagem do roteiro diário.</p>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                )}

                {adminTab === 'attendance' && (
                  <AttendanceSheetBoard
                    schoolVariant="imo"
                    schoolTitle="Instituto Musical Online (IMO)"
                    schoolSubtitle="Diário de Classe • Controle Oficial de Presença e Frequência IMO"
                    logoUrl="https://i.ibb.co/WpdzQc0m/Untitled-design-1.jpg"
                    teacherLabel={isAdmin ? "Equipe Pedagógica IMO" : (user.name || "Professor IMO")}
                    turmaLabel="Alunos Matriculados IMO"
                    students={imoAttendanceRows}
                    closures={imoClosures}
                    onSetAttendance={handleSetImoAttendance}
                    onToggleClosure={handleToggleImoClosure}
                    teacherFilterOptions={imoTeacherFilterOptions}
                  />
                )}

                {adminTab === 'academic-calendar' && (
                  <AcademicCalendar
                    isAdmin={isAdmin}
                    currentUserEmail={user.email}
                  />
                )}

                {adminTab === 'ong-imo-adm' && isOngOwner && (
                  <OngImoAdminPanel
                    currentUserEmail={user.email}
                    usersList={usersList}
                    onViewPublicOng={() => setView('ong-imo')}
                    onOpenAcademicCalendar={() => setAdminTab('academic-calendar')}
                  />
                )}

                {adminTab === 'chat' && (
                  <TeacherStudentChat 
                    currentUser={user} 
                    usersList={usersList} 
                    isAdmin={isAdmin} 
                    forceStudentView={false}
                    initialStudentId={selectedChatStudentId}
                    initialTeacherId={selectedChatTeacherId}
                    unreadByRoom={unreadByRoom}
                    totalUnreadCount={unreadChatCount}
                    onActiveRoomChange={setActiveOpenChatRoomId}
                    onMarkRoomRead={markChatRoomRead}
                    onMarkAllRead={markAllChatRoomsRead}
                  />
                )}

                {adminTab === 'books' && isAdmin && (
                  <BookReleasePanel 
                    usersList={usersList} 
                    tracks={tracks} 
                    onClose={() => setView('home')} 
                  />
                )}

                {adminTab === 'teachers' && isAdmin && (
                  <TeacherManagement 
                    usersList={usersList} 
                    currentUser={user} 
                    onClose={() => setView('home')} 
                    onOpenChatWithTeacher={(teacherId) => {
                      setSelectedChatTeacherId(teacherId);
                      setAdminTab('chat');
                    }}
                  />
                )}

                {adminTab === 'studio' && (
                  <VirtualStudio
                    currentUser={user}
                    appBooklets={tracks
                      .filter(t => t.name !== "Serviços e Mensalidades")
                      .flatMap(t => t.books.map(b => ({
                        id: b.id,
                        title: b.title,
                        category: t.name,
                        description: b.description,
                        cover: b.cover,
                        pdfUrl: b.pdfUrl,
                        paymentUrl: b.paymentUrl,
                      })))}
                    purchasedBooks={userPurchasedBooks}
                    onOpenShop={() => setView('shop')}
                  />
                )}

                {adminTab === 'analytics' && isAdmin && (
                  <AnalyticsPanel />
                )}

                {adminTab === 'social' && isAdmin && (
                  <Card className="bg-white dark:bg-zinc-900/90 border border-zinc-200 dark:border-zinc-800 rounded-3xl shadow-xl">
                    <CardHeader className="border-b border-zinc-100 dark:border-zinc-800 pb-4">
                      <CardTitle className="text-xl font-black flex items-center gap-2 text-zinc-900 dark:text-zinc-100">
                        <Globe className="h-5 w-5 text-emerald-500" />
                        Links Oficiais das Redes Sociais da Escola
                      </CardTitle>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        Cole o link completo (ex: https://...) ou o @usuário de cada rede oficial do IMO para atualizar os ícones do rodapé para todos os alunos. Deixe em branco para ocultar uma rede.
                      </p>
                    </CardHeader>
                    <CardContent className="pt-6">
                      <form onSubmit={handleSaveSocialLinks} className="space-y-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          {[
                            { key: "youtube" as const, label: "YouTube da Escola", placeholder: "https://www.youtube.com/@IMOInstitutoMusicalOn-Line" },
                            { key: "instagram" as const, label: "Instagram da Escola", placeholder: "https://www.instagram.com/seu_perfil_da_escola/" },
                            { key: "tiktok" as const, label: "TikTok da Escola", placeholder: "https://www.tiktok.com/@seu_perfil_da_escola" },
                            { key: "telegram" as const, label: "Telegram da Escola", placeholder: "https://t.me/seu_canal_ou_perfil" },
                            { key: "facebook" as const, label: "Facebook da Escola", placeholder: "https://www.facebook.com/..." },
                            { key: "radio" as const, label: "Conan Rádio Web", placeholder: "https://conanradioweb.web.app/" },
                            { key: "website" as const, label: "Website / Melodia Eterna", placeholder: "https://melodia-eterna-44dc4b.webnode.page/" }
                          ].map((field) => {
                            const previewUrl = normalizeSocialUrl(field.key, socialLinksForm[field.key]);
                            return (
                              <div key={field.key} className="space-y-1.5">
                                <label className="text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-300 block">
                                  {field.label}
                                </label>
                                <div className="flex gap-2">
                                  <input
                                    type="text"
                                    value={socialLinksForm[field.key]}
                                    onChange={(e) => setSocialLinksForm((prev) => ({ ...prev, [field.key]: e.target.value }))}
                                    placeholder={field.placeholder}
                                    maxLength={500}
                                    className="flex-1 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3.5 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                                  />
                                  {previewUrl && (
                                    <a
                                      href={previewUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      title={`Testar link ${field.label}`}
                                      className="px-3 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-amber-500 hover:text-zinc-950 flex items-center justify-center transition-colors border border-zinc-200 dark:border-zinc-700"
                                    >
                                      <ExternalLink className="h-4 w-4" />
                                    </a>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                        <div className="pt-2 flex justify-end">
                          <Button
                            type="submit"
                            disabled={isSavingSocialLinks}
                            className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-6 py-3 rounded-xl flex items-center gap-2"
                          >
                            <Save className="h-4 w-4" />
                            {isSavingSocialLinks ? "Salvando..." : "Salvar Links das Redes"}
                          </Button>
                        </div>
                      </form>
                    </CardContent>
                  </Card>
                )}
              </div>
            </motion.div>
          )}

          {view === 'gborges' && isGborgesOwner && (
            <motion.div
              key="gborges"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
            >
              <GborgesWorkspace
                currentUser={user}
                onBackToImo={() => setView('admin-panel')}
              />
            </motion.div>
          )}

          {view === 'mellodias' && isGborgesOwner && (
            <motion.div
              key="mellodias"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
            >
              <MellodiasWorkspace
                currentUser={user}
                onBackToImo={() => setView('admin-panel')}
              />
            </motion.div>
          )}

          {view === 'insanos' && isAdmin && (
            <motion.div
              key="insanos"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
            >
              <InsanosWorkspace
                currentUser={user}
                onBackToImo={() => setView('admin-panel')}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Floating Chat Trigger moved to unified bottom-right dock alongside Persistent Radio Player */}

      {/* Success Modal */}
      <AnimatePresence>
        {showSuccessModal && (
          <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-black/90 backdrop-blur-xl"
              onClick={() => setShowSuccessModal(false)}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="relative w-full max-w-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-[40px] p-10 shadow-2xl text-center space-y-8 overflow-hidden"
            >
              <div className="absolute top-0 left-0 w-full h-2 bg-gradient-to-r from-[#00FFFF] to-[#9D00FF]" />
              
              <div className="relative">
                <div className="w-24 h-24 bg-emerald-500/20 rounded-full flex items-center justify-center mx-auto mb-4">
                  <Star className="h-12 w-12 text-emerald-500 fill-emerald-500" />
                </div>
                <motion.div 
                  animate={{ scale: [1, 1.2, 1] }}
                  transition={{ repeat: Infinity, duration: 2 }}
                  className="absolute -top-2 -right-2 bg-[#9D00FF] text-white p-2 rounded-full"
                >
                  <Music className="h-4 w-4" />
                </motion.div>
              </div>

              <div className="space-y-4">
                <h3 className="text-3xl font-black text-zinc-900 dark:text-zinc-100 leading-tight">
                  Pagamento Confirmado! 🎸
                </h3>
                <p className="text-zinc-600 dark:text-zinc-400 text-lg font-medium leading-relaxed">
                  Sua jornada no <span translate="no">IMO</span> começou. Sua apostila já está disponível na sua Sala de Aula.
                </p>
              </div>

              <Button
                onClick={() => {
                  setShowSuccessModal(false);
                  setView('classroom');
                }}
                className="w-full bg-gradient-to-r from-[#00FFFF] to-[#9D00FF] hover:opacity-90 text-white font-black py-6 rounded-2xl text-lg shadow-xl transition-all active:scale-95"
              >
                IR PARA SALA DE AULA
              </Button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Info Modal */}
      <AnimatePresence>
        {infoModal.isOpen && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-black/80 backdrop-blur-md"
              onClick={() => setInfoModal({ ...infoModal, isOpen: false })}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="relative w-full max-w-lg max-h-[85vh] bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-8 shadow-2xl flex flex-col"
            >
              <button 
                onClick={() => setInfoModal({ ...infoModal, isOpen: false })}
                className="absolute top-4 right-4 p-2 text-zinc-400 dark:text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors z-10"
              >
                <X className="h-6 w-6" />
              </button>

              <div className="flex flex-col h-full overflow-hidden">
                <h3 className="text-2xl font-bold text-zinc-900 dark:text-zinc-100 pr-8 mb-6 shrink-0">{infoModal.title}</h3>
                
                <div className="flex-1 overflow-y-auto pr-2 text-zinc-600 dark:text-zinc-400 leading-relaxed whitespace-pre-wrap scrollbar-thin scrollbar-thumb-zinc-200 dark:scrollbar-thumb-zinc-800">
                  {infoModal.content}
                </div>

                <div className="pt-6 shrink-0">
                  <Button
                    onClick={() => setInfoModal({ ...infoModal, isOpen: false })}
                    className="w-full bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 hover:bg-zinc-800 dark:hover:bg-zinc-200 font-bold py-4 rounded-xl"
                  >
                    Entendido
                  </Button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* PDF Viewer Modal */}
      <AnimatePresence>
        {selectedPdfUrl && (() => {
          const internalBook = getInternalFlipbookConfig(selectedPdfUrl);
          return (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-[100] bg-black flex flex-col"
              onContextMenu={(e) => e.preventDefault()}
            >
              {/* Header / Control Bar */}
              <div className="bg-zinc-900 p-4 flex items-center justify-between border-b border-zinc-800">
                <div className="flex items-center gap-3">
                  <div className="h-8 w-8 rounded-full overflow-hidden ring-1 ring-white/20">
                    <img src="https://i.ibb.co/WpdzQc0m/Untitled-design-1.jpg" alt="IMO" className="w-full h-full object-cover" />
                  </div>
                  <span className="text-white font-black text-sm uppercase tracking-widest">Visualizador Seguro IMO</span>
                </div>
                <Button 
                  variant="ghost" 
                  onClick={() => setSelectedPdfUrl(null)}
                  className="text-white hover:bg-white/10 rounded-full h-10 w-10 p-0"
                >
                  <X className="h-6 w-6" />
                </Button>
              </div>

              {/* Book / Iframe Container */}
              {internalBook ? (
                <div className="flex-1 min-h-0 relative overflow-hidden bg-[#24262a]">
                  <FlipbookViewer
                    title={internalBook.title}
                    pageUrls={internalBook.pageUrls}
                    onClose={() => setSelectedPdfUrl(null)}
                  />
                </div>
              ) : (
                <div className="flex-1 relative overflow-hidden bg-zinc-950 flex items-center justify-center">
                  {/* Secure Corner Protections (No 'pointer-events-none' so they actually block clicks to print/download/share buttons, while leaving 100% of the book page header completely visible in the middle) */}
                  <div className="absolute top-0 right-0 w-48 h-11 bg-zinc-950/95 backdrop-blur-sm z-20 border-l border-b border-zinc-800/60 rounded-bl-xl shadow-md" />
                  <div className="absolute top-0 left-0 w-16 h-11 bg-zinc-950/95 backdrop-blur-sm z-20 border-r border-b border-zinc-800/60 rounded-br-xl shadow-md" />
                  
                  <iframe 
                    src={selectedPdfUrl} 
                    className="w-full h-full border-none"
                    title="Apostila IMO"
                    allowFullScreen
                  />

                  {/* Side protection to prevent clicking outside the book area if needed */}
                  <div className="absolute inset-y-0 left-0 w-4 z-20 pointer-events-none" />
                  <div className="absolute inset-y-0 right-0 w-4 z-20 pointer-events-none" />
                </div>
              )}

              {/* Footer / Branding */}
              <div className="bg-zinc-900 p-2 text-center border-t border-zinc-800">
                <p className="text-[10px] text-zinc-500 font-bold uppercase tracking-[0.3em]">
                  © {new Date().getFullYear()} INSTITUTO MUSICAL ONLINE - TODOS OS DIREITOS RESERVADOS
                </p>
              </div>
            </motion.div>
          );
        })()}
      </AnimatePresence>

      {/* Student Virtual Studio Overlay Modal */}
      <AnimatePresence>
        {showStudentStudio && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[120] bg-zinc-950 flex flex-col overflow-hidden"
          >
            {/* Control Header Bar */}
            <div className="bg-[#0e1629] p-4 flex items-center justify-between border-b border-zinc-800 shrink-0">
              <div className="flex items-center gap-2.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-ping shrink-0" />
                <span className="text-white font-black text-sm uppercase tracking-widest font-sans">
                  Estúdio Virtual IMO (Teclado & Áudio Ultra-Sinc)
                </span>
              </div>
              <Button 
                onClick={() => setShowStudentStudio(false)}
                className="bg-red-600 hover:bg-red-750 text-white font-extrabold text-xs uppercase tracking-wider px-4 py-2 rounded-xl flex items-center gap-1.5"
              >
                <X className="h-4 w-4" />
                Fechar Estúdio
              </Button>
            </div>

            {/* Main Interactive Studio */}
            <div className="flex-1 overflow-y-auto">
              <VirtualStudio
                currentUser={user}
                appBooklets={tracks
                  .filter(t => t.name !== "Serviços e Mensalidades")
                  .flatMap(t => t.books.map(b => ({
                    id: b.id,
                    title: b.title,
                    category: t.name,
                    description: b.description,
                    cover: b.cover,
                    pdfUrl: b.pdfUrl,
                    paymentUrl: b.paymentUrl,
                  })))}
                purchasedBooks={userPurchasedBooks}
                onOpenShop={() => {
                  setShowStudentStudio(false);
                  setView('shop');
                }}
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Locked Content Modal */}
      <AnimatePresence>
        {showLockModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-black/80 backdrop-blur-sm"
              onClick={() => setShowLockModal(false)}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="relative w-full max-w-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-8 shadow-2xl overflow-hidden"
            >
              <div className="absolute top-0 left-0 w-full h-1 bg-red-500" />
              <button 
                onClick={() => setShowLockModal(false)}
                className="absolute top-4 right-4 p-2 text-zinc-400 dark:text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors"
              >
                <X className="h-6 w-6" />
              </button>

              <div className="text-center space-y-6">
                <div className="inline-flex items-center justify-center w-20 h-20 rounded-full bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 mb-2">
                  <Lock className="h-10 w-10" />
                </div>
                
                <div className="space-y-2">
                  <h3 className="text-2xl font-bold text-zinc-900 dark:text-zinc-100">Conteúdo Bloqueado</h3>
                  <p className="text-zinc-500 dark:text-zinc-400">
                    Entre em contato com o Professor Ronan para liberar seu acesso!
                  </p>
                </div>

                <Button
                  className="w-full bg-emerald-600 hover:bg-emerald-700 text-white py-6 text-lg font-bold rounded-2xl gap-3 transition-all duration-300 shadow-sm"
                  onClick={() => {
                    const SEU_NUMERO = "5511988322480";
                    const message = "Olá Professor Ronan! Gostaria de receber mais informações sobre o IMO.";
                    window.open(`https://wa.me/${SEU_NUMERO}?text=${encodeURIComponent(message)}`, "_blank");
                  }}
                >
                  <MessageCircle className="h-6 w-6" />
                  LIBERAR PELO WHATSAPP
                </Button>
                
                <button 
                  onClick={() => setShowLockModal(false)}
                  className="text-zinc-400 dark:text-zinc-500 hover:text-zinc-600 dark:hover:text-zinc-300 text-sm font-medium transition-colors"
                >
                  Voltar para a biblioteca
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Footer */}
      <footer className="mt-auto pt-16 pb-28 sm:pb-12 text-center space-y-6 relative z-10">
        <div className="max-w-4xl mx-auto flex flex-col items-center gap-6">
          {/* Social Links Row */}
          <div className="flex flex-col items-center gap-3">
            <span className="text-[10px] md:text-[11px] font-black tracking-[0.3em] uppercase text-zinc-400 dark:text-zinc-500">
              Redes Sociais & Website
            </span>
            <div className="flex flex-wrap items-center justify-center gap-4 sm:gap-5">
              {normalizeSocialUrl("youtube", socialLinks.youtube) && (
                <a 
                  href={normalizeSocialUrl("youtube", socialLinks.youtube)} 
                  target="_blank" 
                  rel="noopener noreferrer"
                  aria-label="YouTube da Escola"
                  className="group flex flex-col items-center gap-1.5"
                  title="YouTube"
                >
                  <span className="w-12 h-12 rounded-full bg-red-600/10 text-red-600 group-hover:bg-red-600 group-hover:text-white flex items-center justify-center border border-red-600/20 transition-all duration-300 shadow-sm group-hover:scale-110">
                    <Youtube className="w-5 h-5" />
                  </span>
                  <span className="text-[10px] font-bold text-zinc-500 dark:text-zinc-400 group-hover:text-red-500 transition-colors">YouTube</span>
                </a>
              )}
              {normalizeSocialUrl("radio", socialLinks.radio) && (
                <a 
                  href={normalizeSocialUrl("radio", socialLinks.radio)} 
                  target="_blank" 
                  rel="noopener noreferrer"
                  aria-label="Conan Rádio Web"
                  className="group flex flex-col items-center gap-1.5"
                  title="Conan Rádio Web"
                >
                  <span className="w-12 h-12 rounded-full bg-amber-500/10 text-amber-500 group-hover:bg-amber-500 group-hover:text-zinc-950 flex items-center justify-center border border-amber-500/20 transition-all duration-300 shadow-sm group-hover:scale-110">
                    <Radio className="w-5 h-5" />
                  </span>
                  <span className="text-[10px] font-bold text-zinc-500 dark:text-zinc-400 group-hover:text-amber-500 transition-colors">Rádio</span>
                </a>
              )}
              {normalizeSocialUrl("instagram", socialLinks.instagram) && (
                <a 
                  href={normalizeSocialUrl("instagram", socialLinks.instagram)} 
                  target="_blank" 
                  rel="noopener noreferrer"
                  aria-label="Instagram da Escola"
                  className="group flex flex-col items-center gap-1.5"
                  title="Instagram"
                >
                  <span className="w-12 h-12 rounded-full bg-pink-600/10 text-pink-600 group-hover:bg-pink-600 group-hover:text-white flex items-center justify-center border border-pink-600/20 transition-all duration-300 shadow-sm group-hover:scale-110">
                    <Instagram className="w-5 h-5" />
                  </span>
                  <span className="text-[10px] font-bold text-zinc-500 dark:text-zinc-400 group-hover:text-pink-500 transition-colors">Instagram</span>
                </a>
              )}
              {normalizeSocialUrl("facebook", socialLinks.facebook) && (
                <a 
                  href={normalizeSocialUrl("facebook", socialLinks.facebook)} 
                  target="_blank" 
                  rel="noopener noreferrer"
                  aria-label="Facebook da Escola"
                  className="group flex flex-col items-center gap-1.5"
                  title="Facebook"
                >
                  <span className="w-12 h-12 rounded-full bg-blue-600/10 text-blue-600 group-hover:bg-blue-600 group-hover:text-white flex items-center justify-center border border-blue-600/20 transition-all duration-300 shadow-sm group-hover:scale-110">
                    <Facebook className="w-5 h-5" />
                  </span>
                  <span className="text-[10px] font-bold text-zinc-500 dark:text-zinc-400 group-hover:text-blue-500 transition-colors">Facebook</span>
                </a>
              )}
              {normalizeSocialUrl("tiktok", socialLinks.tiktok) && (
                <a 
                  href={normalizeSocialUrl("tiktok", socialLinks.tiktok)} 
                  target="_blank" 
                  rel="noopener noreferrer"
                  aria-label="TikTok da Escola"
                  className="group flex flex-col items-center gap-1.5"
                  title="TikTok"
                >
                  <span className="w-12 h-12 rounded-full bg-zinc-950/10 text-zinc-950 dark:bg-white/10 dark:text-white group-hover:bg-zinc-950 group-hover:text-white dark:group-hover:bg-white dark:group-hover:text-zinc-950 flex items-center justify-center border border-zinc-950/20 dark:border-white/20 transition-all duration-300 shadow-sm group-hover:scale-110">
                    <svg viewBox="0 0 24 24" className="w-5 h-5 fill-current" aria-hidden="true">
                      <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.5 2.89 2.89 0 0 1-2.89-2.89 2.89 2.89 0 0 1 2.89-2.89c.28 0 .54.04.79.1V9.01a6.33 6.33 0 0 0-.79-.05 6.34 6.34 0 0 0-6.34 6.34 6.34 6.34 0 0 0 6.34 6.34 6.34 6.34 0 0 0 6.33-6.34V8.69a8.18 8.18 0 0 0 4.78 1.52V6.74a4.85 4.85 0 0 1-1.01-.05Z" />
                    </svg>
                  </span>
                  <span className="text-[10px] font-bold text-zinc-500 dark:text-zinc-400 group-hover:text-zinc-900 dark:group-hover:text-white transition-colors">TikTok</span>
                </a>
              )}
              {normalizeSocialUrl("telegram", socialLinks.telegram) && (
                <a 
                  href={normalizeSocialUrl("telegram", socialLinks.telegram)} 
                  target="_blank" 
                  rel="noopener noreferrer"
                  aria-label="Telegram da Escola"
                  className="group flex flex-col items-center gap-1.5"
                  title="Telegram"
                >
                  <span className="w-12 h-12 rounded-full bg-sky-500/10 text-sky-500 group-hover:bg-sky-500 group-hover:text-white flex items-center justify-center border border-sky-500/20 transition-all duration-300 shadow-sm group-hover:scale-110">
                    <Send className="w-5 h-5" />
                  </span>
                  <span className="text-[10px] font-bold text-zinc-500 dark:text-zinc-400 group-hover:text-sky-500 transition-colors">Telegram</span>
                </a>
              )}
              {normalizeSocialUrl("website", socialLinks.website) && (
                <a 
                  href={normalizeSocialUrl("website", socialLinks.website)} 
                  target="_blank" 
                  rel="noopener noreferrer"
                  aria-label="Melodia Eterna"
                  className="group flex flex-col items-center gap-1.5"
                  title="Melodia Eterna"
                >
                  <span className="w-12 h-12 rounded-full bg-emerald-600/10 text-emerald-600 group-hover:bg-emerald-600 group-hover:text-white flex items-center justify-center border border-emerald-600/20 transition-all duration-300 shadow-sm group-hover:scale-110">
                    <Globe className="w-5 h-5" />
                  </span>
                  <span className="text-[10px] font-bold text-zinc-500 dark:text-zinc-400 group-hover:text-emerald-500 transition-colors">Site</span>
                </a>
              )}
            </div>
          </div>

          <div className="w-full border-t border-zinc-300 dark:border-zinc-800 pt-6 flex justify-center">
            <div className="text-[#333333] dark:text-zinc-300 text-[10px] md:text-xs font-bold tracking-[0.14em] uppercase bg-white/50 dark:bg-zinc-900/70 px-6 md:px-8 py-3.5 rounded-2xl md:rounded-full border border-zinc-200 dark:border-zinc-800 flex flex-col md:flex-row items-center justify-center gap-1.5 md:gap-3 shadow-sm leading-relaxed">
              <span>Secretária: Segunda a Sexta, 08h às 21h e Sábado das 08h às 15h</span>
              <span className="hidden md:inline opacity-30">|</span>
              <span>Aulas Online: De Segunda a Sábado com agendamento</span>
              <span className="hidden md:inline opacity-30">|</span>
              <span className="text-[#9D00FF] dark:text-[#00FFFF] font-black">Estude 24h pelo APP</span>
            </div>
          </div>
        </div>
      </footer>

      {/* Unified Bottom-Right Dock: Persistent Radio Player (left) + Floating Chat Trigger (right) */}
      <div
        className={`fixed bottom-5 right-3 sm:bottom-6 sm:right-6 z-50 print:hidden flex items-end gap-2 sm:gap-3 pointer-events-none ${
          showRadioPlayer && !isRadioMinimized
            ? "flex-col sm:flex-row"
            : "flex-row"
        }`}
      >
        {/* 1. Persistent Floating Radio Player (stays mounted across all app navigation) */}
        {showRadioPlayer && (
          <div
            className={`pointer-events-auto transition-all duration-300 ${
              isRadioMinimized
                ? "max-w-[calc(100vw-13rem)] sm:max-w-none"
                : "w-[calc(100vw-1.5rem)] sm:w-[380px]"
            }`}
          >
            <div
              className={`overflow-hidden border bg-zinc-950/95 backdrop-blur-md shadow-[0_18px_45px_rgba(0,0,0,0.75)] ${
                isRadioMinimized
                  ? "rounded-full border-amber-500/60 px-2.5 py-2 sm:px-3.5 sm:py-2 flex items-center gap-2"
                  : "rounded-2xl border-amber-500/40"
              }`}
            >
              {isRadioMinimized ? (
                <>
                  <div className="h-7 w-7 rounded-full bg-amber-500/20 border border-amber-500/40 flex items-center justify-center shrink-0">
                    <Radio className="h-3.5 w-3.5 text-amber-400 animate-pulse" />
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsRadioMinimized(false)}
                    className="text-left min-w-0 cursor-pointer"
                    title="Expandir player da rádio"
                  >
                    <p className="text-[11px] font-black uppercase tracking-wider text-white truncate">
                      <span className="sm:hidden">Rádio</span>
                      <span className="hidden sm:inline">Conan Rádio Web</span>
                    </p>
                    <p className="text-[9px] font-bold text-emerald-400 uppercase tracking-widest truncate hidden sm:block">
                      Ao Vivo • Tocando no app
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsRadioMinimized(false)}
                    className="text-zinc-300 hover:text-amber-400 p-1 rounded-full hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
                    title="Expandir player"
                  >
                    <Maximize2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowRadioPlayer(false);
                      setIsRadioMinimized(false);
                    }}
                    className="text-zinc-400 hover:text-rose-400 p-1 rounded-full hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
                    title="Fechar rádio"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </>
              ) : (
                <div>
                  <div className="flex items-center justify-between px-3.5 py-2.5 bg-zinc-900 border-b border-zinc-800">
                    <div className="flex items-center gap-2 min-w-0">
                      <Radio className="h-4 w-4 text-amber-400 animate-pulse shrink-0" />
                      <span className="text-xs font-black uppercase tracking-wider text-amber-400 truncate">
                        Conan Rádio Web — Ao Vivo
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => setIsRadioMinimized(true)}
                        className="text-zinc-300 hover:text-white px-2 py-1 rounded-lg hover:bg-zinc-800 transition-colors text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                        title="Minimizar (continua tocando enquanto você navega)"
                      >
                        <Minimize2 className="h-3.5 w-3.5" />
                        <span>Minimizar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowRadioPlayer(false);
                          setIsRadioMinimized(false);
                        }}
                        className="text-zinc-400 hover:text-rose-400 p-1 rounded-lg hover:bg-zinc-800 transition-colors cursor-pointer"
                        title="Fechar rádio"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                  <div className="px-3.5 py-1.5 bg-zinc-950 border-b border-zinc-800/70 text-[10px] text-zinc-400 font-medium">
                    Continue navegando pelo app ou clique em <strong className="text-zinc-200">Minimizar</strong> para ouvir em segundo plano.
                  </div>
                </div>
              )}

              {/* Keep iframe mounted (non-display:none even when minimized) so playback never stops */}
              <div
                className={
                  isRadioMinimized
                    ? "w-px h-px overflow-hidden opacity-0 pointer-events-none absolute -z-10"
                    : "w-full h-[320px] sm:h-[360px] bg-zinc-950"
                }
              >
                <iframe
                  src={normalizeSocialUrl("radio", socialLinks.radio) || "https://conanradioweb.web.app/"}
                  title="Conan Rádio Web"
                  className="w-full h-full border-none bg-zinc-950"
                  allow="autoplay; encrypted-media"
                />
              </div>
            </div>
          </div>
        )}

        {/* 2. Floating Chat Trigger Button (IMO users and Insanos MC members; hidden for manual private workspaces) */}
        {!isGborgesNoChatStudent && view !== 'gborges' && view !== 'mellodias' && view !== 'insanos' && view !== 'chat' && !(view === 'admin-panel' && adminTab === 'chat') && !(view === 'classroom' && classroomTab === 'chat') && (
          <button
            onClick={() => {
              if (isTeacher && !isAdmin) {
                setView('admin-panel');
                setAdminTab('chat');
              } else {
                setView('chat');
              }
            }}
            className={`pointer-events-auto shrink-0 font-black px-3.5 py-2.5 sm:px-5 sm:py-3.5 rounded-full border-2 flex items-center gap-2 sm:gap-2.5 hover:scale-105 active:scale-95 transition-all cursor-pointer group ${
              isInsanosChatStudent
                ? 'bg-gradient-to-r from-zinc-100 via-zinc-300 to-zinc-100 text-zinc-950 shadow-[0_0_30px_rgba(255,255,255,0.35)] border-white/80 ring-4 ring-zinc-400/25'
                : 'bg-gradient-to-r from-[#9D00FF] via-purple-700 to-[#00FFFF] text-zinc-950 shadow-[0_0_35px_rgba(157,0,255,0.7)] border-white/60 ring-4 ring-purple-500/20'
            }`}
            title={
              displayedUnreadChatCount > 0
                ? `${displayedUnreadChatCount} ${
                    displayedUnreadChatCount === 1
                      ? `nova mensagem no Bate-Papo ${isInsanosChatStudent ? 'Insanos MC' : 'IMO'}`
                      : `novas mensagens no Bate-Papo ${isInsanosChatStudent ? 'Insanos MC' : 'IMO'}`
                  }`
                : isInsanosChatStudent
                  ? "Abrir Bate-Papo Exclusivo Insanos MC"
                  : isAdmin
                    ? "Abrir Bate-Papo com Alunos e Professores"
                    : isTeacher
                      ? "Abrir Bate-Papo com Alunos"
                      : "Abrir Bate-Papo com o Professor"
            }
          >
            <MessageSquare className="w-4 h-4 sm:w-5 sm:h-5 text-zinc-950 shrink-0 animate-pulse" />
            <span className="font-black text-[11px] sm:text-xs uppercase tracking-wider text-zinc-950 whitespace-nowrap">
              {isInsanosChatStudent
                ? "💬 Bate-papo Insanos"
                : isAdmin
                  ? "💬 Bate-papo ADM"
                  : isTeacher
                    ? "💬 Bate-papo Alunos"
                    : "💬 Bate-papo"}
            </span>
            <span
              className={`min-w-[22px] h-5 sm:min-w-[24px] sm:h-6 px-1.5 rounded-full text-[11px] sm:text-xs font-black flex items-center justify-center tabular-nums shadow-md transition-all ${
                displayedUnreadChatCount > 0
                  ? "bg-rose-600 text-white border-2 border-white animate-bounce"
                  : "bg-zinc-950/85 text-white border border-white/40"
              }`}
              aria-label={`${displayedUnreadChatCount} ${displayedUnreadChatCount === 1 ? "mensagem não lida" : "mensagens não lidas"}`}
            >
              {displayedUnreadChatCount > 99 ? "99+" : displayedUnreadChatCount}
            </span>
          </button>
        )}
      </div>

      {/* Floating WhatsApp Button */}
      <motion.button
        initial={{ opacity: 0, scale: 0.5 }}
        animate={{ opacity: 1, scale: 1 }}
        whileHover={{ scale: 1.1 }}
        whileTap={{ scale: 0.9 }}
        onClick={() => {
          const SEU_NUMERO = "5511988322480";
          const message = "Olá Professor Ronan! Gostaria de receber mais informações sobre o IMO.";
          window.open(`https://wa.me/${SEU_NUMERO}?text=${encodeURIComponent(message)}`, "_blank");
        }}
        className="fixed bottom-5 left-3 sm:bottom-6 sm:left-6 z-40 bg-[#25D366] text-white p-3 sm:p-4 rounded-full shadow-[0_10px_25px_-5px_rgba(37,211,102,0.4)] hover:shadow-[0_15px_30px_-5px_rgba(37,211,102,0.6)] transition-all duration-300 group"
      >
        <MessageCircle className="h-6 w-6 sm:h-7 sm:w-7" />
        <span className="absolute left-full ml-3 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap border border-zinc-200 dark:border-zinc-800 shadow-xl pointer-events-none">
          Fale Conosco
        </span>
      </motion.button>
      {/* Smart TV Casting Modal */}
      {showTvCastModal && (
        <TvCastSenderModal
          currentUserId={user.uid}
          onClose={() => setShowTvCastModal(false)}
          onOpenTvReceiverHere={
            onOpenTvMode
              ? () => {
                  setShowTvCastModal(false);
                  onOpenTvMode();
                }
              : undefined
          }
        />
      )}
    </div>
  );
}
