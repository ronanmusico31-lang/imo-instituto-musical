export const GBORGES_OWNER_EMAIL = "ronanmusico31@gmail.com";

export const isGborgesOwnerEmail = (email?: string | null): boolean => {
  if (!email) return false;
  return email.toLowerCase().trim() === GBORGES_OWNER_EMAIL;
};

export const SCHOOL_DAYS = [
  "Segunda",
  "Terça",
  "Quarta",
  "Quinta",
  "Sexta",
  "Sábado",
  "Domingo",
] as const;

export const SCHOOL_HOUR_RANGES = [
  "08:00 - 09:00",
  "09:00 - 10:00",
  "10:00 - 11:00",
  "11:00 - 12:00",
  "12:00 - 13:00",
  "13:00 - 14:00",
  "14:00 - 15:00",
  "15:00 - 16:00",
  "16:00 - 17:00",
  "17:00 - 18:00",
  "18:00 - 19:00",
  "19:00 - 20:00",
  "20:00 - 21:00",
  "21:00 - 22:00",
] as const;

export const getScheduleSlotDocId = (day: string, hour: string): string => {
  const normDay = day
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  const normHour = hour.replace(/[^0-9]/g, "");
  return `${normDay}-${normHour}`;
};

export const parseSlotDocId = (
  slotId: string
): { day: string; hourRange: string } | null => {
  for (const day of SCHOOL_DAYS) {
    for (const hourRange of SCHOOL_HOUR_RANGES) {
      if (getScheduleSlotDocId(day, hourRange) === slotId) {
        return { day, hourRange };
      }
    }
    if (getScheduleSlotDocId(day, "12:00 - 14:00") === slotId) {
      return { day, hourRange: "12:00 - 14:00" };
    }
  }
  return null;
};

const WEEKDAY_INDEX_BY_NAME: Record<string, number> = {
  Domingo: 0,
  Segunda: 1,
  Terça: 2,
  Quarta: 3,
  Quinta: 4,
  Sexta: 5,
  Sábado: 6,
};

export const countWeekdayOccurrencesInMonth = (
  monthKey: string,
  dayName: string
): number => {
  const targetWeekday = WEEKDAY_INDEX_BY_NAME[dayName];
  if (targetWeekday === undefined) return 4;
  const parts = monthKey.split("-");
  if (parts.length !== 2) return 4;
  const year = Number(parts[0]);
  const month = Number(parts[1]);
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
    return 4;
  }
  const daysInMonth = new Date(year, month, 0).getDate();
  let count = 0;
  for (let d = 1; d <= daysInMonth; d++) {
    if (new Date(year, month - 1, d).getDay() === targetWeekday) {
      count += 1;
    }
  }
  return count;
};

export type GborgesApprovalStatus = "pending" | "approved" | "rejected";

export interface GborgesMembershipRequest {
  id: string;
  uid: string;
  name: string;
  email: string;
  phone?: string;
  instrument?: string;
  courses?: string[];
  status: GborgesApprovalStatus;
  notes?: string;
  linkedStudentId?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  createdAt?: string;
  updatedAt?: string;
}

/**
 * Returns true when a user record belongs to the isolated Gborges track.
 * Used across all IMO lists to guarantee Gborges students NEVER appear in IMO.
 */
export const isGborgesUserRecord = (userRecord: any): boolean => {
  if (!userRecord) return false;
  if (userRecord.isGborgesMember === true) return true;
  if ((userRecord.accountType || "").toLowerCase().trim() === "gborges") return true;
  if (
    typeof userRecord.gborgesApprovalStatus === "string" &&
    userRecord.gborgesApprovalStatus.trim().length > 0
  ) {
    return true;
  }
  return false;
};

export const isGborgesApprovedMember = (userRecord: any): boolean => {
  return isGborgesUserRecord(userRecord) && userRecord?.gborgesApprovalStatus === "approved";
};

