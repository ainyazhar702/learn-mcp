# Step 03: Resources and Prompts

## 1. Tools, Resources, and Prompts

MCP provides three different primitives:

- **Tools:** Tools allow the AI model to perform actions. They are useful when the model needs to execute an operation, such as creating, deleting, or listing notes.
- **Resources:** Resources provide data that the AI application can read. They are useful when the model needs the actual content of a saved note.
- **Prompts:** Prompts provide reusable instructions and message templates that help guide the model through a task.

## 2. Why Each Primitive Was Used

### Tools
The Notes server uses tools for:
- `list_notes`: Discover available notes.
- `get_note`: Retrieve a note by its ID.
- `create_note`: Save a new note.
- `delete_note`: Delete a saved note.

These are actions, so tools are the appropriate primitive.

### Resources
Each saved note is available through a resource URI:

`note://{id}`

The resource template allows clients to discover available notes and read an individual note's content.

Resources are appropriate because note content is data that the model needs to read, not an action it needs to execute.

### Prompts
The server provides a prompt named `summarize_notes`.

It accepts an optional `tag` argument and instructs the model to:
1. Use `list_notes` to discover notes.
2. Read relevant note resources.
3. Focus on the supplied tag or topic.
4. Organize the summary into clear points.
5. Avoid inventing information.

Prompts are appropriate because they provide reusable task instructions.

**Note:** The current note schema does not store a separate tag field. The optional `tag` argument is therefore used as a topic or focus instruction, not as a database filter.

## 3. Why MCP Prompts Are Rarely Used Today

MCP prompts are useful, but they are not always the preferred way to provide reusable instructions.

Many AI applications already have their own system prompts, built-in workflows, and user-interface controls. Developers may choose those approaches instead of exposing prompts through MCP.

Another reason is that prompts depend on client support. Different MCP clients may display, discover, or invoke prompts differently.

## 4. MCP Prompts vs. Skills

MCP prompts and skills serve different purposes.

### MCP Prompts
- The user or application typically chooses a prompt.
- The prompt is requested when the client needs it.
- It provides a reusable message or instruction for a particular task.
- It is useful for guiding a specific interaction.

### Skills
- The AI agent can identify and select a relevant skill based on the task.
- Skill instructions can be loaded when they are needed.
- A skill can provide more complete task guidance and supporting resources.
- Skills can make workflows more reusable across different tasks and clients when supported by the relevant agent environment.

In this bootcamp, MCP Skills are explored later in Step 10.

## 5. Resource Change Notifications

When a note is created or deleted, the server calls the resource-list change notification.

This tells subscribed clients that the available resource list has changed.

A client must have an active `subscriptions/listen` stream on the same handler to receive the notification. A client that is not listening should not be expected to receive it.

## 6. Testing

The following checks were completed:

- TypeScript typecheck passed.
- All 10 existing Vitest tests passed.
- MCP Inspector connected successfully.
- All four note tools appeared in Inspector.
- The `note` resource template appeared.
- A test note was successfully created and read using its resource URI.
- The `summarize_notes` prompt appeared and returned the expected instructions.
