import { fireEvent } from '@testing-library/react';
import { onTestFinished } from 'vitest';

// Closing animations in jsdom (task 4.19 review). jsdom applies no Tailwind, so Radix sees no animation on a closing
// dialog, menu or popover and takes it away at once, whatever the code around it does. playExits() puts one rule in
// the page that gives every closing Radix part an animation name, as `data-[state=closed]:animate-fade-out` does in
// the browser (src/components/ui). Radix's Presence reads it through getComputedStyle, which jsdom resolves from a
// <style> element's rules when it is read, and keeps the part until its `animationend`: finishExits() fires that, as
// a browser would. A dialog that is unmounted or remade when it closes is gone before then, which is the bug these
// tests catch.

/** Turns closing animations on for the rest of this test. Call it before the dialog opens. */
export function playExits(): void {
  const style = document.createElement('style');
  style.textContent = '[data-state="closed"] { animation-name: fade-out; }';
  document.head.append(style);
  onTestFinished(() => style.remove());
}

/** Ends every closing animation still running, as the browser's `animationend` would. */
export function finishExits(): void {
  for (const element of document.querySelectorAll('[data-state="closed"]')) {
    // jsdom has no AnimationEvent, and fireEvent.animationEnd drops `animationName`, which Radix compares with the
    // element's own animation before it lets go. So a plain event carries the name itself.
    const event = new Event('animationend', { bubbles: true });
    Object.defineProperty(event, 'animationName', { value: 'fade-out' });
    fireEvent(element, event);
  }
}
