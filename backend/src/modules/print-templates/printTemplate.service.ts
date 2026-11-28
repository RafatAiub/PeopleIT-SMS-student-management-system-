import type { PrintTemplate, Prisma } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { NotFoundError } from '../../utils/AppError';
import {
  buildSettings,
  defaultSettings,
  parseStoredSettings,
  SETTINGS_VERSION,
  type PrintDocType,
  type TemplateSettings,
} from './printTemplate.settings';

// =============================================================================
// P3 print templates — CRUD. One default per (institution, docType): every
// write that sets isDefault clears the others in the same transaction. A
// school with no template row prints with the built-in default design.
// =============================================================================

export interface TemplateView {
  id: string | null;
  docType: PrintDocType;
  name: string;
  isDefault: boolean;
  builtIn: boolean;
  settings: TemplateSettings;
  updatedAt: Date | null;
}

const toView = (t: PrintTemplate): TemplateView => ({
  id: t.id,
  docType: t.docType,
  name: t.name,
  isDefault: t.isDefault,
  builtIn: false,
  settings: parseStoredSettings(t.docType, t.settings),
  updatedAt: t.updatedAt,
});

export const builtInTemplate = (docType: PrintDocType, hasCustomDefault: boolean): TemplateView => ({
  id: null,
  docType,
  name: docType === 'INVOICE' ? 'Standard invoice' : 'Standard receipt',
  isDefault: !hasCustomDefault,
  builtIn: true,
  settings: defaultSettings(docType),
  updatedAt: null,
});

export async function listTemplates(tenantId: string, docType?: PrintDocType): Promise<TemplateView[]> {
  const rows = await prisma.printTemplate.findMany({
    where: { institutionId: tenantId, ...(docType ? { docType } : {}) },
    orderBy: [{ docType: 'asc' }, { isDefault: 'desc' }, { name: 'asc' }],
  });
  const types: PrintDocType[] = docType ? [docType] : ['INVOICE', 'RECEIPT'];
  const out: TemplateView[] = [];
  for (const type of types) {
    const ofType = rows.filter((r) => r.docType === type);
    out.push(builtInTemplate(type, ofType.some((r) => r.isDefault)), ...ofType.map(toView));
  }
  return out;
}

async function findOwned(tenantId: string, id: string): Promise<PrintTemplate> {
  const t = await prisma.printTemplate.findFirst({ where: { id, institutionId: tenantId } });
  if (!t) throw new NotFoundError('Print design not found');
  return t;
}

export async function getTemplate(tenantId: string, id: string): Promise<TemplateView> {
  return toView(await findOwned(tenantId, id));
}

/** Settings used for real prints: the default row, else the built-in design. */
export async function resolveSettings(tenantId: string, docType: PrintDocType, templateId?: string | null): Promise<TemplateSettings> {
  if (templateId) return (await getTemplate(tenantId, templateId)).settings;
  const row = await prisma.printTemplate.findFirst({ where: { institutionId: tenantId, docType, isDefault: true }, orderBy: { updatedAt: 'desc' } });
  return row ? parseStoredSettings(docType, row.settings) : defaultSettings(docType);
}

async function clearDefaults(tx: Prisma.TransactionClient, tenantId: string, docType: PrintDocType, exceptId?: string) {
  await tx.printTemplate.updateMany({
    where: { institutionId: tenantId, docType, isDefault: true, ...(exceptId ? { id: { not: exceptId } } : {}) },
    data: { isDefault: false },
  });
}

export async function createTemplate(
  tenantId: string,
  userId: string,
  input: { docType: PrintDocType; name: string; isDefault?: boolean; settings?: unknown },
): Promise<TemplateView> {
  const settings = buildSettings(input.docType, input.settings ?? {});
  const row = await prisma.$transaction(async (tx) => {
    if (input.isDefault) await clearDefaults(tx, tenantId, input.docType);
    return tx.printTemplate.create({
      data: {
        institutionId: tenantId,
        docType: input.docType,
        name: input.name,
        isDefault: !!input.isDefault,
        settings: settings as unknown as Prisma.InputJsonValue,
        settingsVersion: SETTINGS_VERSION,
        createdByUserId: userId,
        updatedByUserId: userId,
      },
    });
  });
  return toView(row);
}

export async function updateTemplate(
  tenantId: string,
  userId: string,
  id: string,
  input: { name?: string; isDefault?: boolean; settings?: unknown },
): Promise<TemplateView> {
  const existing = await findOwned(tenantId, id);
  // Settings are replaced as a whole, merged over the defaults (not over the old row).
  const settings = input.settings !== undefined ? buildSettings(existing.docType, input.settings) : undefined;
  const row = await prisma.$transaction(async (tx) => {
    if (input.isDefault) await clearDefaults(tx, tenantId, existing.docType, id);
    return tx.printTemplate.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.isDefault !== undefined ? { isDefault: input.isDefault } : {}),
        ...(settings ? { settings: settings as unknown as Prisma.InputJsonValue, settingsVersion: SETTINGS_VERSION } : {}),
        updatedByUserId: userId,
      },
    });
  });
  return toView(row);
}

export async function setDefault(tenantId: string, userId: string, id: string): Promise<TemplateView> {
  return updateTemplate(tenantId, userId, id, { isDefault: true });
}

/** Back to the built-in design for this type: clears every custom default. */
export async function useBuiltInDefault(tenantId: string, docType: PrintDocType): Promise<void> {
  await prisma.printTemplate.updateMany({ where: { institutionId: tenantId, docType, isDefault: true }, data: { isDefault: false } });
}

/** Reset one design's settings to the built-in defaults (name and default flag kept). */
export async function resetTemplate(tenantId: string, userId: string, id: string): Promise<TemplateView> {
  const existing = await findOwned(tenantId, id);
  const row = await prisma.printTemplate.update({
    where: { id },
    data: { settings: defaultSettings(existing.docType) as unknown as Prisma.InputJsonValue, settingsVersion: SETTINGS_VERSION, updatedByUserId: userId },
  });
  return toView(row);
}

export async function deleteTemplate(tenantId: string, id: string): Promise<void> {
  await findOwned(tenantId, id);
  await prisma.printTemplate.delete({ where: { id } });
}
