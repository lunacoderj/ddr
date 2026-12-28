import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ADMIN_NAV_ITEMS, findNavItemByPath, isSuperAdminRole } from "./navigation.ts";

describe("apps/admin navigation & Super Admin role guard helpers", () => {
  it("exposes all 14 required navigation items with all 14 modules implemented", () => {
    assert.equal(ADMIN_NAV_ITEMS.length, 14);
    for (const id of [
      "dashboard",
      "academic",
      "students",
      "faculty",
      "principal",
      "accountants",
      "attendants",
      "fees",
      "attendance",
      "import",
      "import-history",
      "administration",
      "audit",
      "feedback",
    ]) {
      const found = ADMIN_NAV_ITEMS.find((item) => item.id === id);
      assert.equal(found?.implemented, true, `${id} should be implemented`);
    }
  });

  it("permits strictly super_admin role and denies all other roles", () => {
    assert.equal(isSuperAdminRole(["super_admin"]), true);
    assert.equal(isSuperAdminRole(["faculty", "super_admin"]), true);
    assert.equal(isSuperAdminRole(["principal"]), false);
    assert.equal(isSuperAdminRole(["attendant"]), false);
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
