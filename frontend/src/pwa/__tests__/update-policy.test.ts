import { shouldAutoApplyUpdate } from '../updatePolicy.logic';

let passed = 0;
function ok(cond: boolean, msg: string) {
  if (!cond) throw new Error(`FAIL: ${msg}`);
  passed++;
}

ok(shouldAutoApplyUpdate({ onSiteHost: true, signedIn: false }) === true, 'school website page switches at once');
ok(shouldAutoApplyUpdate({ onSiteHost: true, signedIn: true }) === true, 'school website page switches even if a session exists');
ok(shouldAutoApplyUpdate({ onSiteHost: false, signedIn: false }) === true, 'signed-out login page switches at once');
ok(shouldAutoApplyUpdate({ onSiteHost: false, signedIn: true }) === false, 'signed-in staff are asked first');

console.log(`update-policy: ${passed} checks passed`);
