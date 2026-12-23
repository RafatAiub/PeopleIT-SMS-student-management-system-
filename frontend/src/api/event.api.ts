import apiClient from './client';

export type EventType = 'SINGLE' | 'MULTIPLE';
export type EventCategory =
  | 'ACADEMIC'
  | 'SPORTS'
  | 'CULTURAL'
  | 'CELEBRATION'
  | 'EXAM'
  | 'MEETING'
  | 'TRIP'
  | 'COMPETITION'
  | 'OTHER';
export type EventAudience = 'STUDENTS' | 'GUARDIANS' | 'TEACHERS' | 'STAFF';
export type EventWhen = 'upcoming' | 'past' | 'all';
export type RsvpAnswer = 'GOING' | 'MAYBE' | 'NOT_GOING';

// event-rsvp: what the viewer sees on each event.
export interface EventRsvpInfo {
  mine: { answer: RsvpAnswer; adults: number; children: number } | null;
  goingHeadcount: number;
  full: boolean;
  closed: boolean;
}

export interface VolunteerSlot {
  id: string;
  title: string;
  needed: number;
  filled: number;
  mine: boolean;
}

export interface VolunteerSlotInput {
  id?: string;
  title: string;
  needed: number;
}

export interface RsvpRow {
  userId: string;
  name: string;
  role: string;
  phone: string | null;
  studentCode: string | null;
  answer: RsvpAnswer;
  adults: number;
  children: number;
  updatedAt: string;
}

export interface RsvpList {
  event: { id: string; title: string; rsvpEnabled: boolean; rsvpDeadline: string | null; capacity: number | null };
  summary: {
    going: number;
    maybe: number;
    notGoing: number;
    noAnswer: number;
    adults: number;
    children: number;
    headcount: number;
    families: number;
    capacity: number | null;
  };
  rows: RsvpRow[];
  slots: { id: string; title: string; needed: number; filled: number; volunteers: { userId: string; name: string; phone: string | null }[] }[];
}

export interface SchoolEvent {
  id: string;
  institutionId: string;
  academicYearId: string;
  academicYear: { id: string; label: string };
  title: string;
  description: string | null;
  category: EventCategory;
  type: EventType;
  startDate: string;
  endDate: string;
  startTime: string | null; // "HH:MM"
  endTime: string | null;
  venue: string | null;
  audience: EventAudience[];
  imageUrl: string | null; // data: URL
  createdAt: string;
  updatedAt: string;
  // event-rsvp
  rsvpEnabled: boolean;
  rsvpDeadline: string | null;
  capacity: number | null;
  rsvp?: EventRsvpInfo;
  volunteerSlots?: VolunteerSlot[];
}

export interface EventInput {
  title: string;
  description?: string | null;
  academicYearId: string;
  category: EventCategory;
  type: EventType;
  startDate: string;
  endDate?: string;
  startTime?: string | null;
  endTime?: string | null;
  venue?: string | null;
  audience: EventAudience[];
  imageUrl?: string | null;
  rsvpEnabled?: boolean;
  rsvpDeadline?: string | null; // ISO date-time
  capacity?: number | null;
  volunteerSlots?: VolunteerSlotInput[];
}

export interface EventFilters {
  academicYearId?: string;
  category?: EventCategory;
  when?: EventWhen;
}

export interface EventList {
  // The session year the list is for (the default one when none was asked for)
  sessionYear: { id: string; label: string; startDate: string; endDate: string } | null;
  events: SchoolEvent[];
}

export const eventApi = {
  list: async (filters: EventFilters = {}): Promise<EventList> => {
    const { data } = await apiClient.get('/events', { params: filters });
    return data.data;
  },

  upcoming: async (limit = 5): Promise<SchoolEvent[]> => {
    const { data } = await apiClient.get('/events/upcoming', { params: { limit } });
    return data.data;
  },

  create: async (dto: EventInput & { notify?: boolean }): Promise<SchoolEvent> => {
    const { data } = await apiClient.post('/events', dto);
    return data.data;
  },

  update: async (id: string, dto: EventInput): Promise<SchoolEvent> => {
    const { data } = await apiClient.put(`/events/${id}`, dto);
    return data.data;
  },

  // ── event-rsvp ──
  answer: async (id: string, dto: { answer: RsvpAnswer; adults: number; children: number }) => {
    const { data } = await apiClient.put(`/events/${id}/rsvp`, dto);
    return data.data as { answer: RsvpAnswer; adults: number; children: number };
  },

  signUp: async (id: string, slotId: string) => {
    const { data } = await apiClient.post(`/events/${id}/slots/${slotId}/signup`, {});
    return data.data;
  },

  cancelSignUp: async (id: string, slotId: string) => {
    const { data } = await apiClient.delete(`/events/${id}/slots/${slotId}/signup`);
    return data.data;
  },

  rsvps: async (id: string): Promise<RsvpList> => {
    const { data } = await apiClient.get(`/events/${id}/rsvps`);
    return data.data;
  },

  downloadRsvpCsv: async (id: string): Promise<void> => {
    const res = await apiClient.get(`/events/${id}/rsvps.csv`, { responseType: 'blob' });
    const disposition = String(res.headers['content-disposition'] ?? '');
    const name = /filename="([^"]+)"/.exec(disposition)?.[1] ?? 'event-rsvps.csv';
    const href = URL.createObjectURL(res.data as Blob);
    const a = document.createElement('a');
    a.href = href;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(href), 10_000);
  },

  remind: async (id: string): Promise<{ sent: number }> => {
    const { data } = await apiClient.post(`/events/${id}/rsvp-reminder`, {});
    return data.data;
  },

  /** T5: moves the event to the trash; the response carries the trash entry (for Undo). */
  remove: async (id: string): Promise<unknown> => {
    const { data } = await apiClient.delete(`/events/${id}`);
    return data;
  },
};
