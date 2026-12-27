---
name: shopify-theme-init
description: Scaffold a Shopify Online Store 2.0 theme directory with the full folder layout (assets, config, layout, locales, sections, snippets, templates, blocks), a starter settings_schema.json, and a working layout/theme.liquid. Use when the user asks to start a new Shopify theme, create an OS 2.0 theme skeleton, or initialize a Shopify theme project.
allowed-tools: Read Write Glob
---

# Scaffold a Shopify Online Store 2.0 theme

Create a Shopify Online Store 2.0 theme with the canonical folder layout, a usable `settings_schema.json`, and a valid `layout/theme.liquid`. The output passes `shopify theme check` with zero errors.

## Inputs

You need a theme name. If the user did not give one, ask. Use a kebab-case slug for the folder name (for example `my-store-theme`).

## Workflow

1. Confirm the target directory with the user. Default to `./<theme-name>` under the current working directory.
2. Check whether the target directory already contains a theme (look for `config/settings_schema.json`). If it does, ask before overwriting.
3. Tell the user which files you will add.
4. Copy the starter files listed in the layout below.
5. After writing, print the Shopify CLI commands to serve and push the theme.

## Required folder layout

```
<theme-name>/
  assets/
    theme.css
    theme.js
  blocks/
    text.liquid
  config/
    settings_schema.json
    settings_data.json
  layout/
    theme.liquid
  locales/
    en.default.json
  sections/
    header.liquid
    footer.liquid
    header-group.json
    footer-group.json
    main-index.liquid
    main-product.liquid
    main-collection.liquid
    main-page.liquid
    main-cart.liquid
    main-404.liquid
  snippets/
    meta-tags.liquid
  templates/
    index.json
    product.json
    collection.json
    page.json
    404.json
    cart.json
```

Every section referenced by a JSON template or a section group file must exist as a `.liquid` file in `sections/`. Every `main-*.liquid` file below is the default body for its template. Every group JSON file lists the sections that render inside the group tag in `layout/theme.liquid`.

## Starter files

Every file in the layout above is ready in `assets/starter-theme/` in this skill's folder. Copy that folder's contents to the target directory, then set `theme_name` and `theme_author` in `config/settings_schema.json`. Do not write the files again from memory.

Every translation key that a section uses with the `| t` filter must exist in `locales/en.default.json`. Otherwise `shopify theme check` warns with `TranslationKeyExists`. Keep that file up to date when you add sections.

## Next steps to print to the user

```bash
cd <theme-name>
shopify theme dev
```

To push to a development store:

```bash
shopify theme push --development
```

## Do not

- Do not include `node_modules`, a package.json, or any build tooling. Online Store 2.0 themes do not need them.
- Do not hardcode shop names, domains, or access tokens in any file.
- Do not add templates with a `.liquid` extension when a JSON template is required for OS 2.0 sections.
- Do not overwrite an existing theme without explicit user confirmation.
