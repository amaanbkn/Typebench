import { existsSync, readFileSync } from 'node:fs';

function parseEnvValue(rawValue) {
  const value = rawValue.trim();
  const quote = value[0];
  if ((quote === '"' || quote === "'" || quote === '`') && value.endsWith(quote)) {
    const inner = value.slice(1, -1);
    return quote === '"'
      ? inner.replace(/\\n/g, '\n').replace(/\\r/g, '\r')
      : inner;
  }
  return value.replace(/\s+#.*$/, '').trimEnd();
}

function loadEnvFileFallback(filePath) {
  const content = readFileSync(filePath, 'utf8');
  for (const line of content.split(/\r?\n/)) {
    const match = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
    if (!match || Object.hasOwn(process.env, match[1])) continue;
    process.env[match[1]] = parseEnvValue(match[2]);
  }
}

export function loadEnvFile(filePath) {
  if (!existsSync(filePath)) return;
  if (typeof process.loadEnvFile === 'function') {
    process.loadEnvFile(filePath);
    return;
  }
  loadEnvFileFallback(filePath);
}
