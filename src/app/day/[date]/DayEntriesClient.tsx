"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import EntryList from "@/components/EntryList";
import type { EditOptions } from "@/components/EditEntryModal";
import { deleteDayEntry } from "@/app/actions";
import type { DayEntryView } from "@/lib/types";

export default function DayEntriesClient({
  entries,
  editOptions,
}: {
  entries: DayEntryView[];
  editOptions?: EditOptions;
}) {
  const router = useRouter();
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this entry and its photos?")) return;
    setDeletingId(id);
    try {
      await deleteDayEntry(id);
      router.refresh();
    } catch (err: any) {
      alert(err.message || "Failed to delete");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <EntryList
      entries={entries}
      notesMode="full"
      editOptions={editOptions}
      onDelete={editOptions ? handleDelete : undefined}
      deletingId={deletingId}
    />
  );
}
