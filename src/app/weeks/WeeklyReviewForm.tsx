"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { deleteWeeklyReview, saveWeeklyReview } from "@/app/actions";
import Markdown from "@/components/Markdown";

interface Props {
  weekStart: string;
  existing: { id: string; rating: number; review: string } | null;
}

export default function WeeklyReviewForm({ weekStart, existing }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState(existing?.rating ?? 7);
  const [review, setReview] = useState(existing?.review ?? "");
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await saveWeeklyReview(weekStart, rating, review);
      setOpen(false);
      router.refresh();
    } catch (err: any) {
      setError(err.message || "Failed to save");
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!existing || !confirm("Delete this weekly review?")) return;
    setBusy(true);
    try {
      await deleteWeeklyReview(existing.id);
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  if (!open) {
    return (
      <div className="flex gap-3">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
        >
          {existing ? "Edit review" : "+ Add weekly review"}
        </button>
        {existing && (
          <button
            type="button"
            onClick={remove}
            disabled={busy}
            className="text-xs font-semibold text-red-600 dark:text-red-400 hover:underline cursor-pointer"
          >
            Delete
          </button>
        )}
      </div>
    );
  }

  return (
    <form onSubmit={save} className="space-y-3 border-t border-gray-100 dark:border-gray-800 pt-4">
      {error && <p className="text-xs text-red-700 dark:text-red-400">{error}</p>}
      <div>
        <span className="block text-[10px] font-semibold uppercase tracking-wider text-gray-400 mb-1">
          Rating: {rating}/10
        </span>
        <input
          type="range"
          min={1}
          max={10}
          value={rating}
          onChange={(e) => setRating(Number(e.target.value))}
          disabled={busy}
          className="w-full accent-emerald-700"
        />
      </div>
      <div>
        <div className="flex items-center justify-between mb-1">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">
            Review (paste Claude&apos;s verdict, Markdown)
          </span>
          <button
            type="button"
            onClick={() => setPreview((p) => !p)}
            className="text-[10px] font-semibold text-gray-500 hover:text-gray-900 dark:hover:text-gray-100 cursor-pointer"
          >
            {preview ? "Write" : "Preview"}
          </button>
        </div>
        {preview ? (
          <div className="min-h-[160px] rounded-sm border border-gray-200 dark:border-gray-800 px-3 py-2">
            <Markdown>{review || "_Nothing yet_"}</Markdown>
          </div>
        ) : (
          <textarea
            rows={10}
            value={review}
            onChange={(e) => setReview(e.target.value)}
            disabled={busy}
            className="w-full rounded-sm border border-gray-300 dark:border-gray-700 px-3 py-2 text-[13px] font-mono bg-white dark:bg-slate-900 resize-y"
          />
        )}
      </div>
      <div className="flex justify-end gap-3">
        <button
          type="button"
          onClick={() => setOpen(false)}
          disabled={busy}
          className="px-4 py-2 text-xs font-semibold text-gray-600 dark:text-gray-400 cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={busy}
          className="px-5 py-2 text-xs font-semibold text-white bg-emerald-800 hover:bg-emerald-900 dark:bg-emerald-700 rounded-sm disabled:opacity-50 cursor-pointer"
        >
          {busy ? "Saving…" : "Save review"}
        </button>
      </div>
    </form>
  );
}
