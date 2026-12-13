// One JSON line per server-side failure, so it can be searched in the host's logs.
export function logError(scope: string, error: unknown, context: Record<string, unknown> = {}) {
  console.error(JSON.stringify({
    level: 'error', at: new Date().toISOString(), scope,
    message: error instanceof Error ? error.message : String(error), ...context,
  }));
}
