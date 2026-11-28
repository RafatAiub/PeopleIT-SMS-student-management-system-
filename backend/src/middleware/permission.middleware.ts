import { Request, Response, NextFunction, RequestHandler } from 'express';
import { PermissionDeniedError, UnauthorizedError } from '../utils/AppError';
import { logger } from '../utils/logger';
import { getAccess, type Access } from '../modules/permissions/permissions.access';
import {
  hasRight,
  isBeyondDefault,
  isElevatable,
  resolveAction,
  type FeatureKey,
  type RightAction,
  type RightsOptions,
} from '../modules/permissions/permissions.catalog';

// =============================================================================
// T6 role-grid enforcement. Mount AFTER authenticate + setTenant and BEFORE
// the route's requireRole(...):
//
//   router.use(authenticate, setTenant, auditLog, rights('fees', {...}));
//     — gates every route of the router; the method (or a rule) names the
//       action: GET→view, POST→create, PUT/PATCH→edit, DELETE→delete.
//   router.post('/x', requireRight('fees', 'approve'), requireRole(...), …)
//     — one route, one explicit action.
//
// Who is checked: staff roles only (TEACHER, ACCOUNTANT, LIBRARIAN,
// TRANSPORT_OFFICER, MANAGEMENT). ADMIN and SUPER_ADMIN always pass; STUDENT
// and GUARDIAN pass through to the route's own role checks.
//
// Not granted → 403 { code: 'PERMISSION_DENIED' }.
// Granted and part of the role's system default → the route's requireRole
// decides, exactly as before (a grid can only narrow today's access).
// Granted BEYOND the system default (an ADMIN ticked it) → req.rightElevation
// is set and requireRole lets the user through wherever ADMIN is allowed.
// =============================================================================

declare global {
  namespace Express {
    interface Request {
      /** T6 effective access, loaded by setTenant (or lazily here). */
      access?: Access;
      /** T6: a grid right beyond the role's default opened this route. */
      rightElevation?: { feature: string; action: string };
    }
  }
}

export type TaggedHandler = RequestHandler & {
  __rights?: { feature: FeatureKey; opts: RightsOptions };
  __right?: { feature: FeatureKey; action: RightAction };
};

async function accessOf(req: Request): Promise<Access | null> {
  if (req.access) return req.access;
  if (!req.user || !req.tenantId) return null;
  req.access = await getAccess(req.user.sub, req.tenantId, req.user.role);
  return req.access;
}

async function check(req: Request, feature: FeatureKey, action: RightAction): Promise<void> {
  if (!req.user) throw new UnauthorizedError('Authentication required');
  const access = await accessOf(req);
  // No tenant (a bare SUPER_ADMIN) or an ungoverned role: nothing to check.
  if (!access || !access.governed) return;
  if (!hasRight(access.rights, feature, action)) {
    logger.warn('Permission denied by role grid', { userId: req.user.sub, role: req.user.role, feature, action });
    throw new PermissionDeniedError(feature, action);
  }
  if (isBeyondDefault(req.user.role, feature, action)) {
    // Saved grids never hold such a right (sanitizeRights); refuse anyway.
    if (!isElevatable(feature)) throw new PermissionDeniedError(feature, action);
    req.rightElevation = { feature, action };
  }
}

/** Router-level gate: the request's method/path names the action. */
export function rights(feature: FeatureKey, opts: RightsOptions = {}): TaggedHandler {
  const fn: TaggedHandler = (req: Request, _res: Response, next: NextFunction) => {
    const action = resolveAction(req.method, req.path, opts);
    if (!action) return next();
    check(req, feature, action).then(() => next(), next);
  };
  fn.__rights = { feature, opts };
  return fn;
}

/** Route-level gate with an explicit action. */
export function requireRight(feature: FeatureKey, action: RightAction): TaggedHandler {
  const fn: TaggedHandler = (req: Request, _res: Response, next: NextFunction) => {
    check(req, feature, action).then(() => next(), next);
  };
  fn.__right = { feature, action };
  return fn;
}

/**
 * Same as requireRight(feature, action) — the name used in the T6 brief.
 * (Not to be confused with the legacy rbac.middleware requirePermission,
 * which reads the unused Permission table.)
 */
export const requirePermission = requireRight;
