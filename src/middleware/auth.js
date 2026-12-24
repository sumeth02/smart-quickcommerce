import { verifyToken, isOwnerUser } from "../services/authService.js";
import { HttpError } from "../utils/httpError.js";

/**
 * Express middleware that requires a valid "Authorization: Bearer <token>" header.
 * Populates req.user with the decoded token payload, or throws 401.
 */
export function requireAuth(req, _res, next) {
  const header = req.headers.authorization;
  if (typeof header !== "string" || !header.startsWith("Bearer ")) {
    throw new HttpError(401, "Authorization token required");
  }

  const token = header.slice("Bearer ".length).trim();
  const payload = verifyToken(token);
  if (!payload) {
    throw new HttpError(401, "Invalid or expired token");
  }

  req.user = payload;
  next();
}

/**
 * Express middleware that requires req.user to have the "admin" role.
 * Must be placed after requireAuth.
 */
export function requireAdmin(req, _res, next) {
  if (!req.user || req.user.role !== "admin") {
    throw new HttpError(403, "Admin access required");
  }

  next();
}

/**
 * Express middleware that requires req.user to have "manager" or "admin" role.
 * Must be placed after requireAuth.
 */
export function requireManagerOrAdmin(req, _res, next) {
  if (!req.user || !["manager", "admin"].includes(req.user.role)) {
    throw new HttpError(403, "Store manager or admin access required");
  }

  next();
}

/**
 * Express middleware that requires the primary owner account (contact@josephrayar.me).
 * Only the owner can create admin accounts, edit other users, or assign roles.
 */
export function requireOwner(req, _res, next) {
  if (!req.user || !isOwnerUser(req.user)) {
    throw new HttpError(403, "Owner access required");
  }

  next();
}