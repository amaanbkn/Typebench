import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { simpleGit } from 'simple-git';
import { OpenAIResponsesAgent } from './openai/index.js';
import { AgentContext } from './base-agent.js';
import { executeAgentOnTask } from './agent-runner.js';
import { evaluateRun } from '../evaluator/evaluator.js';
import { computeScore } from '../scoring/scorer.js';

function assert(condition: boolean, message: string): asserts condition {
  if (!condition) throw new Error(`ASSERTION FAILED: ${message}`);
}

function response(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

async function main() {
  console.log('\n========================================');
  console.log('[TypeBench] OpenAI Responses Adapter Tests');
  console.log('========================================\n');

  const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'typebench-openai-test-'));
  const workspace = path.join(tempRoot, 'workspace');
  const transcriptDir = path.join(tempRoot, 'direct-run');
  await fs.mkdir(path.join(workspace, 'src'), { recursive: true });
  await fs.writeFile(path.join(workspace, 'src', 'input.ts'), 'export const value = 1;\n', 'utf8');

  const keys = ['OPENAI_API_KEY', 'TYPEBENCH_OPENAI_MODEL', 'TYPEBENCH_OPENAI_BASE_URL', 'TYPEBENCH_OPENAI_MAX_RETRIES'];
  const oldEnv = new Map(keys.map((key) => [key, process.env[key]]));
  const originalFetch = globalThis.fetch;
  const secret = 'sk-test-secret-value-123456789';
  process.env.OPENAI_API_KEY = secret;
  process.env.TYPEBENCH_OPENAI_MODEL = 'test-model';
  process.env.TYPEBENCH_OPENAI_BASE_URL = 'http://127.0.0.1:12345/v1';
  process.env.TYPEBENCH_OPENAI_MAX_RETRIES = '1';

  const context: AgentContext = {
    taskId: 'fixture-openai-task',
    taskPrompt: 'Change the value to 2 and verify the task.',
    repository: 'fixture',
    repositoryUrl: 'https://example.invalid/fixture',
    baseCommit: '0123456789abcdef',
    workspacePath: workspace,
    timeoutMs: 10_000,
    runOutputDir: transcriptDir,
    environment: { nodeVersion: process.version, packageManager: 'npm' },
  };

  try {
    let callCount = 0;
    let sawToolOutput = false;
    globalThis.fetch = async (input, init) => {
      callCount++;
      assert(String(input).endsWith('/v1/responses'), 'request uses the Responses API endpoint');
      const headers = new Headers(init?.headers);
      assert(headers.get('authorization') === `Bearer ${secret}`, 'API key is sent only as the provider authorization header');
      const requestBody = JSON.parse(String(init?.body)) as { model: string; store: boolean; tools: Array<{ name: string }> ; input: Array<Record<string, unknown>> };
      assert(requestBody.model === 'test-model', 'configured model is sent');
      assert(requestBody.store === false, 'responses are not persisted by the provider');
      assert(
        ['list_files', 'read_file', 'write_file', 'run_command'].every((name) => requestBody.tools.some((tool) => tool.name === name)),
        'all workspace tools are advertised',
      );

      if (callCount === 1) {
        return response({
          id: 'resp-1',
          status: 'completed',
          output: [{ type: 'function_call', call_id: 'call-write', name: 'write_file', arguments: JSON.stringify({ path: 'src/input.ts', content: 'export const value = 2;\n' }) }],
          usage: { total_tokens: 15 },
        });
      }
      if (callCount === 2) {
        const outputs = requestBody.input.filter((item) => item.type === 'function_call_output');
        sawToolOutput = outputs.some((item) => item.call_id === 'call-write' && String(item.output).includes('src/input.ts'));
        return response({
          id: 'resp-2',
          status: 'completed',
          output: [{ type: 'function_call', call_id: 'call-command', name: 'run_command', arguments: JSON.stringify({ program: 'node', args: ['-e', "process.stdout.write(process.env.OPENAI_API_KEY || 'credential-not-forwarded')"] }) }],
          usage: { total_tokens: 10 },
        });
      }
      if (callCount === 3) {
        const outputs = requestBody.input.filter((item) => item.type === 'function_call_output');
        const commandOutput = outputs.find((item) => item.call_id === 'call-command');
        assert(String(commandOutput?.output).includes('credential-not-forwarded'), 'API key is not inherited by child commands');
        assert(!String(commandOutput?.output).includes(secret), 'API key is absent from command output');
        return response({
          id: 'resp-3',
          status: 'completed',
          output: [{ type: 'message', content: [{ type: 'output_text', text: 'Completed.' }] }],
          usage: { total_tokens: 8 },
        });
      }
      throw new Error('Unexpected extra provider request.');
    };

    const agent = new OpenAIResponsesAgent();
    const result = await agent.run(context);
    assert(result.status === 'completed', 'provider tool loop completes');
    assert(result.agentType === 'model-backed', 'agent is explicitly identified as model-backed');
    assert(result.provider === 'openai-responses' && result.model === 'test-model', 'provider and model metadata are returned');
    assert(result.tokensUsed === 33, 'token usage is accumulated across responses');
    assert(sawToolOutput, 'tool output is sent back on the next Responses API request');
    assert((await fs.readFile(path.join(workspace, 'src', 'input.ts'), 'utf8')).includes('value = 2'), 'write tool changes only the workspace');
    assert(!JSON.stringify(result).includes(secret), 'API key is absent from the persisted agent result');
    const transcript = await fs.readFile(path.join(transcriptDir, 'transcript.json'), 'utf8');
    assert(transcript.includes('"event": "request"') && transcript.includes('"event": "response"'), 'transcript records requests and responses');
    assert(transcript.includes('"event": "tool_call"') && transcript.includes('"event": "tool_result"'), 'transcript records tool calls and results');
    assert(!transcript.includes(secret) && !transcript.includes(`Bearer ${secret}`), 'transcript redacts credentials');
    console.log('  ✅ Responses API tool loop, transcript, metadata, usage, and credential isolation passed.');

    const repo = path.join(tempRoot, 'repo');
    const taskDir = path.join(tempRoot, 'tasks', 'fixture-openai-task');
    const runsDir = path.join(tempRoot, 'runs');
    await fs.mkdir(repo, { recursive: true });
    await fs.mkdir(taskDir, { recursive: true });
    await fs.writeFile(path.join(repo, 'solution.txt'), 'before\n', 'utf8');
    const git = simpleGit(repo);
    await git.init();
    await git.raw(['config', 'user.name', 'Typebench Test']);
    await git.raw(['config', 'user.email', 'test@typebench.org']);
    await git.add('.');
    await git.commit('Fixture baseline');
    const baseCommit = (await git.raw(['rev-parse', 'HEAD'])).trim();
    await fs.writeFile(path.join(taskDir, 'task.json'), JSON.stringify({
      taskId: 'fixture-openai-task',
      repository: 'fixture',
      repositoryUrl: repo,
      baseCommit,
      packageManager: 'npm',
      testCommand: 'node -e "process.exit(0)"',
    }), 'utf8');
    await fs.writeFile(path.join(taskDir, 'prompt.md'), 'Update solution.txt to contain after.', 'utf8');

    let runnerCalls = 0;
    globalThis.fetch = async () => {
      runnerCalls++;
      if (runnerCalls === 1) {
        return response({
          id: 'runner-response-1',
          status: 'completed',
          output: [{ type: 'function_call', call_id: 'runner-write', name: 'write_file', arguments: JSON.stringify({ path: 'solution.txt', content: 'after\n' }) }],
          usage: { total_tokens: 5 },
        });
      }
      return response({ id: 'runner-response-2', status: 'completed', output: [{ type: 'message', content: [] }], usage: { total_tokens: 4 } });
    };
    const runResult = await executeAgentOnTask(taskDir, 'openai', { timeoutSec: 10, outputRunsDir: runsDir });
    assert(runResult.status === 'completed', 'registered OpenAI agent completes through the normal agent runner');
    assert(runResult.patch.includes('+after'), 'agent runner captures the model-authored patch');
    assert(runResult.provider === 'openai-responses' && runResult.model === 'test-model', 'agent run carries provider and model metadata');
    const persistedRun = JSON.parse(await fs.readFile(path.join(runsDir, runResult.runId, 'result.json'), 'utf8')) as typeof runResult;
    assert(persistedRun.agentType === 'model-backed' && persistedRun.model === 'test-model', 'run artifact persists model-backed metadata');
    assert((await fs.readFile(path.join(runsDir, runResult.runId, 'transcript.json'), 'utf8')).includes('"event": "tool_result"'), 'runner persists the transcript beside the run result');
    console.log('  ✅ Registered adapter executes a fixture task and persists its patch and model metadata.');

    globalThis.fetch = async () => response({ id: 'empty-response', status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: 'Here is what I would change.' }] }] });
    const emptyRun = await executeAgentOnTask(taskDir, 'openai', { timeoutSec: 10, outputRunsDir: runsDir });
    assert(emptyRun.status === 'agent_error', 'a completed OpenAI response without a workspace edit is an agent error');
    const emptyEvaluation = await evaluateRun(path.join(runsDir, emptyRun.runId), {
      tasksDir: path.dirname(taskDir),
      outputEvaluationsDir: path.join(tempRoot, 'evaluations'),
    });
    assert(emptyEvaluation.status === 'agent_error', 'evaluation preserves an OpenAI agent error instead of treating it as no_changes');
    const emptyScore = computeScore(emptyEvaluation);
    assert(emptyScore.status === 'agent_error' && emptyScore.score === null && !emptyScore.isAvailable, 'agent errors are excluded from benchmark scoring');
    console.log('  ✅ Empty OpenAI patches remain explicit agent errors and are not scored as failures.');

    const savedApiKey = process.env.OPENAI_API_KEY;
    delete process.env.OPENAI_API_KEY;
    const unconfiguredRun = await executeAgentOnTask(taskDir, 'openai', { timeoutSec: 10, outputRunsDir: runsDir });
    if (savedApiKey !== undefined) process.env.OPENAI_API_KEY = savedApiKey;
    assert(unconfiguredRun.status === 'agent_error', 'OpenAI initialization errors are not converted into no_changes');
    const initializationTranscript = await fs.readFile(path.join(runsDir, unconfiguredRun.runId, 'transcript.json'), 'utf8');
    assert(initializationTranscript.includes('OPENAI_API_KEY is not configured'), 'initialization failures are saved in the run transcript');
    console.log('  ✅ OpenAI setup failures are explicitly reported and logged.');

    let retryCount = 0;
    globalThis.fetch = async () => {
      retryCount++;
      if (retryCount === 1) return new Response(JSON.stringify({ error: { message: 'Rate limited' } }), { status: 429, headers: { 'retry-after': '0' } });
      return response({ id: 'retry-response', status: 'completed', output: [{ type: 'message', content: [] }] });
    };
    const retried = await agent.run(context);
    assert(retried.status === 'completed' && retryCount === 2, 'transient 429 response is retried once');
    console.log('  ✅ Transient provider failures use the configured bounded retry policy.');

    globalThis.fetch = async () => response({ id: 'incomplete-response', status: 'incomplete', output: [], incomplete_details: { reason: 'max_output_tokens' } });
    const incomplete = await agent.run(context);
    assert(incomplete.status === 'agent_error' && (incomplete.error?.includes('incomplete') ?? false), 'incomplete model output is surfaced as an agent error');
    console.log('  ✅ Incomplete model responses are surfaced as agent errors.');

    globalThis.fetch = async (_input, init) => await new Promise<Response>((resolve, reject) => {
      const fallback = setTimeout(() => resolve(response({ id: 'late', status: 'completed', output: [] })), 1000);
      init?.signal?.addEventListener('abort', () => {
        clearTimeout(fallback);
        reject(new DOMException('aborted', 'AbortError'));
      }, { once: true });
    });
    const timedOut = await agent.run({ ...context, timeoutMs: 100 });
    assert(timedOut.status === 'timeout', 'request aborts at the configured task deadline');
    console.log('  ✅ Request timeout honors the task execution deadline.');

    globalThis.fetch = async () => response({ error: { message: `Invalid credential ${secret}` } }, 401);
    const failed = await agent.run(context);
    assert(failed.status === 'agent_error', 'provider API errors are surfaced as agent errors');
    assert(!JSON.stringify(failed).includes(secret), 'provider error text is redacted');
    const failedTranscript = await fs.readFile(path.join(transcriptDir, 'transcript.json'), 'utf8');
    assert(failedTranscript.includes('Invalid credential [REDACTED]') && failedTranscript.includes('"event": "request_error"'), 'API errors are recorded in the transcript with credentials redacted');
    console.log('  ✅ Provider errors are distinct from task failures and redact credentials.');

    process.env.OPENAI_API_KEY = '';
    let missingKeyError = '';
    try {
      await agent.initialize();
    } catch (error) {
      missingKeyError = error instanceof Error ? error.message : String(error);
    }
    assert(
      missingKeyError.includes('OPENAI_API_KEY') && missingKeyError.includes('Copy .env.example to .env'),
      'missing credentials identify the required variable and environment setup',
    );
    console.log('  ✅ Missing credentials fail clearly during adapter initialization.');
  } finally {
    globalThis.fetch = originalFetch;
    for (const [key, value] of oldEnv) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    await fs.rm(tempRoot, { recursive: true, force: true });
  }

  console.log('\n🎉 OpenAI Responses Adapter tests passed.\n');
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
