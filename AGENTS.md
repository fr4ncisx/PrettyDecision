# PrettyDecision engineering requirements

## Sources and synchronization

- Read `README.md`, the relevant `docs/specs/` and `docs/guides/`, and the connected implementation and tests before changing behavior. Resolve contradictions explicitly; never silently change game mechanics to match stale documentation.
- Keep `README.md` synchronized with the current project in the same change, including changes to game mechanics, controls, setup, commands, dependencies, and networking. Update the affected specs and guides as well. Describe implemented behavior and its limitations; do not present planned behavior as available.
- For every change, perform a mandatory documentation synchronization check before completion: compare the final implementation, public behavior, interfaces, assets, setup, commands, and tests affected by the change with `README.md`, the relevant `docs/specs/` and `docs/guides/`, and the project-specific facts and commands in this `AGENTS.md`. Inspect affected references and local links; update each stale document in the same change, or explicitly record why no documentation update was needed. Preserve unrelated guidance and user-owned changes.
- Recheck documentation after the final relevant edit. Report the documents checked and updated, the checks actually run, any unresolved discrepancies, and anything not verified. A documentation-only change must be checked directly against its cited source and links; do not claim that tests or builds prove documentation is synchronized.
- Keep the established Spanish documentation and Rioplatense product copy. Write new identifiers and this agent guidance in English.

## Architecture and code quality

- SOLID and Clean Code are mandatory for new and modified code. Keep responsibilities focused, names clear, contracts compatible, and dependencies directed through the existing boundaries. Apply the principles proportionally; do not add interfaces, layers, dependencies, or speculative flexibility without a concrete need.
- Keep canonical protocol types and pure game transitions in `shared/`; the Bun HTTP/WebSocket server owns authoritative state, validation, seats, timers, and Radmin restrictions. React owns forms, HUD, and client lifecycle; Phaser owns rendering and animation. Reuse the existing scene bridge and `GameClient`.
- Preserve production networking restrictions, two-seat behavior, turn and paddle visibility, drink lifecycles, and disconnect cleanup unless the requested feature changes them. A face-down note is a presentation state, not a confidentiality guarantee: submitted text is broadcast in shared state.
- Preserve asset keys and check every consumer before replacing art. `client/assets/` contains maintained assets; `scripts/build.ts` copies them into generated `dist/client/assets/` except `raw/`. Never maintain the replacement only in `dist/`. Check transparency, size, hit areas, shadows, and animation alignment in the game and lobby.
- **Strict `.webp` asset format**: Every maintained raster image asset in `client/assets/` MUST be stored strictly in `.webp` format (never commit or leave `.png`/`.jpg` duplicates in `client/assets/` outside `raw/`, and update every consumer such as `BootScene.ts` when adding assets).
- **Absolute prohibition against text rectangles on props**: Never draw rectangular boxes with text labels (e.g. Phaser `Rectangle` + `Text` button strips) to operate or label objects on the table. Always prefer proper interactive buttons: tactile illustrated hardware controls (buttons, knobs, LEDs, engraved icons) integrated directly into the prop—using an enlarged close-up inspection view when controls are small on the table—or semantic `<button>` elements in React when controls belong in the HUD.
- **Date-based CalVer versioning (`YYYY.M.D` / `VYYYYMMDD`)**: `package.json` `"version"` MUST use valid SemVer date format `YYYY.M.D` without leading zeros (e.g. `2026.12.3`), and `App.tsx` formats it via `formatDisplayVersion` as a subtle, non-intrusive `VYYYYMMDD` label (`V20261203`) in the bottom-right corner across both lobby and table. Every code change MUST update `package.json` `"version"` to the current date (`YYYY.M.D`).

## TDD and verification

- TDD is mandatory for new or changed logic and bug fixes: add a behavior or contract test, run it and confirm the expected failure, implement the smallest change, then rerun it and the affected suite. Use `bun:test` and existing tests; do not introduce another runner. If automation is impractical, explain why and provide a targeted reproduction and the remaining uncertainty.
- For asset, copy, documentation, and mechanical edits that leave logic unchanged, verify the result directly rather than writing tests that merely mirror file contents. Render and inspect visual edits in a real browser.
- After the final relevant edit, run `bun test` and `bun run build`. The build runs TypeScript checking and Bun bundling. There are currently no dedicated lint, formatter, SOLID, or documentation-drift checks; those requirements need explicit self-review and are not enforced by these commands.
- For visual changes, verify the lobby, both player perspectives, affected actions and animations, empty-seat cleanup, and desktop scaling from the 1920x1080 logical canvas. Use local development for repeatable two-client checks; never weaken production Radmin guards to enable testing.
- Report exact commands and outcomes, visual evidence, and anything unverified. Local loopback/WebSocket tests do not establish connectivity between two real Radmin VPN computers.

## Project commands

- `bun run dev`: compile minified (`linked` sourcemaps), rebuild on changes, auto-detect Radmin VPN (`26.0.0.0/8`) if connected, and enable `?seat=guest` locally.
- `bun test`: pure game transitions, native WebSocket/Radmin integration, and audio behavior.
- `bun run build`: `tsc --noEmit` followed by the client build into `dist/client`.

Do not initialize Git, create commits, publish, or alter unrelated files without user authorization.
