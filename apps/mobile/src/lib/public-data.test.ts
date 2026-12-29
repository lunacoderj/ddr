import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { AdmissionEnquirySchema, filterPublished } from "@ddr/contracts";
import { buildMobileConfig } from "./config.ts";
import { createPublicApi, isSafeExternalUrl, resolveMediaUrl } from "./public-api.ts";
import {
  INSTITUTIONAL_PROFILE,
  getPublicCollegeBySlug,
  getPublicColleges,
  getPublicCourseBySlug,
  getPublicCourses,
  getPublicEvents,
  getPublicFacilities,
  getPublicFaculty,
  getPublicGallery,
  getPublicNotices,
} from "./public-data.ts";

describe("@ddr/mobile public data integrity", () => {
  it("exposes strictly the three constituent colleges with zero fabricated claims", () => {
    const colleges = getPublicColleges();
    assert.deepEqual(
      colleges.map((c) => c.slug),
      ["paramedical", "nursing", "physiotherapy"],
    );
    for (const c of colleges) {
      assert.equal(c.affiliationText, null);
      assert.equal(c.overview, null);
      assert.equal(c.establishedYear, null);
    }
    assert.equal(getPublicCollegeBySlug("unknown"), null);
  });

  it("exposes zero fabricated courses, faculty, facilities, notices, events, gallery, or contacts", () => {
    assert.equal(getPublicCourses().length, 0);
    assert.equal(getPublicCourseBySlug("unknown-course"), null);
    assert.equal(getPublicFaculty().length, 0);
    assert.equal(getPublicFacilities().length, 0);
    assert.equal(getPublicNotices().length, 0);
    assert.equal(getPublicEvents().length, 0);
    assert.equal(getPublicGallery().length, 0);
    assert.equal(INSTITUTIONAL_PROFILE.contact.phoneNumbers.length, 0);
    assert.equal(INSTITUTIONAL_PROFILE.contact.emails.length, 0);
    assert.equal(INSTITUTIONAL_PROFILE.contact.addressLines.length, 0);
  });

  it("filters unpublished records safely", () => {
    assert.equal(
      filterPublished([
        { id: "a", isPublished: true },
        { id: "b", isPublished: false },
      ]).length,
      1,
    );
  });

  it("shares AdmissionEnquirySchema validation including qualification", () => {
    assert.equal(
      AdmissionEnquirySchema.safeParse({
        fullName: "",
        phone: "123",
        collegeSlug: "nursing",
        consentAccepted: false,
      }).success,
      false,
    );
    assert.equal(
      AdmissionEnquirySchema.safeParse({
        fullName: "Applicant Name",
        phone: "+91 9876543210",
        email: "",
        collegeSlug: "paramedical",
        programInterest: "DMLT",
        qualification: "10+2 Science",
        message: "Enquiry test",
        consentAccepted: true,
      }).success,
      true,
    );
  });
});

describe("@ddr/mobile environment config & public API layer", () => {
  it("parses non-secret env config safely and rejects invalid URLs", () => {
    const devCfg = buildMobileConfig({});
    assert.equal(devCfg.appEnv, "development");
    assert.equal(devCfg.apiBaseUrl, null);
    assert.equal(devCfg.isBackendConfigured, false);
    assert.equal(devCfg.isDevelopment, true);
    assert.equal(devCfg.apiTimeoutMs, 8000);

    const invalidUrl = buildMobileConfig({ EXPO_PUBLIC_API_BASE_URL: "ftp://bad.local" });
    assert.equal(invalidUrl.apiBaseUrl, null);

    const validUrl = buildMobileConfig({
      EXPO_PUBLIC_APP_ENV: "production",
      EXPO_PUBLIC_API_BASE_URL: "https://api.example.edu/",
      EXPO_PUBLIC_API_TIMEOUT_MS: "5000",
    });
    assert.equal(validUrl.apiBaseUrl, "https://api.example.edu");
    assert.equal(validUrl.isBackendConfigured, true);
    assert.equal(validUrl.isDevelopment, false);
    assert.equal(validUrl.apiTimeoutMs, 5000);
  });

  it("reports dev-only non-persisted result when backend is unconfigured in dev", async () => {
    const api = createPublicApi(buildMobileConfig({ EXPO_PUBLIC_APP_ENV: "development" }));
    const res = await api.submitAdmissionEnquiry(
      {
        fullName: "Test Applicant",
        phone: "+91 9876543210",
        collegeSlug: "nursing",
        programInterest: "",
        qualification: "12th PCB",
        consentAccepted: true,
      },
      { simulateDelayMs: 0 },
    );
    assert.equal(res.ok, true);
    if (res.ok) {
      assert.equal(res.mode, "dev_only");
      assert.equal(res.persisted, false);
      assert.match(res.referenceId, /^DEV-MOB-/);
      assert.match(res.message, /NOT been permanently saved/);
    }
  });

  it("fails closed in production when backend URL is not configured", async () => {
    const api = createPublicApi(buildMobileConfig({ EXPO_PUBLIC_APP_ENV: "production" }));
    const res = await api.submitAdmissionEnquiry(
      {
        fullName: "Test Applicant",
        phone: "+91 9876543210",
        collegeSlug: "physiotherapy",
        consentAccepted: true,
      },
      { simulateDelayMs: 0 },
    );
    assert.equal(res.ok, false);
  });

  it("resolves safe media URLs and rejects unsafe schemes", () => {
    assert.equal(
      resolveMediaUrl("/api/v1/public/academic/media/academic/test.pdf", "https://api.example.edu/"),
      "https://api.example.edu/api/v1/public/academic/media/academic/test.pdf",
    );
    assert.equal(resolveMediaUrl("https://cdn.example.edu/photo.png", null), "https://cdn.example.edu/photo.png");
    assert.equal(resolveMediaUrl("javascript:alert(1)", "https://api.example.edu"), null);
    assert.equal(resolveMediaUrl("data:text/html,hi", "https://api.example.edu"), null);
    assert.equal(resolveMediaUrl("//evil.example/a.png", "https://api.example.edu"), null);
    assert.equal(isSafeExternalUrl("https://example.edu/file.pdf"), true);
    assert.equal(isSafeExternalUrl("javascript:alert(1)"), false);
    assert.equal(isSafeExternalUrl("/relative/path"), false);
  });

  it("fetches notices, events, faculty, and faculty filters from configured API and propagates errors honestly", async () => {
    const api = createPublicApi(
      buildMobileConfig({
        EXPO_PUBLIC_APP_ENV: "production",
        EXPO_PUBLIC_API_BASE_URL: "https://api.example.edu",
      }),
    );
    const origFetch = globalThis.fetch;
    try {
      globalThis.fetch = (async (url: string | URL | Request) => {
        const u = String(url);
        if (u.includes("/api/v1/public/notices")) {
          return new Response(
            JSON.stringify({
              ok: true,
              requestId: "r1",
              data: [{ id: "n1", collegeSlug: "group", title: "Notice 1", category: "Exam", publishedAtIso: "2026-12-01T00:00:00Z", summary: "Summary", attachmentUrl: null, isPublished: true }],
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        if (u.includes("/api/v1/public/events")) {
          return new Response(
            JSON.stringify({
              ok: true,
              requestId: "r2",
              data: [{ id: "e1", collegeSlug: "nursing", title: "Event 1", kind: "event", eventDateIso: "2026-12-10T00:00:00Z", summary: "Desc", imageUrl: null, isPublished: true }],
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        if (u.includes("/api/v1/public/faculty/filters")) {
          return new Response(
            JSON.stringify({
              ok: true,
              requestId: "r3",
              data: { courses: [{ id: "c1", title: "BSc Nursing", collegeSlug: "nursing" }], academicYears: [], subjects: [] },
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        if (u.includes("/api/v1/public/faculty")) {
          return new Response(
            JSON.stringify({
              ok: true,
              requestId: "r4",
              data: [{ id: "f1", collegeSlug: "nursing", fullName: "Test Faculty", designation: "Lecturer", department: null, qualification: "MSc", gender: "Female", teachingExperienceYears: 4, experienceSummary: null, photoUrl: null, courses: [], academicYears: [], subjects: [], classTeacherSections: [], isPublished: true }],
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        return new Response(
          JSON.stringify({ ok: false, requestId: "r5", error: { code: "DATABASE_UNAVAILABLE", message: "Unavailable" } }),
          { status: 503, headers: { "content-type": "application/json" } },
        );
      }) as typeof fetch;

      const notices = await api.fetchNotices();
      assert.equal(notices.length, 1);
      assert.equal(notices[0]!.category, "Exam");

      const events = await api.fetchEvents({ kind: "event" });
      assert.equal(events.length, 1);
      assert.equal(events[0]!.title, "Event 1");

      const filters = await api.fetchFacultyFilterOptions("nursing");
      assert.equal(filters.courses.length, 1);

      const faculty = await api.fetchFaculty({ collegeSlug: "nursing", courseId: "c1" });
      assert.equal(faculty.length, 1);
      assert.equal(faculty[0]!.teachingExperienceYears, 4);

      // Verify 503 is propagated honestly (never returns fake empty list)
      await assert.rejects(() => api.fetchDynamicColleges());

      // Verify enquiry backend failure is never reported as success
      const enq = await api.submitAdmissionEnquiry({
        fullName: "Test Applicant",
        phone: "+91 9876543210",
        collegeSlug: "nursing",
        consentAccepted: true,
      });
      assert.equal(enq.ok, false);
    } finally {
      globalThis.fetch = origFetch;
    }
  });
});
