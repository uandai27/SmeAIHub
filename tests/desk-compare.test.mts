import { test } from "node:test";
import assert from "node:assert/strict";
import {
  compare,
  sheet,
  doors,
  headings,
} from "../lib/operations/apsaras-reconcile.ts";
const r = {
  slot: 1,
  arrival: "2026-12-15",
  departure: "2026-12-17",
  total: 12000,
  paid: 6000,
  status: "confirmed",
};
const run = (s: string) => compare(s, [r], r.arrival, "2026-12-21");
const data = sheet([r], r.arrival);
test("24 distinct provisional doors, no assumed final door", () => {
  assert.equal(new Set(doors.filter(Boolean)).size, 24);
  assert.equal(doors.length, 25);
  assert.equal(sheet([{ ...r, slot: 25 }], r.arrival), headings);
});
test("Excel round trip and duplicate", () => {
  assert.deepEqual(
    run(data + "\n" + data.split("\n")[1]).map((x) => x.message),
    ["Matched", "Overlaps another Excel row"],
  );
});
test("amounts and overlapping dates", () => {
  assert.equal(run(data.replace("6000", "3500"))[0].delta, 2500);
  assert.equal(run(data.replace("-17", "-16"))[0].message, "Conflicting dates");
  assert.equal(
    run(data.replace("-15", "-17").replace("-17\t12000", "-18\t12000"))[0]
      .message,
    "No desk entry",
  );
});
test("reject invalid dates and overpayment", () => {
  assert.equal(run(data.replace("-15", "-32"))[0].message, "Invalid dates");
  assert.equal(
    run(data.replace("6000", "13000"))[0].message,
    "Check payment or total",
  );
});
