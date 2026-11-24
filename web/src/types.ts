export type AgentType = 'heuristic' | 'model-backed';

export interface TaskTrial {
  status: string;
  score: number;
  passed: boolean;
}

export interface AgentTaskResult {
  taskId: string;
  trials: number;
  passedTrials: number;
  passRate: number;
  meanScore: number;
  results: TaskTrial[];
}

export interface Agent {
  name: string;
  type: AgentType;
  provider?: string;
  model?: string;
  trials: number;
  passRate: number;
  meanScore: number;
  tasks: AgentTaskResult[];
}

export interface BenchmarkTask {
  id: string;
  repo: string;
  category: string;
  difficulty: string;
  title: string;
  promptText: string;
  baseCommit: string;
}

export interface ReleaseInfo {
  releaseVersion: string;
  datasetFingerprint: string;
  releaseDate?: string;
  taskCount: number;
}

export interface LeaderboardData {
  releaseVersion: string;
  datasetFingerprint: string;
  agents: Agent[];
}

export interface TasksData {
  releaseVersion: string;
  datasetFingerprint: string;
  tasks: BenchmarkTask[];
}
