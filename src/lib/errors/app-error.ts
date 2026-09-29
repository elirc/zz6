/**
 * What this file does: Centralizes typed application errors so services can signal HTTP-safe failures without coupling to Next.js.
 * What calls it: Auth guards, validation helpers, and service-layer business rule checks.
 * What it calls: The built-in `Error` class only.
 * Junior pitfall: Throwing generic errors from services and losing the status code needed for predictable API behavior.
 */

export class AppError extends Error {
  statusCode: number;
  code: string;
  details?: unknown;

  constructor(statusCode: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}
