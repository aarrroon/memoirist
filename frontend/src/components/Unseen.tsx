/**
 * Words a screen reader says as part of a row's name, which the screen shows another way (task 4.25): the full date
 * beside a short day column, "photos" after a bare count. A row named from its own words this way keeps what is drawn
 * a run of its name (axe's label-content-name-mismatch, WCAG 2.5.3 Label in Name), which an `aria-label` written in
 * its own order broke on every Timeline row and week bar.
 *
 * Never start or end the words with a space: a name is built from each element's words trimmed, so the spaces live
 * in the visible text beside it (`{` ${photos} `}`), where a line's leading and trailing spaces aren't drawn.
 */
export function Unseen({ children }: { children: string }) {
  return <span className="sr-only">{children}</span>;
}
