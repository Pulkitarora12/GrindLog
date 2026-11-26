import { redirect } from "next/navigation";
import { getTopics } from "@/app/actions";
import { isAuthorized } from "@/lib/auth";
import TopicsClient from "./TopicsClient";

export const revalidate = 0;

export default async function TopicsPage() {
  if (!(await isAuthorized())) redirect("/login");
  const topics = await getTopics();

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <header className="border-b border-gray-200 dark:border-gray-800 pb-5">
        <h1 className="font-serif text-3xl font-bold tracking-tight text-gray-900 dark:text-gray-100">Topics</h1>
        <p className="text-sm text-gray-500 dark:text-gray-400 font-serif italic mt-1">
          Subjects you tag entries with, and the concepts under each. Add, rename or remove as the plan changes.
        </p>
      </header>
      <TopicsClient
        topics={topics.map((t) => ({
          id: t.id,
          name: t.name,
          entryCount: t._count.entries,
          subtopics: t.subtopics.map((s) => ({ id: s.id, name: s.name, done: s.done })),
        }))}
      />
    </div>
  );
}
