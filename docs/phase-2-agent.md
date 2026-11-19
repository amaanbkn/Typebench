# Phase 2 — Model-backed adapter

## Delivered

- Registered an `openai` adapter implementing the existing `CodingAgent` contract.
- Added an OpenAI Responses API function-tool loop using native `fetch`, so no extra package or committed credential is needed.
- Added workspace-scoped tools for listing, reading, and writing files and running bounded commands. Paths that escape the workspace, symlinks, and credential-like files are blocked. Commands run without a shell; only package managers, Node.js, and read-only Git status/diff are allowed.
- Added configurable API base URL, model, retry count, maximum tool calls, and per-command timeout. API calls stop at the task timeout; transient request failures retry within the deadline.
- Kept `OPENAI_API_KEY` out of logs, result text, and child command environments. Provider errors redact key material. Responses are sent with `store: false`.
- Added adapter type, provider, and model metadata to agent-run and benchmark-run artifacts and summaries. Existing adapters are labeled as test-only, heuristic, or stub, so they are not misreported as model-backed.
- Updated adapter and setup documentation with configuration examples and execution limits.

The implementation follows the OpenAI function-calling flow: send tool definitions, execute returned function calls locally, submit tool outputs, and continue until the model returns without a tool call. See [OpenAI function calling documentation](https://developers.openai.com/api/docs/guides/function-calling).

## Verification

- Full source typecheck passed with `node node_modules/typescript/bin/tsc --noEmit`.
- Focused adapter tests passed, covering the Responses endpoint, file modification, a command with credential-stripped environment, token usage, retry after HTTP 429, HTTP 401 redaction, incomplete output, timeout handling, missing API key, and registry execution through a local Git fixture.
- The fixture run saved a patch and a `result.json` containing `agentType: "model-backed"`, provider, and model.
- Full project test suite passed, including the new adapter test.
- The focused tests replace `fetch` with a local mock Responses endpoint. They do not contact OpenAI or incur API usage.

## Configuration

Set `OPENAI_API_KEY` and `TYPEBENCH_OPENAI_MODEL`, then use:

```bash
npm run typebench -- run --release 0.2.0 --agent openai --limit 1
```

Optional environment variables and limits are listed in [`agents/README.md`](../agents/README.md).

## Known limit

The workspace tool contract does not create an operating-system sandbox. Package-manager scripts and Node programs run with the user's filesystem and network permissions. Run tasks in a dedicated environment and use repositories you trust. A live API smoke run remains unverified because no billable provider request was made during this phase.
