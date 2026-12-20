// =============================================================================
// Admit cards + seat plans — pure seat assignment (no DB, no Express).
// Unit-tested in tests/admitcard-logic.test.ts.
//
// Seats are walked room by room in the order given, then row by row, bench by
// bench, seat by seat (row-major). Students are grouped by class (classOrder,
// then classKey) and sorted by roll inside each class.
//
// mixClasses (common Bangladeshi practice against copying): every seat on a
// bench goes to a class not already on that bench, choosing the class with the
// most students left (ties → lower classOrder). When only one class is left
// its students still get seats — a plan that leaves children standing is
// worse — and such benches are counted in sameClassBenches for a warning.
// =============================================================================

export interface SeatRoom {
  id: string;
  name: string;
  rows: number;
  benchesPerRow: number;
  seatsPerBench: number;
}

export interface SeatStudent {
  id: string;
  /** Grouping key: one class + section (rolls repeat across sections). */
  classKey: string;
  /** Mixing key: two students with the same mixKey never share a bench while another is left (default classKey). */
  mixKey?: string;
  classOrder: number;
  roll: string | null;
  name: string;
}

export interface SeatPosition {
  row: number;
  bench: number;
  seat: number;
}

export interface SeatAssignmentResult extends SeatPosition {
  studentId: string;
  roomId: string;
  seatNo: number;
}

export interface AssignResult {
  assignments: SeatAssignmentResult[];
  /** Students that did not fit, in seating order. */
  unseated: string[];
  capacity: number;
  /** Benches where two students of one class had to sit together (mixing only). */
  sameClassBenches: number;
}

export function roomCapacity(r: Pick<SeatRoom, 'rows' | 'benchesPerRow' | 'seatsPerBench'>): number {
  return Math.max(0, r.rows) * Math.max(0, r.benchesPerRow) * Math.max(0, r.seatsPerBench);
}

export function seatLabel(p: SeatPosition): string {
  return `R${p.row}-B${p.bench}-S${p.seat}`;
}

/** 1-based seat number → row / bench / seat (row-major, like assignSeats); null when outside the room. */
export function positionOfSeatNo(r: Pick<SeatRoom, 'rows' | 'benchesPerRow' | 'seatsPerBench'>, seatNo: number): SeatPosition | null {
  if (!Number.isInteger(seatNo) || seatNo < 1 || seatNo > roomCapacity(r)) return null;
  const i = seatNo - 1;
  const perRow = r.benchesPerRow * r.seatsPerBench;
  return { row: Math.floor(i / perRow) + 1, bench: Math.floor((i % perRow) / r.seatsPerBench) + 1, seat: (i % r.seatsPerBench) + 1 };
}

const NUMERIC = /^\d+$/;

/** Numeric rolls numerically, then other rolls as text, then no roll; ties by name. */
export function compareRoll(a: { roll: string | null; name: string }, b: { roll: string | null; name: string }): number {
  const ra = a.roll?.trim() || null;
  const rb = b.roll?.trim() || null;
  const rank = (r: string | null) => (r === null ? 2 : NUMERIC.test(r) ? 0 : 1);
  const d = rank(ra) - rank(rb);
  if (d !== 0) return d;
  if (ra && rb) {
    if (NUMERIC.test(ra)) {
      const n = Number(ra) - Number(rb);
      if (n !== 0) return n;
    } else {
      const c = ra.localeCompare(rb, undefined, { numeric: true });
      if (c !== 0) return c;
    }
  }
  return a.name.localeCompare(b.name);
}

function groupByClass(students: SeatStudent[]): SeatStudent[][] {
  const groups = new Map<string, SeatStudent[]>();
  for (const s of students) groups.set(s.classKey, [...(groups.get(s.classKey) ?? []), s]);
  return [...groups.values()]
    .map((g) => [...g].sort(compareRoll))
    .sort((a, b) => a[0].classOrder - b[0].classOrder || a[0].classKey.localeCompare(b[0].classKey));
}

export function assignSeats(rooms: SeatRoom[], students: SeatStudent[], opts: { mixClasses: boolean }): AssignResult {
  const groups = groupByClass(students);
  const capacity = rooms.reduce((n, r) => n + roomCapacity(r), 0);
  const assignments: SeatAssignmentResult[] = [];
  let sameClassBenches = 0;

  // Queues per class; `next` picks the class for the next seat.
  const queues = groups.map((g) => ({ key: g[0].classKey, mix: g[0].mixKey ?? g[0].classKey, order: g[0].classOrder, items: [...g] }));
  const sequential = queues.flatMap((q) => q.items);
  let seqIdx = 0;
  const remaining = () => (opts.mixClasses ? queues.some((q) => q.items.length > 0) : seqIdx < sequential.length);

  for (const room of rooms) {
    let seatNo = 0;
    for (let row = 1; row <= room.rows; row++) {
      for (let bench = 1; bench <= room.benchesPerRow; bench++) {
        const onBench: string[] = [];
        for (let seat = 1; seat <= room.seatsPerBench; seat++) {
          seatNo++;
          if (!remaining()) continue;
          let student: SeatStudent | undefined;
          if (opts.mixClasses) {
            const open = queues.filter((q) => q.items.length > 0);
            const fresh = open.filter((q) => !onBench.includes(q.mix));
            const pool = fresh.length ? fresh : open;
            pool.sort((a, b) => b.items.length - a.items.length || a.order - b.order || a.key.localeCompare(b.key));
            student = pool[0].items.shift();
          } else {
            student = sequential[seqIdx++];
          }
          if (!student) continue;
          onBench.push(student.mixKey ?? student.classKey);
          assignments.push({ studentId: student.id, roomId: room.id, row, bench, seat, seatNo });
        }
        if (opts.mixClasses && onBench.length > 1 && new Set(onBench).size < onBench.length) sameClassBenches++;
      }
    }
  }

  const unseated = opts.mixClasses ? queues.flatMap((q) => q.items.map((s) => s.id)) : sequential.slice(seqIdx).map((s) => s.id);
  return { assignments, unseated, capacity, sameClassBenches };
}

/** "1-3, 5, 7-8, A1, (no roll) x1" — for the door sheet. */
export function rollRanges(rolls: Array<string | null>): string {
  const nums = [...new Set(rolls.filter((r): r is string => !!r && NUMERIC.test(r.trim())).map((r) => Number(r.trim())))].sort((a, b) => a - b);
  const parts: string[] = [];
  for (let i = 0; i < nums.length; i++) {
    let j = i;
    while (j + 1 < nums.length && nums[j + 1] === nums[j] + 1) j++;
    parts.push(i === j ? `${nums[i]}` : `${nums[i]}-${nums[j]}`);
    i = j;
  }
  const others = rolls.filter((r): r is string => !!r && !NUMERIC.test(r.trim())).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  parts.push(...others);
  const none = rolls.filter((r) => !r || !r.trim()).length;
  if (none) parts.push(`(no roll) x${none}`);
  return parts.join(', ');
}
