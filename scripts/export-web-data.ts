import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

export interface PublicTask {
  id: string;
  repo: string;
  category: string;
  difficulty: string;
  title: string;
  promptText: string;
  baseCommit: string;
}

export interface PublicTaskTrial {
  status: string;
  score: number;
  passed: boolean;
}

export interface PublicAgentTaskResult {
  taskId: string;
  trials: number;
  passedTrials: number;
  passRate: number;
  meanScore: number;
  results: PublicTaskTrial[];
}

export interface PublicAgent {
  name: string;
  type: 'heuristic' | 'model-backed';
  provider?: string;
  model?: string;
  trials: number;
  passRate: number;
  meanScore: number;
  tasks: PublicAgentTaskResult[];
}

export interface PublicWebData {
  leaderboard: {
    releaseVersion: string;
    datasetFingerprint: string;
    agents: PublicAgent[];
  };
  tasks: {
    releaseVersion: string;
    datasetFingerprint: string;
    tasks: PublicTask[];
  };
  release: {
    releaseVersion: string;
    datasetFingerprint: string;
    releaseDate?: string;
    taskCount: number;
  };
}

interface ReleaseTask {
  taskId: string;
  repository: string;
  category: string;
  difficulty: string;
  title: string;
  baseCommit: string;
}

interface FrozenRelease {
  version: string;
  datasetFingerprint: string;
  releaseDate?: string;
  totalTasks?: number;
  tasks: ReleaseTask[];
}

interface NormalizedRun {
  benchmarkRunId: string;
  agentName: string;
  type: PublicAgent['type'];
  provider?: string;
  model?: string;
  taskResults: Map<string, PublicTaskTrial>;
}

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FORBIDDEN_KEYS = new Set([
  'fixcommit',
  'fixsha',
  'patch',
  'patches',
  'transcript',
  'apikey',
  'api_key',
  'metadata',
  'groundtruth',
  'groundtruthpatch',
]);
const SECRET_PATTERNS = [
  /\b(?:sk|rk|pk)-[A-Za-z0-9_-]{20,}\b/,
  /\bnvapi-[A-Za-z0-9_-]{16,}\b/i,
  /\bBearer\s+[A-Za-z0-9._~+/-]{12,}=?/i,
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requiredString(record: Record<string, unknown>, key: string): string {
  const value = record[key];
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`Release field "${key}" must be a non-empty string.`);
  }
  return value;
}

function parseRelease(value: unknown): FrozenRelease {
  if (!isRecord(value) || !Array.isArray(value.tasks)) {
    throw new Error('Release checkpoint must contain a tasks array.');
  }
  const tasks = value.tasks.map((task, index): ReleaseTask => {
    if (!isRecord(task)) throw new Error(`Release task ${index} is invalid.`);
    const taskId = requiredString(task, 'taskId');
    if (!/^[A-Za-z0-9._-]+$/.test(taskId)) throw new Error(`Release task ID "${taskId}" is invalid.`);
    return {
      taskId,
      repository: requiredString(task, 'repository'),
      category: requiredString(task, 'category'),
      difficulty: requiredString(task, 'difficulty'),
      title: requiredString(task, 'title'),
      baseCommit: requiredString(task, 'baseCommit'),
    };
  });
  if (tasks.length === 0) throw new Error('Release checkpoint has no tasks.');
  if (new Set(tasks.map((task) => task.taskId)).size !== tasks.length) {
    throw new Error('Release checkpoint contains duplicate task IDs.');
  }

  const release: FrozenRelease = {
    version: requiredString(value, 'version').replace(/^v/, ''),
    datasetFingerprint: requiredString(value, 'datasetFingerprint'),
    tasks,
  };
  if (typeof value.releaseDate === 'string') release.releaseDate = value.releaseDate;
  if (typeof value.totalTasks === 'number') release.totalTasks = value.totalTasks;
  if (release.totalTasks !== undefined && release.totalTasks !== tasks.length) {
    throw new Error('Release task count does not match the checkpoint task list.');
  }
  return release;
}

function optionalString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() !== '' ? value : undefined;
}

function normalizeRun(value: unknown, release: FrozenRelease): NormalizedRun | undefined {
  if (!isRecord(value) || !Array.isArray(value.tasks)) return undefined;
  const agentName = optionalString(value.agentName);
  const benchmarkRunId = optionalString(value.benchmarkRunId);
  if (!agentName || !benchmarkRunId) return undefined;
  if (value.status === 'agent_error') return undefined;
  if (String(value.releaseVersion).replace(/^v/, '') !== release.version) return undefined;
  if (value.datasetFingerprint !== release.datasetFingerprint) return undefined;
  if (value.totalTasks !== release.tasks.length || value.evaluatedTasks !== release.tasks.length) return undefined;
  if (value.infrastructureFailures !== 0 || value.tasks.length !== release.tasks.length) return undefined;

  const normalizedName = agentName.toLowerCase();
  if (normalizedName === 'mock') return undefined;

  const typeValue = value.agentType ?? (normalizedName === 'ts-solver' ? 'heuristic' : undefined);
  if (typeValue !== 'heuristic' && typeValue !== 'model-backed') return undefined;

  const expectedTaskIds = new Set(release.tasks.map((task) => task.taskId));
  const taskResults = new Map<string, PublicTaskTrial>();
  for (const rawTask of value.tasks) {
    if (!isRecord(rawTask)) return undefined;
    const taskId = optionalString(rawTask.taskId);
    const status = optionalString(rawTask.status);
    const score = rawTask.score;
    if (
      !taskId ||
      !expectedTaskIds.has(taskId) ||
      taskResults.has(taskId) ||
      !status ||
      status === 'agent_error' ||
      rawTask.isAvailable !== true ||
      typeof score !== 'number' ||
      !Number.isFinite(score) ||
      score < 0 ||
      score > 100
    ) {
      return undefined;
    }
    taskResults.set(taskId, { status, score, passed: status === 'solved' });
  }
  if (taskResults.size !== release.tasks.length) return undefined;

  return {
    benchmarkRunId,
    agentName,
    type: typeValue,
    provider: optionalString(value.provider),
    model: optionalString(value.model),
    taskResults,
  };
}

function roundToOneDecimal(value: number): number {
  return Number(value.toFixed(1));
}

function assertSafePublicData(value: unknown): void {
  const pending: unknown[] = [value];
  while (pending.length > 0) {
    const current = pending.pop();
    if (typeof current === 'string' && SECRET_PATTERNS.some((pattern) => pattern.test(current))) {
      throw new Error('Refusing to export credential-like text to public web data.');
    }
    if (Array.isArray(current)) {
      pending.push(...current);
    } else if (isRecord(current)) {
      for (const [key, nested] of Object.entries(current)) {
        if (FORBIDDEN_KEYS.has(key.toLowerCase())) {
          throw new Error(`Refusing to export private field "${key}" to public web data.`);
        }
        pending.push(nested);
      }
    }
  }
}

export function buildPublicWebData(
  releaseInput: unknown,
  reports: unknown[],
  readPrompt: (taskId: string) => string,
): PublicWebData {
  const release = parseRelease(releaseInput);
  const tasks: PublicTask[] = release.tasks.map((task) => ({
    id: task.taskId,
    repo: task.repository,
    category: task.category,
    difficulty: task.difficulty,
    title: task.title,
    promptText: readPrompt(task.taskId),
    baseCommit: task.baseCommit,
  }));
  const groupedRuns = new Map<string, { first: NormalizedRun; runs: NormalizedRun[] }>();
  const seenRunIds = new Set<string>();

  for (const report of reports) {
    const run = normalizeRun(report, release);
    if (!run || seenRunIds.has(run.benchmarkRunId)) continue;
    seenRunIds.add(run.benchmarkRunId);
    const groupKey = JSON.stringify([run.agentName, run.type, run.provider, run.model]);
    const group = groupedRuns.get(groupKey) ?? { first: run, runs: [] };
    group.runs.push(run);
    groupedRuns.set(groupKey, group);
  }

  const agents: PublicAgent[] = Array.from(groupedRuns.values()).map(({ first, runs }) => {
    const taskResults = release.tasks.map((task) => {
      const results = runs.map((run) => run.taskResults.get(task.taskId)!);
      const passedTrials = results.filter((result) => result.passed).length;
      return {
        taskId: task.taskId,
        trials: results.length,
        passedTrials,
        passRate: roundToOneDecimal((passedTrials / results.length) * 100),
        meanScore: roundToOneDecimal(results.reduce((sum, result) => sum + result.score, 0) / results.length),
        results,
      };
    });
    const totalResults = taskResults.reduce((sum, task) => sum + task.trials, 0);
    const totalPassed = taskResults.reduce((sum, task) => sum + task.passedTrials, 0);
    const totalScore = taskResults.reduce((sum, task) => sum + task.meanScore * task.trials, 0);
    const agent: PublicAgent = {
      name: first.agentName,
      type: first.type,
      trials: runs.length,
      passRate: roundToOneDecimal((totalPassed / totalResults) * 100),
      meanScore: roundToOneDecimal(totalScore / totalResults),
      tasks: taskResults,
    };
    if (first.provider) agent.provider = first.provider;
    if (first.model) agent.model = first.model;
    return agent;
  }).sort((a, b) => b.passRate - a.passRate || b.meanScore - a.meanScore || a.name.localeCompare(b.name));

  const data: PublicWebData = {
    leaderboard: {
      releaseVersion: release.version,
      datasetFingerprint: release.datasetFingerprint,
      agents,
    },
    tasks: {
      releaseVersion: release.version,
      datasetFingerprint: release.datasetFingerprint,
      tasks,
    },
    release: {
      releaseVersion: release.version,
      datasetFingerprint: release.datasetFingerprint,
      taskCount: tasks.length,
    },
  };
  if (release.releaseDate) data.release.releaseDate = release.releaseDate;
  assertSafePublicData(data);
  return data;
}

export function writePublicWebData(outputDirectory: string, data: PublicWebData): void {
  assertSafePublicData(data);
  fs.mkdirSync(outputDirectory, { recursive: true });
  fs.writeFileSync(path.join(outputDirectory, 'leaderboard.json'), JSON.stringify(data.leaderboard, null, 2));
  fs.writeFileSync(path.join(outputDirectory, 'tasks.json'), JSON.stringify(data.tasks, null, 2));
  fs.writeFileSync(path.join(outputDirectory, 'release.json'), JSON.stringify(data.release, null, 2));
}

function resolveReleasePath(argument: string): string {
  const releaseDirectory = path.join(ROOT, 'dataset/releases');
  if (path.isAbsolute(argument) || argument.includes(path.sep)) return path.resolve(ROOT, argument);
  const name = argument.startsWith('v') ? argument : `v${argument}`;
  return path.join(releaseDirectory, name.endsWith('.json') ? name : `${name}.json`);
}

function readBenchmarkReports(directory: string): unknown[] {
  if (!fs.existsSync(directory)) return [];
  return fs.readdirSync(directory)
    .filter((file) => file.endsWith('.json'))
    .sort()
    .flatMap((file) => {
      try {
        return [JSON.parse(fs.readFileSync(path.join(directory, file), 'utf8')) as unknown];
      } catch {
        console.warn(`Skipping unreadable benchmark report: ${file}`);
        return [];
      }
    });
}

function main(): void {
  const releaseOption = process.argv.indexOf('--release');
  const releaseArgument = releaseOption >= 0 ? process.argv[releaseOption + 1] : '0.2.0';
  if (!releaseArgument || releaseArgument.startsWith('--')) {
    throw new Error('Use --release <version-or-path>.');
  }
  const releasePath = resolveReleasePath(releaseArgument);
  if (!fs.existsSync(releasePath)) throw new Error(`Release checkpoint not found: ${releasePath}`);

  const release = JSON.parse(fs.readFileSync(releasePath, 'utf8')) as unknown;
  const reportDirectory = path.join(ROOT, 'results/benchmark-runs');
  const data = buildPublicWebData(release, readBenchmarkReports(reportDirectory), (taskId) => {
    const promptPath = path.join(ROOT, 'tasks', taskId, 'prompt.md');
    if (!fs.existsSync(promptPath)) throw new Error(`Task prompt not found for ${taskId}.`);
    return fs.readFileSync(promptPath, 'utf8');
  });
  const outputDirectory = path.join(ROOT, 'web/public/data');
  writePublicWebData(outputDirectory, data);
  console.log(`Exported release v${data.release.releaseVersion}: ${data.tasks.tasks.length} tasks, ${data.leaderboard.agents.length} eligible agent(s).`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
