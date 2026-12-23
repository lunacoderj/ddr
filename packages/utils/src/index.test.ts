import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatDateIst, formatInrFromPaise, normalizePagination } from "./index.ts";

describe("@ddr/utils", () => {
  it("formats INR paise accurately without decimals when whole rupee", () => {
    const out = formatInrFromPaise(150000);
    assert.ok(out.includes("1,500"));
    assert.ok(!out.includes(".00"));
  });

  it("formats fractional INR paise with 2 decimals", () => {
    const out = formatInrFromPaise(125050);
    assert.ok(out.includes("1,250.50"));
  });

  it("rejects non-integer paise", () => {
    assert.throws(() => formatInrFromPaise(12.34));
  });

  it("normalizes pagination bounds safely", () => {
    assert.deepEqual(normalizePagination(0, 500), { page: 1, limit: 100, offset: 0 });
    assert.deepEqual(normalizePagination(3, 25), { page: 3, limit: 25, offset: 50 });
  });

  it("formats UTC timestamp into IST", () => {
    const formatted = formatDateIst("2026-12-22T15:30:00.000Z");
    assert.ok(formatted.includes("2026"));
    assert.ok(formatted.includes("9:00"));
  });
});
