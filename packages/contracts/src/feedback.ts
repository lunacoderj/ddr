import { z } from "zod";
import { CollegeSlugSchema, UserRoleSchema } from "./enums.ts";

/**
 * Phase 6 — Stages 13 & 14: Feedback & Support System + Mandatory First Fee Payment Feedback.
 *
 * Security invariants:
 *   - Only students and faculty may submit support tickets.
 *   - Users can access & reply strictly to their own tickets.
 *   - Only Super Admin can view all tickets, respond as staff, assign priority, or close/reopen.
 *   - Conversation messages and payment experience feedback are append-only.
 *   - Payment success & receipts NEVER depend on feedback submission.
 */

export const FeedbackCategorySchema = z.enum([
  "login_access",
  "attendance",
  "fees_payments",
  "academic_info",
  "faculty_issue",
  "technical_issue",
  "general_feedback",
  "suggestion",
  "other",
]);
export type FeedbackCategory = z.infer<typeof FeedbackCategorySchema>;

export const FEEDBACK_CATEGORY_LABELS: Record<FeedbackCategory, string> = {
  login_access: "Login & Account Access",
  attendance: "Attendance",
  fees_payments: "Fees & Payments",
  academic_info: "Academic Information",
  faculty_issue: "Faculty-Related Issue",
  technical_issue: "Technical Issue",
  general_feedback: "General Feedback",
  suggestion: "Suggestion",
  other: "Other",
};

export const FeedbackStatusSchema = z.enum([
  "open",
  "in_progress",
  "waiting_for_user",
  "resolved",
  "closed",
]);
export type FeedbackStatus = z.infer<typeof FeedbackStatusSchema>;

export const FeedbackPrioritySchema = z.enum(["low", "normal", "high", "urgent"]);
export type FeedbackPriority = z.infer<typeof FeedbackPrioritySchema>;

export const FEEDBACK_MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024; // 5 MB
export const FEEDBACK_ALLOWED_MIME_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "application/pdf",
  "text/plain",
] as const;

export const CreateFeedbackTicketSchema = z.object({
  category: FeedbackCategorySchema,
  subject: z.string().trim().min(4, "Subject must be at least 4 characters.").max(200),
  description: z.string().trim().min(10, "Description must be at least 10 characters.").max(4000),
  priority: FeedbackPrioritySchema.optional(),
});
export type CreateFeedbackTicketInput = z.infer<typeof CreateFeedbackTicketSchema>;

export const CreateFeedbackReplySchema = z.object({
  body: z.string().trim().min(1, "Reply cannot be empty.").max(4000),
});
export type CreateFeedbackReplyInput = z.infer<typeof CreateFeedbackReplySchema>;

export const AdminUpdateFeedbackStatusSchema = z.object({
  status: FeedbackStatusSchema.optional(),
  priority: FeedbackPrioritySchema.optional(),
  reason: z.string().trim().min(3, "Provide a brief audit note.").max(400).optional(),
}).refine((v) => v.status !== undefined || v.priority !== undefined, {
  message: "Provide a status or priority update.",
});
export type AdminUpdateFeedbackStatusInput = z.infer<typeof AdminUpdateFeedbackStatusSchema>;

export const FeedbackListQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  collegeSlug: CollegeSlugSchema.optional(),
  role: z.enum(["student", "attendant", "faculty"]).optional(),
  category: FeedbackCategorySchema.optional(),
  status: FeedbackStatusSchema.optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
export type FeedbackListQuery = z.infer<typeof FeedbackListQuerySchema>;

export const FeedbackAttachmentSummarySchema = z.object({
  id: z.string().uuid(),
  originalFilename: z.string(),
  mimeType: z.string(),
  fileSizeBytes: z.number().int().positive(),
  createdAtIso: z.string(),
});
export type FeedbackAttachmentSummary = z.infer<typeof FeedbackAttachmentSummarySchema>;

export const FeedbackMessageRecordSchema = z.object({
  id: z.string().uuid(),
  senderUserId: z.string().uuid(),
  senderName: z.string().nullable(),
  senderRole: z.union([UserRoleSchema, z.literal("faculty")]),
  body: z.string(),
  createdAtIso: z.string(),
});
export type FeedbackMessageRecord = z.infer<typeof FeedbackMessageRecordSchema>;

export const FeedbackTicketSummarySchema = z.object({
  id: z.string().uuid(),
  ticketNumber: z.string(),
  userId: z.string().uuid(),
  userName: z.string(),
  username: z.string().nullable(),
  userRole: z.union([UserRoleSchema, z.literal("faculty")]),
  collegeSlug: CollegeSlugSchema.nullable(),
  collegeName: z.string().nullable(),
  category: FeedbackCategorySchema,
  subject: z.string(),
  status: FeedbackStatusSchema,
  priority: FeedbackPrioritySchema,
  messagesCount: z.number().int().nonnegative(),
  createdAtIso: z.string(),
  updatedAtIso: z.string(),
});
export type FeedbackTicketSummary = z.infer<typeof FeedbackTicketSummarySchema>;

export const FeedbackTicketDetailSchema = FeedbackTicketSummarySchema.extend({
  description: z.string(),
  resolvedAtIso: z.string().nullable(),
  closedAtIso: z.string().nullable(),
  messages: z.array(FeedbackMessageRecordSchema),
  attachments: z.array(FeedbackAttachmentSummarySchema),
});
export type FeedbackTicketDetail = z.infer<typeof FeedbackTicketDetailSchema>;

export const FeedbackDashboardStatsSchema = z.object({
  total: z.number().int().nonnegative(),
  open: z.number().int().nonnegative(),
  inProgress: z.number().int().nonnegative(),
  waitingForUser: z.number().int().nonnegative(),
  resolved: z.number().int().nonnegative(),
  closed: z.number().int().nonnegative(),
  byCategory: z.array(
    z.object({
      category: FeedbackCategorySchema,
      label: z.string(),
      count: z.number().int().nonnegative(),
    }),
  ),
});
export type FeedbackDashboardStats = z.infer<typeof FeedbackDashboardStatsSchema>;

// ============================================================================
// Stage 14: Mandatory First Successful Fee Payment Feedback
// ============================================================================

export const PaymentFeedbackRequirementSchema = z.object({
  required: z.boolean(),
  alreadySubmitted: z.boolean(),
  pendingPayment: z
    .object({
      paymentId: z.string().uuid(),
      paymentReference: z.string(),
      receiptNumber: z.string().nullable(),
      amountInr: z.string(),
      paidAtIso: z.string().nullable(),
    })
    .nullable(),
  submittedAtIso: z.string().nullable(),
});
export type PaymentFeedbackRequirement = z.infer<typeof PaymentFeedbackRequirementSchema>;

export const SubmitPaymentFeedbackSchema = z.object({
  paymentId: z.string().uuid(),
  rating: z.coerce.number().int().min(1, "Select a rating from 1 to 5.").max(5),
  wasEasy: z.boolean(),
  wasFast: z.boolean(),
  instructionsClear: z.boolean(),
  hadProblems: z.boolean(),
  comments: z.string().trim().max(2000).optional(),
});
export type SubmitPaymentFeedbackInput = z.infer<typeof SubmitPaymentFeedbackSchema>;

export const PaymentFeedbackSummarySchema = z.object({
  totalSubmitted: z.number().int().nonnegative(),
  averageRating: z.number().nullable(),
  easyPct: z.number().nullable(),
  fastPct: z.number().nullable(),
  clearInstructionsPct: z.number().nullable(),
  hadProblemsCount: z.number().int().nonnegative(),
  recent: z.array(
    z.object({
      id: z.string().uuid(),
      collegeSlug: CollegeSlugSchema,
      rating: z.number().int(),
      wasEasy: z.boolean(),
      wasFast: z.boolean(),
      instructionsClear: z.boolean(),
      hadProblems: z.boolean(),
      comments: z.string().nullable(),
      submittedAtIso: z.string(),
    }),
  ),
});
export type PaymentFeedbackSummary = z.infer<typeof PaymentFeedbackSummarySchema>;
