import React from 'react';
import { Skeleton } from '@/components/ui';
import { useLocaleStore, useT } from '@/i18n';
import { usePropertyDefinitions } from '@/lib/properties.api';
import { formProperties, type PropertyDefinition, type PropertyValues } from '@/lib/properties';
import { PropertyInput } from './PropertyInput';
import { ManagePropertiesLink } from './ManagePropertiesLink';

// =============================================================================
// Custom properties of one object in a create or edit form, grouped by
// PropertyGroup. The parent owns the values; before submit it calls
// validateForm(defs, values, mode) and sends toPayload(defs, values, mode)
// as `customFields` (or through PATCH /properties/:entity/:id/values).
// Server 422 errors map back with fieldErrors(error).
// =============================================================================

export { validateForm, toPayload, initialValues } from '@/lib/properties';
export { fieldErrors } from '@/lib/properties.api';

export interface PropertyFieldsFormProps {
  entity: string;
  mode: 'create' | 'edit';
  values: PropertyValues;
  onChange: (values: PropertyValues) => void;
  errors?: Record<string, string>;
  /** Branch of the record: properties limited to other branches are hidden. */
  recordBranchId?: string | null;
  recordId?: string;
  /** Section heading (default "Additional details"); null hides it. */
  title?: string | null;
  disabled?: boolean;
  className?: string;
}

/** Definitions for a form (React Query cache shared with PropertyFieldsForm). */
export function useFormProperties(entity: string) {
  const q = usePropertyDefinitions(entity);
  return { definitions: q.data?.definitions ?? [], groups: q.data?.groups ?? [], isLoading: q.isLoading, isError: q.isError };
}

function appliesToBranch(def: PropertyDefinition, branchId: string | null | undefined): boolean {
  if (!def.branchIds?.length || !branchId) return true;
  return def.branchIds.includes(branchId);
}

export const PropertyFieldsForm: React.FC<PropertyFieldsFormProps> = ({
  entity,
  mode,
  values,
  onChange,
  errors = {},
  recordBranchId,
  recordId,
  title,
  disabled,
  className,
}) => {
  const t = useT();
  const lang = useLocaleStore((s) => s.lang);
  const { definitions, groups, isLoading } = useFormProperties(entity);
  const sections = formProperties(
    definitions.filter((d) => appliesToBranch(d, recordBranchId)),
    groups,
    mode,
  );

  if (isLoading) return <Skeleton className="h-16 w-full rounded-xl" />;
  if (sections.length === 0) return null;

  const set = (key: string, v: unknown) => onChange({ ...values, [key]: v });
  const heading = title === undefined ? t('Additional details') : title;

  return (
    <section className={className ?? 'space-y-4 pt-1'} aria-label={heading ?? t('Additional details')}>
      {heading && (
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{heading}</h3>
          <ManagePropertiesLink object={entity} />
        </div>
      )}
      {sections.map(({ group, properties }) => (
        <fieldset key={group?.id ?? 'ungrouped'} className="space-y-3">
          {(group || sections.length > 1) && (
            <legend className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-2">
              {group ? (lang === 'bn' && group.nameBn ? group.nameBn : t(group.name)) : t('Other')}
            </legend>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {properties.map((def) => (
              <PropertyInput
                key={def.id}
                def={def}
                value={values[def.key]}
                onChange={(v) => set(def.key, v)}
                error={errors[def.key]}
                disabled={disabled}
                values={values}
                entity={entity}
                recordId={recordId}
              />
            ))}
          </div>
        </fieldset>
      ))}
    </section>
  );
};

export default PropertyFieldsForm;
