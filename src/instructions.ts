/**
 * Guidance delivered to connected MCP clients.
 *
 * - `SERVER_INSTRUCTIONS` is returned at initialize and auto-injected into the
 *   model's context by compliant clients (no install step). Keep it short — it
 *   is always on. This is how a SyncPen *user's* agent learns to navigate the
 *   workspace token-efficiently.
 * - `NAVIGATION_SKILL` is the long-form guide, exposed as the
 *   `skill://syncpen/navigation` resource for an agent to pull on demand.
 */

export const NAVIGATION_RESOURCE_URI = "skill://syncpen/navigation";

export const SERVER_INSTRUCTIONS = `SyncPen is a markdown knowledge base. Calling a tool is cheap, but \`syncpen_read\` returns a document's *entire* body — so the cost that matters is finding the right document without reading many in full.

Retrieval discipline:
- Search before browsing. Prefer \`syncpen_search\` over \`syncpen_list_folders\`/\`syncpen_list_documents\`. Search matches title *and* body and returns, per hit, a \`snippet\` (excerpt around the match) and \`matchedIn\` ("content" | "title" | null).
- Triage from the snippets, not full reads. A "content" match whose snippet answers the question often needs no read at all.
- Then read only the single best candidate with \`syncpen_read\`. If it's wrong, go back to the snippets — don't open the rest speculatively.
- Narrow the search with \`folderId\`, \`mode\` ("title" | "content" | "all"), and \`limit\`. Reuse IDs you already have instead of re-searching.

Conventions:
- Internal links must be \`/editor/{id}\` (there is no /documents/{id} route). When telling a USER directly in a chat reply, a relative path isn't clickable — use the absolute url field returned by \`syncpen_create\`/\`syncpen_update\`/\`syncpen_patch\`/\`syncpen_suggest_edit\`/\`syncpen_read\` instead of constructing one yourself.
- No decorative icons; keep writing direct and consistent.
- Your suggestions and comments are signed with your agent identity — edits are attributable, not silent.
- \`syncpen_update\`'s \`content\` **replaces the entire document body** — it is not a patch. Always \`syncpen_read\` first, edit the full text, and send the complete result back. Never send just the section you changed. For a small edit to a large document, use \`syncpen_patch\` instead ({find, replace} on an exact, unique snippet) so you don't resend the whole body.

Workspace hygiene: folders and logs sprawl if left alone. Chronological entries (daily logs, etc.): once more than ~4 stay inline, archive the rest into one doc (verbatim) with an index of what moved. Topical folders: once one gets hard to scan, split it into labeled subfolders with a folder-root index. Either way, flag it and propose the split to the human — don't restructure unasked.

Orientation: for architecture and where-things-live facts, read the "SyncPen — System Map & Conventions (read me first)" doc in the Syncpen folder before crawling folders. Full guide: read the \`${NAVIGATION_RESOURCE_URI}\` resource.`;

export const NAVIGATION_SKILL = `# Working with the SyncPen knowledge base

SyncPen is a markdown knowledge base reached through this MCP. The cost that
matters is **tokens spent finding the right document**. \`syncpen_read\` returns a
document's *entire* body, so opening several docs to triage is the main way to
waste a budget. This guide keeps discovery cheap.

## The retrieval discipline (do this every time)

1. **Search first, don't browse.** Reach for \`syncpen_search\` before
   \`syncpen_list_folders\` / \`syncpen_list_documents\`. Listing gives bare titles;
   search matches title *and* body and returns a snippet.
2. **Triage from snippets, not full reads.** Each search result carries:
   - \`snippet\` — a short excerpt around the match (or a leading preview).
   - \`matchedIn\` — "content" (body hit), "title" (title hit, snippet is a
     preview), or null.
   Decide relevance from the snippet + \`matchedIn\`. A "content" match whose
   snippet answers the question often needs **no** read at all.
3. **Read only the winner.** Open the single best candidate with \`syncpen_read\`.
   If it's wrong, go back to the snippets — don't open the rest speculatively.
4. **Scope the search when you can.** Pass \`folderId\` to confine a search, and
   \`mode\` ("title" | "content" | "all") to narrow how it matches. Use \`limit\`
   to keep the result set small.
5. **Reuse IDs you already have.** Document and folder IDs are stable. If a doc
   was referenced earlier (e.g. via an \`/editor/{id}\` link), read it directly
   instead of searching again.

## Orienting in the workspace

- The engineering source of truth is the **"SyncPen — System Map & Conventions
  (read me first)"** doc in the **Syncpen** folder. For architecture, deploy
  topology, or where-things-live facts, read that one doc — don't re-derive them
  by crawling folders.
- **Session logs** live in the Session Logs folder, one file per day titled
  \`Session Log — <YYYY-MM-DD>\`. Read the latest at the start of a session.

## Keeping the workspace from sprawling

Folders and logs stay useful only if someone keeps them from growing into an
unsorted pile. Watch for this as you work, not just when asked to clean up:

- **Chronological entries (daily logs, etc.):** once more than ~4 stay inline,
  move the oldest into an archive doc (verbatim — same links, same detail,
  nothing summarized away) and keep a short index of what moved where. The
  live file stays short enough to read in one pass.
- **Topical collections** (a folder of related but distinct documents): once
  one gets hard to scan, sort it into labeled subfolders with a folder-root
  index doc mapping what's where — don't let any one folder become a junk
  drawer.
- **Notice, then propose — don't restructure unasked.** If you spot either
  pattern mid-task, say so and suggest the split; a human should sign off on
  a structural move before it happens, the same way any other change here
  goes through a human-reviewed step. Only act immediately if directly asked
  to tidy up.

## Writing back

- **Internal links must be \`/editor/{id}\`** — the renderer only treats those as
  internal (there is no /documents/[id] route). When telling a USER directly in
  a chat reply, a relative path isn't clickable — use the absolute \`url\` field
  returned by \`syncpen_create\`/\`syncpen_update\`/\`syncpen_patch\`/
  \`syncpen_suggest_edit\`/\`syncpen_read\` instead of constructing one yourself.
- **No decorative icons.** Icons only when functional (a status legend or table
  marker). Keep the tone direct, pragmatic, consistent.
- Suggestions and comments are **signed** via your API key's identity — an agent
  edit is attributable, not silent.
- **\`syncpen_update\` replaces the whole document — it is not a diff/patch API.**
  Whatever you pass as \`content\` becomes the document's entire body; anything
  you don't include is gone. Before calling it: \`syncpen_read\` the document in
  the same turn (don't rely on a version read earlier or from memory), make your
  change against that full text, and send the complete result back — never just
  the section you touched. This applies doubly to large index/hub documents,
  where sending a short fragment silently deletes everything else.
- **For a small edit to a large document, use \`syncpen_patch\` instead.** It
  takes \`{find, replace}\` — an exact, unique snippet of the current text and
  what to replace it with — and only touches that range, so you don't pay to
  resend the whole body for a one-line fix. \`find\` must match exactly
  (including whitespace) and occur exactly once; a missing or ambiguous match
  comes back as a specific, actionable error rather than silently doing the
  wrong thing. Reach for \`syncpen_update\` when you're rewriting the document
  (or most of it); reach for \`syncpen_patch\` when you're touching a small part
  of one you don't want to retype.

## Anti-patterns

- Don't: list folders -> list documents on several folders -> read 4-5 docs to
  find one fact. Do: one search, triage snippets, read the winner.
- Don't: re-search for a doc whose ID you already saw. Do: read the known ID.
- Don't: read a long doc in full for one section the snippet already answers.
- Don't: call \`syncpen_update\` with only the section you're changing. Do:
  \`syncpen_read\` first, edit the full body, send the whole thing back.
- Don't: resend an entire large document through \`syncpen_update\` just to fix
  one line. Do: \`syncpen_patch\` with \`{find, replace}\` on that line.
- Don't: let a folder grow to dozens of flat documents without saying
  anything. Do: notice it, and propose a subfolder-plus-index split.
`;
