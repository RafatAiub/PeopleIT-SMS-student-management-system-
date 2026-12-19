# Self-serve sign-up, 30-day trial and pay-on-trust (2026-12-20)

## Intent

The owner wants to sell without being in the loop. A school finds PeopleNIT on the website, signs up, tries the paid plan for 30 days, and pays by bKash / Nagad / Rocket / bank transfer with a transaction ID. Nothing waits for the owner. The owner checks payments afterwards and phones any school whose money never arrived.

## Goals

1. **Instant sign-up.** The pricing section and the "Get started" links open a sign-up form. Submitting it creates the school on the **Free** plan and signs the admin in. No approval and no pre-authorised email.
2. **Self-serve trial.** A "Start 30-day free trial" button (upgrade page, billing page, and the sign-up form when reached from the paid card) moves the school to the paid plan immediately. Trial = 30 days from the click, not the calendar month. One trial per school.
3. **Bill at trial end.** On the day the trial ends, the school's first bill is made: the rest of that month, prorated from the trial end, due 7 days later. After that, normal monthly bills (made on the 1st, due on the 10th).
4. **Pay on trust.** The school enters provider, amount, transaction ID (or bank reference) and sender. A bill with a payment "being checked" counts as paid for access.
5. **No payment → back to Free.** A paid school whose bill is past due, with nothing waiting to be checked, drops to the Free plan in the daily run. Data is kept and paid modules lock. If the unpaid bill is the school's first one (the trial bill), it is cancelled ("Trial ended without payment"). Later unpaid bills stay owed.
6. **Back to paid.** A school on Free that has had its trial presses "Upgrade now". It goes straight back to paid. Billing starts today, prorated, due in 7 days. If it still owes an old bill, it pays that bill (transaction ID) and is put back on paid at once.
7. **Owner review.** "Payments to check" (the existing manual-payments queue) gets **Received** (existing approve) and **Not received** (existing reject). Not received on a bill that is past due drops the school to Free right away. The school sees a message with the support phone and WhatsApp numbers.
8. **Bank transfer** joins bKash / Nagad / Rocket. The owner sets bank name, account name, account number and branch on the manual-pay settings. The school enters the bank reference (4–30 letters/digits) and the sender's name or account in place of a mobile number.

## Non-goals

- SSLCommerz or the bKash merchant API (MVP decision: manual only).
- Email verification at sign-up (the auth upgrade decisions defer it).
- Automatic bank or bKash statement matching.
- Changing the parent fee flow. The parent manual-fee flow shares the provider list in the database, but the bank option is offered only for platform bills.

## Anti-goals

- A school must never lose data because it didn't pay.
- A school must never be cut off while its payment is waiting to be checked.
- No step must require the owner to act before a school can continue.

## Constraints

- Money in paisa. Every query scoped by `institutionId`.
- Additive migration only: `BANK` added to `ManualPayProvider`, and 4 nullable bank columns on `PlatformManualPaySettings`.
- English + Bangla text. Brand rules (red only for the single main call to action).
- Bot protection on the public sign-up: the existing IP rate limit plus Turnstile (`requireTurnstile`).

## Approaches considered

- **A. Keep applications, auto-approve them.** Reuses the queue, but leaves a useless approval record and the "authorised email" gate. Rejected.
- **B. New self-serve sign-up endpoint on top of `provisionInstitutionAndAdmin`, with the trial and pay-on-trust built on the existing calendar-month billing engine (chosen).** Trial end is expressed with the existing `serviceStartDate` + PRORATE fields, and the engine learns two rules: don't bill before `serviceStartDate`, and give the first bill 7 days after it.
- **C. Anniversary billing (each school billed on its own start day).** Truest "every 30 days", but it rewrites invoice generation, reminders and reports. Rejected as too big for selling now.

## Design decisions (builder's calls, marked)

- *(call)* **Sign-up fields:** school name, school code/EIIN (becomes the slug; must be unique), admin first and last name, email, mobile, password (min 8), Turnstile. Returns the same session as login, and the frontend stores it and goes to the dashboard.
- *(call)* The old application queue stays for existing rows. The public `/apply` page becomes the sign-up page.
- *(call)* **Trial record:** applying PAID_TRIAL from self-serve creates the SLAB billing profile with `billingStartMonth = month of trial end`, `serviceStartDate = trial end` (Dhaka date, D+30), `firstMonthMode = PRORATE`, `freeMonths = 0`, `autoRestrictAfterDays = null`. "Trial used" = the school has (or had) a billing profile.
- *(call)* **Banners:** the trial banner reads "Free trial: N days left", and from day 25 adds the bill amount. After the bill is made, the existing bill banner and reminders take over.
- *(call)* **Downgrade:** the daily cycle runs after `markOverdue`. It sets the plan to free and the billing profile to `isActive = false` (no more bills), cancels the first bill if it was the trial bill, writes an audit row and a collections note, and invalidates caches.
- *(call)* **Re-upgrade after a transaction-ID payment:** when a school on Free submits a payment for an unpaid bill, it goes back to the Standard plan and its profile is reactivated.
- *(call)* The super-admin's existing "Upgrade to paid" buttons keep working. Upgrade requests become rare but stay.

## Left to the builder

File layout, test names, exact copy wording within the rules above.
