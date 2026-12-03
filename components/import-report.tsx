"use client";

import { forwardRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { type GameSyncReport, type PicksImportReport } from "@/lib/admin-report";

const LIMIT = 10;

function isPicksReport(report: PicksImportReport | GameSyncReport): report is PicksImportReport {
  return "skipped" in report;
}

function Section({ title, destructive, children }: { title: string; destructive?: boolean; children: React.ReactNode }) {
  return (
    <section className="mt-4">
      <h3 className={`text-base font-semibold ${destructive ? "text-red-700 dark:text-red-400" : ""}`}>{title}</h3>
      {children}
    </section>
  );
}

function Items({ items }: { items: string[] }) {
  const [all, setAll] = useState(false);
  const shown = all ? items : items.slice(0, LIMIT);
  return (
    <>
      <ul className="mt-1 flex flex-col gap-1">
        {shown.map((item, i) => (
          <li key={i} className="break-words">{item}</li>
        ))}
      </ul>
      {!all && items.length > LIMIT && (
        <Button variant="link" className="h-auto p-0" onClick={() => setAll(true)}>
          Show all {items.length}
        </Button>
      )}
    </>
  );
}

export const ImportReport = forwardRef<HTMLParagraphElement, { report: PicksImportReport | GameSyncReport }>(
  function ImportReport({ report }, messageRef) {
    const picks = isPicksReport(report) ? report : null;
    return (
      <div role="status" className="max-w-[65ch] break-words text-left text-sm">
        <p ref={messageRef} tabIndex={-1} className="outline-none focus-visible:ring-2 focus-visible:ring-ring">
          {report.message}
        </p>
        {picks && picks.skipped.length > 0 && (
          <Section title="Not imported" destructive>
            <Items items={picks.skipped.map((s) => `Row ${s.row}, ${s.player}: ${s.reason}`)} />
          </Section>
        )}
        {picks && picks.changed.length > 0 && (
          <Section title="Changed picks">
            <Items items={picks.changed.map((c) => `${c.player}, ${c.game}: ${c.from} to ${c.to}`)} />
          </Section>
        )}
        {report.warnings.length > 0 && (
          <Section title="Check these">
            <Items items={report.warnings} />
          </Section>
        )}
        {picks && picks.newPlayers.length > 0 && (
          <Section title="New players">
            <p className="mt-1">{picks.newPlayers.join(", ")}</p>
            <p className="mt-1">If one of these is a misspelling, merge it into the right player under Players.</p>
          </Section>
        )}
        {picks && picks.notInFile.length > 0 && (
          <Section title="Not in this file">
            <p className="mt-1">{picks.notInFile.join(", ")}</p>
            <p className="mt-1">Their picks were not changed.</p>
          </Section>
        )}
      </div>
    );
  }
);

// A rejected file: same place as the report, in the error color, because the toast vanishes.
export function ImportError({ message }: { message: string }) {
  return (
    <p role="status" className="max-w-[65ch] break-words text-left text-sm font-medium text-red-700 dark:text-red-400">
      {message}
    </p>
  );
}
