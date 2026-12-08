
import { prisma } from "@/lib/prisma";
import {
  BookingStatus,
  AuditAction,
} from "@/generated/prisma/client";
import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { sendBookingNotification } from "@/lib/notifications";
import { UUID_REGEX } from "@/lib/booking-policy";
import {
  bookingApprovedMessage,
  bookingRejectedMessage,
} from "@/lib/notification-messages";


type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function PATCH(
  request: Request,
  context: RouteContext
) {
  try {
    // Authenticate and authorize the reviewer
    const auth = await requireRole(["SUPERVISOR", "ADMIN"]);

    if (!auth.authorized) {
      return NextResponse.json(
        {
          success: false,
          message: auth.message,
        },
        { status: auth.status }
      );
    }
    const reviewerId = auth.user.id;

    const { id } = await context.params;

    if (!UUID_REGEX.test(id)) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid booking ID format",
        },
        { status: 400 }
      );
    }

let body;

try {
  body = await request.json();
} catch {
  return NextResponse.json(
    {
      success: false,
      message: "Invalid JSON request body",
    },
    { status: 400 }
  );
}

if (!body || typeof body !== "object" || Array.isArray(body)) {
  return NextResponse.json(
    {
      success: false,
      message: "Request body must be a valid JSON object",
    },
    { status: 400 }
  );
}

const { action, reviewNote } = body;
    if (
  reviewNote !== undefined &&
  reviewNote !== null &&
  (typeof reviewNote !== "string" || reviewNote.length > 1000)
) {
  return NextResponse.json(
    {
      success: false,
      message: "Review note must be a string with a maximum of 1000 characters",
    },
    { status: 400 }
  );
}
    if (!action) {
      return NextResponse.json(
        {
          success: false,
          message: "Action is required",
        },
        { status: 400 }
      );
    }

    if (!["APPROVE", "REJECT"].includes(action)) {
      return NextResponse.json(
        {
          success: false,
          message: "Action must be APPROVE or REJECT",
        },
        { status: 400 }
      );
    }

    // Find booking
    const booking = await prisma.booking.findUnique({
      where: { id },
    });

    if (!booking) {
      return NextResponse.json(
        {
          success: false,
          message: "Booking not found",
        },
        { status: 404 }
      );
    }

    // Only pending bookings can be reviewed
    if (booking.status !== BookingStatus.PENDING) {
      return NextResponse.json(
        {
          success: false,
          message: `Booking cannot be reviewed because its status is ${booking.status}`,
        },
        { status: 409 }
      );
    }

    // Prevent approval if another approved booking overlaps
    if (action === "APPROVE") {
      const conflict = await prisma.booking.findFirst({
        where: {
          roomId: booking.roomId,
          id: { not: booking.id },
          status: BookingStatus.APPROVED,
          startAt: { lt: booking.endAt },
          endAt: { gt: booking.startAt },
        },
      });

      if (conflict) {
        return NextResponse.json(
          {
            success: false,
            message: "An approved booking conflicts with this time slot",
          },
          { status: 409 }
        );
      }
    }

    const now = new Date();

    const newStatus =
      action === "APPROVE"
        ? BookingStatus.APPROVED
        : BookingStatus.REJECTED;

    const auditAction =
      action === "APPROVE"
        ? AuditAction.BOOKING_APPROVED
        : AuditAction.BOOKING_REJECTED;

    const normalizedReviewNote =
      typeof reviewNote === "string" ? reviewNote.trim() || null : null;

    // Update booking and create audit log together
const updatedBooking = await prisma.$transaction(async (tx) => {
  // Update only if the booking is still pending
  const result = await tx.booking.updateMany({
    where: {
      id,
      status: BookingStatus.PENDING,
    },
    data: {
      status: newStatus,
      reviewerId,
      reviewNote: normalizedReviewNote,
      approvedAt: action === "APPROVE" ? now : null,
      rejectedAt: action === "REJECT" ? now : null,
    },
  });

  // If another reviewer already processed this booking
  if (result.count === 0) {
    return null;
  }

  const updated = await tx.booking.findUnique({
    where: { id },
    include: {
      room: true,
      requester: {
        select: {
          id: true,
          name: true,
          email: true,
        },
      },
      reviewer: {
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
        },
      },
    },
  });

  if (!updated) {
    return null;
  }

  await tx.auditLog.create({
    data: {
      action: auditAction,
      actorId: reviewerId,
      bookingId: booking.id,
      details: {
        previousStatus: "PENDING",
        newStatus,
        reviewNote: normalizedReviewNote,
      },
    },
  });

  return updated;
});

// Handle concurrent review attempts
if (!updatedBooking) {
  return NextResponse.json(
    {
      success: false,
      message: "This booking has already been reviewed",
    },
    { status: 409 }
  );
}

    const emailDetails = {
      requesterName: updatedBooking.requester.name,
      requesterEmail: updatedBooking.requester.email,
      roomName: updatedBooking.room.name,
      purpose: updatedBooking.purpose,
      attendees: updatedBooking.attendees,
      startAt: updatedBooking.startAt,
      endAt: updatedBooking.endAt,
      bookingId: updatedBooking.id,
    };

    try {
      await sendBookingNotification({
        recipientEmail: updatedBooking.requester.email,
        recipientId: updatedBooking.requester.id,
        bookingId: updatedBooking.id,
        subject:
          action === "APPROVE"
            ? "Room Booking Approved"
            : "Room Booking Rejected",
        message:
          action === "APPROVE"
            ? bookingApprovedMessage(emailDetails, normalizedReviewNote)
            : bookingRejectedMessage(emailDetails, normalizedReviewNote),
      });
    } catch (notificationError) {
      console.error("Review notification failed:", notificationError);
    }

    return NextResponse.json({
      success: true,
      message: `Booking ${action === "APPROVE" ? "approved" : "rejected"} successfully`,
      booking: updatedBooking,
    });
  } catch (error) {
    console.error("Booking review failed:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to review booking",
      },
      { status: 500 }
    );
  }
}
