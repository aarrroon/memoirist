import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

// Automated accessibility checks in the smoke tests (task 4.20, the UX run's decision 44). axe-core runs inside the
// page, against the DOM as it stands, so it sees what a screen reader would: names, roles, contrast, focus order.
// It is a floor, not a ceiling: it can't tell whether focus went to the right place, which the specs check
// themselves (F-02's focus after a save). DESIGN.md §8 asks for WCAG AA; this runs the WCAG 2.0 and 2.1 rules at
// levels A and AA, and fails on what axe calls serious or critical: a control with no name, text below 4.5:1, a
// dialog with no title. Minor and moderate findings are printed, not failed, so a test stays about its flow.

/** axe's tags for WCAG 2.0 and 2.1, levels A and AA. 2.1 adds rules for reflow, non-text contrast and the like. */
const WCAG_21_AA = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

/** One violation as axe reports it (axe-core's own type, reached through the builder, not imported from axe-core). */
type Result = Awaited<ReturnType<AxeBuilder['analyze']>>['violations'][number];

/** One finding, in a line a failed test can print: the rule, how bad, what it means, and where. */
function describe(violation: Result): string {
  const where = violation.nodes.map((node) => node.target.join(' ')).join(', ');
  return `${violation.id} (${violation.impact ?? 'unknown'}): ${violation.help} at ${where}`;
}

/**
 * Runs axe on the page as it is now and fails on a serious or critical WCAG 2.1 A or AA violation. `where` names the
 * screen in the failure message ("the feed", "open capture").
 */
export async function expectAccessible(page: Page, where: string): Promise<void> {
  // TODO(human) PRACTICE: Write an accessibility gate for an end-to-end test. Run axe on the page with only the WCAG
  // 2.1 A and AA rules, then fail the test when a violation is serious or critical, naming each one; print the minor
  // and moderate ones so they are seen without failing the flow.
  // Hint: `new AxeBuilder({ page }).withTags([...]).analyze()` resolves to results with a `violations` array; each
  // has an `impact` ('minor' | 'moderate' | 'serious' | 'critical', or null). Compare a list of descriptions with []
  // so the failure message shows every finding at once, not just the first.
  // ┌── ANSWER ▼ (delete or fold this block, write your own, then compare) ──
  const results = await new AxeBuilder({ page }).withTags(WCAG_21_AA).analyze();
  const blocking = results.violations.filter(
    (violation) => violation.impact === 'serious' || violation.impact === 'critical',
  );
  const minor = results.violations.filter((violation) => !blocking.includes(violation));
  if (minor.length > 0)
    console.log(`axe on ${where}, not failed:\n${minor.map(describe).join('\n')}`);
  expect(blocking.map(describe), `axe on ${where}: serious or critical WCAG 2.1 AA`).toEqual([]);
  // └── END ANSWER ▲ ──
}
