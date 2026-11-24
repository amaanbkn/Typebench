# Running Baselines Guide

This document describes how to execute baseline evaluations across Typebench releases.

## ⚠️ Cost and Rate-Limit Warnings

Running full benchmark evaluations against commercial LLM APIs will invoke model inference and tool calling loops across multiple tasks and trials:
- **Cost**: A 3-trial run on the 9 tasks of release v0.2.0 generates 27 task executions. Depending on the model, each task execution can consume 10k–50k tokens (including repeated workspace tool iterations). Verify your credit balance and spend limits on OpenAI / NVIDIA Cloud before starting full runs.
- **Rate Limits (429)**: Commercial API endpoints have request-per-minute (RPM) and token-per-minute (TPM) limits. The adapters implement bounded exponential backoff (`TYPEBENCH_OPENAI_MAX_RETRIES`, `TYPEBENCH_NEMOTRON_MAX_RETRIES`), but exceeding hard provider quota will abort the run.

## 1. Dry Run Verification (No Provider Calls, No Cost)

Before spending tokens or running benchmarks, verify your local configuration and credentials without calling any external provider:

```bash
# Check ts-solver (heuristic baseline, no keys required)
npm run dry-run -- --agent ts-solver --release 0.2.0

# Check OpenAI configuration & API key presence
npm run dry-run -- --agent openai --release 0.2.0

# Check Nemotron configuration & API key presence
npm run dry-run -- --agent nemotron --release 0.2.0
```

## 2. Running Baselines (3 Trials per Task)

### A. Heuristic Baseline (`ts-solver`)
`ts-solver` is a fast local AST/heuristic baseline that requires no network access and no API keys:

```bash
npm run baselines:ts-solver
# Or via CLI directly:
npm run typebench -- run-all --release 0.2.0 --agent ts-solver --trials 3
```

### B. OpenAI Baseline (`openai`)
Requires `OPENAI_API_KEY` and `TYPEBENCH_OPENAI_MODEL` in `.env` or shell:

```bash
npm run baselines:openai
# Or via CLI directly:
npm run typebench -- run-all --release 0.2.0 --agent openai --trials 3
```

### C. Nemotron Baseline (`nemotron`)
Requires `NVIDIA_API_KEY` and `TYPEBENCH_NEMOTRON_MODEL` in `.env` or shell:

```bash
npm run baselines:nemotron
# Or via CLI directly:
npm run typebench -- run-all --release 0.2.0 --agent nemotron --trials 3
```

## 3. Rate-Limit Recovery and Resuming

If a run is interrupted by rate limits or a network drop:
- Use `--limit <n>` to test or run only a subset of tasks first (e.g. `--limit 1` or `--limit 3`).
- Use `--resume` with `run` to skip tasks that already have evaluated scores:
  ```bash
  npm run typebench -- run --release 0.2.0 --agent openai --resume
  ```

## 4. Evaluating, Scoring, and Generating Leaderboard

When individual runs finish:

```bash
# 1. Generate CLI leaderboard rankings from all saved benchmark reports:
npm run leaderboard -- --release 0.2.0

# 2. Export public data for the frontend:
npm run export:web -- --release 0.2.0
```

## 5. Transcript Verification

Verify that models actually invoked tools and modified repository files:

```bash
# Summarize all recorded runs:
npm run summarize:transcripts

# Or inspect a specific run:
npm run summarize:transcripts -- --run results/runs/<run-id>
```

The summary tool displays:
- Number of tool calls executed (`list_files`, `read_file`, `write_file`, `run_command`)
- Files written in the workspace
- Run status and redacted errors (all API keys are stripped)
