#!/usr/bin/env node
"use strict";

// For maintainers: rebuilds admin-api-data.json from Shopify's published Admin API schemas.
// Usage: node scripts/update-admin-api-data.js 2026-01 2026-04 2026-07 2026-10 2027-01
// List every supported version, oldest first, then the release candidate.

const fs = require("fs");
const path = require("path");

const OUTPUT = path.join(__dirname, "..", "skills", "find-deprecated-shopify-api", "scripts", "admin-api-data.json");
const ENDPOINT = "https://shopify.dev/admin-graphql-direct-proxy";
const QUERY = `{ __schema { types { name kind fields(includeDeprecated: true) {
  name isDeprecated deprecationReason type { ...T }
  args(includeDeprecated: true) { name isDeprecated deprecationReason }
} } } }
fragment T on __Type { kind name ofType { kind name ofType { kind name ofType { kind name ofType { kind name } } } } }`;
const SELECTABLE = new Set(["OBJECT", "INTERFACE", "UNION"]);
const ROOTS = ["Mutation", "QueryRoot"];

async function load(version) {
  const response = await fetch(`${ENDPOINT}/${version}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query: QUERY })
  });
  const { data } = await response.json();
  if (!data) throw new Error(`Shopify returned no schema for ${version}`);
  return new Map(data.__schema.types
    .filter(t => SELECTABLE.has(t.kind) && !t.name.startsWith("__"))
    .map(t => [t.name, { kind: t.kind, fields: new Map((t.fields || []).map(f => [f.name, f])) }]));
}

const baseType = type => (type.ofType ? baseType(type.ofType) : type);
const clean = reason => (reason || "").replace(/\s+/g, " ").trim();
const nested = (target, ...keys) => keys.reduce((o, k) => (o[k] = o[k] || {}), target);

// Shopify keeps a version available for one year, until the 16th of its release month.
const lastDay = version => `${Number(version.slice(0, 4)) + 1}${version.slice(4)}-16`;

function removedFields(schemas, versions) {
  const removed = {};
  for (let i = 1; i < versions.length; i++) {
    for (const [name, type] of schemas[i - 1]) {
      const later = schemas[i].get(name);
      if (!later) continue;
      for (const [field, info] of type.fields) {
        if (!later.fields.has(field)) nested(removed, name)[field] = [versions[i], clean(info.deprecationReason)];
      }
    }
  }
  return removed;
}

async function main() {
  const versions = process.argv.slice(2);
  if (versions.length < 2 || !versions.every(v => /^\d{4}-(01|04|07|10)$/.test(v))) {
    throw new Error("List the supported versions, oldest first, then the release candidate");
  }
  const schemas = await Promise.all(versions.map(load));
  const latest = schemas[schemas.length - 2];

  const deprecated = {};
  const deprecatedArgs = {};
  const links = {};
  const counts = {};
  for (const [name, type] of latest) {
    for (const [field, info] of type.fields) {
      if (info.isDeprecated) nested(deprecated, name)[field] = clean(info.deprecationReason);
      for (const arg of info.args) {
        if (arg.isDeprecated) nested(deprecatedArgs, name, field)[arg.name] = clean(arg.deprecationReason);
      }
      const target = baseType(info.type);
      if (!SELECTABLE.has(target.kind)) continue;
      nested(links, name)[field] = target.name;
      nested(counts, field)[target.name] = (counts[field][target.name] || 0) + 1;
    }
  }

  // Most fields lead to the same type everywhere, so store that once and list the exceptions.
  const usual = {};
  for (const [field, types] of Object.entries(counts)) {
    usual[field] = Object.entries(types).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0];
  }
  const exceptions = {};
  for (const [name, type] of latest) {
    for (const field of type.fields.keys()) {
      const target = (links[name] || {})[field] || "";
      if (field in usual && usual[field] !== target) nested(exceptions, name)[field] = target;
    }
  }

  const data = {
    source: ENDPOINT,
    latest: versions[versions.length - 2],
    releaseCandidate: versions[versions.length - 1],
    supportedUntil: Object.fromEntries(versions.map(v => [v, lastDay(v)])),
    interfaces: [...latest].filter(([, t]) => t.kind === "INTERFACE").map(([name]) => name),
    roots: Object.fromEntries(ROOTS.map(r => [r, [...latest.get(r).fields.keys()]])),
    removed: removedFields(schemas, versions),
    deprecated,
    deprecatedArgs,
    usual,
    exceptions
  };
  const lines = Object.entries(data).map(([key, value]) => {
    const isMap = value && typeof value === "object" && !Array.isArray(value) && !["usual", "supportedUntil"].includes(key);
    const body = isMap
      ? `{\n${Object.entries(value).map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`).join(",\n")}\n}`
      : JSON.stringify(value);
    return `${JSON.stringify(key)}:${body}`;
  });
  fs.writeFileSync(OUTPUT, `{\n${lines.join(",\n")}\n}\n`);
  console.log(`Wrote data for ${data.latest}: ${Object.values(deprecated).reduce((n, f) => n + Object.keys(f).length, 0)} deprecated fields`);
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
