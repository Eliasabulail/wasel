import { test } from "node:test";
import assert from "node:assert/strict";
import { moreSections } from "./more-menu.ts";

const ids = (role) => moreSections(role).flatMap((s) => s.items.map((i) => i.id));

test("platform admin and owner get the full hub", () => {
  for (const role of ["platform_admin", "company_owner"]) {
    assert.deepEqual(ids(role), [
      "companies", "merchants", "staff", "drivers",
      "reports", "cash", "notifications", "settings", "language",
    ]);
  }
});
test("dispatcher/accountant: drivers + money + system, no company management", () => {
  for (const role of ["dispatcher", "accountant"]) {
    assert.deepEqual(ids(role), ["drivers", "reports", "cash", "notifications", "settings", "language"]);
  }
});
test("driver gets a useful More without management or reports", () => {
  assert.deepEqual(ids("driver"), ["cash", "notifications", "settings", "language"]);
});
test("merchant gets merchant tools + notifications + system", () => {
  assert.deepEqual(ids("merchant"), ["merchant", "notifications", "settings", "language"]);
});
test("signed out gets no menu; every href is a real route", () => {
  assert.deepEqual(moreSections(undefined), []);
  for (const role of ["platform_admin", "company_owner", "dispatcher", "accountant", "driver", "merchant"]) {
    for (const s of moreSections(role)) for (const i of s.items) {
      assert.ok(i.href.startsWith("/") || i.href === "#language", `${role} ${i.id} ${i.href}`);
      assert.notEqual(i.href, "/reports", "old stacked reports route must not be a menu target");
    }
  }
});
