/**
 * A small hierarchy of typed, HTTP-aware errors. Throwing one of these from
 * anywhere in a request lets the central error handler translate it into a
 * clean JSON response with the right status code — no leaking stack traces.
 */
export class AppError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(statusCode: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = new.target.name;
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    Error.captureStackTrace?.(this, new.target);
  }
}

export class BadRequestError extends AppError {
  constructor(message = 'Bad request', details?: unknown) {
    super(400, 'BAD_REQUEST', message, details);
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Authentication required') {
    super(401, 'UNAUTHORIZED', message);
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'You are not allowed to do that') {
    super(403, 'FORBIDDEN', message);
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Resource not found') {
    super(404, 'NOT_FOUND', message);
  }
}

export class ConflictError extends AppError {
  constructor(message = 'Conflict', details?: unknown) {
    super(409, 'CONFLICT', message, details);
  }
}

/**
 * A rule of the game was violated (e.g. not enough resources, tiles occupied).
 * 422 keeps these distinct from malformed input (400).
 */
export class GameRuleError extends AppError {
  constructor(message: string, details?: unknown) {
    super(422, 'GAME_RULE_VIOLATION', message, details);
  }
}
