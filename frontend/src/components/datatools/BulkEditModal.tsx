import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { formatNumber, useLocaleStore, useT } from '@/i18n';
import { apiErrorMessage } from '@/lib/properties.api';
import { fieldLabel, type DataToolsEntity, type FilterCondition, type ToolField } from './dataTools';
import { bulkUpdate } from './dataTools.api';
import { optionsOf, ValueInput, type OptionSources } from './FilterBuilder';

// Track G: change one field (standard or custom property) on the selected
// records. The server checks the list's edit right and each property's own
// edit roles, and writes one activity entry per changed record.

export const BulkEditModal: React.FC<{
  isOpen: boolean;
  entity: DataToolsEntity;
  ids: string[];
  fields: ToolField[];
  sources: OptionSources;
  onClose: () => void;
  onDone: () => void;
}> = ({ isOpen, entity, ids, fields, sources, onClose, onDone }) => {
  const t = useT();
  const lang = useLocaleStore((s) => s.lang);
  const editable = fields.filter((f) => f.bulkEditable);
  const [fieldId, setFieldId] = useState('');
  const [value, setValue] = useState<FilterCondition['value']>(undefined);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const field = editable.find((f) => f.id === fieldId);

  const close = () => {
    setFieldId('');
    setValue(undefined);
    setError(null);
    onClose();
  };

  const submit = async () => {
    if (!field) return;
    setSaving(true);
    setError(null);
    try {
      const res = await bulkUpdate(entity, ids, field.id, value === '' ? null : value);
      const msg = t('{n} updated, {u} unchanged', { n: formatNumber(res.updated), u: formatNumber(res.unchanged) });
      if (res.failed.length) toast.error(`${msg}. ${t('{n} failed', { n: formatNumber(res.failed.length) })}: ${res.failed[0].message}`);
      else toast.success(msg);
      onDone();
      close();
    } catch (e) {
      setError(apiErrorMessage(e, t('Could not update the records')));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={close}
      size="lg"
      title={t('Edit {n} records', { n: formatNumber(ids.length) })}
      description={t('The new value replaces the current value on every selected record.')}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={close}>
            {t('Cancel')}
          </Button>
          <Button variant="primary" onClick={submit} isLoading={saving} disabled={!field}>
            {t('Update {n} records', { n: formatNumber(ids.length) })}
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        {editable.length === 0 ? (
          <p className="text-sm text-slate-600 dark:text-slate-300">{t('No field can be changed in bulk with your access.')}</p>
        ) : (
          <>
            <div>
              <label htmlFor="bulk-field" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1">
                {t('Field to change')}
              </label>
              <select
                id="bulk-field"
                className="input-field min-h-10"
                value={fieldId}
                onChange={(e) => {
                  setFieldId(e.target.value);
                  setValue(undefined);
                }}
              >
                <option value="">{t('Choose a field…')}</option>
                <optgroup label={t('Fields')}>
                  {editable.filter((f) => f.source === 'standard').map((f) => (
                    <option key={f.id} value={f.id}>
                      {fieldLabel(f, lang)}
                    </option>
                  ))}
                </optgroup>
                <optgroup label={t('Custom properties')}>
                  {editable.filter((f) => f.source === 'custom').map((f) => (
                    <option key={f.id} value={f.id}>
                      {fieldLabel(f, lang)}
                    </option>
                  ))}
                </optgroup>
              </select>
            </div>
            {field && (
              <div>
                <label htmlFor="bulk-value" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1">
                  {t('New value')}
                </label>
                <ValueInput
                  id="bulk-value"
                  kind={field.kind}
                  value={value}
                  onChange={setValue}
                  options={optionsOf(field, {
                    ...sources,
                  })}
                  multiple={field.kind === 'multi'}
                  label={t('New value')}
                />
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t('Leave empty to clear the value.')}</p>
              </div>
            )}
          </>
        )}
        {error && (
          <p role="alert" className="text-sm text-red-700 dark:text-red-300">
            {error}
          </p>
        )}
      </div>
    </Modal>
  );
};
