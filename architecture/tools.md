# Tools

A tool is a function an LLM node may call while it works: search the web, read a page, fetch emails, compute a maximum. Tools don't get their own node types. They plug into one generic node, the **AI Tool node** (`ToolNode`), which the user connects to an LLM node's `tool` port and then picks a tool for.

Back to the [overview](../ARCHITECTURE.md). For nodes in general, see [nodes.md](nodes.md).

## Anatomy of a Tool

```
client/src/components/nodes/ToolNode/tools/<Name>Tool/    required
├── descriptor.tsx      export const <Name>ToolDescriptor: ToolDefinition
├── constants.ts        optional: TOOL_SUBTYPE, LOCAL_SECRETS / GLOBAL_SECRETS (tools with secrets)
├── components/         optional: custom settings fields
├── services/           optional: backend calls (graphqlRequest)
└── assets/             optional: icon

server/tools/<Name>Tool/                                    optional, when the tool needs the backend
├── mod.ts              re-exports: resolver, queryDefs (always), typeDefs (if any)
├── types.ts            shared with the client through shared/types.gen.ts
├── schema.ts           GraphQL typeDefs and queryDefs
├── resolver.ts         export const resolver = {Query: ...}
└── service.ts          the work itself

docs/docs/nodes/ai/tools/<subtype>.md                       the user-facing page
```

The client generator picks up every folder with a descriptor and imports `<FolderName>Descriptor` from it (`scripts/client/utils/tools.ts`), so the export's name must match the folder's. Server tool modules support queries only: the tool registry collects `resolver`, `queryDefs` and `typeDefs`, not mutations or subscriptions.

Some tools run entirely in the browser (Max, Min, Sort, CSV to Array, Math); others call the backend (Brave Search, DuckDuckGo, Web Page to Markdown, Form Interaction, the Google tools).

## The Tool Definition

`ToolDefinition` (`client/src/components/nodes/ToolNode/tools/types.ts`):

| Field | Purpose |
|-------|---------|
| `toolSubtype` | The tool's id, saved in workflow files as the AI Tool node's `toolSubtype`. Never rename it. |
| `title`, `icon` | Shown on the node and in Settings → Credentials. |
| `toolSchema` | What the LLM sees: `{name, description, parameters}` (JSON Schema). Name, describe and constrain parameters carefully: the model only knows what's written here. |
| `userConfigSchema` | The settings the user fills in on the node. Wrap it in `extendSystemUserConfigSchema(...)` (`client/src/types/tool.types.ts`, with the other tool types), which adds `requireToolUse`: on by default, or `extendSystemUserConfigSchema({...}, {requireToolUse: false})` for a tool the model may not need. |
| `handlerFactory(userConfig)` | Returns the handler the LLM's calls go to: `async (params) => result`. Bound to the effective config whenever it changes. |
| `runtimeCleanup(userConfig)` | Optional. Returns `async (sessionId) => void`, called once after each LLM run, for tools that open resources per run (Form Interaction's browser session). |
| `renderConfig(props)` | Optional. Custom settings UI. Without it, `UserConfigFields` renders `userConfigSchema` generically. |
| `toSanitize` | Dot paths into the node's data deleted on save, e.g. `userConfig.apiKey`. Every secret field belongs here. |
| `globalSecrets` | Optional. Global store keys the tool shares secrets under ([credentials.md](credentials.md)). |

### The Handler

`handlerFactory` receives the **effective config**: for each field, the value shared in the global store under `<toolSubtype>.<field>` if there is one, else the node's own `userConfig` value. It also receives `browserPath` from Settings. The handler it returns gets:

- the LLM's arguments, as described by `toolSchema.parameters`;
- `toolsPayload`, from the LLM node's input envelope (files and data meant for tools, not for the model);
- `sessionId`, unique per LLM run.

Return a JSON-serializable result. On failure, return `{error: "..."}` with a message the model can act on rather than throwing: the model sees it and may retry or correct its arguments. Sanitize LLM-provided strings before use (`tools/utils/sanitize.ts`).

### The Math Tool

`MathTool` computes in a web worker (`math.worker.ts`), with Compute Engine (`@cortex-js/compute-engine`).

- **The worker** (`mathWorker.ts`) keeps a long calculation from freezing the app, and is the only sure way to stop one: the engine's own time limit can be overrun (a 1.5 s limit took 17 s). It loads the large engine at the first calculation, and runs one at a time.
- **The expression** is read by our own parser (`tokens.ts`, `readExpression.ts`) into a tree the engine takes (MathJSON), never as text by the engine. It accepts only a small notation and the functions in `mathFunctions.ts`, and refuses the rest with a message for the model that says what to write instead. The engine's text syntaxes accept far more and misread some of it without an error: `1/2(3+5)` as 1/16, `2 m` as metres, `15%(240)` as a remainder.
- **No LaTeX:** models write plain text even when asked for LaTeX, and its backslashes get lost in JSON.
- **No regex lookbehind** (`(?<!x)`) in the worker: with one, WebKit before Safari 16.4 can't load it. A test looks for it.
- **To add a function,** add it to `mathFunctions.ts` and to the `expression` parameter's description, with a test.
- **Names:** `i` and `e` are constants, except inside a call that solves for them, derives by them and so on. A variable whose name means something to the engine (`D`, `N`) goes in under another one (`engineNames.ts`).
- **What the engine shouldn't do alone** (`workedOut.ts`) is worked out before the rest, and checked where it can be:
    - Equations (`equations.ts`): each solution is tried in the equation, and roots found with 16 digits are refined. A formula is first rearranged by undoing the operations around the unknown, as the engine gives up on many. Where there's no formula at all, `search.ts` looks for the real solutions, and the result gets a `note` that there may be others. The engine's list isn't trusted to be complete: of an equation with `mod`, `floor` or `round` it gives one solution of many, so those are undone by hand (`7 * n_1 + 3`) or searched, and `leftOut.ts` counts a polynomial's solutions to say how many complex ones aren't listed.
    - Integrals (`integrals.ts`) are compared with their derivative, or with a sum of steps between their bounds (`quadrature.ts`). The steps stop at each place where a part of the function is 0 or turns back (`turningPoints.ts`), as a narrow peak between two steps would be missed without a sign of it.
    - Limits (`limits.ts`) are compared with the function's values close by, on both sides: the engine may look at one only.
    - Eigenvalues (`eigenvalues.ts`) are checked against the matrix's exact characteristic polynomial, and refined with it. The engine's decimals are off from the 4th digit on for one that counts four times. Over 10 rows that takes too long, and the result gets a `note`.
    - Long sums (`sums.ts`) use a formula where the engine knows one, else decimals: it adds up exactly, term by term. Endless ones are estimated from how their first terms go on (`endlessSums.ts`). No term is skipped: one that ordinary numbers can't hold is asked of the engine, and one without a value makes the sum undefined.
    - What can't be confirmed is "Not solved", and an estimate has a `note`: a check that couldn't be made is no confirmation.
- **The answer** (`compute.ts`): what the engine gives back unsolved or undefined is a result that says so, not an error, which the tool loop would have the model correct, failing a required tool. Of an equation's endless complex solutions only the real one is kept (`readableSolutions.ts`): 3 for `2^x = 8`. A `result` can be used in the next expression (`withReadableNames` writes the engine's functions as the reader knows them), except one with a function the notation doesn't have (`Sign`, `Erf`, `LambertW`, `arsinh`), or a system's solutions, `(3, 2)`.
- **The engine's version is pinned**, as it's before 1.0 and releases almost daily. Run the tool's tests before moving to a newer one.
- **Vite** has to be told about the engine (`optimizeDeps` in `client/vite.config.ts`): in development it doesn't look inside workers at startup.

## How an LLM Node Calls Tools

1. **The AI Tool node** (`ToolNode.tsx`) looks up its tool in `toolRegistry` by `toolSubtype`. It checks that required config is present, then stores `handler`, `cleanup` and `toolSchema` in its node data.
2. **The LLM node** (`LlmProcessNode`) finds the AI Tool nodes connected to its `tool` port and builds the list of `{schema, handler, systemUserConfigValues}` for the run (`LlmProcessNode/utils/connections.ts`).
   - Its request (`runAIRequest` in `LlmProcessNode/utils/aiRequest.ts`) wraps each handler to note a run without an error (`trackedTools`), and any failure of the request names those tools (`withToolsRun`), whichever step failed: the tool loop (no answer, a required tool out of retries, a lost connection), a schema's reformat, the parse or an onError match, a later agent or the aggregation in orchestration. What they did stands: a form already sent shouldn't be sent again by a rerun. A cancel's error passes as it came.
3. **The tool loop** (`services/llm/toolLoop.ts`, behind `LlmService.fetchAIResponse`) sends the schemas with the chat request, executes each tool call through the matching handler, and sends the results back to the model until it answers.
   - Tools with `requireToolUse` are retried, up to the LLM node's `maxToolRetries`, until the model calls them.
   - A call to a tool the agent doesn't have is answered with the list of tools it can call, instead of failing the run.
   - The answer leaves out the model's thinking: the reply's own `thinking` field, and what a model writes into the reply (`splitInlineThinking`: MedGemma's `<unused94>`, a `<think>` block). A reply with no text left once its thinking is taken out (empty, blank lines, or thinking alone) fails the run (`finalAnswer`), since an empty output would pass for an answer, and a schema's reformat would make one up from nothing.
4. **After the run**, the LLM node calls every connected tool's `cleanup(sessionId)`.

The LLM node's `agents` has two places, the agent's and the subagents', `null` for one that's off. With the agent off, each element of an array input is a run of its own (`eachElementOutput` in `aiRequest.ts`), with all of the node's tools. With both on (**AI orchestration**), the LLM node plans tasks and runs each as its own agent with its own subset of tools (`LlmProcessNode/utils/aiOrchestration/`). Tools need nothing special for it. The planner also gives each task the attached files it needs (`taskFiles.ts`, which finds them in any input by their headings), and an agent's request has those files only. The plan and the final answer are the agent's, the tasks the subagents', unless their model can't call the tools or read the images a task has (`subagentFor` in `taskModel.ts`): then the agent's. A tool the planner may use while planning goes in `plannerTools`: the planner then plans with the tools, asked for the plan in its system prompt, since a call with tools can't have a format. When that call fails, or its reply gives no task the agents can use (`parsePlan`, which reads every plan), the plan is asked for again without them, held to the plan's schema (`planInShape`), not reformatted as a single call's reply is: a model that has searched may have answered, and a plan made from an answer follows the answer. The copy of the planning request the aggregation reads leaves out the tool list (`PlanningRequest`), as the aggregation has no tools to call. An agent gets only its task (and the results of the tasks it depends on); the aggregation continues the planning conversation (`Plan.history` in `runOrchestration.ts`: the planning request with the input, then the plan) under the node's prompt, not the planning one, which asks for a plan, so the input reaches the final answer. A plan with no tasks skips the agents: the aggregation answers from the input (`NO_TASKS_REQUEST`); a plan the model wrote more text after is read from the first JSON object in the reply.
- A RAG node is orchestrated only when the agent's model calls tools (`isOrchestrated` in `aiRequest.ts`): the agents read the documents only through its search tool, so any other model takes the single call, which reads what the first search found. With such a model (`modelCallsTools` in `stores/ollamaModels.ts`: the model list's `tools`, else Ollama's details of the model, no when unsure), `orchestrationInput` adds the RAG node's search as an ordinary tool entry, `searchDocuments` (`ragSearchTool` in `LlmProcessNode/utils/connections.ts`), sent a query without files: as `plannerTools` for the planner (not required: nudged to search after its plan, a model answers the question instead), and required for the agents of the tasks the planner gives it. The planner's first call is asked for the plan in its system prompt, for the same reason. The planner reads what the first search found before the question, as a single call does.

## Adding a Tool

1. **Create the folder** `client/src/components/nodes/ToolNode/tools/FooTool/` with `descriptor.tsx` exporting `FooToolDescriptor: ToolDefinition`. Copy a similar tool: `MaxTool` (pure client), `DuckDuckGoSearchTool` (backend call, no key), `BraveSearchTool` (backend call with an API key), `GcalendarFetchEventsTool` (a Google API).
   - **A Google API tool** is built with `googleTool({...})` from `tools/utils/google/googleTool.tsx`. It adds what the Google tools share: the Client ID, the OAuth sign-in (Connect button and access token), `maxResults`, `globalSecrets`, `toSanitize` and the settings UI. It also checks the sign-in and `maxResults` before the tool's own `fetch(params, {accessToken, maxResults})` runs. The tool gives its `toolSubtype`, `title`, `icon`, `toolSchema`, the `service` name ("Gmail"), the read-only OAuth `scope` ("gmail.readonly"), its `maxResults` limit and `fetch`. Steps 3, 4 and 6 are then done.
2. **Write `toolSchema`**: a clear `name` (camelCase), a `description` saying when to use it and what it returns, and `parameters` with descriptions and `required`.
3. **Write `userConfigSchema`** with `extendSystemUserConfigSchema({...})`. Mark fields the tool can't work without as `required: true`; the AI Tool node then shows "missing configuration" until they're set.
4. **Write `handlerFactory`.** Validate the config and the arguments, do the work, and return a result or `{error}`.
5. **If it needs the backend,** add `server/tools/FooTool/` (`mod.ts`, `schema.ts`, `resolver.ts`, `service.ts`, `types.ts`), and call it from the client with `graphqlRequest<T>(...)`. A credential (an API key, an access token) goes as the request's `Authorization: Bearer <token>` header, not as a query argument. The resolver reads it with `bearerToken(request)` (`server/utils/bearerToken.ts`).
6. **If it holds secrets,** follow [credentials.md](credentials.md#adding-a-secret-to-a-tool): a `constants.ts` with `TOOL_SUBTYPE`, `LOCAL_SECRETS` and `GLOBAL_SECRETS`; `globalSecrets` and `toSanitize` built from them; settings fields reading the shared value.
7. **If it opens resources per run,** add `runtimeCleanup`, and key the resources by `sessionId`.
8. **Regenerate and check:** `bun run precompile`, `cd client && bunx tsc -b`, `bun run lint`, `bun run test`.
9. **Document it:** add `docs/docs/nodes/ai/tools/foo.md` (copy a neighbour's layout), add it to `docs/sidebars.ts` under "AI Tool Node", and add a screenshot under `docs/static/img/nodes/ai-tool/`.
