import { test } from "node:test";
import assert from "node:assert/strict";
import {
  cashHeldText, dateText, minorInputText, minorToMajor, moneyText,
  parseMajorToMinor, rateText,
} from "../models/format.ts";
import { mapDriverRow } from "./drivers.adapter.ts";
import { mapHandover, mapSettlement } from "./cash.adapter.ts";
import { mapReports } from "./reports.adapter.ts";
import { mapTrack } from "./tracking.adapter.ts";

test("money: JOD uses 3 minor decimals, ILS/USD use 2", () => {
  assert.equal(parseMajorToMinor("1.234", "JOD"), 1234);
  assert.equal(parseMajorToMinor("1.23", "ILS"), 123);
  assert.equal(parseMajorToMinor("", "USD"), 0);
  assert.equal(minorToMajor(1234, "JOD"), 1.234);
  assert.equal(minorToMajor(123, "ILS"), 1.23);
  assert.equal(minorInputText(8500, "ILS"), "85");
  assert.equal(minorInputText(1234, "JOD"), "1.234");
  assert.equal(moneyText(12345, "JOD", "en"), "د.أ 12.345");
  assert.equal(moneyText(8500, "ILS", "en"), "₪ 85");
});

test("cashHeld: empty or missing cash renders the zero fallback", () => {
  assert.equal(cashHeldText({}, "en"), "₪ 0");
  assert.equal(cashHeldText(undefined, "en"), "₪ 0");
  assert.equal(cashHeldText(null, "en"), "₪ 0");
  assert.equal(cashHeldText({ ILS: 8500, JOD: 1234 }, "en"), "₪ 85 · د.أ 1.234");
});

test("driver mapper: null successRate and missing cashHeld are normalized", () => {
  const d = mapDriverRow({ id: "d1", name: "Ahmad", successRate: null, cashHeld: null });
  assert.equal(d.successRate, 100);
  assert.deepEqual(d.cashHeld, {});
  assert.equal(d.active, true);
  assert.equal(d.lastActivityAt, null);
  const d2 = mapDriverRow({ id: "d2", name: "Sara", successRate: 75, cashHeld: { JOD: 500 }, active: false });
  assert.equal(d2.successRate, 75);
  assert.deepEqual(d2.cashHeld, { JOD: 500 });
  assert.equal(d2.active, false);
  assert.equal(rateText(d.successRate), "100%");
  assert.equal(rateText(null), "100%");
});

test("handover/settlement mappers keep minor units and default arrays", () => {
  const h = mapHandover({ id: "h1", currency: "JOD", expectedMinor: 1234 });
  assert.equal(h.expectedMinor, 1234);
  assert.equal(h.receivedMinor, undefined);
  const s = mapSettlement({ id: "s1", currency: "ILS", codMinor: 10000, feesMinor: 1500, netMinor: 8500 });
  assert.deepEqual(s.shipmentIds, []);
  assert.equal(s.netMinor, 8500);
});

test("reports mapper: null successRate normalized, cashHeld defaulted", () => {
  const r = mapReports({ successRate: null, drivers: [{ id: "d1", name: "A", cashHeld: null }] });
  assert.equal(r.successRate, 100);
  assert.deepEqual(r.drivers[0].cashHeld, {});
  assert.deepEqual(r.failureReasons, {});
  assert.deepEqual(r.codAgeing, []);
});

test("track mapper: events default to empty list", () => {
  const tr = mapTrack({ trackingNumber: "TRK-1", status: "created", codMinor: 0, currency: "ILS" });
  assert.deepEqual(tr.events, []);
});

test("date formatting matches the previous inline locale calls", () => {
  const iso = "2026-12-25T10:30:00.000Z";
  assert.equal(dateText(iso, "en"), new Date(iso).toLocaleDateString("en-GB"));
});

test("audit: invalid money text never becomes NaN minor units", () => {
  assert.equal(parseMajorToMinor("abc", "ILS"), 0);
  assert.equal(parseMajorToMinor("1,5", "JOD"), 0);
  assert.equal(cashHeldText({ EUR: 500, ILS: 8500 }, "en"), "₪ 85");
});
