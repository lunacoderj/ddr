import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { AdmissionEnquirySchema, filterPublished } from "@ddr/contracts";
import {
  INSTITUTIONAL_PROFILE,
  getPublicCollegeBySlug,
  getPublicColleges,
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

  it("shares AdmissionEnquirySchema validation with web", () => {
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
        programInterest: "",
        message: "Enquiry test",
        consentAccepted: true,
      }).success,
      true,
    );
  });
});
