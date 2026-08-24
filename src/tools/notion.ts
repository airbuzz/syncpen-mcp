/**
 * Notion tools: search pages and read a page's top-level content
 */

import { SyncPenClient } from "../client.js";

export async function searchNotionPages(
  client: SyncPenClient,
  query?: string,
  teamId?: string,
  limit?: number
): Promise<string> {
  const pages = await client.searchNotionPages({ query, teamId, limit });

  if (pages.length === 0) {
    return "No Notion pages found. Make sure Notion is connected in SyncPen Settings > Connectors.";
  }

  const lines = pages.map((p) => `- ${p.title} — last edited ${p.lastEditedTime} [pageId: ${p.id}]`);

  return `Found ${pages.length} Notion page(s):\n\n${lines.join("\n")}\n\nPass pageId to syncpen_notion_read_page to read its content. Nested/child blocks aren't read yet — top-level content only.`;
}

export async function readNotionPage(
  client: SyncPenClient,
  pageId: string,
  teamId?: string
): Promise<string> {
  const page = await client.readNotionPage(pageId, teamId);
  const note = page.truncated ? "\n\n[content truncated — more blocks exist than shown]" : "";
  return `${page.content}${note}`;
}
