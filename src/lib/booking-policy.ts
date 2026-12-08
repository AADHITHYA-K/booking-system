export const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const BOOKING_POLICY = {
  openingHour: 9,
  closingHour: 18,
  minDurationMinutes: 30,
  maxDurationMinutes: 180,
  maxAdvanceDays: 2,
} as const;

export function getISTParts(date: Date) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    weekday: "short",
    hourCycle: "h23",
  }).formatToParts(date);

  const values: Record<string, string> = {};

  for (const part of parts) {
    if (part.type !== "literal") {
      values[part.type] = part.value;
    }
  }

  return {
    year: Number(values.year),
    month: Number(values.month),
    day: Number(values.day),
    hour: Number(values.hour),
    minute: Number(values.minute),
    weekday: values.weekday,
  };
}

export function validateBookingWindow(
  startDate: Date,
  endDate: Date,
  now: Date = new Date()
): { valid: true } | { valid: false; message: string } {
  if (
    Number.isNaN(startDate.getTime()) ||
    Number.isNaN(endDate.getTime()) ||
    startDate >= endDate
  ) {
    return {
      valid: false,
      message: "Invalid booking date or time range",
    };
  }

  if (startDate <= now) {
    return {
      valid: false,
      message: "Bookings cannot be made for past dates or times",
    };
  }

  const maxAdvanceDate = new Date(now);
  maxAdvanceDate.setDate(
    maxAdvanceDate.getDate() + BOOKING_POLICY.maxAdvanceDays
  );

  if (startDate > maxAdvanceDate) {
    return {
      valid: false,
      message: `Bookings can only be made up to ${BOOKING_POLICY.maxAdvanceDays} days in advance`,
    };
  }

  const durationMinutes =
    (endDate.getTime() - startDate.getTime()) / (1000 * 60);

  if (durationMinutes < BOOKING_POLICY.minDurationMinutes) {
    return {
      valid: false,
      message: `Minimum booking duration is ${BOOKING_POLICY.minDurationMinutes} minutes`,
    };
  }

  if (durationMinutes > BOOKING_POLICY.maxDurationMinutes) {
    return {
      valid: false,
      message: `Maximum booking duration is ${BOOKING_POLICY.maxDurationMinutes} minutes`,
    };
  }

  const startIST = getISTParts(startDate);
  const endIST = getISTParts(endDate);

  const allowedDays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  if (!allowedDays.includes(startIST.weekday)) {
    return {
      valid: false,
      message: "Bookings are allowed only from Monday to Saturday",
    };
  }

  if (
    startIST.year !== endIST.year ||
    startIST.month !== endIST.month ||
    startIST.day !== endIST.day
  ) {
    return {
      valid: false,
      message: "Bookings must start and end on the same day",
    };
  }

  const startMinutes = startIST.hour * 60 + startIST.minute;
  const endMinutes = endIST.hour * 60 + endIST.minute;
  const openingMinutes = BOOKING_POLICY.openingHour * 60;
  const closingMinutes = BOOKING_POLICY.closingHour * 60;

  if (startMinutes < openingMinutes || endMinutes > closingMinutes) {
    return {
      valid: false,
      message: "Booking hours are 9:00 AM to 6:00 PM IST",
    };
  }

  return { valid: true };
}

export function formatBookingDateIST(date: Date): string {
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(date);
}

export function formatBookingTimeIST(date: Date): string {
  return new Intl.DateTimeFormat("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata",
  }).format(date);
}

export function formatBookingTimeRangeIST(startAt: Date, endAt: Date): string {
  return `${formatBookingTimeIST(startAt)} – ${formatBookingTimeIST(endAt)}`;
}
