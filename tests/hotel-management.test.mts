import { test } from "node:test";
import assert from "node:assert/strict";
import {
  report,
  balances,
  shiftDay,
} from "../lib/operations/hotel-management.ts";
const today = "2026-12-31";
const row = {
  id: "a",
  slot: 1,
  channel: "Direct",
  arrival: "2026-12-30",
  departure: "2027-01-02",
  total: 18000,
  paid: 9000,
  status: "in_house",
};
test("split room nights at midnight Manila and exclude check-out", () => {
  const past = report([row], shiftDay(today, -7), 7, false),
    next = report([row], today, 7, true);
  assert.equal(past.nights, 1);
  assert.equal(next.nights, 2);
  assert.equal(next.adr, 600000);
  assert.equal(next.revpar, 1200000 / 175);
  assert.equal(next.occupancy, 2 / 175);
  assert.equal(next.days[2].garden, 0);
});
test("holds and cancellations never count, unarrived reservations never become stays", () => {
  const rows = ["hold", "cancelled", "confirmed"].map((status) => ({
    ...row,
    status,
  }));
  assert.equal(report(rows, today, 7, false).adr, null);
  assert.equal(report(rows, today, 7, true).nights, 2);
});
test("centavos and channel totals reconcile across windows", () => {
  const a = { ...row, total: 100 },
    b = { ...row, channel: "Agoda", slot: 12 };
  const x = report([a, b], today, 7, true);
  assert.equal(report([a, b], row.arrival, 1, false).value + x.value, 1810000);
  assert.equal(
    x.sources.reduce((s, c) => s + c.value, 0),
    x.value,
  );
  assert.equal(x.days[0].ocean, 1);
});
test("outstanding amounts counted once, limited to open stays and arrivals in window", () => {
  const rows = [
    row,
    { ...row, status: "hold" },
    { ...row, paid: 18000 },
    { ...row, status: "confirmed", arrival: today },
    { ...row, status: "confirmed", arrival: shiftDay(today, 7) },
  ];
  assert.equal(
    balances(rows, today, 7).reduce((s, r) => s + r.due, 0),
    1800000,
  );
});
