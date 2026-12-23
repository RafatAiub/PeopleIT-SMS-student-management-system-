import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import apiClient from '@/api/client';
import { useAuthStore } from '@/store/authStore';

// =============================================================================
// School groups — data layer (/api/v1/school-groups/...).
// Super admin: groups, invites, members. School admin: invitations and
// accept / decline / leave. Members: my groups + numbers-only dashboard.
// =============================================================================

const KEY = ['school-groups'] as const;
const BASE = '/school-groups';

export type SchoolStatus = 'INVITED' | 'ACCEPTED' | 'DECLINED' | 'LEFT';

export interface GroupSummary {
  id: string;
  name: string;
  createdAt: string;
  schools: Record<SchoolStatus, number>;
  members: number;
}

export interface GroupDetail {
  id: string;
  name: string;
  createdAt: string;
  schools: { institutionId: string; name: string; status: SchoolStatus; invitedAt: string; respondedAt: string | null }[];
  members: { userId: string; name: string; email: string; role: string; school: string | null; addedAt: string }[];
}

export interface Invitation {
  groupId: string;
  name: string;
  status: 'INVITED' | 'ACCEPTED';
  invitedAt: string;
  respondedAt: string | null;
  acceptedSchools: number;
  members: { name: string; school: string | null }[];
}

export interface MyGroup {
  id: string;
  name: string;
  schools: number;
}

export interface SchoolNumbers {
  students: number;
  staff: number;
  attendanceTodayPct: number | null;
  collected: number;
  outstanding: number;
  overdue: number;
  admissions: number;
}

export interface GroupDashboard {
  group: { id: string; name: string };
  range: { from: string; to: string };
  schools: (SchoolNumbers & { institutionId: string; name: string })[];
  totals: SchoolNumbers;
}

const data = <T,>(p: Promise<{ data: { data: T } }>) => p.then((r) => r.data.data);

// ── Super admin ──
export const useGroups = () => useQuery({ queryKey: [...KEY, 'list'], queryFn: () => data<GroupSummary[]>(apiClient.get(BASE)) });
export const useGroup = (id: string | null) =>
  useQuery({ queryKey: [...KEY, 'one', id], queryFn: () => data<GroupDetail>(apiClient.get(`${BASE}/${id}`)), enabled: !!id });

export const useInstitutionSearch = (q: string) =>
  useQuery({
    queryKey: [...KEY, 'institutions', q],
    queryFn: () =>
      data<{ id: string; name: string }[]>(
        apiClient.get('/institution/super-admin/paginated', { params: { page: 1, pageSize: 10, q: q.trim(), hideTest: 'false' } }),
      ),
    enabled: q.trim().length >= 2,
  });

function useInvalidate() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: KEY });
}

export function useGroupAdmin() {
  const done = useInvalidate();
  const opts = { onSuccess: done };
  return {
    create: useMutation({ mutationFn: (name: string) => data<{ id: string; name: string }>(apiClient.post(BASE, { name })), ...opts }),
    rename: useMutation({ mutationFn: (v: { id: string; name: string }) => apiClient.patch(`${BASE}/${v.id}`, { name: v.name }), ...opts }),
    remove: useMutation({ mutationFn: (id: string) => apiClient.delete(`${BASE}/${id}`), ...opts }),
    invite: useMutation({ mutationFn: (v: { id: string; institutionId: string }) => apiClient.post(`${BASE}/${v.id}/schools`, { institutionId: v.institutionId }), ...opts }),
    removeSchool: useMutation({ mutationFn: (v: { id: string; institutionId: string }) => apiClient.delete(`${BASE}/${v.id}/schools/${v.institutionId}`), ...opts }),
    addMember: useMutation({ mutationFn: (v: { id: string; email: string }) => apiClient.post(`${BASE}/${v.id}/members`, { email: v.email }), ...opts }),
    removeMember: useMutation({ mutationFn: (v: { id: string; userId: string }) => apiClient.delete(`${BASE}/${v.id}/members/${v.userId}`), ...opts }),
  };
}

// ── School admin ──
export const useInvitations = (enabled: boolean) =>
  useQuery({ queryKey: [...KEY, 'invitations'], queryFn: () => data<Invitation[]>(apiClient.get(`${BASE}/invitations`)), enabled });

export function useRespond() {
  const done = useInvalidate();
  return useMutation({
    mutationFn: (v: { groupId: string; action: 'accept' | 'decline' | 'leave' }) => apiClient.post(`${BASE}/${v.groupId}/${v.action}`),
    onSuccess: done,
  });
}

// ── Members ──
/** My groups. Off for super admins (they use the portal) and while signed out. */
export function useMyGroups() {
  const user = useAuthStore((s) => s.user);
  const enabled = !!user && user.role !== 'SUPER_ADMIN' && user.role !== 'STUDENT' && user.role !== 'GUARDIAN';
  return useQuery({ queryKey: [...KEY, 'mine', user?.id], queryFn: () => data<MyGroup[]>(apiClient.get(`${BASE}/mine`)), enabled, staleTime: 5 * 60_000 });
}

export const useGroupDashboard = (id: string | null, range: { from?: string; to?: string }) =>
  useQuery({
    queryKey: [...KEY, 'dashboard', id, range.from ?? '', range.to ?? ''],
    queryFn: () => data<GroupDashboard>(apiClient.get(`${BASE}/${id}/dashboard`, { params: { from: range.from || undefined, to: range.to || undefined } })),
    enabled: !!id,
  });
