"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  createSubtopic,
  createTopic,
  deleteSubtopic,
  deleteTopic,
  renameSubtopic,
  renameTopic,
  setSubtopicDone,
} from "@/app/actions";

interface SubtopicRow {
  id: string;
  name: string;
  done: boolean;
}

interface TopicRow {
  id: string;
  name: string;
  entryCount: number;
  subtopics: SubtopicRow[];
}

const inputClass =
  "flex-1 min-w-0 rounded-sm border border-gray-300 dark:border-gray-700 px-3 py-2 text-sm bg-white dark:bg-slate-900";
const addBtn =
  "px-4 py-2 text-xs font-semibold text-white bg-emerald-800 dark:bg-emerald-700 rounded-sm disabled:opacity-50 cursor-pointer";

export default function TopicsClient({ topics, isAdmin }: { topics: TopicRow[]; isAdmin: boolean }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [subName, setSubName] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(topics[0]?.id ?? null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const selected = topics.find((t) => t.id === selectedId) ?? null;
  const doneCount = selected?.subtopics.filter((s) => s.done).length ?? 0;

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      router.refresh();
    } catch (err: any) {
      setError(err.message || "Something went wrong");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {error && <p className="text-xs text-red-700 dark:text-red-400">{error}</p>}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
        {/* Topics (left) */}
        <section className="space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500">Topics</h2>
          {isAdmin && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              run(async () => {
                await createTopic(name);
                setName("");
              });
            }}
            className="flex gap-2"
          >
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="New topic, e.g. Kafka"
              disabled={busy}
              className={inputClass}
            />
            <button type="submit" disabled={busy || !name.trim()} className={addBtn}>
              Add
            </button>
          </form>
          )}

          <ul className="divide-y divide-gray-100 dark:divide-gray-800 border border-gray-200 dark:border-gray-800 rounded-sm bg-white dark:bg-slate-900">
            {topics.map((t) => {
              const isSel = t.id === selectedId;
              return (
                <li
                  key={t.id}
                  className={`flex items-center justify-between gap-3 px-4 py-2.5 text-sm ${
                    isSel ? "bg-emerald-50/60 dark:bg-emerald-950/20 border-l-2 border-l-emerald-600" : ""
                  }`}
                >
                  <span className="min-w-0 truncate">
                    {t.name}{" "}
                    <span className="text-xs text-gray-400">
                      ({t.subtopics.length} sub · {t.entryCount} entr{t.entryCount === 1 ? "y" : "ies"})
                    </span>
                  </span>
                  <span className="flex gap-3 text-xs font-semibold shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedId(t.id);
                        setSubName("");
                      }}
                      className={`cursor-pointer ${
                        isSel ? "text-emerald-700 dark:text-emerald-400" : "text-gray-500 hover:text-gray-900 dark:hover:text-gray-100"
                      }`}
                    >
                      View →
                    </button>
                    {isAdmin && (
                    <>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        const next = prompt("Rename topic", t.name);
                        if (next && next.trim() !== t.name) run(() => renameTopic(t.id, next));
                      }}
                      className="text-gray-500 hover:text-gray-900 dark:hover:text-gray-100 cursor-pointer"
                    >
                      Rename
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        if (
                          confirm(
                            `Delete "${t.name}" and its ${t.subtopics.length} subtopics? Entries keep existing without a topic.`
                          )
                        ) {
                          run(() => deleteTopic(t.id));
                        }
                      }}
                      className="text-red-600 dark:text-red-400 hover:underline cursor-pointer"
                    >
                      Delete
                    </button>
                    </>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>

        {/* Subtopics (right) */}
        <section className="space-y-3 md:sticky md:top-4">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500">
            {selected ? (
              <>
                Subtopics of <span className="text-gray-900 dark:text-gray-100">{selected.name}</span>
                {selected.subtopics.length > 0 && ` · ${doneCount}/${selected.subtopics.length} done`}
              </>
            ) : (
              "Subtopics"
            )}
          </h2>

          {!selected ? (
            <p className="text-sm italic font-serif text-gray-400">Click View on a topic to see its subtopics.</p>
          ) : (
            <>
              {isAdmin && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  run(async () => {
                    await createSubtopic(selected.id, subName);
                    setSubName("");
                  });
                }}
                className="flex gap-2"
              >
                <input
                  value={subName}
                  onChange={(e) => setSubName(e.target.value)}
                  placeholder={`New subtopic under ${selected.name}`}
                  disabled={busy}
                  className={inputClass}
                />
                <button type="submit" disabled={busy || !subName.trim()} className={addBtn}>
                  Add
                </button>
              </form>
              )}

              {selected.subtopics.length > 0 && (
                <ul className="divide-y divide-gray-100 dark:divide-gray-800 border border-gray-200 dark:border-gray-800 rounded-sm bg-white dark:bg-slate-900">
                  {selected.subtopics.map((s) => (
                    <li key={s.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                      <label className="flex items-center gap-2.5 min-w-0 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={s.done}
                          disabled={busy || !isAdmin}
                          onChange={(e) => run(() => setSubtopicDone(s.id, e.target.checked))}
                          className="accent-emerald-700 cursor-pointer"
                        />
                        <span className={`truncate ${s.done ? "line-through text-gray-400" : ""}`}>{s.name}</span>
                      </label>
                      {isAdmin && (
                      <span className="flex gap-3 text-xs font-semibold shrink-0">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            const next = prompt("Rename subtopic", s.name);
                            if (next && next.trim() !== s.name) run(() => renameSubtopic(s.id, next));
                          }}
                          className="text-gray-500 hover:text-gray-900 dark:hover:text-gray-100 cursor-pointer"
                        >
                          Rename
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            if (confirm(`Delete "${s.name}"?`)) run(() => deleteSubtopic(s.id));
                          }}
                          className="text-red-600 dark:text-red-400 hover:underline cursor-pointer"
                        >
                          Delete
                        </button>
                      </span>
                      )}
                    </li>
                  ))}
                </ul>
              )}

              {selected.subtopics.length === 0 && (
                <p className="text-sm italic font-serif text-gray-400">{isAdmin ? "No subtopics yet. Add the first one above." : "No subtopics yet."}</p>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
