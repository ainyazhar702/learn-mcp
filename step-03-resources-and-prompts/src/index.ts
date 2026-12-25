import { McpServer, ResourceTemplate } from "@modelcontextprotocol/server";
import { createMcpHandler } from "agents/mcp/server";
import { env } from "cloudflare:workers";
import { z } from "zod";

const noteSchema = z.object({
  id: z.string(),
  title: z.string(),
  content: z.string(),
  createdAt: z.string(),
});

type Note = z.infer<typeof noteSchema>;

async function getNotes(limit = 1000): Promise<Note[]> {
  const result = await env.NOTES.list({
    prefix: "note:",
    limit,
  });

  const notes = await Promise.all(
    result.keys.map(async (key) => {
      const value = await env.NOTES.get(key.name);
      return value ? noteSchema.parse(JSON.parse(value)) : null;
    }),
  );

  return notes.filter((note): note is Note => note !== null);
}

function createServer() {
  const server = new McpServer({
    name: "learn-mcp-step-03",
    version: "1.0.0",
  });

  // TOOL 1: List notes
  server.registerTool(
    "list_notes",
    {
      description: "List saved notes. Use this to see available notes.",
      inputSchema: z.object({
        limit: z.number().int().min(1).max(50).optional(),
      }),
      outputSchema: z.object({
        notes: z.array(noteSchema),
      }),
      annotations: {
        readOnlyHint: true,
        openWorldHint: false,
      },
    },
    async ({ limit = 20 }) => {
      const notes = await getNotes(limit);

      return {
        content: [
          {
            type: "text" as const,
            text: `Found ${notes.length} note(s).`,
          },
        ],
        structuredContent: { notes },
      };
    },
  );

  // TOOL 2: Get one note
  server.registerTool(
    "get_note",
    {
      description: "Get a saved note using its exact note ID.",
      inputSchema: z.object({
        note_id: z.string().trim().min(1).max(100),
      }),
      outputSchema: z.object({
        note: noteSchema,
      }),
      annotations: {
        readOnlyHint: true,
        openWorldHint: false,
      },
    },
    async ({ note_id }) => {
      const value = await env.NOTES.get(`note:${note_id}`);

      if (!value) {
        return {
          content: [
            { type: "text" as const, text: `Note not found: ${note_id}` },
          ],
          isError: true,
        };
      }

      const note = noteSchema.parse(JSON.parse(value));

      return {
        content: [
          { type: "text" as const, text: `Retrieved note: ${note.title}` },
        ],
        structuredContent: { note },
      };
    },
  );

  // TOOL 3: Create a note
  server.registerTool(
    "create_note",
    {
      description: "Create and save a new note with a title and content.",
      inputSchema: z.object({
        title: z.string().trim().min(1).max(120),
        content: z.string().trim().min(1).max(2000),
      }),
      outputSchema: z.object({
        note: noteSchema,
      }),
      annotations: {
        readOnlyHint: false,
        openWorldHint: false,
      },
    },
    async ({ title, content }) => {
      const note: Note = {
        id: crypto.randomUUID(),
        title,
        content,
        createdAt: new Date().toISOString(),
      };

      await env.NOTES.put(`note:${note.id}`, JSON.stringify(note));

      handler.notify.resourcesChanged();

      return {
        content: [
          { type: "text" as const, text: `Created note: ${note.title}` },
        ],
        structuredContent: { note },
      };
    },
  );

  // TOOL 4: Delete a note
  server.registerTool(
    "delete_note",
    {
      description: "Permanently delete a saved note using its exact note ID.",
      inputSchema: z.object({
        note_id: z.string().trim().min(1).max(100),
      }),
      outputSchema: z.object({
        deleted: z.boolean(),
        note_id: z.string(),
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        openWorldHint: false,
      },
    },
    async ({ note_id }) => {
      const key = `note:${note_id}`;
      const value = await env.NOTES.get(key);

      if (!value) {
        return {
          content: [
            { type: "text" as const, text: `Note not found: ${note_id}` },
          ],
          isError: true,
        };
      }

      await env.NOTES.delete(key);

      handler.notify.resourcesChanged();

      return {
        content: [
          { type: "text" as const, text: `Deleted note: ${note_id}` },
        ],
        structuredContent: {
          deleted: true,
          note_id,
        },
      };
    },
  );

  // RESOURCE TEMPLATE: note://{id}
  server.registerResource(
    "note",
    new ResourceTemplate("note://{id}", {
      list: async () => {
        const notes = await getNotes();

        return {
          resources: notes.map((note) => ({
            uri: `note://${note.id}`,
            name: note.title,
            description: `Saved note created at ${note.createdAt}`,
            mimeType: "text/plain",
          })),
        };
      },
    }),
    {
      description: "Read an individual saved note by its ID.",
      mimeType: "text/plain",
    },
    async (uri, variables) => {
      const noteId = String(variables.id);
      const value = await env.NOTES.get(`note:${noteId}`);

      if (!value) {
        return {
          contents: [
            {
              uri: uri.href,
              mimeType: "text/plain",
              text: `Note not found: ${noteId}`,
            },
          ],
        };
      }

      const note = noteSchema.parse(JSON.parse(value));

      return {
        contents: [
          {
            uri: uri.href,
            mimeType: "text/plain",
            text: `Title: ${note.title}\n\n${note.content}`,
          },
        ],
      };
    },
  );

  // PROMPT: summarize_notes
  server.registerPrompt(
    "summarize_notes",
    {
      title: "Summarize Notes",
      description:
        "Create a summary of saved notes, optionally focusing on a tag or topic.",
      argsSchema: z.object({
        tag: z.string().optional(),
      }),
    },
    async ({ tag }) => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: [
              "Please summarize my saved notes.",
              "First use the list_notes tool to discover available notes.",
              "Then read relevant note resources using their note:// URIs.",
              tag
                ? `Focus on notes related to this tag or topic: ${tag}.`
                : "Consider all available notes.",
              "Organize the summary into clear points.",
              "Do not invent information that is not present in the notes.",
            ].join("\n"),
          },
        },
      ],
    }),
  );

  return server;
}

const handler = createMcpHandler(createServer, {
  route: "/mcp",
});

export default {
  fetch(request, env, ctx) {
    return handler(request, env, ctx);
  },
} satisfies ExportedHandler;
