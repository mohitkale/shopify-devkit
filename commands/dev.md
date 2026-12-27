---
description: Start the Shopify app dev server, with help for port conflicts and slow tunnels. Runs `shopify app dev` and watches for common first-run failures (port in use, unlinked app, missing CLI).
argument-hint: "[--store <domain>]"
allowed-tools: Bash(shopify app dev *) Bash(shopify app info *) Bash(shopify version *) Bash(netstat *) Bash(lsof *) Read
---

# Start the Shopify app dev server

Run `shopify app dev`, handle the common first-run failures, and surface the preview URL once it prints.

## Inputs

`$ARGUMENTS` can include any [`shopify app dev` flag](https://shopify.dev/docs/api/shopify-cli/app/app-dev), such as `--store <domain>`. There is no `--port` flag. Use `--localhost-port` together with `--use-localhost`, or `--theme-app-extension-port` for theme app extensions.

## Pre-flight

1. Confirm Shopify CLI is installed:

```bash
shopify version 2>&1
```

If missing, stop and suggest `npm install -g @shopify/cli@latest`. Do not proceed.

2. Confirm the cwd is a Shopify app root. Read `shopify.app.toml`:

If the file is missing, stop and suggest running this command from the app root, or running `shopify app init` first.

3. Show the current app config so the user confirms which store they are about to bind to:

```bash
shopify app info 2>&1 | head -20
```

## Run

```bash
shopify app dev
```

Add the flags the user passed.

## Watch for common failures

- **Port already in use**: the CLI names the port in its error. The fix is to stop whatever is on that port or choose another one with the flags above. On Linux or macOS, show what is holding the port:
  ```bash
  lsof -i :<port> 2>&1
  ```
  On Windows:
  ```bash
  netstat -ano | findstr :<port>
  ```

- **App not linked to a Partner org**: CLI prints `No apps found for the current account`. Suggest `shopify auth logout` then re-run.

- **Tunnel URL not printed within 60s**: the Cloudflare tunnel can be slow. Tell the user to be patient and try `shopify app dev --tunnel-url <custom>` if they have a stable tunnel already running.

## On success

Extract the preview URL from the CLI output (look for `Preview URL:` or `App URL:` lines) and print:

```
Shopify app dev is running.
Preview URL:  <url>
Install URL:  <url>

Next:
- Open the preview URL in a browser logged into the dev store.
- `/shopify-devkit:shopify-theme-audit ./` can be run in parallel for Liquid and accessibility issues.
- Press Ctrl+C in the dev terminal to stop.
```

## Do not

- Do not run `shopify app deploy` or any publish-level command. This is for local dev only.
- Do not print the Shopify access token. The CLI may log it to the terminal; if it appears, warn the user and do not echo it back.
- Do not kill processes holding a port without user confirmation. Report the PID and command and let the user decide.
