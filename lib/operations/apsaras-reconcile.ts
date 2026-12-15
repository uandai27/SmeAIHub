// Provisional order from the hotel's August grid. The last visible row is cropped.
// Room 38 is independently identified by the hotel's written inventory.
export const doors = [
  7,
  9,
  11,
  13,
  15,
  8,
  10,
  12,
  14,
  16,
  18,
  29,
  31,
  33,
  35,
  17,
  19,
  21,
  23,
  25,
  30,
  32,
  34,
  38,
  null,
] as const;
export type Entry = {
  slot: number;
  arrival: string;
  departure: string;
  total: number;
  paid: number;
  status: string;
};
export const headings = "Room\tArrival\tDeparture\tTotal\tPaid";
export function sheet(rows: Entry[], from: string) {
  return [
    headings,
    ...rows
      .filter(
        (x) =>
          x.status !== "cancelled" && x.departure > from && doors[x.slot - 1],
      )
      .map((x) =>
        [doors[x.slot - 1], x.arrival, x.departure, x.total, x.paid].join("\t"),
      ),
  ].join("\n");
}
const isDay = (s: string) =>
  /^20\d\d-\d\d-\d\d$/.test(s) &&
  Number.isFinite(Date.parse(s)) &&
  new Date(s).toISOString().startsWith(s);
const cents = (s: string) =>
  /^\d{1,10}(\.\d{1,2})?$/.test(s) ? Math.round(Number(s) * 100) : NaN;
export function compare(
  text: string,
  rows: Entry[],
  from: string,
  last: string,
) {
  const lines = text
    .replace(/^\uFEFF/, "")
    .replace(/\r/g, "")
    .trimEnd()
    .split("\n");
  if (lines.length > 501 || lines[0] !== headings || lines.length < 2)
    throw Error(
      "Paste the five headings and 1–500 tab-separated rows. Use the sample for the format.",
    );
  const valid: Entry[] = [];
  return lines.slice(1).map((line, i) => {
    const values = line.split("\t").map((s) => s.trim());
    const [room, a, b, t, p] = values;
    const slot = doors.findIndex((n) => n !== null && String(n) === room) + 1;
    const result = (message: string, delta: number | null = null) => ({
      line: i + 2,
      room: slot ? room : "—",
      message,
      delta,
    });
    if (values.length !== 5 || !slot)
      return result("Check columns or unmapped room");
    if (!isDay(a) || !isDay(b) || a >= b) return result("Invalid dates");
    if (a > last || b <= from) return result("Outside selected week");
    const total = cents(t),
      paid = cents(p);
    if (!(total > 0 && paid >= 0 && paid <= total))
      return result("Check payment or total");
    const overlaps = (x: Entry) =>
      x.slot === slot &&
      x.arrival < b &&
      a < x.departure &&
      x.status !== "cancelled";
    const repeated = valid.some(overlaps);
    valid.push({
      slot,
      arrival: a,
      departure: b,
      total,
      paid,
      status: "active",
    });
    if (repeated) return result("Overlaps another Excel row");
    const hits = rows.filter(overlaps);
    const hit = hits.find((x) => x.arrival === a && x.departure === b);
    if (!hit)
      return result(hits.length ? "Conflicting dates" : "No desk entry");
    const diff =
      total - paid - Math.round(hit.total * 100) + Math.round(hit.paid * 100);
    return result(
      total === Math.round(hit.total * 100) &&
        paid === Math.round(hit.paid * 100)
        ? "Matched"
        : "Check total / paid",
      diff / 100,
    );
  });
}
