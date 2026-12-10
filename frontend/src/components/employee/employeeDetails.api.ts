import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import apiClient from '@/api/client';

export const EMPLOYMENT_TYPES = [
  { value: 'PERMANENT', label: 'Permanent' },
  { value: 'PART_TIME', label: 'Part time' },
  { value: 'GUEST', label: 'Guest' },
  { value: 'CONTRACT', label: 'Contract' },
] as const;

export const MPO_STATUSES = [
  { value: 'MPO', label: 'MPO' },
  { value: 'NON_MPO', label: 'Non-MPO' },
  { value: 'GOVT', label: 'Government' },
] as const;

export const PAY_SCALE_GRADES = Array.from({ length: 20 }, (_, i) => ({ value: String(i + 1), label: `Grade ${i + 1}` }));

export const DEGREES = [
  { value: 'SSC', label: 'SSC' },
  { value: 'DAKHIL', label: 'Dakhil' },
  { value: 'HSC', label: 'HSC' },
  { value: 'ALIM', label: 'Alim' },
  { value: 'DIPLOMA', label: 'Diploma' },
  { value: 'HONOURS', label: 'Honours' },
  { value: 'FAZIL', label: 'Fazil' },
  { value: 'MASTERS', label: 'Masters' },
  { value: 'KAMIL', label: 'Kamil' },
  { value: 'DAWRA', label: 'Dawra' },
  { value: 'BED', label: 'B.Ed' },
  { value: 'MED', label: 'M.Ed' },
  { value: 'PHD', label: 'PhD' },
  { value: 'OTHER', label: 'Other' },
] as const;

export interface EducationRow {
  degree: string;
  institution?: string | null;
  board?: string | null;
  subject?: string | null;
  passingYear?: number | null;
  result?: string | null;
}

export interface EmployeeDetails {
  id: string | null;
  userId: string;
  nameBn: string | null;
  fatherNameEn: string | null;
  fatherNameBn: string | null;
  motherNameEn: string | null;
  motherNameBn: string | null;
  nidNumber: string | null;
  employmentType: string | null;
  firstJoiningDate: string | null;
  mpoStatus: string | null;
  mpoIndexNumber: string | null;
  mpoEnlistingDate: string | null;
  payScaleGrade: string | null;
  bankName: string | null;
  bankBranchName: string | null;
  bankRoutingNumber: string | null;
  bankAccountName: string | null;
  bankAccountNumber: string | null;
  educationHistory: EducationRow[] | null;
  updatedAt: string | null;
  nidHidden?: boolean;
  bankHidden?: boolean;
}

export type EmployeeDetailsInput = Partial<Omit<EmployeeDetails, 'id' | 'userId' | 'updatedAt' | 'nidHidden' | 'bankHidden'>>;

const KEY = 'employee-details';

export function useEmployeeDetails(userId: string | undefined) {
  return useQuery({
    queryKey: [KEY, userId],
    enabled: !!userId,
    queryFn: async () => (await apiClient.get(`/employee-details/${userId}`)).data.data as EmployeeDetails,
  });
}

export function useSaveEmployeeDetails(userId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: EmployeeDetailsInput) =>
      (await apiClient.put(`/employee-details/${userId}`, body)).data.data as EmployeeDetails,
    onSuccess: () => qc.invalidateQueries({ queryKey: [KEY, userId] }),
  });
}
