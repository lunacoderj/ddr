import { z } from "zod";
import { CollegeSlugSchema, type CollegeSlug } from "./enums.ts";

/**
 * Shared public-site contracts (no private student/faculty fields allowed).
 * Every public record supports explicit publication gating so unpublished
 * drafts can never leak onto the public website.
 */
export interface PublishableRecord {
  id: string;
  isPublished: boolean;
}

export function filterPublished<T extends PublishableRecord>(items: readonly T[]): T[] {
  return items.filter((item) => item.isPublished === true);
}

export interface PublicCollege extends PublishableRecord {
  slug: CollegeSlug;
  name: string;
  shortName: string;
  /** Verified affiliation/approval text; null until supplied by the owner. */
  affiliationText: string | null;
  overview: string | null;
  establishedYear: number | null;
  isPublished: true;
}

export interface PublicCourse extends PublishableRecord {
  slug: string;
  collegeSlug: CollegeSlug;
  title: string;
  level: string | null;
  durationText: string | null;
  intakeText: string | null;
  eligibilityText: string | null;
  summary: string | null;
  syllabusHighlights: string[];
}

export interface PublicFacultyMember extends PublishableRecord {
  collegeSlug: CollegeSlug;
  fullName: string;
  designation: string;
  department: string | null;
  qualification: string | null;
  gender: string | null;
  teachingExperienceYears: number | null;
  experienceSummary: string | null;
  photoUrl: string | null;
  courses: Array<{ id: string; title: string }>;
  academicYears: Array<{ id: string; label: string }>;
  subjects: Array<{ id: string; title: string; code: string }>;
  classTeacherSections: Array<{ className: string; sectionLabel: string }>;
}

export interface PublicFacility extends PublishableRecord {
  collegeSlug: CollegeSlug | "group";
  title: string;
  category: string;
  description: string | null;
  imageUrl: string | null;
}

export interface PublicNotice extends PublishableRecord {
  collegeSlug: CollegeSlug | "group";
  title: string;
  category: string;
  publishedAtIso: string;
  summary: string;
  attachmentUrl: string | null;
}

export interface PublicEvent extends PublishableRecord {
  collegeSlug: CollegeSlug | "group";
  title: string;
  kind: "event" | "achievement";
  eventDateIso: string | null;
  summary: string;
  imageUrl: string | null;
}

export interface PublicGalleryItem extends PublishableRecord {
  collegeSlug: CollegeSlug | "group";
  title: string;
  altText: string;
  imageUrl: string;
  capturedDateIso: string | null;
}

export interface PublicContactInfo {
  addressLines: string[];
  mapEmbedUrl: string | null;
  phoneNumbers: string[];
  emails: string[];
  officeHours: string | null;
}

export interface InstitutionalProfile {
  groupName: string;
  tagline: string | null;
  mission: string | null;
  vision: string | null;
  governanceSummary: string | null;
  approvalsSummary: string | null;
  contact: PublicContactInfo;
}

export const AdmissionEnquirySchema = z.object({
  fullName: z.string().trim().min(2, "Please enter your full name.").max(120),
  phone: z
    .string()
    .trim()
    .regex(/^[+\d\s-]{10,16}$/, "Please enter a valid phone number (10–16 characters)."),
  email: z
    .string()
    .trim()
    .email("Please enter a valid email address.")
    .max(160)
    .optional()
    .or(z.literal("")),
  collegeSlug: CollegeSlugSchema,
  programInterest: z.string().trim().max(120).optional().or(z.literal("")),
  qualification: z.string().trim().max(120).optional().or(z.literal("")),
  message: z.string().trim().max(1000).optional().or(z.literal("")),
  consentAccepted: z.literal(true, {
    errorMap: () => ({
      message: "Please confirm permission to be contacted about this enquiry.",
    }),
  }),
});

export type AdmissionEnquiryInput = z.infer<typeof AdmissionEnquirySchema>;
