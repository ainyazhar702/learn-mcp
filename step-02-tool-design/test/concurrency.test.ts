
import {
  Client,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";
import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

async function withClient<T>(
  run: (client: Client) => Promise<T>,
): Promise<T> {
  const client = new Client(
    { name: "step-02-test-client", version: "1.0.0" },
    { versionNegotiation: { mode: "auto" } },
  );

  const transport = new StreamableHTTPClientTransport(
    new URL("http://localhost/mcp"),
    {
      fetch: async (url, init) => {
         const request = new Request(url, init);
request.headers.set("Host", new URL(url).host);

const response = await exports.default.fetch(request);

        if (!response.ok) {
          console.log(
            "MCP HTTP error:",
            response.status,
            await response.clone().text(),
          );
        }

        return response;
      },
    },
  );

  try {
    await client.connect(transport);
    return await run(client);
  } finally {
    await client.close();
  }
}

function call(name: string, args: Record<string, unknown> = {}) {
  return withClient((client) =>
    client.callTool({ name, arguments: args }),
  );
}

describe("Step 02 Notes MCP server", () => {
  it("lists all four notes tools", async () => {
    const { tools } = await withClient((client) =>
      client.listTools(),
    );

    expect(tools.map((tool) => tool.name).sort()).toEqual([
      "create_note",
      "delete_note",
      "get_note",
      "list_notes",
    ]);
  });

  it("creates and retrieves a note", async () => {
    const created = await call("create_note", {
      title: "Test note",
      content: "This is a test note.",
    });

    expect(created.isError).toBeFalsy();

    const createdData = created.structuredContent as {
      note: { id: string; title: string; content: string };
    };

    expect(createdData.note.title).toBe("Test note");

    const retrieved = await call("get_note", {
      note_id: createdData.note.id,
    });

    expect(retrieved.isError).toBeFalsy();

    const retrievedData = retrieved.structuredContent as {
      note: { id: string; title: string; content: string };
    };

    expect(retrievedData.note.content).toBe("This is a test note.");
  });

  it("keeps concurrent note creations separate", async () => {
    const notes = Array.from({ length: 20 }, (_, i) => ({
      title: `Concurrent note ${i}`,
      content: `Content ${i}`,
    }));

    const results = await Promise.all(
      notes.map((note) => call("create_note", note)),
    );

    results.forEach((result) => {
      expect(result.isError).toBeFalsy();
    });

    const ids = results.map((result) => {
      const data = result.structuredContent as {
        note: { id: string };
      };
      return data.note.id;
    });

    expect(new Set(ids).size).toBe(20);
  });

  it("lists saved notes", async () => {
    const result = await call("list_notes", { limit: 50 });

    expect(result.isError).toBeFalsy();

    const data = result.structuredContent as {
      notes: Array<{ id: string }>;
    };

    expect(Array.isArray(data.notes)).toBe(true);
  });

  it("deletes a note", async () => {
    const created = await call("create_note", {
      title: "Note to delete",
      content: "This note will be deleted.",
    });

    const data = created.structuredContent as {
      note: { id: string };
    };

    const deleted = await call("delete_note", {
      note_id: data.note.id,
    });

    expect(deleted.isError).toBeFalsy();

    const retrieved = await call("get_note", {
      note_id: data.note.id,
    });

    expect(retrieved.isError).toBe(true);
  });
});
