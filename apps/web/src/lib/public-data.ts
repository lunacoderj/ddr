import {
  filterPublished,
  type CollegeSlug,
  type InstitutionalProfile,
  type PublicCollege,
  type PublicCourse,
  type PublicEvent,
  type PublicFacility,
  type PublicFacultyMember,
  type PublicGalleryItem,
  type PublicNotice,
} from "@ddr/contracts";

/**
 * Single public data access layer for `apps/web`.
 * Phase 2 runs free-first with verified baseline structure only — no fabricated
 * institutional records, affiliations, fees, courses, faculty, or achievements.
 *
 * In Phase 4+, each function switches to fetching from `apps/api` using
 * `PUBLIC_API_BASE_URL` while keeping the exact same return types.
 */

const VERIFIED_COLLEGES: readonly PublicCollege[] = [
  {
    id: "college-paramedical",
    slug: "paramedical",
    name: "DDR Paramedical College",
    shortName: "Paramedical",
    affiliationText: null,
    overview: null,
    establishedYear: null,
    isPublished: true,
  },
  {
    id: "college-nursing",
    slug: "nursing",
    name: "DDR College of Nursing",
    shortName: "Nursing",
    affiliationText: null,
    overview: null,
    establishedYear: null,
    isPublished: true,
  },
  {
    id: "college-physiotherapy",
    slug: "physiotherapy",
    name: "DDR College of Physiotherapy",
    shortName: "Physiotherapy",
    affiliationText: null,
    overview: null,
    establishedYear: null,
    isPublished: true,
  },
];

// Intentionally empty until verified institutional data is supplied by the owner
// and published via the Phase 6 Admin/Principal CMS.
const COURSES_SOURCE: readonly PublicCourse[] = [];
const FACULTY_SOURCE: readonly PublicFacultyMember[] = [];
const FACILITIES_SOURCE: readonly PublicFacility[] = [];
const NOTICES_SOURCE: readonly PublicNotice[] = [];
const EVENTS_SOURCE: readonly PublicEvent[] = [];
const GALLERY_SOURCE: readonly PublicGalleryItem[] = [];

export const INSTITUTIONAL_PROFILE: InstitutionalProfile = {
  groupName: "DDR Group of Institutions",
  tagline: null,
  mission: null,
  vision: null,
  governanceSummary: null,
  approvalsSummary: null,
  contact: {
    addressLines: [],
    mapEmbedUrl: null,
    phoneNumbers: [],
    emails: [],
    officeHours: null,
  },
};

export function getPublicColleges(): PublicCollege[] {
  return filterPublished(VERIFIED_COLLEGES);
}

export function getPublicCollegeBySlug(slug: string): PublicCollege | null {
  return getPublicColleges().find((c) => c.slug === slug) ?? null;
}

export function getPublicCourses(collegeSlug?: CollegeSlug): PublicCourse[] {
  const published = filterPublished(COURSES_SOURCE);
  return collegeSlug ? published.filter((c) => c.collegeSlug === collegeSlug) : published;
}

export function getPublicCourseBySlug(slug: string): PublicCourse | null {
  return getPublicCourses().find((c) => c.slug === slug) ?? null;
}

export function getPublicFaculty(collegeSlug?: CollegeSlug): PublicFacultyMember[] {
  const published = filterPublished(FACULTY_SOURCE);
  return collegeSlug ? published.filter((f) => f.collegeSlug === collegeSlug) : published;
}

export function getPublicFacilities(collegeSlug?: CollegeSlug): PublicFacility[] {
  const published = filterPublished(FACILITIES_SOURCE);
  return collegeSlug
    ? published.filter((f) => f.collegeSlug === collegeSlug || f.collegeSlug === "group")
    : published;
}

export function getPublicNotices(collegeSlug?: CollegeSlug): PublicNotice[] {
  const published = filterPublished(NOTICES_SOURCE);
  return collegeSlug
    ? published.filter((n) => n.collegeSlug === collegeSlug || n.collegeSlug === "group")
    : published;
}

export function getPublicEvents(collegeSlug?: CollegeSlug): PublicEvent[] {
  const published = filterPublished(EVENTS_SOURCE);
  return collegeSlug
    ? published.filter((e) => e.collegeSlug === collegeSlug || e.collegeSlug === "group")
    : published;
}

export function getPublicGallery(collegeSlug?: CollegeSlug): PublicGalleryItem[] {
  const published = filterPublished(GALLERY_SOURCE);
  return collegeSlug
    ? published.filter((g) => g.collegeSlug === collegeSlug || g.collegeSlug === "group")
    : published;
}
