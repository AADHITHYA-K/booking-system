import { formatDateShortIST, formatTimeIST } from "@/lib/ui-config";

export type ExportableBooking = {
  purpose: string;
  attendees: number;
  startAt: string;
  endAt: string;
  status: string;
  reviewNote?: string | null;
  room?: {
    name?: string | null;
    code?: string | null;
  } | null;
};

function formatStatusLabel(status: string): string {
  switch (status.toUpperCase()) {
    case "APPROVED":
      return "Confirmed";
    case "COMPLETED":
      return "Completed";
    case "CANCELLED":
      return "Cancelled";
    case "REJECTED":
      return "Rejected";
    case "PENDING":
      return "Pending";
    default:
      return status;
  }
}

function escapeCsvCell(raw: string | number | null | undefined): string {
  const str = String(raw ?? "");
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function todayFileStamp(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function exportBookingsToCsv(bookings: ExportableBooking[]) {
  const headers = [
    "S.No",
    "Room",
    "Room Code",
    "Purpose",
    "Date (IST)",
    "Start Time (IST)",
    "End Time (IST)",
    "Attendees",
    "Status",
    "Notes",
  ];

  const rows = bookings.map((b, idx) => [
    idx + 1,
    b.room?.name || "Hall",
    b.room?.code || "",
    b.purpose,
    formatDateShortIST(b.startAt),
    formatTimeIST(b.startAt),
    formatTimeIST(b.endAt),
    b.attendees,
    formatStatusLabel(b.status),
    b.reviewNote || "",
  ]);

  const csvContent = [
    headers.map(escapeCsvCell).join(","),
    ...rows.map((r) => r.map(escapeCsvCell).join(",")),
  ].join("\r\n");

  const blob = new Blob(["\uFEFF" + csvContent], {
    type: "text/csv;charset=utf-8;",
  });
  triggerDownload(blob, `roomflow-bookings-${todayFileStamp()}.csv`);
}

function sanitizePdfText(input: string, maxLen: number): string {
  const normalized = input
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/[\u00b7\u2022]/g, "|")
    .replace(/[^\x20-\x7e]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  const clipped =
    normalized.length > maxLen
      ? `${normalized.slice(0, Math.max(1, maxLen - 3))}...`
      : normalized;

  return clipped
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

export function exportBookingsToPdf(
  bookings: ExportableBooking[],
  filterSummary: string
) {
  const pageWidth = 841.89; // A4 Landscape
  const pageHeight = 595.28;
  const margin = 36;
  const contentWidth = pageWidth - margin * 2;
  const rowsPerPage = 16;

  const totalPages = Math.max(1, Math.ceil(bookings.length / rowsPerPage));
  const generatedLabel = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(new Date());

  const pageStreams: string[] = [];

  for (let pageIdx = 0; pageIdx < totalPages; pageIdx++) {
    const chunk = bookings.slice(
      pageIdx * rowsPerPage,
      (pageIdx + 1) * rowsPerPage
    );
    const ops: string[] = [];

    // Header banner (#263d56 RoomFlow Navy)
    const bannerBottom = pageHeight - margin - 52;
    ops.push("0.149 0.239 0.337 rg");
    ops.push(`${margin} ${bannerBottom} ${contentWidth} 52 re f`);

    ops.push("BT");
    ops.push("/F2 14 Tf 0.984 0.973 0.945 rg");
    ops.push(`1 0 0 1 ${margin + 16} ${pageHeight - margin - 23} Tm`);
    ops.push("(ROOMFLOW - Booking Records) Tj");
    ops.push("ET");

    ops.push("BT");
    ops.push("/F1 9 Tf 0.855 0.882 0.914 rg");
    ops.push(`1 0 0 1 ${margin + 16} ${pageHeight - margin - 39} Tm`);
    ops.push(
      `(${sanitizePdfText(
        `${filterSummary} | ${bookings.length} record${
          bookings.length === 1 ? "" : "s"
        } | Generated ${generatedLabel} IST`,
        115
      )}) Tj`
    );
    ops.push("ET");

    // Table header bar (#ece5d9 RoomFlow Linen Elevated)
    const headerTop = bannerBottom - 16;
    const headerHeight = 24;
    const headerBottom = headerTop - headerHeight;
    ops.push("0.925 0.898 0.851 rg");
    ops.push(`${margin} ${headerBottom} ${contentWidth} ${headerHeight} re f`);

    // Column X offsets
    const colSno = margin + 10;
    const colRoom = margin + 48;
    const colPurpose = margin + 178;
    const colDateTime = margin + 435;
    const colAttendees = margin + 628;
    const colStatus = margin + 694;

    const headerY = headerBottom + 8;
    ops.push("0.149 0.204 0.263 rg");
    const drawText = (
      font: "F1" | "F2",
      size: number,
      x: number,
      y: number,
      text: string,
      color = "0.149 0.204 0.263"
    ) => {
      ops.push(`BT /${font} ${size} Tf ${color} rg 1 0 0 1 ${x} ${y} Tm (${text}) Tj ET`);
    };

    drawText("F2", 9, colSno, headerY, "S.No");
    drawText("F2", 9, colRoom, headerY, "Room");
    drawText("F2", 9, colPurpose, headerY, "Purpose");
    drawText("F2", 9, colDateTime, headerY, "Date & Time (IST)");
    drawText("F2", 9, colAttendees, headerY, "Attendees");
    drawText("F2", 9, colStatus, headerY, "Status");

    // Border under header
    ops.push("0.871 0.835 0.780 RG 0.8 w");
    ops.push(`${margin} ${headerBottom} m ${margin + contentWidth} ${headerBottom} l S`);

    // Data rows
    const rowHeight = 25;
    chunk.forEach((b, idx) => {
      const globalIdx = pageIdx * rowsPerPage + idx + 1;
      const rowBottom = headerBottom - (idx + 1) * rowHeight;
      const textY = rowBottom + 9;

      if (idx % 2 === 1) {
        ops.push("0.984 0.973 0.945 rg");
        ops.push(`${margin} ${rowBottom} ${contentWidth} ${rowHeight} re f`);
      }

      const dateTimeText = `${formatDateShortIST(b.startAt)} | ${formatTimeIST(
        b.startAt
      )} - ${formatTimeIST(b.endAt)}`;

      drawText("F1", 9, colSno, textY, String(globalIdx), "0.384 0.427 0.463");
      drawText("F2", 9, colRoom, textY, sanitizePdfText(b.room?.name || "Hall", 22));
      drawText("F1", 9, colPurpose, textY, sanitizePdfText(b.purpose, 44));
      drawText("F1", 9, colDateTime, textY, sanitizePdfText(dateTimeText, 34), "0.384 0.427 0.463");
      drawText("F1", 9, colAttendees + 14, textY, String(b.attendees));
      drawText("F2", 9, colStatus, textY, sanitizePdfText(formatStatusLabel(b.status), 14));

      ops.push("0.871 0.835 0.780 RG 0.5 w");
      ops.push(`${margin} ${rowBottom} m ${margin + contentWidth} ${rowBottom} l S`);
    });

    // Footer page number
    drawText(
      "F1",
      8.5,
      margin,
      margin - 12,
      "ROOMFLOW Institutional Space & Resource Management",
      "0.384 0.427 0.463"
    );
    drawText(
      "F1",
      8.5,
      pageWidth - margin - 58,
      margin - 12,
      `Page ${pageIdx + 1} of ${totalPages}`,
      "0.384 0.427 0.463"
    );

    pageStreams.push(ops.join("\n"));
  }

  // Assemble PDF 1.4 binary structure
  // 1: Catalog, 2: Pages, 3: Helvetica, 4: Helvetica-Bold, then pairs (Page + Content)
  const objects: string[] = [];
  const pageObjNumbers: number[] = [];

  for (let i = 0; i < pageStreams.length; i++) {
    pageObjNumbers.push(5 + i * 2);
  }

  objects.push("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
  objects.push(
    `2 0 obj\n<< /Type /Pages /Kids [${pageObjNumbers
      .map((n) => `${n} 0 R`)
      .join(" ")}] /Count ${pageObjNumbers.length} >>\nendobj\n`
  );
  objects.push(
    "3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n"
  );
  objects.push(
    "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n"
  );

  for (let i = 0; i < pageStreams.length; i++) {
    const pageObj = 5 + i * 2;
    const contentObj = pageObj + 1;
    const stream = pageStreams[i];
    const streamBytes = new TextEncoder().encode(stream).length;

    objects.push(
      `${pageObj} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentObj} 0 R >>\nendobj\n`
    );
    objects.push(
      `${contentObj} 0 obj\n<< /Length ${streamBytes} >>\nstream\n${stream}\nendstream\nendobj\n`
    );
  }

  const encoder = new TextEncoder();
  const header = "%PDF-1.4\n";
  const parts: string[] = [header];
  const offsets: number[] = [0];
  let byteOffset = encoder.encode(header).length;

  for (const obj of objects) {
    offsets.push(byteOffset);
    parts.push(obj);
    byteOffset += encoder.encode(obj).length;
  }

  const xrefOffset = byteOffset;
  let xref = `xref\n0 ${objects.length + 1}\n`;
  xref += "0000000000 65535 f \n";
  for (let i = 1; i <= objects.length; i++) {
    xref += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }

  const trailer = `trailer\n<< /Size ${
    objects.length + 1
  } /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  parts.push(xref, trailer);

  const blob = new Blob(parts, { type: "application/pdf" });
  triggerDownload(blob, `roomflow-bookings-${todayFileStamp()}.pdf`);
}
