# Phase 1 Baseline Report

Run on 2026-11-07 in the Typebench workspace.

## Outcome

Phase 1 is complete for checks available in this environment. The regular build, test, readiness, and release-integrity checks pass. Docker-backed task execution could not run because the Docker daemon is unavailable, so sandbox reproducibility remains unverified here.

## Environment

- Node.js: `v26.13.0`
- npm: `11.20.0`
- Dependency install: `npm ci` completed successfully.
- Install reported 8 dependency audit findings: 2 moderate, 2 high, and 4 critical. This phase recorded the warning but did not change dependency versions.

## Checks

| Check | Result | Notes |
|---|---|---|
| `npm ci` | Pass | First sandboxed attempt hit an `EPERM` launching esbuild. The install completed when rerun with elevated execution. |
| `npm run typecheck` | Pass | TypeScript coverage was expanded to include dataset, evaluator, harness, and scoring sources. This exposed and fixed a stale `ScoredCandidate` type import in `dataset/quality-filter.ts`. |
| `npm test` | Pass | Full suite passed, including dataset readiness, release tamper detection, evaluator, benchmark orchestration, multi-agent session, protocol, real-agent fixture workflow, statistics, and scoring checks. Rerun after the type fix also passed. |
| `npm run validate` | Pass | 9 of 9 release tasks reported ready; 0 need review; 0 rejected. |
| `npm run typebench -- verify --release 0.2.0` | Pass | 9 of 9 tasks matched the frozen release fingerprint `sha256:7cf632e0304c6a17d563eaa9fe305ae4d33eeec4499157ccc3ced4a0df8e2742`. |
| Fixture end-to-end workflow | Pass | The test suite ran a fixture benchmark, evaluated and scored it, exercised multi-agent comparison, and completed the repeated-trial adapter validation fixture. |
| `npm run typebench -- readiness --run-sandbox --verbose` | Blocked by environment | All tasks showed `needs-review` because `docker info` could not connect to the Docker daemon at `~/.docker/desktop/docker.sock`. This does not establish that the tasks fail in Docker. |

The sandbox initially blocked `tsx` from creating its IPC socket under `/tmp`; the test suite and readiness check passed when rerun with elevated execution. No task files, manifest entries, release snapshots, or package lock changes were made.

## Changes made

- Expanded `tsconfig.json` coverage to the core dataset, evaluator, harness, and scoring modules.
- Fixed the invalid `ScoredCandidate` import in `dataset/quality-filter.ts` to use the existing `CandidateCommit` type.
- Corrected [`agents/README.md`](../agents/README.md) to match the implemented `CodingAgent` interface, registry, and CLI usage.
- Documented generated result artifacts in the root README. Test runs write fixture reports under `results/`; they may appear as untracked files and should be reviewed before committing.

## Remaining Phase 1 caveats

- Rerun Docker-backed readiness in an environment with a working Docker daemon before treating sandbox execution as verified.
- The npm install audit summary should be investigated in a dedicated dependency-maintenance change; dependency upgrades were not part of this baseline phase.
