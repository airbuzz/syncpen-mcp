/**
 * Google Drive tools: list/search files and read one's content
 */

import { SyncPenClient } from "../client.js";

export async function listDriveFiles(
  client: SyncPenClient,
  query?: string,
  teamId?: string,
  limit?: number
): Promise<string> {
  const files = await client.listDriveFiles({ query, teamId, limit });

  if (files.length === 0) {
    return "No files found in Google Drive. Make sure Google Drive is connected in SyncPen Settings > Connectors.";
  }

  const lines = files.map(
    (f) => `- ${f.name} (${f.mimeType}) — modified ${f.modifiedTime} [fileId: ${f.id}]`
  );

  return `Found ${files.length} Drive file(s):\n\n${lines.join("\n")}\n\nPass fileId to syncpen_drive_read_file to read one. Only Google Docs and plain text files can be read; other types aren't supported yet.`;
}

export async function readDriveFile(
  client: SyncPenClient,
  fileId: string,
  teamId?: string
): Promise<string> {
  const file = await client.readDriveFile(fileId, teamId);
  const note = file.truncated
    ? "\n\n[content truncated — file too large to include in full]"
    : "";
  return `# ${file.name}\n\n${file.content}${note}`;
}
