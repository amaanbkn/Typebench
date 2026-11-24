import assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { buildPublicWebData, writePublicWebData } from './export-web-data.js';

function completeReport(
  benchmarkRunId: string,
  agentName: string,
  agentType: string,
  task: { status: string; score: number | null; isAvailable: boolean },
  extra: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    benchmarkRunId,
    releaseVersion: '0.2.0',
    datasetFingerprint: 'sha256:test-fingerprint',
    agentName,
    agentType,
    provider: agentType === 'model-backed' ? 'fixture-provider' : undefined,
    model: agentType === 'model-backed' ? 'fixture-model' : undefined,
    totalTasks: 1,
    evaluatedTasks: 1,
    infrastructureFailures: 0,
    tasks: [{
      taskId: 'fixture-task',
      status: task.status,
      score: task.score,
      isAvailable: task.isAvailable,
      patch: 'PATCH_PRIVATE_SENTINEL',
      transcript: 'TRANSCRIPT_PRIVATE_SENTINEL',
      apiKey: 'sk-test-private-key-value-1234567890',
    }],
    ...extra,
  };
}

async function main(): Promise<void> {
  const release = {
    version: '0.2.0',
    datasetFingerprint: 'sha256:test-fingerprint',
    totalTasks: 1,
    tasks: [{
      taskId: 'fixture-task',
      repository: 'fixture-repo',
      category: 'bug_fix',
      difficulty: 'easy',
      title: 'Fixture task',
      baseCommit: 'base-sha',
      fixCommit: 'FIX_COMMIT_PRIVATE_SENTINEL',
      metadata: { groundTruthPatch: 'GROUND_TRUTH_PRIVATE_SENTINEL' },
    }],
    metadata: { apiKey: 'METADATA_PRIVATE_SENTINEL' },
  };
  const reports = [
    completeReport('model-run', 'fixture-model-agent', 'model-backed', {
      status: 'solved',
      score: 100,
      isAvailable: true,
    }, { apiKey: 'REPORT_PRIVATE_SENTINEL' }),
    completeReport('model-run-2', 'fixture-model-agent', 'model-backed', {
      status: 'failed',
      score: 50,
      isAvailable: true,
    }),
    completeReport('heuristic-run', 'ts-solver', 'heuristic', {
      status: 'failed',
      score: 20,
      isAvailable: true,
    }),
    completeReport('mock-run', 'mock', 'test-only', {
      status: 'solved',
      score: 100,
      isAvailable: true,
    }),
    completeReport('stub-run', 'nemotron', 'stub', {
      status: 'solved',
      score: 100,
      isAvailable: true,
    }),
    completeReport('agent-error-run', 'error-agent', 'model-backed', {
      status: 'agent_error',
      score: null,
      isAvailable: false,
    }),
    completeReport('top-level-agent-error-run', 'top-level-error-agent', 'model-backed', {
      status: 'solved',
      score: 100,
      isAvailable: true,
    }, { status: 'agent_error' }),
    completeReport('unavailable-run', 'unavailable-agent', 'model-backed', {
      status: 'infrastructure_failure',
      score: null,
      isAvailable: false,
    }),
    completeReport('partial-run', 'partial-agent', 'model-backed', {
      status: 'solved',
      score: 100,
      isAvailable: true,
    }, { totalTasks: 0, evaluatedTasks: 0 }),
  ];

  const data = buildPublicWebData(release, reports, () => 'Fixture prompt text.');
  assert.deepEqual(data.leaderboard.agents.map((agent) => agent.name), ['fixture-model-agent', 'ts-solver']);
  assert.equal(data.leaderboard.agents[0].passRate, 50);
  assert.equal(data.leaderboard.agents[0].meanScore, 75);
  assert.equal(data.leaderboard.agents[0].trials, 2);
  assert.equal(data.leaderboard.agents[0].tasks[0].trials, 2);
  assert.equal(data.leaderboard.agents[1].meanScore, 20);
  assert.deepEqual(Object.keys(data.tasks.tasks[0]).sort(), [
    'baseCommit',
    'category',
    'difficulty',
    'id',
    'promptText',
    'repo',
    'title',
  ]);

  const tempDirectory = await fs.mkdtemp(path.join(os.tmpdir(), 'typebench-web-export-test-'));
  try {
    writePublicWebData(tempDirectory, data);
    const output = (await Promise.all(
      ['leaderboard.json', 'tasks.json', 'release.json'].map((file) => fs.readFile(path.join(tempDirectory, file), 'utf8')),
    )).join('\n');
    for (const privateField of ['fixCommit', 'patch', 'transcript', 'apiKey']) {
      assert(!new RegExp(`"${privateField}"\\s*:`).test(output), `${privateField} is excluded from exported fields`);
    }
    for (const sentinel of [
      'FIX_COMMIT_PRIVATE_SENTINEL',
      'GROUND_TRUTH_PRIVATE_SENTINEL',
      'PATCH_PRIVATE_SENTINEL',
      'TRANSCRIPT_PRIVATE_SENTINEL',
      'REPORT_PRIVATE_SENTINEL',
      'METADATA_PRIVATE_SENTINEL',
      'sk-test-private-key-value-1234567890',
    ]) {
      assert(!output.includes(sentinel), `${sentinel} is excluded from public data`);
    }
    console.log('Web export safety tests passed.');
  } finally {
    await fs.rm(tempDirectory, { recursive: true, force: true });
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
