# Agent Adapters

Typebench currently registers adapters in [`agent-runner.ts`](agent-runner.ts). The built-in names are `mock`, `nemotron`, `ts-solver`, and `openai`. Each run records its adapter type; the first three are marked test-only, stub, and heuristic, respectively. See the root README for their limitations.

## Agent interface

Implement `CodingAgent` from [`base-agent.ts`](base-agent.ts), or extend `AbstractCodingAgent`:

```typescript
export interface CodingAgent {
  readonly name: string;
  initialize?(): Promise<void>;
  run(context: AgentContext): Promise<Omit<AgentResult,
    'runId' | 'taskId' | 'changedFiles' | 'patch' | 'timestamp'>>;
  cleanup?(): Promise<void>;
}
```

`AgentContext` provides the task prompt, repository and base commit, isolated workspace path, timeout, and environment information. The runner records the resulting patch and execution output.

## Add an adapter

1. Create a directory under `agents/<agent-name>/`.
2. Implement `CodingAgent` or extend `AbstractCodingAgent`.
3. Export the adapter as the directory's default export.
4. Import it and add it to `AGENT_REGISTRY` in `agent-runner.ts`.

## Run an adapter

The `run` command executes tasks from a frozen dataset release; it does not accept a task ID. Use `--limit 1` to run only the first task in the release:

```bash
npm run typebench -- run --release 0.2.0 --agent <registered-agent-name> --limit 1
```

Use `npm run typebench -- --help` and `npm run typebench -- run --help` to inspect commands and options.

## OpenAI Responses adapter

The `openai` adapter calls the OpenAI Responses API and runs a client-side function-tool loop. It has file listing, file reading, file writing, and bounded command tools. Paths are restricted to the checked-out task workspace; symlinks and credential-like files are blocked. Commands run without a shell, are limited to package managers, Node.js, or read-only Git status/diff, have a timeout, and do not inherit environment variables whose names indicate secrets.

From the project root, run `cp .env.example .env` and edit `.env` to set `OPENAI_API_KEY` and `TYPEBENCH_OPENAI_MODEL`. The CLI loads this file automatically, without overriding variables already set in the shell. Optional settings are `TYPEBENCH_OPENAI_BASE_URL` (default `https://api.openai.com/v1`), `TYPEBENCH_OPENAI_MAX_RETRIES` (default `2`), `TYPEBENCH_OPENAI_MAX_TOOL_CALLS` (default `80`), and `TYPEBENCH_OPENAI_MAX_COMMAND_SECONDS` (default `60`). Retries are bounded and apply to transient request failures. Responses are sent with `store: false`. Run results contain adapter/model metadata and token counts.

## Nemotron Chat Completions adapter

The `nemotron` adapter calls NVIDIA's OpenAI-compatible Chat Completions API with tool calling support. It shares the same workspace tools (`list_files`, `read_file`, `write_file`, `run_command`), credential isolation, time limits, and redacted transcript logging as the OpenAI adapter.

Configure via `.env`:
- `NVIDIA_API_KEY`: API key for NVIDIA API Catalog (required for live calls)
- `TYPEBENCH_NEMOTRON_MODEL`: Target model (default: `nvidia/llama-3.1-nemotron-70b-instruct`)
- `TYPEBENCH_NEMOTRON_BASE_URL`: Base URL (default: `https://integrate.api.nvidia.com/v1`)
- `TYPEBENCH_NEMOTRON_MAX_RETRIES`: Retry limit on rate limits/transient errors (default: `2`)
- `TYPEBENCH_NEMOTRON_MAX_TOOL_CALLS`: Tool calling budget (default: `80`)
- `TYPEBENCH_NEMOTRON_MAX_COMMAND_SECONDS`: Subprocess timeout in seconds (default: `60`)

Empty patches, provider errors, missing credentials, rate limits exceeding retries, and model refusals are reported cleanly as `agent_error` rather than penalizing scores.

Each OpenAI or Nemotron run also saves `transcript.json` in `results/runs/<run-id>/`, recording redacted request and response bodies, tool calls/results, refusals, and errors for diagnosis. Transcripts include task prompts, repository context, and tool data; keep run artifacts private and do not commit them.

The tool runner is a workspace-scoped application contract, not an operating-system sandbox. Package manager scripts and Node programs execute with the current user's filesystem and network permissions. Use a dedicated environment for task execution and do not run the adapter against repositories or workspaces you do not trust.
