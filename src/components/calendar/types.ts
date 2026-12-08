import { getISTParts } from "@/lib/booking-policy";

export type CalendarRoom = {
  id: string;
  name: string;
  code?: string;
  capacity?: number;
};

export type CalendarBooking = {
  id: string;
  purpose: string;
  description?: string | null;
  status: string;
  startAt: string;
  endAt: string;
  attendees: number;
  room?: CalendarRoom;
  roomId?: string;
  isOwnBooking?: boolean;
  requester?: {
    id?: string;
    name?: string;
    role?: string;
  } | null;
};

export function dateKeyLocal(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function dateKeyIST(dateInput: string | Date): string {
  const d = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  const p = getISTParts(d);
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(
    p.day
  ).padStart(2, "0")}`;
}

export function getMinutesIST(dateInput: string | Date): number {
  const d = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  const p = getISTParts(d);
  return p.hour * 60 + p.minute;
}

export function getWeekStart(date: Date): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  d.setDate(d.getDate() - d.getDay());
  return d;
}
