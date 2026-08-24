/**
 * World News API tool: search recent news via the user's connected key
 */

import { SyncPenClient } from "../client.js";

export async function searchNews(
  client: SyncPenClient,
  query: string,
  teamId?: string,
  limit?: number
): Promise<string> {
  const articles = await client.searchNews(query, { teamId, limit });

  if (articles.length === 0) {
    return `No news found for "${query}". Make sure World News API is connected in SyncPen Settings > Connectors.`;
  }

  const lines = articles.map((a) => `- ${a.title} (${a.publishDate}) — ${a.url}\n  ${a.text}`);

  return `Found ${articles.length} article(s) for "${query}":\n\n${lines.join("\n\n")}`;
}
