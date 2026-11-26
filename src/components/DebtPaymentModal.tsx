"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import ModalShell from "./ModalShell";
import { applyDebtPayment } from "@/app/actions";
import { formatDayLabel, formatMinutes } from "@/lib/plan";
import type { DebtOffer } from "@/lib/types";

/** "You went past the threshold. Apply the extra time to what you owe?" */
export default function DebtPaymentModal({ offer, onClose }: { offer: DebtOffer; onClose: () => void }) {
  const router = useRouter();
  const [minutes, setMinutes] = useState(offer.availableMinutes);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const apply = async () => {
    setBusy(true);
    setError(null);
    try {
      await applyDebtPayment(offer.date, minutes);
      router.refresh();
      onClose();
    } catch (err: any) {
      setError(err.message || "Failed to apply");
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalShell
      title="Reduce what you owe?"
      subtitle={formatDayLabel(offer.date)}
      onClose={onClose}
      busy={busy}
      maxWidth="max-w-md"
    >
      <div className="p-5 space-y-4 text-sm text-gray-700 dark:text-gray-300">
        {error && (
          <div className="border border-red-200 dark:border-red-800/40 bg-red-50 dark:bg-red-950/20 text-red-800 dark:text-red-400 px-3 py-2 rounded-sm text-xs">
            {error}
          </div>
        )}
        <p>
          You have <strong>{formatMinutes(offer.availableMinutes)}</strong> above the day&apos;s
          threshold that can go toward the <strong>{formatMinutes(offer.owedMinutes)}</strong> you
          owe. It clears the oldest makeup first, then debt.
        </p>
        <label className="block">
          <span className="block text-[10px] font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500 mb-1">
            Minutes to apply
          </span>
          <input
            type="number"
            min={1}
            max={offer.availableMinutes}
            value={minutes}
            onChange={(e) =>
              setMinutes(Math.max(0, Math.min(offer.availableMinutes, Math.floor(Number(e.target.value) || 0))))
            }
            disabled={busy}
            className="w-full rounded-sm border border-gray-300 dark:border-gray-700 px-3 py-2 text-sm bg-white dark:bg-slate-900"
          />
        </label>
      </div>
      <div className="flex justify-end gap-3 border-t border-gray-100 dark:border-gray-800 p-4">
        <button
          type="button"
          onClick={onClose}
          disabled={busy}
          className="px-4 py-2 text-xs font-semibold text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100 cursor-pointer"
        >
          Not now
        </button>
        <button
          type="button"
          onClick={apply}
          disabled={busy || minutes <= 0}
          className="px-5 py-2 text-xs font-semibold text-white bg-emerald-800 hover:bg-emerald-900 dark:bg-emerald-700 rounded-sm disabled:opacity-50 cursor-pointer"
        >
          {busy ? "Applying…" : `Apply ${formatMinutes(minutes)}`}
        </button>
      </div>
    </ModalShell>
  );
}
