import { useEffect, useMemo, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import methodology from '../../docs/methodology.md?raw';
import { parseTaskRoute } from './routes';
import type {
  Agent,
  AgentTaskResult,
  BenchmarkTask,
  LeaderboardData,
  ReleaseInfo,
  TasksData,
} from './types';

interface SiteData {
  leaderboard: LeaderboardData;
  tasks: TasksData;
  release: ReleaseInfo;
}

function currentRoute(): string {
  return window.location.hash.slice(1) || '/';
}

function formatScore(value: number): string {
  return `${value.toFixed(1)}/100`;
}

function TypeBadge({ type }: { type: Agent['type'] }) {
  return <span className={`type-badge ${type}`}>{type === 'heuristic' ? 'Heuristic' : 'Model-backed'}</span>;
}

function EmptyState({ children }: { children: React.ReactNode }) {
  return <div className="empty-state">{children}</div>;
}

function TaskResultCell({ result }: { result?: AgentTaskResult }) {
  if (!result) return <span className="muted">No result</span>;
  return (
    <div className="task-result">
      <span className={result.passedTrials > 0 ? 'status-pass' : 'status-fail'}>
        {result.passedTrials}/{result.trials} pass
      </span>
      <span className="score">{formatScore(result.meanScore)}</span>
      <small>1 task · {result.trials} {result.trials === 1 ? 'trial' : 'trials'}</small>
    </div>
  );
}

function LeaderboardPage({ data }: { data: SiteData }) {
  const modelAgentCount = data.leaderboard.agents.filter((agent) => agent.type === 'model-backed').length;
  return (
    <section>
      <div className="page-heading">
        <div>
          <p className="eyebrow">Release v{data.release.releaseVersion}</p>
          <h1>Agent leaderboard</h1>
          <p className="lede">Comparable results across {data.tasks.tasks.length} verified TypeScript tasks.</p>
        </div>
        <div className="release-mark">
          <span>{data.tasks.tasks.length}</span>
          <small>tasks</small>
        </div>
      </div>

      {modelAgentCount === 0 && (
        <EmptyState>
          <strong>No model-backed runs yet.</strong>
          <span>Once a complete model-backed run is exported, it will appear here. Heuristic results are labeled separately.</span>
        </EmptyState>
      )}

      {data.leaderboard.agents.length === 0 ? (
        <EmptyState>No complete, scoreable runs are available for this release yet.</EmptyState>
      ) : (
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Rank</th>
                <th>Agent</th>
                <th>Pass rate</th>
                <th>Mean score</th>
                <th>Provider / model</th>
              </tr>
            </thead>
            <tbody>
              {data.leaderboard.agents.map((agent, index) => (
                <tr key={`${agent.name}-${agent.provider ?? ''}-${agent.model ?? ''}`}>
                  <td className="rank">{String(index + 1).padStart(2, '0')}</td>
                  <td>
                    <strong>{agent.name}</strong>
                    <TypeBadge type={agent.type} />
                  </td>
                  <td>
                    <strong>{agent.passRate.toFixed(1)}%</strong>
                    <small>{data.tasks.tasks.length} tasks · {agent.trials} {agent.trials === 1 ? 'trial' : 'trials'}</small>
                  </td>
                  <td>
                    <strong>{formatScore(agent.meanScore)}</strong>
                    <small>{data.tasks.tasks.length} tasks · {agent.trials} {agent.trials === 1 ? 'trial' : 'trials'}</small>
                  </td>
                  <td>{[agent.provider, agent.model].filter(Boolean).join(' · ') || <span className="muted">—</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="fingerprint">Dataset fingerprint: <code>{data.release.datasetFingerprint}</code></p>
    </section>
  );
}

function TasksPage({ data }: { data: SiteData }) {
  return (
    <section>
      <div className="page-heading">
        <div>
          <p className="eyebrow">Release v{data.release.releaseVersion}</p>
          <h1>Tasks</h1>
          <p className="lede">{data.tasks.tasks.length} tasks · results shown for {data.leaderboard.agents.length} eligible agents.</p>
        </div>
      </div>
      {data.leaderboard.agents.filter((agent) => agent.type === 'model-backed').length === 0 && (
        <EmptyState>
          <strong>No model-backed runs yet.</strong>
          <span>Heuristic results may be shown below; they are not model-backed scores.</span>
        </EmptyState>
      )}
      <div className="table-scroll task-grid-wrap">
        <table className="task-grid">
          <thead>
            <tr>
              <th className="task-column">Task</th>
              {data.leaderboard.agents.map((agent) => (
                <th key={`${agent.name}-${agent.provider ?? ''}-${agent.model ?? ''}`}>
                  {agent.name}<TypeBadge type={agent.type} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.tasks.tasks.map((task) => (
              <tr key={task.id}>
                <td className="task-column">
                  <a href={`#/tasks/${encodeURIComponent(task.id)}`}>{task.title}</a>
                  <small>{task.repo} · {task.difficulty} · {task.category}</small>
                </td>
                {data.leaderboard.agents.map((agent) => (
                  <td key={`${task.id}-${agent.name}-${agent.model ?? ''}`}>
                    <TaskResultCell result={agent.tasks.find((result) => result.taskId === task.id)} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function TaskDetailPage({ task, agents }: { task?: BenchmarkTask; agents: Agent[] }) {
  if (!task) return <EmptyState>Task not found.</EmptyState>;

  return (
    <section className="task-detail">
      <a className="back-link" href="#/tasks">← All tasks</a>
      <p className="eyebrow">{task.repo} · {task.category} · {task.difficulty}</p>
      <h1>{task.title}</h1>
      <p className="commit">Base commit <code>{task.baseCommit}</code></p>
      <div className="detail-card">
        <h2>Task prompt</h2>
        <pre className="prompt-text">{task.promptText}</pre>
      </div>
      <div className="detail-card">
        <h2>Agent results <span className="inline-count">1 task</span></h2>
        {agents.length === 0 ? (
          <p className="muted">No complete agent results for this release.</p>
        ) : (
          <div className="agent-result-list">
            {agents.map((agent) => {
              const taskResult = agent.tasks.find((result) => result.taskId === task.id);
              if (!taskResult) return null;
              return (
                <article className="agent-detail-row" key={`${agent.name}-${agent.model ?? ''}`}>
                  <div>
                    <strong>{agent.name}</strong>
                    <TypeBadge type={agent.type} />
                    <small>{[agent.provider, agent.model].filter(Boolean).join(' · ') || 'No provider metadata'}</small>
                  </div>
                  <div className="detail-score">
                    <strong>{taskResult.passRate.toFixed(1)}% pass</strong>
                    <small>1 task · {taskResult.trials} {taskResult.trials === 1 ? 'trial' : 'trials'}</small>
                  </div>
                  <div className="detail-score">
                    <strong>{formatScore(taskResult.meanScore)}</strong>
                    <small>1 task · {taskResult.trials} {taskResult.trials === 1 ? 'trial' : 'trials'}</small>
                  </div>
                  <ul className="trial-list">
                    {taskResult.results.map((trial, index) => (
                      <li key={`${task.id}-${agent.name}-${index}`}>
                        <span className={trial.passed ? 'status-pass' : 'status-fail'}>{trial.passed ? 'PASS' : 'FAIL'}</span>
                        <span>{trial.status}</span>
                        <span>{formatScore(trial.score)} · 1 task · trial {index + 1}/{taskResult.trials}</span>
                      </li>
                    ))}
                  </ul>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}

function MethodologyPage() {
  return (
    <section className="methodology">
      <p className="eyebrow">How the benchmark works</p>
      <h1>Methodology</h1>
      <div className="markdown-body"><ReactMarkdown remarkPlugins={[remarkGfm]}>{methodology}</ReactMarkdown></div>
    </section>
  );
}

export default function App() {
  const [route, setRoute] = useState(currentRoute);
  const [data, setData] = useState<SiteData | null>(null);
  const [error, setError] = useState<string>();
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('typebench-theme');
      if (saved === 'light' || saved === 'dark') return saved;
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    return 'light';
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('typebench-theme', theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  useEffect(() => {
    const handleHashChange = () => setRoute(currentRoute());
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  useEffect(() => {
    let active = true;
    const dataBase = `${import.meta.env.BASE_URL}data`;
    Promise.all([
      fetch(`${dataBase}/leaderboard.json`),
      fetch(`${dataBase}/tasks.json`),
      fetch(`${dataBase}/release.json`),
    ])
      .then(async ([leaderboardResponse, tasksResponse, releaseResponse]) => {
        if (!leaderboardResponse.ok || !tasksResponse.ok || !releaseResponse.ok) {
          throw new Error('Public benchmark data is not available. Run npm run export:web.');
        }
        return Promise.all([
          leaderboardResponse.json() as Promise<LeaderboardData>,
          tasksResponse.json() as Promise<TasksData>,
          releaseResponse.json() as Promise<ReleaseInfo>,
        ]);
      })
      .then(([leaderboard, tasks, release]) => {
        if (active) setData({ leaderboard, tasks, release });
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Failed to load public benchmark data.');
      });
    return () => {
      active = false;
    };
  }, []);

  const taskRoute = parseTaskRoute(route);
  const taskId = taskRoute.taskId;
  const selectedTask = useMemo(() => data?.tasks.tasks.find((task) => task.id === taskId), [data, taskId]);

  return (
    <div className="site-shell">
      <header className="site-header">
        <a className="brand" href="#/" aria-label="Typebench home">
          <span className="brand-mark">T</span>
          <span>typebench</span>
        </a>
        <nav aria-label="Main navigation">
          <a className={route === '/' ? 'active' : ''} href="#/">Leaderboard</a>
          <a className={route === '/tasks' || route.startsWith('/tasks/') ? 'active' : ''} href="#/tasks">Tasks</a>
          <a className={route === '/methodology' ? 'active' : ''} href="#/methodology">Methodology</a>
        </nav>
        <span className="header-label">TypeScript agent benchmark</span>
        <button
          className="theme-toggle"
          onClick={toggleTheme}
          aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
          title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
        >
          {theme === 'dark' ? '☀️ Light' : '🌙 Dark'}
        </button>
      </header>

      <main>
        {!data && !error && <EmptyState>Loading public benchmark data…</EmptyState>}
        {error && <EmptyState><strong>Could not load benchmark data.</strong><span>{error}</span></EmptyState>}
        {data && route === '/' && <LeaderboardPage data={data} />}
        {data && route === '/tasks' && <TasksPage data={data} />}
        {data && taskRoute.malformed && <EmptyState>Task not found.</EmptyState>}
        {data && taskId && <TaskDetailPage task={selectedTask} agents={data.leaderboard.agents} />}
        {data && route === '/methodology' && <MethodologyPage />}
        {data && !taskRoute.malformed && !['/', '/tasks', '/methodology'].includes(route) && !taskId && (
          <EmptyState>Page not found. Use the navigation above to continue.</EmptyState>
        )}
      </main>

      <footer>
        <span>Typebench · Release {data?.release.releaseVersion ?? '—'}</span>
        <span>Static benchmark data · no API keys or backend</span>
      </footer>
    </div>
  );
}
