#!/usr/bin/env node

/**
 * TypeBench Transcript Summary Tool
 * Reads saved run transcripts and prints a per-run summary of tool calls,
 * files edited, and final status, redacting any secrets.
 *
 * Usage:
 *   npx tsx scripts/summarize-transcripts.ts [--runs results/runs] [--run <run-id>]
 */

import fs from 'node:fs';
import path from 'node:path';

function redact(text: string): string {
  return text
    .replace(/\bBearer\s+[^\s"']+/gi, 'Bearer [REDACTED]')
    .replace(/\b(sk-[A-Za-z0-9_-]{8,})\b/g, '[REDACTED]')
    .replace(/\b(nvapi-[A-Za-z0-9_-]{8,})\b/g, '[REDACTED]')
    .replace(/([A-Z_]*API_KEY\s*[=:]\s*)[^\s"']+/gi, '$1[REDACTED]');
}

interface RunSummary {
  runId: string;
  taskId: string;
  agentName: string;
  status: string;
  toolCallsCount: number;
  filesEdited: string[];
  toolsUsed: Record<string, number>;
  hasTranscript: boolean;
  error?: string;
}

export function summarizeRun(runDir: string): RunSummary | null {
  const resultJsonPath = path.join(runDir, 'result.json');
  if (!fs.existsSync(resultJsonPath)) return null;

  let result: any = {};
  try {
    result = JSON.parse(fs.readFileSync(resultJsonPath, 'utf8'));
  } catch {
    return null;
  }

  const transcriptPath = path.join(runDir, 'transcript.json');
  let transcript: any[] = [];
  const hasTranscript = fs.existsSync(transcriptPath);

  if (hasTranscript) {
    try {
      transcript = JSON.parse(fs.readFileSync(transcriptPath, 'utf8'));
    } catch {
      // ignore
    }
  }

  const filesEdited = new Set<string>();
  if (Array.isArray(result.changedFiles)) {
    for (const f of result.changedFiles) filesEdited.add(f);
  }

  const toolsUsed: Record<string, number> = {};
  let toolCallsCount = 0;

  if (Array.isArray(transcript)) {
    for (const entry of transcript) {
      if (entry.event === 'tool_call' && entry.name) {
        toolCallsCount++;
        toolsUsed[entry.name] = (toolsUsed[entry.name] || 0) + 1;
        if (entry.name === 'write_file' && entry.arguments?.path) {
          filesEdited.add(String(entry.arguments.path));
        }
      }
    }
  }

  return {
    runId: result.runId || path.basename(runDir),
    taskId: result.taskId || 'unknown',
    agentName: result.agentName || 'unknown',
    status: result.status || 'unknown',
    toolCallsCount,
    filesEdited: Array.from(filesEdited),
    toolsUsed,
    hasTranscript,
    error: result.error ? redact(String(result.error)) : undefined,
  };
}

export function summarizeAllRuns(runsBaseDir = 'results/runs'): RunSummary[] {
  const resolved = path.resolve(process.cwd(), runsBaseDir);
  if (!fs.existsSync(resolved)) return [];

  const entries = fs.readdirSync(resolved, { withFileTypes: true });
  const summaries: RunSummary[] = [];

  for (const entry of entries) {
    if (entry.isDirectory()) {
      const summary = summarizeRun(path.join(resolved, entry.name));
      if (summary) summaries.push(summary);
    }
  }

  return summaries;
}

async function main() {
  const args = process.argv.slice(2);
  let runsDir = 'results/runs';
  let targetRun: string | undefined;

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--runs') runsDir = args[++i];
    else if (args[i] === '--run') targetRun = args[++i];
  }

  if (targetRun) {
    const runPath = path.isAbsolute(targetRun) ? targetRun : path.join(process.cwd(), runsDir, targetRun);
    const summary = summarizeRun(runPath);
    if (!summary) {
      console.error(`Could not read run at ${runPath}`);
      process.exit(1);
    }
    printSummary(summary);
    return;
  }

  const all = summarizeAllRuns(runsDir);
  console.log(`\n========================================`);
  console.log(`[TypeBench] Transcript & Run Summaries (${all.length} runs found)`);
  console.log(`========================================\n`);

  if (all.length === 0) {
    console.log('No run artifacts found.');
    return;
  }

  for (const s of all) {
    printSummary(s);
  }
}

function printSummary(s: RunSummary) {
  console.log(`Run ID      : ${s.runId}`);
  console.log(`Task        : ${s.taskId}`);
  console.log(`Agent       : ${s.agentName}`);
  console.log(`Status      : ${s.status}`);
  console.log(`Transcript  : ${s.hasTranscript ? 'available' : 'none'}`);
  console.log(`Tool Calls  : ${s.toolCallsCount}`);
  if (Object.keys(s.toolsUsed).length > 0) {
    console.log(`  Tools Breakdown: ${Object.entries(s.toolsUsed).map(([k, v]) => `${k}=${v}`).join(', ')}`);
  }
  console.log(`Files Edited: ${s.filesEdited.length > 0 ? s.filesEdited.join(', ') : '(none)'}`);
  if (s.error) {
    console.log(`Error       : ${s.error}`);
  }
  console.log('----------------------------------------');
}

if (process.argv[1] && process.argv[1].includes('summarize-transcripts')) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
