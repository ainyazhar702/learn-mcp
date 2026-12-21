import { McpServer } from "@modelcontextprotocol/server";
import { createMcpHandler } from "agents/mcp/server";
import { z } from "zod";

// Create a fresh server for every request.
function createServer() {
  const server = new McpServer({
    name: "learn-mcp-step-01",
    version: "1.0.0",
  });

  server.registerTool(
    "greet",
    {
      description: "Greet a person by name.",
      inputSchema: {
        name: z.string().trim().min(1).max(100),
      },
      annotations: {
        readOnlyHint: true,
        openWorldHint: false,
      },
    },
    async ({ name }) => ({
      content: [
        {
          type: "text",
          text: `Hello, ${name}!`,
        },
      ],
    }),
  );

  server.registerTool(
    "get_time",
    {
      description:
        "Get the current time. Accepts an optional IANA time zone such as Asia/Karachi. Defaults to UTC.",
      inputSchema: {
        timezone: z.string().trim().min(1).max(100).optional(),
      },
      annotations: {
        readOnlyHint: true,
        openWorldHint: false,
      },
    },
    async ({ timezone = "UTC" }) => {
      const now = new Date();

      try {
        const local = new Intl.DateTimeFormat("en-GB", {
          timeZone: timezone,
          dateStyle: "full",
          timeStyle: "long",
        }).format(now);

        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                timezone,
                local,
                utc: now.toISOString(),
              }),
            },
          ],
        };
      } catch (error) {
        if (!(error instanceof RangeError)) {
          throw error;
        }

        return {
          content: [
            {
              type: "text",
              text: `Unknown time zone: ${timezone}`,
            },
          ],
          isError: true,
        };
      }
    },
  );

  return server;
}

// Create the handler once at module scope.
const handler = createMcpHandler(createServer, {
  route: "/mcp",
});

export default {
  fetch(request, env, ctx) {
    return handler(request, env, ctx);
  },
} satisfies ExportedHandler;