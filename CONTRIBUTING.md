# Contributing to Typebench

Thank you for contributing to Typebench! We welcome contributions of new benchmark tasks, agent adapters, and tooling improvements.

## 1. Adding a Benchmark Task

All tasks in Typebench reflect real-world bugs or features resolved in popular open-source TypeScript repositories.

### Requirements for Inclusion
1. **Pre-fix baseline**: The task must begin at the historical parent commit of the bug fix / feature.
2. **Reproducible failure**: When the fix commit's test file is overlaid onto the parent commit, tests must fail cleanly (`baseline-fails`).
3. **Reproducible resolution**: With the historical fix applied, all tests must pass (`fixed-passes`).
4. **Anti-contamination**: The task prompt (`prompt.md`) must describe the problem and requirements clearly without leaking git commit SHAs, PR URLs, or verbatim patch snippets.

### Step-by-Step Task Creation
1. Create a directory `tasks/<task-id>/` (e.g. `tasks/hono-abc1234/`).
2. Add `task.json`:
   ```json
   {
     "taskId": "hono-abc1234",
     "repository": "hono",
     "repositoryUrl": "https://github.com/honojs/hono",
     "baseCommit": "<pre-fix-commit-sha>",
     "targetedTests": ["src/client/client.test.ts"],
     "taskStatus": "needs-review"
   }
   ```
3. Add `metadata.json` with ground truth fix details and candidate signals.
4. Add `prompt.md` with clear instructions, problem overview, and verification commands.
5. Validate task readiness:
   ```bash
   npm run validate
   ```
6. Run the Docker-backed candidate validator to produce a validation report:
   ```bash
   npx tsx scripts/validate-candidate.ts --task tasks/<task-id>
   ```
7. Only tasks verified as `baseline-fails-fixed-passes` are promoted to `taskStatus: "ready"` for inclusion in a new release checkpoint.

## 2. Adding an Agent Adapter

1. Create a directory in `agents/<agent-name>/` (e.g., `agents/my-agent/index.ts`).
2. Extend `AbstractCodingAgent` from `agents/base-agent.ts`:
   ```typescript
   import { AbstractCodingAgent, AgentContext, AgentResult } from '../base-agent.js';

   export class MyAgent extends AbstractCodingAgent {
     readonly name = 'my-agent';
     readonly agentType = 'model-backed';
     readonly provider = 'my-provider';
     readonly model = 'my-model';

     async run(context: AgentContext): Promise<Omit<AgentResult, 'runId' | 'taskId' | 'changedFiles' | 'patch' | 'timestamp'>> {
       // Inspect files with safe tools, execute changes, return completed status
     }
   }
   export default new MyAgent();
   ```
3. Register the agent in `agents/agent-runner.ts`.
4. Add unit/mock tests (e.g. `agents/test-my-agent.ts`) verifying credentials handling, tool loops, and timeouts without invoking live external endpoints.
5. Document configuration in `agents/README.md` and `.env.example`.

## 3. Pull Request Guidelines

- Run `npm run typecheck`, `npm run build`, and `npm test` locally before submitting.
- Never commit `.env` files or API keys.
- Do not modify frozen release checkpoints (`dataset/releases/*.json`). Dataset updates require creating a new version.
