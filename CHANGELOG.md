# Changelog

All notable changes to this plugin are documented here.

The format is based on Keep a Changelog, and this plugin uses semantic versioning.

## [1.2.0] - 2026-12-27

### Added

- The skills now work in other agents that read the [Agent Skills](https://agentskills.io) format. Install them with `npx skills add mohitkale/shopify-devkit`.
- A portable `plugin.json`, and tests that check every skill against the format and run its script from a copy of the skill folder alone.

### Changed

- Four skills now say "shopify" in their name: `shopify-theme-init`, `shopify-theme-audit`, `shopify-admin-api-query`, and `find-deprecated-shopify-api`. Some agents choose a skill by its name alone, and `theme-init` also clashed with a WordPress skill. The old Claude Code commands, such as `/shopify-devkit:theme-init`, still work.
- The starter theme is now a folder of real files that the agent copies, instead of long examples it had to write out again.
- Scripts and reference files moved into the skills that use them. If you ran `scripts/find-deprecated-api.js` directly, it is now `skills/find-deprecated-shopify-api/scripts/find-deprecated-api.js`.
- Claude Code now asks before it runs the deprecated API finder. The rule that skipped this question used a path that only works in Claude Code.

## [1.1.0] - 2026-12-27

### Added

- `/shopify-devkit:find-deprecated-api` finds deprecated and removed Admin API calls, unsupported API versions, and REST Admin API use in an app, and names the replacement for each. It reads files only.

## [1.0.3] - 2026-12-27

### Fixed

- The deploy reminder said that `shopify app deploy` only creates a draft. It releases to users right away unless you add `--no-release`.
- Function examples used the deprecated Product Discount API and read `deliveryAddress` and `paymentMethods` from the wrong place. They now use the Discount API and current targets.
- The checkout extension example used the retired React package. It now uses Preact and web components, and no longer asks for Storefront API access it does not need.
- Admin API examples no longer use the deprecated `productUpdate(input:)`, `featuredImage`, `customer.email`, and `currentBulkOperation`.
- Admin API rate limits, Function limits, and the Shopify CLI's Node.js requirement now match the documentation.
- `/shopify-devkit:dev` no longer suggests a `--port` flag, which `shopify app dev` does not have.
- The full audit example no longer suggests escaping `product.description`, which would show HTML tags to customers.

### Changed

- New examples use API version `2026-10`.

## [1.0.2] - 2026-07-28

### Changed

- Removed personal email addresses from the distributable manifest, privacy policy, and license.
- Reworked the README into a product guide with a Claude workflow diagram, macOS and Windows ZIP installation instructions, and a Docker validation snapshot.
- Updated Function and Checkout UI extension guidance to use Shopify API version `2026-07` for new scaffolds.
- Replaced retired Rust Function guidance (`cargo-wasi`, `wasm32-wasi`, and legacy macros) with a current CLI-first workflow and `wasm32-unknown-unknown` build target.

### Added

- PostToolUse hook test cases for a Shopify build, a failed current Rust Wasm build, and unrelated command silence.

## [1.0.1] - 2026-04-19

### Added

- `PRIVACY.md` with data-handling disclosure for marketplace submission (Claude Code, local hooks, GitHub hosting, Anthropic product terms).

## [1.0.0] - 2026-04-18

### Added

- Initial release.
- Skill `theme-init`: scaffold a Shopify Online Store 2.0 theme directory with config, layout, sections, snippets, templates, and blocks.
- Skill `liquid-section`: generate a Liquid section with settings schema, blocks, and presets.
- Skill `shopify-function`: scaffold a Shopify Function for product discount, cart transform, delivery customization, or payment customization, in Rust or JavaScript.
- Skill `checkout-ui-ext`: scaffold a checkout UI extension with extension.toml and a React entry point.
- Skill `theme-audit`: audit a theme for render-blocking Liquid, missing asset_url filters, XSS from unescaped output, oversized images, excessive sections, and missing form accessibility.
- Skill `admin-api-query`: generate idiomatic GraphQL queries and mutations for the Shopify Admin API with cursor pagination and fragments.
- Agent `liquid-author`: specialized Liquid template author.
- Agent `shopify-function-author`: specialized Shopify Functions author.
- Command `doctor`: real toolchain check. Reports Shopify CLI version, Node and npm versions, Rust and cargo versions, and whether the `wasm32-wasi` target is installed.
- Hook `session-start`: Node.js detector that inspects cwd for `shopify.app.toml`, `shopify.theme.toml`, the Online Store 2.0 theme layout, or subdirectories under `extensions/` containing `shopify.extension.toml`. Injects a one-line context note so Claude knows which skills apply.
- Command `dev`: starts `shopify app dev` with port-conflict recovery, tunnel URL extraction, and common first-run failure hints.
- Hook `post-tool-use`: PostToolUse hook that reacts to `shopify app build`, `shopify app deploy`, `shopify theme push`, and `cargo wasi build` with a short follow-up note covering wasm size limits, draft-first deploy flow, and common Rust build failures.
- Tests: `tests/run.js` with fixture directories that invoke the SessionStart hook against synthetic cwds and assert expected output.
- CI: `.github/workflows/validate.yml` runs required-file checks, plugin.json parse, skill/agent/command frontmatter, hook script syntax, em-dash scan, and the hook fixture tests on every push and PR.
- Reference file `reference/function-api-limits.md`: documents Shopify Function runtime constraints (128 KB input/output, 5 ms billed time, 11 M fuel, no network, allowed and blocked APIs per language, input query and output schema rules). Read by `shopify-function` on-demand only.
- Command `full-audit`: opt-in workflow command that chains doctor, theme-audit, and extension-toml checks into one combined report. Read-only.
