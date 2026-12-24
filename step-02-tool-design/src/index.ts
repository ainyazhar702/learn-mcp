
import { McpServer } from "@modelcontextprotocol/server";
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

function createServer() {
  const server = new McpServer({
    name: "learn-mcp-step-02",
    version: "1.0.0",
  });

  // List notes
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
      const result = await env.NOTES.list({
        prefix: "note:",
        limit,
      });

      const notes = (
        await Promise.all(
          result.keys.map(async (key) => {
            const value = await env.NOTES.get(key.name);
            return value ? (JSON.parse(value) as Note) : null;
          }),
        )
      ).filter((note): note is Note => note !== null);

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

  // Get one note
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
          content: [{ type: "text" as const, text: `Note not found: ${note_id}` }],
          isError: true,
        };
      }

      const note = noteSchema.parse(JSON.parse(value));

      return {
        content: [{ type: "text" as const, text: `Retrieved note: ${note.title}` }],
        structuredContent: { note },
      };
    },
  );

  // Create a note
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

      return {
        content: [{ type: "text" as const, text: `Created note: ${note.title}` }],
        structuredContent: { note },
      };
    },
  );

  // Delete a note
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
          content: [{ type: "text" as const, text: `Note not found: ${note_id}` }],
          isError: true,
        };
      }

      await env.NOTES.delete(key);

      return {
        content: [{ type: "text" as const, text: `Deleted note: ${note_id}` }],
        structuredContent: {
          deleted: true,
          note_id,
        },
      };
    },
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
