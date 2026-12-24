// Photo dump's picker opens with the Write menu's tap (task 4.24, DW-08). A browser opens a file picker only during a
// tap, and the dump's sheet is lazy: by the time it has loaded, the tap is over. So the Write menu holds its own file
// input, opens it in the same tap as the sheet, and hands what was picked to the sheet through this small channel
// (it loads with the shell, so it holds no code but this). The files never go in Zustand, which holds UI state only,
// and they are dropped when the dump takes them or the next dump starts.

/** Only photos go in a dump: the D-17 image types (HEIC is left out, so iOS hands over a JPEG). */
export const ACCEPT_PHOTOS = 'image/jpeg,image/png,image/webp';

type Taker = (files: File[]) => void;

let waiting: File[] = [];
let taker: Taker | null = null;

/** A Photo dump button was tapped: forget anything picked for an earlier dump, and open its picker in this tap. */
export function openDumpPicker(input: HTMLInputElement | null) {
  waiting = [];
  input?.click();
}

/** Photos picked from the Write menu: to the dump if it is open, else kept until it is. */
export function giveDumpPicks(files: File[]) {
  if (taker) taker(files);
  else waiting.push(...files);
}

/** The dump takes what was picked before it loaded, then everything picked while it is open; the returned function
 *  stops that. */
export function takeDumpPicks(take: Taker): () => void {
  taker = take;
  if (waiting.length > 0) {
    const files = waiting;
    waiting = [];
    take(files);
  }
  return () => {
    if (taker === take) taker = null;
  };
}
