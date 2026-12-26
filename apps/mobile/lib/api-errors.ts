export class APIError extends Error {
  constructor(message: string, public readonly status?: number) {
    super(message);
    this.name = 'APIError';
  }
}

export function getErrorStatus(error: unknown): number | undefined {
  if (!error || typeof error !== 'object') {
    return undefined;
  }

  // The generated client throws the whole response; our own errors carry the number.
  const { status, response } = error as { status?: unknown; response?: { status?: unknown } };
  if (typeof response?.status === 'number') return response.status;
  return typeof status === 'number' ? status : undefined;
}

export function isAuthError(error: unknown): boolean {
  const status = getErrorStatus(error);
  return status === 401 || status === 403;
}
