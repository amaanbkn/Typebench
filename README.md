# Typebench

Typebench is a reproducible benchmark that evaluates AI coding agents on real-world TypeScript engineering tasks derived from historical commits across popular repositories. Each task begins at an exact pre-fix commit and evaluates agents against focused test suites, TypeScript typechecking, and regression integrity with deterministic scoring.

## Task set (Canonical release: v0.2.0)

The canonical benchmark release is **v0.2.0**, containing **9 fully validated tasks** across 3 major TypeScript open-source repositories:
- **[Hono](https://github.com/honojs/hono)**: 3 tasks (API routing, query parameter parsing, media-type negotiation)
- **[tRPC](https://github.com/trpc/trpc)**: 3 tasks (Type inference, schema batching, link headers)
- **[Zod](https://github.com/colinhacks/zod)**: 3 tasks (JSON schema conversion, cyclic type inference, cache isolation)

- **Release Fingerprint**: `sha256:7cf632e0304c6a17d563eaa9fe305ae4d33eeec4499157ccc3ced4a0df8e2742`
- **Validation Rule**: Strict `baseline-fails-fixed-passes` verification; each task reproduces a failing baseline before the fix and 100% test pass with the historical fix.

## Architecture & How It Works

Typebench operates through 4 decoupled, auditable phases:

```
[ Dataset Release ] ---> [ Agent Execution ] ---> [ Independent Evaluation ] ---> [ Deterministic Scorer ]
   (Frozen v0.2.0)          (Workspace Tools)          (Runtime & Typecheck)          (70 / 15 / 15 Metric)
```

1. **Dataset Release Checkpoint**: Tasks are pinned to immutable base commits and cryptographic SHA-256 fingerprints. Any modification to prompts or task definitions triggers a tamper warning.
2. **Agent Execution Loop**: The agent interacts inside an isolated workspace via safe, workspace-relative tools (`list_files`, `read_file`, `write_file`, `run_command`). Host credentials and environment secrets are never passed to the child workspace.
3. **Independent Evaluation**: The evaluation harness applies the agent's patch to a fresh repo checkout and runs targeted benchmark tests, full typechecks (`tsc --noEmit`), and regression suites in Docker or local sandboxes.
4. **Deterministic Scoring**: Performance is scored on a standardized 0–100 scale:
   - **70% Benchmark Test Correctness**: Targeted unit/integration tests must pass.
   - **15% Typecheck Correctness**: Full TypeScript typecheck passes without errors or `any` escapism.
   - **15% Regression Integrity**: Existing test suites must remain green.

## Benchmark Results

<!-- RESULTS:START -->
_No model-backed results yet for release v0.2.0._

### Baseline & Heuristic Reference Results (v0.2.0)

| Agent | Type | Tasks | Pass Rate | Mean Score | Provider / Model |
| :--- | :--- | :---: | :---: | :---: | :--- |
| **ts-solver** | Heuristic | 18 | 0.0% | 0.0/100 | — |

<!-- RESULTS:END -->

> [!NOTE]
> Update the results table automatically from saved benchmark reports by running:
> ```bash
> npm run readme:results
> ```

## Quickstart

### Prerequisites
- Node.js 24 (or Node.js 18+ for Typebench tooling)
- npm
- Docker (optional, for sandboxed container validation)

### 1. Install & build
```bash
git clone https://github.com/amaanbkn/Typebench.git
cd Typebench
npm ci
npm run build
npm test
```

### 2. Configure credentials (optional, for LLM agents)
```bash
cp .env.example .env
# Fill in OPENAI_API_KEY or NVIDIA_API_KEY as needed
```

### 3. Check configuration with dry run (zero cost)
```bash
npm run dry-run -- --agent ts-solver --release 0.2.0
npm run dry-run -- --agent openai --release 0.2.0
```

### 4. Run baseline evaluations
```bash
# Run local heuristic baseline (3 trials per task)
npm run baselines:ts-solver

# Run OpenAI agent
npm run baselines:openai

# Run Nemotron agent
npm run baselines:nemotron
```

See [docs/running-baselines.md](./docs/running-baselines.md) for full commands, trial options, rate-limit recovery, and resuming.

## Static web dashboard

Typebench includes a static web dashboard (Vite + React + TypeScript) with light/dark mode and full task inspection:

```bash
# Export public data from the canonical release
npm run export:web -- --release 0.2.0

# Start local preview server
npm run dev:web
```

The static site reads only generated JSON in `web/public/data/` and never touches API keys or raw transcripts.

## Documentation

- [Methodology & Protocol](./docs/methodology.md): Task curation, anti-contamination, and scoring details.
- [Running Baselines](./docs/running-baselines.md): Step-by-step instructions for running models and verifying transcripts.
- [Agent Adapters](./agents/README.md): How to implement and register custom coding agents.
- [Contributing](./CONTRIBUTING.md): Guidelines for submitting new tasks or agent adapters.

## License

[MIT](./LICENSE)
