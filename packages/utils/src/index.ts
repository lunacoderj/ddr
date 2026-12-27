/**
 * Formats integer paise to Indian Rupee string (e.g., 125050 -> "₹1,250.50").
 * All monetary amounts are stored as integer paise to avoid floating-point errors.
 */
export function formatInrFromPaise(paise: number): string {
  if (!Number.isSafeInteger(paise)) {
    throw new Error("Amount in paise must be a safe integer.");
  }
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: paise % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(paise / 100);
}

/**
 * Formats a UTC Date/ISO string for display in India Standard Time (Asia/Kolkata).
 */
export function formatDateIst(input: Date | string): string {
  const date = typeof input === "string" ? new Date(input) : input;
  if (Number.isNaN(date.getTime())) {
    throw new Error("Invalid date input.");
  }
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(date);
}

/**
 * Normalizes offset pagination safely for API queries.
 */
export function normalizePagination(page?: number, limit?: number): {
  page: number;
  limit: number;
  offset: number;
} {
  const safePage = Number.isFinite(page) && (page as number) >= 1 ? Math.floor(page as number) : 1;
  const rawLimit = Number.isFinite(limit) && (limit as number) >= 1 ? Math.floor(limit as number) : 20;
  const safeLimit = Math.min(rawLimit, 100);
  return {
    page: safePage,
    limit: safeLimit,
    offset: (safePage - 1) * safeLimit,
  };
}

export * from "./import-parser.ts";
