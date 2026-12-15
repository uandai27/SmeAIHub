import Compare from "./compare";
import { doors } from "@/lib/operations/apsaras-reconcile";
import Link from "next/link";
import { requirePortalClient, portalFetch } from "@/lib/server/client-portal";
import { manilaDay } from "@/lib/operations/metrics";
import { saveStay } from "./actions";

export const metadata = {
  title: "Apsaras front desk",
  robots: { index: false, follow: false },
};
type Stay = {
  id: string;
  revision: number;
  slot: number;
  arrival: string;
  departure: string;
  guest: string;
  channel: string;
  paid: number;
  total: number;
  status: string;
};
const slots = Array.from({ length: 25 }, (_, i) => i + 1);
const internal = (n: number) =>
  (n <= 11 ? "G" : "O") + String(n <= 11 ? n : n - 11).padStart(2, "0");
const label = (n: number) =>
  doors[n - 1]
    ? "#" + doors[n - 1] + " · " + internal(n)
    : internal(n) + " · Verify room";
const money = (n: number) =>
  n.toLocaleString("en-PH", { style: "currency", currency: "PHP" });
const states: Record<string, string[]> = {
  hold: ["hold", "confirmed", "cancelled"],
  confirmed: ["confirmed", "in_house", "cancelled"],
  in_house: ["in_house", "departed"],
};
const notes: Record<string, string> = {
  saved: "Saved.",
  stale: "Another employee changed this stay. Review the latest record.",
  overlap: "Slot already reserved for at least one night. Choose another.",
  payment: "Verify and record the required direct payment first.",
  invalid:
    "Check dates, payment and status. Check-in and check-out dates must match today in Manila. Settle balances before departure.",
  error: "Save failed. Refresh before retrying.",
};
const color: Record<string, string> = {
  hold: "bg-amber-100 text-amber-950",
  confirmed: "bg-teal-100 text-teal-950",
  in_house: "bg-teal-800 text-white",
  departed: "bg-slate-200",
};
const add = (day: string, n: number) =>
  new Date(Date.parse(day) + 86400000 * n).toISOString().slice(0, 10);
export default async function Desk({
  searchParams,
}: {
  searchParams: Promise<Record<string, string>>;
}) {
  const { client, user } = await requirePortalClient("apsaras-tribe");
  const p = await searchParams,
    today = manilaDay(new Date().toISOString());
  const from =
    typeof p.from === "string" &&
    /^20\d\d-\d\d-\d\d$/.test(p.from) &&
    Number.isFinite(Date.parse(p.from)) &&
    add(p.from, 0) === p.from
      ? p.from
      : today;
  const days = Array.from({ length: 7 }, (_, i) => add(from, i));
  const rows: Stay[] = [];
  try {
    for (let offset = 0; ; offset += 200) {
      const batch = await portalFetch<Stay[]>(
        "rest/v1/apsaras_stays?select=*&arrival=lt." +
          add(from, 7) +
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
        <h1>Front desk unavailable</h1>
        <p>Keep using the hotel register. No availability can be inferred.</p>
        <Link href="/operations/apsaras">Back to enquiries</Link>
      </main>
    );
  }
  const active = rows.filter(
    (r) => r.status !== "cancelled" && r.departure > from,
  );
  const occupied = active
    .filter((r) => r.status !== "hold")
    .reduce(
      (sum, r) =>
        sum + days.filter((d) => r.arrival <= d && d < r.departure).length,
      0,
    );
  const arrivals = active.filter(
    (r) => r.arrival >= from && r.status !== "hold",
  );
  const edited = rows.find((r) => r.id === p.edit);
  const selected = slots.includes(+p.slot) ? +p.slot : 1;
  const date = days.includes(p.date) ? p.date : from;
  const base = "?from=" + from;
  const editable = client.role !== "viewer";
  return (
    <main className="min-h-screen bg-slate-50 p-4 text-slate-900 md:p-9">
      <div className="mx-auto max-w-7xl space-y-6">
        <Link className="text-sm text-teal-800" href="/operations/apsaras">
          ← Apsaras Tribe · Guest enquiries
        </Link>
        {(client.role==='manager'||client.role==='platform_admin')&&<Link className="mx-3 text-sm font-semibold text-teal-800 underline" href="/operations/apsaras/management">Management dashboard</Link>}<h1 className="text-3xl font-semibold">Front desk</h1>
        <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-950">
          Parallel register · Manila time. Provisional door numbers · G and O
          are inventory slots. O14 has no verified door number. Check Excel and
          booking channels before confirming. No automatic OTA sync.
        </p>
        <div className="grid gap-3 sm:grid-cols-3">
          {[
            [
              "Booked room nights",
              occupied + " / 175 · " + Math.round((occupied / 175) * 100) + "%",
            ],
            [
              "Bookings arriving this week",
              money(arrivals.reduce((s, r) => s + Number(r.total), 0)),
            ],
            [
              "Balance for those arrivals",
              money(arrivals.reduce((s, r) => s + r.total - r.paid, 0)),
            ],
          ].map(([k, v]) => (
            <div
              key={k}
              className="rounded-xl border border-slate-200 bg-white p-5"
            >
              <p className="text-sm text-slate-600">{k}</p>
              <strong className="text-xl">{v}</strong>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-5">
          <Link href={"?from=" + add(from, -7)}>← Previous</Link>
          <Link href="?">Today</Link>
          <Link href={"?from=" + add(from, 7)}>Next →</Link>
          <form>
            <input type="date" name="from" defaultValue={from} />{" "}
            <button>Go</button>
          </form>
          {editable && (
            <Link
              href={base + "#entry"}
              className="rounded-lg bg-teal-800 px-4 py-2 text-white"
            >
              New reservation
            </Link>
          )}
        </div>
        <p className="text-sm">
          Holds block a slot until released. Totals exclude holds and
          cancellations. Booking value covers the entire stay, not revenue
          earned this week.
        </p>
        {Object.hasOwn(notes, p.notice) && (
          <p role="status" className="bg-white p-4 font-semibold">
            {notes[p.notice]}
          </p>
        )}
        <div className="grid gap-4 md:grid-cols-2">
          {["Arrivals", "Departures"].map((kind) => {
            const list = rows.filter((r) =>
              kind === "Arrivals"
                ? r.arrival === today && r.status === "confirmed"
                : r.departure === today && r.status === "in_house",
            );
            return from <= today && today <= days[6] ? (
              <section
                key={kind}
                className="rounded-xl bg-white border border-slate-200 p-4"
              >
                <h2 className="font-semibold">
                  {kind} today · {list.length}
                </h2>
                {list.map((r) => (
                  <Link
                    key={r.id}
                    className="block py-1 text-sm text-teal-800 underline"
                    href={base + "&edit=" + r.id + "#entry"}
                  >
                    {label(r.slot)} · {r.guest} · Due {money(r.total - r.paid)}
                  </Link>
                ))}
              </section>
            ) : null;
          })}
        </div>
        <Compare
          key={from + JSON.stringify(rows.map((r) => [r.id, r.revision]))}
          rows={rows.map(
            ({ slot, arrival, departure, status, total, paid }) => ({
              slot,
              arrival,
              departure,
              status,
              total,
              paid,
            }),
          )}
          from={from}
          last={days[6]}
        />
        <div className="max-h-[60vh] overflow-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full min-w-[920px] text-left text-sm">
            <thead className="sticky top-0 bg-slate-900 text-white">
              <tr>
                <th className="p-3">Slot</th>
                {days.map((d) => (
                  <th key={d}>{d}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {slots.map((n) => (
                <tr key={n} className="border-b border-slate-100">
                  <th className="sticky left-0 bg-white p-3">
                    {label(n)} · {n <= 11 ? "Garden" : "Ocean"}
                  </th>
                  {days.map((d) => {
                    const r = active.find(
                      (x) => x.slot === n && x.arrival <= d && d < x.departure,
                    );
                    return (
                      <td key={d} className="p-1">
                        {r ? (
                          <Link
                            href={base + "&edit=" + r.id + "#entry"}
                            className={
                              "block max-w-36 truncate rounded p-2 " +
                              color[r.status]
                            }
                          >
                            {r.guest}
                            <small className="block">
                              {r.status.replace("_", " ")}
                            </small>
                          </Link>
                        ) : editable && d >= today ? (
                          <Link
                            aria-label={"Add " + label(n) + " " + d}
                            className="block p-2 text-center text-slate-400 hover:bg-teal-50"
                            href={base + "&slot=" + n + "&date=" + d + "#entry"}
                          >
                            +
                          </Link>
                        ) : (
                          "—"
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <section id="entry" className="rounded-2xl bg-white p-6">
          <h2 className="text-xl font-semibold">
            {edited ? edited.guest : editable ? "New reservation" : "Read only"}
          </h2>
          {edited && (
            <p>
              {edited.arrival} → {edited.departure} · {edited.status} ·{" "}
              {edited.channel} · Balance {money(edited.total - edited.paid)} ·{" "}
              <Link href={base}>Close</Link>
            </p>
          )}
          {editable && (!p.edit || (edited && states[edited.status])) && (
            <form
              key={[edited?.id, edited?.revision, selected, date].join(":")}
              action={saveStay}
              className="mt-4 grid gap-4 sm:grid-cols-3 [&_input]:block [&_input]:w-full [&_input]:rounded-lg [&_input]:border [&_input]:p-2 [&_select]:block [&_select]:w-full [&_select]:rounded-lg [&_select]:border [&_select]:p-2"
            >
              <input type="hidden" name="id" value={edited?.id || ""} />
              <input
                type="hidden"
                name="revision"
                value={edited?.revision || ""}
              />
              <input type="hidden" name="from" value={from} />
              <label>
                Guest
                <input
                  required
                  name="guest"
                  maxLength={120}
                  defaultValue={edited?.guest}
                />
              </label>
              <label>
                Slot
                <select name="slot" defaultValue={edited?.slot || selected}>
                  {slots.map((n) => (
                    <option key={n} value={n}>
                      {label(n)} {n <= 11 ? "Garden" : "Ocean"}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Channel
                <select name="channel">
                  {(edited
                    ? [edited.channel]
                    : [
                        "Direct",
                        "Agoda",
                        "Booking.com",
                        "Expedia",
                        "Trip.com",
                        "Agency",
                      ]
                  ).map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
              <label>
                Arrival
                <input
                  type="date"
                  name="arrival"
                  required
                  defaultValue={edited?.arrival || date}
                />
              </label>
              <label>
                Departure
                <input
                  type="date"
                  name="departure"
                  required
                  defaultValue={edited?.departure || add(date, 1)}
                />
              </label>
              <label>
                Status
                <select name="status">
                  {(edited
                    ? states[edited.status]
                    : states.hold.slice(0, 2)
                  ).map((x) => (
                    <option key={x} value={x}>
                      {x.replace("_", " ")}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Room total (PHP)
                <input
                  name="total"
                  type="number"
                  min=".01"
                  step=".01"
                  required
                  defaultValue={edited?.total}
                />
              </label>
              <label>
                Verified payments to date (PHP)
                <input
                  name="paid"
                  type="number"
                  min={edited?.paid || 0}
                  step=".01"
                  required
                  defaultValue={edited?.paid || 0}
                />
              </label>
              <button className="self-end rounded-lg bg-teal-800 p-3 text-white">
                Save reservation
              </button>
              <p className="text-xs sm:col-span-3">
                Confirm only after verifying required payment or OTA
                confirmation. Exclude incidental cash deposits. Cancellation
                releases the slot without issuing a refund. Check-out requires a
                settled balance.
              </p>
            </form>
          )}
        </section>
        <h2 className="text-xl font-semibold">
          Stay register · includes departures and cancellations
        </h2>
        {rows.map((r) => (
          <Link
            key={r.id}
            href={base + "&edit=" + r.id + "#entry"}
            className="block rounded-lg bg-white p-3"
          >
            {label(r.slot)} · {r.guest} · {r.arrival} → {r.departure} ·{" "}
            {r.status} · {money(r.total)} / paid {money(r.paid)}
          </Link>
        ))}
      </div>
    </main>
  );
}
