import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import apiClient from '../../api/client';

// Track H: AI settings per task + usage/cost. Mirrors backend
// modules/ai/ai.settings.service.ts and ai.settings.logic.ts.

export const AI_TASKS = ['LESSON_PLAN', 'QUESTION_PAPER', 'REPORT_COMMENT', 'TRANSLATION', 'CHAT', 'GENERAL'] as const;
export type AiTask = (typeof AI_TASKS)[number];
export type AiProviderChoice = 'auto' | 'anthropic' | 'openrouter' | 'gemini';

export const TASK_LABEL: Record<AiTask, { label: string; hint: string }> = {
  LESSON_PLAN: { label: 'Lesson plans', hint: 'Lesson plan drafts for teachers' },
  QUESTION_PAPER: { label: 'Question papers', hint: 'Question paper drafts' },
  REPORT_COMMENT: { label: 'Report-card comments', hint: 'Teacher comments on report cards' },
  TRANSLATION: { label: 'Translation', hint: 'English ↔ Bangla translation' },
  CHAT: { label: 'Chat and assistants', hint: 'Staff knowledge assistant, guardian chat, public admission assistant' },
  GENERAL: { label: 'Everything else', hint: 'Insights, message drafts, risk explanations, website copy' },
};

export const PROVIDER_LABEL: Record<AiProviderChoice, string> = {
  auto: 'Automatic (default order)',
  anthropic: 'Claude (Anthropic)',
  openrouter: 'OpenRouter',
  gemini: 'Google Gemini',
};

export interface AiTaskSetting {
  enabled: boolean;
  provider: AiProviderChoice;
  model: string | null;
}

export interface AiScopeSettings {
  tasks: Partial<Record<AiTask, AiTaskSetting>>;
  monthlyRequestCap: number | null;
  monthlyTokenCap: number | null;
  updatedAt?: string | null;
}

export interface AiProvidersStatus {
  anthropic: { configured: boolean; defaultModel: string; advancedModel: string };
  openrouter: { configured: boolean; defaultModel: string; models: string[] };
  gemini: { configured: boolean; defaultModel: string };
}

export interface AiSettingsResponse {
  scope: 'SCHOOL' | 'PLATFORM';
  tasks: AiTask[];
  school?: AiScopeSettings;
  platform: AiScopeSettings;
  effective: { tasks: Record<AiTask, AiTaskSetting>; monthlyRequestCap: number | null; monthlyTokenCap: number | null };
  usage?: { requests: number; tokens: number };
  providers: AiProvidersStatus;
}

export interface UsageGroup {
  key: string;
  requests: number;
  failed: number;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  avgLatencyMs: number;
  templateCount: number;
  bnLow: number;
  bnRetried: number;
}

export interface AiUsageResponse {
  scope: 'SCHOOL' | 'PLATFORM';
  months: number;
  since: string;
  totals: { requests: number; failed: number; inputTokens: number; outputTokens: number; costUsd: number; templateCount: number };
  byTask: UsageGroup[];
  byModel: UsageGroup[];
  byMonth: UsageGroup[];
  bySchool: { institutionId: string; name: string; requests: number; tokens: number; costUsd: number }[];
  thisMonth: { requests: number; tokens: number; monthlyRequestCap: number | null; monthlyTokenCap: number | null; period: string } | null;
}

export interface SaveAiSettingsBody {
  tasks: Partial<Record<AiTask, AiTaskSetting>>;
  monthlyRequestCap: number | null;
  monthlyTokenCap: number | null;
}

export function useAiSettings() {
  return useQuery({
    queryKey: ['ai', 'settings'],
    queryFn: async (): Promise<AiSettingsResponse> => (await apiClient.get('/ai/settings')).data.data,
  });
}

export function useSaveAiSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: SaveAiSettingsBody): Promise<AiSettingsResponse> => (await apiClient.put('/ai/settings', body)).data.data,
    onSuccess: (data) => {
      qc.setQueryData(['ai', 'settings'], data);
      qc.invalidateQueries({ queryKey: ['ai', 'usage'] });
    },
  });
}

export function useAiUsage(months: number) {
  return useQuery({
    queryKey: ['ai', 'usage', months],
    queryFn: async (): Promise<AiUsageResponse> => (await apiClient.get('/ai/usage', { params: { months } })).data.data,
  });
}

/** Model ids: letters, digits and . _ : / - (same rule as the backend). */
export const MODEL_ID_RE = /^[A-Za-z0-9._:/-]{0,120}$/;
