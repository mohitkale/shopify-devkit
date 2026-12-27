---
name: shopify-function
description: Scaffold a Shopify Function (product discount, cart transform, delivery customization, or payment customization) in Rust or JavaScript. Generates shopify.extension.toml, the input GraphQL query, and the run entry point. Use when the user asks to create a Shopify Function, a product discount function, a cart transform, a delivery customization, or a payment customization.
argument-hint: "[type] [language]"
allowed-tools: Read Write Edit Glob Bash(shopify app generate extension *) Bash(shopify app function typegen *) Bash(shopify app build *)
---

# Scaffold a Shopify Function

Create a Shopify Function extension from the installed Shopify CLI template, then make the requested implementation in its `shopify.extension.toml`, input GraphQL query, and source entry point. The CLI template is the source of truth for package versions, target names, and generated type bindings.

## Inputs

`$ARGUMENTS` takes an optional type and language: `<type> <language>`.

- Types: `product-discount`, `cart-transform`, `delivery-customization`, `payment-customization`.
- Languages: `rust` or `javascript`.

## Workflow

1. If type is missing, ask: "What type of Shopify Function do you want: product discount, cart transform, delivery customization, or payment customization?"
2. If language is missing, ask: "Rust or JavaScript?"
3. Confirm the parent Shopify app directory. Functions live under `extensions/<function-name>/`.
4. Ask for a function handle in kebab-case (for example `volume-discount`).
5. Confirm before running the Shopify CLI generator. From the app root, run `shopify app generate extension`, choose the requested Function API and language, and use the requested handle. Never overwrite an existing extension directory.
6. Read the generated `shopify.extension.toml`, `Cargo.toml` or `package.json`, input query, and source files before editing. Keep their package versions and build configuration unless the installed CLI has generated an invalid file.
7. Announce each requested file change. Fetch only the GraphQL fields used by the implementation, write the no-op result explicitly, and keep the generated target/export names intact.
8. Run `shopify app function typegen` and `shopify app build` only after the user approves the generated writes. Report build errors without deploying.

## shopify.extension.toml (shared)

```toml
api_version = "2026-10"

[[extensions]]
name = "Volume discount"
handle = "volume-discount"
type = "function"

  [[extensions.targeting]]
  target = "cart.lines.discounts.generate.run"
  input_query = "src/cart_lines_discounts_generate_run.graphql"
  export = "cart_lines_discounts_generate_run"

  [extensions.build]
  command = "cargo build --target=wasm32-unknown-unknown --release"
  path = "target/wasm32-unknown-unknown/release/volume_discount.wasm"
  watch = ["src/**/*.rs"]

  [extensions.ui.paths]
  create = "/products"
  details = "/products"
```

Replace the `target` line per function type:

- Product or order discount: `cart.lines.discounts.generate.run`
- Shipping discount: `cart.delivery-options.discounts.generate.run`
- Cart transform: `cart.transform.run`
- Delivery customization: `cart.delivery-options.transform.run`
- Payment customization: `cart.payment-methods.transform.run`

The separate Product, Order, and Shipping Discount APIs (`purchase.product-discount.run` and similar) are [deprecated and merged into the Discount API](https://shopify.dev/docs/api/functions/latest/discount#migrate-from-deprecated-discount-function-apis). If an existing function uses them, tell the user and offer to migrate it.

For JavaScript, remove the `[extensions.build]` block, because Shopify CLI builds any function that has `src/index.js`. Write the `export` value in kebab-case, for example `cart-lines-discounts-generate-run`.

## Input query

Each target has its own query file, named by the generator. An input query has a [maximum cost of 30 and a maximum size of 3000 bytes](https://shopify.dev/docs/api/functions/latest#input-query-limits).

Product discount:

```graphql
query RunInput {
  cart {
    lines {
      id
      quantity
      merchandise {
        __typename
        ... on ProductVariant {
          id
          product {
            id
          }
        }
      }
    }
  }
  discount {
    discountClasses
    metafield(namespace: "$app", key: "function-configuration") {
      jsonValue
    }
  }
}
```

Cart transform:

```graphql
query RunInput {
  cart {
    lines {
      id
      quantity
      merchandise {
        __typename
        ... on ProductVariant {
          id
          product {
            id
          }
        }
      }
    }
  }
}
```

Delivery customization:

```graphql
query RunInput {
  cart {
    deliveryGroups {
      id
      deliveryAddress {
        countryCode
        provinceCode
        zip
      }
      deliveryOptions {
        handle
        title
      }
    }
  }
}
```

Payment customization:

```graphql
query RunInput {
  cart {
    cost {
      totalAmount {
        amount
        currencyCode
      }
    }
  }
  paymentMethods {
    id
    name
  }
}
```

## Rust implementation contract

Use the Rust source and `Cargo.toml` emitted by the current Shopify CLI. Do not replace it with the retired `generate_types!` / `shopify_function_target` API. Current templates use version 2 or later of the `shopify_function` crate, which [needs Shopify CLI 3.85 or later](https://shopify.dev/docs/apps/build/functions/programming-languages/rust-for-functions). If the generated source targets an older crate or the app is being migrated, stop and use Shopify's current migration guide before changing logic.

For a current Rust template, the function module is built with `cargo build --target=wasm32-unknown-unknown --release`; `cargo-wasi` and the `wasm32-wasi` target are retired for current Rust toolchains. The Shopify CLI optimizes the Wasm module during app builds.

## Example JavaScript target: `src/cart_lines_discounts_generate_run.js`

```javascript
import { DiscountClass, ProductDiscountSelectionStrategy } from "../generated/api";

const NO_DISCOUNT = { operations: [] };

export function cartLinesDiscountsGenerateRun(input) {
  if (!input.discount.discountClasses.includes(DiscountClass.Product)) return NO_DISCOUNT;

  const config = input.discount.metafield?.jsonValue ?? {};
  const minQuantity = Number.isFinite(config.minQuantity) ? config.minQuantity : 3;
  const percentage = Number.isFinite(config.percentage) ? config.percentage : 10;

  const targets = input.cart.lines
    .filter((line) => line.quantity >= minQuantity)
    .filter((line) => line.merchandise.__typename === "ProductVariant")
    .map((line) => ({ cartLine: { id: line.id } }));

  if (targets.length === 0) return NO_DISCOUNT;

  return {
    operations: [
      {
        productDiscountsAdd: {
          candidates: [
            {
              message: `${percentage}% volume discount`,
              targets,
              value: { percentage: { value: percentage } },
            },
          ],
          selectionStrategy: ProductDiscountSelectionStrategy.First,
        },
      },
    ],
  };
}
```

`src/index.js` must export every target function:

```javascript
export * from "./cart_lines_discounts_generate_run";
```

Shopify recommends Rust for production. JavaScript functions reach the instruction limit sooner, especially with large carts.

## package.json for JavaScript

Keep the `package.json` that the CLI generates. Check two things in an older project:

- `@shopify/shopify_function` is [version 2.0.0 or higher](https://shopify.dev/docs/apps/build/functions/programming-languages/javascript-for-functions).
- It has a `codegen` section. Without one, type generation cannot find its configuration.

Do not add `javy-cli`. That package is deprecated, and Shopify CLI runs Javy itself.

## Build and deploy commands

Generate the input and output types first. Running `shopify app function typegen` produces `schema.graphql` at the extension root and the `generated/` directory of typed bindings that both the Rust macro and the JavaScript import path rely on. Without it, the build fails with "schema.graphql not found" or a missing module error on `../generated/api`.

For Rust, install the current Wasm target once:

```bash
rustup target add wasm32-unknown-unknown
```

For every language, from the app root:

```bash
shopify app function typegen
shopify app build
```

`shopify app deploy` [creates a version and releases it to users](https://shopify.dev/docs/api/shopify-cli/app/app-deploy) at once. Suggest it only after the user has tested on a development store. To create the version without releasing it, use `shopify app deploy --no-release`.

## Reference

When debugging a function that was rejected, throttled, or truncated in production, consult `reference/function-api-limits.md` in the plugin root. It documents the current package and build guidance plus input/output, sandbox, and schema considerations. Read on-demand only when a function misbehaves.

## Do not

- Do not use `api_version = "latest"`. Pin a specific API version.
- Do not put business logic in the input query. Fetch only the fields the function needs. For carts with up to 200 lines, Shopify limits the input to 128 kB and the output to 40 kB.
- Do not call external HTTP endpoints from a function. Network access is [limited to custom apps on Enterprise stores](https://shopify.dev/docs/api/functions/latest#fetch-target-limited-access). Use metafields instead.
- Do not use random numbers or the current time. Shopify does not allow them in functions.
- Do not commit `generated/` directories or `target/` builds.
