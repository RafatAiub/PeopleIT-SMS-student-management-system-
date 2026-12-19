import apiClient from './client';

/** 2026-12-19: the plan a school starts on when approved. */
export type PlanChoice = 'FREE' | 'PAID_TRIAL' | 'PAID';

export interface InstitutionApplication {
  id: string;
  institutionName: string;
  slug: string;
  address: string | null;
  phone: string | null;
  applicantFirstName: string;
  applicantLastName: string;
  applicantEmail: string;
  applicantPhone: string | null;
  message: string | null;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  rejectionReason: string | null;
  reviewedBy: { firstName: string; lastName: string; email: string } | null;
  reviewedAt: string | null;
  createdInstitutionId: string | null;
  createdAt: string;
}

export interface SubmitApplicationPayload {
  institutionName: string;
  slug: string;
  address?: string;
  phone?: string;
  applicantFirstName: string;
  applicantLastName: string;
  applicantEmail: string;
  applicantPhone?: string;
  message?: string;
}

export interface ApproveApplicationResult {
  institution: { id: string; name: string; slug: string };
  admin: { id: string; email: string; firstName: string; lastName: string };
  /** B043: no password is ever shown — the admin sets one through this link. */
  passwordSetupEmailed: boolean;
  /** B119: email is switched on but this send failed (e.g. provider refused it). */
  emailFailed?: boolean;
  setPasswordUrl: string | null;
  setupLinkExpiresInHours: number;
}

/** 2026-12-20: self-serve sign-up (no approval). EIIN optional; email confirmed by a 6-digit code. */
export interface SignupPayload {
  institutionName: string;
  /** EIIN; '' → the server generates a school code. */
  slug: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  password: string;
  wantTrial: boolean;
}

export const institutionApplicationApi = {
  /** Step 1: emails a 6-digit code. Nothing is created yet. Keep `signupToken` for steps 2 and resend. */
  signup: async (payload: SignupPayload): Promise<{ email: string; expiresInMinutes: number; signupToken: string }> => {
    const { data } = await apiClient.post<any>('/institution-applications/signup', payload);
    return data.data;
  },

  /** Step 2: the right code creates the school. `generatedCode` → no EIIN was given; show `slug`. */
  verifySignup: async (
    email: string,
    code: string,
    signupToken: string,
  ): Promise<{ slug: string; email: string; trialEndsAt: string | null; generatedCode: boolean }> => {
    const { data } = await apiClient.post<any>('/institution-applications/signup/verify', { email, code, signupToken });
    return data.data;
  },

  resendSignupCode: async (email: string, signupToken: string): Promise<void> => {
    await apiClient.post<any>('/institution-applications/signup/resend', { email, signupToken });
  },

  submit: async (payload: SubmitApplicationPayload): Promise<InstitutionApplication> => {
    const { data } = await apiClient.post<any>('/institution-applications/apply', payload);
    return data.data;
  },

  list: async (status?: string): Promise<InstitutionApplication[]> => {
    const { data } = await apiClient.get<any>('/institution-applications', { params: status ? { status } : undefined });
    return data.data;
  },

  approve: async (id: string, planChoice?: PlanChoice): Promise<ApproveApplicationResult> => {
    const { data } = await apiClient.post<any>(`/institution-applications/${id}/approve`, planChoice ? { planChoice } : {});
    return data.data;
  },

  resendSetupLink: async (id: string): Promise<ApproveApplicationResult> => {
    const { data } = await apiClient.post<any>(`/institution-applications/${id}/resend-setup-link`);
    return data.data;
  },

  reject: async (id: string, reason: string): Promise<InstitutionApplication> => {
    const { data } = await apiClient.post<any>(`/institution-applications/${id}/reject`, { reason });
    return data.data;
  },
};
