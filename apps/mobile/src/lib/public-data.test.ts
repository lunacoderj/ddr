import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { AdmissionEnquirySchema, filterPublished } from "@ddr/contracts";
import { buildMobileConfig } from "./config.ts";
import { createPublicApi } from "./public-api.ts";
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
});
