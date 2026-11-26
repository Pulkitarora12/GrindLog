export type EntryTypeValue =
  | "STUDY"
  | "PROBLEM"
  | "CONTEST"
  | "UPSOLVE"
  | "PROJECT"
  | "REVISION"
  | "OTHER";

export const ENTRY_TYPES: { value: EntryTypeValue; label: string }[] = [
  { value: "STUDY", label: "Study" },
  { value: "PROBLEM", label: "Problem solving" },
  { value: "CONTEST", label: "Contest" },
  { value: "UPSOLVE", label: "Upsolve" },
  { value: "PROJECT", label: "Project" },
  { value: "REVISION", label: "Revision" },
  { value: "OTHER", label: "Other" },
];

export const entryTypeLabel = (t: string) =>
  ENTRY_TYPES.find((x) => x.value === t)?.label ?? t;

export interface EntryImageView {
  id: string;
  url: string;
}

export interface DayEntryView {
  id: string;
  date: string; // YYYY-MM-DD
  text: string;
  notes: string | null;
  minutes: number;
  type: EntryTypeValue;
  link: string | null;
  topicId: string | null;
  topicName: string | null;
  seriesId: string | null;
  seriesName: string | null;
  images: EntryImageView[];
}

export interface HeatmapDay {
  count: number; // heat level 1-4
  minutes: number;
  entries: DayEntryView[];
}

export type HeatmapData = Record<string, HeatmapDay>;

export interface NewEntryInput {
  text: string;
  notes: string | null;
  minutes: number;
  type: EntryTypeValue;
  link: string | null;
  topicId: string | null;
  seriesId: string | null;
  images: { url: string; publicId: string }[];
}

export interface EntryUpdateInput {
  text: string;
  notes: string | null;
  minutes: number;
  type: EntryTypeValue;
  link: string | null;
  topicId: string | null;
  seriesId: string | null;
}

export interface Option {
  id: string;
  name: string;
}

/** What the "apply surplus to debt" popup needs after saving a day. */
export interface DebtOffer {
  date: string;
  availableMinutes: number; // surplus not yet applied, capped by what is owed
  owedMinutes: number;
}
