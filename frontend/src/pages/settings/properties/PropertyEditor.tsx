import React, { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { ArrowDown, ArrowUp, Plus, Settings2, Trash2 } from 'lucide-react';
import { Alert, Button, Checkbox, Drawer, Input, Select, Textarea } from '@/components/ui';
import { useT, useLocaleStore } from '@/i18n';
import { useBranches } from '@/components/saas/saas.api';
import {
  NO_DEFAULT_TYPES,
  NUMERIC_TYPES,
  OBJECTS,
  OPTION_TYPES,
  PROPERTY_ROLES,
  PROPERTY_TYPES,
  TYPE_META,
  UNIQUE_TYPES,
  allowedTypeChanges,
  checkFormula,
  previewAutoId,
  previewFormula,
  type PropertyDefinition,
  type PropertyGroup,
  type PropertyType,
  type Visibility,
} from '@/lib/properties';
import { useCreateProperty, useUpdateProperty } from '@/lib/properties.api';
import { cn } from '@/lib/cn';
import { TypeIcon } from './TypeIcon';
import {
  checkEditor,
  effectiveKey,
  emptyState,
  move,
  serverErrors,
  stateFromDefinition,
  toPropertyPayload,
  validationFields,
  type EditorState,
} from './editor.logic';

// Create / edit one property (Settings → Properties side panel).

const ROLE_LABELS: Record<string, string> = {
  TEACHER: 'Teacher',
  ACCOUNTANT: 'Accountant',
  LIBRARIAN: 'Librarian',
  TRANSPORT_OFFICER: 'Transport officer',
  MANAGEMENT: 'Management',
  STUDENT: 'Student',
  GUARDIAN: 'Guardian',
};

const Section: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <fieldset className="space-y-3 border-t border-slate-100 dark:border-white/6 pt-4 first:border-0 first:pt-0">
    <legend className="text-sm font-semibold text-slate-900 dark:text-slate-50 mb-2">{title}</legend>
    {children}
  </fieldset>
);

export const PropertyEditor: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  entity: string;
  /** null = create. */
  property: PropertyDefinition | null;
  groups: PropertyGroup[];
  definitions: PropertyDefinition[];
  defaultGroupId?: string;
  onManageGroups: () => void;
  readOnly?: boolean;
}> = ({ isOpen, onClose, entity, property, groups, definitions, defaultGroupId, onManageGroups, readOnly }) => {
  const t = useT();
  const lang = useLocaleStore((s) => s.lang);
  const isEdit = !!property;
  const create = useCreateProperty();
  const update = useUpdateProperty();
  const branches = useBranches({ status: 'active', enabled: isOpen });
  const [s, setS] = useState<EditorState>(emptyState());
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [server, setServer] = useState<string[]>([]);

  useEffect(() => {
    if (!isOpen) return;
    setS(property ? stateFromDefinition(property) : emptyState(defaultGroupId ?? ''));
    setErrors({});
    setServer([]);
  }, [isOpen, property, defaultGroupId]);

  const set = <K extends keyof EditorState>(k: K, v: EditorState[K]) => setS((prev) => ({ ...prev, [k]: v }));
  const toggleIn = (k: 'viewRoles' | 'editRoles' | 'branchIds' | 'defaultMulti', v: string, on: boolean) =>
    setS((prev) => ({ ...prev, [k]: on ? [...new Set([...prev[k], v])] : prev[k].filter((x) => x !== v) }));

  const allowedTypes = useMemo(
    () => (property ? allowedTypeChanges(property.type, property.usage) : [...PROPERTY_TYPES]),
    [property],
  );
  const numericKeys = useMemo(
    () => definitions.filter((d) => !d.archivedAt && NUMERIC_TYPES.includes(d.type) && d.key !== property?.key).map((d) => d.key),
    [definitions, property],
  );
  const formulaError = s.type === 'formula' && s.expression.trim() ? checkFormula(s.expression, numericKeys) : null;
  const vf = validationFields(s.type);
  const isOptions = OPTION_TYPES.includes(s.type);
  const readOnlyType = s.type === 'autoId' || s.type === 'formula';
  const busy = create.isPending || update.isPending;

  const submit = async () => {
    const e = checkEditor(s, isEdit);
    if (formulaError) e.expression = formulaError;
    setErrors(e);
    setServer([]);
    if (Object.keys(e).length) return;
    const payload = toPropertyPayload(s, entity, isEdit);
    try {
      if (property) await update.mutateAsync({ id: property.id, data: payload });
      else await create.mutateAsync(payload as never);
      onClose();
    } catch (err) {
      const lines = serverErrors(err);
      setServer(lines.length ? lines : [t('Could not save. Try again.')]);
      toast.error(lines[0] ?? t('Could not save. Try again.'));
    }
  };

  const err = (k: string) => (errors[k] ? t(errors[k]) : undefined);

  const footer = (
    <>
      <Button variant="secondary" onClick={onClose} disabled={busy}>
        {readOnly ? t('Close') : t('Cancel')}
      </Button>
      {!readOnly && (
        <Button onClick={submit} isLoading={busy}>
          {isEdit ? t('Save changes') : t('Create property')}
        </Button>
      )}
    </>
  );

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      width="lg"
      title={isEdit ? t('Edit property') : t('Create property')}
      description={isEdit ? `${property!.label} · ${property!.key}` : t('Choose a type, then fill in the details.')}
      footer={footer}
    >
      <fieldset disabled={readOnly || busy} className="space-y-6 min-w-0">
        {server.length > 0 && (
          <Alert tone="danger">
            <ul className="list-disc pl-4 space-y-0.5">
              {server.map((m, i) => (
                <li key={i}>{m}</li>
              ))}
            </ul>
          </Alert>
        )}

        <Section title={t('Field type')}>
          {isEdit && property!.usage > 0 && allowedTypes.length < PROPERTY_TYPES.length && (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t('{n} records have a value, so only types that keep those values valid can be chosen.', { n: property!.usage })}
            </p>
          )}
          <div role="radiogroup" aria-label={t('Field type')} className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {PROPERTY_TYPES.map((type) => {
              const meta = TYPE_META[type];
              const allowed = allowedTypes.includes(type);
              const selected = s.type === type;
              return (
                <button
                  key={type}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  disabled={!allowed || (isEdit && property!.isSystem && type !== property!.type)}
                  onClick={() => set('type', type as PropertyType)}
                  className={cn(
                    'flex items-start gap-2.5 rounded-lg border p-2.5 text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500',
                    selected
                      ? 'border-primary-600 bg-primary-50 dark:bg-primary-500/10'
                      : 'border-slate-200 hover:border-slate-300 dark:border-white/10 dark:hover:border-white/20',
                    !allowed && 'opacity-40 cursor-not-allowed',
                  )}
                >
                  <span className={cn('mt-0.5', selected ? 'text-primary-700 dark:text-primary-300' : 'text-slate-500')}>
                    <TypeIcon type={type} />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-slate-900 dark:text-slate-50">{t(meta.label)}</span>
                    <span className="block text-xs text-slate-500 dark:text-slate-400 leading-snug">{t(meta.hint)}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </Section>

        <Section title={t('Details')}>
          <Input
            label={t('Label')}
            required
            value={s.label}
            maxLength={100}
            error={err('label')}
            onChange={(e) => set('label', e.target.value)}
          />
          <Input label={t('Label in Bangla')} lang="bn" value={s.labelBn} maxLength={100} onChange={(e) => set('labelBn', e.target.value)} />
          <Input
            label={t('Internal key')}
            value={isEdit ? s.key : effectiveKey(s)}
            disabled={isEdit}
            maxLength={40}
            error={err('key')}
            helperText={isEdit ? t("The key can't change after creation: saved values are stored under it.") : t('Made from the label. Lowercase letters, digits and underscores.')}
            onChange={(e) => setS((prev) => ({ ...prev, key: e.target.value, keyTouched: true }))}
            className="font-mono"
          />
          <div className="flex items-end gap-2">
            <Select
              label={t('Group')}
              value={s.groupId}
              onChange={(e) => set('groupId', e.target.value)}
              containerClassName="flex-1"
              options={[
                { value: '', label: t('No group') },
                ...groups.map((g) => ({ value: g.id, label: lang === 'bn' && g.nameBn ? g.nameBn : g.name })),
              ]}
            />
            <Button variant="secondary" leftIcon={<Settings2 className="w-4 h-4" />} onClick={onManageGroups}>
              {t('Manage groups')}
            </Button>
          </div>
          <Textarea label={t('Description')} rows={2} maxLength={500} value={s.description} helperText={t('Shown to admins in this list only.')} onChange={(e) => set('description', e.target.value)} />
          {!readOnlyType && (
            <Input label={t('Placeholder')} maxLength={150} value={s.placeholder} onChange={(e) => set('placeholder', e.target.value)} />
          )}
          <Input label={t('Help text')} maxLength={500} value={s.helpText} helperText={t('Shown under the field in forms.')} onChange={(e) => set('helpText', e.target.value)} />
        </Section>

        {isOptions && (
          <Section title={t('Options')}>
            {errors.options && <p className="text-sm text-red-600">{t(errors.options)}</p>}
            <ol className="space-y-2">
              {s.options.map((o, i) => (
                <li key={i} className="rounded-lg border border-slate-200 dark:border-white/10 p-2 space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <Input
                      label={t('Option {n}', { n: i + 1 })}
                      value={o.label}
                      maxLength={100}
                      onChange={(e) => set('options', s.options.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))}
                    />
                    <Input
                      label={t('In Bangla')}
                      lang="bn"
                      value={o.labelBn}
                      maxLength={100}
                      onChange={(e) => set('options', s.options.map((x, j) => (j === i ? { ...x, labelBn: e.target.value } : x)))}
                    />
                  </div>
                  <div className="flex items-end gap-2">
                    <Input
                      label={t('Stored value')}
                      value={o.value}
                      placeholder={o.label || t('Same as the label')}
                      disabled={o.saved}
                      helperText={o.saved ? t('Saved options keep their value.') : undefined}
                      maxLength={100}
                      containerClassName="flex-1"
                      className="font-mono text-xs"
                      onChange={(e) => set('options', s.options.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))}
                    />
                    <Button variant="ghost" size="icon-sm" className="pointer-coarse:h-11 pointer-coarse:w-11" aria-label={t('Move up')} disabled={i === 0} onClick={() => set('options', move(s.options, i, -1))}>
                      <ArrowUp className="w-4 h-4" />
                    </Button>
                    <Button variant="ghost" size="icon-sm" className="pointer-coarse:h-11 pointer-coarse:w-11" aria-label={t('Move down')} disabled={i === s.options.length - 1} onClick={() => set('options', move(s.options, i, 1))}>
                      <ArrowDown className="w-4 h-4" />
                    </Button>
                    <Button variant="ghost" size="icon-sm" className="pointer-coarse:h-11 pointer-coarse:w-11" aria-label={t('Remove option')} onClick={() => set('options', s.options.filter((_, j) => j !== i))}>
                      <Trash2 className="w-4 h-4 text-red-600" />
                    </Button>
                  </div>
                </li>
              ))}
            </ol>
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Plus className="w-4 h-4" />}
              onClick={() => set('options', [...s.options, { value: '', label: '', labelBn: '', saved: false }])}
              disabled={s.options.length >= 200}
            >
              {t('Add option')}
            </Button>
          </Section>
        )}

        {s.type === 'record' && (
          <Section title={t('Linked object')}>
            <Select
              label={t('Links to')}
              value={s.target}
              onChange={(e) => set('target', e.target.value)}
              options={OBJECTS.map((o) => ({ value: o.key, label: lang === 'bn' ? o.labelBn : t(o.label) }))}
            />
          </Section>
        )}

        {s.type === 'autoId' && (
          <Section title={t('ID format')}>
            <Input
              label={t('Format')}
              value={s.format}
              maxLength={40}
              className="font-mono"
              helperText={t('Use {YYYY}, {YY}, {MM}, {DD} for the date and {0000} for the number (one zero per digit).')}
              onChange={(e) => set('format', e.target.value)}
            />
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {t('Next IDs look like')}: <span className="font-mono font-medium">{previewAutoId(s.format, 1)}</span>,{' '}
              <span className="font-mono font-medium">{previewAutoId(s.format, 2)}</span>
            </p>
            <p className="text-xs text-slate-500">{t('IDs are given when a record is created and never change. They are always unique.')}</p>
          </Section>
        )}

        {s.type === 'formula' && (
          <Section title={t('Formula')}>
            <Input
              label={t('Expression')}
              value={s.expression}
              maxLength={500}
              className="font-mono"
              error={err('expression') ?? (formulaError ? t(formulaError) : undefined)}
              helperText={t('Use + - * / and brackets with number, money or percent property keys, e.g. (tuition + transport) * 12')}
              onChange={(e) => set('expression', e.target.value)}
            />
            {numericKeys.length ? (
              <div>
                <p className="text-xs text-slate-500 mb-1">{t('Number properties you can use (tap to insert):')}</p>
                <div className="flex flex-wrap gap-1.5">
                  {numericKeys.map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => set('expression', `${s.expression}${s.expression && !s.expression.endsWith(' ') ? ' ' : ''}${k}`)}
                      className="rounded-md border border-slate-200 dark:border-white/10 px-2 py-0.5 font-mono text-xs hover:bg-slate-50 dark:hover:bg-white/6"
                    >
                      {k}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <p className="text-xs text-amber-700 dark:text-amber-300">{t('This object has no number, money or percent properties yet.')}</p>
            )}
            {!formulaError && s.expression.trim() && (
              <p className="text-xs text-slate-500">
                {t('Example with every value = 10')}: <span className="font-mono">{String(previewFormula(s.expression, Object.fromEntries(numericKeys.map((k) => [k, 10]))) ?? '—')}</span>
              </p>
            )}
          </Section>
        )}

        {(vf.minMax || vf.length || vf.pattern || vf.decimals || vf.currency || s.type === 'file') && (
          <Section title={t('Validation')}>
            {vf.minMax && (
              <div className="grid grid-cols-2 gap-2">
                <Input
                  label={s.type === 'multiselect' ? t('Choose at least') : t('Minimum')}
                  type={s.type === 'date' ? 'date' : 'number'}
                  value={s.min}
                  error={err('min')}
                  onChange={(e) => set('min', e.target.value)}
                />
                <Input
                  label={s.type === 'multiselect' ? t('Choose at most') : t('Maximum')}
                  type={s.type === 'date' ? 'date' : 'number'}
                  value={s.max}
                  error={err('max')}
                  onChange={(e) => set('max', e.target.value)}
                />
              </div>
            )}
            {vf.length && (
              <div className="grid grid-cols-2 gap-2">
                <Input label={t('Minimum length')} type="number" min={0} value={s.minLength} onChange={(e) => set('minLength', e.target.value)} />
                <Input label={t('Maximum length')} type="number" min={1} value={s.maxLength} onChange={(e) => set('maxLength', e.target.value)} />
              </div>
            )}
            {vf.pattern && (
              <Input
                label={t('Pattern (regular expression)')}
                value={s.pattern}
                maxLength={200}
                className="font-mono"
                helperText={t('Optional. For example [A-Z]{3}[0-9]{4} for three capitals and four digits.')}
                onChange={(e) => set('pattern', e.target.value)}
              />
            )}
            {vf.decimals && (
              <Input
                label={t('Decimal places')}
                type="number"
                min={0}
                max={6}
                value={s.decimals}
                placeholder={s.type === 'currency' || s.type === 'formula' ? '2' : ''}
                onChange={(e) => set('decimals', e.target.value)}
              />
            )}
            {vf.currency && (
              <Input label={t('Currency code')} value={s.currency} maxLength={3} className="uppercase" helperText={t('BDT unless you set another.')} onChange={(e) => set('currency', e.target.value)} />
            )}
            {s.type === 'file' && (
              <Input label={t('Maximum files')} type="number" min={1} max={20} placeholder="10" value={s.maxFiles} onChange={(e) => set('maxFiles', e.target.value)} />
            )}
          </Section>
        )}

        {!NO_DEFAULT_TYPES.includes(s.type) && (
          <Section title={t('Default value')}>
            {s.type === 'boolean' ? (
              <Select
                label={t('Default value')}
                value={s.defaultValue}
                onChange={(e) => set('defaultValue', e.target.value)}
                options={[
                  { value: '', label: t('None') },
                  { value: 'true', label: t('Yes') },
                  { value: 'false', label: t('No') },
                ]}
              />
            ) : s.type === 'select' || s.type === 'radio' ? (
              <Select
                label={t('Default value')}
                value={s.defaultValue}
                onChange={(e) => set('defaultValue', e.target.value)}
                options={[
                  { value: '', label: t('None') },
                  ...s.options.filter((o) => o.label.trim()).map((o) => ({ value: o.value.trim() || o.label.trim(), label: o.label })),
                ]}
              />
            ) : s.type === 'multiselect' ? (
              <div className="space-y-1.5">
                {s.options.filter((o) => o.label.trim()).map((o) => {
                  const v = o.value.trim() || o.label.trim();
                  return <Checkbox key={v} label={o.label} checked={s.defaultMulti.includes(v)} onChange={(e) => toggleIn('defaultMulti', v, e.target.checked)} />;
                })}
                {!s.options.some((o) => o.label.trim()) && <p className="text-xs text-slate-500">{t('Add options first.')}</p>}
              </div>
            ) : (
              <Input
                label={t('Default value')}
                type={NUMERIC_TYPES.includes(s.type) ? 'number' : s.type === 'date' ? 'date' : s.type === 'datetime' ? 'datetime-local' : 'text'}
                value={s.defaultValue}
                helperText={t('Filled in when a new record is created.')}
                onChange={(e) => set('defaultValue', e.target.value)}
              />
            )}
          </Section>
        )}

        <Section title={t('Rules')}>
          {!readOnlyType && (
            <Checkbox label={t('Required')} description={t('Forms cannot be saved without a value.')} checked={s.required} onChange={(e) => set('required', e.target.checked)} />
          )}
          {UNIQUE_TYPES.includes(s.type) && s.type !== 'autoId' && (
            <Checkbox label={t('Unique')} description={t('No two records may have the same value.')} checked={s.isUnique} onChange={(e) => set('isUnique', e.target.checked)} />
          )}
          <Checkbox label={t('Show on create forms')} checked={s.showOnCreate} onChange={(e) => set('showOnCreate', e.target.checked)} />
          <Checkbox label={t('Show on edit forms')} checked={s.showOnEdit} onChange={(e) => set('showOnEdit', e.target.checked)} />
          <Checkbox label={t('Show as a list column')} description={t('Adds an optional column to the list and its CSV export.')} checked={s.showInTable} onChange={(e) => set('showInTable', e.target.checked)} />
        </Section>

        <Section title={t('Who can see and edit')}>
          <div role="radiogroup" aria-label={t('Who can see it')} className="space-y-1.5">
            {(
              [
                ['ALL_STAFF', 'All staff', 'Every staff member who can open the record.'],
                ['ROLES', 'Chosen roles', 'Only the roles you tick below (and admins).'],
                ['ADMIN_ONLY', 'Admins only', 'For sensitive data such as NID or bank details.'],
              ] as [Visibility, string, string][]
            ).map(([v, label, hint]) => (
              <label key={v} className="flex items-start gap-2 cursor-pointer">
                <input type="radio" name="visibility" className="mt-1" checked={s.visibility === v} onChange={() => set('visibility', v)} />
                <span>
                  <span className="block text-sm font-medium text-slate-900 dark:text-slate-50">{t(label)}</span>
                  <span className="block text-xs text-slate-500 dark:text-slate-400">{t(hint)}</span>
                </span>
              </label>
            ))}
          </div>
          {s.visibility !== 'ADMIN_ONLY' && (
            <div>
              <p className="text-sm font-medium text-slate-800 dark:text-slate-200 mb-1">
                {s.visibility === 'ROLES' ? t('Roles that can see it') : t('Also show to')}
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                {PROPERTY_ROLES.filter((r) => s.visibility === 'ROLES' || r === 'STUDENT' || r === 'GUARDIAN').map((r) => (
                  <Checkbox key={r} label={t(ROLE_LABELS[r])} checked={s.viewRoles.includes(r)} onChange={(e) => toggleIn('viewRoles', r, e.target.checked)} />
                ))}
              </div>
            </div>
          )}
          {s.visibility !== 'ADMIN_ONLY' && !readOnlyType && (
            <div>
              <p className="text-sm font-medium text-slate-800 dark:text-slate-200 mb-1">{t('Roles that can edit it')}</p>
              <p className="text-xs text-slate-500 mb-1.5">{t('Leave all unticked to let everyone who can see it and edit the record change it. Admins can always edit.')}</p>
              <div className="grid grid-cols-2 gap-1.5">
                {PROPERTY_ROLES.filter((r) => r !== 'STUDENT' && r !== 'GUARDIAN').map((r) => (
                  <Checkbox key={r} label={t(ROLE_LABELS[r])} checked={s.editRoles.includes(r)} onChange={(e) => toggleIn('editRoles', r, e.target.checked)} />
                ))}
              </div>
            </div>
          )}
        </Section>

        {(branches.data?.items.length ?? 0) > 1 && (
          <Section title={t('Branches')}>
            <p className="text-xs text-slate-500">{t('Leave all unticked to use this property in every branch.')}</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {branches.data!.items.map((b) => (
                <Checkbox
                  key={b.id}
                  label={lang === 'bn' && b.nameBn ? b.nameBn : b.name}
                  checked={s.branchIds.includes(b.id)}
                  onChange={(e) => toggleIn('branchIds', b.id, e.target.checked)}
                />
              ))}
            </div>
          </Section>
        )}
      </fieldset>
    </Drawer>
  );
};
