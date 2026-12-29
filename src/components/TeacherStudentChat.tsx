import React, { useState, useEffect, useRef, useMemo } from "react";
import { 
  MessageSquare, Send, Shield, User, GraduationCap, Search, 
  Trash2, AlertCircle, Clock, Link as LinkIcon, Sparkles, 
  CheckCheck, RefreshCw, X, ChevronRight, Filter, Info, 
  ExternalLink, Video, Music, Users, Phone, Mail, Lock, Eye,
  Paperclip, Image as ImageIcon, Film, FileText
} from "lucide-react";
import { Button } from "./ui/button";
import { Card, CardContent } from "./ui/card";
import { 
  collection, query, where, onSnapshot, addDoc, 
  deleteDoc, doc, serverTimestamp 
} from "firebase/firestore";
import { db, auth } from "../lib/firebase";
import {
  getAdminIdentitySets,
  isLegacyAdminStudentMessage,
  partitionStudentPrivateChats,
  type StudentChatChannel,
} from "../lib/chatRooms";
import { isSystemAdminEmail } from "../lib/adminAccess";
import { isInsanosUserRecord } from "../lib/insanosAccess";
import { isGborgesUserRecord } from "../lib/gborgesAccess";
import {
  type ChatAttachmentMeta,
  deleteChatAttachment,
  uploadChatAttachment,
  validateChatFile,
} from "../lib/chatAttachments";
import {
  ChatAttachmentViewer,
  PendingAttachmentStrip,
} from "./ChatAttachmentViewer";
import { toast } from "sonner";
import { motion, AnimatePresence } from "motion/react";

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
  };
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
}

export interface ChatMessage {
  id: string;
  chatRoomId?: string;
  channel?: 'teacher_student' | 'admin_teacher' | 'admin_student';
  studentId: string;
  studentName: string;
  studentEmail?: string;
  teacherId?: string;
  teacherName: string;
  teacherEmail?: string;
  senderId: string;
  senderEmail?: string;
  senderName: string;
  senderRole: 'student' | 'teacher' | 'admin';
  text: string;
  classLink?: string;
  attachment?: ChatAttachmentMeta;
  createdAt: any;
  _sourceCollection?: 'private_chats' | 'admin_student_chats';
}

interface TeacherStudentChatProps {
  currentUser: {
    uid: string;
    email: string;
    name?: string;
    role?: string;
    teacher?: string;
    teacherId?: string;
    instrument?: string;
    [key: string]: any;
  };
  usersList?: any[];
  isAdmin: boolean;
  initialStudentId?: string | null;
  initialTeacherId?: string | null;
  forceStudentView?: boolean;
  onBack?: () => void;
  unreadByRoom?: Record<string, number>;
  totalUnreadCount?: number;
  onActiveRoomChange?: (roomId: string | null) => void;
  onMarkRoomRead?: (roomId: string) => void;
  onMarkAllRead?: () => void;
}

export function TeacherStudentChat({
  currentUser,
  usersList = [],
  isAdmin,
  initialStudentId = null,
  initialTeacherId = null,
  forceStudentView = false,
  onBack,
  unreadByRoom = {},
  totalUnreadCount = 0,
  onActiveRoomChange,
  onMarkRoomRead,
  onMarkAllRead,
}: TeacherStudentChatProps) {
  const currentEmail = (currentUser.email || "").toLowerCase().trim();
  const isSystemAdmin = isSystemAdminEmail(currentEmail);
  const currentRole = (currentUser.role || "").toLowerCase().trim();
  const effectiveIsAdmin = !forceStudentView && isAdmin && isSystemAdmin && currentRole !== "student";
  const isTeacher = !forceStudentView && currentRole === 'teacher';
  // Any user with forceStudentView or not admin and not teacher is considered a student
  const isStudent = forceStudentView || (!effectiveIsAdmin && !isTeacher);

  // Mobile layout active panel state: 'contacts' (list of students/teachers) or 'chat' (conversation)
  const [mobileActiveView, setMobileActiveView] = useState<'contacts' | 'chat'>(() => {
    return (initialStudentId || initialTeacherId) ? 'chat' : 'contacts';
  });

  // Directory navigation tabs for Admin & Teachers: 'students' vs 'teachers'
  const [activeDirectoryTab, setActiveDirectoryTab] = useState<'students' | 'teachers'>(() => {
    return initialTeacherId ? 'teachers' : 'students';
  });

  // Student's designated teacher state (automatically bound to the assigned teacher)
  const [assignedTeacher, setAssignedTeacher] = useState<{
    name: string;
    id: string;
    email: string;
  }>(() => {
    const rawTeacher = (currentUser.teacher || (currentUser as any).teacherName || "").trim();
    return {
      name: rawTeacher || "Prof. Ronan Barbosa",
      id: currentUser.teacherId || "imo-teacher-default",
      email: "ronanmusico31@gmail.com"
    };
  });

  // Real-time synchronization of the student's profile to instantly catch any teacher designated by admin
  useEffect(() => {
    if (!currentUser.uid) return;
    const unsub = onSnapshot(doc(db, "users", currentUser.uid), (docSnap) => {
      if (docSnap.exists()) {
        const uData = docSnap.data();
        const tName = (uData.teacher || uData.teacherName || currentUser.teacher || "").trim();
        const tId = (uData.teacherId || currentUser.teacherId || "").trim();

        let tEmail = "ronanmusico31@gmail.com";
        if (tName) {
          const match = usersList.find(u => 
            (u.role === 'teacher' || u.role === 'admin') &&
            (u.name?.toLowerCase().includes(tName.toLowerCase()) || tName.toLowerCase().includes((u.name || "").toLowerCase()))
          );
          if (match && match.email) {
            tEmail = match.email;
          }
        }

        setAssignedTeacher({
          name: tName || "Prof. Ronan Barbosa",
          id: tId || "imo-teacher-default",
          email: tEmail
        });
      }
    }, (err) => {
      console.warn("Could not listen to user doc in TeacherStudentChat:", err);
    });

    return () => unsub();
  }, [currentUser.uid, currentUser.teacher, currentUser.teacherId, usersList]);

  // Active student selection
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(
    isStudent ? currentUser.uid : initialStudentId
  );
  const [selectedTeacherName, setSelectedTeacherName] = useState<string>(
    assignedTeacher.name || "Prof. Ronan Barbosa"
  );

  // Search & Filters for Students
  const [searchFilter, setSearchFilter] = useState("");
  const [adminTeacherFilter, setAdminTeacherFilter] = useState<string>("Todos");

  // Search for Teachers Directory
  const [teacherSearchFilter, setTeacherSearchFilter] = useState("");

  // Channel selection for Admin (Particular ADM<->Aluno vs Supervisão Professor<->Aluno)
  const [adminStudentChannel, setAdminStudentChannel] = useState<StudentChatChannel>('admin_student');
  // Channel selection for Student (Professor Titular vs Administração Particular)
  const [studentChannel, setStudentChannel] = useState<StudentChatChannel>('teacher_student');
  const studentChannelTouchedRef = useRef(false);

  // Sync external initialTeacherId / initialStudentId changes
  useEffect(() => {
    if (initialTeacherId) {
      setActiveDirectoryTab('teachers');
      setSelectedTeacherId(initialTeacherId);
      setMobileActiveView('chat');
    }
  }, [initialTeacherId]);

  useEffect(() => {
    if (!isStudent && initialStudentId) {
      setActiveDirectoryTab('students');
      setSelectedStudentId(initialStudentId);
      setMobileActiveView('chat');
    }
  }, [initialStudentId, isStudent]);

  // If student opens chat with unread messages only in Admin Particular room, focus it automatically
  useEffect(() => {
    if (!isStudent || studentChannelTouchedRef.current) return;
    const adminUnread = unreadByRoom[`room_admin_${currentUser.uid}`] || 0;
    const teacherUnread = unreadByRoom[`room_${currentUser.uid}`] || 0;
    if (adminUnread > 0 && teacherUnread === 0) {
      setStudentChannel('admin_student');
    }
  }, [isStudent, currentUser.uid, unreadByRoom]);

  // Message inputs
  const [messageText, setMessageText] = useState("");
  const [attachLink, setAttachLink] = useState("");
  const [showAttachInput, setShowAttachInput] = useState(false);
  const [showAttachMenu, setShowAttachMenu] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState<{ percent: number; label: string } | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [isSending, setIsSending] = useState(false);

  const imageInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const docInputRef = useRef<HTMLInputElement>(null);

  // Messages from Firestore (separated by source collection)
  const [privateDocs, setPrivateDocs] = useState<ChatMessage[]>([]);
  const [adminStudentDocs, setAdminStudentDocs] = useState<ChatMessage[]>([]);
  const [optimisticMsgs, setOptimisticMsgs] = useState<ChatMessage[]>([]);
  const [isLoadingMessages, setIsLoadingMessages] = useState(true);
  
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom on new messages
  const scrollToBottom = (behavior: ScrollBehavior = "smooth") => {
    messagesEndRef.current?.scrollIntoView({ behavior });
  };

  // Compile list of genuine Teachers for the "Professores" chat tab
  // Strictly excludes IMO Admin emails (isSystemAdminEmail),
  // excludes admin/secretaria roles, excludes self, and deduplicates by email/name.
  const teachersDirectory = useMemo(() => {
    const list: Array<{
      id: string;
      uid?: string;
      name: string;
      email: string;
      phone?: string;
      instrument?: string;
      photoUrl?: string;
      role?: string;
      badge?: string;
    }> = [];

    // For a non-admin Teacher, the 2nd tab represents their private direct channel with IMO Administration
    if (!effectiveIsAdmin && isTeacher) {
      if (currentUser.uid) {
        list.push({
          id: currentUser.uid,
          uid: currentUser.uid,
          name: "Administração IMO",
          email: "Canal direto com a Direção IMO",
          instrument: "Atendimento Pedagógico & Direção",
          role: "admin",
          badge: "Canal Direto ADM",
        });
      }
      return list;
    }

    const isPreRegTeacherDoc = (u: any) => {
      const docId = String(u?.id || "");
      const uidStr = String(u?.uid || "");
      return (
        docId.startsWith("pre_teacher_") ||
        docId.startsWith("teacher_") ||
        docId.includes("@") ||
        uidStr.startsWith("pre_teacher_") ||
        uidStr.startsWith("teacher_") ||
        uidStr.includes("@") ||
        !uidStr
      );
    };

    const normalizeName = (n: string) =>
      n
        .toLowerCase()
        .replace(/\b(prof\.?|professor|professora)\b/g, "")
        .replace(/\s+/g, " ")
        .trim();

    const dedupedByKey = new Map<
      string,
      {
        id: string;
        uid?: string;
        name: string;
        email: string;
        phone?: string;
        instrument?: string;
        photoUrl?: string;
        role?: string;
        badge?: string;
        _isPreReg: boolean;
      }
    >();

    usersList.forEach((u) => {
      const uEmail = (u?.email || "").toLowerCase().trim();
      const uName = (u?.name || "").trim();
      const uRole = (u?.role || "").toLowerCase().trim();

      if (!uName) return;
      if (uRole !== "teacher") return;
      if (isSystemAdminEmail(uEmail)) return;
      if (
        (u.uid && u.uid === currentUser.uid) ||
        (u.id && u.id === currentUser.uid) ||
        (uEmail && currentEmail && uEmail === currentEmail)
      ) {
        return;
      }

      const resolvedId = u.uid || u.id || `teacher_${uEmail || normalizeName(uName)}`;
      const dedupeKey = uEmail || `name:${normalizeName(uName)}`;
      const preReg = isPreRegTeacherDoc(u);

      const candidate = {
        id: resolvedId,
        uid: u.uid || undefined,
        name: uName,
        email: uEmail || "",
        phone: u.phone || "",
        instrument: u.instrument || "Professor de Música",
        photoUrl: u.photoUrl || u.avatar,
        role: "teacher",
        badge: "Professor Titular",
        _isPreReg: preReg,
      };

      const existing = dedupedByKey.get(dedupeKey);
      if (!existing) {
        dedupedByKey.set(dedupeKey, candidate);
      } else if (existing._isPreReg && !candidate._isPreReg) {
        // Prefer the active Firebase UID document over a legacy pre_teacher_ placeholder
        dedupedByKey.set(dedupeKey, candidate);
      }
    });

    dedupedByKey.forEach(({ _isPreReg, ...item }) => {
      list.push(item);
    });

    list.sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
    return list;
  }, [usersList, effectiveIsAdmin, isTeacher, currentUser.uid, currentEmail]);

  // Selected teacher ID for private teacher chat
  const [selectedTeacherId, setSelectedTeacherId] = useState<string | null>(() => {
    return initialTeacherId || null;
  });

  // Keep selectedTeacherId valid whenever teachersDirectory updates
  useEffect(() => {
    if (isStudent) return;
    if (teachersDirectory.length === 0) {
      if (selectedTeacherId !== null) setSelectedTeacherId(null);
      return;
    }
    const exists =
      selectedTeacherId &&
      teachersDirectory.some(
        (t) => t.id === selectedTeacherId || t.uid === selectedTeacherId
      );
    if (!exists) {
      setSelectedTeacherId(teachersDirectory[0].id);
    }
  }, [isStudent, teachersDirectory, selectedTeacherId]);

  // Filtered teachers list based on search
  const filteredTeachers = useMemo(() => {
    const q = teacherSearchFilter.toLowerCase().trim();
    return teachersDirectory.filter(t => {
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.email.toLowerCase().includes(q) ||
        (t.instrument && t.instrument.toLowerCase().includes(q))
      );
    });
  }, [teachersDirectory, teacherSearchFilter]);

  // Active teacher contact object
  const activeTeacher = useMemo(() => {
    if (teachersDirectory.length === 0) return null;
    if (!selectedTeacherId) return teachersDirectory[0] || null;
    return (
      teachersDirectory.find(
        (t) => t.id === selectedTeacherId || t.uid === selectedTeacherId
      ) ||
      teachersDirectory[0] ||
      null
    );
  }, [selectedTeacherId, teachersDirectory]);

  // Teacher names list for resolving assigned teacher info & filtering students on the Alunos tab
  // (includes real teachers + any teacher names assigned to students, e.g. when admins teach classes)
  const allTeachers = useMemo(() => {
    const seen = new Set<string>();
    const options: Array<{ id: string; name: string; email: string }> = [];

    teachersDirectory.forEach((t) => {
      const key = t.name.toLowerCase().trim();
      if (key && !seen.has(key)) {
        seen.add(key);
        options.push({ id: t.id, name: t.name, email: t.email });
      }
    });

    usersList.forEach((u) => {
      if (u.role === "teacher" || u.role === "admin") return;
      if (isInsanosUserRecord(u) || isGborgesUserRecord(u)) return;
      const assignedName = (u.teacher || "").trim();
      const key = assignedName.toLowerCase();
      if (assignedName && !seen.has(key)) {
        seen.add(key);
        options.push({
          id: `assigned_${key}`,
          name: assignedName,
          email: "",
        });
      }
    });

    return options;
  }, [teachersDirectory, usersList]);

  const adminIdentity = useMemo(() => getAdminIdentitySets(usersList), [usersList]);

  // Extract all students for Admin or Teacher
  const studentDirectory = useMemo(() => {
    const normalizeTeacherName = (n: string) =>
      n
        .toLowerCase()
        .replace(/\b(prof\.?|professor|professora)\b/g, "")
        .replace(/\s+/g, " ")
        .trim();

    return usersList.filter(u => {
      if (u.role === 'teacher' || u.role === 'admin') return false;
      if (isInsanosUserRecord(u) || isGborgesUserRecord(u)) return false;
      const isStud = u.role === 'student' || !u.role || u.instrument || u.level;
      if (!isStud) return false;

      if (effectiveIsAdmin) {
        if (adminTeacherFilter !== "Todos") {
          const sTeacher = (u.teacher || "").toLowerCase();
          return sTeacher.includes(adminTeacherFilter.toLowerCase());
        }
        return true;
      }

      if (isTeacher) {
        // Teacher sees only assigned students
        const sTeacherId = u.teacherId || "";
        const cTeacherId = currentUser.uid || "";
        if (sTeacherId && cTeacherId && sTeacherId === cTeacherId) return true;

        const sTeacherName = normalizeTeacherName(u.teacher || "");
        const cTeacherName = normalizeTeacherName(currentUser.name || "");
        if (sTeacherName && cTeacherName && cTeacherName.length >= 3) {
          if (
            sTeacherName === cTeacherName ||
            sTeacherName.includes(cTeacherName) ||
            cTeacherName.includes(sTeacherName)
          ) {
            return true;
          }
        }
        return false;
      }

      return false;
    });
  }, [usersList, effectiveIsAdmin, isTeacher, adminTeacherFilter, currentUser]);

  // Set default student based on role
  useEffect(() => {
    if (isStudent) {
      setSelectedStudentId(currentUser.uid);
      setSelectedTeacherName(assignedTeacher.name);
    } else {
      if (initialStudentId) {
        setSelectedStudentId(initialStudentId);
      } else if (!selectedStudentId && studentDirectory.length > 0) {
        setSelectedStudentId(studentDirectory[0].id || studentDirectory[0].uid);
      }
    }
  }, [isStudent, currentUser.uid, assignedTeacher.name, initialStudentId, studentDirectory]);

  // Find object of selected student
  const activeStudent = useMemo(() => {
    if (isStudent) {
      return {
        id: currentUser.uid,
        name: currentUser.name || "Aluno",
        email: currentUser.email,
        instrument: currentUser.instrument || "Música",
        teacher: assignedTeacher.name
      };
    }
    return studentDirectory.find(s => (s.id === selectedStudentId || s.uid === selectedStudentId)) || null;
  }, [isStudent, currentUser, selectedStudentId, studentDirectory, assignedTeacher.name]);

  // Sync assigned teacher for student selected by teacher/admin
  useEffect(() => {
    if (!isStudent && activeStudent) {
      if (activeStudent.teacher && activeStudent.teacher.trim()) {
        setSelectedTeacherName(activeStudent.teacher.trim());
      } else if (isTeacher && currentUser.name) {
        setSelectedTeacherName(currentUser.name);
      }
    }
  }, [activeStudent, isStudent, isTeacher, currentUser]);

  // Real-time listener for messages in the selected room / conversation
  useEffect(() => {
    setIsLoadingMessages(true);
    setOptimisticMsgs([]);

    const chatsCol = collection(db, "private_chats");
    const adminChatsCol = collection(db, "admin_student_chats");

    let unsubPrivate: (() => void) | null = null;
    let unsubAdmin: (() => void) | null = null;

    if (isStudent) {
      const qPrivate = query(chatsCol, where("studentId", "==", currentUser.uid));
      const qAdmin = query(adminChatsCol, where("studentId", "==", currentUser.uid));

      let loadedPrivate = false;
      let loadedAdmin = false;
      const checkDone = () => {
        if (loadedPrivate && loadedAdmin) setIsLoadingMessages(false);
      };

      unsubPrivate = onSnapshot(
        qPrivate,
        (snapshot) => {
          const list: ChatMessage[] = [];
          snapshot.forEach((docSnap) => {
            list.push({ id: docSnap.id, ...(docSnap.data() as any), _sourceCollection: 'private_chats' });
          });
          setPrivateDocs(list);
          loadedPrivate = true;
          checkDone();
        },
        (error) => {
          handleFirestoreError(error, OperationType.GET, "private_chats");
          loadedPrivate = true;
          checkDone();
        }
      );

      unsubAdmin = onSnapshot(
        qAdmin,
        (snapshot) => {
          const list: ChatMessage[] = [];
          snapshot.forEach((docSnap) => {
            list.push({ id: docSnap.id, ...(docSnap.data() as any), _sourceCollection: 'admin_student_chats' });
          });
          setAdminStudentDocs(list);
          loadedAdmin = true;
          checkDone();
        },
        (error) => {
          handleFirestoreError(error, OperationType.GET, "admin_student_chats");
          loadedAdmin = true;
          checkDone();
        }
      );
    } else if (activeDirectoryTab === 'teachers') {
      const targetTeacherId = activeTeacher?.id;
      setAdminStudentDocs([]);
      if (!targetTeacherId) {
        setPrivateDocs([]);
        setIsLoadingMessages(false);
        return;
      }
      const qPrivate = query(chatsCol, where("chatRoomId", "==", `room_teacher_${targetTeacherId}`));
      unsubPrivate = onSnapshot(
        qPrivate,
        (snapshot) => {
          const list: ChatMessage[] = [];
          snapshot.forEach((docSnap) => {
            list.push({ id: docSnap.id, ...(docSnap.data() as any), _sourceCollection: 'private_chats' });
          });
          setPrivateDocs(list);
          setIsLoadingMessages(false);
        },
        (error) => {
          handleFirestoreError(error, OperationType.GET, "private_chats");
          toast.error("Erro ao carregar mensagens do bate-papo.");
          setIsLoadingMessages(false);
        }
      );
    } else {
      if (!selectedStudentId) {
        setPrivateDocs([]);
        setAdminStudentDocs([]);
        setIsLoadingMessages(false);
        return;
      }

      const qPrivate = query(chatsCol, where("studentId", "==", selectedStudentId));

      if (effectiveIsAdmin) {
        const qAdmin = query(adminChatsCol, where("studentId", "==", selectedStudentId));
        let loadedPrivate = false;
        let loadedAdmin = false;
        const checkDone = () => {
          if (loadedPrivate && loadedAdmin) setIsLoadingMessages(false);
        };

        unsubPrivate = onSnapshot(
          qPrivate,
          (snapshot) => {
            const list: ChatMessage[] = [];
            snapshot.forEach((docSnap) => {
              list.push({ id: docSnap.id, ...(docSnap.data() as any), _sourceCollection: 'private_chats' });
            });
            setPrivateDocs(list);
            loadedPrivate = true;
            checkDone();
          },
          (error) => {
            handleFirestoreError(error, OperationType.GET, "private_chats");
            loadedPrivate = true;
            checkDone();
          }
        );

        unsubAdmin = onSnapshot(
          qAdmin,
          (snapshot) => {
            const list: ChatMessage[] = [];
            snapshot.forEach((docSnap) => {
              list.push({ id: docSnap.id, ...(docSnap.data() as any), _sourceCollection: 'admin_student_chats' });
            });
            setAdminStudentDocs(list);
            loadedAdmin = true;
            checkDone();
          },
          (error) => {
            handleFirestoreError(error, OperationType.GET, "admin_student_chats");
            loadedAdmin = true;
            checkDone();
          }
        );
      } else {
        // Non-admin Teacher: NEVER queries admin_student_chats and strictly filters out any legacy admin-student messages
        setAdminStudentDocs([]);
        unsubPrivate = onSnapshot(
          qPrivate,
          (snapshot) => {
            const list: ChatMessage[] = [];
            snapshot.forEach((docSnap) => {
              const data = docSnap.data() as any;
              if (!isLegacyAdminStudentMessage(data, adminIdentity.adminIds, adminIdentity.adminEmails)) {
                list.push({ id: docSnap.id, ...data, _sourceCollection: 'private_chats' });
              }
            });
            setPrivateDocs(list);
            setIsLoadingMessages(false);
          },
          (error) => {
            handleFirestoreError(error, OperationType.GET, "private_chats");
            toast.error("Erro ao carregar mensagens do bate-papo.");
            setIsLoadingMessages(false);
          }
        );
      }
    }

    return () => {
      unsubPrivate?.();
      unsubAdmin?.();
    };
  }, [isStudent, effectiveIsAdmin, currentUser.uid, activeDirectoryTab, selectedStudentId, activeTeacher?.id, adminIdentity]);

  // Filter & merge messages for the active room/channel
  const messages = useMemo(() => {
    let combined: ChatMessage[] = [];

    if (isStudent) {
      const { teacherStudentMsgs, legacyAdminStudentMsgs } = partitionStudentPrivateChats<ChatMessage>(
        privateDocs,
        adminIdentity.adminIds,
        adminIdentity.adminEmails
      );
      if (studentChannel === 'admin_student') {
        combined = [...adminStudentDocs, ...legacyAdminStudentMsgs];
      } else {
        combined = teacherStudentMsgs;
      }
    } else if (activeDirectoryTab === 'teachers') {
      combined = [...privateDocs];
    } else if (effectiveIsAdmin) {
      const { teacherStudentMsgs, legacyAdminStudentMsgs } = partitionStudentPrivateChats<ChatMessage>(
        privateDocs,
        adminIdentity.adminIds,
        adminIdentity.adminEmails
      );
      if (adminStudentChannel === 'admin_student') {
        combined = [...adminStudentDocs, ...legacyAdminStudentMsgs];
      } else {
        combined = teacherStudentMsgs;
      }
    } else {
      // Teacher (non-admin): strictly only Teacher <-> Student messages (never legacy ADM <-> Student threads)
      const { teacherStudentMsgs } = partitionStudentPrivateChats<ChatMessage>(
        privateDocs,
        adminIdentity.adminIds,
        adminIdentity.adminEmails,
        currentUser.uid
      );
      combined = teacherStudentMsgs;
    }

    const activeOptimistic = optimisticMsgs.filter((opt) => {
      if (isStudent) {
        return studentChannel === 'admin_student'
          ? opt.channel === 'admin_student'
          : opt.channel !== 'admin_student';
      }
      if (activeDirectoryTab === 'teachers') return opt.channel === 'admin_teacher';
      if (effectiveIsAdmin) {
        return adminStudentChannel === 'admin_student'
          ? opt.channel === 'admin_student'
          : opt.channel === 'teacher_student';
      }
      return opt.channel === 'teacher_student';
    });

    const all = [...combined, ...activeOptimistic];
    all.sort((a, b) => {
      const timeA = a.createdAt?.seconds ? a.createdAt.seconds * 1000 : (a.createdAt ? new Date(a.createdAt).getTime() : 0);
      const timeB = b.createdAt?.seconds ? b.createdAt.seconds * 1000 : (b.createdAt ? new Date(b.createdAt).getTime() : 0);
      return timeA - timeB;
    });

    return all;
  }, [isStudent, effectiveIsAdmin, activeDirectoryTab, studentChannel, adminStudentChannel, privateDocs, adminStudentDocs, optimisticMsgs, adminIdentity, currentUser.uid]);

  useEffect(() => {
    if (!isLoadingMessages) {
      setTimeout(() => scrollToBottom("smooth"), 80);
    }
  }, [messages.length, isLoadingMessages]);

  // Canonical active room ID for unread tracking
  const currentActiveRoomId = useMemo(() => {
    if (isStudent) {
      return studentChannel === 'admin_student'
        ? `room_admin_${currentUser.uid}`
        : `room_${currentUser.uid}`;
    }
    if (activeDirectoryTab === "teachers") {
      return activeTeacher?.id ? `room_teacher_${activeTeacher.id}` : null;
    }
    if (!selectedStudentId) return null;
    if (effectiveIsAdmin && adminStudentChannel === 'admin_student') {
      return `room_admin_${selectedStudentId}`;
    }
    return `room_${selectedStudentId}`;
  }, [isStudent, effectiveIsAdmin, studentChannel, adminStudentChannel, currentUser.uid, activeDirectoryTab, activeTeacher?.id, selectedStudentId]);

  useEffect(() => {
    onActiveRoomChange?.(currentActiveRoomId);
    return () => {
      onActiveRoomChange?.(null);
    };
  }, [currentActiveRoomId, onActiveRoomChange]);

  useEffect(() => {
    if (!isLoadingMessages && currentActiveRoomId) {
      onMarkRoomRead?.(currentActiveRoomId);
    }
  }, [isLoadingMessages, currentActiveRoomId, messages.length, onMarkRoomRead]);

  const unreadStudentsTotal = useMemo(() => {
    return studentDirectory.reduce((sum, s) => {
      const sId = s.id || s.uid;
      const teacherRoomUnread = unreadByRoom[`room_${sId}`] || 0;
      const adminRoomUnread = effectiveIsAdmin ? (unreadByRoom[`room_admin_${sId}`] || 0) : 0;
      return sum + teacherRoomUnread + adminRoomUnread;
    }, 0);
  }, [studentDirectory, unreadByRoom, effectiveIsAdmin]);

  const unreadTeachersTotal = useMemo(() => {
    return teachersDirectory.reduce((sum, t) => {
      return sum + (unreadByRoom[`room_teacher_${t.id}`] || 0);
    }, 0);
  }, [teachersDirectory, unreadByRoom]);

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

  // Send message (with optional photo, video, PDF, or document attachment)
  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanText = messageText.trim();
    const cleanLink = attachLink.trim();
    if (!cleanText && !cleanLink && !selectedFile) {
      return;
    }

    setIsSending(true);

    try {
      let payload: any;
      let targetCollection: 'private_chats' | 'admin_student_chats' = 'private_chats';
      let optimisticMsg: ChatMessage;

      if (isStudent) {
        const resolvedSenderName = currentUser.name || "Aluno";
        const isPrivateAdmin = studentChannel === 'admin_student';
        targetCollection = isPrivateAdmin ? 'admin_student_chats' : 'private_chats';

        payload = {
          chatRoomId: isPrivateAdmin ? `room_admin_${currentUser.uid}` : `room_${currentUser.uid}`,
          channel: isPrivateAdmin ? 'admin_student' : 'teacher_student',
          studentId: currentUser.uid,
          studentName: resolvedSenderName,
          studentEmail: currentUser.email || "",
          teacherId: isPrivateAdmin ? "" : (assignedTeacher.id || "imo-teacher-default"),
          teacherName: isPrivateAdmin ? "Administração IMO" : assignedTeacher.name,
          teacherEmail: isPrivateAdmin ? "imo.institutomusical@gmail.com" : (assignedTeacher.email || "ronanmusico31@gmail.com"),
          senderId: currentUser.uid,
          senderEmail: currentEmail,
          senderName: resolvedSenderName,
          senderRole: 'student',
          text: cleanText,
          classLink: cleanLink,
          createdAt: serverTimestamp(),
        };
      } else if (activeDirectoryTab === 'teachers') {
        if (!activeTeacher) {
          toast.error("Selecione um professor para conversar.");
          setIsSending(false);
          return;
        }

        const senderRole: 'admin' | 'teacher' = effectiveIsAdmin ? 'admin' : 'teacher';
        const senderName = currentUser.name || (
          currentEmail === 'ronanmusico31@gmail.com'
            ? "Prof. Ronan Barbosa (Admin)"
            : effectiveIsAdmin
            ? "Administração IMO"
            : "Professor"
        );

        targetCollection = 'private_chats';
        payload = {
          chatRoomId: `room_teacher_${activeTeacher.id}`,
          channel: 'admin_teacher',
          studentId: "admin_direct",
          studentName: "Administração IMO",
          studentEmail: currentEmail || "imo.institutomusical@gmail.com",
          teacherId: activeTeacher.id,
          teacherName: activeTeacher.name,
          teacherEmail: activeTeacher.email || "",
          senderId: currentUser.uid,
          senderEmail: currentEmail,
          senderName: senderName,
          senderRole: senderRole,
          text: cleanText,
          classLink: cleanLink,
          createdAt: serverTimestamp(),
        };
      } else {
        if (!selectedStudentId || !activeStudent) {
          toast.error("Selecione um aluno para conversar.");
          setIsSending(false);
          return;
        }

        const isAdminPrivateRoom = effectiveIsAdmin && adminStudentChannel === 'admin_student';
        targetCollection = isAdminPrivateRoom ? 'admin_student_chats' : 'private_chats';

        const senderRole: 'teacher' | 'admin' = effectiveIsAdmin ? 'admin' : 'teacher';
        const resolvedSenderName = currentUser.name || (
          currentEmail === 'ronanmusico31@gmail.com'
            ? "Prof. Ronan Barbosa"
            : effectiveIsAdmin
            ? "Administração IMO"
            : "Professor"
        );

        const targetTeacherName = isAdminPrivateRoom ? "Administração IMO" : selectedTeacherName;
        const teacherInfo = isAdminPrivateRoom
          ? { id: "", name: "Administração IMO", email: currentEmail || "imo.institutomusical@gmail.com" }
          : (isTeacher && !effectiveIsAdmin)
          ? { id: currentUser.uid, name: currentUser.name || selectedTeacherName, email: currentUser.email || "" }
          : (allTeachers.find(t => t.name.toLowerCase() === selectedTeacherName.toLowerCase()) || {
              id: currentUser.uid,
              name: selectedTeacherName,
              email: currentUser.email || "ronanmusico31@gmail.com"
            });

        payload = {
          chatRoomId: isAdminPrivateRoom ? `room_admin_${selectedStudentId}` : `room_${selectedStudentId}`,
          channel: isAdminPrivateRoom ? 'admin_student' : 'teacher_student',
          studentId: selectedStudentId,
          studentName: activeStudent.name || "Aluno",
          studentEmail: activeStudent.email || "",
          teacherId: teacherInfo.id || "",
          teacherName: targetTeacherName,
          teacherEmail: teacherInfo.email || "",
          senderId: currentUser.uid,
          senderEmail: currentEmail,
          senderName: resolvedSenderName,
          senderRole: senderRole,
          text: cleanText,
          classLink: cleanLink,
          createdAt: serverTimestamp(),
        };
      }

      if (selectedFile) {
        const uploadedMeta = await uploadChatAttachment({
          file: selectedFile,
          chatCollection: targetCollection,
          chatRoomId: payload.chatRoomId,
          studentId: payload.studentId,
          senderId: currentUser.uid,
          onProgress: (percent, label) => setUploadProgress({ percent, label }),
        });
        payload.attachment = uploadedMeta;
      }

      optimisticMsg = {
        id: "temp_" + Date.now(),
        ...payload,
        createdAt: new Date(),
        _sourceCollection: targetCollection,
      };

      setOptimisticMsgs([optimisticMsg]);
      setMessageText("");
      setAttachLink("");
      setSelectedFile(null);
      setUploadProgress(null);
      setShowAttachInput(false);
      setShowAttachMenu(false);
      setTimeout(() => scrollToBottom("smooth"), 50);

      await addDoc(collection(db, targetCollection), payload);
      setOptimisticMsgs([]);
    } catch (error: any) {
      setOptimisticMsgs([]);
      setUploadProgress(null);
      handleFirestoreError(error, OperationType.CREATE, "private_chats");
      toast.error(
        error instanceof Error && error.message && !error.message.includes("{")
          ? error.message
          : "Não foi possível enviar a mensagem ou o arquivo. Verifique a conexão."
      );
    } finally {
      setIsSending(false);
    }
  };

  // Delete message (Admin or Author Teacher)
  const handleDeleteMessage = async (msg: ChatMessage) => {
    if (!confirm("Deseja realmente remover esta mensagem da sala?")) return;
    const colName = msg._sourceCollection || "private_chats";
    try {
      await deleteDoc(doc(db, colName, msg.id));
      if (msg.attachment) {
        await deleteChatAttachment(msg.attachment);
      }
      toast.success("Mensagem removida com sucesso.");
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `${colName}/${msg.id}`);
      toast.error("Erro ao remover mensagem.");
    }
  };

  // Filter students in sidebar
  const filteredStudents = useMemo(() => {
    return studentDirectory.filter(s => {
      const name = (s.name || "").toLowerCase();
      const inst = (s.instrument || "").toLowerCase();
      const email = (s.email || "").toLowerCase();
      const q = searchFilter.toLowerCase();
      return name.includes(q) || inst.includes(q) || email.includes(q);
    });
  }, [studentDirectory, searchFilter]);

  // Format timestamp helper
  const formatTime = (ts: any) => {
    if (!ts) return "Enviando...";
    try {
      const date = ts?.toDate ? ts.toDate() : (ts?.seconds ? new Date(ts.seconds * 1000) : new Date(ts));
      if (isNaN(date.getTime())) return "Agora";

      const now = new Date();
      const isToday = now.toDateString() === date.toDateString();
      const hours = date.getHours().toString().padStart(2, "0");
      const minutes = date.getMinutes().toString().padStart(2, "0");

      if (isToday) {
        return `Hoje às ${hours}:${minutes}`;
      }
      return `${date.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })} às ${hours}:${minutes}`;
    } catch {
      return "Agora";
    }
  };

  // Quick prompt templates
  const studentQuickPrompts = [
    "❓ Tenho dúvida no exercício da apostila",
    "🎸 Dúvida sobre troca de acordes e digitação",
    "📹 Gravei um vídeo treinando, pode avaliar?",
    "⏰ Gostaria de combinar o treino desta semana",
    "🎵 Consegui tocar a lição com metrônomo!"
  ];

  const teacherQuickPrompts = [
    "Ótima evolução! Continue praticando esse exercício diariamente.",
    "Lembre-se de manter o metrônomo em andamento lento primeiro.",
    "Pode gravar um vídeo curto do trecho para eu avaliar sua postura?",
    "Exercício corrigido com sucesso! Próximo passo na página seguinte da apostila.",
    "Parabéns pela dedicação aos estudos musicais esta semana! 👏"
  ];

  const adminTeacherQuickPrompts = [
    "Olá professor! Como está o andamento das aulas esta semana?",
    "Por favor, atualize o quadro de frequência dos alunos no sistema.",
    "Temos novas matrículas confirmadas para sua turma.",
    "Aviso da Direção: Reunião pedagógica IMO agendada.",
    "Parabéns pelo feedback excelente dos alunos! 👏"
  ];

  return (
    <div className="w-full flex flex-col h-[780px] max-h-[88vh] bg-zinc-950 text-zinc-100 rounded-3xl border border-zinc-800 shadow-2xl overflow-hidden">
      {/* Top Banner / Security Context */}
      <div className="bg-gradient-to-r from-zinc-900 via-purple-950/40 to-zinc-900 border-b border-zinc-800/80 px-4 md:px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3">
          {onBack && (
            <Button
              variant="ghost"
              size="sm"
              onClick={onBack}
              className="text-zinc-400 hover:text-white hover:bg-zinc-800 rounded-xl px-2.5 py-1 text-xs"
            >
              ← Voltar
            </Button>
          )}
          <div className="h-10 w-10 rounded-2xl bg-gradient-to-tr from-[#9D00FF] to-[#00FFFF] p-0.5 shadow-md flex items-center justify-center shrink-0">
            <div className="w-full h-full bg-zinc-950 rounded-[14px] flex items-center justify-center">
              <MessageSquare className="w-5 h-5 text-[#00FFFF]" />
            </div>
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm md:text-base font-black uppercase tracking-tight text-white flex items-center gap-1.5">
                Bate-Papo IMO
                <span className="text-[10px] bg-purple-500/20 text-purple-300 border border-purple-500/30 px-2 py-0.5 rounded-full font-bold">
                  {effectiveIsAdmin ? "Supervisão & Particular" : "Ao Vivo"}
                </span>
              </h2>
              <span className="text-[10px] bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 px-2 py-0.5 rounded-full font-black tabular-nums">
                {messages.length} {messages.length === 1 ? "mensagem" : "mensagens"}
              </span>
            </div>
            <p className="text-[11px] text-zinc-400 font-medium line-clamp-1">
              {effectiveIsAdmin 
                ? "Canal particular dos Administradores com Professores e Alunos com total sigilo e supervisão." 
                : isTeacher 
                ? "Canal de comunicação pedagógica direta com seus alunos e com a Administração."
                : "Comunicação exclusiva entre Aluno e Professor Titular para apoio pedagógico contínuo."}
            </p>
          </div>
        </div>

        {/* Security badge + optional mark-all-read action */}
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto shrink-0">
          {!isStudent && totalUnreadCount > 0 && onMarkAllRead && (
            <button
              type="button"
              onClick={onMarkAllRead}
              className="flex items-center gap-1.5 bg-rose-600/20 hover:bg-rose-600/30 border border-rose-500/40 text-rose-200 px-3 py-1.5 rounded-xl text-[11px] font-bold transition-colors cursor-pointer"
            >
              <CheckCheck className="w-3.5 h-3.5 text-rose-400" />
              <span>Marcar lidas ({totalUnreadCount})</span>
            </button>
          )}
          <div className="flex items-center gap-2 bg-zinc-900/90 border border-emerald-500/20 text-emerald-400 px-3 py-1.5 rounded-xl text-[11px] font-bold shadow-sm">
            <Shield className="w-3.5 h-3.5 text-emerald-400" />
            <span>Acesso Oficial: Aluno, Professor & ADM</span>
          </div>
        </div>
      </div>

      {/* Main Body: Split View for Teacher/Admin or Focused View for Student */}
      <div className="flex-1 flex flex-col md:flex-row overflow-hidden relative">
        {/* Left Sidebar: Contact Selection (Only for Teacher or Admin) */}
        {!isStudent && (
          <aside className={`w-full md:w-80 lg:w-96 border-b md:border-b-0 md:border-r border-zinc-800 bg-zinc-900/60 flex flex-col shrink-0 ${mobileActiveView === 'chat' ? 'hidden md:flex' : 'flex'}`}>
            {/* Directory Mode Toggle: Alunos vs Professores */}
            <div className="p-3 bg-zinc-950 border-b border-zinc-800">
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-zinc-900 rounded-2xl border border-zinc-800">
                <button
                  type="button"
                  onClick={() => setActiveDirectoryTab('students')}
                  className={`py-2 px-3 rounded-xl text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all ${
                    activeDirectoryTab === 'students'
                      ? 'bg-purple-600 text-white shadow-md'
                      : 'text-zinc-400 hover:text-white hover:bg-zinc-800/60'
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>Alunos ({filteredStudents.length})</span>
                  {unreadStudentsTotal > 0 && (
                    <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center tabular-nums">
                      {unreadStudentsTotal > 99 ? "99+" : unreadStudentsTotal}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveDirectoryTab('teachers')}
                  className={`py-2 px-3 rounded-xl text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all ${
                    activeDirectoryTab === 'teachers'
                      ? 'bg-amber-500 text-zinc-950 shadow-md font-extrabold'
                      : 'text-zinc-400 hover:text-white hover:bg-zinc-800/60'
                  }`}
                >
                  {effectiveIsAdmin ? (
                    <>
                      <GraduationCap className="w-3.5 h-3.5" />
                      <span>Professores ({filteredTeachers.length})</span>
                    </>
                  ) : (
                    <>
                      <Shield className="w-3.5 h-3.5" />
                      <span>Direção / ADM</span>
                    </>
                  )}
                  {unreadTeachersTotal > 0 && (
                    <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center tabular-nums">
                      {unreadTeachersTotal > 99 ? "99+" : unreadTeachersTotal}
                    </span>
                  )}
                </button>
              </div>
            </div>

            {/* TAB 1: ALUNOS DIRECTORY */}
            {activeDirectoryTab === 'students' && (
              <>
                {/* Admin Filter Controls */}
                <div className="p-3.5 border-b border-zinc-800 space-y-2.5">
                  {effectiveIsAdmin && (
                    <div>
                      <label className="text-[10px] font-black uppercase text-amber-400 tracking-wider flex items-center gap-1 mb-1">
                        <Filter className="w-3 h-3" /> Filtrar por Professor Designado
                      </label>
                      <select
                        value={adminTeacherFilter}
                        onChange={(e) => setAdminTeacherFilter(e.target.value)}
                        className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none focus:border-amber-400"
                      >
                        <option value="Todos">Todos os Professores (Geral)</option>
                        {allTeachers.map(t => (
                          <option key={t.id} value={t.name}>{t.name}</option>
                        ))}
                      </select>
                    </div>
                  )}

                  {/* Search Bar */}
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-zinc-500" />
                    <input
                      type="text"
                      placeholder="Buscar aluno por nome, instrumento..."
                      value={searchFilter}
                      onChange={(e) => setSearchFilter(e.target.value)}
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-xl pl-9 pr-3 py-1.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-purple-500"
                    />
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-zinc-400 px-1 font-bold">
                    <span>{filteredStudents.length} Aluno(s) listado(s)</span>
                    {effectiveIsAdmin && <span className="text-amber-400">Atendimento Direto & Supervisão</span>}
                  </div>
                </div>

                {/* List of Students */}
                <div className="flex-1 overflow-y-auto divide-y divide-zinc-800/40 p-1.5 space-y-1">
                  {filteredStudents.length === 0 ? (
                    <div className="p-6 text-center text-zinc-500 text-xs">
                      Nenhum aluno encontrado no filtro selecionado.
                    </div>
                  ) : (
                    filteredStudents.map((student) => {
                      const sId = student.id || student.uid;
                      const isSelected = selectedStudentId === sId;
                      const teacherRoomUnread = unreadByRoom[`room_${sId}`] || 0;
                      const adminRoomUnread = effectiveIsAdmin ? (unreadByRoom[`room_admin_${sId}`] || 0) : 0;
                      const roomUnread = teacherRoomUnread + adminRoomUnread;
                      return (
                        <button
                          key={sId}
                          onClick={() => {
                            setSelectedStudentId(sId);
                            setMobileActiveView('chat');
                            if (effectiveIsAdmin) {
                              if (adminRoomUnread > 0) {
                                setAdminStudentChannel('admin_student');
                                onMarkRoomRead?.(`room_admin_${sId}`);
                              } else if (teacherRoomUnread > 0) {
                                setAdminStudentChannel('teacher_student');
                                onMarkRoomRead?.(`room_${sId}`);
                              } else {
                                onMarkRoomRead?.(
                                  adminStudentChannel === 'admin_student' ? `room_admin_${sId}` : `room_${sId}`
                                );
                              }
                            } else {
                              onMarkRoomRead?.(`room_${sId}`);
                            }
                          }}
                          className={`w-full text-left p-3 rounded-2xl transition-all duration-200 flex items-center justify-between gap-3 ${
                            isSelected 
                              ? "bg-gradient-to-r from-purple-900/40 to-zinc-800/80 border border-purple-500/40 shadow-md" 
                              : "hover:bg-zinc-800/50 text-zinc-300"
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="relative">
                              {student.photoUrl ? (
                                <img 
                                  src={student.photoUrl} 
                                  alt={student.name} 
                                  className="w-10 h-10 rounded-xl object-cover border border-zinc-700" 
                                />
                              ) : (
                                <div className="w-10 h-10 rounded-xl bg-zinc-800 flex items-center justify-center font-bold text-xs text-purple-400 border border-zinc-700">
                                  {(student.name || "A").substring(0, 2).toUpperCase()}
                                </div>
                              )}
                              <div className="absolute -bottom-0.5 -right-0.5 w-3 h-3 bg-emerald-500 border-2 border-zinc-950 rounded-full" />
                            </div>

                            <div className="min-w-0">
                              <p className="text-xs font-bold text-white truncate flex items-center gap-1.5">
                                {student.name}
                              </p>
                              <p className="text-[10px] text-zinc-400 truncate flex items-center gap-1">
                                <span className="text-purple-400 font-semibold">{student.instrument || "Instrumento"}</span>
                                <span>•</span>
                                <span>{student.teacher || "Prof. Ronan"}</span>
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {roomUnread > 0 && (
                              <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center tabular-nums shadow">
                                {roomUnread > 99 ? "99+" : roomUnread}
                              </span>
                            )}
                            <ChevronRight className={`w-4 h-4 shrink-0 transition-transform ${isSelected ? "text-purple-400 translate-x-0.5" : "text-zinc-600"}`} />
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </>
            )}

            {/* TAB 2: PROFESSORES DIRECTORY */}
            {activeDirectoryTab === 'teachers' && (
              <>
                <div className="p-3.5 border-b border-zinc-800 space-y-2.5">
                  <div className="flex items-center justify-between text-[10px] font-black uppercase text-amber-400 tracking-wider">
                    <span className="flex items-center gap-1">
                      <GraduationCap className="w-3.5 h-3.5 text-amber-400" />{" "}
                      {effectiveIsAdmin ? "Conversar com Professores" : "Falar com Administração IMO"}
                    </span>
                    <span className="text-[9px] bg-amber-500/20 text-amber-300 px-2 py-0.5 rounded-full border border-amber-500/30">
                      Particular
                    </span>
                  </div>

                  {/* Search Bar for Teachers */}
                  {effectiveIsAdmin && (
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-zinc-500" />
                      <input
                        type="text"
                        placeholder="Buscar professor por nome ou email..."
                        value={teacherSearchFilter}
                        onChange={(e) => setTeacherSearchFilter(e.target.value)}
                        className="w-full bg-zinc-950 border border-zinc-800 rounded-xl pl-9 pr-3 py-1.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-amber-500"
                      />
                    </div>
                  )}

                  <p className="text-[10px] text-zinc-400 leading-tight">
                    {effectiveIsAdmin
                      ? "Selecione um professor cadastrado para iniciar uma conversa particular com a administração."
                      : "Canal particular e direto entre você e a Administração do IMO."}
                  </p>
                </div>

                {/* List of Teachers */}
                <div className="flex-1 overflow-y-auto divide-y divide-zinc-800/40 p-1.5 space-y-1">
                  {filteredTeachers.length === 0 ? (
                    <div className="p-6 text-center text-zinc-500 text-xs">
                      {teacherSearchFilter.trim()
                        ? "Nenhum professor encontrado na busca."
                        : "Nenhum professor cadastrado no momento."}
                    </div>
                  ) : (
                    filteredTeachers.map((teacher) => {
                      const isSelected = selectedTeacherId === teacher.id;
                      const isSelf = currentEmail && teacher.email.toLowerCase() === currentEmail;
                      const roomUnread = unreadByRoom[`room_teacher_${teacher.id}`] || 0;

                      return (
                        <button
                          key={teacher.id}
                          onClick={() => {
                            setSelectedTeacherId(teacher.id);
                            setMobileActiveView('chat');
                            onMarkRoomRead?.(`room_teacher_${teacher.id}`);
                          }}
                          className={`w-full text-left p-3 rounded-2xl transition-all duration-200 flex items-center justify-between gap-3 ${
                            isSelected 
                              ? "bg-gradient-to-r from-amber-950/50 to-zinc-800/90 border border-amber-500/50 shadow-md ring-1 ring-amber-500/20" 
                              : "hover:bg-zinc-800/50 text-zinc-300"
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="relative">
                              {teacher.photoUrl ? (
                                <img 
                                  src={teacher.photoUrl} 
                                  alt={teacher.name} 
                                  className="w-10 h-10 rounded-xl object-cover border border-amber-500/30" 
                                />
                              ) : (
                                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-600/30 to-purple-900/40 flex items-center justify-center font-bold text-xs text-amber-300 border border-amber-500/30">
                                  {(teacher.name || "P").substring(0, 2).toUpperCase()}
                                </div>
                              )}
                              <div className="absolute -bottom-0.5 -right-0.5 w-3 h-3 bg-emerald-500 border-2 border-zinc-950 rounded-full" />
                            </div>

                            <div className="min-w-0">
                              <p className="text-xs font-bold text-white truncate flex items-center gap-1.5">
                                {teacher.name}
                                {isSelf && (
                                  <span className="text-[9px] bg-zinc-800 text-zinc-400 px-1.5 py-0.2 rounded font-semibold">
                                    Você
                                  </span>
                                )}
                              </p>
                              <p className="text-[10px] text-amber-400/90 truncate flex items-center gap-1">
                                <span>{teacher.badge || "Professor Titular"}</span>
                              </p>
                              <p className="text-[10px] text-zinc-400 truncate">
                                {teacher.email}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {roomUnread > 0 && (
                              <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center tabular-nums shadow">
                                {roomUnread > 99 ? "99+" : roomUnread}
                              </span>
                            )}
                            <ChevronRight className={`w-4 h-4 shrink-0 transition-transform ${isSelected ? "text-amber-400 translate-x-0.5" : "text-zinc-600"}`} />
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </>
            )}
          </aside>
        )}

        {/* Right Area: Active Conversation Pane */}
        <main className={`flex-1 flex flex-col bg-zinc-950/80 overflow-hidden ${!isStudent && mobileActiveView === 'contacts' ? 'hidden md:flex' : 'flex'}`}>
          {/* Header of Active Conversation */}
          <div className="px-4 md:px-6 py-3 border-b border-zinc-800 bg-zinc-900/40 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                {!isStudent && (
                  <button
                    type="button"
                    onClick={() => setMobileActiveView('contacts')}
                    className="md:hidden text-zinc-300 hover:text-white flex items-center gap-1 text-xs font-bold bg-zinc-800/90 border border-zinc-700/60 px-2.5 py-1.5 rounded-xl transition-all active:scale-95 shrink-0"
                  >
                    ← Contatos
                  </button>
                )}
                <div className="w-10 h-10 rounded-2xl bg-zinc-800 flex items-center justify-center text-purple-400 border border-zinc-700/60 shadow-inner">
                  {isStudent ? (
                    studentChannel === 'admin_student' ? (
                      <Shield className="w-5 h-5 text-amber-400" />
                    ) : (
                      <GraduationCap className="w-5 h-5 text-purple-400" />
                    )
                  ) : activeDirectoryTab === 'teachers' ? (
                    <GraduationCap className="w-5 h-5 text-amber-400" />
                  ) : effectiveIsAdmin && adminStudentChannel === 'admin_student' ? (
                    <Lock className="w-5 h-5 text-amber-400" />
                  ) : (
                    <User className="w-5 h-5 text-cyan-400" />
                  )}
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm md:text-base font-black text-white">
                      {isStudent ? (
                        studentChannel === 'admin_student'
                          ? "Administração IMO (Particular)"
                          : `Bate-Papo com ${assignedTeacher.name}`
                      ) : activeDirectoryTab === 'teachers' ? (
                        activeTeacher
                          ? effectiveIsAdmin
                            ? `Conversa Particular com ${activeTeacher.name}`
                            : "Canal Direto com a Administração IMO"
                          : "Nenhum Professor Cadastrado"
                      ) : (
                        activeStudent ? activeStudent.name : "Selecione um Aluno"
                      )}
                    </h3>
                    {isStudent && studentChannel === 'teacher_student' && (
                      <span className="text-[9px] bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 px-2 py-0.5 rounded-full font-bold flex items-center gap-1">
                        <span>✓</span> Professor Designado
                      </span>
                    )}
                    {isStudent && studentChannel === 'admin_student' && (
                      <span className="text-[9px] bg-amber-500/20 text-amber-300 border border-amber-500/30 px-2 py-0.5 rounded-full font-bold flex items-center gap-1">
                        <Lock className="w-2.5 h-2.5" /> Privado com ADM
                      </span>
                    )}
                    {activeDirectoryTab === 'teachers' && (
                      <span className="text-[9px] bg-amber-500/20 text-amber-300 border border-amber-500/30 px-2 py-0.5 rounded-full font-bold flex items-center gap-1">
                        <Shield className="w-2.5 h-2.5" /> Linha Direta ADM
                      </span>
                    )}
                    {effectiveIsAdmin && activeDirectoryTab === 'students' && (
                      adminStudentChannel === 'admin_student' ? (
                        <span className="text-[9px] bg-amber-500/20 text-amber-300 border border-amber-500/30 px-2 py-0.5 rounded-full font-bold flex items-center gap-1">
                          <Lock className="w-2.5 h-2.5" /> Particular (Oculto p/ Professores)
                        </span>
                      ) : (
                        <span className="text-[9px] bg-purple-500/20 text-purple-300 border border-purple-500/30 px-2 py-0.5 rounded-full font-bold flex items-center gap-1">
                          <Eye className="w-2.5 h-2.5" /> Supervisão: Prof. ↔ Aluno
                        </span>
                      )
                    )}
                  </div>
                  <p className="text-[11px] text-zinc-400">
                    {isStudent ? (
                      studentChannel === 'admin_student'
                        ? "Conversa sigilosa entre você e a Administração IMO. Professores não têm acesso a este canal."
                        : `Suas mensagens são enviadas diretamente para ${assignedTeacher.name}. Tire dúvidas pedagógicas e envie treinos fora da aula.`
                    ) : activeDirectoryTab === 'teachers' ? (
                      activeTeacher
                        ? `${activeTeacher.email ? `${activeTeacher.email} • ` : ""}${activeTeacher.instrument || "Professor"} • Canal particular da Direção IMO`
                        : "Cadastre professores na aba Gestão de Professores para iniciar uma conversa particular."
                    ) : (
                      activeStudent
                        ? effectiveIsAdmin && adminStudentChannel === 'admin_student'
                          ? `Instrumento: ${activeStudent.instrument || "Música"} | Canal particular ADM ↔ Aluno`
                          : `Instrumento: ${activeStudent.instrument || "Música"} | Prof. Responsável: ${selectedTeacherName}`
                        : "Selecione um aluno na coluna ao lado"
                    )}
                  </p>
                </div>
              </div>

              {/* Direct Designated Teacher Badge for Students */}
              {isStudent && (
                <div className="hidden sm:flex items-center gap-2.5 bg-gradient-to-r from-purple-950/60 to-zinc-900 border border-purple-500/30 px-3.5 py-1.5 rounded-2xl shrink-0 shadow-sm">
                  <div className="w-8 h-8 rounded-xl bg-purple-600/20 border border-purple-500/30 flex items-center justify-center text-purple-400 shrink-0">
                    <GraduationCap className="w-4 h-4 text-[#00FFFF]" />
                  </div>
                  <div className="flex flex-col text-left">
                    <span className="text-[9px] uppercase font-bold text-purple-300 tracking-wider">Professor Designado</span>
                    <span className="text-xs font-black text-white truncate max-w-[150px] sm:max-w-[200px]">{assignedTeacher.name}</span>
                  </div>
                </div>
              )}
            </div>

            {/* Channel Switcher for Student: Professor vs Administração (Particular) */}
            {isStudent && (
              <div className="grid grid-cols-2 gap-2 p-1 bg-zinc-950 rounded-2xl border border-zinc-800">
                <button
                  type="button"
                  onClick={() => {
                    studentChannelTouchedRef.current = true;
                    setStudentChannel('teacher_student');
                    onMarkRoomRead?.(`room_${currentUser.uid}`);
                  }}
                  className={`py-2 px-3 rounded-xl text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    studentChannel === 'teacher_student'
                      ? 'bg-purple-600 text-white shadow-md'
                      : 'text-zinc-400 hover:text-white hover:bg-zinc-900'
                  }`}
                >
                  <GraduationCap className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Prof. {assignedTeacher.name.split(" ")[0]}</span>
                  {(unreadByRoom[`room_${currentUser.uid}`] || 0) > 0 && (
                    <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center tabular-nums">
                      {unreadByRoom[`room_${currentUser.uid}`]}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    studentChannelTouchedRef.current = true;
                    setStudentChannel('admin_student');
                    onMarkRoomRead?.(`room_admin_${currentUser.uid}`);
                  }}
                  className={`py-2 px-3 rounded-xl text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    studentChannel === 'admin_student'
                      ? 'bg-amber-500 text-zinc-950 shadow-md font-extrabold'
                      : 'text-zinc-400 hover:text-white hover:bg-zinc-900'
                  }`}
                >
                  <Lock className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Administração (Particular)</span>
                  {(unreadByRoom[`room_admin_${currentUser.uid}`] || 0) > 0 && (
                    <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center tabular-nums">
                      {unreadByRoom[`room_admin_${currentUser.uid}`]}
                    </span>
                  )}
                </button>
              </div>
            )}

            {/* Channel Switcher for Admin viewing a Student: Particular (ADM<->Aluno) vs Supervisão (Prof<->Aluno) */}
            {effectiveIsAdmin && activeDirectoryTab === 'students' && activeStudent && (
              <div className="grid grid-cols-2 gap-2 p-1 bg-zinc-950 rounded-2xl border border-zinc-800">
                <button
                  type="button"
                  onClick={() => {
                    setAdminStudentChannel('admin_student');
                    const sId = activeStudent.id || activeStudent.uid;
                    if (sId) onMarkRoomRead?.(`room_admin_${sId}`);
                  }}
                  className={`py-2 px-3 rounded-xl text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    adminStudentChannel === 'admin_student'
                      ? 'bg-amber-500 text-zinc-950 shadow-md font-extrabold'
                      : 'text-zinc-400 hover:text-white hover:bg-zinc-900'
                  }`}
                >
                  <Lock className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Particular (ADM ↔ Aluno)</span>
                  {(unreadByRoom[`room_admin_${activeStudent.id || activeStudent.uid}`] || 0) > 0 && (
                    <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center tabular-nums">
                      {unreadByRoom[`room_admin_${activeStudent.id || activeStudent.uid}`]}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAdminStudentChannel('teacher_student');
                    const sId = activeStudent.id || activeStudent.uid;
                    if (sId) onMarkRoomRead?.(`room_${sId}`);
                  }}
                  className={`py-2 px-3 rounded-xl text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    adminStudentChannel === 'teacher_student'
                      ? 'bg-purple-600 text-white shadow-md'
                      : 'text-zinc-400 hover:text-white hover:bg-zinc-900'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Professor ↔ Aluno (Acesso ADM)</span>
                  {(unreadByRoom[`room_${activeStudent.id || activeStudent.uid}`] || 0) > 0 && (
                    <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center tabular-nums">
                      {unreadByRoom[`room_${activeStudent.id || activeStudent.uid}`]}
                    </span>
                  )}
                </button>
              </div>
            )}
          </div>

          {/* Messages Stream */}
          <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-4">
            {/* Friendly Pedagogical Welcome Card inside Chat */}
            <div className="max-w-xl mx-auto bg-gradient-to-br from-zinc-900 to-zinc-900/60 border border-zinc-800 rounded-2xl p-4 text-center space-y-2 shadow-lg">
              <div className="inline-flex p-2 rounded-xl bg-purple-500/10 text-purple-400 mb-1">
                {((isStudent && studentChannel === 'admin_student') || (effectiveIsAdmin && activeDirectoryTab === 'students' && adminStudentChannel === 'admin_student')) ? (
                  <Lock className="w-4 h-4 text-amber-400" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
              </div>
              <h4 className="text-xs font-black uppercase tracking-wider text-zinc-200">
                {isStudent
                  ? studentChannel === 'admin_student'
                    ? "Canal Particular com a Administração IMO"
                    : `Canal Direto com ${assignedTeacher.name}`
                  : activeDirectoryTab === 'teachers'
                  ? `Canal Particular da Direção com ${activeTeacher?.name || "o Professor"}`
                  : effectiveIsAdmin && adminStudentChannel === 'admin_student'
                  ? `Conversa Particular ADM ↔ ${activeStudent?.name || "Aluno"}`
                  : effectiveIsAdmin && adminStudentChannel === 'teacher_student'
                  ? `Supervisão ADM: Conversa de ${selectedTeacherName} com ${activeStudent?.name || "Aluno"}`
                  : "Canal Oficial de Atendimento & Dúvidas"}
              </h4>
              <p className="text-[11px] text-zinc-400 leading-relaxed font-medium">
                {isStudent
                  ? studentChannel === 'admin_student'
                    ? "Esta conversa é estritamente particular entre você e a Administração IMO. Professores não têm acesso e não visualizam estas mensagens."
                    : `Suas dúvidas e orientações vão diretamente para seu professor ${assignedTeacher.name}. Tire dúvidas sobre exercícios das apostilas, divisão rítmica, postura ou envie gravações de treino para avaliação.`
                  : activeDirectoryTab === 'teachers'
                  ? "Este é o canal direto e particular entre a Administração do IMO e o Professor. Utilize para alinhamentos pedagógicos, avisos de grade de horários e comunicados exclusivos."
                  : effectiveIsAdmin && adminStudentChannel === 'admin_student'
                  ? "Canal exclusivo e particular entre Administradores e este Aluno. Nenhuma mensagem enviada aqui fica visível para os professores."
                  : effectiveIsAdmin && adminStudentChannel === 'teacher_student'
                  ? `Você está acompanhando em tempo real a conversa entre ${selectedTeacherName} e ${activeStudent?.name || "o aluno"}. Mensagens enviadas nesta aba ficam visíveis para o professor e o aluno.`
                  : "Utilize este espaço para conversar fora do horário de aula com o aluno, enviar dúvidas sobre exercícios das apostilas, compartilhar gravações de treino e orientar."}
              </p>
              <div className="text-[10px] text-zinc-500 font-semibold pt-1 border-t border-zinc-800/60 flex items-center justify-center gap-1.5">
                <Shield className="w-3.5 h-3.5 text-emerald-400" />
                <span>
                  {((isStudent && studentChannel === 'admin_student') || (effectiveIsAdmin && activeDirectoryTab === 'students' && adminStudentChannel === 'admin_student'))
                    ? "Sigilo garantido: acesso restrito exclusivamente à Administração e ao Aluno."
                    : "Canal protegido e auditado com segurança pelo Instituto Musical Online."}
                </span>
              </div>
            </div>

            {isLoadingMessages ? (
              <div className="flex flex-col items-center justify-center py-12 space-y-2 text-zinc-500">
                <RefreshCw className="w-6 h-6 animate-spin text-purple-500" />
                <span className="text-xs font-bold">Carregando conversa...</span>
              </div>
            ) : messages.length === 0 ? (
              <div className="text-center py-16 space-y-3">
                <div className="w-14 h-14 rounded-full bg-zinc-900 mx-auto flex items-center justify-center text-zinc-600 border border-zinc-800">
                  <MessageSquare className="w-6 h-6" />
                </div>
                <h5 className="text-sm font-bold text-zinc-300">Nenhuma mensagem nesta sala ainda</h5>
                <p className="text-xs text-zinc-500 max-w-sm mx-auto">
                  {isStudent
                    ? "Inicie a conversa enviando sua dúvida ou usando uma das sugestões rápidas abaixo!"
                    : activeDirectoryTab === 'teachers'
                    ? "Envie uma mensagem particular para este professor ou acompanhe os comunicados anteriores."
                    : "Envie uma mensagem para orientar o aluno ou acompanhe as dúvidas que ele enviar."}
                </p>
              </div>
            ) : (
              messages.map((msg) => {
                const msgSenderEmail = (msg.senderEmail || "").toLowerCase().trim();
                const isMe =
                  msg.senderId === currentUser.uid ||
                  (!!msgSenderEmail && !!currentEmail && msgSenderEmail === currentEmail);
                const isAdminMsg = msg.senderRole === 'admin';
                const isTeacherMsg = msg.senderRole === 'teacher';
                const isStudentMsg = !isAdminMsg && !isTeacherMsg;

                return (
                  <motion.div
                    key={msg.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={`flex flex-col ${isMe ? "items-end" : "items-start"} group`}
                  >
                    <div className="flex items-center gap-2 mb-1.5 px-1">
                      <span className="text-xs font-black tracking-wider uppercase text-zinc-200">
                        {isMe ? "Você (" + (effectiveIsAdmin ? "Admin" : isTeacher ? "Professor" : "Aluno") + ")" : msg.senderName}
                      </span>
                      {isAdminMsg && (
                        <span className="text-[10px] bg-amber-500/30 text-amber-200 border border-amber-500/50 px-2 py-0.5 rounded-full font-black flex items-center gap-0.5">
                          <Shield className="w-3 h-3 text-amber-400" /> ADMIN
                        </span>
                      )}
                      {isTeacherMsg && (
                        <span className="text-[10px] bg-purple-500/40 text-purple-200 border border-purple-400 px-2 py-0.5 rounded-full font-black">
                          PROFESSOR
                        </span>
                      )}
                      {isStudentMsg && (
                        <span className="text-[10px] bg-blue-500/40 text-blue-200 border border-blue-400 px-2 py-0.5 rounded-full font-black">
                          ALUNO
                        </span>
                      )}
                      <span className="text-[11px] text-zinc-400 font-bold ml-1">
                        {formatTime(msg.createdAt)}
                      </span>
                    </div>

                    <div
                      className={`max-w-[88%] md:max-w-[72%] rounded-2xl p-4 shadow-lg relative text-sm md:text-base font-semibold break-words whitespace-pre-wrap leading-relaxed select-text ${
                        isMe
                          ? effectiveIsAdmin
                            ? "bg-[#b45309] text-white rounded-tr-none border-2 border-amber-400 shadow-amber-950/60"
                            : isTeacher
                            ? "bg-[#6d28d9] text-white rounded-tr-none border-2 border-purple-400 shadow-purple-950/60"
                            : "bg-[#0284c7] text-white rounded-tr-none border-2 border-cyan-400 shadow-cyan-950/60"
                          : isAdminMsg
                          ? "bg-zinc-900 text-amber-100 rounded-tl-none border-2 border-amber-500/60"
                          : isTeacherMsg
                          ? "bg-purple-950/90 text-white rounded-tl-none border-2 border-purple-400"
                          : "bg-zinc-900 text-white rounded-tl-none border-2 border-zinc-700"
                      }`}
                    >
                      {msg.text && (
                        <p className="text-white font-semibold text-sm md:text-base leading-relaxed tracking-normal select-text">
                          {msg.text}
                        </p>
                      )}

                      {/* Attached photo, video, PDF, audio, or document */}
                      {msg.attachment && (
                        <ChatAttachmentViewer attachment={msg.attachment} />
                      )}

                      {/* Attached study link / video link */}
                      {msg.classLink && (
                        <a
                          href={msg.classLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-3 flex items-center gap-2 p-2.5 rounded-xl bg-black/50 border border-white/20 hover:border-white/40 text-xs md:text-sm font-bold text-cyan-300 transition-all group-hover:scale-[1.01]"
                        >
                          <Video className="w-4 h-4 text-cyan-400 shrink-0" />
                          <span className="truncate flex-1">{msg.classLink}</span>
                          <ExternalLink className="w-3.5 h-3.5 shrink-0 text-zinc-400" />
                        </a>
                      )}
                    </div>

                    {/* Delete button (Visible for Admin or Author) */}
                    {(effectiveIsAdmin || (isTeacher && isMe)) && !msg.id.startsWith("temp_") && (
                      <button
                        onClick={() => handleDeleteMessage(msg)}
                        className="opacity-0 group-hover:opacity-100 transition-opacity text-[10px] text-zinc-500 hover:text-red-400 mt-1 flex items-center gap-1 px-1 cursor-pointer"
                        title="Remover mensagem"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Apagar</span>
                      </button>
                    )}
                  </motion.div>
                );
              })
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Quick Prompts Bar */}
          <div className="px-4 py-2 bg-zinc-900/60 border-t border-zinc-800/60 overflow-x-auto flex items-center gap-2 no-scrollbar">
            <span className="text-[10px] uppercase font-black tracking-wider text-zinc-500 shrink-0 flex items-center gap-1">
              <Sparkles className="w-3 h-3 text-purple-400" /> Sugestões:
            </span>
            {(isStudent 
              ? studentQuickPrompts 
              : activeDirectoryTab === 'teachers' 
              ? adminTeacherQuickPrompts 
              : teacherQuickPrompts
            ).map((prompt, idx) => (
              <button
                key={idx}
                onClick={() => setMessageText(prompt)}
                className="text-[11px] whitespace-nowrap bg-zinc-950 hover:bg-zinc-800 text-zinc-300 hover:text-white px-3 py-1 rounded-full border border-zinc-800 transition-all shrink-0 cursor-pointer active:scale-95"
              >
                {prompt}
              </button>
            ))}
          </div>

          {/* Hidden File Inputs for Photos, Videos, PDFs & Documents */}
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

          {/* Attachment Picker Drawer (Photos, Videos, PDFs, Documents, Links) */}
          <AnimatePresence>
            {showAttachMenu && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                className="px-4 py-2.5 bg-zinc-900 border-t border-zinc-800 flex flex-wrap items-center gap-2 overflow-hidden"
              >
                <span className="text-[10px] font-black uppercase tracking-wider text-zinc-400 mr-1">
                  Enviar arquivo:
                </span>
                <button
                  type="button"
                  onClick={() => imageInputRef.current?.click()}
                  className="px-3 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>Foto</span>
                </button>
                <button
                  type="button"
                  onClick={() => videoInputRef.current?.click()}
                  className="px-3 py-1.5 rounded-xl bg-purple-500/15 hover:bg-purple-500/25 border border-purple-500/35 text-purple-300 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Film className="w-3.5 h-3.5" />
                  <span>Vídeo (até 20MB)</span>
                </button>
                <button
                  type="button"
                  onClick={() => docInputRef.current?.click()}
                  className="px-3 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-300 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>PDF / Documento / Partitura</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowAttachMenu(false);
                    setShowAttachInput(true);
                  }}
                  className="px-3 py-1.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/35 text-cyan-300 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <LinkIcon className="w-3.5 h-3.5" />
                  <span>Link externo</span>
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Pending Selected File Preview */}
          {selectedFile && (
            <div className="px-4 pt-2.5 bg-zinc-900/90 border-t border-zinc-800">
              <PendingAttachmentStrip
                file={selectedFile}
                uploadProgress={uploadProgress}
                onRemove={() => setSelectedFile(null)}
              />
            </div>
          )}

          {/* Attached Link Input Drawer */}
          <AnimatePresence>
            {showAttachInput && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                className="px-4 py-2 bg-zinc-900 border-t border-zinc-800 flex items-center gap-2 overflow-hidden"
              >
                <LinkIcon className="w-4 h-4 text-purple-400 shrink-0" />
                <input
                  type="url"
                  placeholder="Cole o link do seu vídeo ou material de estudo (YouTube, Drive, etc.)..."
                  value={attachLink}
                  onChange={(e) => setAttachLink(e.target.value)}
                  className="flex-1 bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-1.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-purple-500"
                />
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setAttachLink("");
                    setShowAttachInput(false);
                  }}
                  className="text-zinc-400 hover:text-white text-xs px-2"
                >
                  <X className="w-4 h-4" />
                </Button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Message Input Box (supports Drag & Drop + Paste Image) */}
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
            className={`p-3 md:p-4 bg-zinc-900/90 border-t flex items-end gap-2 shrink-0 transition-colors ${
              isDraggingFile ? "border-cyan-400 bg-cyan-950/30" : "border-zinc-800"
            }`}
          >
            <Button
              type="button"
              variant="ghost"
              disabled={isSending}
              onClick={() => setShowAttachMenu((v) => !v)}
              className={`rounded-xl p-2.5 h-auto shrink-0 transition-colors cursor-pointer ${
                showAttachMenu || selectedFile
                  ? "bg-purple-600 text-white hover:bg-purple-500 shadow"
                  : "text-zinc-300 hover:text-white hover:bg-zinc-800 border border-zinc-800"
              }`}
              title="Anexar foto, vídeo, PDF ou documento"
            >
              <Paperclip className="w-4 h-4" />
            </Button>

            <Button
              type="button"
              variant="ghost"
              disabled={isSending}
              onClick={() => setShowAttachInput(!showAttachInput)}
              className={`rounded-xl p-2.5 h-auto shrink-0 transition-colors cursor-pointer ${
                attachLink ? "bg-purple-950/60 text-purple-400 border border-purple-500/40" : "text-zinc-400 hover:text-white hover:bg-zinc-800"
              }`}
              title="Anexar link de vídeo ou material"
            >
              <LinkIcon className="w-4 h-4" />
            </Button>

            <div className="flex-1 relative">
              <textarea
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
                rows={2}
                placeholder={
                  isDraggingFile
                    ? "Solte a foto, vídeo, PDF ou documento aqui..."
                    : isStudent
                    ? studentChannel === 'admin_student'
                      ? "Envie uma mensagem ou arquivo particular para a Administração IMO..."
                      : `Envie mensagem, foto, vídeo ou PDF para ${assignedTeacher.name}...`
                    : activeDirectoryTab === 'teachers'
                    ? activeTeacher
                      ? `Envie mensagem ou documento particular para ${activeTeacher.name}...`
                      : "Nenhum professor selecionado para enviar mensagem..."
                    : effectiveIsAdmin && adminStudentChannel === 'admin_student'
                    ? `Envie mensagem, foto, vídeo ou PDF particular para ${activeStudent?.name || "o Aluno"}...`
                    : effectiveIsAdmin
                    ? `Envie mensagem ou material de supervisão para ${activeStudent?.name || "o Aluno"}...`
                    : `Responda ao aluno ${activeStudent?.name || ""} ou anexe fotos, vídeos e PDFs...`
                }
                className="w-full bg-zinc-950 border border-zinc-800 rounded-2xl px-4 py-2.5 text-xs md:text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-purple-500 resize-none font-sans"
              />
            </div>

            <Button
              type="submit"
              disabled={isSending || (!messageText.trim() && !attachLink.trim() && !selectedFile)}
              className="bg-gradient-to-r from-[#9D00FF] to-[#00FFFF] hover:opacity-90 text-zinc-950 font-black px-4 md:px-5 py-3 rounded-2xl text-xs uppercase tracking-wider flex items-center gap-1.5 shadow-lg shrink-0 cursor-pointer active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed h-auto self-stretch"
            >
              {isSending ? (
                <RefreshCw className="w-4 h-4 animate-spin text-zinc-950" />
              ) : (
                <>
                  <Send className="w-4 h-4 text-zinc-950" />
                  <span className="hidden sm:inline">Enviar</span>
                </>
              )}
            </Button>
          </form>
        </main>
      </div>
    </div>
  );
}
