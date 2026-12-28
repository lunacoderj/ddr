import { createApiClient } from "@ddr/api-client";
import type {
  PublicDynamicCollegeDetail,
  PublicDynamicCollegeSummary,
  PublicDynamicCourseDetail,
  PublicDynamicCourseSummary,
} from "@ddr/contracts";

function getApiBaseUrl(): string | null {
  const raw =
    process.env.PUBLIC_API_BASE_URL?.trim() ||
    process.env.NEXT_PUBLIC_API_BASE_URL?.trim() ||
    "";
  return raw.length > 0 ? raw.replace(/\/+$/, "") : null;
}

export function resolvePublicMediaUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  if (url.startsWith("http://") || url.startsWith("https://")) return url;
  const base = getApiBaseUrl();
  if (!base) return url;
  return `${base}${url.startsWith("/") ? "" : "/"}${url}`;
}

function getClient() {
  const baseUrl = getApiBaseUrl();
  if (!baseUrl) return null;
  return createApiClient({ baseUrl });
}

export async function fetchDynamicPublicColleges(): Promise<PublicDynamicCollegeSummary[] | null> {
  const client = getClient();
  if (!client) return null;
  try {
    const res = await client.listPublicDynamicColleges();
    return res.data;
  } catch {
    return null;
  }
}

export async function fetchDynamicPublicCollegeDetail(
  slug: string,
): Promise<PublicDynamicCollegeDetail | null> {
  const client = getClient();
  if (!client) return null;
  try {
    const res = await client.getPublicDynamicCollegeDetail(slug);
    return res.data;
  } catch {
    return null;
  }
}

export async function fetchDynamicPublicCourses(
  collegeSlug?: string,
): Promise<PublicDynamicCourseSummary[] | null> {
  const client = getClient();
  if (!client) return null;
  try {
    const res = await client.listPublicDynamicCourses(collegeSlug);
    return res.data;
  } catch {
    return null;
  }
}

export async function fetchDynamicPublicCourseDetail(
  slug: string,
): Promise<PublicDynamicCourseDetail | null> {
  const client = getClient();
  if (!client) return null;
  try {
    const res = await client.getPublicDynamicCourseDetail(slug);
    return res.data;
  } catch {
    return null;
  }
}
