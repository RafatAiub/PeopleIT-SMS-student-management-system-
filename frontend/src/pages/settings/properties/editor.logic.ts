// Settings → Properties: editor form state ↔ API payload (pure, no React).
import {
  NO_DEFAULT_TYPES,
  NUMERIC_TYPES,
  OPTION_TYPES,
  UNIQUE_TYPES,
  KEY_PATTERN,
  keyFromLabel,
  type PropertyDefinition,
  type PropertyOption,
  type PropertyType,
  type Visibility,
} from '@/lib/properties';

export interface OptionRow {
  value: string;
  label: string;
  labelBn: string;
  /** Saved options keep their value (stored records point at it). */
  saved: boolean;
}

export interface EditorState {
  type: PropertyType;
  label: string;
  labelBn: string;
  key: string;
  keyTouched: boolean;
  groupId: string;
  description: string;
  placeholder: string;
  helpText: string;
  required: boolean;
  isUnique: boolean;
  options: OptionRow[];
  min: string;
  max: string;
  minLength: string;
  maxLength: string;
  pattern: string;
  decimals: string;
  currency: string;
  defaultValue: string;
  defaultMulti: string[];
  visibility: Visibility;
  viewRoles: string[];
  editRoles: string[];
  branchIds: string[];
  showOnCreate: boolean;
  showOnEdit: boolean;
  showInTable: boolean;
  target: string;
  format: string;
  expression: string;
  maxFiles: string;
}

const str = (v: unknown) => (v === null || v === undefined ? '' : String(v));

export function emptyState(groupId = ''): EditorState {
  return {
    type: 'text',
    label: '',
    labelBn: '',
    key: '',
    keyTouched: false,
    groupId,
    description: '',
    placeholder: '',
    helpText: '',
    required: false,
    isUnique: false,
    options: [],
    min: '',
    max: '',
    minLength: '',
    maxLength: '',
    pattern: '',
    decimals: '',
    currency: 'BDT',
    defaultValue: '',
    defaultMulti: [],
    visibility: 'ALL_STAFF',
    viewRoles: [],
    editRoles: [],
    branchIds: [],
    showOnCreate: true,
    showOnEdit: true,
    showInTable: false,
    target: 'STUDENT',
    format: '{0000}',
    expression: '',
    maxFiles: '',
  };
}

export function stateFromDefinition(d: PropertyDefinition): EditorState {
  const v = d.validation ?? {};
  const c = d.config ?? {};
  return {
    ...emptyState(d.groupId ?? ''),
    type: d.type,
    label: d.label,
    labelBn: d.labelBn ?? '',
    key: d.key,
    keyTouched: true,
    description: d.description ?? '',
    placeholder: d.placeholder ?? '',
    helpText: d.helpText ?? '',
    required: d.required,
    isUnique: d.isUnique,
    options: (d.options ?? []).map((o) => ({ value: o.value, label: o.label, labelBn: o.labelBn ?? '', saved: true })),
    min: str(v.min),
    max: str(v.max),
    minLength: str(v.minLength),
    maxLength: str(v.maxLength),
    pattern: str(v.pattern),
    decimals: str(v.decimals),
    currency: str(v.currency) || 'BDT',
    defaultValue: Array.isArray(d.defaultValue) ? '' : str(d.defaultValue),
    defaultMulti: Array.isArray(d.defaultValue) ? d.defaultValue.map(String) : [],
    visibility: d.visibility ?? 'ALL_STAFF',
    viewRoles: d.viewRoles ?? [],
    editRoles: d.editRoles ?? [],
    branchIds: d.branchIds ?? [],
    showOnCreate: d.showOnCreate,
    showOnEdit: d.showOnEdit,
    showInTable: d.showInTable,
    target: c.target ?? 'STUDENT',
    format: c.format ?? '{0000}',
    expression: c.expression ?? '',
    maxFiles: str(c.maxFiles),
  };
}

export function effectiveKey(s: EditorState): string {
  return s.keyTouched ? s.key.trim() : keyFromLabel(s.label);
}

const numOrNull = (s: string): number | null => {
  if (s.trim() === '') return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
};

const TEXT_TYPES: PropertyType[] = ['text', 'textarea'];

/** Which validation inputs apply to a type. */
export function validationFields(type: PropertyType) {
  return {
    minMax: NUMERIC_TYPES.includes(type) || type === 'date' || type === 'multiselect',
    length: TEXT_TYPES.includes(type),
    pattern: type === 'text',
    decimals: type === 'number' || type === 'currency' || type === 'percent' || type === 'formula',
    currency: type === 'currency',
  };
}

/** Client checks before save. Keys of EditorState → message (English; translated by the caller). */
export function checkEditor(s: EditorState, isEdit: boolean): Record<string, string> {
  const e: Record<string, string> = {};
  if (!s.label.trim()) e.label = 'Label is required';
  if (!isEdit && !KEY_PATTERN.test(effectiveKey(s))) e.key = 'Lowercase letters, digits and underscores only, starting with a letter (max 40)';
  if (OPTION_TYPES.includes(s.type)) {
    const rows = s.options.filter((o) => o.label.trim());
    if (!rows.length) e.options = 'Add at least one option';
    const values = rows.map((o) => (o.value.trim() || o.label.trim()));
    if (new Set(values).size !== values.length) e.options = 'Two options have the same value';
  }
  if (s.type === 'formula' && !s.expression.trim()) e.expression = 'Write the formula';
  const f = validationFields(s.type);
  if (f.minMax && s.type !== 'date') {
    if (s.min && numOrNull(s.min) === null) e.min = 'Enter a number';
    if (s.max && numOrNull(s.max) === null) e.max = 'Enter a number';
  }
  return e;
}

export function optionsPayload(rows: OptionRow[]): PropertyOption[] {
  return rows
    .filter((o) => o.label.trim())
    .map((o) => ({ value: o.value.trim() || o.label.trim(), label: o.label.trim(), labelBn: o.labelBn.trim() || null }));
}

/** API payload for create (with entity/key) or update. */
export function toPropertyPayload(s: EditorState, entity: string, isEdit: boolean): Record<string, unknown> {
  const f = validationFields(s.type);
  const validation: Record<string, unknown> = {};
  if (f.minMax) {
    if (s.type === 'date') {
      if (s.min) validation.min = s.min;
      if (s.max) validation.max = s.max;
    } else {
      if (numOrNull(s.min) !== null) validation.min = numOrNull(s.min);
      if (numOrNull(s.max) !== null) validation.max = numOrNull(s.max);
    }
  }
  if (f.length) {
    if (numOrNull(s.minLength) !== null) validation.minLength = numOrNull(s.minLength);
    if (numOrNull(s.maxLength) !== null) validation.maxLength = numOrNull(s.maxLength);
  }
  if (f.pattern && s.pattern.trim()) validation.pattern = s.pattern.trim();
  if (f.decimals && numOrNull(s.decimals) !== null) validation.decimals = numOrNull(s.decimals);
  if (f.currency && s.currency.trim()) validation.currency = s.currency.trim().toUpperCase();

  const config: Record<string, unknown> = {};
  if (OPTION_TYPES.includes(s.type)) config.options = optionsPayload(s.options);
  if (s.type === 'record') config.target = s.target;
  if (s.type === 'autoId') config.format = s.format.trim() || '{0000}';
  if (s.type === 'formula') config.expression = s.expression.trim();
  if (s.type === 'file' && numOrNull(s.maxFiles) !== null) config.maxFiles = numOrNull(s.maxFiles);

  let defaultValue: unknown = null;
  if (!NO_DEFAULT_TYPES.includes(s.type)) {
    if (s.type === 'multiselect') defaultValue = s.defaultMulti.length ? s.defaultMulti : null;
    else if (s.type === 'boolean') defaultValue = s.defaultValue === 'true' ? true : s.defaultValue === 'false' ? false : null;
    else if (NUMERIC_TYPES.includes(s.type)) defaultValue = numOrNull(s.defaultValue);
    else defaultValue = s.defaultValue.trim() || null;
  }

  const readOnly = s.type === 'autoId' || s.type === 'formula';
  const viewRoles = s.visibility === 'ADMIN_ONLY' ? [] : s.visibility === 'ALL_STAFF' ? s.viewRoles.filter((r) => r === 'STUDENT' || r === 'GUARDIAN') : s.viewRoles;
  const editRoles = s.visibility === 'ADMIN_ONLY' || readOnly ? [] : s.editRoles.filter((r) => r !== 'STUDENT' && r !== 'GUARDIAN');

  const payload: Record<string, unknown> = {
    label: s.label.trim(),
    labelBn: s.labelBn.trim() || null,
    type: s.type,
    groupId: s.groupId || null,
    description: s.description.trim() || null,
    placeholder: s.placeholder.trim() || null,
    helpText: s.helpText.trim() || null,
    required: readOnly ? false : s.required,
    isUnique: UNIQUE_TYPES.includes(s.type) ? s.isUnique : false,
    visibility: s.visibility,
    viewRoles,
    editRoles,
    branchIds: s.branchIds,
    showOnCreate: s.showOnCreate,
    showOnEdit: s.showOnEdit,
    showInTable: s.showInTable,
    validation: Object.keys(validation).length ? validation : null,
    config: Object.keys(config).length ? config : null,
  };
  if (isEdit) payload.defaultValue = defaultValue;
  else {
    payload.entity = entity;
    payload.key = effectiveKey(s);
    if (defaultValue !== null) payload.defaultValue = defaultValue;
  }
  return payload;
}

/** Moves item at index by delta (−1 up, +1 down); returns a new array. */
export function move<T>(list: T[], index: number, delta: number): T[] {
  const to = index + delta;
  if (to < 0 || to >= list.length) return list;
  const next = [...list];
  const [it] = next.splice(index, 1);
  next.splice(to, 0, it);
  return next;
}

/** Moves `id` to sit before `beforeId` (or to the end when beforeId is null). */
export function moveBefore(ids: string[], id: string, beforeId: string | null): string[] {
  const rest = ids.filter((x) => x !== id);
  if (beforeId === null) return [...rest, id];
  const i = rest.indexOf(beforeId);
  if (i < 0) return [...rest, id];
  rest.splice(i, 0, id);
  return rest;
}

/** Server error list ({ field, message }[]) or message, as plain lines. */
export function serverErrors(error: unknown): string[] {
  const data = (error as { response?: { data?: { message?: string; errors?: { field?: string; message?: string }[] } } })?.response?.data;
  if (Array.isArray(data?.errors) && data!.errors!.length) return data!.errors!.map((e) => e.message ?? '').filter(Boolean);
  return data?.message ? [data.message] : [];
}
