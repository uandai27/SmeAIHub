"use client";
import { useState } from "react";
import {
  compare,
  sheet,
  headings,
  type Entry,
} from "@/lib/operations/apsaras-reconcile";
export default function Compare({
  rows,
  from,
  last,
}: {
  rows: Entry[];
  from: string;
  last: string;
}) {
  const [raw, set] = useState("");
  const [report, show] = useState<ReturnType<typeof compare>>([]);
  const [err, error] = useState("");
  function update(s: string) {
    set(s);
    show([]);
    error("");
  }
  function run() {
    try {
      show(compare(raw, rows, from, last));
      error("");
    } catch (e) {
      error((e as Error).message);
    }
  }
  function example() {
    const sample = sheet(rows, from).split("\n");
    if (sample.length === 1) {
      update(headings);
      return;
    }
    const cells = sample[1].split("\t");
    cells[4] = Number(cells[4]) > 0 ? "0" : cells[3];
    sample[1] = cells.join("\t");
    update([...sample, sample[1]].join("\n"));
  }
  return (
    <details className="rounded-xl border border-slate-200 bg-white p-5">
      <summary className="cursor-pointer font-semibold text-teal-900">
        Compare with Excel · {from} to {last}
      </summary>
      <p className="my-3 text-sm">
        Paste one row per room stay, including the header. Use door numbers,
        YYYY-MM-DD dates and PHP amounts without commas. Skip cancelled
        bookings, deposits for incidentals and personal details. This checks
        pasted rows only. It does not upload or change reservations.
      </p>
      <textarea
        className="w-full rounded-lg border border-slate-300 p-3 font-mono text-sm"
        aria-label="Excel rows"
        rows={5}
        maxLength={65000}
        spellCheck={false}
        placeholder={headings}
        value={raw}
        onChange={(e) => update(e.target.value)}
      />
      <div className="flex flex-wrap items-center gap-4 text-sm">
        <button
          className="rounded-lg bg-teal-800 px-4 py-2 text-white"
          onClick={run}
        >
          Check rows
        </button>
        <button onClick={example}>Try sample differences</button>
        <button onClick={() => update("")}>Clear</button>
        <a
          className="underline"
          download={"desk-" + from + ".tsv"}
          href={
            "data:text/tab-separated-values;charset=utf-8," +
            encodeURIComponent(sheet(rows, from))
          }
        >
          Download Excel table (.tsv)
        </a>
      </div>
      <p className="mt-3 text-xs text-slate-600">
        Includes holds. Skips unmapped rooms and stays ending on or before the
        first day. Balance difference = Excel minus desk. Confirm the room
        mapping before use.
      </p>
      <p role="status" className="mt-3 font-semibold">
        {err ||
          (report.length
            ? report.filter((r) => r.message === "Matched").length +
              " of " +
              report.length +
              " matched"
            : "")}
      </p>
      {report.map((r) => (
        <p
          key={r.line}
          className={
            "border-b border-slate-100 py-2 text-sm " +
            (r.message === "Matched" ? "text-teal-800" : "text-amber-900")
          }
        >
          Row {r.line} · Room {r.room} · {r.message}{" "}
          {r.delta !== null && r.message !== "Matched"
            ? " · Balance difference ₱" + r.delta.toFixed(2)
            : ""}
        </p>
      ))}
    </details>
  );
}
