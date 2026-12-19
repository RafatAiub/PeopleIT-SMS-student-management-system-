/**
 * Pure-logic tests for the self-serve sign-up page (pages/public/signup.logic.ts).
 *
 * Self-running — no test runner. Run:
 *   npx esbuild src/pages/public/__tests__/signup-logic.test.ts --bundle --platform=node \
 *     --alias:@=./src --outfile=<tmp>/signup-tests.cjs && node <tmp>/signup-tests.cjs
 */
import { RESEND_SECONDS, secondsUntilResend, validateOptionalEIIN, validateSignupCode } from '../signup.logic';

let passed = 0;
function check(name: string, ok: boolean) {
  if (!ok) {
    console.error(`FAIL: ${name}`);
    process.exit(1);
  }
  passed++;
}

check('blank EIIN is allowed', validateOptionalEIIN('') === null && validateOptionalEIIN('   ') === null);
check('6-digit EIIN is fine', validateOptionalEIIN('102030') === null);
check('letters refused', validateOptionalEIIN('12a4') !== null);
check('too short refused', validateOptionalEIIN('123') !== null);
check('too long refused', validateOptionalEIIN('12345678901') !== null);

check('code must be 6 digits', validateSignupCode('12345') !== null && validateSignupCode('12345a') !== null);
check('6-digit code ok, spaces ignored', validateSignupCode(' 123456 ') === null);

check('resend wait is 60 s', RESEND_SECONDS === 60);
check('just sent → 60', secondsUntilResend(1_000_000, 1_000_000) === 60);
check('after 15.2 s → 45', secondsUntilResend(1_000_000, 1_015_200) === 45);
check('after 60 s → 0', secondsUntilResend(1_000_000, 1_060_000) === 0);
check('never negative', secondsUntilResend(1_000_000, 2_000_000) === 0);

console.log(`signup logic: ${passed} passed`);
