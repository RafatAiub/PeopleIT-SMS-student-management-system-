import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import apiClient from '@/api/client';
import { MY_PERMISSIONS_KEY } from '@/hooks/usePermissions';
import type { Rights } from '@/lib/permissions';

// =============================================================================
// T6 Settings → Roles & permissions and per-user access (ADMIN).
// Backend: /api/v1/permissions/*. Every write refreshes the role list and
// the signed-in user's own /me/permissions.
// =============================================================================

export interface BuiltInRoleGrid {
  role: string;
  rights: Rights;
  defaults: Rights;
  customized: boolean;
  updatedAt: string | null;
  userCount: number;
}

export interface CustomRole {
  id: string;
  name: string;
  nameBn: string | null;
  description: string | null;
  baseRole: string;
  rights: Rights;
  defaults: Rights;
  userCount: number;
  updatedAt: string;
}

export interface RolesOverview {
  admin: { role: 'ADMIN'; rights: Rights };
  builtIn: BuiltInRoleGrid[];
  custom: CustomRole[];
}

export interface UserAccess {
  userId: string;
  role: string;
  eligible: boolean;
  customRoleId: string | null;
  branchIds: string[];
}

export const ROLES_KEY = ['permissions-roles'] as const;
const ASSIGNMENTS_KEY = ['permissions-assignments'] as const;

export function useRolesOverview(enabled = true) {
  return useQuery({
    queryKey: ROLES_KEY,
    enabled,
    staleTime: 30_000,
    queryFn: async (): Promise<RolesOverview> => (await apiClient.get('/permissions/roles')).data.data,
  });
}

function useInvalidate() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ROLES_KEY });
    qc.invalidateQueries({ queryKey: ASSIGNMENTS_KEY });
    qc.invalidateQueries({ queryKey: MY_PERMISSIONS_KEY });
  };
}

export function useSaveRoleRights() {
  const done = useInvalidate();
  return useMutation({
    mutationFn: async ({ role, rights }: { role: string; rights: Rights }) => (await apiClient.put(`/permissions/roles/built-in/${role}`, { rights })).data.data,
    onSuccess: done,
  });
}

export function useResetRoleRights() {
  const done = useInvalidate();
  return useMutation({
    mutationFn: async (role: string) => (await apiClient.delete(`/permissions/roles/built-in/${role}`)).data.data,
    onSuccess: done,
  });
}

export interface CustomRoleInput {
  name?: string;
  nameBn?: string | null;
  description?: string | null;
  baseRole?: string;
  rights?: Rights;
}

export function useSaveCustomRole() {
  const done = useInvalidate();
  return useMutation({
    mutationFn: async ({ id, ...input }: CustomRoleInput & { id?: string }): Promise<CustomRole> =>
      (id ? await apiClient.put(`/permissions/roles/custom/${id}`, input) : await apiClient.post('/permissions/roles/custom', input)).data.data,
    onSuccess: done,
  });
}

export function useDeleteCustomRole() {
  const done = useInvalidate();
  return useMutation({
    mutationFn: async (id: string) => (await apiClient.delete(`/permissions/roles/custom/${id}`)).data.data,
    onSuccess: done,
  });
}

export function useUserAccess(userId: string | undefined) {
  return useQuery({
    queryKey: ['permissions-user-access', userId],
    enabled: Boolean(userId),
    queryFn: async (): Promise<UserAccess> => (await apiClient.get(`/permissions/users/${userId}/access`)).data.data,
  });
}

export function useSaveUserAccess() {
  const qc = useQueryClient();
  const done = useInvalidate();
  return useMutation({
    mutationFn: async ({ userId, ...body }: { userId: string; customRoleId?: string | null; branchIds?: string[] }): Promise<UserAccess> =>
      (await apiClient.put(`/permissions/users/${userId}/access`, body)).data.data,
    onSuccess: (data) => {
      qc.setQueryData(['permissions-user-access', data.userId], data);
      done();
    },
  });
}

export function apiError(err: unknown, fallback: string): string {
  return (err as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback;
}
