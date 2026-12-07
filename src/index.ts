#!/usr/bin/env node
/**
 * SyncPen MCP Server
 *
 * Connect Claude Code to your SyncPen documents as a knowledge base.
 */

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  ListResourcesRequestSchema,
  ReadResourceRequestSchema,
  type Tool,
} from "@modelcontextprotocol/sdk/types.js";
import {
  SERVER_INSTRUCTIONS,
  NAVIGATION_SKILL,
  NAVIGATION_RESOURCE_URI,
} from "./instructions.js";
import { getConfig } from "./config.js";
import { SyncPenClient } from "./client.js";
import { listFolders, listDocuments } from "./tools/list.js";
import { searchDocuments } from "./tools/search.js";
import { readDocument } from "./tools/read.js";
import {
  createDocument,
  updateDocument,
  patchDocument,
  moveDocument,
  deleteDocument,
} from "./tools/write.js";
import {
  createFolder,
  renameFolder,
  moveFolder,
  deleteFolder,
} from "./tools/folder.js";
import { publishDocument } from "./tools/publish.js";
import { listConnections } from "./tools/connections.js";
import { listDriveFiles, readDriveFile } from "./tools/drive.js";
import { searchNews } from "./tools/news.js";
import { listSlackChannels, readSlackChannel } from "./tools/slack.js";
import { searchNotionPages, readNotionPage } from "./tools/notion.js";
import { listTeams } from "./tools/teams.js";
import { recentChanges } from "./tools/recent-changes.js";
import { relatedDocuments } from "./tools/related.js";
import { suggestEdit, listSuggestions } from "./tools/suggestions.js";
import {
  listComments,
  replyComment,
  resolveComment,
} from "./tools/comments.js";
import type { SuggestionAnchor } from "./client.js";

// Tool definitions
const TOOLS: Tool[] = [
  {
    name: "syncpen_search",
    description:
      "Search SyncPen documents. Modes: 'all' (default), 'title', 'content' are keyword/full-text; 'semantic' finds documents by meaning (embeddings) even when they share no words with the query. Use this to find documents about a specific topic.",
    inputSchema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Search query to match against document titles and body content",
        },
        folderId: {
          type: "string",
          description: "Optional: Filter results to a specific folder",
        },
        mode: {
          type: "string",
          description:
            "Optional: 'title', 'content', or 'all' (default 'all') are keyword/full-text; 'semantic' matches by meaning (embeddings), useful when the query and the document share no exact words.",
          enum: ["title", "content", "all", "semantic"],
        },
        limit: {
          type: "number",
          description: "Maximum number of results (default 20, max 50)",
        },
      },
      required: ["query"],
    },
  },
  {
    name: "syncpen_read",
    description:
      "Read a SyncPen document's content as markdown. Use the document ID from search or list results. The response includes a ready-to-share url — hand that directly to the user if you need to reference this document in conversation.",
    inputSchema: {
      type: "object",
      properties: {
        documentId: {
          type: "string",
          description: "The ID of the document to read",
        },
      },
      required: ["documentId"],
    },
  },
  {
    name: "syncpen_list_folders",
    description:
      "List folders — your personal ones by default, or a team's via teamId (get the id from syncpen_list_teams).",
    inputSchema: {
      type: "object",
      properties: {
        teamId: {
          type: "string",
          description: "Optional: list this team's folders instead of your personal ones.",
        },
      },
    },
  },
  {
    name: "syncpen_list_documents",
    description:
      "List documents in your SyncPen account, optionally filtered by folder.",
    inputSchema: {
      type: "object",
      properties: {
        folderId: {
          type: "string",
          description: "Optional: Filter to documents in a specific folder",
        },
        limit: {
          type: "number",
          description: "Maximum number of documents to return (default 50, max 100)",
        },
      },
    },
  },
  {
    name: "syncpen_create_folder",
    description:
      "Create a new folder — in your personal space by default, or a team space via teamId (needs a writing role there; see syncpen_list_teams).",
    inputSchema: {
      type: "object",
      properties: {
        name: {
          type: "string",
          description: "Name of the folder to create",
        },
        parentId: {
          type: "string",
          description:
            "Optional: parent folder ID to nest under (up to 5 levels). Omit to create at the root.",
        },
        teamId: {
          type: "string",
          description:
            "Optional: create in this team's space instead of personal — get the id from syncpen_list_teams.",
        },
      },
      required: ["name"],
    },
  },
  {
    name: "syncpen_rename_folder",
    description: "Rename an existing SyncPen folder.",
    inputSchema: {
      type: "object",
      properties: {
        folderId: {
          type: "string",
          description: "The ID of the folder to rename",
        },
        name: {
          type: "string",
          description: "New name for the folder",
        },
      },
      required: ["folderId", "name"],
    },
  },
  {
    name: "syncpen_move_folder",
    description:
      "Move a folder under a new parent folder, or to the root. Rejects circular moves and moves that exceed the nesting depth limit.",
    inputSchema: {
      type: "object",
      properties: {
        folderId: {
          type: "string",
          description: "The ID of the folder to move",
        },
        parentId: {
          type: "string",
          description:
            "Target parent folder ID. Omit to move the folder to the root.",
        },
      },
      required: ["folderId"],
    },
  },
  {
    name: "syncpen_delete_folder",
    description:
      "Delete a folder (moved to trash) along with its subfolders and the documents you own within them.",
    inputSchema: {
      type: "object",
      properties: {
        folderId: {
          type: "string",
          description: "The ID of the folder to delete",
        },
      },
      required: ["folderId"],
    },
  },
  {
    name: "syncpen_create",
    description:
      "Create a new SyncPen document. If a semantically similar document already exists, the response flags it — consider updating that one instead of creating a near-duplicate. The response includes a ready-to-share url — hand that directly to the user if you need to reference this document in conversation.",
    inputSchema: {
      type: "object",
      properties: {
        title: {
          type: "string",
          description: "Document title (defaults to 'Untitled')",
        },
        content: {
          type: "string",
          description: "Initial markdown content for the document",
        },
        folderId: {
          type: "string",
          description: "Optional: Folder ID to place the document in",
        },
        teamId: {
          type: "string",
          description:
            "Optional: place the document in this team's space instead of personal — get the id from syncpen_list_teams.",
        },
      },
    },
  },
  {
    name: "syncpen_update",
    description:
      "Update an existing SyncPen document's title and/or content. Documents whose owner set them to suggest-only or excluded will refuse a direct write — use syncpen_suggest_edit there instead. The response reports how many other documents link to this one, so you can check they still make sense after your change, and includes a ready-to-share url — hand that directly to the user if you need to reference this document in conversation.",
    inputSchema: {
      type: "object",
      properties: {
        documentId: {
          type: "string",
          description: "The ID of the document to update",
        },
        title: {
          type: "string",
          description: "New title for the document",
        },
        content: {
          type: "string",
          description: "New content (replaces existing content)",
        },
        ifUnmodifiedSince: {
          type: "string",
          description:
            "Optional optimistic-concurrency guard: the ISO 8601 updatedAt from your last read. If the document changed after it, the update is rejected as a conflict so you can re-read, merge, and retry — instead of silently overwriting someone else's edit.",
        },
      },
      required: ["documentId"],
    },
  },
  {
    name: "syncpen_patch",
    description:
      "Replace one exact, unique snippet of a document's current text — the ranged alternative to syncpen_update when you only need to change a small part of a large document and don't want to resend the whole body. find must match the current text exactly (including whitespace) and occur exactly once; if it's missing or appears more than once, you get a specific error telling you which. Suggest-only/excluded documents refuse this — use syncpen_suggest_edit instead. The response includes a ready-to-share url — hand that directly to the user if you need to reference this document in conversation.",
    inputSchema: {
      type: "object",
      properties: {
        documentId: {
          type: "string",
          description: "The ID of the document to patch",
        },
        find: {
          type: "string",
          description: "Exact, unique snippet of the document's current text to replace",
        },
        replace: {
          type: "string",
          description: "Text to put in its place (pass an empty string to delete the matched text)",
        },
        ifUnmodifiedSince: {
          type: "string",
          description:
            "Optional optimistic-concurrency guard: the ISO 8601 updatedAt from your last read. If the document changed after it, the patch is rejected as a conflict so you can re-read and retry.",
        },
      },
      required: ["documentId", "find", "replace"],
    },
  },
  {
    name: "syncpen_move_document",
    description:
      "Move a document into a folder, or to the root (un-foldered).",
    inputSchema: {
      type: "object",
      properties: {
        documentId: {
          type: "string",
          description: "The ID of the document to move",
        },
        folderId: {
          type: "string",
          description:
            "Target folder ID. Omit to move the document to the root.",
        },
      },
      required: ["documentId"],
    },
  },
  {
    name: "syncpen_delete_document",
    description:
      "Delete a document (moved to trash). Only the document owner can delete it. Suggest-only/excluded documents refuse agent deletion. The response reports how many other documents linked to this one, so you can fix any now-dangling links.",
    inputSchema: {
      type: "object",
      properties: {
        documentId: {
          type: "string",
          description: "The ID of the document to delete",
        },
      },
      required: ["documentId"],
    },
  },
  {
    name: "syncpen_suggest_edit",
    description:
      "Propose an edit to a document as a pending suggestion that a human accepts or rejects in the editor. The document is NOT changed until accepted. Use this instead of syncpen_update when you want human approval. Anchor the edit either by character offsets {from,to} or by a unique snippet {text} to replace. The response includes a ready-to-share url — hand that directly to the user if you need to reference this document in conversation.",
    inputSchema: {
      type: "object",
      properties: {
        documentId: {
          type: "string",
          description: "The ID of the document to suggest an edit on",
        },
        anchor: {
          type: "object",
          description:
            "Where to apply the edit. Provide EITHER {from,to} character offsets, OR {text} — a snippet that occurs exactly once in the document and will be replaced.",
          properties: {
            from: {
              type: "number",
              description: "Start character offset (use together with 'to').",
            },
            to: {
              type: "number",
              description: "End character offset, exclusive (use together with 'from').",
            },
            text: {
              type: "string",
              description:
                "A unique snippet in the document to replace (alternative to from/to).",
            },
          },
        },
        newText: {
          type: "string",
          description: "The replacement text for the anchored range.",
        },
        note: {
          type: "string",
          description: "Optional rationale shown to the human alongside the suggestion.",
        },
      },
      required: ["documentId", "anchor", "newText"],
    },
  },
  {
    name: "syncpen_list_suggestions",
    description:
      "List a document's suggestions so you can see what is still pending. Defaults to pending only; pass status 'all' to include accepted/rejected.",
    inputSchema: {
      type: "object",
      properties: {
        documentId: {
          type: "string",
          description: "The ID of the document",
        },
        status: {
          type: "string",
          description: "Optional: 'pending' (default) or 'all'.",
          enum: ["pending", "all"],
        },
      },
      required: ["documentId"],
    },
  },
  {
    name: "syncpen_list_comments",
    description:
      "Read the comment threads on a document (top-level comments with their replies, line numbers, authors, and resolved state).",
    inputSchema: {
      type: "object",
      properties: {
        documentId: {
          type: "string",
          description: "The ID of the document",
        },
      },
      required: ["documentId"],
    },
  },
  {
    name: "syncpen_reply_comment",
    description:
      "Reply to a comment thread. The reply is posted under the agent's name and notifies any @mentioned members.",
    inputSchema: {
      type: "object",
      properties: {
        commentId: {
          type: "string",
          description: "The ID of the comment to reply to (from syncpen_list_comments).",
        },
        body: {
          type: "string",
          description: "The reply text. Supports @mentions of document members.",
        },
      },
      required: ["commentId", "body"],
    },
  },
  {
    name: "syncpen_resolve_comment",
    description: "Mark a comment thread as resolved after acting on it.",
    inputSchema: {
      type: "object",
      properties: {
        commentId: {
          type: "string",
          description: "The ID of the comment to resolve.",
        },
      },
      required: ["commentId"],
    },
  },
  {
    name: "syncpen_publish",
    description:
      "Publish a SyncPen document to a connected CMS (WordPress, Ghost, or Sanity). Auto-selects the connection when only one is active for the target; otherwise pass connectionId.",
    inputSchema: {
      type: "object",
      properties: {
        documentId: {
          type: "string",
          description: "The ID of the document to publish",
        },
        target: {
          type: "string",
          description: "Where to publish: 'wordpress', 'ghost', or 'sanity'",
          enum: ["wordpress", "ghost", "sanity"],
        },
        connectionId: {
          type: "string",
          description:
            "Optional: explicit CMS connection ID. Omit to auto-select the single active connection for the target.",
        },
        status: {
          type: "string",
          description:
            "Optional: post status. WordPress: 'draft' or 'publish'. Ghost/Sanity: 'draft' or 'published'. Defaults to published.",
        },
        postType: {
          type: "string",
          description: "Optional: 'post' or 'page' (WordPress and Ghost only).",
          enum: ["post", "page"],
        },
        title: {
          type: "string",
          description:
            "Optional: override the post title (defaults to the document's first heading, then its title).",
        },
      },
      required: ["documentId", "target"],
    },
  },
  {
    name: "syncpen_list_connections",
    description:
      "List connected CMS targets (WordPress, Ghost, Sanity) and their connectionIds. Use before syncpen_publish to find the connectionId when a target has more than one active connection. Connectors are personal by default; pass teamId to see a specific team's connectors directly (use syncpen_list_teams to find its id), or documentId to see an existing document's own space's connectors — each space can have different ones.",
    inputSchema: {
      type: "object",
      properties: {
        teamId: {
          type: "string",
          description: "Scope the list directly to this team's connectors. Takes precedence over documentId if both are given.",
        },
        documentId: {
          type: "string",
          description: "Scope the list to this document's space (its team, or personal) instead of personal connectors.",
        },
      },
    },
  },
  {
    name: "syncpen_drive_list_files",
    description:
      "List/search files in the user's connected Google Drive (name, type, last modified, link). Requires Google Drive to already be connected — check syncpen_list_connections first if unsure.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Filter by name/content match" },
        teamId: {
          type: "string",
          description: "Use this team's Drive connection instead of the caller's personal one",
        },
        limit: { type: "number", description: "Max files to return (default 20, max 50)." },
      },
    },
  },
  {
    name: "syncpen_drive_read_file",
    description:
      "Read one file's content from the user's connected Google Drive, given its file id (from syncpen_drive_list_files). Google Docs export as markdown; plain text files are read as-is. Other file types (Sheets, Slides, images, etc.) aren't supported yet.",
    inputSchema: {
      type: "object",
      properties: {
        fileId: { type: "string" },
        teamId: {
          type: "string",
          description: "Use this team's Drive connection instead of the caller's personal one",
        },
      },
      required: ["fileId"],
    },
  },
  {
    name: "syncpen_news_search",
    description:
      "Search recent world news via the user's connected World News API key. Requires it to already be connected — check syncpen_list_connections first if unsure.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Search text" },
        teamId: {
          type: "string",
          description: "Use this team's World News API connection instead of the caller's personal one",
        },
        limit: { type: "number", description: "Max articles to return (default 5, max 10)." },
      },
      required: ["query"],
    },
  },
  {
    name: "syncpen_slack_list_channels",
    description:
      "List public channels in the user's connected Slack workspace. Requires Slack to already be connected — check syncpen_list_connections first if unsure. Only sees public channels the connected bot is a member of.",
    inputSchema: {
      type: "object",
      properties: {
        teamId: {
          type: "string",
          description: "Use this team's Slack connection instead of the caller's personal one",
        },
        limit: { type: "number", description: "Max channels to return (default 20, max 100)." },
      },
    },
  },
  {
    name: "syncpen_slack_read_channel",
    description:
      "Read recent message history from a public Slack channel (from syncpen_slack_list_channels). The connected bot must already be a member of that channel — invite it in Slack first if this errors with 'not in channel'.",
    inputSchema: {
      type: "object",
      properties: {
        channelId: { type: "string" },
        teamId: {
          type: "string",
          description: "Use this team's Slack connection instead of the caller's personal one",
        },
        limit: { type: "number", description: "Max messages to return (default 20, max 100)." },
      },
      required: ["channelId"],
    },
  },
  {
    name: "syncpen_notion_search",
    description:
      "Search pages in the user's connected Notion workspace. Requires Notion to already be connected — check syncpen_list_connections first if unsure.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Search text" },
        teamId: {
          type: "string",
          description: "Use this team's Notion connection instead of the caller's personal one",
        },
        limit: { type: "number", description: "Max pages to return (default 10, max 50)." },
      },
    },
  },
  {
    name: "syncpen_notion_read_page",
    description:
      "Read a page's top-level content from the user's connected Notion workspace, given its page id (from syncpen_notion_search). Nested/child blocks aren't read yet — top-level content only.",
    inputSchema: {
      type: "object",
      properties: {
        pageId: { type: "string" },
        teamId: {
          type: "string",
          description: "Use this team's Notion connection instead of the caller's personal one",
        },
      },
      required: ["pageId"],
    },
  },
  {
    name: "syncpen_list_teams",
    description:
      "List your team spaces (id, name, your role, member count). Documents live either in the personal space or in a team space shared with the whole team. Pass a team's id as teamId on syncpen_create to create there, or to syncpen_list_connections to see its connectors.",
    inputSchema: {
      type: "object",
      properties: {},
    },
  },
  {
    name: "syncpen_recent_changes",
    description:
      "A time-ordered feed of recent workspace changes — who created, edited, or trashed which documents, and when. Surfaces both in-app human edits and agent/API writes. Use it to catch up on what changed since you last looked (pass `since`), or to scope to one folder.",
    inputSchema: {
      type: "object",
      properties: {
        since: {
          type: "string",
          description:
            "Only return changes after this ISO 8601 timestamp (e.g. \"2026-07-01T00:00:00Z\").",
        },
        folderId: {
          type: "string",
          description: "Limit to changes in documents within this folder.",
        },
        limit: {
          type: "number",
          description: "Max changes to return (default 50, max 200).",
        },
      },
    },
  },
  {
    name: "syncpen_related",
    description:
      "Given a document, suggest what else to look at — a learned 'what to read next' signal. Blends co-access (documents you worked on in the same sessions as this one, from the change history) with the explicit /editor links in the markdown (both directions). Returns documents ranked by relevance, each with a plain-language reason. Use it to warm-start on a topic or find the documents that tend to travel together.",
    inputSchema: {
      type: "object",
      properties: {
        documentId: {
          type: "string",
          description: "The ID of the document to find related documents for",
        },
        limit: {
          type: "number",
          description: "Max related documents to return (default 10, max 50).",
        },
      },
      required: ["documentId"],
    },
  },
];

async function main() {
  // Initialize config and client
  const config = getConfig();
  const client = new SyncPenClient(config);

  // This key is scoped to exactly one agent for this process's whole
  // lifetime, so its behavior description (set in Settings → Agents) can be
  // folded into the instructions once, here, before the server even starts.
  // Best-effort: any failure (network, auth, timeout) just means no
  // description — never blocks startup, never throws.
  let instructions = SERVER_INSTRUCTIONS;
  try {
    const agentInfo = await client.getAgentInfo();
    if (agentInfo.description) {
      instructions = `${SERVER_INSTRUCTIONS}\n\n---\n\nAdditional instructions from this agent's configuration ("${agentInfo.name}"):\n${agentInfo.description}`;
    }
  } catch (err) {
    console.error("Could not fetch agent description (continuing without it):", err);
  }

  // Create MCP server
  const server = new Server(
    {
      name: "syncpen",
      version: "1.13.0",
    },
    {
      capabilities: {
        tools: {},
        resources: {},
      },
      instructions,
    }
  );

  // Handle tool listing
  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: TOOLS,
  }));

  // Expose the long-form navigation guide as a resource (the always-on
  // `instructions` stays short; agents can pull the full guide on demand).
  server.setRequestHandler(ListResourcesRequestSchema, async () => ({
    resources: [
      {
        uri: NAVIGATION_RESOURCE_URI,
        name: "SyncPen navigation guide",
        description:
          "Token-efficient retrieval discipline and workspace conventions for the SyncPen knowledge base.",
        mimeType: "text/markdown",
      },
    ],
  }));

  server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
    if (request.params.uri === NAVIGATION_RESOURCE_URI) {
      return {
        contents: [
          {
            uri: NAVIGATION_RESOURCE_URI,
            mimeType: "text/markdown",
            text: NAVIGATION_SKILL,
          },
        ],
      };
    }
    throw new Error(`Unknown resource: ${request.params.uri}`);
  });

  // Handle tool calls
  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args } = request.params;

    try {
      let result: string;

      switch (name) {
        case "syncpen_search":
          result = await searchDocuments(
            client,
            (args as { query: string }).query,
            (args as { folderId?: string }).folderId,
            (args as { limit?: number }).limit,
            (args as { mode?: string }).mode
          );
          break;

        case "syncpen_read":
          result = await readDocument(
            client,
            (args as { documentId: string }).documentId
          );
          break;

        case "syncpen_list_folders":
          result = await listFolders(client, (args as { teamId?: string }).teamId);
          break;

        case "syncpen_list_documents":
          result = await listDocuments(
            client,
            (args as { folderId?: string }).folderId,
            (args as { limit?: number }).limit
          );
          break;

        case "syncpen_create_folder":
          result = await createFolder(
            client,
            (args as { name: string }).name,
            (args as { parentId?: string }).parentId,
            (args as { teamId?: string }).teamId
          );
          break;

        case "syncpen_rename_folder":
          result = await renameFolder(
            client,
            (args as { folderId: string }).folderId,
            (args as { name: string }).name
          );
          break;

        case "syncpen_move_folder":
          result = await moveFolder(
            client,
            (args as { folderId: string }).folderId,
            (args as { parentId?: string }).parentId
          );
          break;

        case "syncpen_delete_folder":
          result = await deleteFolder(
            client,
            (args as { folderId: string }).folderId
          );
          break;

        case "syncpen_create":
          result = await createDocument(
            client,
            (args as { title?: string }).title,
            (args as { content?: string }).content,
            (args as { folderId?: string }).folderId,
            (args as { teamId?: string }).teamId
          );
          break;

        case "syncpen_update":
          result = await updateDocument(
            client,
            (args as { documentId: string }).documentId,
            (args as { title?: string }).title,
            (args as { content?: string }).content,
            (args as { ifUnmodifiedSince?: string }).ifUnmodifiedSince
          );
          break;

        case "syncpen_patch":
          result = await patchDocument(
            client,
            (args as { documentId: string }).documentId,
            (args as { find?: string }).find,
            (args as { replace?: string }).replace,
            (args as { ifUnmodifiedSince?: string }).ifUnmodifiedSince
          );
          break;

        case "syncpen_move_document":
          result = await moveDocument(
            client,
            (args as { documentId: string }).documentId,
            (args as { folderId?: string }).folderId
          );
          break;

        case "syncpen_delete_document":
          result = await deleteDocument(
            client,
            (args as { documentId: string }).documentId
          );
          break;

        case "syncpen_suggest_edit":
          result = await suggestEdit(
            client,
            (args as { documentId: string }).documentId,
            (args as { anchor?: SuggestionAnchor }).anchor,
            (args as { newText?: string }).newText,
            (args as { note?: string }).note
          );
          break;

        case "syncpen_list_suggestions":
          result = await listSuggestions(
            client,
            (args as { documentId: string }).documentId,
            (args as { status?: string }).status
          );
          break;

        case "syncpen_list_comments":
          result = await listComments(
            client,
            (args as { documentId: string }).documentId
          );
          break;

        case "syncpen_reply_comment":
          result = await replyComment(
            client,
            (args as { commentId: string }).commentId,
            (args as { body?: string }).body
          );
          break;

        case "syncpen_resolve_comment":
          result = await resolveComment(
            client,
            (args as { commentId: string }).commentId
          );
          break;

        case "syncpen_publish":
          result = await publishDocument(
            client,
            (args as { documentId: string }).documentId,
            (args as { target: string }).target,
            {
              connectionId: (args as { connectionId?: string }).connectionId,
              status: (args as { status?: string }).status,
              postType: (args as { postType?: string }).postType,
              title: (args as { title?: string }).title,
            }
          );
          break;

        case "syncpen_list_connections":
          result = await listConnections(
            client,
            (args as { teamId?: string }).teamId,
            (args as { documentId?: string }).documentId
          );
          break;

        case "syncpen_drive_list_files":
          result = await listDriveFiles(
            client,
            (args as { query?: string }).query,
            (args as { teamId?: string }).teamId,
            (args as { limit?: number }).limit
          );
          break;

        case "syncpen_drive_read_file":
          result = await readDriveFile(
            client,
            (args as { fileId: string }).fileId,
            (args as { teamId?: string }).teamId
          );
          break;

        case "syncpen_news_search":
          result = await searchNews(
            client,
            (args as { query: string }).query,
            (args as { teamId?: string }).teamId,
            (args as { limit?: number }).limit
          );
          break;

        case "syncpen_slack_list_channels":
          result = await listSlackChannels(
            client,
            (args as { teamId?: string }).teamId,
            (args as { limit?: number }).limit
          );
          break;

        case "syncpen_slack_read_channel":
          result = await readSlackChannel(
            client,
            (args as { channelId: string }).channelId,
            (args as { teamId?: string }).teamId,
            (args as { limit?: number }).limit
          );
          break;

        case "syncpen_notion_search":
          result = await searchNotionPages(
            client,
            (args as { query?: string }).query,
            (args as { teamId?: string }).teamId,
            (args as { limit?: number }).limit
          );
          break;

        case "syncpen_notion_read_page":
          result = await readNotionPage(
            client,
            (args as { pageId: string }).pageId,
            (args as { teamId?: string }).teamId
          );
          break;

        case "syncpen_list_teams":
          result = await listTeams(client);
          break;

        case "syncpen_recent_changes":
          result = await recentChanges(client, {
            since: (args as { since?: string }).since,
            folderId: (args as { folderId?: string }).folderId,
            limit: (args as { limit?: number }).limit,
          });
          break;

        case "syncpen_related":
          result = await relatedDocuments(
            client,
            (args as { documentId: string }).documentId,
            (args as { limit?: number }).limit
          );
          break;

        default:
          result = `Unknown tool: ${name}`;
      }

      return {
        content: [{ type: "text", text: result }],
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown error";
      return {
        content: [{ type: "text", text: `Error: ${message}` }],
        isError: true,
      };
    }
  });

  // Start server with stdio transport
  const transport = new StdioServerTransport();
  await server.connect(transport);

  // Log startup to stderr (stdout is used for MCP communication)
  console.error("SyncPen MCP server started");
}

main().catch((error) => {
  console.error("Failed to start SyncPen MCP server:", error);
  process.exit(1);
});
