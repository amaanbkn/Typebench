# Typebench Benchmark Findings & Post Template

_Note: This document is a draft findings report. All benchmark numerical metrics are represented by clearly marked TODO placeholders pending completion of baseline model runs. Do not fabricate or invent figures._

---

## Executive Summary

We evaluated state-of-the-art coding agents on **Typebench v0.2.0**, a standardized benchmark of real-world TypeScript engineering challenges. Each task evaluates an agent's ability to navigate large modular codebases, produce syntactically and semantically valid TypeScript edits, satisfy strict static typechecking (`tsc --noEmit`), and preserve regression suites.

### Key Headline Results (Release v0.2.0, 9 Tasks, 3 Trials Each)

| Agent / Model | Type | Pass Rate (Pass@1) | Mean Score (0–100) | Typecheck Pass Rate | Avg Duration |
| :--- | :--- | :---: | :---: | :---: | :---: |
| **Heuristic (`ts-solver`)** | Heuristic | [TODO: number]% | [TODO: number]/100 | [TODO: number]% | [TODO: duration]s |
| **OpenAI (`gpt-4o` / configured model)** | Model-backed | [TODO: number]% | [TODO: number]/100 | [TODO: number]% | [TODO: duration]s |
| **NVIDIA Nemotron (`70b-instruct`)** | Model-backed | [TODO: number]% | [TODO: number]/100 | [TODO: number]% | [TODO: duration]s |

---

## Detailed Observations

### 1. TypeScript Static Typing vs. Runtime Correctness
- **Hypothesis**: Many agents can craft runtime JavaScript solutions that satisfy unit tests, but fail static TypeScript compiler checks due to unsound type assertions or missing type narrowing.
- **Observed Data**:
  - In [TODO: number]% of trials, the model passed runtime unit tests but incurred penalties on the 15% Typecheck Soundness component.
  - Common type error patterns included [TODO: describe compiler errors, e.g. TS2322, TS2345].

### 2. Multi-Trial Reliability & Stochastic Flakiness
- Under Protocol v1.0.0, agents are evaluated across 3 independent trials.
- **Consistency Rate**:
  - `ts-solver`: [TODO: number]%
  - `openai`: [TODO: number]%
  - `nemotron`: [TODO: number]%
- [TODO: number] tasks exhibited stochastic flips (solving in 1 trial but failing in another), illustrating the critical importance of multi-trial evaluation over single-shot pass rates.

### 3. Tool Usage and File Modifications
- Analysis via `npm run summarize:transcripts` revealed:
  - Average tool calls per completed task: [TODO: number] calls.
  - Read vs. Write ratio: [TODO: ratio]
  - Tasks where models completed without workspace edits (`agent_error` empty patch): [TODO: number] instances.

---

## Conclusion & Next Steps

[TODO: Summary of comparative model performance once baseline runs are completed].

To reproduce these results or run your own models:
```bash
npm run typebench -- run-all --release 0.2.0 --agent <agent-name> --trials 3
npm run leaderboard -- --release 0.2.0
```
