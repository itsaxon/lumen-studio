# Claude Code Instructions

Follow all rules in [AGENTS.md](./AGENTS.md).

In particular, whenever publishing or pushing Studio images (`gallery/private/`) to the online Showcase (`showcase` branch `gallery/public/`):

1. **Never** merge same-prompt works in local Studio (`gallery/private/`).
2. **Always** merge identical-prompt works into a single entry with `variants[]` when publishing to `showcase` by running `pnpm showcase:publish --private-dir <main-repo>/gallery/private --public-dir <showcase-worktree>/gallery/public`.
3. Ensure Git LFS is active when committing media assets to `showcase`, and never commit `gallery/public/` media onto `main`.
