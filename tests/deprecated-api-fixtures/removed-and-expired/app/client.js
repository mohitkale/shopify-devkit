import { ApiVersion } from "@shopify/shopify-api";

export const shopify = { apiVersion: ApiVersion.October25 };

export const endpoint = (shop) => `https://${shop}/admin/api/2026-01/graphql.json`;

export const schedule = (admin) => admin.graphql(`#graphql
  mutation Schedule($input: InventorySetScheduledChangesInput!) {
    inventorySetScheduledChanges(input: $input) { userErrors { message } }
  }`);

export const variant = (admin) => admin.graphql(`#graphql
  mutation Variant($input: ProductVariantInput!) {
    productVariantUpdate(input: $input) { userErrors { message } }
  }`);

export const broken = (admin) => admin.graphql(`#graphql
  query Broken { shop { name }`);
