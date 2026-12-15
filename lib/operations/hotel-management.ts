export type HotelStay = {
  id: string;
  slot: number;
  channel: string;
  arrival: string;
  departure: string;
  total: number;
  paid: number;
  status: string;
};
export function shiftDay(day: string, n: number) {
  return new Date(Date.parse(day) + n * 86400000).toISOString().slice(0, 10);
}
const cents = (x: number) => Math.round(Number(x) * 100);
export function report(
  stays: HotelStay[],
  start: string,
  count: number,
  forward: boolean,
) {
  const days = Array.from({ length: count }, (_, i) => ({
    day: shiftDay(start, i),
    garden: 0,
    ocean: 0,
    value: 0,
  }));
  const sources = new Map<
    string,
    { channel: string; nights: number; value: number }
  >();
  const included = forward
    ? ["confirmed", "in_house"]
    : ["in_house", "departed"];
  for (const r of stays) {
    if (!included.includes(r.status)) continue;
    const length = (Date.parse(r.departure) - Date.parse(r.arrival)) / 86400000;
    const amount = cents(r.total);
    for (const d of days) {
      if (d.day < r.arrival || d.day >= r.departure) continue;
      const index = (Date.parse(d.day) - Date.parse(r.arrival)) / 86400000;
      // Allocate residual centavos to the first nights, even across reporting windows.
      const value =
        Math.floor(amount / length) + (index < amount % length ? 1 : 0);
      d.value += value;
      if (r.slot <= 11) d.garden++;
      else d.ocean++;
      const c = sources.get(r.channel) ?? {
        channel: r.channel,
        nights: 0,
        value: 0,
      };
      c.value += value;
      c.nights++;
      sources.set(r.channel, c);
    }
  }
  const nights = days.reduce((s, d) => s + d.garden + d.ocean, 0),
    value = days.reduce((s, d) => s + d.value, 0);
  return {
    days,
    nights,
    value,
    occupancy: nights / (25 * count),
    adr: nights ? value / nights : null,
    revpar: value / (25 * count),
    sources: [...sources.values()].sort((a, b) => b.value - a.value),
  };
}
export function balances(stays: HotelStay[], today: string, count: number) {
  const end = shiftDay(today, count);
  return stays
    .filter(
      (r) =>
        r.status === "in_house" ||
        (r.status === "confirmed" && r.arrival >= today && r.arrival < end),
    )
    .map((r) => ({ ...r, due: cents(r.total) - cents(r.paid) }))
    .filter((r) => r.due > 0)
    .sort(
      (a, b) =>
        Number(b.status === "in_house") - Number(a.status === "in_house") ||
        a.departure.localeCompare(b.departure),
    );
}
