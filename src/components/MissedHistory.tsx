"use client";

import React, { useState } from "react";
import ModalShell from "./ModalShell";
import { formatDayLabel, formatMinutes, type MissedDayRecord } from "@/lib/plan";

const short = (key: string) => formatDayLabel(key, { year: undefined, weekday: "short", month: "short" });

const STATUS: Record<MissedDayRecord["status"], { label: string; cls: string }> = {
  "makeup-open": { label: "Makeup open", cls: "border-amber-300 text-amber-800 bg-amber-50 dark:border-amber-800 dark:text-amber-300 dark:bg-amber-950/30" },
  "makeup-cleared": { label: "Made up", cls: "border-emerald-300 text-emerald-800 bg-emerald-50 dark:border-emerald-800 dark:text-emerald-300 dark:bg-emerald-950/30" },
  "debt-open": { label: "In debt", cls: "border-red-300 text-red-800 bg-red-50 dark:border-red-800 dark:text-red-300 dark:bg-red-950/30" },
  "debt-cleared": { label: "Debt paid", cls: "border-emerald-300 text-emerald-800 bg-emerald-50 dark:border-emerald-800 dark:text-emerald-300 dark:bg-emerald-950/30" },
};

interface Props {
  history: MissedDayRecord[];
  owedMinutes: number;
  debtMinutes: number;
  /** Clickable content that opens the history. */
  children: React.ReactNode;
  className?: string;
}

/** Wraps any element so clicking it opens the missed-days / repayment history. */
export default function MissedHistory({ history, owedMinutes, debtMinutes, children, className = "" }: Props) {
  const [open, setOpen] = useState(false);
  const cleared = history.filter((h) => h.status === "makeup-cleared" || h.status === "debt-cleared").length;

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={`text-left cursor-pointer ${className}`}>
        {children}
      </button>

      {open && (
        <ModalShell
          title="Missed days & repayments"
          subtitle={`${history.length} missed · ${cleared} paid back · ${formatMinutes(owedMinutes)} still owed${
            debtMinutes ? ` (debt ${formatMinutes(debtMinutes)})` : ""
          }`}
          onClose={() => setOpen(false)}
        >
          <div className="overflow-y-auto p-5 space-y-4 custom-scrollbar">
            {history.length === 0 && (
              <p className="text-sm italic font-serif text-gray-500">No missed days. Keep it that way.</p>
            )}
            {[...history].reverse().map((h) => {
              const st = STATUS[h.status];
              return (
                <div key={h.date} className="border border-gray-200 dark:border-gray-800 rounded-sm p-4 space-y-2">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="font-serif font-bold text-gray-900 dark:text-gray-100">
                      Missed {short(h.date)}
                      <span className="ml-2 text-xs font-sans font-normal text-gray-500">
                        {h.minutesLogged > 0 ? `only ${formatMinutes(h.minutesLogged)} logged` : "nothing logged"}
                      </span>
                    </span>
                    <span className={`text-[10px] font-semibold uppercase tracking-wider border rounded-sm px-1.5 py-0.5 ${st.cls}`}>
                      {st.label}
                      {h.remaining > 0 && ` · ${formatMinutes(h.remaining)} left`}
                    </span>
                  </div>

                  <ol className="relative border-l border-gray-200 dark:border-gray-700 ml-1.5 space-y-1.5 text-sm text-gray-700 dark:text-gray-300">
                    <li className="pl-4">
                      <span className="absolute -left-[4px] mt-1.5 w-2 h-2 rounded-full bg-amber-500" />
                      3h makeup created, due {short(h.dueDate)}
                    </li>
                    {h.makeupPayments.map((p) => (
                      <li key={`m-${p.on}`} className="pl-4">
                        <span className="absolute -left-[4px] mt-1.5 w-2 h-2 rounded-full bg-emerald-500" />
                        <strong>{formatMinutes(p.minutes)}</strong> paid from {short(p.on)}
                      </li>
                    ))}
                    {h.convertedToDebtOn && (
                      <li className="pl-4 text-red-700 dark:text-red-400">
                        <span className="absolute -left-[4px] mt-1.5 w-2 h-2 rounded-full bg-red-500" />
                        Makeup expired {short(h.convertedToDebtOn)}
                        {h.makeupPayments.length > 0 &&
                          ` (${formatMinutes(h.makeupPayments.reduce((n, p) => n + p.minutes, 0))} paid was not enough)`}{" "}
                        → became <strong>7h debt</strong>
                      </li>
                    )}
                    {h.debtPayments.map((p) => (
                      <li key={`d-${p.on}`} className="pl-4">
                        <span className="absolute -left-[4px] mt-1.5 w-2 h-2 rounded-full bg-emerald-500" />
                        <strong>{formatMinutes(p.minutes)}</strong> of debt paid from {short(p.on)}
                      </li>
                    ))}
                    {h.clearedOn ? (
                      <li className="pl-4 text-emerald-700 dark:text-emerald-400 font-semibold">
                        <span className="absolute -left-[4px] mt-1.5 w-2 h-2 rounded-full bg-emerald-600" />
                        Fully cleared {short(h.clearedOn)}
                      </li>
                    ) : (
                      <li className="pl-4 font-semibold text-gray-900 dark:text-gray-100">
                        <span className="absolute -left-[4px] mt-1.5 w-2 h-2 rounded-full bg-gray-400" />
                        {formatMinutes(h.remaining)} still owed
                        {h.status === "makeup-open" && ` · due ${short(h.dueDate)} or it becomes 7h debt`}
                      </li>
                    )}
                  </ol>
                </div>
              );
            })}
          </div>
        </ModalShell>
      )}
    </>
  );
}
