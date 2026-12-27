---
name: find-deprecated-shopify-api
description: Find deprecated, removed, and legacy Shopify Admin API calls in an app and suggest the replacement for each. Use this when the user wants to upgrade the Admin API version, asks what a new API version will break, gets a deprecated API alert from Shopify, or wants to move from the REST Admin API to GraphQL. Reads code only and never connects to a store.
allowed-tools: Read Glob Grep
---

# Find deprecated Admin API calls

Show which Admin API calls in the user's app need to change, and what to use instead. This is a read-only check. It needs Node.js, but no store or access token.

## Inputs

You need the app folder. If the user did not name one, use the current folder when it has a `shopify.app.toml` file or a `package.json` or `Gemfile` that names a Shopify package. Otherwise ask.

## Workflow

1. Run the script. The script is in this skill's folder. Replace `<skill-folder>` with the full path of the folder that holds this file, and run it from the user's project so that relative paths still work:

```bash
node "<skill-folder>/scripts/find-deprecated-api.js" <app-folder>
```

2. Show the report. Do not leave out rows.
3. For each row under "Fix now" and "Replace", open the file and the linked documentation page, then suggest the smallest change. The replacement often has a different shape: `featuredMedia` returns a media object, not an image. Update the code that reads the response too.
4. If a suggested replacement is itself deprecated, follow the chain to the current one.
5. For files listed in the notes as having queries for another API, or as unreadable, read them and check by hand.
6. For "REST" rows, use the [REST to GraphQL guide](https://shopify.dev/docs/apps/build/graphql/migrate). Suggest an order of work instead of rewriting everything at once.
7. Do not edit files unless the user asks. After edits, run the script again.

## How to read the levels

| Level | Meaning |
| --- | --- |
| Fix now | The call is not in the current API version, or the app uses an API version that Shopify no longer supports |
| Replace | The call works but is deprecated |
| Plan | A legacy API, or an API version whose support ends within 90 days |

Shopify [answers an unsupported version with the oldest supported one](https://shopify.dev/docs/api/usage/versioning), so an app can break without any change to its code.

## Limits

- The script compares the code with one version of Shopify's schema, which the report names. If the notes say a newer version is out, read its release notes as well.
- It does not check input object fields, enum values, webhook payloads, or queries built from several strings.
- A clean report does not prove that the app works. The user should test on a development store, and check the app's [alerts in the Dev Dashboard](https://shopify.dev/docs/apps/build/dev-dashboard/monitoring-and-logs#alert-statuses), which show the deprecated calls the live app really makes.

## Do not

- Do not run queries against a store.
- Do not change the API version in the user's app before the calls under "Fix now" are resolved.
