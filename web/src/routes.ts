export function parseTaskRoute(route: string): { taskId?: string; malformed: boolean } {
  if (!route.startsWith('/tasks/')) return { malformed: false };
  try {
    return { taskId: decodeURIComponent(route.slice('/tasks/'.length)), malformed: false };
  } catch {
    return { malformed: true };
  }
}
