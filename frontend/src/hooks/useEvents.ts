import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { eventApi, type EventFilters, type EventInput, type RsvpAnswer } from '@/api/event.api';
import toast from 'react-hot-toast';
import { showUndoToast } from '@/components/common/undoToast';
import { translate } from '@/i18n';

export const EVENTS_KEY = 'events';
const SESSION_YEARS_KEY = 'session-years'; // event counts shown on the Session Year page

function errorMessage(error: any, fallback: string) {
  return error.response?.data?.message || fallback;
}

export function useEvents(filters: EventFilters) {
  return useQuery({
    queryKey: [EVENTS_KEY, filters],
    queryFn: () => eventApi.list(filters),
  });
}

export function useUpcomingEvents(limit = 5) {
  return useQuery({
    queryKey: [EVENTS_KEY, 'upcoming', limit],
    queryFn: () => eventApi.upcoming(limit),
  });
}

export function useCreateEvent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (dto: EventInput & { notify?: boolean }) => eventApi.create(dto),
    onSuccess: (event) => {
      qc.invalidateQueries({ queryKey: [EVENTS_KEY] });
      qc.invalidateQueries({ queryKey: [SESSION_YEARS_KEY] });
      toast.success(`Event "${event.title}" created.`);
    },
    onError: (error: any) => {
      toast.error(errorMessage(error, 'Failed to create event.'));
    },
  });
}

export function useUpdateEvent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: EventInput }) => eventApi.update(id, data),
    onSuccess: (event) => {
      qc.invalidateQueries({ queryKey: [EVENTS_KEY] });
      qc.invalidateQueries({ queryKey: [SESSION_YEARS_KEY] });
      toast.success(`Event "${event.title}" updated.`);
    },
    onError: (error: any) => {
      toast.error(errorMessage(error, 'Failed to update event.'));
    },
  });
}

export function useDeleteEvent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => eventApi.remove(id),
    onSuccess: (res) => {
      const refresh = () => {
        qc.invalidateQueries({ queryKey: [EVENTS_KEY] });
        qc.invalidateQueries({ queryKey: [SESSION_YEARS_KEY] });
      };
      refresh();
      showUndoToast(translate('Event moved to trash'), res, refresh);
    },
    onError: (error: any) => {
      toast.error(errorMessage(error, 'Failed to delete event.'));
    },
  });
}

// ── event-rsvp ──────────────────────────────────────────────────────────────

export function useAnswerRsvp() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, answer, adults, children }: { id: string; answer: RsvpAnswer; adults: number; children: number }) =>
      eventApi.answer(id, { answer, adults, children }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [EVENTS_KEY] });
      toast.success(translate('Your answer is saved.'));
    },
    onError: (error: any) => {
      toast.error(errorMessage(error, translate('Could not save your answer.')));
    },
  });
}

export function useVolunteerSignup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, slotId, join }: { id: string; slotId: string; join: boolean }) =>
      join ? eventApi.signUp(id, slotId) : eventApi.cancelSignUp(id, slotId),
    onSuccess: (_res, vars) => {
      qc.invalidateQueries({ queryKey: [EVENTS_KEY] });
      toast.success(translate(vars.join ? 'You are signed up. Thank you!' : 'Your sign-up is cancelled.'));
    },
    onError: (error: any) => {
      toast.error(errorMessage(error, translate('Could not update your sign-up.')));
    },
  });
}

export function useEventRsvps(id: string | null) {
  return useQuery({
    queryKey: [EVENTS_KEY, 'rsvps', id],
    queryFn: () => eventApi.rsvps(id as string),
    enabled: !!id,
  });
}

export function useRsvpReminder() {
  return useMutation({
    mutationFn: (id: string) => eventApi.remind(id),
    onSuccess: (res) => {
      toast.success(
        res.sent === 0
          ? translate('Everyone has already answered.')
          : translate('Reminder sent to {count} people.', { count: res.sent }),
      );
    },
    onError: (error: any) => {
      toast.error(errorMessage(error, translate('Could not send the reminder.')));
    },
  });
}
