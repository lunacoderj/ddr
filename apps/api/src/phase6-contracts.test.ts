import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  BulkImportEntitySchema,
  CommitImportChunkSchema,
  CreateAcademicYearSchema,
  CreateAttendancePolicySchema,
  CreateFeeStructureSchema,
  IMPORT_MAX_CHUNK_ROWS,
  InrDecimalStringSchema,
  PercentageDecimalStringSchema,
  UnitWeightDecimalStringSchema,
  UploadImportChunkSchema,
  UserRoleSchema,
  sanitizeCsvCell,
} from "@ddr/contracts";

describe("Phase 6 shared contracts", () => {
  it("preserves strictly the five approved roles", () => {
    assert.deepEqual(UserRoleSchema.options, [
      "super_admin",
      "principal",
      "accountant",
      "attendant",
      "student",
    ]);
  });

  it("validates exact INR decimal strings and rejects floats or malformed inputs", () => {
    assert.equal(InrDecimalStringSchema.safeParse("0").success, true);
    assert.equal(InrDecimalStringSchema.safeParse("5000").success, true);
    assert.equal(InrDecimalStringSchema.safeParse("12500.50").success, true);
    assert.equal(InrDecimalStringSchema.safeParse("-10.00").success, false);
    assert.equal(InrDecimalStringSchema.safeParse("10.555").success, false);
    assert.equal(InrDecimalStringSchema.safeParse(5000).success, false);
    assert.equal(InrDecimalStringSchema.safeParse("abc").success, false);

    assert.equal(
      CreateFeeStructureSchema.safeParse({
        collegeSlug: "nursing",
        courseId: "11111111-1111-4111-8111-111111111111",
        academicYearId: "22222222-2222-4222-8222-222222222222",
        name: "Annual Tuition",
        totalAmount: "45000.00",
        components: [{ code: "TUI", label: "Tuition Fee", amount: "45000.00", isMandatory: true }],
      }).success,
      true,
    );
  });

  it("validates attendance policy percentages, weights, and academic year date ordering", () => {
    assert.equal(PercentageDecimalStringSchema.safeParse("75.00").success, true);
    assert.equal(PercentageDecimalStringSchema.safeParse("100").success, true);
    assert.equal(PercentageDecimalStringSchema.safeParse("100.01").success, false);
    assert.equal(UnitWeightDecimalStringSchema.safeParse("0.50").success, true);
    assert.equal(UnitWeightDecimalStringSchema.safeParse("1.50").success, false);

    assert.equal(
      CreateAttendancePolicySchema.safeParse({
        collegeSlug: "paramedical",
        academicYearId: "22222222-2222-4222-8222-222222222222",
      }).success,
      true,
    );

    assert.equal(
      CreateAcademicYearSchema.safeParse({
        label: "2026-27",
        startsOn: "2027-06-30",
        endsOn: "2026-07-01",
      }).success,
      false,
    );
  });

  it("enforces bulk import chunk limits and CSV formula-injection neutralization", () => {
    assert.equal(IMPORT_MAX_CHUNK_ROWS, 50);
    assert.equal(BulkImportEntitySchema.options.includes("students"), true);
    assert.equal(CommitImportChunkSchema.safeParse({ offset: 0, limit: 25 }).success, true);
    assert.equal(CommitImportChunkSchema.safeParse({ offset: 0, limit: 51 }).success, false);

    const tooManyRows = Array.from({ length: 51 }, (_, i) => ({
      rowNumber: i + 1,
      rawPayload: { name: `Row ${i + 1}` },
    }));
    assert.equal(UploadImportChunkSchema.safeParse({ rows: tooManyRows }).success, false);

    assert.equal(sanitizeCsvCell("=SUM(A1:A5)"), "'=SUM(A1:A5)");
    assert.equal(sanitizeCsvCell("+cmd|' /C calc'!A0"), "'+cmd|' /C calc'!A0");
    assert.equal(sanitizeCsvCell("-100"), "'-100");
    assert.equal(sanitizeCsvCell("@formula"), "'@formula");
    assert.equal(sanitizeCsvCell('Normal "Text", ok'), '"Normal ""Text"", ok"');
  });
});
