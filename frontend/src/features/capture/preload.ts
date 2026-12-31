// Capture's code, fetched before it is asked for (task 4.20, MO-03). The Write menu calls preloadCapture as it opens,
// so by the time a choice is made the sheet's chunk (TipTap, dnd-kit, Vaul) is usually in, and capture opens at once
// with the caret in the text. CaptureHost reads `loadedCapture()` to draw the module itself, without a Suspense
// boundary in between, when it is already in. Its own file so CaptureHost stays a file of components only (React's
// fast refresh) and the Write menu can import this without the host.

export type CaptureModule = typeof import('./CaptureView');

let loaded: CaptureModule | null = null;

/** Imports the capture view once; later calls get the same promise's module from the browser's module cache. */
export function loadCapture(): Promise<CaptureModule> {
  return import('./CaptureView').then((module) => {
    loaded = module;
    return module;
  });
}

/** The capture module when it has arrived, or null. */
export function loadedCapture(): CaptureModule | null {
  return loaded;
}

/** Starts fetching capture's code, if it isn't in yet. A failed fetch is retried when capture really opens. */
export function preloadCapture(): void {
  if (!loaded) loadCapture().catch(() => undefined);
}
