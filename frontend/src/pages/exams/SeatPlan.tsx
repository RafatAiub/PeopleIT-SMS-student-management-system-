import React, { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { useNavigate } from 'react-router-dom';
import { DoorOpen, LayoutGrid, Pencil, Trash2 } from 'lucide-react';
import { Alert, Badge, Button, Card, CardHeader, Checkbox, EmptyState, Input, PageHeader, Select, SkeletonRows } from '@/components/ui';
import { useT } from '@/i18n';
import { useModuleState } from '@/hooks/useModules';
import { useAuthStore } from '@/store/authStore';
import { type Exam, examsApi } from '@/api/exams.api';
import {
  MODULE_KEY,
  apiError,
  seatPlanPdf,
  useDeletePlan,
  useDeleteRoom,
  useGeneratePlan,
  useRooms,
  useSaveRoom,
  useMoveSeat,
  useSeatPlan,
  type ExamRoom,
  type PlanRoom,
  type PlanSeat,
  type RoomPayload,
} from './admitCards.api';

const EMPTY_ROOM: RoomPayload = { name: '', building: '', rows: 5, benchesPerRow: 3, seatsPerBench: 2 };

/** The seat a teacher picked to move (click a student, then click the seat to move them to). */
interface Picked {
  studentId: string;
  name: string;
}

/** Rows of benches, each bench a box with its seats (roll + class). Admins click two seats to move or swap. */
const RoomGrid: React.FC<{ room: PlanRoom; picked: Picked | null; onSeat?: (room: PlanRoom, seatNo: number, seat?: PlanSeat) => void }> = ({ room, picked, onSeat }) => {
  const t = useT();
  const bySeat = new Map(room.seats.map((s) => [`${s.row}-${s.bench}-${s.seat}`, s]));
  return (
    <div className="overflow-x-auto">
      <div className="inline-flex flex-col gap-2 min-w-full">
        {Array.from({ length: room.rows }, (_, r) => (
          <div key={r} className="flex items-center gap-2">
            <span className="w-8 text-xs text-slate-500 tabular-nums">{t('R{n}', { n: r + 1 })}</span>
            {Array.from({ length: room.benchesPerRow }, (_, b) => (
              <div key={b} className="flex rounded-md border border-slate-200 dark:border-white/10 divide-x divide-slate-200 dark:divide-white/10">
                {Array.from({ length: room.seatsPerBench }, (_, s) => {
                  const seat = bySeat.get(`${r + 1}-${b + 1}-${s + 1}`);
                  const seatNo = r * room.benchesPerRow * room.seatsPerBench + b * room.seatsPerBench + s + 1;
                  const isPicked = !!seat && picked?.studentId === seat.student.id;
                  const body = seat ? (
                    <>
                      <p className="text-xs font-semibold text-slate-900 dark:text-white tabular-nums">{seat.student.roll ?? '—'}</p>
                      <p className="text-[11px] text-slate-500 truncate">{[seat.student.className, seat.student.sectionName].filter(Boolean).join(' ')}</p>
                    </>
                  ) : (
                    <p className="text-xs text-slate-300 py-1.5">·</p>
                  );
                  const title = seat ? `${seat.student.name} (${seat.label})` : t('Empty seat');
                  const cls = `w-20 px-1.5 py-1 text-center ${isPicked ? 'bg-slate-900 [&_p]:!text-white dark:bg-white dark:[&_p]:!text-slate-900' : ''}`;
                  // Nothing picked: only filled seats are clickable. Something picked: any seat is a target.
                  const clickable = !!onSeat && (!!seat || !!picked);
                  return clickable ? (
                    <button key={s} type="button" className={`${cls} hover:bg-slate-100 dark:hover:bg-white/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-slate-900`} title={title} aria-pressed={isPicked} onClick={() => onSeat!(room, seatNo, seat)}>
                      {body}
                    </button>
                  ) : (
                    <div key={s} className={cls} title={title}>
                      {body}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
};

/** Exam > Seat plan — rooms, auto-assignment (optionally two classes per bench), printable lists and door sheets. */
const SeatPlan: React.FC = () => {
  const t = useT();
  const navigate = useNavigate();
  const mod = useModuleState(MODULE_KEY);
  const role = useAuthStore((s) => s.user?.role);
  const canWrite = role === 'ADMIN' || role === 'SUPER_ADMIN';

  const [exams, setExams] = useState<Exam[]>([]);
  const [examId, setExamId] = useState('');
  const [form, setForm] = useState<RoomPayload & { id?: string }>(EMPTY_ROOM);
  const [useRoomIds, setUseRoomIds] = useState<Set<string> | null>(null);
  const [mix, setMix] = useState(true);
  const [printing, setPrinting] = useState<string | null>(null);
  const [picked, setPicked] = useState<Picked | null>(null);

  useEffect(() => {
    examsApi.list().then(setExams).catch(() => toast.error(t('Could not load exams')));
  }, [t]);

  const rooms = useRooms();
  const saveRoom = useSaveRoom();
  const deleteRoom = useDeleteRoom();
  const plan = useSeatPlan(examId);
  const generate = useGeneratePlan(examId);
  const deletePlan = useDeletePlan(examId);
  const moveSeat = useMoveSeat(examId);

  useEffect(() => setPicked(null), [examId]);

  const onSeat = (room: PlanRoom, seatNo: number, seat?: PlanSeat) => {
    if (moveSeat.isPending) return;
    if (!picked) {
      if (seat) setPicked({ studentId: seat.student.id, name: seat.student.name });
      return;
    }
    if (seat?.student.id === picked.studentId) return setPicked(null);
    moveSeat.mutate(
      { studentId: picked.studentId, roomId: room.id, seatNo },
      {
        onSuccess: () => {
          toast.success(seat ? t('{a} and {b} swapped seats', { a: picked.name, b: seat.student.name }) : t('{name} moved to {room}, seat {n}', { name: picked.name, room: room.name, n: seatNo }));
          setPicked(null);
        },
        onError: async (err) => toast.error(await apiError(err, t('Could not change the seat'))),
      },
    );
  };

  const activeRooms = useMemo(() => (rooms.data ?? []).filter((r) => r.isActive), [rooms.data]);
  const chosenRooms = useRoomIds ?? new Set(activeRooms.map((r) => r.id));
  const chosenCapacity = activeRooms.filter((r) => chosenRooms.has(r.id)).reduce((n, r) => n + r.capacity, 0);

  const submitRoom = (e: React.FormEvent) => {
    e.preventDefault();
    saveRoom.mutate(
      { ...form, building: form.building?.trim() || null },
      {
        onSuccess: () => {
          toast.success(form.id ? t('Room saved') : t('Room added'));
          setForm(EMPTY_ROOM);
        },
        onError: async (err) => toast.error(await apiError(err, t('Could not save the room'))),
      },
    );
  };

  const removeRoom = (r: ExamRoom) => {
    if (!window.confirm(t('Delete room {name}?', { name: r.name }))) return;
    deleteRoom.mutate(r.id, {
      onSuccess: () => toast.success(t('Room deleted')),
      onError: async (err) => toast.error(await apiError(err, t('Could not delete the room'))),
    });
  };

  const runGenerate = () => {
    const ordered = activeRooms.filter((r) => chosenRooms.has(r.id)).map((r) => r.id);
    if (!ordered.length) return toast.error(t('Choose at least one room'));
    generate.mutate(
      { roomIds: ordered, mixClasses: mix },
      {
        onSuccess: (data) => {
          toast.success(t('Seat plan ready: {n} students seated', { n: data.total }));
          if (data.sameClassBenches) toast(t('{n} benches have two students of the same class (not enough other classes left).', { n: data.sameClassBenches }));
        },
        onError: async (err) => toast.error(await apiError(err, t('Could not make the seat plan'))),
      },
    );
  };

  const print = async (type: 'list' | 'door', roomId?: string) => {
    setPrinting(`${type}${roomId ?? ''}`);
    try {
      await seatPlanPdf(examId, type, roomId);
    } catch (err) {
      toast.error(await apiError(err, t('Could not make the PDF')));
    } finally {
      setPrinting(null);
    }
  };

  if (!mod.isLoading && !mod.enabled) {
    return (
      <div>
        <PageHeader title={t('Seat plan')} />
        <Alert tone="info">{t('Admit cards and seat plans are switched off. Turn them on in Settings → Modules.')}</Alert>
      </div>
    );
  }

  const set = (patch: Partial<RoomPayload>) => setForm((f) => ({ ...f, ...patch }));
  const num = (v: string) => Math.max(1, Number(v) || 1);
  const data = plan.data;
  // Rooms not in the saved plan yet (a student can still be moved into one).
  const emptyRooms = activeRooms.filter((r) => !data?.rooms.some((x) => x.id === r.id));

  return (
    <div>
      <PageHeader
        title={t('Seat plan')}
        description={t('Set up exam rooms, seat students by class and roll, and print room lists and door sheets.')}
        actions={
          <Button variant="secondary" size="sm" onClick={() => navigate('/exams/admit-cards')}>
            {t('Admit cards')}
          </Button>
        }
      />

      <div className="grid gap-5 lg:grid-cols-5 mb-5">
        <Card className="lg:col-span-3">
          <CardHeader icon={<DoorOpen className="w-5 h-5" />} title={t('Exam rooms')} description={t('Seats per room = rows × benches per row × seats per bench.')} />
          {rooms.isLoading ? (
            <SkeletonRows rows={3} />
          ) : (rooms.data ?? []).length === 0 ? (
            <EmptyState compact title={t('No rooms yet')} description={canWrite ? t('Add your first exam room.') : t('Ask an administrator to add exam rooms.')} />
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-white/5">
              {(rooms.data ?? []).map((r) => (
                <li key={r.id} className="flex items-center gap-3 py-2.5">
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-slate-900 dark:text-white">
                      {r.name}
                      {r.building && <span className="text-slate-500 font-normal"> · {r.building}</span>}
                    </p>
                    <p className="text-xs text-slate-500 tabular-nums">
                      {t('{rows} rows × {benches} benches × {seats} seats', { rows: r.rows, benches: r.benchesPerRow, seats: r.seatsPerBench })}
                    </p>
                  </div>
                  <Badge variant="neutral">{t('{n} seats', { n: r.capacity })}</Badge>
                  {canWrite && (
                    <>
                      <Button variant="ghost" size="icon-sm" aria-label={t('Edit')} onClick={() => setForm({ id: r.id, name: r.name, building: r.building ?? '', rows: r.rows, benchesPerRow: r.benchesPerRow, seatsPerBench: r.seatsPerBench })}>
                        <Pencil className="w-4 h-4" />
                      </Button>
                      <Button variant="ghost" size="icon-sm" aria-label={t('Delete')} onClick={() => removeRoom(r)}>
                        <Trash2 className="w-4 h-4 text-red-600" />
                      </Button>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>

        {canWrite && (
          <Card className="lg:col-span-2">
            <CardHeader title={form.id ? t('Edit room') : t('Add a room')} />
            <form onSubmit={submitRoom} className="grid grid-cols-2 gap-3">
              <Input label={t('Room name')} required value={form.name} onChange={(e) => set({ name: e.target.value })} placeholder={t('e.g. Room 101')} containerClassName="col-span-2 sm:col-span-1" />
              <Input label={t('Building (optional)')} value={form.building ?? ''} onChange={(e) => set({ building: e.target.value })} containerClassName="col-span-2 sm:col-span-1" />
              <Input label={t('Rows')} type="number" min={1} max={50} value={form.rows} onChange={(e) => set({ rows: num(e.target.value) })} />
              <Input label={t('Benches per row')} type="number" min={1} max={20} value={form.benchesPerRow} onChange={(e) => set({ benchesPerRow: num(e.target.value) })} />
              <Input label={t('Seats per bench')} type="number" min={1} max={6} value={form.seatsPerBench} onChange={(e) => set({ seatsPerBench: num(e.target.value) })} />
              <div className="flex items-end text-sm text-slate-600 dark:text-slate-400 tabular-nums">
                {t('{n} seats', { n: form.rows * form.benchesPerRow * form.seatsPerBench })}
              </div>
              <div className="col-span-2 flex gap-2">
                <Button type="submit" isLoading={saveRoom.isPending}>{form.id ? t('Save room') : t('Add room')}</Button>
                {form.id && (
                  <Button type="button" variant="ghost" onClick={() => setForm(EMPTY_ROOM)}>
                    {t('Cancel')}
                  </Button>
                )}
              </div>
            </form>
          </Card>
        )}
      </div>

      <Card className="mb-5">
        <CardHeader icon={<LayoutGrid className="w-5 h-5" />} title={t('Seat students')} description={t('Students are seated class by class in roll order, room by room.')} />
        <div className="grid gap-4 sm:grid-cols-3">
          <Select label={t('Exam')} value={examId} onChange={(e) => setExamId(e.target.value)} placeholder={t('Select exam')} options={exams.map((x) => ({ value: x.id, label: x.name }))} />
          {canWrite && (
            <div className="sm:col-span-2">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">{t('Rooms to use')}</p>
              <div className="flex flex-wrap gap-x-4 gap-y-2">
                {activeRooms.map((r) => (
                  <Checkbox
                    key={r.id}
                    label={`${r.name} (${r.capacity})`}
                    checked={chosenRooms.has(r.id)}
                    onChange={() => {
                      const next = new Set(chosenRooms);
                      if (next.has(r.id)) next.delete(r.id);
                      else next.add(r.id);
                      setUseRoomIds(next);
                    }}
                  />
                ))}
              </div>
              <p className="text-xs text-slate-500 mt-1.5 tabular-nums">{t('{n} seats chosen', { n: chosenCapacity })}</p>
            </div>
          )}
        </div>
        {canWrite && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <Checkbox
              label={t('Mix two classes on each bench')}
              description={t('Students of different classes sit side by side, so neighbours do not share a question paper.')}
              checked={mix}
              onChange={(e) => setMix(e.target.checked)}
            />
            <Button variant="brand" disabled={!examId || activeRooms.length === 0} isLoading={generate.isPending} onClick={runGenerate}>
              {data?.plan ? t('Generate again') : t('Generate seat plan')}
            </Button>
          </div>
        )}
      </Card>

      {examId && plan.isLoading && <SkeletonRows rows={4} />}
      {examId && data && !data.plan && !plan.isLoading && (
        <Card>
          <EmptyState title={t('No seat plan for this exam yet')} description={canWrite ? t('Choose rooms and generate the plan above.') : t('Ask an administrator to generate it.')} />
        </Card>
      )}
      {data?.plan && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {t('{n} students in {rooms} rooms', { n: data.total, rooms: data.rooms.length })}
              {data.plan.mixClasses && ` · ${t('Two classes per bench')}`}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" isLoading={printing === 'list'} onClick={() => print('list')}>{t('Print room lists')}</Button>
              <Button variant="secondary" isLoading={printing === 'door'} onClick={() => print('door')}>{t('Print door sheets')}</Button>
              {canWrite && (
                <Button
                  variant="danger-soft"
                  leftIcon={<Trash2 className="w-4 h-4" />}
                  isLoading={deletePlan.isPending}
                  onClick={() => window.confirm(t('Delete this seat plan?')) && deletePlan.mutate(undefined, { onSuccess: () => toast.success(t('Seat plan deleted')) })}
                >
                  {t('Delete plan')}
                </Button>
              )}
            </div>
          </div>
          {canWrite && (
            <Alert tone="info" className="mb-3">
              {picked
                ? <>{t('Now click the seat to move {name} to. Clicking a filled seat swaps the two students.', { name: picked.name })}{' '}
                    <button type="button" className="underline font-medium" onClick={() => setPicked(null)}>{t('Cancel')}</button></>
                : t('To change a seat, click a student, then click the seat to move them to.')}
            </Alert>
          )}
          {picked && canWrite && emptyRooms.length > 0 && (
            <Card className="mb-3">
              <p className="text-sm text-slate-600 dark:text-slate-400 mb-2">{t('Rooms with no students yet')}</p>
              <div className="flex flex-wrap gap-2">
                {emptyRooms.map((r) => (
                  <Button key={r.id} size="sm" variant="secondary" isLoading={moveSeat.isPending} onClick={() => onSeat({ ...r, seats: [], summary: [] }, 1)}>
                    {t('Move to {room}', { room: r.name })}
                  </Button>
                ))}
              </div>
            </Card>
          )}
          <div className="space-y-4">
            {data.rooms.map((room) => (
              <Card key={room.id}>
                <CardHeader
                  title={room.building ? `${room.name} · ${room.building}` : room.name}
                  description={t('{n} of {cap} seats used', { n: room.seats.length, cap: room.capacity })}
                  actions={
                    <div className="flex gap-1">
                      <Button size="sm" variant="ghost" isLoading={printing === `list${room.id}`} onClick={() => print('list', room.id)}>{t('List')}</Button>
                      <Button size="sm" variant="ghost" isLoading={printing === `door${room.id}`} onClick={() => print('door', room.id)}>{t('Door sheet')}</Button>
                    </div>
                  }
                />
                <ul className="mb-4 space-y-1 text-sm">
                  {room.summary.map((s, i) => (
                    <li key={i} className="flex flex-wrap gap-x-2">
                      <span className="font-medium text-slate-900 dark:text-white">{[s.className, s.sectionName].filter(Boolean).join(' - ')}</span>
                      <span className="text-slate-500">{t('Roll')} {s.rolls}</span>
                      <span className="text-slate-500 tabular-nums">({s.count})</span>
                    </li>
                  ))}
                </ul>
                <RoomGrid room={room} picked={picked} onSeat={canWrite ? onSeat : undefined} />
              </Card>
            ))}
          </div>
        </>
      )}
    </div>
  );
};

export default SeatPlan;
