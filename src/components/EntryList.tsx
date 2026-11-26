"use client";

import React, { useEffect, useState } from "react";
import { entryTypeLabel, type DayEntryView } from "@/lib/types";
import { fullUrl, thumbUrl } from "@/lib/images";
import { formatMinutes } from "@/lib/plan";
import Markdown from "./Markdown";
import EditEntryModal, { type EditOptions } from "./EditEntryModal";

interface EntryListProps {
  entries: DayEntryView[];
  onDelete?: (id: string) => void;
  deletingId?: string | null;
  /** Pass to enable the Edit button (admin only). */
  editOptions?: EditOptions;
  /** "full" shows notes expanded, "toggle" behind a button, "none" hides them. */
  notesMode?: "full" | "toggle" | "none";
}

const badge =
  "inline-block text-[9px] font-semibold px-1.5 py-0.5 rounded-sm border";

export default function EntryList({
  entries,
  onDelete,
  deletingId,
  editOptions,
  notesMode = "toggle",
}: EntryListProps) {
  const [lightbox, setLightbox] = useState<string | null>(null);
  const [openNotes, setOpenNotes] = useState<Record<string, boolean>>({});
  const [editing, setEditing] = useState<DayEntryView | null>(null);

  useEffect(() => {
    if (!lightbox) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setLightbox(null);
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [lightbox]);

  return (
    <>
      <div className="divide-y divide-gray-100 dark:divide-gray-800">
        {entries.map((entry) => {
          const showNotes = notesMode === "full" || (notesMode === "toggle" && openNotes[entry.id]);
          return (
            <div key={entry.id} className="py-3 first:pt-0 last:pb-0 space-y-2">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap gap-1">
                    {entry.minutes > 0 && (
                      <span className={`${badge} border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300`}>
                        {formatMinutes(entry.minutes)}
                      </span>
                    )}
                    {entry.topicName && (
                      <span className={`${badge} border-sky-100 dark:border-sky-900/40 bg-sky-50/60 dark:bg-sky-950/20 text-sky-800 dark:text-sky-300`}>
                        {entry.topicName}
                      </span>
                    )}
                    {entry.type !== "STUDY" && (
                      <span className={`${badge} border-amber-100 dark:border-amber-900/40 bg-amber-50/60 dark:bg-amber-950/20 text-amber-800 dark:text-amber-300`}>
                        {entryTypeLabel(entry.type)}
                      </span>
                    )}
                    {entry.seriesName && (
                      <span className={`${badge} border-emerald-100 dark:border-emerald-900/30 bg-emerald-50/50 dark:bg-emerald-950/20 text-emerald-850 dark:text-emerald-400`}>
                        {entry.seriesName}
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-gray-800 dark:text-gray-200 whitespace-pre-wrap break-words">
                    {entry.text}
                  </p>
                  {(entry.link || (entry.notes && notesMode === "toggle")) && (
                    <div className="flex gap-3 text-[11px] font-semibold">
                      {entry.link && (
                        <a
                          href={entry.link}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-emerald-700 dark:text-emerald-400 hover:underline"
                        >
                          Link ↗
                        </a>
                      )}
                      {entry.notes && notesMode === "toggle" && (
                        <button
                          type="button"
                          onClick={() => setOpenNotes((o) => ({ ...o, [entry.id]: !o[entry.id] }))}
                          className="text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100 cursor-pointer"
                        >
                          {openNotes[entry.id] ? "Hide notes" : "Notes"}
                        </button>
                      )}
                    </div>
                  )}
                </div>
                {(onDelete || editOptions) && (
                  <div className="flex gap-2 shrink-0">
                    {editOptions && (
                      <button
                        type="button"
                        onClick={() => setEditing(entry)}
                        className="text-[10px] font-semibold text-gray-400 dark:text-gray-500 hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors cursor-pointer"
                      >
                        Edit
                      </button>
                    )}
                    {onDelete && (
                      <button
                        type="button"
                        onClick={() => onDelete(entry.id)}
                        disabled={deletingId === entry.id}
                        className="text-[10px] font-semibold text-gray-400 dark:text-gray-500 hover:text-red-700 dark:hover:text-red-400 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {deletingId === entry.id ? "Deleting…" : "Delete"}
                      </button>
                    )}
                  </div>
                )}
              </div>

              {entry.notes && showNotes && (
                <div className="border-l-2 border-gray-200 dark:border-gray-700 pl-3">
                  <Markdown>{entry.notes}</Markdown>
                </div>
              )}

              {entry.images.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {entry.images.map((img) => (
                    <button
                      key={img.id}
                      type="button"
                      onClick={() => setLightbox(img.url)}
                      className="block rounded-sm overflow-hidden border border-gray-200 dark:border-gray-800 hover:border-emerald-700 dark:hover:border-emerald-500 transition-colors cursor-zoom-in"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={thumbUrl(img.url)}
                        alt="Proof of work"
                        loading="lazy"
                        className="w-20 h-16 object-cover"
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {editing && editOptions && (
        <EditEntryModal entry={editing} options={editOptions} onClose={() => setEditing(null)} />
      )}

      {lightbox && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs cursor-zoom-out"
          onClick={() => setLightbox(null)}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={fullUrl(lightbox)}
            alt="Proof of work"
            className="max-w-full max-h-full rounded-sm shadow-xl"
          />
        </div>
      )}
    </>
  );
}
