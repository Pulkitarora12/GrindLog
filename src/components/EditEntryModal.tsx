"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import ModalShell from "./ModalShell";
import EntryFields, { type EntryFieldsValue } from "./EntryFields";
import DebtPaymentModal from "./DebtPaymentModal";
import { getDebtOffer, updateDayEntry } from "@/app/actions";
import { formatDayLabel } from "@/lib/plan";
import type { DayEntryView, DebtOffer, Option } from "@/lib/types";

export interface EditOptions {
  topics: Option[];
  seriesList: Option[];
  /** Days whose time can still change (today / yesterday). */
  loggableDates: string[];
}

export default function EditEntryModal({
  entry,
  options,
  onClose,
}: {
  entry: DayEntryView;
  options: EditOptions;
  onClose: () => void;
}) {
  const router = useRouter();
  const [value, setValue] = useState<EntryFieldsValue>({
    text: entry.text,
    notes: entry.notes ?? "",
    minutes: entry.minutes,
    type: entry.type,
    link: entry.link ?? "",
    topicId: entry.topicId ?? "",
    seriesId: entry.seriesId ?? "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [offer, setOffer] = useState<DebtOffer | null>(null);
  const minutesLocked = !options.loggableDates.includes(entry.date);

  // An ended series isn't in the active list; keep it selectable for this entry.
  const seriesList =
    entry.seriesId && !options.seriesList.some((s) => s.id === entry.seriesId)
      ? [...options.seriesList, { id: entry.seriesId, name: `${entry.seriesName ?? "Series"} (ended)` }]
      : options.seriesList;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await updateDayEntry(entry.id, {
        ...value,
        notes: value.notes || null,
        link: value.link || null,
        topicId: value.topicId || null,
        seriesId: value.seriesId || null,
      });
      router.refresh();
      const next = value.minutes > entry.minutes ? await getDebtOffer(entry.date) : null;
      if (next) setOffer(next);
      else onClose();
    } catch (err: any) {
      setError(err.message || "Failed to save");
    } finally {
      setBusy(false);
    }
  };

  if (offer) return <DebtPaymentModal offer={offer} onClose={onClose} />;

  return (
    <ModalShell title="Edit entry" subtitle={formatDayLabel(entry.date)} onClose={onClose} busy={busy}>
      <form onSubmit={save} className="flex flex-col min-h-0">
        <div className="overflow-y-auto p-5 space-y-4 custom-scrollbar">
          {error && (
            <div className="border border-red-200 dark:border-red-800/40 bg-red-50 dark:bg-red-950/20 text-red-800 dark:text-red-400 px-3 py-2.5 rounded-sm text-xs">
              {error}
            </div>
          )}
          <EntryFields
            idPrefix={`edit-${entry.id}`}
            value={value}
            onChange={(patch) => setValue((v) => ({ ...v, ...patch }))}
            topics={options.topics}
            seriesList={seriesList}
            disabled={busy}
            minutesLocked={minutesLocked}
          />
        </div>
        <div className="flex justify-end gap-3 border-t border-gray-100 dark:border-gray-800 p-4">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="px-4 py-2 text-xs font-semibold text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="px-5 py-2 text-xs font-semibold text-white bg-emerald-800 hover:bg-emerald-900 dark:bg-emerald-700 rounded-sm disabled:opacity-50 cursor-pointer"
          >
            {busy ? "Saving…" : "Save changes"}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}
