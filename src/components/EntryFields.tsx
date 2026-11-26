"use client";

import React, { useState } from "react";
import Markdown from "./Markdown";
import { ENTRY_TYPES, type EntryTypeValue, type Option } from "@/lib/types";

export interface EntryFieldsValue {
  text: string;
  notes: string;
  minutes: number;
  type: EntryTypeValue;
  link: string;
  topicId: string;
  seriesId: string;
}

export const emptyEntryFields = (seriesId = ""): EntryFieldsValue => ({
  text: "",
  notes: "",
  minutes: 0,
  type: "STUDY",
  link: "",
  topicId: "",
  seriesId,
});

export const labelClass =
  "block text-[10px] font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500 mb-1";
export const fieldClass =
  "w-full rounded-sm border border-gray-300 dark:border-gray-700 px-3 py-2 text-sm bg-white dark:bg-slate-900 text-gray-900 dark:text-gray-100 focus:border-gray-900 dark:focus:border-gray-100 focus:outline-none disabled:opacity-60";

interface EntryFieldsProps {
  idPrefix: string;
  value: EntryFieldsValue;
  onChange: (patch: Partial<EntryFieldsValue>) => void;
  topics: Option[];
  seriesList: Option[];
  disabled?: boolean;
  minutesLocked?: boolean;
}

/** Title, topic, type, time, link, series and Markdown notes for one entry. */
export default function EntryFields({
  idPrefix,
  value,
  onChange,
  topics,
  seriesList,
  disabled = false,
  minutesLocked = false,
}: EntryFieldsProps) {
  const [preview, setPreview] = useState(false);
  const hours = Math.floor(value.minutes / 60);
  const mins = value.minutes % 60;

  const setTime = (h: number, m: number) => {
    const safeH = Math.max(0, Math.min(24, Math.floor(h || 0)));
    const safeM = Math.max(0, Math.min(59, Math.floor(m || 0)));
    onChange({ minutes: Math.min(24 * 60, safeH * 60 + safeM) });
  };

  return (
    <div className="space-y-3">
      <div>
        <label htmlFor={`${idPrefix}-text`} className={labelClass}>
          What did you do?
        </label>
        <input
          id={`${idPrefix}-text`}
          type="text"
          placeholder="e.g. Process scheduling: FCFS, SJF, Round Robin"
          value={value.text}
          onChange={(e) => onChange({ text: e.target.value })}
          disabled={disabled}
          maxLength={300}
          className={fieldClass}
        />
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="col-span-2 sm:col-span-1">
          <label htmlFor={`${idPrefix}-topic`} className={labelClass}>
            Topic
          </label>
          <select
            id={`${idPrefix}-topic`}
            value={value.topicId}
            onChange={(e) => onChange({ topicId: e.target.value })}
            disabled={disabled}
            className={`${fieldClass} cursor-pointer`}
          >
            <option value="">No topic</option>
            {topics.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </div>
        <div className="col-span-2 sm:col-span-1">
          <label htmlFor={`${idPrefix}-type`} className={labelClass}>
            Type
          </label>
          <select
            id={`${idPrefix}-type`}
            value={value.type}
            onChange={(e) => onChange({ type: e.target.value as EntryTypeValue })}
            disabled={disabled}
            className={`${fieldClass} cursor-pointer`}
          >
            {ENTRY_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </div>
        <div className="col-span-2">
          <span className={labelClass}>
            Time spent{minutesLocked ? " (locked: day is closed)" : ""}
          </span>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <input
                type="number"
                min={0}
                max={24}
                inputMode="numeric"
                aria-label="Hours"
                value={hours}
                onChange={(e) => setTime(Number(e.target.value), mins)}
                disabled={disabled || minutesLocked}
                className={`${fieldClass} pr-7`}
              />
              <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-gray-400">h</span>
            </div>
            <div className="relative flex-1">
              <input
                type="number"
                min={0}
                max={59}
                step={5}
                inputMode="numeric"
                aria-label="Minutes"
                value={mins}
                onChange={(e) => setTime(hours, Number(e.target.value))}
                disabled={disabled || minutesLocked}
                className={`${fieldClass} pr-9`}
              />
              <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-gray-400">min</span>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label htmlFor={`${idPrefix}-link`} className={labelClass}>
            Link (optional)
          </label>
          <input
            id={`${idPrefix}-link`}
            type="url"
            placeholder="https://leetcode.com/problems/..."
            value={value.link}
            onChange={(e) => onChange({ link: e.target.value })}
            disabled={disabled}
            className={fieldClass}
          />
        </div>
        <div>
          <label htmlFor={`${idPrefix}-series`} className={labelClass}>
            Series (optional)
          </label>
          <select
            id={`${idPrefix}-series`}
            value={value.seriesId}
            onChange={(e) => onChange({ seriesId: e.target.value })}
            disabled={disabled}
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

      <div>
        <div className="flex items-center justify-between mb-1">
          <label htmlFor={`${idPrefix}-notes`} className={`${labelClass} mb-0`}>
            Notes / summary (Markdown)
          </label>
          <div className="flex text-[10px] font-semibold border border-gray-200 dark:border-gray-700 rounded-sm overflow-hidden">
            {["Write", "Preview"].map((tab) => {
              const isActive = (tab === "Preview") === preview;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setPreview(tab === "Preview")}
                  className={`px-2 py-0.5 cursor-pointer ${
                    isActive
                      ? "bg-gray-900 dark:bg-slate-700 text-white"
                      : "text-gray-500 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-slate-800"
                  }`}
                >
                  {tab}
                </button>
              );
            })}
          </div>
        </div>
        {preview ? (
          <div className="min-h-[140px] rounded-sm border border-gray-200 dark:border-gray-800 px-3 py-2 bg-white dark:bg-slate-900">
            {value.notes.trim() ? (
              <Markdown>{value.notes}</Markdown>
            ) : (
              <p className="text-xs italic text-gray-400">Nothing to preview.</p>
            )}
          </div>
        ) : (
          <textarea
            id={`${idPrefix}-notes`}
            rows={6}
            placeholder={"Explain what you learned in your own words.\n\n## Key idea\n- ...\n\n## What confused me\n- ..."}
            value={value.notes}
            onChange={(e) => onChange({ notes: e.target.value })}
            disabled={disabled}
            className={`${fieldClass} resize-y font-mono text-[13px]`}
          />
        )}
      </div>
    </div>
  );
}
