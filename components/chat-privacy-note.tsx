/** Shown under every chat composer: chats are stored unencrypted. */
export function ChatPrivacyNote() {
  return (
    <p className="text-xs text-neutral-500 dark:text-neutral-400">
      Chats are saved as plain text and sent to your AI provider. Don&apos;t share
      anything sensitive (passwords, keys, personal details).
    </p>
  );
}
