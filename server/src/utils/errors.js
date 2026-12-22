export class ApiError extends Error {
  /** `code` and `data` are for errors the page acts on, e.g. `story_changed` (docs/api.md). */
  constructor(status, message, details, { code, data } = {}) {
    super(message);
    this.status = status;
    this.details = details;
    this.code = code;
    this.data = data;
  }

  static badRequest(msg, details) { return new ApiError(400, msg, details); }
  static unauthorized(msg = 'Authentication required.') { return new ApiError(401, msg); }
  static forbidden(msg = 'You do not have permission to do this.') { return new ApiError(403, msg); }
  static notFound(msg = 'Not found.') { return new ApiError(404, msg); }
  static conflict(msg, details, extra) { return new ApiError(409, msg, details, extra); }
  static unprocessable(msg, details) { return new ApiError(422, msg, details); }
}
