import process from 'node:process';

export function handleStartupFailure(error: unknown): void {
  console.error(error);
  process.exitCode = 1;
}
