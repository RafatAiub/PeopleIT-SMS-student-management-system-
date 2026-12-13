import React from 'react';
import toast from 'react-hot-toast';
import { Archive, ArchiveRestore, Pencil, Plus, Trash2, Users } from 'lucide-react';
import { Badge, Button, Card, Checkbox, ErrorState, Input, Modal, Select, Skeleton } from '@/components/ui';
import { EmptyState } from '@/components/common/EmptyState';
import { formatNumber, useLocale, useT } from '@/i18n';
import { useCan } from '@/hooks/usePermissions';
import {
  apiMessage, useAddStudents, useClassOptions, useDeleteHalaqa, useHalaqaStudents, useHalaqas, usePatchEnrollment, useSaveHalaqa, useSectionOptions,
  useStudentsForPicker, useTeacherOptions, type Direction, type EnrollmentStatus, type Halaqa, type RosterRow, type TajweedLevel,
} from '../hifz.api';
import { todayKey } from '../hifz.logic';

// =============================================================================
// Hifz -> Halaqas: create / edit / archive, assign a teacher, add or move
// students (picker with class + section filter).
// =============================================================================

const HalaqaForm: React.FC<{ halaqa: Halaqa | null; open: boolean; onClose: () => void }> = ({ halaqa, open, onClose }) => {
  const t = useT();
  const save = useSaveHalaqa();
  const teachers = useTeacherOptions(open);
  const [name, setName] = React.useState('');
  const [nameBn, setNameBn] = React.useState('');
  const [teacherId, setTeacherId] = React.useState('');
  const [note, setNote] = React.useState('');
  React.useEffect(() => {
    if (!open) return;
    setName(halaqa?.name ?? '');
    setNameBn(halaqa?.nameBn ?? '');
    setTeacherId(halaqa?.teacherId ?? '');
    setNote(halaqa?.scheduleNote ?? '');
  }, [open, halaqa]);
  const submit = () => {
    if (!name.trim()) return;
    save.mutate(
      {
        id: halaqa?.id,
        body: { name: name.trim(), nameBn: nameBn.trim() || undefined, teacherId: teacherId || null, scheduleNote: note.trim() || undefined },
      },
      {
        onSuccess: () => {
          toast.success(t('Saved'));
          onClose();
        },
        onError: (e) => toast.error(apiMessage(e, t('Could not save. Please try again.'))),
      },
    );
  };
  return (
    <Modal
      isOpen={open}
      onClose={onClose}
      title={halaqa ? t('Edit halaqa') : t('New halaqa')}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>{t('Cancel')}</Button>
          <Button onClick={submit} isLoading={save.isPending} disabled={!name.trim()}>{t('Save')}</Button>
        </div>
      }
    >
      <div className="space-y-3">
        <Input label={t('Name')} required value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
        <Input label={t('Name (Bangla)')} value={nameBn} onChange={(e) => setNameBn(e.target.value)} maxLength={80} />
        <Select
          label={t('Teacher')}
          value={teacherId}
          onChange={(e) => setTeacherId(e.target.value)}
          placeholder={t('No teacher yet')}
          options={(teachers.data ?? []).map((x) => ({ value: x.id, label: x.name }))}
        />
        <Input label={t('Schedule note')} value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} helperText={t('For example: Sat-Thu, after Fajr')} />
      </div>
    </Modal>
  );
};

const AddStudentsPanel: React.FC<{ halaqaId: string; enrolledIds: Set<string>; onDone: () => void }> = ({ halaqaId, enrolledIds, onDone }) => {
  const t = useT();
  const add = useAddStudents();
  const classes = useClassOptions();
  const [classId, setClassId] = React.useState('');
  const [sectionId, setSectionId] = React.useState('');
  const [search, setSearch] = React.useState('');
  const sections = useSectionOptions(classId || undefined);
  const students = useStudentsForPicker(classId || undefined, sectionId || undefined, search);
  const [picked, setPicked] = React.useState<Set<string>>(new Set());
  const [startDate, setStartDate] = React.useState(() => todayKey());
  const [direction, setDirection] = React.useState<Direction>('BACKWARD');
  const available = (students.data ?? []).filter((s) => !enrolledIds.has(s.id));
  const toggle = (id: string) => setPicked((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const submit = () =>
    add.mutate(
      { halaqaId, studentIds: [...picked], startDate, direction },
      {
        onSuccess: () => {
          toast.success(t('{n} added', { n: formatNumber(picked.size) }));
          setPicked(new Set());
          onDone();
        },
        onError: (e) => toast.error(apiMessage(e, t('Could not add students.'))),
      },
    );
  return (
    <div className="space-y-3 rounded-xl border border-slate-200 dark:border-white/8 p-3">
      <h4 className="text-sm font-bold text-slate-900 dark:text-white">{t('Add students')}</h4>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <Select label={t('Class')} value={classId} onChange={(e) => { setClassId(e.target.value); setSectionId(''); }} placeholder={t('All classes')} options={(classes.data ?? []).map((c) => ({ value: c.id, label: c.name }))} />
        <Select label={t('Section')} value={sectionId} onChange={(e) => setSectionId(e.target.value)} placeholder={t('All sections')} disabled={!classId} options={(sections.data ?? []).map((c) => ({ value: c.id, label: c.name }))} />
        <Input label={t('Search')} value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('Name or roll no.')} />
      </div>
      <div className="max-h-56 overflow-y-auto rounded-lg border border-slate-100 dark:border-white/6 divide-y divide-slate-100 dark:divide-white/6">
        {!classId && search.trim().length < 2 ? (
          <p className="p-3 text-sm text-slate-500">{t('Choose a class or type at least 2 letters to find students.')}</p>
        ) : students.isLoading ? (
          <div className="p-3"><Skeleton className="h-4 w-1/2" /></div>
        ) : available.length === 0 ? (
          <p className="p-3 text-sm text-slate-500">{t('No students to add here.')}</p>
        ) : (
          available.map((s) => (
            <div key={s.id} className="px-3 py-2">
              <Checkbox label={`${s.firstName} ${s.lastName}${s.rollNumber ? ` (${s.rollNumber})` : ''}`} checked={picked.has(s.id)} onChange={() => toggle(s.id)} />
            </div>
          ))
        )}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <Input label={t('Start date')} type="date" value={startDate} onChange={(e) => e.target.value && setStartDate(e.target.value)} />
        <Select
          label={t('Direction')}
          value={direction}
          onChange={(e) => setDirection(e.target.value as Direction)}
          options={[{ value: 'BACKWARD', label: t('Backward (from Para 30)') }, { value: 'FORWARD', label: t('Forward (from Para 1)') }]}
        />
      </div>
      <div className="flex justify-end">
        <Button onClick={submit} isLoading={add.isPending} disabled={picked.size === 0} leftIcon={<Plus className="w-4 h-4" />}>
          {t('Add {n} students', { n: formatNumber(picked.size) })}
        </Button>
      </div>
    </div>
  );
};

/** Track D: level at admission (paras already memorised, Nazera, Tajweed). */
const EntryLevelEditor: React.FC<{ row: RosterRow; canEdit: boolean }> = ({ row, canEdit }) => {
  const t = useT();
  const patch = usePatchEnrollment();
  const [paras, setParas] = React.useState(row.entryParas != null ? String(row.entryParas) : '');
  const [nazera, setNazera] = React.useState(!!row.nazeraCompleted);
  const [tajweed, setTajweed] = React.useState<string>(row.tajweedLevel ?? '');
  const [err, setErr] = React.useState('');
  const save = () => {
    const p = paras.trim();
    if (p && (!/^\d+$/.test(p) || Number(p) > 30)) {
      setErr(t('Enter a whole number from 0 to 30'));
      return;
    }
    setErr('');
    patch.mutate(
      { id: row.id, body: { entryParas: p ? Number(p) : null, nazeraCompleted: nazera, tajweedLevel: (tajweed || null) as TajweedLevel | null } },
      {
        onSuccess: () => toast.success(t('Saved')),
        onError: (e) => toast.error(apiMessage(e, t('Could not save. Please try again.'))),
      },
    );
  };
  return (
    <div className="w-full grid grid-cols-1 sm:grid-cols-4 gap-3 items-end pt-2">
      <Input label={t('Paras memorised at admission')} type="number" min={0} max={30} disabled={!canEdit} value={paras} onChange={(e) => setParas(e.target.value)} error={err} />
      <Select
        label={t('Tajweed level')}
        disabled={!canEdit}
        value={tajweed}
        onChange={(e) => setTajweed(e.target.value)}
        placeholder={t('Not set')}
        options={[
          { value: 'BASIC', label: t('Basic') },
          { value: 'INTERMEDIATE', label: t('Intermediate') },
          { value: 'ADVANCED', label: t('Advanced') },
        ]}
      />
      <Checkbox label={t('Nazera completed')} disabled={!canEdit} checked={nazera} onChange={(e) => setNazera(e.target.checked)} />
      {canEdit && <Button size="sm" variant="primary" isLoading={patch.isPending} onClick={save}>{t('Save level')}</Button>}
    </div>
  );
};

const RosterRowItem: React.FC<{ row: RosterRow; halaqas: Halaqa[]; canEdit: boolean }> = ({ row, halaqas, canEdit }) => {
  const t = useT();
  const patch = usePatchEnrollment();
  const [showLevel, setShowLevel] = React.useState(false);
  const run = (body: { status?: EnrollmentStatus; halaqaId?: string }) =>
    patch.mutate({ id: row.id, body }, {
      onSuccess: () => toast.success(t('Saved')),
      onError: (e) => toast.error(apiMessage(e, t('Could not save. Please try again.'))),
    });
  return (
    <li className="py-2 flex flex-wrap items-center gap-2 justify-between">
      <span className="min-w-0">
        <span className="font-medium text-slate-900 dark:text-white">{row.student.name}</span>
        {row.status !== 'ACTIVE' && <Badge variant="neutral" className="ml-2">{t(row.status === 'PAUSED' ? 'Paused' : row.status === 'COMPLETED' ? 'Completed' : 'Left')}</Badge>}
      </span>
      <span className="flex flex-wrap items-center gap-2">
        <Button size="xs" variant="ghost" onClick={() => setShowLevel((v) => !v)} aria-expanded={showLevel}>{t('Admission level')}</Button>
      </span>
      {canEdit && (
        <span className="flex flex-wrap items-center gap-2">
          <Select
            aria-label={t('Move to another halaqa')}
            value=""
            onChange={(e) => e.target.value && run({ halaqaId: e.target.value })}
            placeholder={t('Move to...')}
            className="!py-1 text-sm"
            options={halaqas.filter((h) => h.id !== row.halaqaId && h.active).map((h) => ({ value: h.id, label: h.name }))}
          />
          {row.status === 'ACTIVE' ? (
            <>
              <Button size="xs" variant="secondary" onClick={() => run({ status: 'PAUSED' })}>{t('Pause')}</Button>
              <Button size="xs" variant="secondary" onClick={() => run({ status: 'COMPLETED' })}>{t('Complete')}</Button>
              <Button size="xs" variant="danger-soft" onClick={() => run({ status: 'LEFT' })}>{t('Left')}</Button>
            </>
          ) : (
            <Button size="xs" variant="secondary" onClick={() => run({ status: 'ACTIVE' })}>{t('Reactivate')}</Button>
          )}
        </span>
      )}
      {showLevel && <EntryLevelEditor row={row} canEdit={canEdit} />}
    </li>
  );
};

const StudentsModal: React.FC<{ halaqa: Halaqa | null; halaqas: Halaqa[]; onClose: () => void; canCreate: boolean; canEdit: boolean }> = ({ halaqa, halaqas, onClose, canCreate, canEdit }) => {
  const t = useT();
  const roster = useHalaqaStudents(halaqa?.id);
  const enrolled = React.useMemo(() => new Set((roster.data ?? []).map((r) => r.studentId)), [roster.data]);
  return (
    <Modal isOpen={!!halaqa} onClose={onClose} size="xl" title={halaqa ? `${halaqa.name} - ${t('Students')}` : ''}>
      {halaqa && (
        <div className="space-y-4">
          {roster.isLoading ? (
            <Skeleton className="h-16 rounded-xl" />
          ) : roster.isError ? (
            <ErrorState title={t('Could not load students')} onRetry={() => roster.refetch()} />
          ) : (roster.data ?? []).length === 0 ? (
            <p className="text-sm text-slate-500">{t('No students in this halaqa yet.')}</p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-white/6">
              {roster.data!.map((r) => <RosterRowItem key={r.id} row={r} halaqas={halaqas} canEdit={canEdit} />)}
            </ul>
          )}
          {canCreate && <AddStudentsPanel halaqaId={halaqa.id} enrolledIds={enrolled} onDone={() => roster.refetch()} />}
        </div>
      )}
    </Modal>
  );
};

const HalaqasTab: React.FC = () => {
  const t = useT();
  const { lang } = useLocale();
  const canCreate = useCan('hifz', 'create');
  const canEdit = useCan('hifz', 'edit');
  const canDelete = useCan('hifz', 'delete');
  const q = useHalaqas();
  const save = useSaveHalaqa();
  const del = useDeleteHalaqa();
  const [form, setForm] = React.useState<{ open: boolean; halaqa: Halaqa | null }>({ open: false, halaqa: null });
  const [managing, setManaging] = React.useState<Halaqa | null>(null);
  const [confirmDelete, setConfirmDelete] = React.useState<string | null>(null);

  const setActive = (h: Halaqa, active: boolean) =>
    save.mutate({ id: h.id, body: { name: h.name, active } }, {
      onSuccess: () => toast.success(active ? t('Halaqa restored') : t('Halaqa archived')),
      onError: (e) => toast.error(apiMessage(e, t('Could not save. Please try again.'))),
    });
  const remove = (id: string) =>
    del.mutate(id, {
      onSuccess: () => { toast.success(t('Deleted')); setConfirmDelete(null); },
      onError: (e) => { setConfirmDelete(null); toast.error(apiMessage(e, t('This halaqa has lessons recorded. Archive it instead.'))); },
    });

  if (q.isLoading) return <Skeleton className="h-40 rounded-2xl" />;
  if (q.isError) return <ErrorState title={t('Could not load halaqas')} onRetry={() => q.refetch()} />;
  const list = q.data ?? [];

  return (
    <div className="space-y-4">
      {canCreate && (
        <div className="flex justify-end">
          <Button leftIcon={<Plus className="w-4 h-4" />} onClick={() => setForm({ open: true, halaqa: null })}>{t('New halaqa')}</Button>
        </div>
      )}
      {list.length === 0 ? (
        <EmptyState
          title={t('No halaqas yet')}
          description={t('A halaqa is a Hifz group led by one teacher. Create one, then add its students.')}
          action={canCreate ? <Button onClick={() => setForm({ open: true, halaqa: null })}>{t('New halaqa')}</Button> : undefined}
        />
      ) : (
        <ul className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {list.map((h) => (
            <li key={h.id}>
              <Card className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="font-bold text-slate-900 dark:text-white truncate">{lang === 'bn' && h.nameBn ? h.nameBn : h.name}</h3>
                    <p className="text-sm text-slate-600 dark:text-slate-300">{h.teacher?.name ?? t('No teacher yet')}</p>
                    {h.scheduleNote && <p className="text-xs text-slate-500 dark:text-slate-400">{h.scheduleNote}</p>}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {!h.active && <Badge variant="neutral">{t('Archived')}</Badge>}
                    <Badge variant="info">{t('{n} students', { n: formatNumber(h.studentCount) })}</Badge>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="secondary" leftIcon={<Users className="w-4 h-4" />} onClick={() => setManaging(h)}>{t('Students')}</Button>
                  {canEdit && <Button size="sm" variant="secondary" leftIcon={<Pencil className="w-4 h-4" />} onClick={() => setForm({ open: true, halaqa: h })}>{t('Edit')}</Button>}
                  {canEdit && (
                    <Button size="sm" variant="ghost" leftIcon={h.active ? <Archive className="w-4 h-4" /> : <ArchiveRestore className="w-4 h-4" />} onClick={() => setActive(h, !h.active)}>
                      {h.active ? t('Archive') : t('Restore')}
                    </Button>
                  )}
                  {canDelete && (
                    confirmDelete === h.id ? (
                      <span role="alertdialog" aria-label={t('Delete this halaqa?')} className="flex items-center gap-2 text-sm">
                        <span>{t('Delete this halaqa?')}</span>
                        <Button size="xs" variant="danger" isLoading={del.isPending} onClick={() => remove(h.id)}>{t('Delete')}</Button>
                        <Button size="xs" variant="secondary" onClick={() => setConfirmDelete(null)}>{t('Cancel')}</Button>
                      </span>
                    ) : (
                      <Button size="sm" variant="danger-soft" leftIcon={<Trash2 className="w-4 h-4" />} onClick={() => setConfirmDelete(h.id)}>{t('Delete')}</Button>
                    )
                  )}
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
      <HalaqaForm open={form.open} halaqa={form.halaqa} onClose={() => setForm({ open: false, halaqa: null })} />
      <StudentsModal halaqa={managing} halaqas={list} onClose={() => setManaging(null)} canCreate={canCreate} canEdit={canEdit} />
    </div>
  );
};

export default HalaqasTab;
