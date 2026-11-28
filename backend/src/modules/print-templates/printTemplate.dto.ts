import { z } from 'zod';
import { PRINT_DOC_TYPES } from './printTemplate.settings';

const id = z.string().min(1).max(64);
const ymd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const IdParamDto = z.object({ id });
export const PaymentParamDto = z.object({ paymentId: id });
export const DocTypeDto = z.enum(PRINT_DOC_TYPES);

export const ListQueryDto = z.object({ docType: DocTypeDto.optional() });

export const CreateTemplateDto = z.object({
  docType: DocTypeDto,
  name: z.string().trim().min(1).max(60),
  isDefault: z.boolean().optional(),
  /** Partial settings, merged over the built-in defaults and validated. */
  settings: z.record(z.unknown()).optional(),
});

export const UpdateTemplateDto = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  isDefault: z.boolean().optional(),
  settings: z.record(z.unknown()).optional(),
});

export const UseBuiltInDto = z.object({ docType: DocTypeDto });

export const PreviewDto = z.object({
  docType: DocTypeDto,
  settings: z.record(z.unknown()).default({}),
  /** model = JSON for the live HTML preview; pdf = the real PDF. */
  format: z.enum(['model', 'pdf']).default('model'),
  /** sample = always the sample data; latest = the school's newest invoice/payment if any. */
  data: z.enum(['latest', 'sample']).default('latest'),
});

export const SingleDocQueryDto = z.object({
  /** Staff only: print with a specific (non-default) design. */
  templateId: id.optional(),
  download: z.enum(['0', '1']).optional(),
});

export const InvoiceFiltersDto = z.object({
  invoiceIds: z.array(id).max(500).optional(),
  status: z.enum(['UNPAID', 'PARTIAL', 'PAID', 'OVERDUE', 'CANCELLED']).optional(),
  search: z.string().trim().max(100).optional(),
  classId: id.optional(),
  sectionId: id.optional(),
  period: z.string().regex(/^\d{4}-\d{2}$/).optional(),
  from: ymd.optional(),
  to: ymd.optional(),
});

export const BulkPdfDto = InvoiceFiltersDto.extend({
  perPage: z.union([z.literal(1), z.literal(2)]).default(1),
  templateId: id.optional(),
});

export const ExportQueryDto = InvoiceFiltersDto.omit({ invoiceIds: true }).extend({
  format: z.enum(['xlsx', 'csv']).default('xlsx'),
});
