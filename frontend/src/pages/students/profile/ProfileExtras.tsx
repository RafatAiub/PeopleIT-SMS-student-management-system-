import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Edit2 } from 'lucide-react';
import apiClient from '../../../api/client';
import { Button, Card, DescriptionList, Input, Modal, Textarea } from '../../../components/ui';
import { useT } from '../../../i18n';
import { PropertyValuesView } from '../../../components/properties/PropertyValuesView';
import { ActivityTimeline } from '../../../components/properties/ActivityTimeline';
import { useFormProperties } from '../../../components/properties/PropertyFieldsForm';
import { ManagePropertiesLink } from '../../../components/properties/ManagePropertiesLink';

// Overview-tab cards for the Wave C profile extras (health, emergency
// contact, previous schooling) with a staff edit modal (PUT /students/:id),
// plus the T17 custom properties (PropertyValuesView, edited inline through
// PATCH /properties/STUDENT/:id/values) and the record's activity timeline.

export interface StudentExtras {
  id: string;
  previousSchool?: string | null;
  previousClass?: string | null;
  medicalNotes?: string | null;
  allergies?: string | null;
  emergencyContactName?: string | null;
  emergencyContactPhone?: string | null;
  emergencyContactRelation?: string | null;
  customFields?: Record<string, unknown> | null;
}

const SectionTitle: React.FC<{ title: string; action?: React.ReactNode }> = ({ title, action }) => (
  <div className="flex items-center justify-between gap-3 mb-4">
    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{title}</h3>
    {action}
  </div>
);

export const ProfileExtras: React.FC<{ student: StudentExtras; canWrite: boolean; onSaved: () => void }> = ({
  student,
  canWrite,
  onSaved,
}) => {
  const t = useT();
  const { definitions } = useFormProperties('STUDENT');
  const hasProperties = definitions.some((d) => !d.archivedAt);
  const [editOpen, setEditOpen] = useState(false);

  const emergency = [
    student.emergencyContactName,
    student.emergencyContactRelation ? `(${student.emergencyContactRelation})` : null,
  ]
    .filter(Boolean)
    .join(' ');

  const editButton = canWrite ? (
    <Button variant="ghost" size="sm" leftIcon={<Edit2 className="w-4 h-4" />} onClick={() => setEditOpen(true)}>
      {t('Edit')}
    </Button>
  ) : undefined;

  return (
    <>
      <Card className="p-5 sm:p-6">
        <SectionTitle title={t('Health & emergency contact')} action={editButton} />
        <DescriptionList
          columns={3}
          items={[
            { label: t('Medical notes'), value: student.medicalNotes },
            { label: t('Allergies'), value: student.allergies },
            { label: t('Emergency contact'), value: emergency || null },
            { label: t('Emergency phone'), value: student.emergencyContactPhone },
            { label: t('Previous school'), value: student.previousSchool },
            { label: t('Previous class'), value: student.previousClass },
          ]}
        />
      </Card>

      <Card className="p-5 sm:p-6">
        {hasProperties ? (
          <PropertyValuesView
            entity="STUDENT"
            recordId={student.id}
            values={student.customFields ?? {}}
            editable={canWrite}
            onSaved={onSaved}
          />
        ) : (
          <>
            <SectionTitle title={t('Additional details')} action={<ManagePropertiesLink object="STUDENT" />} />
            <p className="text-sm text-slate-500 dark:text-slate-400">{t('No custom fields are configured for this institution.')}</p>
          </>
        )}
      </Card>

      <Card className="p-5 sm:p-6">
        <ActivityTimeline entityType="STUDENT" entityId={student.id} />
      </Card>

      {canWrite && (
        <EditExtrasModal
          isOpen={editOpen}
          onClose={() => setEditOpen(false)}
          student={student}
          onSaved={() => {
            setEditOpen(false);
            onSaved();
          }}
        />
      )}
    </>
  );
};

type ExtrasForm = {
  previousSchool: string;
  previousClass: string;
  medicalNotes: string;
  allergies: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
  emergencyContactRelation: string;
};

const toForm = (s: StudentExtras): ExtrasForm => ({
  previousSchool: s.previousSchool || '',
  previousClass: s.previousClass || '',
  medicalNotes: s.medicalNotes || '',
  allergies: s.allergies || '',
  emergencyContactName: s.emergencyContactName || '',
  emergencyContactPhone: s.emergencyContactPhone || '',
  emergencyContactRelation: s.emergencyContactRelation || '',
});

const EditExtrasModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  student: StudentExtras;
  onSaved: () => void;
}> = ({ isOpen, onClose, student, onSaved }) => {
  const t = useT();
  const [form, setForm] = useState<ExtrasForm>(toForm(student));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setForm(toForm(student));
    setErrors({});
  }, [isOpen, student]);

  const set = (key: keyof ExtrasForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((p) => ({ ...p, [key]: e.target.value }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};
    const phone = form.emergencyContactPhone.trim();
    if (phone && !/^[+]?[\d\s()-]{7,20}$/.test(phone)) nextErrors.emergencyContactPhone = t('Enter a valid phone number');
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    // Empty inputs clear the stored value (null), so staff can remove data.
    const nullable = (v: string) => (v.trim() ? v.trim() : null);
    setSubmitting(true);
    try {
      await apiClient.put(`/students/${student.id}`, {
        previousSchool: nullable(form.previousSchool),
        previousClass: nullable(form.previousClass),
        medicalNotes: nullable(form.medicalNotes),
        allergies: nullable(form.allergies),
        emergencyContactName: nullable(form.emergencyContactName),
        emergencyContactPhone: nullable(form.emergencyContactPhone),
        emergencyContactRelation: nullable(form.emergencyContactRelation),
      });
      toast.success(t('Profile updated'));
      onSaved();
    } catch (err: any) {
      const serverErrors: { field?: string; message?: string }[] = Array.isArray(err.response?.data?.errors)
        ? err.response.data.errors
        : [];
      toast.error(serverErrors[0]?.message || err.response?.data?.message || t('Failed to update student'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={t('Edit additional details')}
      size="lg"
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose} disabled={submitting}>
            {t('Cancel')}
          </Button>
          <Button type="submit" form="student-extras-form" isLoading={submitting}>
            {t('Save')}
          </Button>
        </>
      }
    >
      <form id="student-extras-form" onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Textarea label={t('Medical notes')} rows={2} maxLength={2000} value={form.medicalNotes} onChange={set('medicalNotes')} />
          <Textarea label={t('Allergies')} rows={2} maxLength={500} value={form.allergies} onChange={set('allergies')} />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Input label={t('Emergency contact name')} maxLength={150} value={form.emergencyContactName} onChange={set('emergencyContactName')} />
          <Input
            label={t('Emergency contact phone')}
            maxLength={20}
            value={form.emergencyContactPhone}
            onChange={set('emergencyContactPhone')}
            error={errors.emergencyContactPhone}
          />
          <Input label={t('Relation')} maxLength={50} value={form.emergencyContactRelation} onChange={set('emergencyContactRelation')} />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input label={t('Previous school')} maxLength={200} value={form.previousSchool} onChange={set('previousSchool')} />
          <Input label={t('Previous class')} maxLength={100} value={form.previousClass} onChange={set('previousClass')} />
        </div>
      </form>
    </Modal>
  );
};
