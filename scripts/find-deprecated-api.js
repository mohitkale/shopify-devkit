#!/usr/bin/env node
"use strict";

// Finds deprecated, removed, and legacy Shopify Admin API calls in an app's source code.
// It reads files only. It does not run the app, contact a store, or change anything.

const fs = require("fs");
const path = require("path");
const DATA = require("./admin-api-data.json");

const DOCS = "https://shopify.dev/docs/api";
const USAGE = "Usage: node find-deprecated-api.js <app-folder> [--today YYYY-MM-DD]";
const SKIP_FOLDERS = new Set(["node_modules", "vendor", "bower_components", "dist", "build", "coverage", "tmp", "log"]);
const GRAPHQL_FILES = new Set([".graphql", ".gql"]);
const CODE_FILES = new Set([".js", ".jsx", ".ts", ".tsx", ".mjs", ".cjs", ".mts", ".cts", ".vue", ".svelte", ".rb", ".erb", ".py", ".php", ".go", ".java", ".kt", ".cs", ".rs", ".ex", ".exs"]);
const CONFIG_FILES = new Set([".toml", ".json", ".yml", ".yaml"]);
const GENERATED = /\.min\.js$|\.d\.ts$|\.generated\.\w+$|(?:^|\/)(?:package-lock|[\w.-]*schema)\.(?:json|graphql)$/i;
const MAX_BYTES = 1024 * 1024;
const MONTHS = { January: "01", April: "04", July: "07", October: "10" };

const ADMIN = /\badmin\.graphql\b|\/admin\/api\/|X-Shopify-Access-Token|clients\.Graphql\b|Clients::Graphql::Admin|createAdminApiClient|authenticate\.admin/i;
const OTHER_API = /\bstorefront\.(?:graphql|query|mutate)\b|X-Shopify-Storefront|Shopify-Storefront-Private-Token|createStorefront(?:Api)?Client|@shopify\/hydrogen|\bcustomerAccount\.(?:query|mutate)\b|\bshopify\.query\(|clients\.Storefront\b|shopify:\/{2,3}storefront|Clients::Graphql::Storefront/i;

const VERSION_PATTERNS = [
  /\/api\/(\d{4}-\d{2})\//g,
  /\bapi_?version["']?\s*[:=]\s*["'](\d{4}-\d{2})["']/gi,
  /\bApiVersion\.(January|April|July|October)(\d{2})\b/g
];
const REST_PATTERNS = [
  [/\/admin\/api\/[^/\s"'`]+\/(?!graphql\.json)[\w/${}.:#-]*?\.json/g, "Direct REST request"],
  [/\badmin\.rest\b/g, "`admin.rest`"],
  [/\bclients\.Rest\b/g, "`clients.Rest`"],
  [/@shopify\/shopify-api\/rest\/admin\/[\w-]+/g, "REST resource classes"],
  [/\bClients::Rest::Admin\b/g, "`Clients::Rest::Admin`"]
];

class Unreadable extends Error {}

function parseArgs(argv) {
  const options = { today: new Date().toISOString().slice(0, 10) };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--today" && /^\d{4}-\d{2}-\d{2}$/.test(argv[i + 1] || "")) options.today = argv[++i];
    else if (!argv[i].startsWith("-") && !options.root) options.root = argv[i];
    else return null;
  }
  return options.root && fs.existsSync(options.root) && fs.statSync(options.root).isDirectory() ? options : null;
}

function* sourceFiles(root, dir = "") {
  for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
    const rel = path.posix.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!entry.name.startsWith(".") && !SKIP_FOLDERS.has(entry.name)) yield* sourceFiles(root, rel);
    } else if (entry.isFile() && !GENERATED.test(rel)) {
      const ext = path.extname(entry.name).toLowerCase();
      const known = GRAPHQL_FILES.has(ext) || CODE_FILES.has(ext) || CONFIG_FILES.has(ext);
      if (known && fs.statSync(path.join(root, rel)).size <= MAX_BYTES) yield { rel, ext };
    }
  }
}

// Splits GraphQL into tokens, up to the brace that closes the first selection set.
function tokenize(text, start) {
  const tokens = [];
  let depth = 0;
  let i = start;
  while (i < text.length) {
    const rest = text.slice(i, i + 3);
    if (rest.startsWith("${")) {
      let braces = 1;
      for (i += 2; i < text.length && braces > 0; i++) braces += { "{": 1, "}": -1 }[text[i]] || 0;
    } else if (text[i] === "#") {
      while (i < text.length && text[i] !== "\n") i++;
    } else if (rest === '"""') {
      const end = text.indexOf('"""', i + 3);
      if (end < 0) throw new Unreadable();
      tokens.push({ value: '""', at: i, block: text.slice(i + 3, end) });
      i = end + 3;
    } else if (text[i] === '"') {
      const at = i++;
      while (i < text.length && text[i] !== '"' && text[i] !== "\n") i += text[i] === "\\" ? 2 : 1;
      if (text[i] !== '"') throw new Unreadable();
      tokens.push({ value: '""', at });
      i++;
    } else if (rest === "...") {
      tokens.push({ value: "...", at: i });
      i += 3;
    } else if (/[A-Za-z_]/.test(text[i])) {
      const [value] = /^\w+/.exec(text.slice(i, i + 200));
      tokens.push({ value, at: i });
      i += value.length;
    } else if (/[{}()[\]:$@!=|&]/.test(text[i])) {
      tokens.push({ value: text[i], at: i });
      if (text[i] === "{") depth++;
      if (text[i] === "}" && --depth === 0) return tokens;
      i++;
    } else if (/[\s,\d.+-]/.test(text[i])) {
      i++;
    } else {
      throw new Unreadable();
    }
  }
  throw new Unreadable();
}

// Reads a selection set into { field, args, at, children, on } entries.
function parseSelection(tokens, start) {
  let i = start + 1;
  const entries = [];
  const is = value => i < tokens.length && tokens[i].value === value;
  const isName = () => i < tokens.length && /^\w/.test(tokens[i].value);
  const skipArguments = () => {
    const args = [];
    let depth = 0;
    do {
      if (i >= tokens.length) throw new Unreadable();
      if ("([{".includes(tokens[i].value)) depth++;
      else if (")]}".includes(tokens[i].value)) depth--;
      else if (depth === 1 && isName() && tokens[i + 1]?.value === ":") args.push(tokens[i]);
      i++;
    } while (depth > 0);
    return args;
  };
  const skipDirectives = () => {
    while (is("@")) {
      i += 2;
      if (is("(")) skipArguments();
    }
  };
  const children = () => {
    if (!is("{")) return [];
    const result = parseSelection(tokens, i);
    i = result.end;
    return result.entries;
  };

  while (!is("}")) {
    if (i >= tokens.length) throw new Unreadable();
    if (is("...")) {
      i++;
      let on;
      if (is("on")) {
        on = tokens[i + 1]?.value;
        i += 2;
      } else if (isName()) {
        i++;
        skipDirectives();
        continue;
      }
      skipDirectives();
      entries.push({ on, inline: true, children: children() });
      continue;
    }
    if (!isName()) throw new Unreadable();
    let field = tokens[i++];
    if (is(":")) {
      field = tokens[i + 1];
      i += 2;
    }
    if (!field) throw new Unreadable();
    const args = is("(") ? skipArguments() : [];
    skipDirectives();
    entries.push({ field: field.value, at: field.at, args, children: children() });
  }
  return { entries, end: i + 1 };
}

function findOperations(text, isGraphql) {
  // Matches named and unnamed operations, but not method calls such as client.query({ ... }).
  const pattern = /(?<!\.)\b(query|mutation)\b(?:\s+\w+)?\s*(?=\(\s*\$|[{@])|\bfragment\s+\w+\s+on\s+(\w+)|(?:#graphql|\bgql\s*`|\bgraphql\(\s*`|<<[~-]?["']?(?:GRAPHQL|GQL|QUERY)["']?[^\n]*\n)\s*(?=\{)/g;
  const starts = [...text.matchAll(pattern)].map(m => ({
    at: m.index,
    from: m[1] || m[2] ? m.index : m.index + m[0].length,
    type: m[2] || (m[1] === "mutation" ? "Mutation" : "QueryRoot")
  }));
  if (isGraphql && /^(?:\s|#[^\n]*\n)*\{/.test(text)) starts.unshift({ at: 0, from: text.indexOf("{"), type: "QueryRoot" });

  const operations = [];
  const unreadable = [];
  let end = -1;
  for (const { at, from, type } of starts) {
    if (at < end) continue;
    // A query inside an ordinary string has escaped line breaks and quotes.
    const quoted = !isGraphql && /["']\s*$/.test(text.slice(Math.max(0, at - 20), at));
    const source = quoted ? text.replace(/\\[nrt]/g, "  ").replace(/\\"/g, ' "') : text;
    try {
      const tokens = tokenize(source, from);
      const open = selectionStart(tokens);
      operations.push({ type, at, entries: parseSelection(tokens, open).entries });
      end = tokens[tokens.length - 1].at;
      // Bulk operations carry a second query inside a block string.
      for (const { block, at: blockAt } of tokens.filter(t => t.block)) {
        const inner = findOperations(block, true);
        operations.push(...inner.operations.map(o => shift(o, blockAt + 3)));
        unreadable.push(...inner.unreadable.map(position => position + blockAt + 3));
      }
    } catch (error) {
      if (!(error instanceof Unreadable)) throw error;
      unreadable.push(at);
    }
  }
  return { operations, unreadable };
}

function shift(node, by) {
  const moved = { ...node };
  if (node.at !== undefined) moved.at += by;
  if (node.args) moved.args = node.args.map(a => shift(a, by));
  if (node.children) moved.children = node.children.map(c => shift(c, by));
  if (node.entries) moved.entries = node.entries.map(e => shift(e, by));
  return moved;
}

// The first brace outside parentheses, so that default variable values are passed over.
function selectionStart(tokens) {
  let depth = 0;
  for (let i = 0; i < tokens.length; i++) {
    if (tokens[i].value === "(") depth++;
    else if (tokens[i].value === ")") depth--;
    else if (tokens[i].value === "{" && depth === 0) return i;
  }
  throw new Unreadable();
}

const lookup = (map, ...keys) => keys.reduce((o, k) => (o && Object.hasOwn(o, k) ? o[k] : undefined), map);
const typeOf = (type, field) => lookup(DATA.exceptions, type, field) ?? lookup(DATA.usual, field);

function docsLink(type, field) {
  const base = `${DOCS}/admin-graphql/latest`;
  if (type === "Mutation") return `${base}/mutations/${field}`;
  if (type === "QueryRoot") return `${base}/queries/${field}`;
  return `${base}/${DATA.interfaces.includes(type) ? "interfaces" : "objects"}/${type}`;
}

function checkEntries(entries, type, report) {
  for (const entry of entries) {
    if (entry.inline) {
      checkEntries(entry.children, entry.on || type, report);
      continue;
    }
    const { field, at } = entry;
    const name = type === "Mutation" || type === "QueryRoot" ? field : `${type}.${field}`;
    const removed = lookup(DATA.removed, type, field);
    const reason = lookup(DATA.deprecated, type, field);
    if (removed && removed[0] <= DATA.latest) {
      report("fix", name, `Removed in ${removed[0]}. ${removed[1]}`.trim(), at, docsLink(type, field));
    } else if (reason !== undefined) {
      const ending = removed && !reason.includes(removed[0]) ? ` Removed in ${removed[0]}.` : "";
      report("replace", name, `${reason || "Deprecated."}${ending}`, at, docsLink(type, field));
    }
    for (const arg of entry.args) {
      const argReason = lookup(DATA.deprecatedArgs, type, field, arg.value);
      if (argReason !== undefined) report("replace", `${name}(${arg.value}:)`, argReason, arg.at, docsLink(type, field));
    }
    const next = typeOf(type, field);
    if (next) checkEntries(entry.children, next, report);
  }
}

function checkVersion(version, today) {
  const link = `${DOCS}/usage/versioning`;
  const until = DATA.supportedUntil[version];
  if (version > DATA.releaseCandidate) return null;
  if (!until || today > until) {
    return ["fix", `Not supported. Shopify answers with the oldest supported version instead. Move to \`${DATA.latest}\`.`, link];
  }
  const daysLeft = (Date.parse(until) - Date.parse(today)) / 86400000;
  return daysLeft <= 90 ? ["plan", `Support ends on ${until}. Move to \`${DATA.latest}\`.`, link] : null;
}

function scan({ root, today }) {
  const found = new Map();
  const result = { files: 0, operations: 0, otherApi: new Set(), unreadable: [], versions: new Set(), found };

  for (const { rel, ext } of sourceFiles(root)) {
    const text = fs.readFileSync(path.join(root, rel), "utf8");
    const place = at => `${rel}:${text.slice(0, at).split("\n").length}`;
    const report = (level, name, advice, at, link) => {
      const key = `${level}|${name}|${advice}`;
      if (!found.has(key)) found.set(key, { level, name, advice, link, places: new Set() });
      found.get(key).places.add(place(at));
    };
    result.files++;

    for (const pattern of VERSION_PATTERNS) {
      for (const m of text.matchAll(pattern)) {
        const version = MONTHS[m[1]] ? `20${m[2]}-${MONTHS[m[1]]}` : m[1];
        result.versions.add(version);
        const problem = checkVersion(version, today);
        if (problem) report(problem[0], `API version ${version}`, problem[1], m.index, problem[2]);
      }
    }
    if (CONFIG_FILES.has(ext)) continue;

    for (const [pattern, name] of REST_PATTERNS) {
      for (const m of text.matchAll(pattern)) {
        report("plan", name, "The REST Admin API is legacy. Use the GraphQL Admin API.", m.index, `${DOCS}/admin-rest`);
      }
    }

    const usesAdmin = ADMIN.test(text);
    const usesOther = OTHER_API.test(text) || /storefront|customer-account/i.test(rel);
    const { operations, unreadable } = findOperations(text, GRAPHQL_FILES.has(ext));
    if (usesOther && operations.length > 0) result.otherApi.add(rel);
    if (usesOther && !usesAdmin) continue;
    if (usesAdmin || GRAPHQL_FILES.has(ext)) result.unreadable.push(...unreadable.map(place));

    for (const { type, entries } of operations) {
      const roots = DATA.roots[type];
      const isKnown = e => e.inline || e.field.startsWith("__") || roots.includes(e.field) || lookup(DATA.removed, type, e.field);
      const unknown = roots ? entries.filter(e => !isKnown(e)) : [];
      if (unknown.length > 0 && (!usesAdmin || usesOther)) {
        result.otherApi.add(rel);
        continue;
      }
      result.operations++;
      for (const { field, at } of unknown) {
        report("fix", field, `Not in the \`${DATA.latest}\` Admin API. It was removed, is misspelled, or belongs to another API.`, at, `${DOCS}/admin-graphql/latest`);
      }
      checkEntries(entries, type, report);
    }
  }
  return result;
}

const LEVELS = [
  ["fix", "Fix now", "These calls or versions are already gone."],
  ["replace", "Replace", "These still work, but Shopify has deprecated them."],
  ["plan", "Plan", "Nothing breaks today, but these need a migration."]
];

function places(set) {
  const all = [...set];
  const shown = all.slice(0, 5).map(p => `\`${p}\``).join(", ");
  return all.length > 5 ? `${shown}, and ${all.length - 5} more` : shown;
}

function print(result, today) {
  const rows = [...result.found.values()];
  const count = level => rows.filter(r => r.level === level).length;
  const lines = [
    "# Shopify Admin API check",
    "",
    `Read ${result.files} files and ${result.operations} Admin GraphQL operations. Compared with API version \`${DATA.latest}\`.`,
    "",
    rows.length === 0
      ? "**No deprecated calls found.**"
      : `**${count("fix")} to fix now, ${count("replace")} to replace, ${count("plan")} to plan.**`
  ];
  for (const [level, title, meaning] of LEVELS) {
    if (count(level) === 0) continue;
    lines.push("", `## ${title}`, "", meaning, "", "| Call | What to do | Where |", "| --- | --- | --- |");
    for (const row of rows.filter(r => r.level === level)) {
      const name = row.name.includes("`") || row.name.includes(" ") ? row.name : `\`${row.name}\``;
      lines.push(`| ${name} | ${row.advice.replace(/\|/g, "\\|")} [Docs](${row.link}) | ${places(row.places)} |`);
    }
  }
  const notes = [];
  if (result.versions.size > 0) notes.push(`API versions found: ${[...result.versions].sort().join(", ")}.`);
  if (result.otherApi.size > 0) notes.push(`Has queries for the Storefront, Customer Account, or Function APIs, so check by hand: ${places(result.otherApi)}.`);
  if (result.unreadable.length > 0) notes.push(`Could not read these queries: ${places(new Set(result.unreadable))}.`);
  if (today >= `${DATA.releaseCandidate}-01`) notes.push(`API version ${DATA.releaseCandidate} is out, and this check does not cover it. Read its [release notes](https://shopify.dev/changelog/release-notes/${DATA.releaseCandidate}) or update the plugin.`);
  notes.push("Not checked: input object fields, enum values, webhook payloads, and queries built from several strings.");
  lines.push("", "## Notes", "", ...notes.map(n => `- ${n}`));
  console.log(lines.join("\n"));
  return count("fix") > 0 ? 1 : 0;
}

const options = parseArgs(process.argv.slice(2));
if (!options) {
  console.error(USAGE);
  process.exitCode = 2;
} else {
  process.exitCode = print(scan(options), options.today);
}
