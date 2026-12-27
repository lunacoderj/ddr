import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ADMIN_NAV_ITEMS, findNavItemByPath, isSuperAdminRole } from "./navigation.ts";

describe("apps/admin navigation & Super Admin role guard helpers", () => {
  it("exposes all 12 required navigation items with first 10 modules implemented in Stage 8", () => {
    assert.equal(ADMIN_NAV_ITEMS.length, 12);
    for (const id of [
      "dashboard",
      "academic",
      "students",
      "faculty",
      "principal",
      "accountants",
      "fees",
      "attendance",
      "import",
      "import-history",
    ]) {
      const found = ADMIN_NAV_ITEMS.find((item) => item.id === id);
      assert.equal(found?.implemented, true, `${id} should be implemented`);
    }
    const upcoming = ADMIN_NAV_ITEMS.slice(10);
    assert.ok(upcoming.every((item) => item.implemented === false && Boolean(item.plannedStage)));
  });

  it("permits strictly super_admin role and denies all other roles", () => {
    assert.equal(isSuperAdminRole(["super_admin"]), true);
    assert.equal(isSuperAdminRole(["faculty", "super_admin"]), true);
    assert.equal(isSuperAdminRole(["principal"]), false);
    assert.equal(isSuperAdminRole(["faculty"]), false);
    assert.equal(isSuperAdminRole(["student"]), false);
    assert.equal(isSuperAdminRole(["accountant"]), false);
    assert.equal(isSuperAdminRole([]), false);
    assert.equal(isSuperAdminRole(undefined), false);
  });

  it("resolves navigation items by pathname", () => {
    assert.equal(findNavItemByPath("/")?.id, "dashboard");
    assert.equal(findNavItemByPath("/academic")?.id, "academic");
    assert.equal(findNavItemByPath("/audit-history")?.id, "audit");
    assert.equal(findNavItemByPath("/unknown"), undefined);
  });
});
