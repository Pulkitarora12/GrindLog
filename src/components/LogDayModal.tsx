"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createDayEntries, getUploadSignature } from "@/app/actions";
import { compressImage } from "@/lib/images";
import { formatMinutes } from "@/lib/plan";
import type { DebtOffer, Option } from "@/lib/types";
import ModalShell from "./ModalShell";
import DebtPaymentModal from "./DebtPaymentModal";
import EntryFields, {
  emptyEntryFields,
  fieldClass,
  labelClass,
  type EntryFieldsValue,
} from "./EntryFields";

interface LogDayModalProps {
  seriesList: Option[];
  topics: Option[];
  todayStr: string;
  yesterdayStr: string;
  /** Series preselected for every entry (the 365-day plan series). */
  defaultSeriesId?: string;
  /** Today already counts: show the button dimmed (still usable to add more). */
  dimmed?: boolean;
}

interface PhotoDraft {
  id: string;
  file: File;
  preview: string;
}

interface EntryDraft extends EntryFieldsValue {
  key: string;
  photos: PhotoDraft[];
}

let draftCounter = 0;
const nextKey = () => `draft-${++draftCounter}`;
const newEntry = (seriesId = ""): EntryDraft => ({
  key: nextKey(),
  ...emptyEntryFields(seriesId),
  photos: [],
});

function describeDate(dateStr: string) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  return {
    weekday: date.toLocaleDateString("en-US", { weekday: "long" }),
    full: date.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }),
  };
}

export default function LogDayModal({
  seriesList,
  topics,
  todayStr,
  yesterdayStr,
  defaultSeriesId = "",
  dimmed = false,
}: LogDayModalProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [dateStr, setDateStr] = useState(todayStr);
  const [entries, setEntries] = useState<EntryDraft[]>(() => [newEntry(defaultSeriesId)]);
  const [bulkSeriesId, setBulkSeriesId] = useState(defaultSeriesId);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [offer, setOffer] = useState<DebtOffer | null>(null);
  const entriesRef = useRef(entries);
  useEffect(() => {
    entriesRef.current = entries;
  }, [entries]);

  const revokePreviews = (list: EntryDraft[]) =>
    list.forEach((e) => e.photos.forEach((p) => URL.revokeObjectURL(p.preview)));

  const reset = () => {
    revokePreviews(entriesRef.current);
    setEntries([newEntry(defaultSeriesId)]);
    setBulkSeriesId(defaultSeriesId);
    setDateStr(todayStr);
    setError(null);
    setStatus(null);
  };

  const close = useCallback(() => {
    if (!isSaving) setOpen(false);
  }, [isSaving]);

  useEffect(() => () => revokePreviews(entriesRef.current), []);

  const updateEntry = (key: string, patch: Partial<EntryDraft>) =>
    setEntries((prev) => prev.map((e) => (e.key === key ? { ...e, ...patch } : e)));

  const applySeriesToAll = (seriesId: string) => {
    setBulkSeriesId(seriesId);
    setEntries((prev) => prev.map((e) => ({ ...e, seriesId })));
  };

  const addEntry = () => setEntries((prev) => [...prev, newEntry(bulkSeriesId)]);

  const removeEntry = (key: string) =>
    setEntries((prev) => {
      const target = prev.find((e) => e.key === key);
      if (target) revokePreviews([target]);
      const rest = prev.filter((e) => e.key !== key);
      return rest.length > 0 ? rest : [newEntry(bulkSeriesId)];
    });

  const addPhotos = (key: string, files: FileList | null) => {
    if (!files || files.length === 0) return;
    const drafts: PhotoDraft[] = Array.from(files)
      .filter((f) => f.type.startsWith("image/"))
      .map((file) => ({ id: nextKey(), file, preview: URL.createObjectURL(file) }));
    setEntries((prev) =>
      prev.map((e) => (e.key === key ? { ...e, photos: [...e.photos, ...drafts] } : e))
    );
  };

  const removePhoto = (entryKey: string, photoId: string) =>
    setEntries((prev) =>
      prev.map((e) => {
        if (e.key !== entryKey) return e;
        const gone = e.photos.find((p) => p.id === photoId);
        if (gone) URL.revokeObjectURL(gone.preview);
        return { ...e, photos: e.photos.filter((p) => p.id !== photoId) };
      })
    );

  const totalMinutes = entries.reduce((n, e) => n + (e.text.trim() ? e.minutes : 0), 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const filled = entries.filter((en) => en.text.trim());
    if (filled.length === 0) {
      setError("Describe what you did in at least one entry.");
      return;
    }
    if (entries.some((en) => !en.text.trim() && (en.photos.length > 0 || en.notes.trim() || en.minutes > 0))) {
      setError("Every entry with time, notes or photos needs a title too.");
      return;
    }

    setError(null);
    setIsSaving(true);
    try {
      const totalPhotos = filled.reduce((n, en) => n + en.photos.length, 0);
      const signature = totalPhotos > 0 ? await getUploadSignature() : null;

      let uploaded = 0;
      const payload = [];
      for (const en of filled) {
        const images: { url: string; publicId: string }[] = [];
        for (const photo of en.photos) {
          setStatus(`Uploading photo ${++uploaded} of ${totalPhotos}…`);
          const blob = await compressImage(photo.file);
          const form = new FormData();
          form.append("file", blob);
          form.append("api_key", signature!.apiKey);
          form.append("timestamp", String(signature!.timestamp));
          form.append("signature", signature!.signature);
          form.append("folder", signature!.folder);

          const res = await fetch(
            `https://api.cloudinary.com/v1_1/${signature!.cloudName}/image/upload`,
            { method: "POST", body: form }
          );
          if (!res.ok) {
            throw new Error("A photo failed to upload. Please try again.");
          }
          const json = await res.json();
          images.push({ url: json.secure_url, publicId: json.public_id });
        }
        payload.push({
          text: en.text,
          notes: en.notes || null,
          minutes: en.minutes,
          type: en.type,
          link: en.link || null,
          topicId: en.topicId || null,
          seriesId: en.seriesId || null,
          images,
        });
      }

      setStatus("Saving…");
      const debtOffer = await createDayEntries(dateStr, payload);
      reset();
      setOpen(false);
      router.refresh();
      if (debtOffer) setOffer(debtOffer);
    } catch (err: any) {
      setError(err.message || "Failed to save your entries");
    } finally {
      setIsSaving(false);
      setStatus(null);
    }
  };

  const { weekday, full } = describeDate(dateStr);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`inline-flex items-center justify-center gap-2 rounded-sm border px-4 py-2 text-sm transition-colors font-semibold tracking-wide cursor-pointer ${
          dimmed
            ? "border-emerald-900/40 dark:border-emerald-800/50 bg-emerald-50/40 dark:bg-emerald-950/20 text-emerald-800/70 dark:text-emerald-400/60 hover:text-emerald-800 dark:hover:text-emerald-300"
            : "border-emerald-900 dark:border-emerald-700 bg-emerald-800 dark:bg-emerald-700 text-white hover:bg-emerald-900 dark:hover:bg-emerald-800"
        }`}
        title={dimmed ? "Today already counts. Click to log more." : undefined}
      >
        {dimmed ? (
          <>✓ Logged today · add more</>
        ) : (
          <>
            <span className="text-base leading-none">+</span> Log your day
          </>
        )}
      </button>

      {offer && <DebtPaymentModal offer={offer} onClose={() => setOffer(null)} />}

      {open && (
        <ModalShell title="Log your day" subtitle={`${weekday}, ${full}`} onClose={close} busy={isSaving}>
          <form onSubmit={handleSubmit} className="flex flex-col min-h-0">
            <div className="overflow-y-auto p-5 space-y-5 custom-scrollbar">
              {error && (
                <div className="border border-red-200 dark:border-red-800/40 bg-red-50 dark:bg-red-950/20 text-red-800 dark:text-red-400 px-3 py-2.5 rounded-sm text-xs">
                  {error}
                </div>
              )}

              {/* Date + series for all */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <span className={labelClass}>Date</span>
                  <div className="flex rounded-sm border border-gray-300 dark:border-gray-700 overflow-hidden text-sm">
                    {[
                      { value: todayStr, label: "Today" },
                      { value: yesterdayStr, label: "Yesterday" },
                    ].map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setDateStr(opt.value)}
                        disabled={isSaving}
                        className={`flex-1 px-3 py-2 font-medium transition-colors cursor-pointer ${
                          dateStr === opt.value
                            ? "bg-gray-900 dark:bg-slate-700 text-white"
                            : "bg-white dark:bg-slate-900 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-slate-800"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label htmlFor="bulk-series" className={labelClass}>
                    Select series for all entries
                  </label>
                  <select
                    id="bulk-series"
                    value={bulkSeriesId}
                    onChange={(e) => applySeriesToAll(e.target.value)}
                    disabled={isSaving}
                    className={`${fieldClass} cursor-pointer`}
                  >
                    <option value="">No series</option>
                    {seriesList.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Entries */}
              <div className="space-y-4">
                {entries.map((entry, index) => (
                  <div
                    key={entry.key}
                    className="border border-gray-200 dark:border-gray-800 bg-gray-50/50 dark:bg-slate-800/30 rounded-sm p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-serif italic font-bold text-emerald-800 dark:text-emerald-450 text-sm">
                        Entry {index + 1}
                      </span>
                      {entries.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeEntry(entry.key)}
                          disabled={isSaving}
                          className="text-xs text-gray-400 dark:text-gray-500 hover:text-red-700 dark:hover:text-red-400 transition-colors cursor-pointer"
                        >
                          Remove
                        </button>
                      )}
                    </div>

                    <EntryFields
                      idPrefix={entry.key}
                      value={entry}
                      onChange={(patch) => updateEntry(entry.key, patch)}
                      topics={topics}
                      seriesList={seriesList}
                      disabled={isSaving}
                    />

                    <div>
                      <span className={labelClass}>Proof of work (optional)</span>
                      <label
                        className={`flex items-center justify-center gap-2 rounded-sm border border-dashed border-gray-300 dark:border-gray-700 px-3 py-2 text-xs font-medium text-gray-600 dark:text-gray-300 hover:border-emerald-700 dark:hover:border-emerald-500 transition-colors ${
                          isSaving ? "opacity-50" : "cursor-pointer"
                        }`}
                      >
                        📷 Add photos
                        <input
                          type="file"
                          accept="image/*"
                          multiple
                          disabled={isSaving}
                          className="sr-only"
                          onChange={(e) => {
                            addPhotos(entry.key, e.target.files);
                            e.target.value = "";
                          }}
                        />
                      </label>
                    </div>

                    {entry.photos.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {entry.photos.map((photo) => (
                          <div
                            key={photo.id}
                            className="relative rounded-sm overflow-hidden border border-gray-200 dark:border-gray-800"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={photo.preview} alt="Selected photo" className="w-20 h-16 object-cover" />
                            {!isSaving && (
                              <button
                                type="button"
                                onClick={() => removePhoto(entry.key, photo.id)}
                                className="absolute top-0.5 right-0.5 w-5 h-5 flex items-center justify-center rounded-full bg-black/70 text-white text-xs leading-none cursor-pointer"
                                aria-label="Remove photo"
                              >
                                &times;
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}

                <button
                  type="button"
                  onClick={addEntry}
                  disabled={isSaving}
                  className="w-full rounded-sm border border-dashed border-gray-300 dark:border-gray-700 py-2.5 text-xs font-semibold text-gray-600 dark:text-gray-300 hover:border-emerald-700 dark:hover:border-emerald-500 hover:text-emerald-800 dark:hover:text-emerald-450 transition-colors cursor-pointer"
                >
                  + Add another entry
                </button>
              </div>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between gap-3 border-t border-gray-100 dark:border-gray-800 p-4">
              <span className="text-xs text-gray-500 dark:text-gray-400 italic font-serif">
                {status ?? `This form: ${formatMinutes(totalMinutes)}`}
              </span>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={close}
                  disabled={isSaving}
                  className="px-4 py-2 text-xs font-semibold text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2 text-xs font-semibold text-white bg-emerald-800 hover:bg-emerald-900 dark:bg-emerald-700 dark:hover:bg-emerald-800 rounded-sm disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {isSaving ? "Saving…" : "Save entries"}
                </button>
              </div>
            </div>
          </form>
        </ModalShell>
      )}
    </>
  );
}
