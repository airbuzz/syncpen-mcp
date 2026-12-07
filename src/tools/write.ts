/**
 * Write tools: create and update documents
 */

import { SyncPenClient } from "../client.js";

export async function createDocument(
  client: SyncPenClient,
  title?: string,
  content?: string,
  folderId?: string,
  teamId?: string
): Promise<string> {
  const document = await client.createDocument({ title, content, folderId, teamId });

  const lines = [
    "Document created successfully.",
    "",
    `**Document ID:** ${document.id}`,
    `**Title:** ${document.title}`,
    `**Team:** ${teamId || "(personal)"}`,
    `**Folder:** ${document.folderId || "(none)"}`,
    `**Created:** ${document.createdAt}`,
  ];
  if (document.url) lines.push(`**URL:** ${document.url}`);

  // Advisory: near-duplicates. Surface the note plus the IDs so the agent can
  // update an existing doc instead of leaving a near-duplicate behind.
  if (document.similarDocuments && document.similarDocuments.length > 0) {
    lines.push("", `> ${document.note ?? "Similar documents already exist."}`);
    for (const s of document.similarDocuments) {
      lines.push(`> - ${s.id} — "${s.title}" (similarity ${s.similarity})`);
    }
  }

  return lines.join("\n");
}

export async function updateDocument(
  client: SyncPenClient,
  documentId: string,
  title?: string,
  content?: string,
  ifUnmodifiedSince?: string
): Promise<string> {
  if (!documentId || documentId.trim().length === 0) {
    return "Error: Document ID is required.";
  }

  if (title === undefined && content === undefined) {
    return "Error: At least one of title or content must be provided.";
  }

  const document = await client.updateDocument(documentId, {
    title,
    content,
    ifUnmodifiedSince,
  });

  const updates: string[] = [];
  if (title !== undefined) updates.push("title");
  if (content !== undefined) updates.push("content");

  const lines = [
    `Document updated successfully (${updates.join(", ")}).`,
    "",
    `**Document ID:** ${document.id}`,
    `**Title:** ${document.title}`,
    `**Last updated:** ${document.updatedAt}`,
  ];
  if (document.url) lines.push(`**URL:** ${document.url}`);

  // Advisory: reverse dependencies. Warn when other docs link here so the agent
  // can check they still make sense after the change.
  if (document.note) lines.push("", `> ${document.note}`);

  return lines.join("\n");
}

export async function patchDocument(
  client: SyncPenClient,
  documentId: string,
  find?: string,
  replace?: string,
  ifUnmodifiedSince?: string
): Promise<string> {
  if (!documentId || documentId.trim().length === 0) {
    return "Error: Document ID is required.";
  }
  if (!find) {
    return "Error: find is required and cannot be empty.";
  }
  if (replace === undefined) {
    return "Error: replace is required (pass an empty string to delete the matched text).";
  }

  const document = await client.patchDocument(documentId, {
    find,
    replace,
    ifUnmodifiedSince,
  });

  const lines = [
    "Document patched successfully.",
    "",
    `**Document ID:** ${document.id}`,
    `**Title:** ${document.title}`,
    `**Last updated:** ${document.updatedAt}`,
  ];
  if (document.url) lines.push(`**URL:** ${document.url}`);

  // Advisory: reverse dependencies. Warn when other docs link here so the agent
  // can check they still make sense after the change.
  if (document.note) lines.push("", `> ${document.note}`);

  return lines.join("\n");
}

export async function moveDocument(
  client: SyncPenClient,
  documentId: string,
  folderId?: string
): Promise<string> {
  if (!documentId || documentId.trim().length === 0) {
    return "Error: Document ID is required.";
  }

  // Omitting folderId moves the document to the root (un-foldered).
  const document = await client.moveDocument(documentId, folderId ?? null);

  return [
    "Document moved successfully.",
    "",
    `**Document ID:** ${document.id}`,
    `**Title:** ${document.title}`,
    `**Folder:** ${folderId || "(root)"}`,
    `**Last updated:** ${document.updatedAt}`,
  ].join("\n");
}

export async function deleteDocument(
  client: SyncPenClient,
  documentId: string
): Promise<string> {
  if (!documentId || documentId.trim().length === 0) {
    return "Error: Document ID is required.";
  }

  const result = await client.deleteDocument(documentId);

  const lines = [`Document ${documentId} deleted (moved to trash).`];
  // Advisory: inbound links measured just before deletion (blast radius).
  if (result.note) lines.push("", `> ${result.note}`);

  return lines.join("\n");
}
