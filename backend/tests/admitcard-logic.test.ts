import {
  assignSeats,
  compareRoll,
  positionOfSeatNo,
  roomCapacity,
  rollRanges,
  seatLabel,
  type SeatRoom,
  type SeatStudent,
} from '../src/modules/admit-cards/seatPlan.logic';
import { CARD_LABELS, cardLabel, localDigits } from '../src/modules/admit-cards/admitCard.labels';

// =============================================================================
// Admit cards + seat plans — pure seat assignment (no DB).
// =============================================================================

const room = (id: string, rows: number, benchesPerRow: number, seatsPerBench: number): SeatRoom => ({ id, name: id, rows, benchesPerRow, seatsPerBench });

function students(classKey: string, n: number, classOrder = 0): SeatStudent[] {
  return Array.from({ length: n }, (_, i) => ({ id: `${classKey}-${i + 1}`, classKey, classOrder, roll: String(i + 1), name: `${classKey} ${i + 1}` }));
}

describe('roomCapacity / seatLabel', () => {
  it('multiplies rows x benches x seats', () => {
    expect(roomCapacity(room('A', 5, 4, 2))).toBe(40);
  });
  it('labels a seat as row-bench-seat', () => {
    expect(seatLabel({ row: 2, bench: 3, seat: 1 })).toBe('R2-B3-S1');
  });
});

describe('compareRoll', () => {
  it('orders numeric rolls numerically and puts missing rolls last', () => {
    const list = ['10', null, '2', '1', 'A5'].map((roll, i) => ({ roll, name: `n${i}` }));
    expect(list.sort(compareRoll).map((s) => s.roll)).toEqual(['1', '2', '10', 'A5', null]);
  });
});

describe('assignSeats without mixing', () => {
  it('fills seats in row-major order, class by class, by roll', () => {
    const r = assignSeats([room('A', 1, 2, 2)], [...students('C7', 2, 7), ...students('C6', 2, 6)], { mixClasses: false });
    expect(r.unseated).toEqual([]);
    expect(r.assignments.map((a) => a.studentId)).toEqual(['C6-1', 'C6-2', 'C7-1', 'C7-2']);
    expect(r.assignments.map((a) => a.seatNo)).toEqual([1, 2, 3, 4]);
    expect(r.assignments[3]).toMatchObject({ roomId: 'A', row: 1, bench: 2, seat: 2 });
  });

  it('moves to the next room when one is full', () => {
    const r = assignSeats([room('A', 1, 1, 2), room('B', 1, 1, 2)], students('C6', 3), { mixClasses: false });
    expect(r.assignments.map((a) => a.roomId)).toEqual(['A', 'A', 'B']);
    expect(r.assignments[2].seatNo).toBe(1);
  });

  it('reports students who do not fit (capacity overflow)', () => {
    const r = assignSeats([room('A', 1, 2, 2)], students('C6', 6), { mixClasses: false });
    expect(r.capacity).toBe(4);
    expect(r.assignments).toHaveLength(4);
    expect(r.unseated).toEqual(['C6-5', 'C6-6']);
  });
});

describe('assignSeats mixing two classes per bench', () => {
  it('never puts two students of one class on a bench while two classes remain', () => {
    const r = assignSeats([room('A', 2, 3, 2)], [...students('C6', 6, 6), ...students('C8', 6, 8)], { mixClasses: true });
    expect(r.unseated).toEqual([]);
    const byBench = new Map<string, string[]>();
    for (const a of r.assignments) {
      const k = `${a.roomId}-${a.row}-${a.bench}`;
      byBench.set(k, [...(byBench.get(k) ?? []), a.studentId.split('-')[0]]);
    }
    for (const classes of byBench.values()) expect(new Set(classes).size).toBe(classes.length);
    expect(r.sameClassBenches).toBe(0);
    // Each class still sits in roll order.
    const c6 = r.assignments.filter((a) => a.studentId.startsWith('C6')).map((a) => a.studentId);
    expect(c6).toEqual(students('C6', 6).map((s) => s.id));
  });

  it('still seats everyone when one class runs out, and counts same-class benches', () => {
    const r = assignSeats([room('A', 1, 4, 2)], [...students('C6', 6, 6), ...students('C8', 2, 8)], { mixClasses: true });
    expect(r.unseated).toEqual([]);
    expect(r.assignments).toHaveLength(8);
    expect(r.sameClassBenches).toBe(2);
  });

  it('treats two sections of one class as the same class for mixing (mixKey)', () => {
    const a = students('C6A', 2, 6).map((s) => ({ ...s, mixKey: 'C6' }));
    const b = students('C6B', 2, 6).map((s) => ({ ...s, mixKey: 'C6' }));
    const c = students('C9', 4, 9);
    const r = assignSeats([room('A', 1, 4, 2)], [...a, ...b, ...c], { mixClasses: true });
    expect(r.sameClassBenches).toBe(0);
    for (let bench = 1; bench <= 4; bench++) {
      const pair = r.assignments.filter((x) => x.bench === bench).map((x) => x.studentId.slice(0, 2));
      expect(pair.sort()).toEqual(['C6', 'C9']);
    }
  });

  it('with one class only behaves like no mixing', () => {
    const r = assignSeats([room('A', 1, 2, 2)], students('C6', 4), { mixClasses: true });
    expect(r.assignments.map((a) => a.studentId)).toEqual(['C6-1', 'C6-2', 'C6-3', 'C6-4']);
  });
});

describe('positionOfSeatNo (manual moves)', () => {
  const r = room('A', 3, 2, 2); // 12 seats
  it('turns a 1-based seat number into row / bench / seat (row-major)', () => {
    expect(positionOfSeatNo(r, 1)).toEqual({ row: 1, bench: 1, seat: 1 });
    expect(positionOfSeatNo(r, 2)).toEqual({ row: 1, bench: 1, seat: 2 });
    expect(positionOfSeatNo(r, 3)).toEqual({ row: 1, bench: 2, seat: 1 });
    expect(positionOfSeatNo(r, 5)).toEqual({ row: 2, bench: 1, seat: 1 });
    expect(positionOfSeatNo(r, 12)).toEqual({ row: 3, bench: 2, seat: 2 });
  });
  it('agrees with the seat numbers assignSeats gives', () => {
    const res = assignSeats([r], students('C6', 12), { mixClasses: false });
    for (const a of res.assignments) expect(positionOfSeatNo(r, a.seatNo)).toEqual({ row: a.row, bench: a.bench, seat: a.seat });
  });
  it('returns null for a seat outside the room', () => {
    expect(positionOfSeatNo(r, 0)).toBeNull();
    expect(positionOfSeatNo(r, 13)).toBeNull();
    expect(positionOfSeatNo(r, 1.5)).toBeNull();
  });
});

describe('card labels (English, Bangla or both)', () => {
  it('prints the chosen language', () => {
    expect(cardLabel('name', 'en')).toBe('Name');
    expect(cardLabel('name', 'bn')).toBe('নাম');
    expect(cardLabel('name', 'both')).toBe('Name / নাম');
  });
  it('has a Bangla text for every label', () => {
    for (const k of Object.keys(CARD_LABELS) as (keyof typeof CARD_LABELS)[]) {
      expect(cardLabel(k, 'bn')).toMatch(/[\u0980-\u09FF]/);
      expect(cardLabel(k, 'en')).not.toMatch(/[\u0980-\u09FF]/);
    }
  });
  it('writes Bangla digits in Bangla mode only', () => {
    expect(localDigits('12/07/2026', 'bn')).toBe('১২/০৭/২০২৬');
    expect(localDigits('12', 'en')).toBe('12');
    expect(localDigits('12', 'both')).toBe('12');
  });
});

describe('rollRanges', () => {
  it('compresses consecutive numeric rolls', () => {
    expect(rollRanges(['1', '2', '3', '5', '7', '8', 'A1', null])).toBe('1-3, 5, 7-8, A1, (no roll) x1');
  });
});
