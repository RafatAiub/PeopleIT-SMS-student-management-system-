import React from 'react';
import toast from 'react-hot-toast';
import { CalendarClock } from 'lucide-react';
import { Alert, Button, Card, CardHeader, Checkbox, ErrorState, Input, SkeletonText } from '@/components/ui';
import { useT } from '@/i18n';
import { useModuleEnabled } from '@/hooks/useModules';
import { MODULE_KEY, apiErrorMessage, useAppointmentSettings, useSaveAppointmentSettings, type AppointmentSettings } from './appointments.api';

// =============================================================================
// Settings → Appointments (T9). ADMIN only here (the API also allows MANAGEMENT).
// =============================================================================

type Form = Omit<AppointmentSettings, 'timeZone' | 'cancelCutoffHours' | 'bookingWindowDays'> & { cancelCutoffHours: string; bookingWindowDays: string };

const AppointmentsSettingsTab: React.FC = () => {
  const t = useT();
  const on = useModuleEnabled(MODULE_KEY);
  const q = useAppointmentSettings();
  const save = useSaveAppointmentSettings();
  const [f, setF] = React.useState<Form | null>(null);
  React.useEffect(() => {
    if (q.data) setF({ ...q.data, cancelCutoffHours: String(q.data.cancelCutoffHours), bookingWindowDays: String(q.data.bookingWindowDays) });
  }, [q.data]);
  if (!on) return <Alert tone="info">{t('Parent–teacher appointments are switched off. Turn them on in Settings → Modules.')}</Alert>;
  if (q.isError) return <ErrorState title={t('Could not load the settings')} onRetry={() => q.refetch()} />;
  if (q.isLoading || !f) return <Card><SkeletonText lines={6} /></Card>;
  const set = (p: Partial<Form>) => setF((x) => (x ? { ...x, ...p } : x));
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const { cancelCutoffHours, bookingWindowDays, ...flags } = f;
    const { timeZone: _tz, ...rest } = flags as Form & { timeZone?: string };
    void _tz;
    save.mutate(
      { ...rest, cancelCutoffHours: Number(cancelCutoffHours), bookingWindowDays: Number(bookingWindowDays) },
      { onSuccess: () => toast.success(t('Settings saved')), onError: (err) => toast.error(apiErrorMessage(err, t('Could not save the settings'))) },
    );
  };
  return (
    <form onSubmit={submit} className="space-y-6">
      <Card className="space-y-4">
        <CardHeader icon={<CalendarClock className="w-5 h-5" />} title={t('Booking')} description={t('Who can book, and until when they can change a booking.')} />
        <Checkbox label={t('Guardians can book')} checked={f.allowGuardians} onChange={(e) => set({ allowGuardians: e.target.checked })} />
        <Checkbox label={t('Students can book')} description={t('Useful for older students. Off by default.')} checked={f.allowStudents} onChange={(e) => set({ allowStudents: e.target.checked })} />
        <Checkbox label={t('Confirm bookings automatically')} description={t('When off, the teacher accepts or declines each request.')} checked={f.autoConfirm} onChange={(e) => set({ autoConfirm: e.target.checked })} />
        <Checkbox label={t('No meetings on school holidays')} description={t('PTM days are always open.')} checked={f.blockHolidays} onChange={(e) => set({ blockHolidays: e.target.checked })} />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input type="number" min={0} max={168} label={t('Cancel or change up to (hours before)')} value={f.cancelCutoffHours} onChange={(e) => set({ cancelCutoffHours: e.target.value })} />
          <Input type="number" min={1} max={180} label={t('Booking opens (days ahead)')} value={f.bookingWindowDays} onChange={(e) => set({ bookingWindowDays: e.target.value })} />
        </div>
      </Card>
      <Card className="space-y-4">
        <CardHeader title={t('Notifications')} description={t('Confirmations, cancellations and reminders.')} />
        <Checkbox label={t('Send reminders 24 hours and 1 hour before')} checked={f.remindersEnabled} onChange={(e) => set({ remindersEnabled: e.target.checked })} />
        <Checkbox label={t('In-app notifications')} checked={f.notifyInApp} onChange={(e) => set({ notifyInApp: e.target.checked })} />
        <Checkbox label={t('Email')} checked={f.notifyEmail} onChange={(e) => set({ notifyEmail: e.target.checked })} />
        <Checkbox label={t('SMS to guardians')} description={t('Uses your school SMS credits (about 1 credit per message). Staff never get SMS.')} checked={f.notifySms} onChange={(e) => set({ notifySms: e.target.checked })} />
      </Card>
      <div className="flex justify-end">
        <Button type="submit" isLoading={save.isPending}>{t('Save settings')}</Button>
      </div>
    </form>
  );
};

export default AppointmentsSettingsTab;
