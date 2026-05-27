# Shared Streamdown Renderer Design

## Goal

Adopt a shared Streamdown-based renderer for streamed AI/message content so active assistant responses no longer force full-message markdown and math reprocessing on every chunk. The first rollout target is tutor chat, but the resulting component must be reusable by other streamed message surfaces.

## Problem

Today tutor message rendering runs through `react-markdown` with `remark-gfm`, `remark-math`, `remark-breaks`, and `rehype-katex` in `components/tutor-message-content.tsx`. While a response streams, the active assistant message is reparsed in full on each update. That keeps the hot path on the browser main thread and causes CPU spikes, UI stalls, and occasional browser kill-tab warnings.

## Decision

Introduce a shared renderer wrapper around `streamdown` and make it the only component that knows about the streaming markdown implementation. The wrapper will preserve current output as closely as possible, including math normalization and existing prose styling hooks, while shifting the streaming hot path to block-level incremental rendering.

## Scope

### In scope

- Add a shared Streamdown-backed markdown/message renderer component.
- Migrate tutor chat to the shared renderer first.
- Preserve current markdown and math behavior as closely as practical.
- Memoize tutor message rows so completed messages stop re-rendering during stream updates.
- Keep the new renderer reusable for other AI/message surfaces.

### Out of scope

- Rewriting chat transport, message storage, or stream protocol handling.
- Changing tutor message splitting, tool extraction, or Pyodide section behavior.
- General chat virtualization work in this change.
- Broad visual restyling of message content.

## Architecture

### Shared wrapper

Create a shared component such as `components/markdown-message.tsx` that:

- accepts the rendered text plus a minimal render API such as `text`, `isStreaming`, `allowMath`, and optional class name overrides
- normalizes tutor-style math delimiters before rendering
- owns Streamdown setup, plugin wiring, and any compatibility shims
- exposes a stable, feature-level API so callers do not import Streamdown directly

This component is the single integration point for streaming markdown rendering. Future AI/message surfaces should consume the wrapper rather than building their own markdown setup.

### Tutor adapter

`components/tutor-message-content.tsx` becomes a thin adapter around the shared wrapper. It keeps tutor-specific class names and display defaults but delegates markdown rendering behavior to the shared component.

### Message row memoization

`components/tutor-chat.tsx` should memoize individual message rows so completed messages do not re-render while the latest assistant message grows. The active streaming message will still update, but settled messages should stay cold unless their own props change.

## Data Flow

1. `useChat` updates the message list as stream chunks arrive.
2. Tutor message splitting remains in `splitTutorMessageParts`.
3. Each message row renders through a memoized message component.
4. Text content flows into the shared wrapper with `isStreaming` for the actively streaming assistant message.
5. The shared wrapper renders through Streamdown for both streaming and settled states so the render path stays consistent.

The wrapper is responsible only for markdown rendering concerns. Message extraction, tool sections, and other non-markdown concerns remain outside it.

## Compatibility Strategy

### Rendering parity

Preserve current output as closely as possible for:

- paragraphs and line breaks
- bullet and numbered lists
- inline math
- display math
- fenced code blocks
- mixed assistant messages that also include Pyodide sections

### Math behavior

Keep the current normalization of `\(...\)` to `$...$` and `\[...\]` to `$$...$$` so existing tutor responses continue to render correctly without prompt changes.

### Styling

Retain current prose hooks via wrapper props or internal defaults so the migration does not require each consumer to recreate styles. Any Streamdown-specific class mapping should be centralized in the wrapper.

## Fallback Handling

The wrapper may include a narrow internal compatibility fallback for cases where Streamdown cannot reproduce required behavior closely enough. This fallback must stay centralized inside the wrapper rather than being pushed to feature components. Fallback use should be exceptional, not the default path.

## Rollout Plan

### Phase 1

- Add the shared wrapper.
- Switch tutor chat to the wrapper.
- Add message-row memoization in tutor chat.

### Phase 2

- Evaluate other streamed message surfaces.
- Migrate additional callers onto the same wrapper one surface at a time.

This rollout keeps the initial change small, makes rollback easy, and avoids duplicating rendering logic across features.

## Validation

Verify the tutor rollout against the important visible cases already present in the codebase:

- markdown lists
- inline math
- display math
- fenced code blocks
- assistant messages with Pyodide sections

Success criteria:

- completed messages render essentially the same as today
- streaming responsiveness improves materially
- the wrapper is reusable without tutor-specific logic leaking into it

## Risks

### Streamdown output differences

Some markdown or math edge cases may render slightly differently from `react-markdown`. The wrapper should absorb these differences where possible and keep any targeted fallback logic centralized.

### Overfitting to tutor chat

If tutor-specific assumptions leak into the shared component, reuse will become difficult. The wrapper API should stay generic and move tutor-specific defaults into the adapter layer.

### Incomplete memoization

If the tutor chat list still recreates props broadly, the renderer swap alone will not eliminate unnecessary re-renders. Message-row memoization is part of the design, not an optional optimization.

## Testing Strategy

- Extend renderer-focused tests around markdown and math output.
- Add targeted tests for current tutor content cases that must remain stable.
- Add tests for any wrapper preprocessing or fallback behavior.
- Confirm tutor messages that include Pyodide sections still split and render correctly.

## Result

The system moves from full-message markdown reparsing during streaming to a shared, block-level incremental renderer with a stable integration surface. Tutor chat gets the performance win first, and the rest of the application gets a reusable renderer instead of another feature-specific markdown path.
