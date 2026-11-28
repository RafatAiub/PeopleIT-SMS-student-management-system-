import type { Router } from 'express';
import { resolveAction, STAFF_ROLES, type FeatureKey, type RightAction, type Rights, type RightsOptions, type StaffRole } from './permissions.catalog';

// =============================================================================
// T6 route walker — reads the real Express routers and lists, for every route
// behind rights('<feature>'), which staff roles its requireRole(...) checks
// let in. Used by tests/permissions-logic.test.ts to prove SYSTEM_DEFAULTS is
// exactly what the routes allow today (no access taken away, none added).
// Relies on the __rights / __right / __roles tags set by the middlewares.
// =============================================================================

export interface RouteGrant {
  feature: FeatureKey;
  action: RightAction;
  method: string;
  path: string;
  allowed: StaffRole[];
}

/* eslint-disable @typescript-eslint/no-explicit-any */
type Layer = { route?: any; handle: any; regexp?: RegExp };

function prefixOf(layer: Layer): string {
  const src = layer.regexp?.source ?? '';
  // Express 4: "^\/concessions\/?(?=\/|$)" → "/concessions"
  const m = src.match(/^\^((?:\\\/[^\\?(]+)+)\\\/\?\(\?=\\\/\|\$\)$/);
  return m ? m[1].replace(/\\\//g, '/') : '';
}

interface Ctx {
  rights?: { feature: FeatureKey; opts: RightsOptions };
  roles: string[][];
  prefix: string;
}

function walkStack(stack: Layer[], ctx: Ctx, out: RouteGrant[]) {
  for (const layer of stack) {
    if (layer.route) {
      const route = layer.route;
      const path = ctx.prefix + route.path;
      const methods = Object.keys(route.methods).filter((m) => route.methods[m] && m !== '_all');
      const routeRoles: string[][] = route.stack.map((l: Layer) => l.handle.__roles).filter(Boolean);
      const explicit = route.stack.map((l: Layer) => l.handle.__right).find(Boolean) as { feature: FeatureKey; action: RightAction } | undefined;
      // rights('<feature>') may also sit in the route's own handler list
      // (routers that spread [authenticate, setTenant, rights(), requireRole()]).
      const routeRights = (route.stack.map((l: Layer) => l.handle.__rights).find(Boolean) as Ctx['rights']) ?? ctx.rights;
      for (const m of methods) {
        const method = m.toUpperCase();
        const feature = explicit?.feature ?? routeRights?.feature;
        const action = explicit?.action ?? (routeRights ? resolveAction(method, path, routeRights.opts) : null);
        if (!feature || !action) continue;
        const constraints = [...ctx.roles, ...routeRoles];
        const allowed = STAFF_ROLES.filter((r) => constraints.every((c) => c.includes(r)));
        out.push({ feature, action, method, path, allowed });
      }
    } else if (layer.handle?.__rights) {
      ctx.rights = layer.handle.__rights;
    } else if (layer.handle?.__roles) {
      ctx.roles = [...ctx.roles, layer.handle.__roles];
    } else if (Array.isArray(layer.handle?.stack)) {
      walkStack(layer.handle.stack, { rights: ctx.rights, roles: [...ctx.roles], prefix: ctx.prefix + prefixOf(layer) }, out);
    }
  }
}

export function walkRouter(router: Router): RouteGrant[] {
  const out: RouteGrant[] = [];
  walkStack((router as any).stack, { roles: [], prefix: '' }, out);
  return out;
}
/* eslint-enable @typescript-eslint/no-explicit-any */

/** Defaults implied by the routes: role → feature → actions (catalogue order). */
export function defaultsFromGrants(grants: RouteGrant[], actionOrder: readonly RightAction[]): Record<StaffRole, Rights> {
  const out = Object.fromEntries(STAFF_ROLES.map((r) => [r, {} as Rights])) as Record<StaffRole, Rights>;
  for (const g of grants) {
    for (const role of g.allowed) {
      const list = (out[role][g.feature] ??= []);
      if (!list.includes(g.action)) list.push(g.action);
    }
  }
  for (const role of STAFF_ROLES) {
    for (const k of Object.keys(out[role]) as FeatureKey[]) out[role][k]!.sort((a, b) => actionOrder.indexOf(a) - actionOrder.indexOf(b));
  }
  return out;
}
