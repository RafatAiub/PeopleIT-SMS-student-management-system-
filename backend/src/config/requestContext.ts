import { AsyncLocalStorage } from 'async_hooks';
import { Request, Response, NextFunction } from 'express';

// =============================================================================
// Per-request context (T6). One mutable store per HTTP request, opened by
// requestContextMiddleware at the top of app.ts. setTenant() fills in the
// caller's branch limit; the Prisma branch-scope layer (branchScope.ts)
// reads it for every query made while serving that request.
//
// Outside a request (background jobs, scripts, tests calling services
// directly) there is no store, so nothing is scoped.
// =============================================================================

export interface RequestContextStore {
  /** Branch ids the caller is limited to; null/undefined ⇒ every branch. */
  branchIds?: string[] | null;
  /** Set while the branch-scope layer runs its own lookups (no recursion). */
  bypassBranchScope?: boolean;
}

const storage = new AsyncLocalStorage<RequestContextStore>();

export function requestContextMiddleware(_req: Request, _res: Response, next: NextFunction): void {
  storage.run({}, () => next());
}

export function getRequestContext(): RequestContextStore | undefined {
  return storage.getStore();
}

/**
 * Re-opens the context after middleware whose callbacks lose it (multer file
 * uploads run next() from a stream event). Mount right after such middleware.
 */
export function rebindRequestContext(req: Request, _res: Response, next: NextFunction): void {
  const branchIds = req.access?.branchIds ?? null;
  storage.run({ branchIds }, () => next());
}

/** Runs fn inside a fresh context (tests and scripts). */
export function runWithContext<T>(store: RequestContextStore, fn: () => T): T {
  return storage.run(store, fn);
}

export function setBranchScope(branchIds: string[] | null): void {
  const store = storage.getStore();
  if (store) store.branchIds = branchIds && branchIds.length ? [...branchIds] : null;
}

export function currentBranchScope(): string[] | null {
  const store = storage.getStore();
  if (!store || store.bypassBranchScope) return null;
  return store.branchIds && store.branchIds.length ? store.branchIds : null;
}

/** Runs fn with branch scoping switched off (internal integrity lookups). */
export async function withoutBranchScope<T>(fn: () => Promise<T>): Promise<T> {
  const store = storage.getStore();
  if (!store) return fn();
  return storage.run({ ...store, bypassBranchScope: true }, fn);
}
