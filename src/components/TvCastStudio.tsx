import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Cast,
  Camera,
  Check,
  Copy,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Monitor,
  MonitorUp,
  Music,
  Power,
  RefreshCw,
  Smartphone,
  Sparkles,
  Sun,
  Moon,
  Tv,
  Type,
  Volume2,
  VolumeX,
  Wifi,
  X,
  ArrowLeft,
  Delete,
  SwitchCamera,
} from "lucide-react";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import { db } from "../lib/firebase";
import { handleFirestoreError, OperationType } from "../lib/firestoreError";
import { Button } from "./ui/button";
import { toast } from "sonner";

type TvCastMode = "idle" | "screen" | "camera" | "board";
type TvBoardFontSize = "normal" | "large" | "xlarge";
type TvBoardTheme = "dark" | "light";
type SenderTab = "smart_tv" | "cast_hdmi" | "native_guide";

interface TvCastSessionDoc {
  code: string;
  senderId: string;
  mode: TvCastMode;
  status: "waiting" | "connecting" | "connected" | "ended";
  offer?: string | null;
  answer?: string | null;
  boardTitle?: string;
  boardContent?: string;
  boardFontSize?: TvBoardFontSize;
  boardTheme?: TvBoardTheme;
  createdAt: string;
  updatedAt: string;
}

const RTC_ICE_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
    { urls: "stun:stun2.l.google.com:19302" },
  ],
};

function generateSixDigitCode(): string {
  const randomNum = Math.floor(100000 + Math.random() * 900000);
  return String(randomNum);
}

function formatCodeSpaced(code: string): string {
  const digits = code.replace(/\D/g, "").slice(0, 6);
  if (digits.length <= 3) return digits;
  return `${digits.slice(0, 3)} ${digits.slice(3)}`;
}

function detectDevicePlatform(): "android" | "ios" | "desktop" {
  if (typeof navigator === "undefined") return "desktop";
  const ua = navigator.userAgent || "";
  if (/iPad|iPhone|iPod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) {
    return "ios";
  }
  if (/Android/i.test(ua)) {
    return "android";
  }
  return "desktop";
}

function supportsDisplayMedia(): boolean {
  return Boolean(
    typeof navigator !== "undefined" &&
      navigator.mediaDevices &&
      typeof navigator.mediaDevices.getDisplayMedia === "function"
  );
}

function supportsPresentationApi(): boolean {
  return typeof window !== "undefined" && "PresentationRequest" in window;
}

async function clearCandidateCollection(
  code: string,
  subcol: "sender_candidates" | "receiver_candidates"
) {
  try {
    const snap = await getDocs(collection(db, "tv_cast_sessions", code, subcol));
    await Promise.all(snap.docs.map((d) => deleteDoc(d.ref).catch(() => {})));
  } catch {
    // Ignore cleanup errors on ephemeral signaling subcollections
  }
}

interface TvCastSenderModalProps {
  currentUserId: string;
  onClose: () => void;
  onOpenTvReceiverHere?: () => void;
}

export function TvCastSenderModal({
  currentUserId,
  onClose,
  onOpenTvReceiverHere,
}: TvCastSenderModalProps) {
  const [activeTab, setActiveTab] = useState<SenderTab>("smart_tv");
  const [sessionCode, setSessionCode] = useState<string>(() => generateSixDigitCode());
  const [sessionReady, setSessionReady] = useState(false);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [connectionState, setConnectionState] = useState<
    "waiting" | "connecting" | "connected"
  >("waiting");
  const [activeMode, setActiveMode] = useState<TvCastMode>("idle");
  const [facingMode, setFacingMode] = useState<"environment" | "user">("environment");
  const [micEnabled, setMicEnabled] = useState<boolean>(true);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(
    typeof document !== "undefined" ? Boolean(document.fullscreenElement) : false
  );
  const [wakeLockActive, setWakeLockActive] = useState<boolean>(false);
  const [isStartingStream, setIsStartingStream] = useState(false);
  const [screenShareUnsupportedMsg, setScreenShareUnsupportedMsg] = useState<string | null>(null);

  // Synced Musical TV Whiteboard state
  const [boardTitle, setBoardTitle] = useState("Aula de Música • IMO");
  const [boardContent, setBoardContent] = useState(
    "Campo Harmônico de Dó Maior (C):\nC  •  Dm  •  Em  •  F  •  G  •  Am  •  B°\n\nRitmo / Levada: ↓  ↓ ↑  ↑ ↓ ↑\nAndamento: 80 BPM"
  );
  const [boardFontSize, setBoardFontSize] = useState<TvBoardFontSize>("large");
  const [boardTheme, setBoardTheme] = useState<TvBoardTheme>("dark");

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);
  const remoteAnswerAppliedRef = useRef<string | null>(null);
  const receiverCandidatesUnsubRef = useRef<(() => void) | null>(null);
  const processedCandidateIdsRef = useRef<Set<string>>(new Set());

  const devicePlatform = useMemo(() => detectDevicePlatform(), []);
  const canUseDisplayMedia = useMemo(() => supportsDisplayMedia(), []);
  const canUsePresentation = useMemo(() => supportsPresentationApi(), []);

  const tvReceiverUrl = useMemo(() => {
    if (typeof window === "undefined") return "";
    return `${window.location.origin}/?tv=${sessionCode}`;
  }, [sessionCode]);

  const qrCodeUrl = useMemo(() => {
    if (!tvReceiverUrl) return "";
    return `https://api.qrserver.com/v1/create-qr-code/?size=220x220&margin=10&data=${encodeURIComponent(
      tvReceiverUrl
    )}`;
  }, [tvReceiverUrl]);

  // Monitor fullscreen state
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  // Create / initialize Firestore TV cast session whenever sessionCode changes
  useEffect(() => {
    let cancelled = false;
    setSessionReady(false);
    setSessionError(null);
    setConnectionState("waiting");
    remoteAnswerAppliedRef.current = null;

    const initSession = async () => {
      const nowIso = new Date().toISOString();
      const payload: TvCastSessionDoc = {
        code: sessionCode,
        senderId: currentUserId,
        mode: "idle",
        status: "waiting",
        offer: null,
        answer: null,
        boardTitle,
        boardContent,
        boardFontSize,
        boardTheme,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      try {
        await setDoc(doc(db, "tv_cast_sessions", sessionCode), payload);
        if (!cancelled) {
          setSessionReady(true);
        }
      } catch (err) {
        if (!cancelled) {
          setSessionError("Não foi possível iniciar o código de transmissão na TV.");
          try {
            handleFirestoreError(err, OperationType.WRITE, `tv_cast_sessions/${sessionCode}`);
          } catch {
            // logged cleanly
          }
        }
      }
    };

    initSession();

    const unsub = onSnapshot(
      doc(db, "tv_cast_sessions", sessionCode),
      async (snap) => {
        if (!snap.exists()) return;
        const data = snap.data() as TvCastSessionDoc;

        if (data.status === "connected") {
          setConnectionState("connected");
        } else if (data.status === "connecting") {
          setConnectionState("connecting");
        } else if (data.status === "waiting") {
          setConnectionState("waiting");
        }

        // Apply WebRTC answer from the TV when it arrives
        if (
          data.answer &&
          pcRef.current &&
          remoteAnswerAppliedRef.current !== data.answer
        ) {
          try {
            const parsedAnswer = JSON.parse(data.answer) as RTCSessionDescriptionInit;
            if (pcRef.current.signalingState === "have-local-offer") {
              await pcRef.current.setRemoteDescription(
                new RTCSessionDescription(parsedAnswer)
              );
              remoteAnswerAppliedRef.current = data.answer;
              setConnectionState("connected");
            }
          } catch (err) {
            console.error("Erro ao aplicar resposta WebRTC da TV:", err);
          }
        }
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.GET, `tv_cast_sessions/${sessionCode}`);
        } catch {
          // logged
        }
      }
    );

    return () => {
      cancelled = true;
      unsub();
    };
  }, [sessionCode, currentUserId]);

  const stopLocalMediaAndRtc = async (keepSessionAlive = true) => {
    if (receiverCandidatesUnsubRef.current) {
      receiverCandidatesUnsubRef.current();
      receiverCandidatesUnsubRef.current = null;
    }
    processedCandidateIdsRef.current.clear();
    remoteAnswerAppliedRef.current = null;

    if (pcRef.current) {
      try {
        pcRef.current.ontrack = null;
        pcRef.current.onicecandidate = null;
        pcRef.current.onconnectionstatechange = null;
        pcRef.current.close();
      } catch {
        // ignore
      }
      pcRef.current = null;
    }

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // ignore
        }
      });
      localStreamRef.current = null;
    }

    if (localVideoRef.current) {
      localVideoRef.current.srcObject = null;
    }

    if (keepSessionAlive && sessionReady) {
      try {
        await updateDoc(doc(db, "tv_cast_sessions", sessionCode), {
          mode: "idle",
          status: "waiting",
          offer: null,
          answer: null,
          updatedAt: new Date().toISOString(),
        });
      } catch {
        // ignore
      }
    }
    setActiveMode("idle");
    setConnectionState("waiting");
  };

  // Cleanup everything on unmount
  useEffect(() => {
    const codeSnapshot = sessionCode;
    return () => {
      if (receiverCandidatesUnsubRef.current) {
        receiverCandidatesUnsubRef.current();
      }
      if (pcRef.current) {
        try {
          pcRef.current.close();
        } catch {
          // ignore
        }
      }
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => {
          try {
            t.stop();
          } catch {
            // ignore
          }
        });
      }
      if (wakeLockRef.current) {
        wakeLockRef.current.release().catch(() => {});
      }
      // Mark session ended cleanly
      updateDoc(doc(db, "tv_cast_sessions", codeSnapshot), {
        status: "ended",
        mode: "idle",
        offer: null,
        updatedAt: new Date().toISOString(),
      }).catch(() => {});
    };
  }, [sessionCode]);

  const startRtcBroadcast = async (
    stream: MediaStream,
    mode: "screen" | "camera"
  ) => {
    await stopLocalMediaAndRtc(false);

    localStreamRef.current = stream;
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = stream;
      localVideoRef.current.play().catch(() => {});
    }

    // Listen for user stopping screen share via OS bar
    const primaryVideoTrack = stream.getVideoTracks()[0];
    if (primaryVideoTrack) {
      primaryVideoTrack.onended = () => {
        stopLocalMediaAndRtc(true);
        toast.info("Transmissão encerrada.");
      };
    }

    await clearCandidateCollection(sessionCode, "sender_candidates");
    await clearCandidateCollection(sessionCode, "receiver_candidates");

    const pc = new RTCPeerConnection(RTC_ICE_CONFIG);
    pcRef.current = pc;

    stream.getTracks().forEach((track) => {
      pc.addTrack(track, stream);
    });

    pc.onicecandidate = async (event) => {
      if (!event.candidate) return;
      try {
        await addDoc(
          collection(db, "tv_cast_sessions", sessionCode, "sender_candidates"),
          {
            candidate: JSON.stringify(event.candidate.toJSON()),
            createdAt: new Date().toISOString(),
          }
        );
      } catch {
        // ignore transient candidate errors
      }
    };

    pc.onconnectionstatechange = () => {
      if (!pcRef.current) return;
      const st = pcRef.current.connectionState;
      if (st === "connected") {
        setConnectionState("connected");
      } else if (st === "connecting") {
        setConnectionState("connecting");
      } else if (st === "disconnected" || st === "failed") {
        setConnectionState("waiting");
      }
    };

    // Listen for TV's ICE candidates
    processedCandidateIdsRef.current.clear();
    receiverCandidatesUnsubRef.current = onSnapshot(
      collection(db, "tv_cast_sessions", sessionCode, "receiver_candidates"),
      (snap) => {
        snap.docChanges().forEach((change) => {
          if (change.type !== "added") return;
          if (processedCandidateIdsRef.current.has(change.doc.id)) return;
          processedCandidateIdsRef.current.add(change.doc.id);
          const raw = change.doc.data()?.candidate;
          if (raw && pcRef.current) {
            try {
              const cand = JSON.parse(raw) as RTCIceCandidateInit;
              pcRef.current
                .addIceCandidate(new RTCIceCandidate(cand))
                .catch(() => {});
            } catch {
              // ignore malformed candidate
            }
          }
        });
      }
    );

    const offer = await pc.createOffer({
      offerToReceiveAudio: false,
      offerToReceiveVideo: false,
    });
    await pc.setLocalDescription(offer);

    await updateDoc(doc(db, "tv_cast_sessions", sessionCode), {
      mode,
      status: "waiting",
      offer: JSON.stringify(offer),
      answer: null,
      updatedAt: new Date().toISOString(),
    });

    setActiveMode(mode);
    setConnectionState("waiting");
    toast.success(
      mode === "screen"
        ? "Tela pronta! Abra o link ou código na Smart TV para espelhar."
        : "Câmera ao vivo pronta! Abra o código na Smart TV para visualizar."
    );
  };

  const handleStartScreenShare = async () => {
    setScreenShareUnsupportedMsg(null);
    if (!canUseDisplayMedia) {
      setScreenShareUnsupportedMsg(
        "O navegador deste celular/tablet não libera captura de tela direta pela web. Use o botão 'Transmitir Câmera ao Vivo' abaixo ou abra a aba 'Espelhar Celular/Tablet' (Smart View / AirPlay) para transmitir a tela inteira do aparelho na TV!"
      );
      return;
    }

    setIsStartingStream(true);
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 30, max: 60 } },
        audio: true,
      });
      await startRtcBroadcast(stream, "screen");
    } catch (err: any) {
      if (err?.name === "NotAllowedError") {
        toast.info("Compartilhamento de tela cancelado.");
      } else {
        setScreenShareUnsupportedMsg(
          "Este aparelho não permitiu compartilhar a tela pelo navegador. Você pode usar 'Transmitir Câmera ao Vivo', 'Quadro Musical na TV' ou o espelhamento nativo (Smart View / AirPlay)."
        );
      }
    } finally {
      setIsStartingStream(false);
    }
  };

  const handleStartCameraShare = async (targetFacing?: "environment" | "user") => {
    const nextFacing = targetFacing || facingMode;
    setScreenShareUnsupportedMsg(null);
    setIsStartingStream(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: nextFacing },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: micEnabled,
      });
      setFacingMode(nextFacing);
      await startRtcBroadcast(stream, "camera");
    } catch {
      toast.error(
        "Não foi possível acessar a câmera. Verifique as permissões de câmera no aparelho."
      );
    } finally {
      setIsStartingStream(false);
    }
  };

  const handleToggleMic = () => {
    const next = !micEnabled;
    setMicEnabled(next);
    if (localStreamRef.current) {
      localStreamRef.current.getAudioTracks().forEach((t) => {
        t.enabled = next;
      });
    }
  };

  const handleStartMusicalBoard = async () => {
    setScreenShareUnsupportedMsg(null);
    await stopLocalMediaAndRtc(false);
    try {
      await updateDoc(doc(db, "tv_cast_sessions", sessionCode), {
        mode: "board",
        status: "connected",
        offer: null,
        answer: null,
        boardTitle,
        boardContent,
        boardFontSize,
        boardTheme,
        updatedAt: new Date().toISOString(),
      });
      setActiveMode("board");
      toast.success("Quadro Musical projetado! Tudo que você digitar aparece ao vivo na TV.");
    } catch {
      toast.error("Erro ao projetar o quadro musical na TV.");
    }
  };

  // Sync whiteboard updates live to Firestore when activeMode === "board"
  useEffect(() => {
    if (activeMode !== "board" || !sessionReady) return;
    const timer = setTimeout(() => {
      updateDoc(doc(db, "tv_cast_sessions", sessionCode), {
        boardTitle: boardTitle.slice(0, 120),
        boardContent: boardContent.slice(0, 5000),
        boardFontSize,
        boardTheme,
        updatedAt: new Date().toISOString(),
      }).catch(() => {});
    }, 260);
    return () => clearTimeout(timer);
  }, [activeMode, sessionReady, sessionCode, boardTitle, boardContent, boardFontSize, boardTheme]);

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(sessionCode);
      setCopiedCode(true);
      toast.success(`Código ${formatCodeSpaced(sessionCode)} copiado!`);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      toast.error("Não foi possível copiar o código.");
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(tvReceiverUrl);
      setCopiedLink(true);
      toast.success("Link da TV copiado! Envie ou abra no navegador da Smart TV.");
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      toast.error("Não foi possível copiar o link.");
    }
  };

  const handleRegenerateCode = async () => {
    await stopLocalMediaAndRtc(false);
    setSessionCode(generateSixDigitCode());
    toast.success("Novo código de TV gerado!");
  };

  const handlePresentationCast = async () => {
    if (!canUsePresentation) {
      toast.info(
        "Use o navegador Chrome no Android ou PC para enviar direto ao Chromecast, ou abra o link na Smart TV."
      );
      return;
    }
    try {
      const PresentationReq = (window as any).PresentationRequest;
      const req = new PresentationReq([tvReceiverUrl]);
      await req.start();
      toast.success("Conexão enviada para a TV / Chromecast!");
    } catch (err: any) {
      if (err?.name !== "NotAllowedError" && err?.name !== "AbortError") {
        toast.info(
          "Nenhuma TV Chromecast encontrada automaticamente. Você pode usar o Código da Smart TV ou o Smart View / AirPlay."
        );
      }
    }
  };

  const handleToggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        toast.success("Modo Tela Cheia ativado para apresentação na TV!");
      } else {
        await document.exitFullscreen();
      }
    } catch {
      toast.info("Seu navegador não liberou tela cheia automática neste modo.");
    }
  };

  const handleToggleWakeLock = async () => {
    const navAny = navigator as any;
    if (!navAny?.wakeLock?.request) {
      toast.info("Este aparelho controla o bloqueio de tela nas configurações do sistema.");
      return;
    }
    try {
      if (wakeLockActive && wakeLockRef.current) {
        await wakeLockRef.current.release();
        wakeLockRef.current = null;
        setWakeLockActive(false);
        toast.info("Tela sempre ligada desativada.");
      } else {
        wakeLockRef.current = await navAny.wakeLock.request("screen");
        setWakeLockActive(true);
        toast.success("Tela sempre ligada ativada! O celular/tablet não apagará durante a aula.");
      }
    } catch {
      toast.info("Não foi possível ativar o modo tela sempre ligada agora.");
    }
  };

  return (
    <div className="fixed inset-0 z-[150] flex items-center justify-center p-2 sm:p-4">
      <div
        className="absolute inset-0 bg-black/80 backdrop-blur-md"
        onClick={onClose}
      />
      <div className="relative z-10 w-full max-w-4xl max-h-[94vh] overflow-y-auto rounded-3xl bg-zinc-950 border border-amber-500/30 text-white shadow-2xl">
        {/* Header */}
        <div className="sticky top-0 z-20 bg-zinc-950/95 backdrop-blur-md border-b border-zinc-800 px-5 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-11 w-11 rounded-2xl bg-amber-500/15 border border-amber-500/35 flex items-center justify-center text-amber-400 shrink-0">
              <Tv className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-black tracking-tight uppercase truncate">
                Transmitir para a TV
              </h2>
              <p className="text-xs text-zinc-400 truncate">
                Espelhe seu celular, tablet, câmera ou quadro musical direto na Smart TV
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
            title="Fechar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Mode Navigation Tabs */}
        <div className="px-5 pt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setActiveTab("smart_tv")}
            className={`px-3.5 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-2 border transition-all cursor-pointer ${
              activeTab === "smart_tv"
                ? "bg-amber-500 text-zinc-950 border-amber-300 shadow-lg"
                : "bg-zinc-900 text-zinc-300 border-zinc-800 hover:bg-zinc-800"
            }`}
          >
            <Wifi className="h-4 w-4" />
            <span>Smart TV Ao Vivo (Código / QR)</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("native_guide")}
            className={`px-3.5 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-2 border transition-all cursor-pointer ${
              activeTab === "native_guide"
                ? "bg-amber-500 text-zinc-950 border-amber-300 shadow-lg"
                : "bg-zinc-900 text-zinc-300 border-zinc-800 hover:bg-zinc-800"
            }`}
          >
            <Smartphone className="h-4 w-4" />
            <span>Espelhar Tela do Celular / Tablet</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("cast_hdmi")}
            className={`px-3.5 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-2 border transition-all cursor-pointer ${
              activeTab === "cast_hdmi"
                ? "bg-amber-500 text-zinc-950 border-amber-300 shadow-lg"
                : "bg-zinc-900 text-zinc-300 border-zinc-800 hover:bg-zinc-800"
            }`}
          >
            <Cast className="h-4 w-4" />
            <span>Chromecast / Cabo HDMI & Tela Cheia</span>
          </button>
        </div>

        {/* TAB 1: LIVE SMART TV PAIRING + STREAMING */}
        {activeTab === "smart_tv" && (
          <div className="p-5 space-y-5">
            {sessionError && (
              <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs font-bold text-rose-200">
                {sessionError}
              </div>
            )}

            {/* Step 1: TV Pairing Card (6-digit Code + QR Code) */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 rounded-2xl bg-zinc-900/90 border border-zinc-800 p-4 sm:p-5">
              <div className="md:col-span-8 space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-300 text-[10px] font-black uppercase tracking-widest">
                    Passo 1 • Conecte sua Smart TV
                  </span>
                  <span
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider border ${
                      connectionState === "connected"
                        ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/35"
                        : connectionState === "connecting"
                          ? "bg-sky-500/15 text-sky-300 border-sky-500/35"
                          : "bg-zinc-800 text-zinc-300 border-zinc-700"
                    }`}
                  >
                    {connectionState === "connected"
                      ? "TV Conectada"
                      : connectionState === "connecting"
                        ? "Conectando na TV..."
                        : "Aguardando TV"}
                  </span>
                </div>

                <p className="text-xs text-zinc-300 leading-relaxed">
                  Abra este portal no navegador da sua <strong className="text-white">Smart TV</strong>, toque em{" "}
                  <strong className="text-amber-300">Modo TV</strong> (sem precisar fazer login!) e digite o código abaixo — ou escaneie o QR Code:
                </p>

                <div className="flex flex-wrap items-center gap-3">
                  <div className="px-5 py-3 rounded-2xl bg-zinc-950 border-2 border-amber-500/50 font-mono text-2xl sm:text-3xl font-black tracking-[0.22em] text-amber-400 select-all">
                    {formatCodeSpaced(sessionCode)}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      onClick={handleCopyCode}
                      className="bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-bold rounded-xl h-10 px-3 flex items-center gap-1.5"
                    >
                      {copiedCode ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
                      <span>Copiar Código</span>
                    </Button>

                    <Button
                      type="button"
                      onClick={handleCopyLink}
                      className="bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-bold rounded-xl h-10 px-3 flex items-center gap-1.5"
                    >
                      {copiedLink ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
                      <span>Copiar Link da TV</span>
                    </Button>

                    <Button
                      type="button"
                      onClick={handleRegenerateCode}
                      title="Gerar novo código"
                      className="bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-bold rounded-xl h-10 px-3"
                    >
                      <RefreshCw className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </div>

              {/* QR Code Box */}
              <div className="md:col-span-4 flex flex-col items-center justify-center rounded-2xl bg-white p-3 text-zinc-950">
                {qrCodeUrl && (
                  <img
                    src={qrCodeUrl}
                    alt="QR Code para abrir na TV"
                    className="w-36 h-36 object-contain"
                    referrerPolicy="no-referrer"
                  />
                )}
                <span className="text-[10px] font-black uppercase tracking-wider text-zinc-700 mt-1 text-center">
                  Link Direto para a TV
                </span>
              </div>
            </div>

            {/* Step 2: Choose what to transmit */}
            <div className="space-y-3">
              <span className="text-[11px] font-black uppercase tracking-widest text-amber-400 block">
                Passo 2 • Escolha o que transmitir agora para a TV:
              </span>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <button
                  type="button"
                  disabled={!sessionReady || isStartingStream}
                  onClick={handleStartScreenShare}
                  className={`p-4 rounded-2xl border text-left transition-all cursor-pointer space-y-2 ${
                    activeMode === "screen"
                      ? "bg-emerald-600/20 border-emerald-400 text-white shadow-lg"
                      : "bg-zinc-900 border-zinc-800 hover:border-amber-500/50 text-zinc-200"
                  }`}
                >
                  <div className="h-10 w-10 rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center">
                    <MonitorUp className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="font-black text-sm">Transmitir Tela</p>
                    <p className="text-[11px] text-zinc-400 mt-0.5 leading-snug">
                      Mostra a tela ou aba do aparelho ao vivo na TV (PC, notebook e tablets compatíveis).
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  disabled={!sessionReady || isStartingStream}
                  onClick={() => handleStartCameraShare()}
                  className={`p-4 rounded-2xl border text-left transition-all cursor-pointer space-y-2 ${
                    activeMode === "camera"
                      ? "bg-sky-600/20 border-sky-400 text-white shadow-lg"
                      : "bg-zinc-900 border-zinc-800 hover:border-sky-500/50 text-zinc-200"
                  }`}
                >
                  <div className="h-10 w-10 rounded-xl bg-sky-500/15 text-sky-400 flex items-center justify-center">
                    <Camera className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="font-black text-sm">Câmera ao Vivo na TV</p>
                    <p className="text-[11px] text-zinc-400 mt-0.5 leading-snug">
                      Funciona em 100% dos celulares e tablets! Mostre o instrumento, mãos ou apostila em tela grande.
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  disabled={!sessionReady || isStartingStream}
                  onClick={handleStartMusicalBoard}
                  className={`p-4 rounded-2xl border text-left transition-all cursor-pointer space-y-2 ${
                    activeMode === "board"
                      ? "bg-amber-500/20 border-amber-400 text-white shadow-lg"
                      : "bg-zinc-900 border-zinc-800 hover:border-amber-500/50 text-zinc-200"
                  }`}
                >
                  <div className="h-10 w-10 rounded-xl bg-amber-500/15 text-amber-400 flex items-center justify-center">
                    <Type className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="font-black text-sm">Quadro Musical na TV</p>
                    <p className="text-[11px] text-zinc-400 mt-0.5 leading-snug">
                      Projete cifras, escalas, letras e exercícios em letras gigantes em tempo real na TV.
                    </p>
                  </div>
                </button>
              </div>

              {screenShareUnsupportedMsg && (
                <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <p className="leading-relaxed">{screenShareUnsupportedMsg}</p>
                  <Button
                    type="button"
                    onClick={() => setActiveTab("native_guide")}
                    className="bg-amber-500 hover:bg-amber-400 text-zinc-950 font-black text-xs rounded-xl shrink-0"
                  >
                    Ver Guia Smart View / AirPlay
                  </Button>
                </div>
              )}
            </div>

            {/* Active Stream Preview (Screen or Camera) */}
            {(activeMode === "screen" || activeMode === "camera") && (
              <div className="rounded-2xl border border-emerald-500/35 bg-zinc-900 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 animate-pulse" />
                    <span className="text-xs font-black uppercase tracking-wider text-emerald-300">
                      {activeMode === "screen"
                        ? "Transmitindo Tela para a TV"
                        : "Transmitindo Câmera ao Vivo para a TV"}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {activeMode === "camera" && (
                      <>
                        <Button
                          type="button"
                          onClick={() =>
                            handleStartCameraShare(
                              facingMode === "environment" ? "user" : "environment"
                            )
                          }
                          className="bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-bold rounded-xl h-9 px-3 flex items-center gap-1.5"
                        >
                          <SwitchCamera className="h-4 w-4" />
                          <span>
                            {facingMode === "environment" ? "Câmera Frontal" : "Câmera Traseira"}
                          </span>
                        </Button>

                        <Button
                          type="button"
                          onClick={handleToggleMic}
                          className={`text-xs font-bold rounded-xl h-9 px-3 flex items-center gap-1.5 ${
                            micEnabled
                              ? "bg-zinc-800 hover:bg-zinc-700 text-white"
                              : "bg-rose-600 hover:bg-rose-500 text-white"
                          }`}
                        >
                          {micEnabled ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
                          <span>{micEnabled ? "Áudio Ligado" : "Áudio Mudo"}</span>
                        </Button>
                      </>
                    )}

                    <Button
                      type="button"
                      onClick={() => stopLocalMediaAndRtc(true)}
                      className="bg-rose-600 hover:bg-rose-500 text-white text-xs font-black uppercase rounded-xl h-9 px-3.5 flex items-center gap-1.5"
                    >
                      <Power className="h-4 w-4" />
                      <span>Parar Transmissão</span>
                    </Button>
                  </div>
                </div>

                <div className="aspect-video w-full rounded-xl overflow-hidden bg-black border border-zinc-800">
                  <video
                    ref={localVideoRef}
                    autoPlay
                    muted
                    playsInline
                    className="w-full h-full object-contain"
                  />
                </div>
              </div>
            )}

            {/* Active Musical TV Whiteboard Editor */}
            {activeMode === "board" && (
              <div className="rounded-2xl border border-amber-500/40 bg-zinc-900 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-amber-400" />
                    <span className="text-xs font-black uppercase tracking-wider text-amber-300">
                      Quadro Musical ao Vivo na TV
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={boardFontSize}
                      onChange={(e) => setBoardFontSize(e.target.value as TvBoardFontSize)}
                      className="bg-zinc-950 border border-zinc-700 rounded-xl px-2.5 h-9 text-xs font-bold text-white"
                    >
                      <option value="normal">Letra Média</option>
                      <option value="large">Letra Grande (TV)</option>
                      <option value="xlarge">Letra Gigante (Sala)</option>
                    </select>

                    <Button
                      type="button"
                      onClick={() =>
                        setBoardTheme((t) => (t === "dark" ? "light" : "dark"))
                      }
                      className="bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-bold rounded-xl h-9 px-3 flex items-center gap-1.5"
                    >
                      {boardTheme === "dark" ? (
                        <Sun className="h-4 w-4 text-amber-400" />
                      ) : (
                        <Moon className="h-4 w-4 text-sky-300" />
                      )}
                      <span>{boardTheme === "dark" ? "Fundo Claro" : "Fundo Escuro"}</span>
                    </Button>

                    <Button
                      type="button"
                      onClick={() => stopLocalMediaAndRtc(true)}
                      className="bg-rose-600 hover:bg-rose-500 text-white text-xs font-black uppercase rounded-xl h-9 px-3 flex items-center gap-1.5"
                    >
                      <Power className="h-4 w-4" />
                      <span>Encerrar Quadro</span>
                    </Button>
                  </div>
                </div>

                <input
                  type="text"
                  value={boardTitle}
                  onChange={(e) => setBoardTitle(e.target.value)}
                  maxLength={120}
                  placeholder="Título da aula na TV..."
                  className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3.5 h-10 text-sm font-black text-amber-300 focus:outline-none focus:border-amber-500"
                />

                <textarea
                  value={boardContent}
                  onChange={(e) => setBoardContent(e.target.value)}
                  rows={6}
                  maxLength={5000}
                  placeholder="Digite aqui cifras, escalas, acordes, letras ou exercícios para aparecerem na TV..."
                  className="w-full bg-zinc-950 border border-zinc-700 rounded-xl p-3.5 text-sm font-mono text-white focus:outline-none focus:border-amber-500"
                />
              </div>
            )}

            {/* Shortcut to turn THIS device into a TV Receiver */}
            {onOpenTvReceiverHere && (
              <div className="pt-2 border-t border-zinc-800 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
                <span>Está abrindo este portal direto na Smart TV?</span>
                <Button
                  type="button"
                  onClick={onOpenTvReceiverHere}
                  className="bg-zinc-800 hover:bg-zinc-700 text-amber-300 font-black text-xs rounded-xl h-9 px-3.5 flex items-center gap-1.5"
                >
                  <Tv className="h-4 w-4" />
                  <span>Abrir Tela Receptora (Modo TV) neste aparelho</span>
                </Button>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: NATIVE PHONE / TABLET FULL SCREEN MIRRORING GUIDE */}
        {activeTab === "native_guide" && (
          <div className="p-5 space-y-5">
            <div className="rounded-2xl bg-amber-500/10 border border-amber-500/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <p className="text-sm font-black text-amber-300">
                  Espelhar a Tela Inteira do Celular ou Tablet na TV (com Áudio!)
                </p>
                <p className="text-xs text-zinc-300">
                  Ideal para mostrar o Afinador, Metrônomo, Apostilas, Quadro de Horários e tudo o que você toca no tablet direto na TV sem cabos.
                </p>
              </div>
              <div className="flex flex-wrap gap-2 shrink-0">
                <Button
                  type="button"
                  onClick={handleToggleFullscreen}
                  className="bg-amber-500 hover:bg-amber-400 text-zinc-950 font-black text-xs rounded-xl h-10 px-3.5 flex items-center gap-1.5"
                >
                  {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
                  <span>{isFullscreen ? "Sair Tela Cheia" : "Modo Tela Cheia"}</span>
                </Button>
                <Button
                  type="button"
                  onClick={handleToggleWakeLock}
                  className={`font-black text-xs rounded-xl h-10 px-3.5 flex items-center gap-1.5 ${
                    wakeLockActive
                      ? "bg-emerald-600 hover:bg-emerald-500 text-white"
                      : "bg-zinc-800 hover:bg-zinc-700 text-white"
                  }`}
                >
                  <Sun className="h-4 w-4" />
                  <span>{wakeLockActive ? "Tela Sempre Ligada: ON" : "Manter Tela Ligada"}</span>
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Android Card */}
              <div
                className={`rounded-2xl border p-4 space-y-3 ${
                  devicePlatform === "android"
                    ? "bg-emerald-500/10 border-emerald-400"
                    : "bg-zinc-900 border-zinc-800"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-black text-sm text-white">
                    Android (Celular e Tablet)
                  </span>
                  {devicePlatform === "android" && (
                    <span className="px-2 py-0.5 rounded bg-emerald-500 text-zinc-950 text-[10px] font-black uppercase">
                      Seu Aparelho
                    </span>
                  )}
                </div>
                <ol className="text-xs text-zinc-300 space-y-2 list-decimal list-inside leading-relaxed">
                  <li>
                    Conecte o celular/tablet e a Smart TV no <strong className="text-white">mesmo Wi-Fi</strong>.
                  </li>
                  <li>
                    Deslize o dedo de cima para baixo na tela para abrir os atalhos rápidos.
                  </li>
                  <li>
                    Toque em <strong className="text-emerald-300">Smart View</strong> (Samsung),{" "}
                    <strong className="text-emerald-300">Transmitir</strong> (Motorola/Google/Lenovo) ou{" "}
                    <strong className="text-emerald-300">Espelhar Tela</strong> (Xiaomi).
                  </li>
                  <li>
                    Escolha o nome da sua TV e toque em <strong className="text-white">Iniciar Agora</strong>.
                  </li>
                </ol>
              </div>

              {/* iPhone / iPad Card */}
              <div
                className={`rounded-2xl border p-4 space-y-3 ${
                  devicePlatform === "ios"
                    ? "bg-sky-500/10 border-sky-400"
                    : "bg-zinc-900 border-zinc-800"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-black text-sm text-white">
                    iPhone e iPad (AirPlay)
                  </span>
                  {devicePlatform === "ios" && (
                    <span className="px-2 py-0.5 rounded bg-sky-500 text-zinc-950 text-[10px] font-black uppercase">
                      Seu Aparelho
                    </span>
                  )}
                </div>
                <ol className="text-xs text-zinc-300 space-y-2 list-decimal list-inside leading-relaxed">
                  <li>
                    Conecte o iPhone/iPad e a Smart TV no <strong className="text-white">mesmo Wi-Fi</strong>.
                  </li>
                  <li>
                    Abra a <strong className="text-sky-300">Central de Controle</strong> (deslize do canto superior direito para baixo).
                  </li>
                  <li>
                    Toque no ícone <strong className="text-sky-300">Espelhar Tela</strong> (dois retângulos sobrepostos).
                  </li>
                  <li>
                    Selecione sua Smart TV compatível com AirPlay ou Apple TV e digite o código exibido na TV.
                  </li>
                </ol>
              </div>

              {/* PC / Notebook Card */}
              <div
                className={`rounded-2xl border p-4 space-y-3 ${
                  devicePlatform === "desktop"
                    ? "bg-amber-500/10 border-amber-400"
                    : "bg-zinc-900 border-zinc-800"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-black text-sm text-white">
                    Computador / Notebook
                  </span>
                  {devicePlatform === "desktop" && (
                    <span className="px-2 py-0.5 rounded bg-amber-500 text-zinc-950 text-[10px] font-black uppercase">
                      Seu Aparelho
                    </span>
                  )}
                </div>
                <ol className="text-xs text-zinc-300 space-y-2 list-decimal list-inside leading-relaxed">
                  <li>
                    No <strong className="text-amber-300">Google Chrome</strong>, clique nos 3 pontinhos (canto superior direito) → <strong className="text-white">Salvar e compartilhar → Transmitir</strong>.
                  </li>
                  <li>
                    Ou aperte <strong className="text-amber-300">Windows + K</strong> no Windows para transmitir sem fio para Smart TVs (Miracast).
                  </li>
                  <li>
                    Você também pode usar a aba <strong className="text-white">Smart TV Ao Vivo</strong> aqui mesmo para espelhar a tela pelo código!
                  </li>
                </ol>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: CHROMECAST / HDMI / PRESENTATION MODE */}
        {activeTab === "cast_hdmi" && (
          <div className="p-5 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-2xl bg-zinc-900 border border-zinc-800 p-5 space-y-3">
                <div className="h-11 w-11 rounded-2xl bg-sky-500/15 text-sky-400 flex items-center justify-center">
                  <Cast className="h-6 w-6" />
                </div>
                <h3 className="text-base font-black text-white">
                  Enviar para Chromecast / Google TV
                </h3>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Envia a tela receptora do portal diretamente para dispositivos Chromecast, Google TV ou telas sem fio detectadas pelo navegador Chrome.
                </p>
                <Button
                  type="button"
                  onClick={handlePresentationCast}
                  className="w-full bg-sky-600 hover:bg-sky-500 text-white font-black text-xs uppercase rounded-xl h-11 flex items-center justify-center gap-2"
                >
                  <Cast className="h-4 w-4" />
                  <span>Procurar TV / Chromecast</span>
                </Button>
              </div>

              <div className="rounded-2xl bg-zinc-900 border border-zinc-800 p-5 space-y-3">
                <div className="h-11 w-11 rounded-2xl bg-amber-500/15 text-amber-400 flex items-center justify-center">
                  <Monitor className="h-6 w-6" />
                </div>
                <h3 className="text-base font-black text-white">
                  Modo Apresentação (Cabo HDMI / USB-C)
                </h3>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Conectou o tablet, celular ou notebook via cabo HDMI? Ative a Tela Cheia e mantenha a tela sempre ligada para dar aula sem interrupções.
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    type="button"
                    onClick={handleToggleFullscreen}
                    className="bg-amber-500 hover:bg-amber-400 text-zinc-950 font-black text-xs uppercase rounded-xl h-11 flex items-center justify-center gap-1.5"
                  >
                    {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
                    <span>{isFullscreen ? "Sair" : "Tela Cheia"}</span>
                  </Button>
                  <Button
                    type="button"
                    onClick={handleToggleWakeLock}
                    className={`font-black text-xs uppercase rounded-xl h-11 flex items-center justify-center gap-1.5 ${
                      wakeLockActive
                        ? "bg-emerald-600 hover:bg-emerald-500 text-white"
                        : "bg-zinc-800 hover:bg-zinc-700 text-white"
                    }`}
                  >
                    <Sun className="h-4 w-4" />
                    <span>{wakeLockActive ? "Tela ON" : "Não Apagar"}</span>
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

interface TvCastReceiverScreenProps {
  initialCode?: string | null;
  onExit: () => void;
}

export function TvCastReceiverScreen({
  initialCode,
  onExit,
}: TvCastReceiverScreenProps) {
  const cleanInitial = (initialCode || "").replace(/\D/g, "").slice(0, 6);
  const [codeInput, setCodeInput] = useState<string>(cleanInitial);
  const [activeCode, setActiveCode] = useState<string | null>(
    cleanInitial.length === 6 ? cleanInitial : null
  );
  const [sessionData, setSessionData] = useState<TvCastSessionDoc | null>(null);
  const [sessionNotFound, setSessionNotFound] = useState(false);
  const [hasVideoStream, setHasVideoStream] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const processedOfferRef = useRef<string | null>(null);
  const senderCandidatesUnsubRef = useRef<(() => void) | null>(null);
  const processedSenderCandIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  const teardownRtc = () => {
    if (senderCandidatesUnsubRef.current) {
      senderCandidatesUnsubRef.current();
      senderCandidatesUnsubRef.current = null;
    }
    processedSenderCandIdsRef.current.clear();
    processedOfferRef.current = null;
    if (pcRef.current) {
      try {
        pcRef.current.ontrack = null;
        pcRef.current.onicecandidate = null;
        pcRef.current.close();
      } catch {
        // ignore
      }
      pcRef.current = null;
    }
    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = null;
    }
    setHasVideoStream(false);
  };

  useEffect(() => {
    if (!activeCode || activeCode.length !== 6) return;

    setSessionNotFound(false);
    teardownRtc();

    const sessionRef = doc(db, "tv_cast_sessions", activeCode);
    const unsub = onSnapshot(
      sessionRef,
      async (snap) => {
        if (!snap.exists()) {
          setSessionData(null);
          setSessionNotFound(true);
          teardownRtc();
          return;
        }

        const data = snap.data() as TvCastSessionDoc;
        setSessionNotFound(false);
        setSessionData(data);

        if (data.mode === "idle" || data.mode === "board" || !data.offer) {
          if (pcRef.current) {
            teardownRtc();
          }
          return;
        }

        // Handle new WebRTC offer for screen or camera stream
        if (
          (data.mode === "screen" || data.mode === "camera") &&
          data.offer &&
          processedOfferRef.current !== data.offer
        ) {
          teardownRtc();
          processedOfferRef.current = data.offer;

          try {
            const pc = new RTCPeerConnection(RTC_ICE_CONFIG);
            pcRef.current = pc;

            const inboundStream = new MediaStream();

            pc.ontrack = (event) => {
              if (event.streams && event.streams[0]) {
                event.streams[0].getTracks().forEach((t) => {
                  if (!inboundStream.getTracks().some((ex) => ex.id === t.id)) {
                    inboundStream.addTrack(t);
                  }
                });
              } else if (event.track) {
                inboundStream.addTrack(event.track);
              }

              if (remoteVideoRef.current) {
                remoteVideoRef.current.srcObject = inboundStream;
                remoteVideoRef.current.play().catch(() => {});
              }
              setHasVideoStream(true);
            };

            pc.onicecandidate = async (event) => {
              if (!event.candidate) return;
              try {
                await addDoc(
                  collection(db, "tv_cast_sessions", activeCode, "receiver_candidates"),
                  {
                    candidate: JSON.stringify(event.candidate.toJSON()),
                    createdAt: new Date().toISOString(),
                  }
                );
              } catch {
                // ignore
              }
            };

            const offerDesc = JSON.parse(data.offer) as RTCSessionDescriptionInit;
            await pc.setRemoteDescription(new RTCSessionDescription(offerDesc));

            // Listen to sender ICE candidates
            processedSenderCandIdsRef.current.clear();
            senderCandidatesUnsubRef.current = onSnapshot(
              collection(db, "tv_cast_sessions", activeCode, "sender_candidates"),
              (candSnap) => {
                candSnap.docChanges().forEach((change) => {
                  if (change.type !== "added") return;
                  if (processedSenderCandIdsRef.current.has(change.doc.id)) return;
                  processedSenderCandIdsRef.current.add(change.doc.id);
                  const raw = change.doc.data()?.candidate;
                  if (raw && pcRef.current) {
                    try {
                      const cand = JSON.parse(raw) as RTCIceCandidateInit;
                      pcRef.current
                        .addIceCandidate(new RTCIceCandidate(cand))
                        .catch(() => {});
                    } catch {
                      // ignore
                    }
                  }
                });
              }
            );

            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);

            await updateDoc(sessionRef, {
              answer: JSON.stringify(answer),
              status: "connected",
              updatedAt: new Date().toISOString(),
            });
          } catch (err) {
            console.error("Erro ao conectar transmissão na TV:", err);
          }
        }
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.GET, `tv_cast_sessions/${activeCode}`);
        } catch {
          // logged
        }
      }
    );

    return () => {
      unsub();
      teardownRtc();
    };
  }, [activeCode]);

  const handleDigitPress = (digit: string) => {
    setCodeInput((prev) => (prev.length < 6 ? prev + digit : prev));
  };

  const handleBackspace = () => {
    setCodeInput((prev) => prev.slice(0, -1));
  };

  const handleConnectSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleaned = codeInput.replace(/\D/g, "").slice(0, 6);
    if (cleaned.length !== 6) {
      toast.error("Digite os 6 números exibidos no celular ou tablet.");
      return;
    }
    setActiveCode(cleaned);
  };

  const handleToggleTvFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // ignore
    }
  };

  const handleToggleAudio = () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    if (remoteVideoRef.current) {
      remoteVideoRef.current.muted = nextMuted;
      remoteVideoRef.current.play().catch(() => {});
    }
  };

  const boardFontClass =
    sessionData?.boardFontSize === "xlarge"
      ? "text-3xl sm:text-5xl lg:text-6xl leading-snug"
      : sessionData?.boardFontSize === "normal"
        ? "text-lg sm:text-2xl lg:text-3xl leading-relaxed"
        : "text-2xl sm:text-4xl lg:text-5xl leading-snug";

  const isLightBoard = sessionData?.mode === "board" && sessionData?.boardTheme === "light";

  // SCREEN 1: Enter 6-digit code
  if (!activeCode) {
    return (
      <div className="min-h-screen w-full bg-zinc-950 text-white flex flex-col items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-lg rounded-3xl bg-zinc-900 border border-amber-500/30 p-6 sm:p-8 shadow-2xl space-y-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="h-12 w-12 rounded-2xl bg-amber-500/15 border border-amber-500/35 flex items-center justify-center text-amber-400">
                <Tv className="h-6 w-6" />
              </div>
              <div>
                <h1 className="text-xl font-black uppercase tracking-tight">
                  Modo TV • IMO
                </h1>
                <p className="text-xs text-zinc-400">
                  Receptor de Transmissão na Smart TV
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onExit}
              className="px-3 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Voltar</span>
            </button>
          </div>

          <p className="text-sm text-zinc-300 leading-relaxed">
            No celular, tablet ou computador, clique em{" "}
            <strong className="text-amber-400">Transmitir TV</strong> e digite abaixo o código de 6 dígitos:
          </p>

          <form onSubmit={handleConnectSubmit} className="space-y-4">
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={codeInput}
              onChange={(e) =>
                setCodeInput(e.target.value.replace(/\D/g, "").slice(0, 6))
              }
              placeholder="000000"
              className="w-full h-16 rounded-2xl bg-zinc-950 border-2 border-amber-500/50 text-center font-mono text-3xl sm:text-4xl font-black tracking-[0.3em] text-amber-400 focus:outline-none focus:border-amber-400"
            />

            {/* TV-remote & touchscreen friendly keypad */}
            <div className="grid grid-cols-3 gap-2">
              {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => handleDigitPress(d)}
                  className="h-12 rounded-xl bg-zinc-800 hover:bg-zinc-700 active:scale-95 text-lg font-black text-white transition-all cursor-pointer"
                >
                  {d}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setCodeInput("")}
                className="h-12 rounded-xl bg-zinc-800/70 hover:bg-zinc-700 text-xs font-black uppercase text-zinc-300 cursor-pointer"
              >
                Limpar
              </button>
              <button
                type="button"
                onClick={() => handleDigitPress("0")}
                className="h-12 rounded-xl bg-zinc-800 hover:bg-zinc-700 active:scale-95 text-lg font-black text-white transition-all cursor-pointer"
              >
                0
              </button>
              <button
                type="button"
                onClick={handleBackspace}
                className="h-12 rounded-xl bg-zinc-800/70 hover:bg-zinc-700 flex items-center justify-center text-zinc-200 cursor-pointer"
                title="Apagar último dígito"
              >
                <Delete className="h-5 w-5" />
              </button>
            </div>

            <Button
              type="submit"
              disabled={codeInput.length !== 6}
              className="w-full h-14 rounded-2xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-zinc-950 font-black text-base uppercase tracking-wider"
            >
              Conectar na Smart TV
            </Button>
          </form>
        </div>
      </div>
    );
  }

  // SCREEN 2: Active TV Receiver Display
  return (
    <div
      className={`min-h-screen w-full flex flex-col relative overflow-hidden ${
        isLightBoard ? "bg-white text-zinc-950" : "bg-black text-white"
      }`}
    >
      {/* Top Floating TV Control Strip */}
      <div className="fixed top-3 left-3 right-3 z-30 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="pointer-events-auto flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-zinc-950/80 backdrop-blur-md border border-zinc-700/80 text-white text-xs font-bold">
          <Tv className="h-4 w-4 text-amber-400" />
          <span>IMO TV</span>
          <span className="font-mono text-amber-400 font-black tracking-wider">
            {formatCodeSpaced(activeCode)}
          </span>
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          {hasVideoStream && (
            <button
              type="button"
              onClick={handleToggleAudio}
              className={`px-3.5 py-2 rounded-2xl text-xs font-black uppercase flex items-center gap-1.5 backdrop-blur-md border cursor-pointer transition-all ${
                isMuted
                  ? "bg-amber-500 text-zinc-950 border-amber-300 animate-pulse"
                  : "bg-zinc-950/80 text-white border-zinc-700 hover:bg-zinc-800"
              }`}
            >
              {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              <span>{isMuted ? "Ativar Som na TV" : "Som Ativo"}</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleToggleTvFullscreen}
            className="px-3.5 py-2 rounded-2xl bg-zinc-950/80 hover:bg-zinc-800 text-white border border-zinc-700 text-xs font-bold flex items-center gap-1.5 backdrop-blur-md cursor-pointer"
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            <span className="hidden sm:inline">{isFullscreen ? "Sair Tela Cheia" : "Tela Cheia"}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              teardownRtc();
              setActiveCode(null);
            }}
            className="px-3.5 py-2 rounded-2xl bg-zinc-950/80 hover:bg-zinc-800 text-zinc-200 border border-zinc-700 text-xs font-bold cursor-pointer"
          >
            Trocar Código
          </button>

          <button
            type="button"
            onClick={onExit}
            className="px-3.5 py-2 rounded-2xl bg-rose-600/90 hover:bg-rose-500 text-white text-xs font-black uppercase cursor-pointer"
          >
            Sair
          </button>
        </div>
      </div>

      {/* LIVE VIDEO STREAM (Screen or Camera) */}
      <video
        ref={remoteVideoRef}
        autoPlay
        muted={isMuted}
        playsInline
        className={`w-full h-screen object-contain bg-black ${
          hasVideoStream && (sessionData?.mode === "screen" || sessionData?.mode === "camera")
            ? "block"
            : "hidden"
        }`}
      />

      {/* LIVE MUSICAL WHITEBOARD */}
      {sessionData?.mode === "board" && (
        <div className="flex-1 w-full max-w-6xl mx-auto px-6 sm:px-12 pt-20 pb-10 flex flex-col justify-center space-y-6">
          <div className="flex items-center gap-3 border-b pb-4 border-amber-500/30">
            <Music className="h-8 w-8 sm:h-10 sm:w-10 text-amber-500 shrink-0" />
            <h1 className="text-2xl sm:text-4xl lg:text-5xl font-black tracking-tight">
              {sessionData.boardTitle || "Aula de Música • IMO"}
            </h1>
          </div>
          <pre
            className={`whitespace-pre-wrap break-words font-mono font-bold ${boardFontClass}`}
          >
            {sessionData.boardContent || ""}
          </pre>
        </div>
      )}

      {/* WAITING / NOT FOUND STATE */}
      {sessionData?.mode !== "board" && !hasVideoStream && (
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-5">
          <div className="h-20 w-20 rounded-3xl bg-amber-500/15 border border-amber-500/35 flex items-center justify-center text-amber-400">
            <Tv className="h-10 w-10" />
          </div>

          {sessionNotFound ? (
            <div className="space-y-2 max-w-md">
              <h2 className="text-2xl font-black text-rose-400">
                Código {formatCodeSpaced(activeCode)} não encontrado
              </h2>
              <p className="text-sm text-zinc-400">
                Verifique se a janela <strong className="text-white">Transmitir TV</strong> está aberta no celular ou tablet e confirme os 6 números.
              </p>
              <Button
                type="button"
                onClick={() => setActiveCode(null)}
                className="mt-3 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-black rounded-xl px-5 h-11"
              >
                Digitar Outro Código
              </Button>
            </div>
          ) : sessionData?.status === "ended" ? (
            <div className="space-y-2 max-w-md">
              <h2 className="text-2xl font-black text-amber-400">
                Transmissão encerrada
              </h2>
              <p className="text-sm text-zinc-400">
                O celular/tablet encerrou a transmissão. Abra novamente no aparelho para gerar um novo código.
              </p>
              <Button
                type="button"
                onClick={() => setActiveCode(null)}
                className="mt-3 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-black rounded-xl px-5 h-11"
              >
                Conectar Novo Código
              </Button>
            </div>
          ) : (
            <div className="space-y-2 max-w-lg">
              <h2 className="text-2xl sm:text-3xl font-black text-white">
                Smart TV Conectada ao Código{" "}
                <span className="text-amber-400 font-mono">
                  {formatCodeSpaced(activeCode)}
                </span>
              </h2>
              <p className="text-sm sm:text-base text-zinc-400 leading-relaxed">
                Pronto! Agora toque em <strong className="text-white">Transmitir Tela</strong>,{" "}
                <strong className="text-white">Câmera ao Vivo</strong> ou{" "}
                <strong className="text-white">Quadro Musical</strong> no seu celular ou tablet para exibir aqui automaticamente.
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
