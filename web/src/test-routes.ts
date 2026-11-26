import { parseTaskRoute } from './routes.js';

const valid = parseTaskRoute('/tasks/hono%2D1096d66');
if (valid.malformed || valid.taskId !== 'hono-1096d66') {
  throw new Error('Valid task URLs should decode into task IDs.');
}

const malformed = parseTaskRoute('/tasks/%E0%A4%A');
if (!malformed.malformed || malformed.taskId !== undefined) {
  throw new Error('Malformed task URLs should be reported as not found.');
}

if (parseTaskRoute('/methodology').malformed) {
  throw new Error('Non-task routes should not be treated as malformed task URLs.');
}

console.log('✅ Task route parsing handles malformed percent-encoding.');
