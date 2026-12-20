/**
 * Pure-logic tests for the Day 1 quick start (pages/onboarding/quickStart.logic.ts).
 *
 * Self-running — no test runner. Run:
 *   npx esbuild src/pages/onboarding/__tests__/quickstart-logic.test.ts --bundle --platform=node \
 *     --alias:@=./src --outfile=<tmp>/quickstart-tests.cjs && node <tmp>/quickstart-tests.cjs
 */
import {
  KIND_OPTIONS,
  KIND_VARIANTS,
  defaultTemplate,
  initialStep,
  isBrandNew,
  kindForTemplate,
  nextSteps,
  parseTuitionAmount,
  showFirstDayCard,
  turnsOnMadrasa,
} from '../quickStart.logic';

let passed = 0;
function check(name: string, ok: boolean) {
  if (!ok) {
    console.error(`FAIL: ${name}`);
    process.exit(1);
  }
  passed++;
}

const zero = { classes: 0, sections: 0, subjects: 0, feeHeads: 0, students: 0, academicYears: 0, attendance: 0, payments: 0 };

check('offers school, madrasa, both and coaching', KIND_OPTIONS.map((o) => o.value).join() === 'school,madrasa,both,coaching');
check('every kind has at least one template', Object.values(KIND_VARIANTS).every((v) => v.length > 0));
check('coaching has the coaching template', KIND_VARIANTS.coaching[0].template === 'coaching');

check('default school template is Play to Class 10', defaultTemplate('school') === 'school_full');
check('server suggestion wins when it fits', defaultTemplate('school', 'school_primary') === 'school_primary');
check('server suggestion ignored when it does not fit', defaultTemplate('coaching', 'madrasa_alia') === 'coaching');
check('madrasa suggestion qawmi', defaultTemplate('madrasa', 'madrasa_qawmi') === 'madrasa_qawmi');

check('kind from template', kindForTemplate('madrasa_alia') === 'madrasa' && kindForTemplate('school_high') === 'school' && kindForTemplate('coaching') === 'coaching');
check('kind from nothing', kindForTemplate(null) === null);

check('madrasa and both turn on Madrasa mode', turnsOnMadrasa('madrasa') && turnsOnMadrasa('both'));
check('school and coaching do not', !turnsOnMadrasa('school') && !turnsOnMadrasa('coaching'));

check('empty school starts at step 1', initialStep(zero) === 1);
check('school with classes starts at add student', initialStep({ ...zero, classes: 5 }) === 3);
check('school with students starts at next steps', initialStep({ ...zero, classes: 5, students: 1 }) === 4);
check('brand new = no classes, no students', isBrandNew(zero) && !isBrandNew({ classes: 1, students: 0 }) && !isBrandNew({ classes: 0, students: 3 }));

const free = nextSteps(zero, false);
check('three guided steps in order', free.map((s) => s.key).join() === 'student,attendance,fee');
check('fee step is locked on Free', free[2].locked === true);
check('fee step open on a paid plan or trial', nextSteps(zero, true)[2].locked === false);
check('nothing done on a new school', free.every((s) => !s.done));
const busy = nextSteps({ ...zero, students: 3, attendance: 10, payments: 1 }, true);
check('steps tick from real counts', busy.every((s) => s.done));
check('first-day card hidden with no students (first-student card shows)', !showFirstDayCard({ ...zero, classes: 3 }));
check('first-day card shows after the first student', showFirstDayCard({ ...zero, classes: 3, students: 1 }));
check('first-day card stays until a fee is collected', showFirstDayCard({ ...zero, classes: 3, students: 1, attendance: 4 }));
check('first-day card gone once attendance and a fee are done', !showFirstDayCard({ ...zero, classes: 3, students: 1, attendance: 4, payments: 1 }));
check('student step links to admission', free[0].href === '/students/admission');

check('blank amount is fine', parseTuitionAmount('  ') === undefined);
check('plain amount', parseTuitionAmount('800') === 800);
check('comma amount', parseTuitionAmount('1,500') === 1500);
check('Bangla digits', parseTuitionAmount('১২০০') === 1200);
check('decimals', parseTuitionAmount('99.50') === 99.5);
check('letters refused', parseTuitionAmount('8oo') === null);
check('negative refused', parseTuitionAmount('-5') === null);
check('huge refused', parseTuitionAmount('99999999') === null);

console.log(`quick start logic: ${passed} passed`);
