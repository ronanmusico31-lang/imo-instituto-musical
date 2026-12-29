import { ADMIN_EMAILS, isSystemAdminEmail } from "./adminAccess";

export type StudentChatChannel = "admin_student" | "teacher_student";

export function getAdminIdentitySets(usersList: any[] = []): {
  adminIds: Set<string>;
  adminEmails: Set<string>;
} {
  const adminIds = new Set<string>(["prof_ronan_barbosa", "adm_imo_central"]);
  const adminEmails = new Set<string>(ADMIN_EMAILS);

  usersList.forEach((u) => {
    const email = (u?.email || "").toLowerCase().trim();
    if (isSystemAdminEmail(email)) {
      if (u.id) adminIds.add(u.id);
      if (u.uid) adminIds.add(u.uid);
      if (email) adminEmails.add(email);
    }
  });

  return { adminIds, adminEmails };
}

export function isAdminSender(
  msg: any,
  adminIds?: Set<string>,
  adminEmails?: Set<string>
): boolean {
  if (!msg) return false;
  if (msg.senderRole === "admin") return true;
  const sEmail = (msg.senderEmail || "").toLowerCase().trim();
  if (sEmail && (isSystemAdminEmail(sEmail) || adminEmails?.has(sEmail))) {
    return true;
  }
  if (msg.senderId && adminIds?.has(msg.senderId)) {
    return true;
  }
  const sName = (msg.senderName || "").toLowerCase().trim();
  if (
    sName === "administração imo" ||
    sName === "administrador imo" ||
    sName === "administração central imo"
  ) {
    return true;
  }
  return false;
}

export function isLegacyAdminStudentMessage(
  msg: any,
  adminIds?: Set<string>,
  adminEmails?: Set<string>
): boolean {
  if (!msg) return false;
  if (msg.studentId === "admin_direct") return false;
  if (
    typeof msg.chatRoomId === "string" &&
    msg.chatRoomId.startsWith("room_teacher_")
  ) {
    return false;
  }
  if (msg.channel === "admin_student") return true;
  if (
    typeof msg.chatRoomId === "string" &&
    msg.chatRoomId.startsWith("room_admin_")
  ) {
    return true;
  }
  if (msg.channel === "teacher_student") return false;
  return isAdminSender(msg, adminIds, adminEmails);
}

/**
 * Classifies a student's messages from `private_chats` into:
 * - `teacherStudentMsgs`: explicit `channel === 'teacher_student'` OR legacy threads
 *   where a non-admin teacher actually participated without admin messages.
 * - `legacyAdminStudentMsgs`: legacy (`!channel`) threads where an admin participated
 *   OR where no non-admin teacher ever replied (so teachers never see old student<->admin chats).
 */
export function partitionStudentPrivateChats<T>(
  docs: T[],
  adminIds?: Set<string>,
  adminEmails?: Set<string>,
  restrictToTeacherUid?: string
): {
  teacherStudentMsgs: T[];
  legacyAdminStudentMsgs: T[];
} {
  const teacherStudentMsgs: T[] = [];
  const legacyAdminStudentMsgs: T[] = [];
  const legacyByStudent = new Map<string, T[]>();

  docs.forEach((rawMsg) => {
    const msg = rawMsg as any;
    if (!msg) return;
    if (msg.studentId === "admin_direct") return;
    if (
      typeof msg.chatRoomId === "string" &&
      msg.chatRoomId.startsWith("room_teacher_")
    ) {
      return;
    }

    if (
      msg.channel === "admin_student" ||
      (typeof msg.chatRoomId === "string" &&
        msg.chatRoomId.startsWith("room_admin_"))
    ) {
      legacyAdminStudentMsgs.push(rawMsg);
      return;
    }

    if (msg.channel === "teacher_student") {
      teacherStudentMsgs.push(rawMsg);
      return;
    }

    // Legacy message without explicit `channel`
    const sId = msg.studentId || "__unknown__";
    const list = legacyByStudent.get(sId) || [];
    list.push(rawMsg);
    legacyByStudent.set(sId, list);
  });

  legacyByStudent.forEach((legacyMsgs) => {
    const hasLegacyAdmin = legacyMsgs.some((m) =>
      isAdminSender(m, adminIds, adminEmails)
    );
    const nonAdminTeacherIds = new Set<string>();
    legacyMsgs.forEach((rawM) => {
      const m = rawM as any;
      if (m.senderRole === "teacher" && !isAdminSender(m, adminIds, adminEmails) && m.senderId) {
        nonAdminTeacherIds.add(m.senderId);
      }
    });

    const isPureTeacherThread =
      !hasLegacyAdmin &&
      nonAdminTeacherIds.size > 0 &&
      (!restrictToTeacherUid || nonAdminTeacherIds.has(restrictToTeacherUid));

    if (isPureTeacherThread) {
      teacherStudentMsgs.push(...legacyMsgs);
    } else {
      legacyAdminStudentMsgs.push(...legacyMsgs);
    }
  });

  return { teacherStudentMsgs, legacyAdminStudentMsgs };
}

export function resolveChatRoomId(
  msg: any,
  adminIds?: Set<string>,
  adminEmails?: Set<string>,
  legacyAdminStudentIds?: Set<string>
): string {
  if (!msg) return "room_general";
  if (
    msg.studentId &&
    msg.studentId !== "admin_direct" &&
    !msg.channel &&
    !(
      typeof msg.chatRoomId === "string" &&
      msg.chatRoomId.startsWith("room_teacher_")
    ) &&
    legacyAdminStudentIds?.has(msg.studentId)
  ) {
    return `room_admin_${msg.studentId}`;
  }
  if (
    isLegacyAdminStudentMessage(msg, adminIds, adminEmails) &&
    msg.studentId &&
    msg.studentId !== "admin_direct"
  ) {
    return `room_admin_${msg.studentId}`;
  }
  if (typeof msg.chatRoomId === "string" && msg.chatRoomId) {
    return msg.chatRoomId;
  }
  if (msg.studentId && msg.studentId !== "admin_direct") {
    return `room_${msg.studentId}`;
  }
  return "room_general";
}
