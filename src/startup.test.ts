import { describe, expect, it, vi } from 'vitest';
import { handleStartupFailure } from './startup.js';

describe('startup failure handling', () => {
  it('sets a failing exit code when startup fails', () => {
    const error = new Error('transport failed');
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const previousExitCode = process.exitCode;
    process.exitCode = undefined;

    handleStartupFailure(error);

    expect(process.exitCode).toBe(1);
    expect(consoleError).toHaveBeenCalledWith(error);

    process.exitCode = previousExitCode;
    consoleError.mockRestore();
  });
});
