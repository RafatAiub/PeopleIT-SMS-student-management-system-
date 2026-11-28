import { useQuery } from '@tanstack/react-query';
import apiClient from '@/api/client';
import { useAuthStore } from '@/store/authStore';
import { allowed, can, canOpen, type MyPermissions, type RightAction } from '@/lib/permissions';

// =============================================================================
// T6 — the signed-in user's effective rights (GET /me/permissions), cached
// with React Query and refreshed after any role/permission edit.
//   useMyPermissions()          → the raw response
//   useCan(feature, action)     → boolean (true while loading / ungoverned)
//   useCanOpen()                → (path, roles) => boolean for nav + guards
//   useAllowed(roles, f, a)     → a role-gated button, narrowed/elevated by the grid
// =============================================================================

export const MY_PERMISSIONS_KEY = ['me-permissions'] as const;

export function useMyPermissions() {
  const user = useAuthStore((s) => s.user);
  const hasTenant = Boolean(user?.institutionId);
  return useQuery({
    queryKey: [...MY_PERMISSIONS_KEY, user?.id ?? null, user?.institutionId ?? null],
    enabled: hasTenant,
    staleTime: 60_000,
    retry: 1,
    queryFn: async (): Promise<MyPermissions> => {
      const { data } = await apiClient.get('/me/permissions');
      return data?.data;
    },
  });
}

export function useCan(feature: string, action: RightAction = 'view'): boolean {
  const { data } = useMyPermissions();
  return can(data, feature, action);
}

export function useCanOpen() {
  const role = useAuthStore((s) => s.user?.role);
  const { data } = useMyPermissions();
  return (path: string, roles?: readonly string[]) => canOpen(path, roles, role, data);
}

/** A button the old code showed to `roles`, narrowed (or elevated) by the grid. */
export function useAllowed(roles: readonly string[] | Set<string>, feature: string, action: RightAction = 'view'): boolean {
  const role = useAuthStore((s) => s.user?.role);
  const { data } = useMyPermissions();
  return allowed(data, role, roles, feature, action);
}
