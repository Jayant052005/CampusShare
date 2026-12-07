export class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function notFoundHandler(_req, res) {
  res.status(404).json({
    data: null,
    error: { code: "NOT_FOUND", message: "Route not found." }
  });
}

export function errorHandler(err, _req, res, _next) {
  const status = err.status || 500;
  const code = err.code || (status >= 500 ? "INTERNAL_ERROR" : "BAD_REQUEST");
  const message = status >= 500 && process.env.NODE_ENV === "production"
    ? "An unexpected server error occurred."
    : (err.message || "Request failed.");

  res.status(status).json({
    data: null,
    error: { code, message }
  });
}
