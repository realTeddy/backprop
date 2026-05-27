import { describe, expect, it } from "vitest";
import type { UIMessage } from "ai";

describe("shouldMessageBeStreaming", () => {
  it("only marks the final assistant message as streaming when status is streaming", async () => {
    const { shouldMessageBeStreaming } = await import("@/components/tutor-chat");

    const messages: UIMessage[] = [
      { id: "msg-1", role: "user", parts: [{ type: "text", text: "Hello", state: "done" }] },
      { id: "msg-2", role: "assistant", parts: [{ type: "text", text: "First response", state: "done" }] },
      { id: "msg-3", role: "user", parts: [{ type: "text", text: "Tell me more", state: "done" }] },
      { id: "msg-4", role: "assistant", parts: [{ type: "text", text: "Second response", state: "done" }] },
    ];
    const status = "streaming";

    // msg-1 (user) should not be streaming
    expect(shouldMessageBeStreaming(messages[0], 0, messages, status)).toBe(false);

    // msg-2 (assistant, not last) should not be streaming
    expect(shouldMessageBeStreaming(messages[1], 1, messages, status)).toBe(false);

    // msg-3 (user) should not be streaming
    expect(shouldMessageBeStreaming(messages[2], 2, messages, status)).toBe(false);

    // msg-4 (assistant, last) should be streaming
    expect(shouldMessageBeStreaming(messages[3], 3, messages, status)).toBe(true);
  });

  it("marks no messages as streaming when status is not streaming", async () => {
    const { shouldMessageBeStreaming } = await import("@/components/tutor-chat");

    const messages: UIMessage[] = [
      { id: "msg-1", role: "user", parts: [{ type: "text", text: "Hello", state: "done" }] },
      { id: "msg-2", role: "assistant", parts: [{ type: "text", text: "First response", state: "done" }] },
      { id: "msg-3", role: "user", parts: [{ type: "text", text: "Tell me more", state: "done" }] },
      { id: "msg-4", role: "assistant", parts: [{ type: "text", text: "Second response", state: "done" }] },
    ];
    const status = "idle";

    // All messages should have isStreaming=false when status is not "streaming"
    expect(shouldMessageBeStreaming(messages[1], 1, messages, status)).toBe(false);
    expect(shouldMessageBeStreaming(messages[3], 3, messages, status)).toBe(false);
  });

  it("does not mark user messages as streaming even if they are last", async () => {
    const { shouldMessageBeStreaming } = await import("@/components/tutor-chat");

    const messages: UIMessage[] = [
      { id: "msg-1", role: "assistant", parts: [{ type: "text", text: "Hello", state: "done" }] },
      { id: "msg-2", role: "user", parts: [{ type: "text", text: "User message last", state: "done" }] },
    ];
    const status = "streaming";

    // msg-1 (assistant, not last) should not be streaming
    expect(shouldMessageBeStreaming(messages[0], 0, messages, status)).toBe(false);

    // msg-2 (user, last) should not be streaming because it's a user message
    expect(shouldMessageBeStreaming(messages[1], 1, messages, status)).toBe(false);
  });
});
