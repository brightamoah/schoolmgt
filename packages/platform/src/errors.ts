import type { ProblemDetails } from "@athena/contracts";

export type ProblemErrorOptions = {
  status?: number;
  code?: string;
  detail?: string;
  instance?: string;
  errors?: ProblemDetails["errors"];
};

/**
 * Application-level error that maps cleanly to an RFC 9457 response.
 * Domain code throws this; the HTTP boundary serializes it.
 */
export class ProblemError extends Error {
  readonly status: number;
  readonly code: string;
  readonly detail: string | undefined;
  readonly instance: string | undefined;
  readonly errors: ProblemDetails["errors"] | undefined;

  constructor(title: string, options: ProblemErrorOptions = {}) {
    super(title);
    this.name = "ProblemError";
    this.status = options.status ?? 400;
    this.code = options.code ?? "BAD_REQUEST";
    this.detail = options.detail;
    this.instance = options.instance;
    this.errors = options.errors;
  }

  toProblem(traceId?: string): ProblemDetails {
    const problem: ProblemDetails = {
      type: `https://docs.athena.example/errors/${this.code.toLowerCase()}`,
      title: this.message,
      status: this.status,
      code: this.code,
    };

    if (this.detail !== undefined) problem.detail = this.detail;
    if (this.instance !== undefined) problem.instance = this.instance;
    if (this.errors !== undefined) problem.errors = this.errors;
    if (traceId !== undefined) problem.trace_id = traceId;

    return problem;
  }
}

export function isProblemError(error: unknown): error is ProblemError {
  return error instanceof ProblemError;
}

export function notFound(resource = "Resource"): ProblemError {
  return new ProblemError(`${resource} not found`, { status: 404, code: "NOT_FOUND" });
}

export function unauthorized(): ProblemError {
  return new ProblemError("Authentication required", { status: 401, code: "UNAUTHENTICATED" });
}

export function forbidden(): ProblemError {
  return new ProblemError("Not permitted", { status: 403, code: "FORBIDDEN" });
}
