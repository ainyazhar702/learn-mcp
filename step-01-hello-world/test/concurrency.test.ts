import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

async function withClient<T>(run: (client: Client) => Promise<T>): Promise<T> {
  const client = new Client(
    { name: "test-client", version: "1.0.0" },
    { versionNegotiation: { mode: "auto" } },
  );
  // Send requests to the Worker inside the test runtime, not over the network.

  const transport = new StreamableHTTPClientTransport(
    new URL("http://localhost/mcp"),
    {
      fetch: (url, init) => {
        const request = new Request(url, init);
        request.headers.set("Origin", "http://localhost");
        return exports.default.fetch(request);
      },
    },
  );
try {
    return await run(client);
  } finally {
    await client.close();}
  }

function call(name: string, args: Record<string, unknown>) {
  return withClient((client) => client.callTool({ name, arguments: args }));
}

function textOf(result: Awaited<ReturnType<typeof call>>) {
  const block = result.content[0];
  return block?.type === "text" ? block.text : "";
}

describe("MCP server", () => {
  it("lists both tools", async () => {
    const { tools } = await withClient((client) => client.listTools());
    expect(tools.map((tool) => tool.name).sort()).toEqual(["get_time", "greet"]);
  });

  it("keeps concurrent greetings separate", async () => {
    const names = Array.from({ length: 50 }, (_, i) => `user-${i}`);
    const results = await Promise.all(names.map((name) => call("greet", { name })));
    expect(results.map(textOf)).toEqual(names.map((name) => `Hello, ${name}!`));
  });

  it("keeps concurrent time zones and errors separate", async () => {
    const zones = ["UTC", "Asia/Karachi", "Europe/London", "Not/AZone"];
    const requested = Array.from({ length: 40 }, (_, i) => zones[i % zones.length]!);
    const results = await Promise.all(
      requested.map((timezone) => call("get_time", { timezone })),
    );

    results.forEach((result, i) => {
      const timezone = requested[i]!;
      if (timezone === "Not/AZone") {
        expect(result.isError).toBe(true);
        expect(textOf(result)).toContain(timezone);
      } else {
        expect(result.isError).toBeFalsy();
        expect(JSON.parse(textOf(result)).timezone).toBe(timezone);
      }
    });
  });
});
