/**
 * Teams tool: list the user's team spaces
 */

import { SyncPenClient } from "../client.js";

export async function listTeams(client: SyncPenClient): Promise<string> {
  const teams = await client.listTeams();

  if (teams.length === 0) {
    return "No team spaces — everything lives in your personal space.";
  }

  const lines = teams.map(
    (t) => `- ${t.name} — ${t.role}${t.isOwner ? " (owner)" : ""}, ${t.memberCount} member(s) [id: ${t.id}]`
  );

  return `Found ${teams.length} team space(s):\n\n${lines.join("\n")}\n\nPass a team's id as teamId to syncpen_create, or teamId/documentId to syncpen_list_connections, to work within that space instead of personal.`;
}
