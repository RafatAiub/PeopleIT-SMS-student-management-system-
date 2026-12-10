# Track H: AI settings per task, usage and cost, Bangla check, TrxID rejection notice

## AI settings (/ai/settings)

- Tasks: lesson plan, question paper, report comment, translation, chat (knowledge assistant, guardian chat, admission assistant) and "everything else". `taskForFeature()` in `ai.settings.logic.ts` maps each `runAi` feature to a task.
- Per task: on/off, provider (`auto`, `anthropic`, `openrouter`, `gemini`) and an optional model id. The chosen provider is tried first, then the default order Claude → OpenRouter → Gemini → template. A provider with no key on the server is skipped.
- A switched-off task returns the template text (no AI call), with a note.
- Monthly limit: AI requests and/or tokens per Dhaka calendar month. The school limit can only be lower than the platform limit (the lower one applies). When reached, AI endpoints return 429 with a message saying when it resets.
- School admins edit their school (`AiSettings` row keyed by `institutionId`). A super admin with no school selected edits the platform defaults (`scopeKey = 'PLATFORM'`). Task choices: school → platform → built-in default.
- **No secrets in the database.** API keys stay in the server environment (`ANTHROPIC_API_KEY`, `OPENROUTER_API_KEY`, `GEMINI_API_KEY`); the page only shows whether each is configured.

## Usage and cost (/ai/usage)

- Every provider attempt writes one `AiUsageLog` row: institution, user, task, feature, provider, model, input/output tokens (when returned), latency, success/error code, estimated cost (USD, 0 for `:free` models) and the Bangla quality flag. Template output is logged as provider `template` and is not counted against the limit.
- The page shows totals, and tables by task, by model and by month (1/3/6/12 months). Super admin without a school sees all schools plus the top schools by cost.
- Prices live in `ai.settings.logic.ts` (`PRICES`). Claude rates are the published API rates (Dec 2026); Gemini is an estimate.

## Bangla quality check

- When a caller asks for Bangla (`language: 'bn'`: report comments, message drafts, fee reminders), `checkBangla()` (`ai.quality.ts`) checks the share of Bangla-script letters (≥ 60%) and mojibake patterns (`à¦`, U+FFFD, `Ã`+symbol, `????`).
- A failing answer is retried once with the next provider/model. Flags: `BN_OK`, `BN_RETRIED` (second try passed), `BN_LOW` (both failed; the better one is returned). The flag is returned on report-comment and message-draft responses and logged.
- Website copy (JSON) is not checked.

## TrxID rejection notice

See [P1b-fee-trx-submissions.md](P1b-fee-trx-submissions.md). Notification type `FEE_TRX_REJECTED`, channels IN_APP + EMAIL + SMS; parents can turn it off per channel in notification preferences.

## Files

- Backend: `modules/ai/ai.settings.service.ts`, `ai.settings.logic.ts`, `ai.quality.ts`, `ai.client.ts` (`aiProviders`, `planAttempts`, `completeRouted`, `runAi`), routes in `ai.routes.ts`; `modules/fees/manual/manualFee.service.ts` (`notifyRejection`); notification type in `notifications.dto.ts`, `notifications.service.ts`, `templates.defaults.ts`.
- Migration: `20261214100000_ai_config_usage` (additive).
- Frontend: `pages/ai/AiSettingsPage.tsx`, `AiUsagePage.tsx`, `aiConfig.api.ts`; Bangla in `i18n/bn.aiConfig.ts`.
- Tests: `ai-config-logic.test.ts` (checker, precedence, caps, cost, routing with mocked providers), `ai-config-api.test.ts`, `p1b-trx-reject-notice.test.ts`.

## Not done

- Lesson plan, question paper and translation have settings rows but no generator screens yet in this branch (the AI WIP is parked on `wip/ai-attendance`); those features pick up their task automatically through `taskForFeature`.
- The settings page is gated by role (ADMIN / SUPER_ADMIN) like the rest of the AI admin screens, not by a separate module switch or T6 permission key.
