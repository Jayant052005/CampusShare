import { ApiError } from "./errorHandler.js";

export function createAuthMiddleware({ verifyToken, getUserClient }) {
  return async function requireAuth(req, _res, next) {
    try {
      const authHeader = req.headers.authorization || "";
      if (!authHeader.startsWith("Bearer ")) {
        throw new ApiError(401, "UNAUTHORIZED", "Missing or invalid Authorization Bearer token.");
      }

      const token = authHeader.slice("Bearer ".length).trim();
      if (!token) {
        throw new ApiError(401, "UNAUTHORIZED", "Empty access token.");
      }

      const user = await verifyToken(token);
      if (!user || !user.id) {
        throw new ApiError(401, "UNAUTHORIZED", "Invalid or expired access token.");
      }

      req.user = user;
      req.accessToken = token;
      req.supabase = getUserClient(token);
      next();
    } catch (err) {
      next(err instanceof ApiError ? err : new ApiError(401, "UNAUTHORIZED", "Authentication failed."));
    }
  };
}
