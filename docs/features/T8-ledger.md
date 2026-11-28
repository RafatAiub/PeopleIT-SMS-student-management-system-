# T8: General ledger (cash book, income vs expense)

Every school has it; there is no module switch. **ADMIN** and **ACCOUNTANT** (and a super admin in a support session) can use it. It shows all of the school's money in and out in one place.

## How to use (school staff)
Open **Accounts → Ledger overview** in the sidebar (`/ledger`). The page has eight tabs.

| Tab | What you do there |
|---|---|
| **Overview** | This month's income, expense and net (with last month alongside), the total balance, the balance of every account, a 6-month income vs expense trend, and the latest money in and out from every module. If expenses are waiting for approval, a banner links to them. |
| **Expenses** | **Add expense**: date, amount, category, the account it was **paid from**, vendor, reference (voucher, slip, trx ID), branch (if the school has more than one), an attachment link (receipt or bill) and a note. You can **edit** or **delete** an expense. Deleted entries go to the **Deleted** view and can be **restored**. **Waiting for approval** lists pending expenses; an admin approves them with ✓ or rejects them with ✗ and a reason. |
| **Other income** | Income that isn't a fee or donation, such as form sales, grants or hall rent. Same form as expenses, with "Received in" and "Received from". |
| **Transfers** | Money moved between your own accounts, e.g. cash deposited to the bank or a bKash cash-out. Choose **From account** and **To account**. A transfer is never counted as income or expense. |
| **Reports** | Pick a report, a date range and filters, then **Excel / PDF / CSV**. The reports are: **Cash book** (per day: opening, received, paid, closing, with every line and a running balance; defaults to the Cash account), **Income vs expense** (monthly columns by category, totals and net), **Day book** (every movement in date order; filter by type, category, account, branch, search) and **Account statement** (one account with a running balance). Exports follow the dashboard language, so Bangla gives Bangla headings and the Bangla font in the PDF. |
| **Accounts** | The places the school keeps money. Defaults are created on first use: **Cash, Bank, bKash, Nagad, Online gateway**. Each account has a type, provider, personal/merchant (for wallets), number, **opening balance and opening date**, and the **payment methods routed here**. Add more as needed, e.g. split a "bKash merchant" from a "bKash personal". An account with entries can't be deleted; make it inactive instead. |
| **Categories** | Editable income and expense categories, in English and Bangla. Defaults: rent, electricity, water & gas, internet, stationery, repairs, transport, events, food, manual salary, bank charges, taxes, other; form sale, book sale, grants, hall rent, other income. A category with entries can't be deleted; make it inactive instead. Automatic categories (fees, donations, payroll…) are listed and can't be edited. |
| **Settings** (admin) | **Lock the books before** a date: accountants can't add, edit, delete or restore entries dated earlier, but admins still can. **Expenses need admin approval**: when on, an accountant's new or edited expense counts only after an admin approves it. **Default account**: used for money with no payment method (see below). |

**Dashboard widget:** the admin and accountant dashboards show *Income vs expense this month* (bars, net, total balance and pending approvals).

## What the ledger reads (nothing is copied)
The ledger is a **read model**. Each report reads the money tables that already exist, in the school's time zone, so it is always up to date and nothing is entered twice. The `LedgerEntry` table holds only **manual** income, expenses and transfers.

| Source | Counted as | Rule |
|---|---|---|
| Fee payments (`Payment`) | Income · Student fees | Status **COMPLETED**, on the day paid. Not counted: FAILED/PENDING, demo (test-gateway) payments, and legacy REFUNDED/REVERSED rows that have no reversal record. |
| Fee reversals (`PaymentReversal`) | Reduces fee income | A reversed payment stays in its original month. The reversal is a minus line **on the day it was reversed**, so a closed month never changes. |
| Fee refunds (`FeeRefund`) | Reduces fee income | **OVERPAYMENT** refunds only. A refund of a reversed payment is already covered by its reversal line. |
| Donations (`Donation`) | Income · Donations | PAID (and REFUNDED ones on their paid day), not demo. A refund is a minus line on the refund day. Pending, failed and demo donations are not counted. |
| Fund payouts (`DonationDisbursement`) | Expense · Donation fund payouts | Every payout. |
| Payroll (`PayrollRecord`) | Expense · Salaries | Status PAID with a paid date (net amount). |
| SMS credit packs (`SmsCreditPurchase`) | Expense · SMS credits | SUCCESS, not demo. This is the school paying PeopleNIT. |
| Stock purchases (`PurchaseRecord`) | Expense · Stock purchases | Every purchase record. |
| Manual entries (`LedgerEntry`) | Income / expense / transfer | APPROVED and not deleted. |

**Not the school's money, never read:** PeopleNIT's platform invoices and payments (P1) and the SMS wallet ledger (P5).

**Which account?** A row goes to the account whose *payment methods* list its method (e.g. `CASH` → Cash, `BANK_TRANSFER`/`CHEQUE` → Bank, `BKASH_PERSONAL` → bKash, `SSLCOMMERZ` → Online gateway). A `_PERSONAL`/`_MERCHANT` suffix falls back to the base method. Rows with no method (payroll, fund payouts, stock purchases, manual SMS packs) or an unrouted method go to the **default account** (Cash unless changed). A method can belong to only one account.

**Balances:** opening balance (from its opening date) plus everything in, minus everything out. Entries dated before an account's opening date are not counted in that account's balance; they still count in income vs expense.

## API (all under `/api/v1/ledger`)
Every route: `authenticate → setTenant → requireTenant → auditLog`, plus ADMIN/ACCOUNTANT/SUPER_ADMIN. Routes marked **admin** need ADMIN or SUPER_ADMIN.

| Method | Path |
|---|---|
| GET | `/summary` (widget, overview) · `/options` (filter lists) |
| GET · PUT (admin) | `/settings` |
| GET/POST · PUT/DELETE | `/accounts` · `/accounts/:id` |
| GET/POST · PUT/DELETE | `/categories` · `/categories/:id` |
| GET/POST · PUT/DELETE | `/entries` (`?kind&status&deleted=true&from&to&search&page`) · `/entries/:id` |
| POST | `/entries/:id/restore` · `/entries/:id/approve` (admin) · `/entries/:id/reject` (admin, `{reason}`) |
| GET | `/reports/:key` with `key` = `day-book`, `cash-book`, `account-statement` or `income-expense`; `?from&to&accountId&categoryKey&type&source&branchId&search&page&pageSize&format=json|xlsx|csv|pdf&lang=en|bn` |

**Audit:** besides the request audit row, the service writes `LEDGER_ENTRY_CREATE / UPDATE / DELETE / RESTORE / APPROVE / REJECT` with before/after snapshots, plus `LEDGER_ACCOUNT_*`, `LEDGER_CATEGORY_*` and `LEDGER_SETTINGS_UPDATE` (resource `ledger`).

## Data
Migration `20261128120000_t8_ledger` is additive. It adds four enums and four tables, all `institutionId`-scoped and cascading on institution delete:
- `LedgerAccount`
- `LedgerCategory`
- `LedgerEntry`: soft delete through `deletedAt`/`deletedById`; account/category FKs are `NO ACTION`
- `LedgerSettings`: one row per school

Default accounts and categories are seeded on first use (only when a school has none). Code lives in `backend/src/modules/ledger/` (`ledger.logic.ts` = pure maths in paisa; `ledger.sources.ts` = the read model) and `frontend/src/pages/ledger/`.

## Tests
- `backend/tests/t8-ledger-logic.test.ts` (6 tests): routing to accounts, balances with opening date and transfers, statement and cash book, income vs expense with contra rows, lock rule, Dhaka day boundaries.
- `backend/tests/t8-ledger.test.ts` (11 tests) runs on a real Postgres. It covers:
  - roles;
  - default seeding and the duplicate-method guard;
  - March totals across every source: reversal, overpayment refund, ignored reversal-refund, FAILED, legacy REFUNDED, demo, pending and refunded donations, payout, payroll PAID/UNPAID, SMS SUCCESS/FAILED, stock purchase, manual entries;
  - Asia/Dhaka midnight;
  - cash book with opening, account statements, the day-book transfer pair;
  - lock (accountant vs admin);
  - expense approval;
  - soft delete, restore and audit rows;
  - tenant isolation;
  - valid xlsx (EN + BN sheet names), CSV with BOM, PDF;
  - dashboard balance.

## Owner decisions still open
1. **Reversal timing.** A reversed fee payment counts on its paid day and is subtracted on the reversal day, so closed months stay fixed. If you'd rather a reversed payment vanish from its original month (as in the P4 fee reports), it's a one-line change in `ledger.sources.ts`.
2. **Online-gateway money.** Fees and donations paid through SSLCommerz/bKash/Nagad gateways go to the **platform's** merchant accounts today (see T1). The ledger shows them in the "Online gateway" account until per-school gateways exist. Record the settlement as a transfer (Online gateway → Bank).
3. **Stock purchases** (`PurchaseRecord`) are counted as expenses from the default account. If schools also type the same bill as a manual expense, it will be counted twice. Should they be optional?
4. **Approval** applies to expenses only, not to other income or transfers. Should it cover those too?
5. **Trash.** Deleted ledger entries use the ledger's own "Deleted" view (restore any time, never purged), not the T5 30-day bin, because money history should not auto-purge. Is that OK?
6. **Attachments** are links (e.g. Google Drive). Adding real file upload needs the media storage decision.
