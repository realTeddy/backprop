import { memo } from "react";
import type { UIMessage } from "ai";
import { TutorMessageContent } from "@/components/tutor-message-content";
import { TutorInlinePyodideSections } from "@/components/tutor-inline-pyodide-sections";
import { splitTutorMessageParts } from "@/lib/ai/tutor-message-parts";

export type TutorChatMessageProps = {
  id: string;
  role: UIMessage["role"];
  parts: UIMessage["parts"];
  isStreaming: boolean;
};

function PureTutorChatMessage(props: TutorChatMessageProps) {
  const { text, pyodideSections } = splitTutorMessageParts(
    props.role,
    props.parts,
  );
  const isUser = props.role === "user";

  return (
    <div
      className={`rounded-lg px-4 py-3 text-sm ${
        isUser
          ? "ml-auto max-w-[80%] bg-neutral-900 text-white dark:bg-white dark:text-neutral-900"
          : "max-w-[80%] bg-neutral-100 text-neutral-900 dark:bg-neutral-900 dark:text-neutral-100"
      }`}
    >
      {text ? (
        <TutorMessageContent
          text={text}
          isStreaming={props.role === "assistant" && props.isStreaming}
        />
      ) : null}
      {props.role === "assistant" && pyodideSections.length > 0 ? (
        <TutorInlinePyodideSections
          messageId={props.id}
          sections={pyodideSections}
        />
      ) : null}
    </div>
  );
}

export const TutorChatMessage = memo(
  PureTutorChatMessage,
  (prev, next) =>
    prev.id === next.id &&
    prev.role === next.role &&
    prev.parts === next.parts &&
    prev.isStreaming === next.isStreaming,
);
