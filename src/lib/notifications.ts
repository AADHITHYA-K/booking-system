import { prisma } from "@/lib/prisma";

type NotificationParams = {
  recipientEmail: string;
  recipientId?: string | null;
  bookingId?: string | null;
  subject: string;
  message?: string;
};

/**
 * Records an in-app booking notification for the notification bell dropdown.
 */
export async function sendBookingNotification({
  recipientEmail,
  recipientId,
  bookingId,
  subject,
  message,
}: NotificationParams) {
  const now = new Date();
  const notification = await prisma.notification.create({
    data: {
      recipientEmail,
      recipientId: recipientId || null,
      bookingId: bookingId || null,
      subject,
      message: message || subject,
      status: "SENT",
      sentAt: now,
    },
  });

  return {
    success: true,
    notificationId: notification.id,
  };
}
