# Typebench Completion Roadmap

This roadmap turns the current benchmark MVP into a reproducible, model-backed TypeScript coding benchmark. It is organized so each phase produces a reviewable outcome and can be accepted before the next phase begins.

## Current baseline

- The CLI, task runner, evaluator, scorer, dataset validation and release workflow, repeated-trial protocol, and leaderboard are present.
- Release `v0.2.0` contains 9 tasks across Hono, tRPC, and Zod.
- The `openai` adapter uses the OpenAI Responses API; local mock-server tests exercise the provider flow, but a live provider request has not been made.
- Historical `ts-solver` results are heuristic and `nemotron` is a stub. They are not model-backed benchmark results.
- Reliability summaries exclude infrastructure-unavailable task trials from agent pass rates and scores, and reject runs with mismatched release/task identities.

## Phase 1 — Establish a trustworthy baseline — complete

**Goal:** Confirm that a clean checkout can install, build, validate, and execute the documented workflows, and resolve any discrepancies between docs and behavior.

**Deliverables:**

- A recorded baseline for install, typecheck, tests, release checksum verification, readiness validation, and a small end-to-end fixture run.
- Fixes for reproducible failures found in those checks.
- Updated setup and CLI documentation matching actual commands and adapter behavior.
- A documented distinction between tracked source/data and generated run artifacts.

**Completion checks:**

- The documented local checks pass from a clean dependency install.
- The frozen release verifies against its checksums.
- A fixture run can be evaluated, scored, and included or intentionally excluded from reporting as documented.

**Outcome:** The documented local checks pass, full-source typechecking covers the dataset, evaluator, harness, and scoring code, and stale adapter documentation has been corrected. A GitHub Actions workflow now runs build, typecheck, tests, readiness validation, and frozen-release verification on Node.js 24. Docker-backed task validation remains unavailable because the Docker daemon was not running during the recorded baseline; see [`phase-1-baseline.md`](./phase-1-baseline.md). This is an environment limitation, not a passing sandbox validation result.

## Phase 2 — Deliver a real model-backed agent adapter — implementation complete

**Goal:** Make Typebench able to evaluate at least one actual coding model through a configurable provider integration.

**Deliverables:**

- A provider-backed adapter with configurable model, endpoint/provider, credentials via environment, timeout, and retry behavior.
- A documented agent execution contract, including allowed tools, workspace access, completion signal, and resource limits.
- Clear separation between model-backed adapters and mock/heuristic adapters in CLI output and reports.
- Safe handling of credentials and redaction of secrets from logs and persisted results.

**Completion checks:**

- A user can configure the adapter without editing source code or committing credentials.
- A controlled fixture task completes through the actual provider path and produces a traceable run record.
- Provider failures, timeouts, and incomplete responses are represented distinctly from task failures.

**Outcome:** The registered `openai` adapter uses the Responses API with scoped file and command tools, configured limits, retries, metadata, and secret redaction. A local mock Responses endpoint exercised a fixture through the normal runner and persisted a model-backed result. No live, billable provider request was made; see [`phase-2-agent.md`](./phase-2-agent.md). Only OpenAI Responses (and compatible endpoints implementing that API/tool contract) are currently supported; Anthropic and Google Gemini adapters do not exist.

**Remaining validation:** Make a small live provider request with a user-configured API key and a dedicated trusted workspace. The mock endpoint test does not verify account permissions, model availability, billing, or live-provider response compatibility.

## Phase 3 — Expand and strengthen the dataset

**Goal:** Increase task and repository coverage while preserving the existing release and its reproducibility guarantees.

**Deliverables:**

- A proposed target for repository count, task count, and task-category coverage, agreed before curation work starts.
- Additional validated tasks from a broader set of TypeScript projects, including varied difficulty and issue types.
- Automated checks for task balance, duplication/overlap, prompt leakage, and reproducibility.
- A new immutable release (for example `v0.3.0`) containing only tasks that pass baseline-fails/fix-passes validation.

**Completion checks:**

- Every task in the new release has a verified historical baseline and fix.
- Release checksums and task counts match the release manifest.
- The existing `v0.2.0` release remains verifiable and unchanged.

## Phase 4 — Make benchmark comparisons statistically reliable

**Goal:** Ensure repeated trials and comparisons are sufficiently controlled and interpretable for model evaluation.

**Deliverables:**

- A documented protocol for trial count, task ordering, time/resource limits, retries, and missing or invalid runs.
- Statistical summaries with uncertainty intervals and per-task results, alongside aggregate scores.
- Run metadata for model/provider/version, adapter version, benchmark release, execution environment, and relevant inference settings.
- Explicit completeness rules for comparisons and leaderboard inclusion.

**Completion checks:**

- Re-running the same protocol produces complete, machine-readable reports with all required metadata.
- Incomplete or infrastructure-failed trials cannot silently appear as ordinary low scores.
- Reports expose enough detail to reproduce and interpret comparisons.

**Progress:** Reliability reports now track evaluated tasks and task-trials separately from infrastructure failures. Infrastructure failures are excluded from pass rates and scores; reports with no evaluable results show N/A rather than zero, and runs with mismatched releases or task sets are rejected. Score intervals use Student-t critical values for small samples and are omitted when there is only one evaluable run. Still needed: confirm the statistical protocol for publication, record runtime/inference settings consistently, and run controlled repeated trials with live models.

## Phase 5 — Package for dependable use and maintenance

**Goal:** Make Typebench straightforward to install, operate, extend, and maintain beyond the repository author's environment.

**Deliverables:**

- CI checks for typecheck, unit/integration fixtures, dataset integrity, and release verification.
- A clean user setup path, including supported runtime versions and Docker requirements.
- Versioning and migration guidance for CLI, protocol, result schema, and dataset releases.
- Operational guidance for storage growth, artifact cleanup, and release curation.

**Completion checks:**

- CI validates the core workflow on supported environments.
- A new contributor can add and validate a task or adapter using the documented instructions.
- A user can run a benchmark, inspect results, and understand limitations without relying on undocumented steps.

**Progress:** Added a GitHub Actions workflow for build, typecheck, tests, readiness validation, and v0.2.0 integrity verification on Node.js 24. It still needs to run successfully on GitHub; versioning/migration guidance, operational artifact policies, and contributor walkthroughs remain.

## Suggested order and review gates

1. Agree on measurable repository/task/category targets before curating the next release.
2. Run Docker-backed readiness in an environment with Docker enabled.
3. Make a controlled live OpenAI API smoke run (or configure a compatible Responses endpoint); do not present the mock-server test as a live model evaluation.
4. Build and independently validate a broader task set, then run repeated live-agent trials before making comparative claims.
5. Confirm the new CI workflow on GitHub and finish versioning, migration, and generated-artifact operations guidance.

Each phase should end with a concise report of changes, checks run, known limitations, and a decision to proceed, revise, or stop.

## Out of scope until separately approved

- Publishing results or benchmark releases externally.
- Committing or configuring paid provider credentials.
- Claiming broad representativeness based solely on a larger task count; coverage targets should be reviewed explicitly.
