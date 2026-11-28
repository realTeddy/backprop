"use client";

import { ChatPrivacyNote } from "@/components/chat-privacy-note";
import Link from "next/link";
import type { UIMessage } from "ai";
import { useChat } from "@ai-sdk/react";
import { useEffect, useState, type FormEvent } from "react";
import { activeChoice, loadKeys } from "@/lib/ai/keys";
import type { ProviderId } from "@/lib/ai/providers";
import { TutorChatMessage } from "@/components/tutor-chat-message";
import { createTutorChatTransport, type TutorMode } from "@/lib/ai/tutor-transport";
import type { TutorInlinePyodideCapability } from "@/lib/ai/tutor-inline-pyodide";
import { splitTutorMessageParts } from "@/lib/ai/tutor-message-parts";
import { findTopicCompletion } from "@/lib/ai/topic-completion";

type Mode = TutorMode;

export function shouldMessageBeStreaming(
  message: UIMessage,
  messageIndex: number,
  allMessages: UIMessage[],
  status: string,
): boolean {
  return (
    status === "streaming" &&
    messageIndex === allMessages.length - 1 &&
    message.role === "assistant"
  );
}

export function TutorChat(props: {
  mode: Mode;
  topicId?: string | null;
  capability?: TutorInlinePyodideCapability | null;
  initialUserMessage?: string;
  initialMessages?: UIMessage[];
  initialSessionId?: string | null;
  onAssistantMessage?: (text: string) => void;
  /** Render a past (closed) thread without a composer. */
  readOnly?: boolean;
}) {
  const {
    mode,
    topicId,
    capability,
    initialUserMessage,
    initialMessages = [],
    initialSessionId = null,
    onAssistantMessage,
    readOnly = false,
  } = props;
  const [choice, setChoice] = useState<{
    provider: ProviderId;
    model: string;
    apiKey: string;
  } | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [sessionId] = useState(() =>
    initialSessionId ??
      (typeof crypto !== "undefined" ? crypto.randomUUID() : null),
  );
  const [choiceStore] = useState(() => {
    let current: {
      provider: ProviderId;
      model: string;
      apiKey: string;
    } | null = null;

    return {
      get: () => current,
      set: (value: typeof current) => {
        current = value;
      },
    };
  });

  useEffect(() => {
    choiceStore.set(choice);
  }, [choice, choiceStore]);

  useEffect(() => {
    setChoice(activeChoice(loadKeys()));
    setHydrated(true);
  }, []);

  const [transport] = useState(() =>
    createTutorChatTransport({
      getChoice: choiceStore.get,
      mode,
      topicId,
      sessionId,
      capability,
    }),
  );

  const { messages, sendMessage, status, error } = useChat({
    transport,
    id: sessionId ?? undefined,
    messages: initialMessages,
  });

  const [input, setInput] = useState("");

  // Kick the session off with an initial user message once we have a key.
  const [seeded, setSeeded] = useState(false);
  useEffect(() => {
    if (readOnly || !hydrated || !choice || seeded || !initialUserMessage) return;
    setSeeded(true);
    void sendMessage({ text: initialUserMessage });
  }, [readOnly, hydrated, choice, seeded, initialUserMessage, sendMessage]);

  const topicClosed = messages.some(
    (m) => m.role === "assistant" && findTopicCompletion(m.parts) !== null,
  );

  useEffect(() => {
    if (!onAssistantMessage) return;
    const last = messages[messages.length - 1];
    if (last?.role !== "assistant") return;
    const { text } = splitTutorMessageParts(last.role, last.parts);
    if (text) onAssistantMessage(text);
  }, [messages, onAssistantMessage]);

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!input.trim()) return;
    void sendMessage({ text: input });
    setInput("");
  }

  if (!hydrated) {
    return <p className="text-sm text-neutral-500">Loading…</p>;
  }

  if (!choice && !readOnly) {
    return (
      <div className="rounded-md border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
        No API key configured.{" "}
        <Link href="/settings" className="font-medium underline">
          Add one in Settings
        </Link>{" "}
        to start a tutor session.
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="space-y-4">
        {messages.map((m, index) => (
          <TutorChatMessage
            key={m.id}
            id={m.id}
            role={m.role}
            parts={m.parts}
            isStreaming={shouldMessageBeStreaming(m, index, messages, status)}
          />
        ))}
        {(status === "submitted" || status === "streaming") && (
          <p className="text-xs text-neutral-500">…</p>
        )}
      </div>

      {error && (
        <p className="rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
          {error.message}
        </p>
      )}

      {readOnly ? null : topicClosed ? (
        <p className="border-t border-neutral-200 pt-4 text-sm text-neutral-600 dark:border-neutral-800 dark:text-neutral-400">
          This topic&apos;s thread is closed. Pick your next topic above, or{" "}
          <Link href={`/learn/${topicId ?? ""}?review=1`} className="underline">
            start a fresh review thread
          </Link>
          .
        </p>
      ) : (
      <div className="space-y-2">
      <form
        onSubmit={onSubmit}
        className="flex items-end gap-2 border-t border-neutral-200 pt-4 dark:border-neutral-800"
      >
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Reply…"
          rows={2}
          className="flex-1 resize-y rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm dark:border-neutral-700 dark:bg-neutral-900"
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
              e.preventDefault();
              (e.currentTarget.form as HTMLFormElement).requestSubmit();
            }
          }}
        />
        <button
          type="submit"
          disabled={
            status === "submitted" || status === "streaming" || !input.trim()
          }
          className="rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-700 disabled:opacity-50 dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200"
        >
          Send
        </button>
      </form>
      <ChatPrivacyNote />
      </div>
      )}
    </div>
  );
}
