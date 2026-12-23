import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { AdmissionEnquirySchema, filterPublished } from "@ddr/contracts";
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

describe("Phase 2 public data integrity", () => {
  it("exposes strictly the three constituent colleges with no fabricated affiliations", () => {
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
    assert.equal(getPublicCollegeBySlug("invalid-college"), null);
  });

  it("exposes no fabricated courses, faculty, facilities, notices, events, gallery, or contact info", () => {
    assert.equal(getPublicCourses().length, 0);
    assert.equal(getPublicCourseBySlug("anything"), null);
    assert.equal(getPublicFaculty().length, 0);
    assert.equal(getPublicFacilities().length, 0);
    assert.equal(getPublicNotices().length, 0);
    assert.equal(getPublicEvents().length, 0);
    assert.equal(getPublicGallery().length, 0);
    assert.equal(INSTITUTIONAL_PROFILE.contact.phoneNumbers.length, 0);
    assert.equal(INSTITUTIONAL_PROFILE.contact.emails.length, 0);
    assert.equal(INSTITUTIONAL_PROFILE.contact.addressLines.length, 0);
  });

  it("filterPublished hides unpublished drafts", () => {
    const rows = [
      { id: "1", isPublished: true, title: "Visible" },
      { id: "2", isPublished: false, title: "Draft" },
    ];
    assert.deepEqual(
      filterPublished(rows).map((r) => r.id),
      ["1"],
    );
  });

  it("validates AdmissionEnquirySchema strictly", () => {
    const invalid = AdmissionEnquirySchema.safeParse({
      fullName: "A",
      phone: "123",
      collegeSlug: "nursing",
      consentAccepted: false,
    });
    assert.equal(invalid.success, false);

    const valid = AdmissionEnquirySchema.safeParse({
      fullName: "Test Applicant",
      phone: "+91 9876543210",
      email: "",
      collegeSlug: "physiotherapy",
      programInterest: "",
      message: "Requesting verified brochure details.",
      consentAccepted: true,
    });
    assert.equal(valid.success, true);
  });
});
