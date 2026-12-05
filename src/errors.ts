/** Errors raised for invalid input. `exitCode` is the process exit code the CLI uses. */
export class HarError extends Error {
  readonly exitCode: number;

  constructor(message: string, exitCode = 2) {
    super(message);
    this.name = "HarError";
    this.exitCode = exitCode;
  }
}

/** Usage errors (bad flags, missing arguments) exit with code 1. */
export class UsageError extends HarError {
  constructor(message: string) {
    super(message, 1);
    this.name = "UsageError";
  }
}
