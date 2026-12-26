let offset = 0;
/** Current time for new mock records. Only the demonstration examples move it. */
export const now = () => new Date(Date.now() + offset).toISOString();
export function daysAgo<T>(days: number, fn: () => T): T {
  const previous = offset;
  offset = -days * 86_400_000;
  try {
    return fn();
  } finally {
    offset = previous;
  }
}
