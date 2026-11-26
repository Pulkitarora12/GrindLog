"use client";

import React, { useState } from "react";
import DebtPaymentModal from "./DebtPaymentModal";
import { formatMinutes } from "@/lib/plan";
import type { DebtOffer } from "@/lib/types";

/** Surplus from today/yesterday that hasn't been applied to makeups/debt yet. */
export default function PendingOffers({ offers }: { offers: DebtOffer[] }) {
  const [active, setActive] = useState<DebtOffer | null>(null);
  if (offers.length === 0) return null;
  return (
    <>
      <div className="flex flex-wrap gap-2">
        {offers.map((o) => (
          <button
            key={o.date}
            type="button"
            onClick={() => setActive(o)}
            className="text-xs font-semibold rounded-sm border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-300 px-3 py-1.5 hover:bg-amber-100 dark:hover:bg-amber-900/40 cursor-pointer"
          >
            Apply {formatMinutes(o.availableMinutes)} surplus from {o.date} →
          </button>
        ))}
      </div>
      {active && <DebtPaymentModal offer={active} onClose={() => setActive(null)} />}
    </>
  );
}
