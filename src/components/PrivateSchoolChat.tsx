import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  where,
} from "firebase/firestore";
import { db } from "../lib/firebase";
import { Button } from "./ui/button";
import { toast } from "sonner";
import {
  CheckCheck,
  Clock,
  ExternalLink,
  FileText,
  Film,
  Image as ImageIcon,
  Link as LinkIcon,
  Lock,
  MessageSquare,
  Music,
  Paperclip,
  Search,
  Send,
  Shield,
  Trash2,
  User,
  Users,
  Video,
  X,
} from "lucide-react";
import {
  type ChatAttachmentCollection,
  type ChatAttachmentMeta,
  deleteChatAttachment,
  uploadChatAttachment,
  validateChatFile,
} from "../lib/chatAttachments";
import {
  ChatAttachmentViewer,
  PendingAttachmentStrip,
} from "./ChatAttachmentViewer";

export type ExclusiveChatSchool = "gborges" | "insanos";

export interface ExclusiveSchoolChatMessage {
  id: string;
  chatRoomId: string;
  school: ExclusiveChatSchool;
  studentUid: string;
  studentRecordId?: string;
  studentName: string;
  studentEmail?: string;
  senderId: string;
  senderEmail?: string;
  senderName: string;
  senderRole: "student" | "owner";
  text: string;
  classLink?: string;
  attachment?: ChatAttachmentMeta;
  createdAt: any;
}

export interface ExclusiveChatContact {
  id: string; // Student record ID
  targetUid: string; // Canonical Firebase Auth UID when linked, or fallback record ID
  name: string;
  email?: string;
  phone?: string;
  instrument?: string;
  subtitle?: string;
  isLinkedToApp: boolean;
  status?: string;
}

interface PrivateSchoolChatProps {
  school: ExclusiveChatSchool;
  currentUser: {
    uid: string;
    email: string;
    name?: string;
    instrument?: string;
  };
  isOwnerView: boolean;
  contacts?: ExclusiveChatContact[];
  initialStudentKey?: string | null;
  unreadByRoom?: Record<string, number>;
  totalUnreadCount?: number;
  onActiveRoomChange?: (roomId: string | null) => void;
  onMarkRoomRead?: (roomId: string) => void;
  onMarkAllRead?: () => void;
  onBack?: () => void;
}

export function getExclusiveChatCollection(school: ExclusiveChatSchool): string {
  return school === "gborges" ? "gborges_chats" : "insanos_chats";
}

export function getExclusiveChatRoomId(
  school: ExclusiveChatSchool,
  studentUid: string
): string {
  return `${school}_${studentUid}`;
}

export function PrivateSchoolChat({
  school,
  currentUser,
  isOwnerView,
  contacts = [],
  initialStudentKey = null,
  unreadByRoom = {},
  totalUnreadCount = 0,
  onActiveRoomChange,
  onMarkRoomRead,
  onMarkAllRead,
  onBack,
}: PrivateSchoolChatProps) {
  const isGborges = school === "gborges";
  const collectionName = getExclusiveChatCollection(school);
  const currentEmail = (currentUser.email || "").toLowerCase().trim();

  const [selectedTargetUid, setSelectedTargetUid] = useState<string | null>(() => {
    if (!isOwnerView) return currentUser.uid;
    return initialStudentKey || null;
  });
  const [mobileView, setMobileView] = useState<"contacts" | "chat">(() =>
    !isOwnerView || initialStudentKey ? "chat" : "contacts"
  );
  const [searchTerm, setSearchTerm] = useState("");
  const [messages, setMessages] = useState<ExclusiveSchoolChatMessage[]>([]);
  const [optimisticMsgs, setOptimisticMsgs] = useState<ExclusiveSchoolChatMessage[]>([]);
  const [loadingMsgs, setLoadingMsgs] = useState(true);

  const [messageText, setMessageText] = useState("");
  const [attachLink, setAttachLink] = useState("");
  const [showAttachInput, setShowAttachInput] = useState(false);
  const [showAttachMenu, setShowAttachMenu] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState<{ percent: number; label: string } | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const imageInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const docInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const onActiveRoomChangeRef = useRef(onActiveRoomChange);
  const onMarkRoomReadRef = useRef(onMarkRoomRead);
  const unreadByRoomRef = useRef(unreadByRoom);

  useEffect(() => {
    onActiveRoomChangeRef.current = onActiveRoomChange;
  }, [onActiveRoomChange]);

  useEffect(() => {
    onMarkRoomReadRef.current = onMarkRoomRead;
  }, [onMarkRoomRead]);

  useEffect(() => {
    unreadByRoomRef.current = unreadByRoom;
  }, [unreadByRoom]);

  const scrollToBottom = (behavior: ScrollBehavior = "smooth") => {
    messagesEndRef.current?.scrollIntoView({ behavior });
  };

  useEffect(() => {
    if (isOwnerView && initialStudentKey) {
      setSelectedTargetUid(initialStudentKey);
      setMobileView("chat");
    }
  }, [isOwnerView, initialStudentKey]);

  useEffect(() => {
    if (!isOwnerView) {
      setSelectedTargetUid(currentUser.uid);
      return;
    }
    if (contacts.length === 0) {
      setSelectedTargetUid(null);
      return;
    }
    const stillExists =
      selectedTargetUid &&
      contacts.some(
        (c) => c.targetUid === selectedTargetUid || c.id === selectedTargetUid
      );
    if (!stillExists) {
      const unreadMap = unreadByRoomRef.current;
      const firstWithUnread = contacts.find(
        (c) => (unreadMap[getExclusiveChatRoomId(school, c.targetUid)] || 0) > 0
      );
      setSelectedTargetUid((firstWithUnread || contacts[0]).targetUid);
    }
  }, [isOwnerView, contacts, selectedTargetUid, currentUser.uid, school]);

  const activeContact = useMemo<ExclusiveChatContact | null>(() => {
    if (!isOwnerView) {
      return {
        id: currentUser.uid,
        targetUid: currentUser.uid,
        name: currentUser.name || (isGborges ? "Aluno Gborges" : "Membro Insanos / Lokas MC"),
        email: currentEmail,
        instrument: currentUser.instrument || "Música",
        isLinkedToApp: true,
      };
    }
    if (!selectedTargetUid) return contacts[0] || null;
    return (
      contacts.find(
        (c) => c.targetUid === selectedTargetUid || c.id === selectedTargetUid
      ) ||
      contacts[0] ||
      null
    );
  }, [isOwnerView, currentUser, currentEmail, isGborges, selectedTargetUid, contacts]);

  const activeTargetUid = isOwnerView ? activeContact?.targetUid || null : currentUser.uid;
  const activeRoomId = activeTargetUid
    ? getExclusiveChatRoomId(school, activeTargetUid)
    : null;

  useEffect(() => {
    onActiveRoomChangeRef.current?.(activeRoomId);
    return () => {
      onActiveRoomChangeRef.current?.(null);
    };
  }, [activeRoomId]);

  useEffect(() => {
    if (!loadingMsgs && activeRoomId) {
      onMarkRoomReadRef.current?.(activeRoomId);
    }
  }, [loadingMsgs, activeRoomId, messages.length]);

  // Listen strictly to this exclusive school's collection for the active studentUid
  useEffect(() => {
    if (!activeTargetUid) {
      setMessages([]);
      setLoadingMsgs(false);
      return;
    }

    setLoadingMsgs(true);
    setOptimisticMsgs([]);

    const chatCol = collection(db, collectionName);
    const q = query(chatCol, where("studentUid", "==", activeTargetUid));

    const unsub = onSnapshot(
      q,
      (snapshot) => {
        const list: ExclusiveSchoolChatMessage[] = [];
        snapshot.forEach((docSnap) => {
          list.push({
            id: docSnap.id,
            ...(docSnap.data() as any),
          });
        });
        list.sort((a, b) => {
          const tA = a.createdAt?.seconds
            ? a.createdAt.seconds * 1000
            : a.createdAt
              ? new Date(a.createdAt).getTime()
              : 0;
          const tB = b.createdAt?.seconds
            ? b.createdAt.seconds * 1000
            : b.createdAt
              ? new Date(b.createdAt).getTime()
              : 0;
          return tA - tB;
        });
        setMessages(list);
        setLoadingMsgs(false);
      },
      (err) => {
        console.error(`Erro ao carregar mensagens (${collectionName}):`, err);
        toast.error("Erro ao carregar mensagens do bate-papo exclusivo.");
        setLoadingMsgs(false);
      }
    );

    return () => unsub();
  }, [collectionName, activeTargetUid]);

  const combinedMessages = useMemo(() => {
    const all = [...messages, ...optimisticMsgs];
    all.sort((a, b) => {
      const tA = a.createdAt?.seconds
        ? a.createdAt.seconds * 1000
        : a.createdAt
          ? new Date(a.createdAt).getTime()
          : 0;
      const tB = b.createdAt?.seconds
        ? b.createdAt.seconds * 1000
        : b.createdAt
          ? new Date(b.createdAt).getTime()
          : 0;
      return tA - tB;
    });
    return all;
  }, [messages, optimisticMsgs]);

  useEffect(() => {
    if (!loadingMsgs) {
      setTimeout(() => scrollToBottom("smooth"), 70);
    }
  }, [combinedMessages.length, loadingMsgs]);

  const filteredContacts = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const list = !q
      ? contacts
      : contacts.filter((c) =>
          `${c.name} ${c.email || ""} ${c.instrument || ""} ${c.subtitle || ""}`
            .toLowerCase()
            .includes(q)
        );
    // Sort unread first, then linked-to-app, then alphabetical
    return [...list].sort((a, b) => {
      const uA = unreadByRoom[getExclusiveChatRoomId(school, a.targetUid)] || 0;
      const uB = unreadByRoom[getExclusiveChatRoomId(school, b.targetUid)] || 0;
      if (uA !== uB) return uB - uA;
      if (a.isLinkedToApp !== b.isLinkedToApp) return a.isLinkedToApp ? -1 : 1;
      return a.name.localeCompare(b.name, "pt-BR");
    });
  }, [contacts, searchTerm, unreadByRoom, school]);

  const handlePickFile = (file?: File | null) => {
    if (!file) return;
    const validation = validateChatFile(file);
    if (!validation.valid) {
      toast.error(validation.error || "Arquivo não suportado.");
      return;
    }
    setSelectedFile(file);
    setShowAttachMenu(false);
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    handlePickFile(file);
  };

  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanText = messageText.trim();
    const cleanLink = attachLink.trim();
    if (!cleanText && !cleanLink && !selectedFile) return;
    if (!activeTargetUid || !activeContact || !activeRoomId) {
      toast.error("Selecione um aluno para iniciar a conversa.");
      return;
    }

    setIsSending(true);
    try {
      const cleanStudentName =
        (activeContact.name || "Aluno").trim().slice(0, 200) || "Aluno";
      const cleanSenderName =
        (
          currentUser.name ||
          (isOwnerView ? "Prof. Ronan Barbosa" : cleanStudentName)
        )
          .trim()
          .slice(0, 200) || "Prof. Ronan Barbosa";

      const payload: Record<string, any> = {
        chatRoomId: activeRoomId.slice(0, 200),
        school,
        studentUid: activeTargetUid.slice(0, 128),
        studentRecordId: (activeContact.id || activeTargetUid).slice(0, 128),
        studentName: cleanStudentName,
        studentEmail: (activeContact.email || "").trim().slice(0, 200),
        senderId: currentUser.uid.slice(0, 128),
        senderEmail: currentEmail.slice(0, 200),
        senderName: cleanSenderName,
        senderRole: (isOwnerView ? "owner" : "student") as "owner" | "student",
        text: cleanText.slice(0, 5000),
        classLink: cleanLink.slice(0, 1000),
        createdAt: serverTimestamp(),
      };

      if (selectedFile) {
        const uploadedMeta = await uploadChatAttachment({
          file: selectedFile,
          chatCollection: collectionName as ChatAttachmentCollection,
          chatRoomId: payload.chatRoomId,
          studentId: payload.studentUid,
          senderId: currentUser.uid,
          onProgress: (percent, label) => setUploadProgress({ percent, label }),
        });
        payload.attachment = uploadedMeta;
      }

      const tempMsg: ExclusiveSchoolChatMessage = {
        id: `temp_${Date.now()}`,
        ...(payload as any),
        createdAt: new Date(),
      };

      setOptimisticMsgs([tempMsg]);
      setMessageText("");
      setAttachLink("");
      setSelectedFile(null);
      setUploadProgress(null);
      setShowAttachInput(false);
      setShowAttachMenu(false);
      setTimeout(() => scrollToBottom("smooth"), 50);

      await addDoc(collection(db, collectionName), payload);
      setOptimisticMsgs([]);
    } catch (err: any) {
      setOptimisticMsgs([]);
      setUploadProgress(null);
      console.error(`Erro ao enviar mensagem (${collectionName}):`, err);
      toast.error(
        err instanceof Error && err.message && !err.message.includes("{")
          ? err.message
          : "Não foi possível enviar a mensagem ou o arquivo. Verifique sua conexão ou permissões."
      );
    } finally {
      setIsSending(false);
    }
  };

  const handleDeleteMessage = async (msg: ExclusiveSchoolChatMessage) => {
    if (confirmDeleteId !== msg.id) {
      setConfirmDeleteId(msg.id);
      toast.warning("Clique novamente na lixeira para confirmar a exclusão.");
      return;
    }
    try {
      await deleteDoc(doc(db, collectionName, msg.id));
      if (msg.attachment) {
        await deleteChatAttachment(msg.attachment);
      }
      setConfirmDeleteId(null);
      toast.success("Mensagem removida.");
    } catch (err) {
      console.error("Erro ao excluir mensagem:", err);
      toast.error("Não foi possível remover a mensagem.");
    }
  };

  const formatTime = (ts: any) => {
    if (!ts) return "Enviando...";
    try {
      const date = ts?.toDate
        ? ts.toDate()
        : ts?.seconds
          ? new Date(ts.seconds * 1000)
          : new Date(ts);
      if (isNaN(date.getTime())) return "Agora";
      const now = new Date();
      const isToday = now.toDateString() === date.toDateString();
      const hh = String(date.getHours()).padStart(2, "0");
      const mm = String(date.getMinutes()).padStart(2, "0");
      if (isToday) return `Hoje às ${hh}:${mm}`;
      return `${date.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })} às ${hh}:${mm}`;
    } catch {
      return "Agora";
    }
  };

  const quickPrompts = isOwnerView
    ? isGborges
      ? [
          "Olá! Tudo pronto para nossa aula desta semana na Gborges?",
          "Ótima evolução no treino! Mantenha o metrônomo lento no início.",
          "Pode enviar um vídeo curto praticando esse trecho para eu avaliar?",
          "Aviso de horário: confirmando nossa próxima aula.",
        ]
      : [
          "Salve! Tudo pronto para nossa aula pelo convênio Insanos / Lokas MC?",
          "Ótima evolução! Continue praticando com o metrônomo.",
          "Pode mandar um vídeo curto do exercício para eu corrigir sua postura?",
          "Confirmando nosso próximo horário de aula!",
        ]
    : isGborges
      ? [
          "Olá Prof. Ronan! Tenho uma dúvida sobre a aula.",
          "Gravei meu treino, posso enviar para avaliação?",
          "Preciso confirmar ou remarcar meu horário na Gborges.",
          "Consegui tocar o exercício completo!",
        ]
      : [
          "Olá Prof. Ronan! Tenho uma dúvida sobre a lição.",
          "Gravei um vídeo praticando, pode avaliar?",
          "Gostaria de combinar meu horário desta semana.",
          "Consegui executar o exercício com o metrônomo!",
        ];

  // Theme tokens
  const theme = isGborges
    ? {
        border: "border-emerald-500/30",
        headerBg: "from-zinc-900 via-emerald-950/50 to-zinc-900",
        iconRing: "from-emerald-400 to-teal-500",
        iconText: "text-emerald-400",
        title: "Bate-Papo Exclusivo • Gborges",
        subtitle: isOwnerView
          ? "Canal particular 100% isolado do IMO para conversar com seus alunos da Escola Gborges."
          : "Canal direto e exclusivo entre você (Aluno Gborges) e o Prof. Ronan Barbosa.",
        pillClass: "bg-emerald-500 text-zinc-950",
        accentBadge: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
        activeContact: "bg-emerald-500/15 border-emerald-400/50 shadow-md",
        ownBubble: "bg-emerald-500 text-zinc-950",
        ownMeta: "text-emerald-950/75",
        sendBtn: "bg-emerald-500 hover:bg-emerald-400 text-zinc-950",
      }
    : {
        border: "border-zinc-400/35",
        headerBg: "from-zinc-900 via-zinc-800/70 to-zinc-900",
        iconRing: "from-zinc-100 to-zinc-400",
        iconText: "text-zinc-100",
        title: "Bate-Papo Exclusivo • Insanos MC & Lokas MC",
        subtitle: isOwnerView
          ? "Canal particular 100% isolado do IMO para conversar com membros do convênio Insanos MC & Lokas MC."
          : "Canal direto e exclusivo entre membros Insanos MC / Lokas MC e o Prof. Ronan Barbosa.",
        pillClass: "bg-zinc-100 text-zinc-950",
        accentBadge: "bg-zinc-200/15 text-zinc-100 border-zinc-400/40",
        activeContact: "bg-zinc-100/15 border-zinc-300/60 shadow-md",
        ownBubble: "bg-zinc-100 text-zinc-950",
        ownMeta: "text-zinc-700",
        sendBtn: "bg-zinc-100 hover:bg-white text-zinc-950",
      };

  return (
    <div
      className={`w-full flex flex-col h-[720px] max-h-[85vh] bg-zinc-950 text-zinc-100 rounded-3xl border ${theme.border} shadow-2xl overflow-hidden`}
    >
      {/* Top Banner */}
      <div
        className={`bg-gradient-to-r ${theme.headerBg} border-b border-zinc-800/80 px-4 md:px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0`}
      >
        <div className="flex items-center gap-3">
          {onBack && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onBack}
              className="text-zinc-400 hover:text-white hover:bg-zinc-800 rounded-xl px-2.5 py-1 text-xs"
            >
              ← Voltar
            </Button>
          )}
          <div
            className={`h-10 w-10 rounded-2xl bg-gradient-to-tr ${theme.iconRing} p-0.5 shadow-md flex items-center justify-center shrink-0`}
          >
            <div className="w-full h-full bg-zinc-950 rounded-[14px] flex items-center justify-center">
              <MessageSquare className={`w-5 h-5 ${theme.iconText}`} />
            </div>
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm md:text-base font-black uppercase tracking-tight text-white">
                {theme.title}
              </h2>
              <span
                className={`text-[10px] px-2 py-0.5 rounded-full font-black uppercase border ${theme.accentBadge}`}
              >
                Separado do IMO
              </span>
              <span className="text-[10px] bg-zinc-800 text-zinc-200 border border-zinc-700 px-2 py-0.5 rounded-full font-black tabular-nums">
                {combinedMessages.length}{" "}
                {combinedMessages.length === 1 ? "mensagem" : "mensagens"}
              </span>
            </div>
            <p className="text-[11px] text-zinc-400 font-medium line-clamp-1">
              {theme.subtitle}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto shrink-0">
          {isOwnerView && totalUnreadCount > 0 && onMarkAllRead && (
            <button
              type="button"
              onClick={onMarkAllRead}
              className="flex items-center gap-1.5 bg-rose-600/20 hover:bg-rose-600/30 border border-rose-500/40 text-rose-200 px-3 py-1.5 rounded-xl text-[11px] font-bold transition-colors cursor-pointer"
            >
              <CheckCheck className="w-3.5 h-3.5 text-rose-400" />
              <span>Marcar lidas ({totalUnreadCount})</span>
            </button>
          )}
          <div
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-black border ${theme.accentBadge}`}
          >
            <Lock className="w-3.5 h-3.5" />
            <span>
              {isGborges ? "Exclusivo Gborges" : "Exclusivo Insanos / Lokas"}
            </span>
          </div>
        </div>
      </div>

      {/* Main Split Container */}
      <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
        {/* Owner Sidebar: Student Contacts */}
        {isOwnerView && (
          <aside
            className={`w-full md:w-80 lg:w-96 border-b md:border-b-0 md:border-r border-zinc-800 bg-zinc-900/60 flex flex-col shrink-0 ${
              mobileView === "chat" ? "hidden md:flex" : "flex"
            }`}
          >
            <div className="p-3 bg-zinc-950 border-b border-zinc-800 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black uppercase tracking-wider text-zinc-200 flex items-center gap-1.5">
                  <Users className="w-4 h-4" />
                  <span>
                    {isGborges ? "Alunos Gborges" : "Alunos Insanos MC"} (
                    {filteredContacts.length})
                  </span>
                </span>
                {totalUnreadCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-black tabular-nums">
                    {totalUnreadCount} nova{totalUnreadCount > 1 ? "s" : ""}
                  </span>
                )}
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Buscar aluno por nome ou instrumento..."
                  className="w-full bg-zinc-900 border border-zinc-800 rounded-xl pl-8 pr-3 h-9 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-zinc-500"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
              {filteredContacts.length === 0 ? (
                <div className="p-6 text-center space-y-2 text-zinc-400">
                  <Users className="w-8 h-8 mx-auto text-zinc-600" />
                  <p className="text-xs font-bold">
                    Nenhum aluno cadastrado neste espaço ainda.
                  </p>
                  <p className="text-[11px] text-zinc-500">
                    {isGborges
                      ? "Cadastre os alunos da Escola Gborges manualmente na aba Alunos (exclusivo Prof. Ronan)."
                      : "Cadastre alunos na aba de alunos ou aprove solicitações de login para conversar por aqui."}
                  </p>
                </div>
              ) : (
                filteredContacts.map((contact) => {
                  const roomId = getExclusiveChatRoomId(school, contact.targetUid);
                  const unread = unreadByRoom[roomId] || 0;
                  const isActive = activeContact?.targetUid === contact.targetUid;
                  return (
                    <button
                      key={`${contact.id}_${contact.targetUid}`}
                      type="button"
                      onClick={() => {
                        setSelectedTargetUid(contact.targetUid);
                        setMobileView("chat");
                        onMarkRoomRead?.(roomId);
                      }}
                      className={`w-full text-left p-3 rounded-2xl border transition-all flex items-center justify-between gap-2.5 cursor-pointer ${
                        isActive
                          ? theme.activeContact
                          : "bg-zinc-950/60 border-zinc-800/80 hover:border-zinc-700"
                      }`}
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-black text-white truncate">
                            {contact.name}
                          </span>
                          {contact.isLinkedToApp ? (
                            <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                              App Ativo
                            </span>
                          ) : (
                            <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-400">
                              Sem Login
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-zinc-400 truncate">
                          {contact.subtitle || contact.instrument || "Música"}
                        </p>
                        {contact.email && (
                          <p className="text-[10px] text-zinc-500 truncate">
                            {contact.email}
                          </p>
                        )}
                      </div>

                      {unread > 0 && (
                        <span className="min-w-[22px] h-[22px] px-1.5 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center tabular-nums shrink-0 animate-pulse">
                          {unread > 99 ? "99+" : unread}
                        </span>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </aside>
        )}

        {/* Chat Thread Area */}
        <section
          className={`flex-1 flex flex-col bg-zinc-950/70 overflow-hidden ${
            isOwnerView && mobileView === "contacts" ? "hidden md:flex" : "flex"
          }`}
        >
          {/* Active Room Header */}
          <div className="px-4 md:px-6 py-3 bg-zinc-900/80 border-b border-zinc-800 flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              {isOwnerView && (
                <button
                  type="button"
                  onClick={() => setMobileView("contacts")}
                  className="md:hidden bg-zinc-800 hover:bg-zinc-700 text-zinc-200 px-2.5 py-1.5 rounded-xl text-xs font-bold"
                >
                  ← Alunos
                </button>
              )}
              <div
                className={`h-9 w-9 rounded-full flex items-center justify-center shrink-0 font-black text-xs ${theme.pillClass}`}
              >
                {isOwnerView ? <User className="w-4 h-4" /> : <Music className="w-4 h-4" />}
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-black text-white truncate">
                  {isOwnerView
                    ? activeContact
                      ? activeContact.name
                      : "Selecione um aluno"
                    : "Prof. Ronan Barbosa"}
                </h3>
                <p className="text-[11px] text-zinc-400 truncate">
                  {isOwnerView
                    ? activeContact
                      ? activeContact.isLinkedToApp
                        ? `${activeContact.subtitle || activeContact.instrument || "Música"} • Conectado no app`
                        : isGborges
                          ? `${activeContact.subtitle || activeContact.instrument || "Música"} • Cadastro manual exclusivo do Prof. Ronan`
                          : `${activeContact.subtitle || activeContact.instrument || "Música"} • Mensagens aparecerão assim que o aluno entrar pela aba "Sou Insanos / Lokas MC"`
                      : "Escolha um aluno à esquerda"
                    : isGborges
                      ? "Professor Responsável • Canal Particular Escola Gborges"
                      : "Professor Responsável • Convênio Insanos MC & Lokas MC"}
                </p>
              </div>
            </div>

            <div className="hidden sm:flex items-center gap-1.5 text-[10px] font-bold text-zinc-400 bg-zinc-950 border border-zinc-800 px-2.5 py-1 rounded-full shrink-0">
              <Shield className="w-3 h-3 text-emerald-400" />
              <span>Chat Privado & Isolado</span>
            </div>
          </div>

          {/* Messages Stream */}
          <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-3">
            {loadingMsgs ? (
              <div className="h-full flex flex-col items-center justify-center text-zinc-500 gap-2">
                <Clock className="w-7 h-7 animate-spin" />
                <span className="text-xs font-bold uppercase tracking-wider">
                  Carregando conversa exclusiva...
                </span>
              </div>
            ) : !activeContact ? (
              <div className="h-full flex flex-col items-center justify-center text-center text-zinc-400 p-6 space-y-2">
                <MessageSquare className="w-10 h-10 text-zinc-600" />
                <p className="text-sm font-bold">
                  Selecione um aluno para abrir o bate-papo exclusivo.
                </p>
              </div>
            ) : combinedMessages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center text-zinc-400 p-6 space-y-3">
                <div
                  className={`h-14 w-14 rounded-2xl flex items-center justify-center border ${theme.accentBadge}`}
                >
                  <MessageSquare className="w-7 h-7" />
                </div>
                <div className="space-y-1 max-w-sm">
                  <p className="text-sm font-black text-white">
                    Nenhuma mensagem ainda nesta sala
                  </p>
                  <p className="text-xs text-zinc-400">
                    {isOwnerView
                      ? `Envie a primeira mensagem exclusiva para ${activeContact.name}. Este chat é 100% separado da IMO.`
                      : "Envie sua mensagem para o Prof. Ronan! Este canal é exclusivo e separado do chat da IMO."}
                  </p>
                </div>
              </div>
            ) : (
              combinedMessages.map((msg) => {
                const isMine = msg.senderId === currentUser.uid;
                const canDelete = isOwnerView || isMine;
                return (
                  <div
                    key={msg.id}
                    className={`flex ${isMine ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      className={`max-w-[85%] sm:max-w-[75%] rounded-2xl px-4 py-3 space-y-1.5 shadow-md ${
                        isMine
                          ? theme.ownBubble
                          : "bg-zinc-900 border border-zinc-800 text-zinc-100"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <span
                          className={`text-[10px] font-black uppercase tracking-wider ${
                            isMine ? theme.ownMeta : "text-zinc-400"
                          }`}
                        >
                          {msg.senderRole === "owner"
                            ? `Prof. Ronan • ${isGborges ? "Gborges" : "Insanos MC"}`
                            : msg.senderName}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`text-[10px] ${
                              isMine ? theme.ownMeta : "text-zinc-500"
                            }`}
                          >
                            {formatTime(msg.createdAt)}
                          </span>
                          {canDelete && !msg.id.startsWith("temp_") && (
                            <button
                              type="button"
                              onClick={() => handleDeleteMessage(msg)}
                              className={`p-1 rounded hover:bg-black/15 transition-colors cursor-pointer ${
                                confirmDeleteId === msg.id
                                  ? "text-red-500 font-black"
                                  : isMine
                                    ? "text-zinc-700 hover:text-red-700"
                                    : "text-zinc-500 hover:text-red-400"
                              }`}
                              title={
                                confirmDeleteId === msg.id
                                  ? "Clique novamente para excluir"
                                  : "Remover mensagem"
                              }
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>

                      {msg.text && (
                        <p className="text-xs sm:text-sm whitespace-pre-wrap break-words leading-relaxed font-medium">
                          {msg.text}
                        </p>
                      )}

                      {msg.attachment && (
                        <ChatAttachmentViewer
                          attachment={msg.attachment}
                          isLightBubble={isMine}
                        />
                      )}

                      {msg.classLink && (
                        <a
                          href={msg.classLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`mt-1 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-black underline transition-colors ${
                            isMine
                              ? "bg-black/15 text-zinc-950 hover:bg-black/25"
                              : "bg-zinc-800 text-cyan-300 hover:bg-zinc-700"
                          }`}
                        >
                          <Video className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate max-w-[220px]">
                            Abrir Link / Aula
                          </span>
                          <ExternalLink className="w-3 h-3 shrink-0" />
                        </a>
                      )}
                    </div>
                  </div>
                );
              })
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Quick Prompts + Composer */}
          {activeContact && (
            <div className="p-3 md:p-4 bg-zinc-900/90 border-t border-zinc-800 space-y-2.5 shrink-0">
              {/* Quick Prompts */}
              <div className="flex gap-1.5 overflow-x-auto pb-1 scrollbar-hide">
                {quickPrompts.map((prompt, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setMessageText(prompt)}
                    className="shrink-0 text-[10px] font-bold bg-zinc-950 hover:bg-zinc-800 text-zinc-300 border border-zinc-800 px-2.5 py-1.5 rounded-full transition-colors cursor-pointer"
                  >
                    {prompt}
                  </button>
                ))}
              </div>

              {/* Hidden File Inputs */}
              <input
                ref={imageInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileInputChange}
                className="hidden"
              />
              <input
                ref={videoInputRef}
                type="file"
                accept="video/*"
                onChange={handleFileInputChange}
                className="hidden"
              />
              <input
                ref={docInputRef}
                type="file"
                accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.rtf,.md,.odt,.ods,.odp,.gp,.gp3,.gp4,.gp5,.gpx,.mid,.midi,.xml,.mxl,.mscz,.zip,.rar,.7z,audio/*,application/pdf,*/*"
                onChange={handleFileInputChange}
                className="hidden"
              />

              {showAttachMenu && (
                <div className="flex flex-wrap items-center gap-2 bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2">
                  <span className="text-[10px] font-black uppercase tracking-wider text-zinc-400">
                    Anexar:
                  </span>
                  <button
                    type="button"
                    onClick={() => imageInputRef.current?.click()}
                    className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300 text-[11px] font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <ImageIcon className="w-3.5 h-3.5" />
                    <span>Foto</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => videoInputRef.current?.click()}
                    className="px-2.5 py-1.5 rounded-lg bg-purple-500/15 hover:bg-purple-500/25 border border-purple-500/35 text-purple-300 text-[11px] font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Film className="w-3.5 h-3.5" />
                    <span>Vídeo (até 20MB)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => docInputRef.current?.click()}
                    className="px-2.5 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-300 text-[11px] font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>PDF / Documento</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowAttachMenu(false);
                      setShowAttachInput(true);
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/35 text-cyan-300 text-[11px] font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <LinkIcon className="w-3.5 h-3.5" />
                    <span>Link</span>
                  </button>
                </div>
              )}

              {selectedFile && (
                <PendingAttachmentStrip
                  file={selectedFile}
                  uploadProgress={uploadProgress}
                  onRemove={() => setSelectedFile(null)}
                />
              )}

              {showAttachInput && (
                <div className="flex items-center gap-2 bg-zinc-950 border border-zinc-700 rounded-xl px-3 py-1.5">
                  <LinkIcon className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                  <input
                    type="url"
                    value={attachLink}
                    onChange={(e) => setAttachLink(e.target.value)}
                    placeholder="Cole um link da aula (Meet, Zoom, YouTube, Drive...)"
                    className="flex-1 bg-transparent text-xs text-white placeholder:text-zinc-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setAttachLink("");
                      setShowAttachInput(false);
                    }}
                    className="text-zinc-400 hover:text-white p-1"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <form
                onSubmit={handleSendMessage}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingFile(true);
                }}
                onDragLeave={() => setIsDraggingFile(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDraggingFile(false);
                  const dropped = e.dataTransfer.files?.[0];
                  if (dropped) handlePickFile(dropped);
                }}
                className={`flex items-end gap-2 rounded-xl transition-colors ${
                  isDraggingFile ? "ring-2 ring-cyan-400/70 bg-cyan-950/20 p-1" : ""
                }`}
              >
                <button
                  type="button"
                  disabled={isSending}
                  onClick={() => setShowAttachMenu((v) => !v)}
                  className={`h-11 w-11 rounded-xl border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                    showAttachMenu || selectedFile
                      ? theme.pillClass
                      : "bg-zinc-950 border-zinc-800 text-zinc-300 hover:text-white"
                  }`}
                  title="Enviar foto, vídeo, PDF ou documento"
                >
                  <Paperclip className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  disabled={isSending}
                  onClick={() => setShowAttachInput((v) => !v)}
                  className={`h-11 w-11 rounded-xl border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                    showAttachInput || attachLink
                      ? theme.pillClass
                      : "bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-white"
                  }`}
                  title="Anexar link da aula / vídeo"
                >
                  <LinkIcon className="w-4 h-4" />
                </button>

                <textarea
                  rows={1}
                  value={messageText}
                  onChange={(e) => setMessageText(e.target.value)}
                  onPaste={(e) => {
                    const items = e.clipboardData?.items;
                    if (!items) return;
                    for (let i = 0; i < items.length; i++) {
                      if (items[i].kind === "file") {
                        const pasted = items[i].getAsFile();
                        if (pasted) {
                          e.preventDefault();
                          handlePickFile(pasted);
                          break;
                        }
                      }
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      handleSendMessage();
                    }
                  }}
                  placeholder={
                    isDraggingFile
                      ? "Solte a foto, vídeo, PDF ou documento aqui..."
                      : `Escreva ou anexe fotos, vídeos e PDFs (${isGborges ? "Gborges" : "Insanos MC"})...`
                  }
                  className="flex-1 bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-zinc-500 resize-none min-h-[44px] max-h-28"
                />

                <Button
                  type="submit"
                  disabled={isSending || (!messageText.trim() && !attachLink.trim() && !selectedFile)}
                  className={`h-11 px-4 rounded-xl font-black text-xs uppercase tracking-wider flex items-center gap-1.5 shrink-0 ${theme.sendBtn}`}
                >
                  <Send className="w-4 h-4" />
                  <span className="hidden sm:inline">Enviar</span>
                </Button>
              </form>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
