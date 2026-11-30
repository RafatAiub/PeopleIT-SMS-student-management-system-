/**
 * Madrasa mode (T15 Part A) — pure state logic for the master switch in
 * Settings → Modules and the setup wizard. No React, no network.
 *
 * Group membership comes from MODULE_REGISTRY (group === 'islamic'), so a
 * future Islamic module joins automatically. "Entitled" keys are the ones the
 * school's plan includes; a SUPER_ADMIN may switch on all of them (the server
 * records a per-school plan override).
 */
import { MODULE_REGISTRY } from './modules';

export type MadrasaStateKind = 'all' | 'some' | 'none' | 'unavailable';

export interface MadrasaModuleLike {
  key: string;
  switchedOn: boolean;
  entitled: boolean;
}

export interface MadrasaState {
  kind: MadrasaStateKind;
  /** Switched-on modules among the ones this user can control. */
  on: number;
  /** Islamic modules this user can control (entitled, or any for a super admin). */
  total: number;
}

/** Every registry key in the Islamic group. */
export const ISLAMIC_KEYS: string[] = MODULE_REGISTRY.filter((m) => m.group === 'islamic').map((m) => m.key);

/** The Islamic modules the user can switch: entitled ones, or all for a super admin. */
export function controllableIslamic<T extends MadrasaModuleLike>(modules: readonly T[], canOverridePlan: boolean): T[] {
  return modules.filter((m) => ISLAMIC_KEYS.includes(m.key) && (m.entitled || canOverridePlan));
}

export function madrasaState(modules: readonly MadrasaModuleLike[], canOverridePlan = false): MadrasaState {
  const list = controllableIslamic(modules, canOverridePlan);
  const on = list.filter((m) => m.switchedOn).length;
  if (list.length === 0) return { kind: 'unavailable', on: 0, total: 0 };
  return { kind: on === list.length ? 'all' : on === 0 ? 'none' : 'some', on, total: list.length };
}

/**
 * The single PUT body for flipping the master switch. ON sets every
 * controllable Islamic key to true; OFF sets every Islamic key that is
 * controllable or currently on to false (data is kept either way).
 */
export function madrasaPayload(modules: readonly MadrasaModuleLike[], next: boolean, canOverridePlan = false): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  if (next) {
    for (const m of controllableIslamic(modules, canOverridePlan)) out[m.key] = true;
  } else {
    for (const m of modules) {
      if (ISLAMIC_KEYS.includes(m.key) && (m.entitled || canOverridePlan || m.switchedOn)) out[m.key] = false;
    }
  }
  return out;
}

/** Master switch position: only fully ON when every controllable module is on. */
export function madrasaChecked(state: MadrasaState): boolean {
  return state.kind === 'all';
}
