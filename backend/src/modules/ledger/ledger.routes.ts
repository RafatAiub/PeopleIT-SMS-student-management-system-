import { Router } from 'express';
import { UserRole } from '@prisma/client';
import { authenticate } from '../../middleware/auth.middleware';
import { setTenant } from '../../middleware/tenant.middleware';
import { requireTenant } from '../../middleware/requireTenant.middleware';
import { requireRole } from '../../middleware/rbac.middleware';
import { validate } from '../../middleware/validate.middleware';
import { auditLog } from '../../middleware/audit.middleware';
import * as c from './ledger.controller';
import {
  AccountDto, CategoryDto, EntryDto, EntryListQueryDto, IdParamDto, RejectDto, ReportParamDto, ReportQueryDto, SettingsDto,
  UpdateAccountDto, UpdateCategoryDto, UpdateEntryDto,
} from './ledger.dto';

// =============================================================================
// T8 General ledger — /api/v1/ledger
//   Everything: ADMIN, ACCOUNTANT (and a SUPER_ADMIN in a support session).
//   Admin only: settings (approval, lock, default account), approve / reject.
// Every route: authenticate → setTenant → requireTenant → auditLog. The
// service also writes detailed LEDGER_* audit rows (before/after) for
// manual entries, accounts, categories and settings.
// =============================================================================

const STAFF = requireRole(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.ACCOUNTANT);
const ADMIN = requireRole(UserRole.SUPER_ADMIN, UserRole.ADMIN);
const id = validate({ params: IdParamDto });

export const ledgerRouter = Router();
ledgerRouter.use(authenticate, setTenant, requireTenant, auditLog);

ledgerRouter.get('/summary', STAFF, c.summary);
ledgerRouter.get('/options', STAFF, c.options);

ledgerRouter.get('/settings', STAFF, c.getSettings);
ledgerRouter.put('/settings', ADMIN, validate({ body: SettingsDto }), c.updateSettings);

ledgerRouter.get('/accounts', STAFF, c.listAccounts);
ledgerRouter.post('/accounts', STAFF, validate({ body: AccountDto }), c.createAccount);
ledgerRouter.put('/accounts/:id', STAFF, id, validate({ body: UpdateAccountDto }), c.updateAccount);
ledgerRouter.delete('/accounts/:id', STAFF, id, c.deleteAccount);

ledgerRouter.get('/categories', STAFF, c.listCategories);
ledgerRouter.post('/categories', STAFF, validate({ body: CategoryDto }), c.createCategory);
ledgerRouter.put('/categories/:id', STAFF, id, validate({ body: UpdateCategoryDto }), c.updateCategory);
ledgerRouter.delete('/categories/:id', STAFF, id, c.deleteCategory);

ledgerRouter.get('/entries', STAFF, validate({ query: EntryListQueryDto }), c.listEntries);
ledgerRouter.post('/entries', STAFF, validate({ body: EntryDto }), c.createEntry);
ledgerRouter.put('/entries/:id', STAFF, id, validate({ body: UpdateEntryDto }), c.updateEntry);
ledgerRouter.delete('/entries/:id', STAFF, id, c.deleteEntry);
ledgerRouter.post('/entries/:id/restore', STAFF, id, c.restoreEntry);
ledgerRouter.post('/entries/:id/approve', ADMIN, id, c.approveEntry);
ledgerRouter.post('/entries/:id/reject', ADMIN, id, validate({ body: RejectDto }), c.rejectEntry);

ledgerRouter.get('/reports/:key', STAFF, validate({ params: ReportParamDto, query: ReportQueryDto }), c.report);
