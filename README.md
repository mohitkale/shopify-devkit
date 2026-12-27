# Shopify DevKit

Ship Shopify work with more confidence. Shopify DevKit gives Claude Code, and [other agents](#other-agents), practical workflows with guardrails for the work that tends to be expensive to get wrong: theme changes, Liquid sections, Functions, checkout extensions, and Admin API queries.

It does not connect to your store, deploy code, or read secrets on its own. It helps you plan, scaffold, inspect, and verify work locally, keeping the final decision with you.

## Install

In a terminal:

```bash
claude plugin marketplace add mohitkale/shopify-devkit
claude plugin install shopify-devkit@shopify-devkit-marketplace
```

Then open a theme or app folder in Claude Code and try a read-only check:

```text
/shopify-devkit:shopify-theme-audit ./
```

You can also install from inside Claude Code with `/plugin marketplace add mohitkale/shopify-devkit`, `/plugin install shopify-devkit@shopify-devkit-marketplace`, and `/reload-plugins`.

The full plugin is for **Claude Code** on macOS and Windows. To try it for one session without installing, see [Load from a GitHub ZIP](#load-from-a-github-zip).

### Other agents

The skills use the open [Agent Skills](https://agentskills.io) format, so other agents that support it, such as Codex and Cursor, can use them too. From your project folder:

```bash
npx skills add mohitkale/shopify-devkit
```

Then ask in plain words, for example "Audit this Shopify theme." To get one skill only, add `--skill shopify-theme-audit`.

This adds the skills. The commands, agents, and automatic hints are part of the Claude Code plugin. The package follows the format, and each skill is tested on its own outside the plugin, but it has not been tested in Codex or Cursor yet.

![Docker validation snapshot](docs/assets/docker-validation.svg)

## Where it helps

In other agents, use the part after the colon as the skill name.

| When you need to… | Start here | What you get |
| --- | --- | --- |
| Launch a clean Online Store 2.0 foundation | `/shopify-devkit:shopify-theme-init` | A conventional theme layout Claude can extend safely |
| Add a merchant-editable storefront feature | `/shopify-devkit:liquid-section` | Liquid, schema, blocks, presets, and accessibility-minded defaults |
| Review a theme before a release | `/shopify-devkit:shopify-theme-audit` | A read-only list of performance, escaping, and form-accessibility risks |
| Add checkout behavior | `/shopify-devkit:checkout-ui-ext` | A CLI-aligned extension workflow that respects checkout capabilities |
| Build a discount or customization rule | `/shopify-devkit:shopify-function` | A current CLI-first path for Functions, type generation, and local builds |
| Prepare an app for a new API version | `/shopify-devkit:find-deprecated-shopify-api` | Deprecated and removed Admin API calls, with the replacement and file for each |
| Write a safe Admin GraphQL operation | `/shopify-devkit:shopify-admin-api-query` | A minimal, paginated query or mutation with scopes and user errors |

## The experience

```mermaid
flowchart LR
  A[Describe the Shopify outcome] --> B{Choose a workflow}
  B --> C[Theme or Liquid]
  B --> D[Function or checkout UI]
  B --> E[Admin API query]
  C --> F[Review generated files]
  D --> G[Generate with Shopify CLI]
  E --> F
  G --> H[Typegen and local build]
  F --> I[Approve the next change]
  H --> I
  I --> J[Preview or deploy with your normal Shopify controls]
```

The plugin also detects a Shopify app or theme when a Claude Code session starts and suggests the most relevant command. After a Shopify build, deploy, or theme push command, it adds a short next-step reminder. These hooks run locally and are silent outside a Shopify project.

## Load from a GitHub ZIP

A GitHub ZIP can be loaded directly for a session; no unzip step is needed.

1. On the repository’s **Releases** page, download the `shopify-devkit-1.2.0.zip` asset. If you use GitHub’s **Code → Download ZIP** instead, use the downloaded archive name in the commands below.
2. Open Terminal on macOS or PowerShell on Windows.
3. Start Claude Code with the ZIP.

macOS:

```bash
claude --plugin-dir "$HOME/Downloads/shopify-devkit-1.2.0.zip"
```

Windows PowerShell:

```powershell
claude --plugin-dir "$HOME\Downloads\shopify-devkit-1.2.0.zip"
```

For a local checkout instead of a ZIP:

```bash
claude --plugin-dir /path/to/shopify-devkit
```

`--plugin-dir` loads the plugin for that Claude Code session. For an install that stays available and receives updates, use the marketplace commands in [Install](#install). The Claude web and desktop chat apps do not use the Claude Code `--plugin-dir` installation flow; this repository is not an MCP server or a standalone Shopify app.

## A useful first session

From a Shopify app or theme directory, ask Claude:

```text
Run /shopify-devkit:doctor, then give me a read-only release audit of this theme.
```

Or choose an outcome:

```text
Use /shopify-devkit:liquid-section to add a merchant-editable featured collection.
Use /shopify-devkit:shopify-function to create a volume discount in Rust.
Use /shopify-devkit:shopify-admin-api-query to list recently updated products with variants.
```

### Find deprecated Admin API calls

Run this in an app folder:

```text
/shopify-devkit:find-deprecated-shopify-api ./
```

It follows each GraphQL query through the types in Shopify's published schema, so it can tell `ProductVariant.image`, which is deprecated, from `LineItem.image`, which is not. Part of a real report on a test app:

| Call | What to do | Where |
| --- | --- | --- |
| `productUpdate(input:)` | Use `product` instead. | `update.js:5` |
| `Product.featuredImage` | Use `featuredMedia` instead. | `update.js:18` |
| `Customer.email` | Use `defaultEmailAddress.emailAddress` instead. | `orders.graphql:4` |

It covers GraphQL in JavaScript, TypeScript, Ruby, Python, PHP, and `.graphql` files, and never connects to a store. You can also run it without Claude, for example in CI. It exits with code 1 when a call or API version no longer works:

```bash
node skills/find-deprecated-shopify-api/scripts/find-deprecated-api.js /path/to/app
```

For checkout UI extensions and Shopify Functions, the plugin starts from the **installed Shopify CLI generator** instead of freezing old templates. This matters because Shopify targets, packages, and function APIs change over time. It keeps the generated project aligned with your local CLI and asks before writing or building.

## Built-in guardrails

- No agent enforces a safety rule automatically here. The rules are written in each skill as instructions, so they apply in every agent. The hooks in the Claude Code plugin add short hints and block nothing.
- Audits are read-only; they report risks without changing merchant code.
- Destructive, overwrite, deploy, and publish actions require explicit direction.
- The plugin does not print Shopify tokens or `.env` values.
- Checkout capabilities are opt-in and called out before use.
- Function and extension API versions are pinned. New examples use Shopify `2026-10`; existing apps retain their own generated version until deliberately upgraded.

## What was verified

Version 1.2.0 was checked against the Shopify documentation and the published Admin API schema for `2026-10` in December 2026. Its hook and advice tests run on every pull request.

Version 1.0.2 was validated with Claude Code 2.1.206 and Docker Desktop using a clean Node 20 container. The container ran the session-start and post-tool hook cases, JavaScript syntax checks, and manifest field checks. The Docker output shown above is from that run.

The verification is intentionally local and lightweight. It does not authenticate to Shopify, open a tunnel, access a merchant store, or deploy an app. Before publishing Shopify code, run the CLI build and test it in a development store.

## Requirements

- Claude Code 2.0 or newer.
- Node.js 18 or newer for the optional local hooks and `/shopify-devkit:find-deprecated-shopify-api`. Without Node, the other skills and commands still work.
- Shopify CLI 3.85 or later, with Node.js 22.12 or later, for scaffolding, local development, builds, and deployment.
- For current Rust Functions: Rust with `wasm32-unknown-unknown` (`rustup target add wasm32-unknown-unknown`).

## Privacy and support

The plugin runs locally. See [PRIVACY.md](PRIVACY.md) for details. For support or feature requests, open a [GitHub issue](https://github.com/mohitkale/shopify-devkit/issues).

## License

MIT. See [LICENSE](LICENSE).
