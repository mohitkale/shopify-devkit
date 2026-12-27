#!/usr/bin/env node
const { spawnSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const HOOK = path.join(__dirname, "..", "hooks", "session-start.js");
const POST_TOOL_HOOK = path.join(__dirname, "..", "hooks", "post-tool-use.js");
const FIXTURES = path.join(__dirname, "fixtures");
const skills = require("./skills.js");

const names = fs.readdirSync(FIXTURES).filter(n =>
  fs.statSync(path.join(FIXTURES, n)).isDirectory()
);

let pass = 0, fail = 0;
for (const name of names) {
  const cwd = path.join(FIXTURES, name);
  const expPath = path.join(cwd, ".expected-context");
  const expected = fs.existsSync(expPath) ? fs.readFileSync(expPath, "utf8").trim() : null;

  let out = "";
  try {
    const result = spawnSync(process.execPath, [HOOK], { cwd, encoding: "utf8" });
    if (result.error || result.status !== 0) throw result.error || new Error(result.stderr);
    out = result.stdout;
  } catch (e) {
    console.log(`FAIL ${name}: hook crashed: ${e.message}`);
    fail++;
    continue;
  }

  const trimmed = out.trim();

  if (expected === "none") {
    if (trimmed === "") {
      console.log(`PASS ${name} (silent)`);
      pass++;
    } else {
      console.log(`FAIL ${name}: expected silent, got: ${trimmed.slice(0, 80)}`);
      fail++;
    }
    continue;
  }

  if (trimmed === "") {
    console.log(`FAIL ${name}: hook was silent but expected context`);
    fail++;
    continue;
  }

  try {
    const parsed = JSON.parse(trimmed);
    const ctx = parsed.hookSpecificOutput && parsed.hookSpecificOutput.additionalContext;
    if (!ctx) {
      console.log(`FAIL ${name}: missing additionalContext`);
      fail++;
      continue;
    }
    if (expected && !ctx.includes(expected)) {
      console.log(`FAIL ${name}: expected context to contain "${expected}"`);
      console.log(`  actual: ${ctx.slice(0, 160)}`);
      fail++;
      continue;
    }
    console.log(`PASS ${name}`);
    pass++;
  } catch (e) {
    console.log(`FAIL ${name}: invalid JSON: ${e.message}`);
    fail++;
  }
}

const postToolCases = [
  {
    name: "post-tool build",
    input: { tool_name: "Bash", tool_input: { command: "shopify app build" }, tool_response: {} },
    expected: "Shopify rejects files over 256 KiB",
  },
  {
    name: "post-tool failed Rust Wasm build",
    input: {
      tool_name: "Bash",
      tool_input: { command: "cargo build --target=wasm32-unknown-unknown --release" },
      tool_response: { stderr: "error: target not installed" },
    },
    expected: "rustup target add wasm32-unknown-unknown",
  },
  {
    name: "post-tool ignores unrelated commands",
    input: { tool_name: "Bash", tool_input: { command: "git status" }, tool_response: {} },
    expected: null,
  },
];

for (const test of postToolCases) {
  const result = spawnSync(process.execPath, [POST_TOOL_HOOK], {
    encoding: "utf8",
    input: JSON.stringify(test.input),
  });
  const output = result.stdout.trim();

  if (result.error || result.status !== 0) {
    console.log(`FAIL ${test.name}: hook crashed`);
    fail++;
    continue;
  }
  if (test.expected === null) {
    if (output === "") {
      console.log(`PASS ${test.name}`);
      pass++;
    } else {
      console.log(`FAIL ${test.name}: expected no output`);
      fail++;
    }
    continue;
  }
  try {
    const parsed = JSON.parse(output);
    const context = parsed.hookSpecificOutput && parsed.hookSpecificOutput.additionalContext;
    if (typeof context === "string" && context.includes(test.expected)) {
      console.log(`PASS ${test.name}`);
      pass++;
    } else {
      console.log(`FAIL ${test.name}: expected context containing "${test.expected}"`);
      fail++;
    }
  } catch (error) {
    console.log(`FAIL ${test.name}: invalid JSON: ${error.message}`);
    fail++;
  }
}

const ROOT = path.join(__dirname, "..");
// Runs from a copy of the skill folder alone, as it would in another agent.
const FINDER = path.join(skills.copyAlone("find-deprecated-shopify-api"), "scripts", "find-deprecated-api.js");
const API_FIXTURES = path.join(__dirname, "deprecated-api-fixtures");

// The first expected line is the exit code. A line that starts with "!" must not appear.
for (const name of fs.readdirSync(API_FIXTURES)) {
  const dir = path.join(API_FIXTURES, name);
  const argsFile = path.join(dir, ".args");
  const extra = fs.existsSync(argsFile) ? fs.readFileSync(argsFile, "utf8").trim().split(/\s+/) : ["--today", "2026-12-27"];
  const [exit, ...lines] = fs.readFileSync(path.join(dir, ".expected-output"), "utf8").trim().split("\n");
  const result = spawnSync(process.execPath, [FINDER, path.join(dir, "app"), ...extra], { encoding: "utf8" });
  const output = result.stdout + result.stderr;
  const problems = [
    ...(exit === `exit ${result.status}` ? [] : [`expected ${exit}, got exit ${result.status}`]),
    ...lines.filter(l => !l.startsWith("!") && !output.includes(l)).map(l => `missing "${l}"`),
    ...lines.filter(l => l.startsWith("!") && output.includes(l.slice(1))).map(l => `should not contain "${l.slice(1)}"`)
  ];
  if (problems.length === 0) {
    console.log(`PASS find-deprecated-api ${name}`);
    pass++;
  } else {
    console.log(`FAIL find-deprecated-api ${name}: ${problems.join("; ")}\n${output}`);
    fail++;
  }
}

const read = rel => fs.readFileSync(path.join(ROOT, rel), "utf8");
const filesIn = dir => fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap(e =>
  e.isDirectory() ? filesIn(path.join(dir, e.name)) : [path.join(dir, e.name)]);
const shipped = ["README.md", ...["agents", "commands", "hooks", "skills"].flatMap(filesIn)].filter(f => !f.endsWith("admin-api-data.json"));

function check(name, problems) {
  if (problems.length === 0) {
    console.log(`PASS advice ${name}`);
    pass++;
  } else {
    console.log(`FAIL advice ${name}: ${problems.join("; ")}`);
    fail++;
  }
}

const versions = new Set(shipped.flatMap(f =>
  [...read(f).matchAll(/(?:api_version = "|admin\/api\/|scaffold, use `|examples use Shopify `)(\d{4}-\d{2})/g)].map(m => m[1])));
const { latest } = require("../skills/find-deprecated-shopify-api/scripts/admin-api-data.json");
check("examples use one API version", versions.size === 1 && versions.has(latest)
  ? [] : [`expected only ${latest}, found ${[...versions].join(", ") || "none"}`]);

const retired = [
  [/^import[\s\S]*?@shopify\/ui-extensions-react/m, "import @shopify/ui-extensions"],
  [/target = "purchase\.[a-z-]+\.run"/, "use a cart.* Function target"],
  [/\bdiscountNode\b|discountApplicationStrategy/, "use the Discount API input and operations"],
  [/productUpdate\(input: ?[{$]/, "use productUpdate(product:)"],
  [/^\s*(?:featuredImage|currentBulkOperation)\b/m, "the field is deprecated"],
  [/@shopify\/cli @shopify\/theme/, "@shopify/theme is part of the CLI"],
  [/draft-first/, "shopify app deploy releases to users"]
];
check("examples avoid retired Shopify APIs", shipped.flatMap(f =>
  retired.filter(([pattern]) => pattern.test(read(f))).map(([, fix]) => `${f}: ${fix}`)));

const starter = "skills/shopify-theme-init/assets/starter-theme";
const layout = read("skills/shopify-theme-init/SKILL.md").split("## Required folder layout")[1].split("```")[1];
const listed = [...layout.matchAll(/^    (\S+)$/gm)].map(m => m[1]).sort();
const present = filesIn(starter);
check("starter theme matches its file list and has valid JSON", [
  ...(listed.join() === present.map(f => path.basename(f)).sort().join() ? [] : ["the files differ from the list in SKILL.md"]),
  ...present.filter(f => f.endsWith(".json")).flatMap(f => {
    try { JSON.parse(read(f)); return []; } catch { return [`${f} is not valid JSON`]; }
  })
]);

for (const [name, problems] of skills.checks({ plugin: "shopify-devkit", subject: /shopify|liquid|checkout-ui/ })) check(name, problems);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail > 0 ? 1 : 0);
