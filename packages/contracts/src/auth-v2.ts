import { z } from "zod";
import { IndianPhoneSchema, OtpCodeSchema } from "./auth.ts";
import { AccountStatusSchema, CollegeSlugSchema, UserRoleSchema } from "./enums.ts";

/**
 * Phase 6 — Stages 11 & 12: Updated Firebase Authentication & Role-Specific Provisioning contracts.
 *
 * Strictly preserves:
 *   - Exact 5 approved roles: super_admin, principal, faculty, student, accountant
 *   - Immutable usernames (lowercase letters, digits, ., _, -; 3-64 chars)
 *   - NO Google sign-in, NO mobile SMS OTP, NO public self-registration
 *   - Accountant: username + password + college + device-bound workstation (NO email, NO fake email!)
 *   - Student/Faculty: username + one-time activation credential -> email OTP -> permanent password
 *   - Principal: Super Admin provisions username + verified email + initial password
 *   - Super Admin: Owner bootstraps directly in Firebase; trusted server links DB super_admin role
 */

export const ImmutableUsernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(
    /^[a-z0-9][a-z0-9._-]{2,63}$/,
    "Username must be 3–64 characters using lowercase letters, digits, '.', '_', or '-'.",
  );

export const StrongPasswordSchema = z
  .string()
  .min(10, "Password must be at least 10 characters long.")
  .max(128, "Password must not exceed 128 characters.")
  .refine((v) => /[A-Za-z]/.test(v) && /\d/.test(v), {
    message: "Password must include both letters and at least one number.",
  });

export const AuthProviderKindSchema = z.enum([
  "legacy_otp",
  "firebase_email",
  "firebase_custom",
  "accountant_local",
]);
export type AuthProviderKind = z.infer<typeof AuthProviderKindSchema>;

export const ActivationStatusSchema = z.enum([
  "pending_activation",
  "email_verified",
  "active",
  "password_reset_required",
]);
export type ActivationStatus = z.infer<typeof ActivationStatusSchema>;

// ============================================================================
// Login (Username OR Verified Email + Password)
// ============================================================================

export const PasswordLoginSchema = z.object({
  /** Immutable username OR verified email address (never accepts mobile OTP). */
  identifier: z.string().trim().min(3, "Enter your username or verified email.").max(160),
  password: z.string().min(1, "Enter your password.").max(128),
  /** Optional accountant device-bound server token (legacy/enrolled fallback). */
  workstationToken: z.string().trim().min(16).max(256).optional(),
  /** Optional ECDSA P-256 device-key signature verification (accountants). */
  workstationCredentialId: z.string().trim().min(8).max(256).optional(),
  workstationChallenge: z.string().trim().min(16).max(256).optional(),
  workstationSignature: z.string().trim().min(16).max(512).optional(),
  deviceFingerprint: z.string().trim().max(128).optional(),
  deviceLabel: z.string().trim().max(120).optional(),
  platform: z.enum(["web", "android", "ios", "api"]).optional(),
});
export type PasswordLoginInput = z.infer<typeof PasswordLoginSchema>;

// ============================================================================
// First-Time Activation (Student & Faculty ONLY)
// ============================================================================

export const ActivationStartSchema = z.object({
  username: ImmutableUsernameSchema,
  activationCredential: z.string().trim().min(8, "Enter the one-time activation credential.").max(128),
  email: z.string().trim().toLowerCase().email("Enter a valid active email address.").max(160),
});
export type ActivationStartInput = z.infer<typeof ActivationStartSchema>;

export const ActivationStartResponseSchema = z.object({
  emailChallengeId: z.string().uuid(),
  activationSessionToken: z.string(),
  expiresAtIso: z.string(),
  resendAvailableAtIso: z.string(),
  emailProvider: z.enum(["console", "resend", "smtp"]),
  message: z.string(),
  /** Populated ONLY by isolated local console dev adapter outside production. */
  devPreviewCode: z.string().optional(),
});
export type ActivationStartResponse = z.infer<typeof ActivationStartResponseSchema>;

export const ActivationVerifyEmailSchema = z.object({
  emailChallengeId: z.string().uuid(),
  activationSessionToken: z.string().trim().min(16).max(256),
  code: OtpCodeSchema,
});
export type ActivationVerifyEmailInput = z.infer<typeof ActivationVerifyEmailSchema>;

export const ActivationCompleteSchema = z.object({
  activationSessionToken: z.string().trim().min(16).max(256),
  password: StrongPasswordSchema,
  confirmPassword: z.string(),
}).refine((v) => v.password === v.confirmPassword, {
  message: "Passwords do not match.",
  path: ["confirmPassword"],
});
export type ActivationCompleteInput = z.infer<typeof ActivationCompleteSchema>;

// ============================================================================
// Forgot Password / Email OTP Recovery (Student, Faculty, Principal)
// ============================================================================

export const PasswordResetRequestSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter your verified email address.").max(160),
});
export type PasswordResetRequestInput = z.infer<typeof PasswordResetRequestSchema>;

export const PasswordResetConfirmSchema = z.object({
  emailChallengeId: z.string().uuid(),
  code: OtpCodeSchema,
  newPassword: StrongPasswordSchema,
  confirmPassword: z.string(),
}).refine((v) => v.newPassword === v.confirmPassword, {
  message: "Passwords do not match.",
  path: ["confirmPassword"],
});
export type PasswordResetConfirmInput = z.infer<typeof PasswordResetConfirmSchema>;

// ============================================================================
// Accountant Cryptographic Workstation Binding & Password Change
// ============================================================================

export const RegisterAccountantDeviceKeySchema = z.object({
  label: z.string().trim().min(2, "Enter a workstation label.").max(120),
  /** Base64-encoded SPKI ECDSA P-256 public key generated inside device WebCrypto. */
  publicKeySpki: z.string().trim().min(40).max(2048),
  keyAlgorithm: z.literal("ECDSA_P256_SHA256").default("ECDSA_P256_SHA256"),
  credentialId: z.string().trim().min(8).max(256),
  attestationKind: z.enum(["ecdsa_p256_key", "webauthn_passkey"]).default("ecdsa_p256_key"),
});
export type RegisterAccountantDeviceKeyInput = z.infer<typeof RegisterAccountantDeviceKeySchema>;

export const AccountantChangePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: StrongPasswordSchema,
  confirmPassword: z.string(),
}).refine((v) => v.newPassword === v.confirmPassword, {
  message: "Passwords do not match.",
  path: ["confirmPassword"],
});
export type AccountantChangePasswordInput = z.infer<typeof AccountantChangePasswordSchema>;

// ============================================================================
// Role-Specific Super Admin Provisioning (NO hardcoded creds, NO public signup)
// ============================================================================

export const ProvisionStudentV2Schema = z.object({
  username: ImmutableUsernameSchema,
  fullName: z.string().trim().min(2).max(160),
  phone: IndianPhoneSchema,
  collegeSlug: CollegeSlugSchema,
  courseId: z.string().uuid(),
  academicYearId: z.string().uuid(),
  semesterId: z.string().uuid().nullable().optional(),
  classId: z.string().uuid(),
  sectionId: z.string().uuid(),
  admissionNumber: z.string().trim().min(2).max(48),
  rollNumber: z.string().trim().max(32).nullable().optional(),
  admittedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  activationExpiryHours: z.coerce.number().int().min(1).max(720).default(72),
});
export type ProvisionStudentV2Input = z.infer<typeof ProvisionStudentV2Schema>;

export const ProvisionFacultyV2Schema = z.object({
  username: ImmutableUsernameSchema,
  fullName: z.string().trim().min(2).max(160),
  phone: IndianPhoneSchema,
  collegeSlug: CollegeSlugSchema,
  departmentId: z.string().uuid().nullable().optional(),
  employeeCode: z.string().trim().min(2).max(40),
  designation: z.string().trim().min(2).max(120),
  activationExpiryHours: z.coerce.number().int().min(1).max(720).default(72),
});
export type ProvisionFacultyV2Input = z.infer<typeof ProvisionFacultyV2Schema>;

export const ProvisionPrincipalV2Schema = z.object({
  username: ImmutableUsernameSchema,
  fullName: z.string().trim().min(2).max(160),
  email: z.string().trim().toLowerCase().email().max(160),
  initialPassword: StrongPasswordSchema,
  replaceExisting: z.boolean().default(false),
  reason: z.string().trim().max(500).optional(),
});
export type ProvisionPrincipalV2Input = z.infer<typeof ProvisionPrincipalV2Schema>;

export const ProvisionAccountantV2Schema = z.object({
  username: ImmutableUsernameSchema,
  fullName: z.string().trim().min(2).max(160),
  collegeSlug: CollegeSlugSchema,
  initialPassword: StrongPasswordSchema,
  isTemporaryPassword: z.boolean().default(true),
  replaceExisting: z.boolean().default(false),
  reason: z.string().trim().max(500).optional(),
});
export type ProvisionAccountantV2Input = z.infer<typeof ProvisionAccountantV2Schema>;

export const ResetAccountantPasswordSchema = z.object({
  newPassword: StrongPasswordSchema,
  isTemporaryPassword: z.boolean().default(true),
  reason: z.string().trim().min(3, "Provide a reset reason.").max(400),
});
export type ResetAccountantPasswordInput = z.infer<typeof ResetAccountantPasswordSchema>;

export const AuthV2ProvisionResultSchema = z.object({
  userId: z.string().uuid(),
  username: z.string(),
  role: UserRoleSchema,
  accountStatus: AccountStatusSchema,
  activationStatus: ActivationStatusSchema,
  /** Shown ONCE after provisioning — never stored in plaintext or redisplayed! */
  oneTimeActivationCredential: z.string().optional(),
  activationExpiresAtIso: z.string().optional(),
  emailVerified: z.boolean().optional(),
  collegeSlug: CollegeSlugSchema.nullable().optional(),
  mustChangePassword: z.boolean().optional(),
  message: z.string(),
});
export type AuthV2ProvisionResult = z.infer<typeof AuthV2ProvisionResultSchema>;

export const SuperAdminBootstrapStatusSchema = z.object({
  configured: z.boolean(),
  protectedSuperAdminCount: z.number().int().nonnegative(),
  firebaseAuthMode: z.string(),
  googleSignInEnabled: z.literal(false),
  publicRegistrationEnabled: z.literal(false),
  mobileSmsOtpDeprecated: z.literal(true),
});
export type SuperAdminBootstrapStatus = z.infer<typeof SuperAdminBootstrapStatusSchema>;
