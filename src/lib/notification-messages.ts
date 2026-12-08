import {
  formatBookingDateIST,
  formatBookingTimeRangeIST,
} from "@/lib/booking-policy";

type BookingNotificationDetails = {
  requesterName?: string | null;
  requesterEmail?: string | null;
  roomName: string;
  purpose: string;
  attendees: number;
  startAt: Date;
  endAt: Date;
  bookingId: string;
};

function formatBookingSummaryLines(details: BookingNotificationDetails): string {
  return [
    `Room: ${details.roomName}`,
    `Purpose: ${details.purpose}`,
    `Attendees: ${details.attendees}`,
    `Date: ${formatBookingDateIST(details.startAt)}`,
    `Time: ${formatBookingTimeRangeIST(details.startAt, details.endAt)}`,
    `Booking ID: ${details.bookingId}`,
  ].join("\n");
}

export function bookingSubmittedMessage(
  details: BookingNotificationDetails
): string {
  const recipient = details.requesterName?.trim() || "Student";
  return [
    `Dear ${recipient},`,
    "",
    "Your room booking request has been submitted successfully and is currently awaiting supervisor approval.",
    "",
    formatBookingSummaryLines(details),
    "",
    "Regards,",
    "Incubation Centre",
  ].join("\n");
}

export function bookingRequestedSupervisorMessage(
  details: BookingNotificationDetails
): string {
  const requesterLabel =
    details.requesterName?.trim() ||
    details.requesterEmail?.trim() ||
    "Requester";

  return [
    "Dear Supervisor,",
    "",
    "A new room booking request has been submitted and requires your review.",
    "",
    `Requester: ${requesterLabel}`,
    formatBookingSummaryLines(details),
    "",
    "Please review the request in the Approval Center.",
    "",
    "Regards,",
    "Incubation Centre",
  ].join("\n");
}

export function bookingApprovedMessage(
  details: BookingNotificationDetails,
  reviewNote?: string | null
): string {
  const recipient = details.requesterName?.trim() || "Student";
  const lines = [
    `Dear ${recipient},`,
    "",
    "Your room booking request has been approved. Please ensure you use the room during your scheduled slot.",
    "",
    formatBookingSummaryLines(details),
  ];

  if (reviewNote?.trim()) {
    lines.push(`Supervisor Note: ${reviewNote.trim()}`);
  }

  lines.push("", "Regards,", "Incubation Centre");
  return lines.join("\n");
}

export function bookingRejectedMessage(
  details: BookingNotificationDetails,
  reviewNote?: string | null
): string {
  const recipient = details.requesterName?.trim() || "Student";
  const lines = [
    `Dear ${recipient},`,
    "",
    "Your room booking request was not approved.",
    "",
    formatBookingSummaryLines(details),
    `Reason: ${reviewNote?.trim() || "No additional review note was provided."}`,
    "",
    "Regards,",
    "Incubation Centre",
  ];

  return lines.join("\n");
}

export function bookingCancelledRequesterMessage(
  details: BookingNotificationDetails,
  cancellationNote?: string | null
): string {
  const recipient = details.requesterName?.trim() || "Student";
  const lines = [
    `Dear ${recipient},`,
    "",
    "Your room booking has been cancelled as requested.",
    "",
    formatBookingSummaryLines(details),
  ];

  if (cancellationNote?.trim()) {
    lines.push(`Cancellation Note: ${cancellationNote.trim()}`);
  }

  lines.push("", "Regards,", "Incubation Centre");
  return lines.join("\n");
}

export function bookingCancelledSupervisorMessage(
  details: BookingNotificationDetails,
  cancellationNote?: string | null
): string {
  const requesterLabel =
    details.requesterName?.trim() ||
    details.requesterEmail?.trim() ||
    "Requester";
  const lines = [
    "Dear Supervisor,",
    "",
    "A room booking has been cancelled by the requester and the time slot is now available.",
    "",
    `Requester: ${requesterLabel}`,
    formatBookingSummaryLines(details),
  ];

  if (cancellationNote?.trim()) {
    lines.push(`Cancellation Note: ${cancellationNote.trim()}`);
  }

  lines.push("", "Regards,", "Incubation Centre");
  return lines.join("\n");
}

export function bookingCompletedMessage(
  details: BookingNotificationDetails
): string {
  const recipient = details.requesterName?.trim() || "Student";
  return [
    `Dear ${recipient},`,
    "",
    "Your room booking has been marked as completed.",
    "",
    formatBookingSummaryLines(details),
    "",
    "Thank you for using the Incubation Centre facilities.",
    "",
    "Regards,",
    "Incubation Centre",
  ].join("\n");
}
