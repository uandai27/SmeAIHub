import Link from "next/link";
import Image from "next/image";
import { redirect } from "next/navigation";
import { requirePortalClient, portalFetch } from "@/lib/server/client-portal";
import { manilaDay } from "@/lib/operations/metrics";
import {
  report,
  balances,
  shiftDay,
  type HotelStay,
} from "@/lib/operations/hotel-management";
import styles from "./hotel.module.css";
export const metadata = {
  title: "Hotel management | Apsaras Tribe",
  robots: { index: false, follow: false },
};
const desk = "/operations/apsaras/desk";
const php = (n: number | null) =>
  n === null
    ? "—"
    : "₱" + (n / 100).toLocaleString("en-PH", { maximumFractionDigits: 2 });
const pct = (x: number) => (100 * x).toFixed(1) + "%";
const date = (x: string) =>
  new Date(x + "T00:00:00Z").toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
const panel = "rounded-2xl bg-white border border-slate-200 p-5 md:p-6";
export default async function Management({
  searchParams,
}: {
  searchParams: Promise<{ days?: string; view?: string }>;
}) {
  const { client, user } = await requirePortalClient("apsaras-tribe");
  if (!["manager", "platform_admin"].includes(client.role)) redirect(desk);
  const p = await searchParams,
    count = p.days === "30" ? 30 : 7,
    forward = p.view === "booked";
  const today = manilaDay(new Date().toISOString()),
    from = shiftDay(today, -count),
    end = shiftDay(today, count),
    start = forward ? today : from;
  const rows: HotelStay[] = [];
  try {
    for (let offset = 0; ; offset += 200) {
      const batch = await portalFetch<HotelStay[]>(
        "rest/v1/apsaras_stays?select=id,slot,channel,arrival,departure,total,paid,status&arrival=lt." +
          end +
          "&departure=gte." +
          from +
          "&order=arrival,slot,id&limit=200&offset=" +
          offset,
        user.token,
      );
      rows.push(...batch);
      if (batch.length < 200) break;
      if (offset >= 5000) throw Error();
    }
  } catch {
    return (
      <main className="mx-auto max-w-xl p-10">
        <h1>Hotel data unavailable</h1>
        <p>Figures are hidden until the register can be loaded.</p>
        <Link href={desk}>Return to front desk</Link>
      </main>
    );
  }
  const r = report(rows, start, count, forward),
    open = balances(rows, today, count);
  const total = open.reduce((s, x) => s + x.due, 0),
    inHouse = open
      .filter((x) => x.status === "in_house")
      .reduce((s, x) => s + x.due, 0);
  const link = (n: number, f: boolean) =>
    "?days=" + n + "&view=" + (f ? "booked" : "stayed");
  const metrics = [
    [
      forward ? "Booked occupancy" : "Occupancy",
      pct(r.occupancy),
      r.nights + " of " + 25 * count + " room nights",
    ],
    [
      forward ? "Booked room value" : "Room revenue",
      php(r.value),
      "Allocated by stay night",
    ],
    [
      forward ? "Booked ADR" : "Average daily rate",
      php(r.adr),
      "Per occupied room night",
    ],
    [
      forward ? "Booked RevPAR" : "RevPAR",
      php(r.revpar),
      "Per available room night",
    ],
  ];
  return (
    <main className={styles.root}>
      <header className="bg-[#103537] text-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-5 py-3">
          <div className="flex items-center gap-4">
            <Image
              unoptimized
              src="/partners/apsaras-white.png"
              width={76}
              height={54}
              alt="Apsaras Tribe"
            />
            <div className="border-l border-white/25 pl-4 text-sm">
              Siargao{" "}
              <span className="hidden sm:inline"> / Hotel management</span>
            </div>
          </div>
          <Link
            className="rounded-lg border border-white/40 px-4 py-2 text-sm"
            href={desk}
          >
            Front desk ↗
          </Link>
        </div>
      </header>
      <div className="mx-auto max-w-7xl space-y-5 px-5 py-7">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="text-xs font-semibold tracking-widest text-teal-800">
              APSARAS TRIBE · SIARGAO
            </div>
            <h1 className="mt-1 text-3xl font-semibold tracking-tight">
              Hotel performance
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              {date(start)} {start.slice(0, 4)} –{" "}
              {date(shiftDay(start, count - 1))},{" "}
              {shiftDay(start, count - 1).slice(0, 4)} · Manila time · 25 rooms
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <nav className={styles.switch}>
              {[false, true].map((f) => (
                <Link
                  key={String(f)}
                  aria-current={forward === f ? "page" : undefined}
                  href={link(count, f)}
                >
                  {f ? "Upcoming" : "Past stays"}
                </Link>
              ))}
            </nav>
            <nav className={styles.switch}>
              {[7, 30].map((n) => (
                <Link
                  key={n}
                  aria-current={count === n ? "page" : undefined}
                  href={link(n, forward)}
                >
                  {n} days
                </Link>
              ))}
            </nav>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {metrics.map(([name, value, note], i) => (
            <section
              key={name}
              className={
                i === 0
                  ? "rounded-2xl bg-teal-800 p-4 text-white md:p-5"
                  : "rounded-2xl border border-slate-200 bg-white p-4 md:p-5"
              }
            >
              <h2 className="text-sm">{name}</h2>
              <strong className="my-2 block break-words text-xl tracking-tight md:text-3xl">
                {value}
              </strong>
              <p className="text-xs opacity-80">{note}</p>
            </section>
          ))}
        </div>
        <div className="grid gap-4 lg:grid-cols-[1.8fr_1fr]">
          <section className={panel + " min-w-0"}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold">
                {forward ? "Booked" : "Occupied"} rooms by night
              </h2>
              <div className="flex gap-3 text-xs">
                <span>
                  <i style={{ background: "#147765" }} /> Garden · 11
                </span>
                <span>
                  <i style={{ background: "#70a9d4" }} /> Ocean · 14
                </span>
              </div>
            </div>
            <div className={styles.chart}>
              <div className={styles.scale}>
                <span>25</span>
                <span>20</span>
                <span>15</span>
                <span>10</span>
                <span>5</span>
                <span>0</span>
              </div>
              <div className={styles.bars} style={{ minWidth: count * 26 }}>
                {r.days.map((d) => (
                  <div
                    key={d.day}
                    className={styles.column}
                    title={
                      date(d.day) +
                      " · Garden " +
                      d.garden +
                      " · Ocean " +
                      d.ocean +
                      " · " +
                      php(d.value)
                    }
                  >
                    <b>{d.garden + d.ocean}</b>
                    <div
                      style={{
                        height: d.ocean * 4 + "%",
                        background: "#70a9d4",
                      }}
                    />
                    <div
                      style={{
                        height: d.garden * 4 + "%",
                        background: "#147765",
                      }}
                    />
                    <span>{count === 7 ? date(d.day) : d.day.slice(-2)}</span>
                  </div>
                ))}
              </div>
            </div>
            <details>
              <summary>Daily breakdown</summary>
              <div className="overflow-auto">
                <table>
                  <thead>
                    <tr>
                      {["Night", "Garden", "Ocean", "Occupancy", "Value"].map(
                        (h) => (
                          <th key={h}>{h}</th>
                        ),
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {r.days.map((d) => (
                      <tr key={d.day}>
                        <td>{date(d.day)}</td>
                        <td>{d.garden}</td>
                        <td>{d.ocean}</td>
                        <td>{pct((d.garden + d.ocean) / 25)}</td>
                        <td>{php(d.value)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </section>
          <section className={panel}>
            <h2 className="text-lg font-semibold">Channel contribution</h2>
            <p className="text-xs text-slate-500">
              Share of {forward ? "booked value" : "room revenue"} · PHP
            </p>
            {!r.sources.length && (
              <p className="py-6">No qualifying stays in this period.</p>
            )}
            {r.sources.map((c) => (
              <div key={c.channel} className="mt-4 text-sm">
                <div className="flex justify-between gap-2">
                  <b>{c.channel}</b>
                  <span>
                    {php(c.value)} · {pct(c.value / (r.value || 1))}
                  </span>
                </div>
                <div className="my-1 h-1.5 rounded bg-slate-100">
                  <div
                    className="h-full rounded bg-teal-700"
                    style={{ width: pct(c.value / (r.value || 1)) }}
                  />
                </div>
                <span className="text-xs text-slate-500">
                  {c.nights} room nights
                </span>
              </div>
            ))}
          </section>
        </div>
        <section className={panel}>
          <div className="flex flex-wrap justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold">Outstanding balances</h2>
              <p className="text-sm text-slate-600">
                In-house now and confirmed arrivals over the next {count} days,
                including today.
              </p>
            </div>
            <div>
              <strong className="text-2xl">{php(total)}</strong>
              <p className="text-xs">
                In-house {php(inHouse)} · Upcoming {php(total - inHouse)}
              </p>
            </div>
          </div>
          <div className="overflow-auto">
            <table>
              <thead>
                <tr>
                  {[
                    "Inventory slot",
                    "Channel",
                    "Departure",
                    "Stay total",
                    "Paid",
                    "Balance",
                    "Review",
                  ].map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {open.map((x) => (
                  <tr key={x.id}>
                    <td>
                      {x.slot <= 11 ? "G" : "O"}
                      {String(x.slot <= 11 ? x.slot : x.slot - 11).padStart(
                        2,
                        "0",
                      )}{" "}
                      · {x.status === "in_house" ? "In house" : "Confirmed"}
                    </td>
                    <td>{x.channel}</td>
                    <td>{date(x.departure)}</td>
                    <td>{php(Math.round(x.total * 100))}</td>
                    <td>{php(Math.round(x.paid * 100))}</td>
                    <td>
                      <b>{php(x.due)}</b>
                    </td>
                    <td>
                      <Link
                        className="text-teal-800 underline"
                        href={
                          desk +
                          "?from=" +
                          x.arrival +
                          "&edit=" +
                          x.id +
                          "#entry"
                        }
                      >
                        Open stay ↗
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!open.length && <p>No outstanding balances in scope.</p>}
        </section>
        <footer className="text-xs leading-5 text-slate-600">
          Front desk records only · No OTA sync. Past stays count completed
          nights for checked-in and departed guests through yesterday. Upcoming
          includes confirmed and in-house nights from today. Holds and
          cancellations are excluded. Room totals are spread evenly across
          nights, before any commission adjustments. Capacity assumes all 25
          rooms are available. Balances use whole stays and may include amounts
          owed by booking platforms. <br />
          SmeAIHub · Hotel operations
        </footer>
      </div>
    </main>
  );
}
