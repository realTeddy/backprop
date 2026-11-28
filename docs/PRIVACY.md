# Privacy Policy

_Last updated: 2026-04-26_

Backprop is a personal learning tool. The owner is currently the only user.
This policy describes what data Backprop collects and how it is handled.

## What we store

When you sign in with Google, Supabase records your email and a stable user
id (a UUID). We attach the following to that user id:

- **Profile**: display name (from your Google account) and account creation
  date.
- **Onboarding responses**: goals, time commitment, learning style,
  self-described pain points, and any prior-knowledge notes you provide.
- **Mastery scores**: a 0–100 score per curriculum topic plus the timestamp
  it was last practiced.
- **Assessments**: prompts and your responses for diagnostic questions and
  exercises.
- **Tutor sessions and messages**: each chat with the AI helper, stored as
  plain text (not encrypted) so the curriculum can be adapted to you. Don't
  put anything sensitive in a chat. Your AI provider also sees every message.
- **Lesson activity**: lessons started and finished, each exercise answer
  (right or wrong), hints and solutions revealed, and questions you ask the
  AI helper. This drives your mastery scores and is used to adapt lessons.
- **Code submissions**: code you run inside the app, plus its result.

## What we do **not** store

- **API keys.** Your provider API key (OpenAI, Anthropic, Google, or
  GitHub Copilot) lives in your browser's `localStorage` only. The key is
  sent with each tutor request to a thin proxy on our server, which forwards
  it to the provider and then discards it. It is never written to our
  database, never logged, and never shared.
- **Provider responses outside the chat.** We do not log or persist anything
  beyond what is described above. The provider you choose has its own
  privacy policy that governs how it handles your prompts.

## Where data lives

- **Supabase** (Postgres + Auth) hosted in the region you selected when you
  created the project. Row-level security policies ensure each authenticated
  user can only read or write their own rows.

## Your controls

- **Export.** `Settings → Your data → Download export` returns a single JSON
  file containing all of the above (including tutor messages and lesson activity).
- **Delete.** `Settings → Your data → Delete my account` deletes your
  Supabase auth user. All rows in our public schema cascade with that
  delete, including tutor history. The action is immediate and cannot be
  reversed.

## Cookies

Supabase Auth uses HTTP-only cookies to track your session. We do not set
any tracking or analytics cookies.

## Contact

This is a personal project. If you have a question about your data, email
the owner at the address listed in the GitHub repository.
