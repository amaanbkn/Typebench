#!/usr/bin/env node

/**
 * TypeBench Dry Run Configuration Checker
 * Validates agent configuration and credentials without calling any external provider.
 *
 * Usage:
 *   npx tsx scripts/dry-run.ts --agent <openai|nemotron|ts-solver> [--release 0.2.0]
 */

import path from 'node:path';
import fs from 'node:fs';
import { getAgent, listAvailableAgents } from '../agents/agent-runner.js';
// @ts-expect-error cli/load-env.js has no TS declarations
import { loadEnvFile } from '../cli/load-env.js';

loadEnvFile(path.resolve(process.cwd(), '.env'));

interface DryRunResult {
  agentName: string;
  agentType?: string;
  provider?: string;
  model?: string;
  configured: boolean;
  checks: Array<{ name: string; passed: boolean; message: string }>;
}

export function dryRunAgent(agentName: string, releaseVersion = '0.2.0'): DryRunResult {
  const agent = getAgent(agentName);
  if (!agent) {
    return {
      agentName,
      configured: false,
      checks: [
        {
          name: 'agent_registered',
          passed: false,
          message: `Agent "${agentName}" is not registered. Available: ${listAvailableAgents().join(', ')}`,
        },
      ],
    };
  }

  const checks: Array<{ name: string; passed: boolean; message: string }> = [
    {
      name: 'agent_registered',
      passed: true,
      message: `Agent "${agentName}" is registered (type: ${agent.agentType || 'unknown'})`,
    },
  ];

  // Check release file
  const releasePath = releaseVersion.endsWith('.json')
    ? path.resolve(process.cwd(), releaseVersion)
    : path.resolve(process.cwd(), 'dataset/releases', `v${releaseVersion.replace(/^v/, '')}.json`);

  if (fs.existsSync(releasePath)) {
    try {
      const releaseData = JSON.parse(fs.readFileSync(releasePath, 'utf8'));
      checks.push({
        name: 'release_exists',
        passed: true,
        message: `Release checkpoint v${releaseData.version} found (${releaseData.tasks?.length || 0} tasks)`,
      });
    } catch {
      checks.push({
        name: 'release_exists',
        passed: false,
        message: `Release file corrupted at ${releasePath}`,
      });
    }
  } else {
    checks.push({
      name: 'release_exists',
      passed: false,
      message: `Release file not found at ${releasePath}`,
    });
  }

  let configured = true;

  if (agentName === 'openai') {
    const key = process.env.OPENAI_API_KEY?.trim();
    const model = process.env.TYPEBENCH_OPENAI_MODEL?.trim();
    const baseUrl = process.env.TYPEBENCH_OPENAI_BASE_URL?.trim() || 'https://api.openai.com/v1';

    if (key) {
      checks.push({
        name: 'credentials',
        passed: true,
        message: `OPENAI_API_KEY is present (length: ${key.length}, prefix: ${key.slice(0, 7)}...)`,
      });
    } else {
      configured = false;
      checks.push({
        name: 'credentials',
        passed: false,
        message: 'OPENAI_API_KEY is missing. Set it in .env or your shell.',
      });
    }

    if (model) {
      checks.push({
        name: 'model',
        passed: true,
        message: `TYPEBENCH_OPENAI_MODEL is set to "${model}"`,
      });
    } else {
      configured = false;
      checks.push({
        name: 'model',
        passed: false,
        message: 'TYPEBENCH_OPENAI_MODEL is missing. Set it in .env or your shell (e.g. gpt-4o).',
      });
    }

    checks.push({
      name: 'base_url',
      passed: true,
      message: `Base URL: ${baseUrl}`,
    });
  } else if (agentName === 'nemotron') {
    const key = process.env.NVIDIA_API_KEY?.trim();
    const model = process.env.TYPEBENCH_NEMOTRON_MODEL?.trim() || 'nvidia/llama-3.1-nemotron-70b-instruct';
    const baseUrl = process.env.TYPEBENCH_NEMOTRON_BASE_URL?.trim() || 'https://integrate.api.nvidia.com/v1';

    if (key) {
      checks.push({
        name: 'credentials',
        passed: true,
        message: `NVIDIA_API_KEY is present (length: ${key.length}, prefix: ${key.slice(0, 6)}...)`,
      });
    } else {
      configured = false;
      checks.push({
        name: 'credentials',
        passed: false,
        message: 'NVIDIA_API_KEY is missing. Set it in .env or your shell.',
      });
    }

    checks.push({
      name: 'model',
      passed: true,
      message: `TYPEBENCH_NEMOTRON_MODEL is set to "${model}"`,
    });

    checks.push({
      name: 'base_url',
      passed: true,
      message: `Base URL: ${baseUrl}`,
    });
  } else if (agentName === 'ts-solver') {
    checks.push({
      name: 'credentials',
      passed: true,
      message: 'ts-solver is a local heuristic agent and requires no external API credentials.',
    });
  } else if (agentName === 'mock') {
    checks.push({
      name: 'credentials',
      passed: true,
      message: 'mock is a test-only agent and requires no external API credentials.',
    });
  }

  return {
    agentName,
    agentType: agent.agentType,
    provider: agent.provider,
    model: agent.model,
    configured,
    checks,
  };
}

async function main() {
  const args = process.argv.slice(2);
  let agent = 'ts-solver';
  let release = '0.2.0';

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--agent' || args[i] === '-a') {
      agent = args[++i];
    } else if (args[i] === '--release' || args[i] === '-r') {
      release = args[++i];
    }
  }

  const result = dryRunAgent(agent, release);
  console.log(`\n========================================`);
  console.log(`[TypeBench] Dry Run Configuration Check`);
  console.log(`========================================`);
  console.log(`Agent     : ${result.agentName}`);
  console.log(`Type      : ${result.agentType || 'unknown'}`);
  if (result.provider) console.log(`Provider  : ${result.provider}`);
  if (result.model) console.log(`Model     : ${result.model}`);
  console.log(`Status    : ${result.configured ? 'READY ✅' : 'NOT CONFIGURED ❌'}`);
  console.log('\nChecks:');
  for (const c of result.checks) {
    console.log(`  ${c.passed ? '✅' : '❌'} [${c.name}] ${c.message}`);
  }
  console.log(`========================================\n`);

  if (!result.configured) {
    process.exit(1);
  }
}

if (process.argv[1] && process.argv[1].includes('dry-run')) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
