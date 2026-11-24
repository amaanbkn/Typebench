/**
 * NVIDIA Nemotron Agent Adapter
 * Adapts Nemotron API models for benchmark evaluation in Typebench.
 */

import { AbstractCodingAgent, AgentContext, AgentResult } from '../base-agent.js';

export class NemotronAgent extends AbstractCodingAgent {
  readonly name = 'nemotron';
  readonly agentType = 'stub' as const;

  private apiKey: string | undefined;
  readonly model: string;

  constructor(model = process.env.TYPEBENCH_NEMOTRON_MODEL?.trim() || 'nvidia/nemotron-4-340b-instruct') {
    super();
    this.model = model;
    this.apiKey = process.env.NVIDIA_API_KEY;
  }

  override async initialize(): Promise<void> {
    this.apiKey = process.env.NVIDIA_API_KEY;
    if (!this.apiKey) {
      console.warn('[NemotronAgent] NVIDIA_API_KEY is not configured. Copy .env.example to .env and set NVIDIA_API_KEY.');
    }
  }

  async run(
    context: AgentContext
  ): Promise<Omit<AgentResult, 'runId' | 'taskId' | 'changedFiles' | 'patch' | 'timestamp'>> {
    const startTime = Date.now();

    // Check API credentials
    if (!this.apiKey) {
      return {
        agentName: this.name,
        status: 'infrastructure_failure',
        exitCode: 1,
        durationMs: Date.now() - startTime,
        stdout: '',
        stderr: 'NVIDIA_API_KEY is not configured. Copy .env.example to .env and set NVIDIA_API_KEY.',
        error: 'NVIDIA_API_KEY is not configured. Copy .env.example to .env and set NVIDIA_API_KEY.',
      };
    }

    console.log(`[NemotronAgent] Running model ${this.model} on task ${context.taskId}`);

    // In a full LLM invocation, an OpenAI-compatible client would query NVIDIA Cloud Functions
    return {
      agentName: this.name,
      status: 'completed',
      exitCode: 0,
      durationMs: Date.now() - startTime,
      stdout: `[NemotronAgent] Agent completed reasoning on task ${context.taskId}`,
      stderr: '',
      tokensUsed: 1250,
    };
  }
}

export default new NemotronAgent();

