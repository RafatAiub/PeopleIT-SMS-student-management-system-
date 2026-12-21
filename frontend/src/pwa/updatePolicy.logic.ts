/**
 * When a new app version is waiting, decide whether to switch to it at once
 * or ask first.
 *
 * - Public school-website pages (including "This website isn't available")
 *   have no toast area, so a prompt there is never seen and the visitor stays
 *   on the old copy forever. Switch at once.
 * - Signed-out screens (login, sign-up, front page) have no unsaved work.
 *   Switch at once.
 * - Signed-in staff may be mid-register, so they keep the "Reload" prompt.
 */
export function shouldAutoApplyUpdate(input: { onSiteHost: boolean; signedIn: boolean }): boolean {
  return input.onSiteHost || !input.signedIn;
}
