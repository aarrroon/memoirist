// Serves your real journal's built frontend (scripts/journal.sh, docs/DEVELOPMENT.md §8). `vite preview` runs from
// the journal's own checkout (.journal/src/frontend), so its dist/ is the committed code, never your working tree.
// This file lives outside that checkout on purpose: the journal can then run any commit, even one from before the
// script existed. Preview serves dist/ only, so it needs no plugins, just the port and where /api goes.
export default {
  preview: {
    port: Number(process.env.JOURNAL_WEB_PORT),
    strictPort: true,
    // The journal's backend, not the dev one on :8080, so dev and journal can run side by side.
    proxy: { '/api': process.env.JOURNAL_API_URL },
  },
};
