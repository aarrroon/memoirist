import { useState } from 'react';
import { NavigationType, useLocation, useNavigationType } from 'react-router';
import { useReducedMotion } from '../../lib/motion';

// Moving between screens (task 4.27, MO-10, the UX run's decision 6, DESIGN.md §7). The screen's container in the
// shell takes one of two CSS entrances from index.css, and the shell keys it by the pathname, so each new screen
// mounts afresh and plays its entrance once:
// - `screen-rise` on a step forward (a link, a tab, a redirect): it fades in, rising 8 px, over `base`;
// - `screen-fade` on Back or Forward (React Router's POP): it only fades, over `quick`, because ScrollRestoration
//   has already put the reader back where they were, and a rise there would move what they came back to.
// Nothing at all on the first screen of a visit (nothing moved between screens) and under reduced motion: no
// animation starts, rather than one cut to 0.01 ms (decision 7). The old screen goes at once, the bars and the side
// nav never move, and nothing waits for the entrance: it is CSS on opacity and transform, so a tap during it lands.
// Not a view transition: a document view transition makes the page ignore input while it runs (DESIGN.md §7).

/** The class for the screen's container: one of index.css's two entrances, or none. */
export type Entrance = 'screen-rise' | 'screen-fade' | '';

// TODO(human) PRACTICE: Write useScreenEntrance(): which entrance the screen now on show plays.
// It is called on every render of the shell. Return '' for the first screen of the visit and under reduced motion;
// after the pathname changes, 'screen-fade' when React Router says the change was a POP (Back or Forward), else
// 'screen-rise'. A change of only the query (the Timeline's ?tag=) is not a new screen.
// Hint: the first screen and a POP look alike to useNavigationType() (both are POP), so remember the pathname you
// last saw. React's "storing information from previous renders" pattern (useState, then setState during render when
// it differs) does that without reading a ref during render, which the react-hooks/refs lint rule forbids.
// ┌── ANSWER ▼ (delete or fold this block, write your own, then compare) ──
export function useScreenEntrance(): Entrance {
  const { pathname } = useLocation();
  const type = useNavigationType();
  const reduced = useReducedMotion();
  const [shown, setShown] = useState(pathname);
  const [entrance, setEntrance] = useState<Entrance>('');
  if (shown !== pathname) {
    setShown(pathname);
    setEntrance(type === NavigationType.Pop ? 'screen-fade' : 'screen-rise');
  }
  return reduced ? '' : entrance;
}
// └── END ANSWER ▲ ──
