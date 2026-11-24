#!/usr/bin/env node

/**
 * Update README results table from leaderboard data
 * Injects between <!-- RESULTS:START --> and <!-- RESULTS:END -->
 */

import fs from 'node:fs';
import path from 'node:path';
import { generateLeaderboard } from '../results/leaderboard/generate.js';

function updateReadmeResults(releaseVersion = '0.2.0') {
  const readmePath = path.resolve(process.cwd(), 'README.md');
  if (!fs.existsSync(readmePath)) {
    console.error('README.md not found');
    process.exit(1);
  }

  const stats = generateLeaderboard(releaseVersion);
  const modelStats = stats.filter((s) => s.agentType === 'model-backed');

  let tableMarkdown = '';
  if (modelStats.length === 0) {
    tableMarkdown = `\n_No model-backed results yet for release v${releaseVersion}._\n`;
    if (stats.length > 0) {
      tableMarkdown += `\n### Baseline & Heuristic Reference Results (v${releaseVersion})\n\n`;
      tableMarkdown += `| Agent | Type | Tasks | Pass Rate | Mean Score | Provider / Model |\n`;
      tableMarkdown += `| :--- | :--- | :---: | :---: | :---: | :--- |\n`;
      for (const s of stats) {
        const typeLabel = s.agentType === 'heuristic' ? 'Heuristic' : s.agentType;
        const provModel = [s.provider, s.model].filter(Boolean).join(' · ') || '—';
        tableMarkdown += `| **${s.agentName}** | ${typeLabel} | ${s.totalTasks} | ${s.passRate.toFixed(1)}% | ${s.passRate.toFixed(1)}/100 | ${provModel} |\n`;
      }
    }
  } else {
    tableMarkdown = `\n| Rank | Agent | Type | Pass Rate | Mean Score | Provider / Model |\n`;
    tableMarkdown += `| :---: | :--- | :--- | :---: | :---: | :--- |\n`;
    stats.forEach((s, i) => {
      const typeLabel = s.agentType === 'heuristic' ? 'Heuristic' : s.agentType;
      const provModel = [s.provider, s.model].filter(Boolean).join(' · ') || '—';
      tableMarkdown += `| ${i + 1} | **${s.agentName}** | ${typeLabel} | ${s.passRate.toFixed(1)}% | ${s.passRate.toFixed(1)}/100 | ${provModel} |\n`;
    });
  }

  const content = fs.readFileSync(readmePath, 'utf8');
  const startMarker = '<!-- RESULTS:START -->';
  const endMarker = '<!-- RESULTS:END -->';

  const startIndex = content.indexOf(startMarker);
  const endIndex = content.indexOf(endMarker);

  if (startIndex === -1 || endIndex === -1) {
    console.error('Markers <!-- RESULTS:START --> and <!-- RESULTS:END --> not found in README.md');
    process.exit(1);
  }

  const newContent =
    content.slice(0, startIndex + startMarker.length) +
    tableMarkdown +
    '\n' +
    content.slice(endIndex);

  fs.writeFileSync(readmePath, newContent, 'utf8');
  console.log(`Updated README.md results table for release v${releaseVersion}.`);
}

const release = process.argv[2] ? process.argv[2].replace(/^--release=/, '').replace(/^--release/, '') : '0.2.0';
updateReadmeResults(release || '0.2.0');
