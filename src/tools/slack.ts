/**
 * Slack tools: list public channels and read a channel's recent history
 */

import { SyncPenClient } from "../client.js";

export async function listSlackChannels(
  client: SyncPenClient,
  teamId?: string,
  limit?: number
): Promise<string> {
  const channels = await client.listSlackChannels({ teamId, limit });

  if (channels.length === 0) {
    return "No Slack channels found. Make sure Slack is connected in SyncPen Settings > Connectors.";
  }

  const lines = channels.map(
    (c) => `- #${c.name} (${c.numMembers} members)${c.topic ? ` — ${c.topic}` : ""} [channelId: ${c.id}]`
  );

  return `Found ${channels.length} public Slack channel(s):\n\n${lines.join("\n")}\n\nPass channelId to syncpen_slack_read_channel to read its recent history. The connected bot must already be a member of the channel — invite it in Slack first if that errors with "not in channel".`;
}

export async function readSlackChannel(
  client: SyncPenClient,
  channelId: string,
  teamId?: string,
  limit?: number
): Promise<string> {
  const messages = await client.readSlackChannelHistory(channelId, { teamId, limit });

  if (messages.length === 0) {
    return "No messages found in that channel.";
  }

  return messages.map((m) => `[${m.ts}] ${m.userName}: ${m.text}`).join("\n");
}
