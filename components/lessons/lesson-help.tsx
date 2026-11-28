"use client";

import Link from "next/link";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { activeChoice, loadKeys } from "@/lib/ai/keys";
import { TutorChatMessage } from "@/components/tutor-chat-message";
import { ChatPrivacyNote } from "@/components/chat-privacy-note";
import { useLesson } from "@/components/lessons/runtime";

type Choice = ReturnType<typeof activeChoice>;

/** Floating "Ask about this step" panel. Uses the learner's own API key. */
export function LessonHelp({ lessonId, lessonTitle }: { lessonId: string; lessonTitle: string }) {
  const { currentStep } = useLesson();
  const [open, setOpen] = useState(false);
  const [choice, setChoice] = useState<Choice>(null);
  const [input, setInput] = useState("");
  // Read by the transport at request time (kept outside render).
  const [store] = useState(() => {
    let current = { choice: null as Choice, step: 0 };
    return {
      get: () => current,
      set: (next: typeof current) => {
        current = next;
      },
    };
  });
  useEffect(() => {
    store.set({ choice, step: currentStep });
  }, [store, choice, currentStep]);

  useEffect(() => {
    setChoice(activeChoice(loadKeys()));
  }, [open]);

  const [transport] = useState(
    () =>
      new DefaultChatTransport({
        api: "/api/lesson-help",
        fetch: async (input, init) => {
          const res = await fetch(input, init);
          if (!res.ok) {
            let message = `Help request failed (HTTP ${res.status}).`;
            try {
              const json = (await res.clone().json()) as { error?: unknown };
              if (typeof json.error === "string") message = json.error;
            } catch {}
            throw new Error(message);
          }
          return res;
        },
        body: () => {
          const { choice: c, step } = store.get();
          if (!c) throw new Error("No API key configured.");
          return { ...c, lessonId, step };
        },
      }),
  );
  const { messages, sendMessage, status, error } = useChat({ transport, id: `help:${lessonId}` });
  const busy = status === "submitted" || status === "streaming";
  const bottom = useRef<HTMLDivElement>(null);
  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "end" });
  }, [messages]);

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!input.trim() || busy) return;
    void sendMessage({ text: input });
    setInput("");
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="fixed bottom-5 right-5 z-30 rounded-full bg-neutral-900 px-4 py-2.5 text-sm font-medium text-white shadow-lg transition hover:bg-neutral-700 dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200"
      >
        {open ? "Close help" : "Ask about this step"}
      </button>
      {open && (
        <div className="fixed inset-x-3 bottom-20 z-30 flex max-h-[70vh] flex-col overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-2xl sm:inset-x-auto sm:right-5 sm:w-[420px] dark:border-neutral-800 dark:bg-neutral-950">
          <div className="border-b border-neutral-200 px-4 py-2.5 dark:border-neutral-800">
            <p className="text-sm font-semibold">Ask about step {currentStep + 1}</p>
            <p className="truncate text-xs text-neutral-500">{lessonTitle}</p>
          </div>
          <div className="flex-1 space-y-3 overflow-y-auto px-4 py-3">
            {!choice ? (
              <p className="text-sm text-neutral-600 dark:text-neutral-400">
                The helper uses your own AI provider key.{" "}
                <Link href="/settings" className="underline">
                  Add one in Settings
                </Link>
                .
              </p>
            ) : messages.length === 0 ? (
              <p className="text-sm text-neutral-500">
                Stuck or curious? Ask anything about this step. The helper sees the step you&apos;re on and won&apos;t just hand you exercise answers.
              </p>
            ) : (
              messages.map((m, i) => (
                <TutorChatMessage
                  key={m.id}
                  id={m.id}
                  role={m.role}
                  parts={m.parts}
                  isStreaming={status === "streaming" && i === messages.length - 1 && m.role === "assistant"}
                />
              ))
            )}
            {error && <p className="text-sm text-rose-600">{error.message}</p>}
            <div ref={bottom} />
          </div>
          {choice && (
            <form onSubmit={onSubmit} className="space-y-1.5 border-t border-neutral-200 px-3 py-2.5 dark:border-neutral-800">
              <div className="flex gap-2">
                <input
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Why do we multiply here?"
                  className="flex-1 rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-sm dark:border-neutral-700 dark:bg-neutral-900"
                />
                <button
                  type="submit"
                  disabled={busy || !input.trim()}
                  className="rounded-md bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50"
                >
                  Ask
                </button>
              </div>
              <ChatPrivacyNote />
            </form>
          )}
        </div>
      )}
    </>
  );
}
