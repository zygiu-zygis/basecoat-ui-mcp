#!/usr/bin/env node

/**
 * Offline catalog, semantics, and skills vault integrity gate (fs only; no network).
 *
 * Deterministically loads and asserts exact counts and integrity of all offline
 * catalogs, semantic snapshots, and skill files in Basecoat UI MCP:
 * 1. src/registry/components.json (index length >= 71, 57 primitives + 9 Basecoat 1.4.5 components, details match)
 * 2. src/macros/registry.snapshot.json & authoring blocks/recipes (>= 49 blocks, >= 11 recipes)
 * 3. src/data/catalog/component-stacks.json (totalStacks >= 62, 9 categories, shell stacks)
 * 4. src/data/catalog/charts-catalog.json (totalCharts >= 50, 7 categories, cssTokens, 5 framework mounts)
 * 5. skills/ Vault (daisyui-dashboard-skill absent, all basecoat skills present, >= 104 md files)
 * 6. src/semantics/semantics.snapshot.json (fsmRecipes >= 18) & Stage 6 catalogs/principles
 *
 * Exit 0 on match; non-zero on mismatch or missing required entries.
 *
 * Usage: node scripts/verify-catalog-counts.mjs
 */

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "..");

let passedCount = 0;

function fail(message) {
  console.error(`verify-catalog-counts: FAIL: ${message}`);
  process.exitCode = 1;
}

/** Counts the entries themselves: a declared total alone would hide a truncated catalog. */
function countEntries(file, catalog, totalKey, listKey) {
  const count = catalog[listKey]?.length ?? 0;
  if (catalog[totalKey] !== count) fail(`${file}: ${totalKey}=${catalog[totalKey]} but ${listKey} has ${count} entries`);
  return count;
}

function ok(message) {
  console.log(`verify-catalog-counts: ok: ${message}`);
  passedCount++;
}

function loadJson(relPath) {
  const absPath = join(ROOT_DIR, relPath);
  if (!existsSync(absPath)) {
    fail(`File does not exist: ${relPath}`);
    return null;
  }
  try {
    return JSON.parse(readFileSync(absPath, "utf8"));
  } catch (err) {
    fail(`Failed to parse JSON at ${relPath}: ${err.message}`);
    return null;
  }
}

function collectMarkdownFiles(dir) {
  let results = [];
  if (!existsSync(dir)) return results;
  const list = readdirSync(dir);
  for (const item of list) {
    const full = join(dir, item);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      results = results.concat(collectMarkdownFiles(full));
    } else if (item.endsWith(".md")) {
      results.push(full);
    }
  }
  return results;
}

console.log("==> Verifying Basecoat UI MCP catalog integrity...");

// ---------------------------------------------------------------------------
// 1. src/registry/components.json
// ---------------------------------------------------------------------------
const REQUIRED_57_PRIMITIVES = [
  "accordion", "alert", "alert-dialog", "aspect-ratio", "avatar", "badge", "breadcrumb",
  "button", "button-group", "calendar", "card", "carousel", "chart", "checkbox", "collapsible",
  "combobox", "command", "context-menu", "data-table", "date-picker", "dialog", "drawer",
  "dropdown-menu", "empty", "field", "form", "hover-card", "input", "input-group", "input-otp",
  "item", "kbd", "label", "menubar", "navigation-menu", "pagination", "popover", "progress",
  "radio-group", "resizable", "scroll-area", "select", "separator", "sheet", "sidebar",
  "skeleton", "slider", "sonner", "spinner", "switch", "table", "tabs", "textarea", "toast",
  "toggle", "toggle-group", "tooltip",
];

const REQUIRED_BASECOAT_145_NEW = [
  "attachment",
  "bubble",
  "code-block",
  "direction",
  "marker",
  "message",
  "message-scroller",
  "questionnaire",
  "trace",
];

const components = loadJson("src/registry/components.json");
if (components) {
  const index = Array.isArray(components.index) ? components.index : [];
  const details = components.details || {};
  const detailsKeys = Object.keys(details);

  if (index.length < 71) {
    fail(`components.json: expected index.length >= 71, got ${index.length}`);
  } else {
    ok(`components.json index.length=${index.length} (>= 71)`);
  }

  if (detailsKeys.length !== index.length) {
    fail(`components.json: Object.keys(details).length (${detailsKeys.length}) !== index.length (${index.length})`);
  } else {
    ok(`components.json details count matches index length (${detailsKeys.length})`);
  }

  const indexIds = new Set(index.map((item) => (typeof item === "string" ? item : item.id)));
  const requiredAll = [...REQUIRED_57_PRIMITIVES, ...REQUIRED_BASECOAT_145_NEW];
  const missingPrimitives = requiredAll.filter((id) => !indexIds.has(id));
  if (missingPrimitives.length > 0) {
    fail(`components.json index missing required components: ${missingPrimitives.join(", ")}`);
  } else {
    ok(`components.json contains all 57 primitives plus 9 Basecoat 1.4.5 components`);
  }

  const legacySpaceTemplates = [];
  for (const [id, detail] of Object.entries(details)) {
    const htmlSample = `${detail?.templates?.html ?? ""}\n${detail?.templates?.astro ?? ""}`;
    if (/\bspace-[xy]-/.test(htmlSample)) {
      legacySpaceTemplates.push(id);
    }
  }
  if (legacySpaceTemplates.length > 0) {
    fail(`components.json templates contain legacy space-x/space-y utilities: ${legacySpaceTemplates.join(", ")}`);
  } else {
    ok("components.json all 71 templates contain zero legacy space-x/space-y utilities");
  }
}

// ---------------------------------------------------------------------------
// 2. src/macros/registry.snapshot.json & src/macros/authoring/blocks/ / recipes/
// ---------------------------------------------------------------------------
const snapshot = loadJson("src/macros/registry.snapshot.json");
const blocksDir = join(ROOT_DIR, "src/macros/authoring/blocks");
const recipesDir = join(ROOT_DIR, "src/macros/authoring/recipes");

if (snapshot) {
  const snapshotBlocks = snapshot.blocks || {};
  const snapshotAliases = snapshot.aliases || {};
  const snapshotBlockKeys = Object.keys(snapshotBlocks);

  if (snapshotBlockKeys.length < 49) {
    fail(`registry.snapshot.json: expected blocks count >= 49, got ${snapshotBlockKeys.length}`);
  } else {
    ok(`registry.snapshot.json blocks count=${snapshotBlockKeys.length} (>= 49)`);
  }

  if (existsSync(blocksDir)) {
    const authoringBlockFiles = readdirSync(blocksDir).filter((f) => f.endsWith(".json"));
    if (authoringBlockFiles.length < 49) {
      fail(`src/macros/authoring/blocks: expected >= 49 files, got ${authoringBlockFiles.length}`);
    } else {
      ok(`src/macros/authoring/blocks file count=${authoringBlockFiles.length} (>= 49)`);
    }
  } else {
    fail(`Directory missing: src/macros/authoring/blocks`);
  }

  const REQUIRED_BLOCK_IDS = [];
  for (let i = 1; i <= 16; i++) REQUIRED_BLOCK_IDS.push(`sidebar-${String(i).padStart(2, "0")}`);
  for (let i = 1; i <= 7; i++) REQUIRED_BLOCK_IDS.push(`dashboard-${String(i).padStart(2, "0")}`);
  for (let i = 1; i <= 5; i++) REQUIRED_BLOCK_IDS.push(`login-${String(i).padStart(2, "0")}`);
  for (let i = 1; i <= 5; i++) REQUIRED_BLOCK_IDS.push(`signup-${String(i).padStart(2, "0")}`);
  for (let i = 1; i <= 5; i++) REQUIRED_BLOCK_IDS.push(`otp-${String(i).padStart(2, "0")}`);
  REQUIRED_BLOCK_IDS.push(
    "mail", "tasks", "forms", "products", "analytics", "billing", "settings"
  );

  const missingBlocks = REQUIRED_BLOCK_IDS.filter(
    (b) => !(b in snapshotBlocks) && !(b in snapshotAliases)
  );
  if (missingBlocks.length > 0) {
    fail(`registry.snapshot.json missing required blocks/aliases: ${missingBlocks.join(", ")}`);
  } else {
    ok(`registry.snapshot.json contains all ${REQUIRED_BLOCK_IDS.length} required block IDs in blocks or aliases`);
  }

  if (existsSync(recipesDir)) {
    const authoringRecipeFiles = readdirSync(recipesDir).filter((f) => f.endsWith(".json"));
    if (authoringRecipeFiles.length < 11) {
      fail(`src/macros/authoring/recipes: expected >= 11 files, got ${authoringRecipeFiles.length}`);
    } else {
      ok(`src/macros/authoring/recipes file count=${authoringRecipeFiles.length} (>= 11)`);
    }
  } else {
    fail(`Directory missing: src/macros/authoring/recipes`);
  }

  const snapshotRecipes = snapshot.recipes || {};
  const recipeKeys = Object.keys(snapshotRecipes);
  if (recipeKeys.length < 11) {
    fail(`registry.snapshot.json recipes: expected >= 11, got ${recipeKeys.length}`);
  } else {
    ok(`registry.snapshot.json recipes count=${recipeKeys.length} (>= 11)`);
  }

  const rawSnapshot = JSON.stringify(snapshot);
  if (
    /\b(?:btn-(?:primary|secondary|outline|ghost|destructive|link|xs|sm|lg|icon)|badge-(?:primary|secondary|outline|destructive)|input-(?:xs|sm|lg))\b/.test(rawSnapshot) ||
    /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(rawSnapshot)
  ) {
    fail("registry.snapshot.json contains legacy pre-1.0 classes or Unicode emojis");
  } else {
    ok("registry.snapshot.json uses Basecoat 1.4.5 attributes with zero legacy classes or emojis");
  }
}

// ---------------------------------------------------------------------------
// 3. src/data/catalog/component-stacks.json
// ---------------------------------------------------------------------------
const stacksCatalog = loadJson("src/data/catalog/component-stacks.json");
if (stacksCatalog) {
  const totalStacks = countEntries("component-stacks.json", stacksCatalog, "totalStacks", "stacks");
  if (totalStacks < 62) {
    fail(`component-stacks.json: expected totalStacks >= 62, got ${totalStacks}`);
  } else {
    ok(`component-stacks.json totalStacks=${totalStacks} (>= 62)`);
  }

  const EXPECTED_STACK_CATEGORIES = [
    "shell-stacks",
    "header-stacks",
    "kpi-stacks",
    "chart-stacks",
    "table-stacks",
    "overlay-stacks",
    "form-stacks",
    "saas-workspace-stacks",
    "ai-agent-stacks",
  ];

  const categories = stacksCatalog.categories || [];
  const missingCategories = EXPECTED_STACK_CATEGORIES.filter((c) => !categories.includes(c));
  if (missingCategories.length > 0) {
    fail(`component-stacks.json missing expected categories: ${missingCategories.join(", ")}`);
  } else {
    ok(`component-stacks.json contains all 9 categories`);
  }

  const stacksList = Array.isArray(stacksCatalog.stacks)
    ? stacksCatalog.stacks
    : Object.values(stacksCatalog.stacks || {});

  const shellStacks = stacksList.filter((s) => s.category === "shell-stacks");
  const shellStackIds = new Set(shellStacks.map((s) => s.id));

  const REQUIRED_SHELL_STACKS = [];
  for (let i = 1; i <= 16; i++) REQUIRED_SHELL_STACKS.push(`sidebar-${String(i).padStart(2, "0")}`);
  REQUIRED_SHELL_STACKS.push(
    "topbar-shell",
    "inset-shell",
    "split-shell",
    "saas-multi-tenant-shell",
    "ai-agent-studio-shell",
    "saas-settings-billing-shell",
    "saas-inbox-triage-shell",
    "editorial-portal-shell",
  );

  const missingShell = REQUIRED_SHELL_STACKS.filter((id) => !shellStackIds.has(id));
  if (missingShell.length > 0) {
    fail(`component-stacks.json shell-stacks missing: ${missingShell.join(", ")}`);
  } else {
    ok(`component-stacks.json shell-stacks contains all ${REQUIRED_SHELL_STACKS.length} required shell stacks`);
  }

  const all71Set = new Set(Array.isArray(components?.index) ? components.index.map((c) => c.id) : []);
  const stackCovered = new Set(stacksList.flatMap((s) => s.components || []));
  const missingFromStacks = [...all71Set].filter((id) => !stackCovered.has(id));
  if (missingFromStacks.length > 0) {
    fail(`component-stacks.json missing Basecoat components: ${missingFromStacks.join(", ")}`);
  } else {
    ok(`component-stacks.json covers all ${all71Set.size}/71 Basecoat components`);
  }
}

// ---------------------------------------------------------------------------
// 4. src/data/catalog/charts-catalog.json
// ---------------------------------------------------------------------------
const chartsCatalog = loadJson("src/data/catalog/charts-catalog.json");
if (chartsCatalog) {
  const totalCharts = countEntries("charts-catalog.json", chartsCatalog, "totalCharts", "charts");
  if (totalCharts < 50) {
    fail(`charts-catalog.json: expected totalCharts >= 50, got ${totalCharts}`);
  } else {
    ok(`charts-catalog.json totalCharts=${totalCharts} (>= 50)`);
  }

  const EXPECTED_CHART_CATEGORIES = [
    "area",
    "bar",
    "line",
    "pie",
    "radar",
    "radial",
    "tooltip",
  ];

  const categories = chartsCatalog.categories || [];
  const missingCategories = EXPECTED_CHART_CATEGORIES.filter((c) => !categories.includes(c));
  if (missingCategories.length > 0) {
    fail(`charts-catalog.json missing categories: ${missingCategories.join(", ")}`);
  } else {
    ok(`charts-catalog.json contains all 7 chart categories`);
  }

  const chartList = Array.isArray(chartsCatalog.charts)
    ? chartsCatalog.charts
    : Object.values(chartsCatalog.charts || {});

  const REQUIRED_TOKENS = [
    "var(--chart-1)",
    "var(--chart-2)",
    "var(--chart-3)",
    "var(--chart-4)",
    "var(--chart-5)",
  ];
  const REQUIRED_FRAMEWORKS = ["vanilla", "astro", "react", "vue", "svelte"];

  let tokenViolations = 0;
  let mountViolations = 0;
  let layoutViolations = 0;
  let htmlViolations = 0;

  for (const chart of chartList) {
    const tokens = chart.cssTokens || [];
    for (const t of REQUIRED_TOKENS) {
      if (!tokens.includes(t)) {
        fail(`Chart ${chart.id} missing cssToken ${t}`);
        tokenViolations++;
      }
    }

    const mounts = chart.frameworks || chart.mounts || {};
    for (const fw of REQUIRED_FRAMEWORKS) {
      if (!mounts[fw]) {
        fail(`Chart ${chart.id} missing framework mount ${fw}`);
        mountViolations++;
      }
    }

    if (!chart.layoutFootprint || typeof chart.layoutFootprint !== 'string') {
      fail(`Chart ${chart.id} missing layoutFootprint`);
      layoutViolations++;
    }

    const html = chart.html || '';
    if (
      !html.includes('chart-container') ||
      !html.includes('role="img"') ||
      !html.includes('<table class="sr-only">') ||
      !html.includes('bg-background/95') ||
      !html.includes('backdrop-blur-sm')
    ) {
      fail(`Chart ${chart.id} html missing required elements (chart-container, role="img", <table class="sr-only">, bg-background/95, backdrop-blur-sm)`);
      htmlViolations++;
    }
  }

  if (tokenViolations === 0) {
    ok(`charts-catalog.json all ${chartList.length} charts define required cssTokens var(--chart-1)..var(--chart-5)`);
  }
  if (mountViolations === 0) {
    ok(`charts-catalog.json all ${chartList.length} charts define all 5 framework mounts (vanilla, astro, react, vue, svelte)`);
  }
  if (layoutViolations === 0) {
    ok(`charts-catalog.json all ${chartList.length} charts define layoutFootprint`);
  }
  if (htmlViolations === 0) {
    ok(`charts-catalog.json all ${chartList.length} charts include chart-container, role="img", <table class="sr-only">, bg-background/95, and backdrop-blur-sm`);
  }

  const duplicateSvgCharts = chartList.filter((chart) => "svgFrameworks" in chart).map((chart) => chart.id);
  if (duplicateSvgCharts.length > 0) {
    fail(`charts-catalog.json still contains duplicate svgFrameworks field on: ${duplicateSvgCharts.slice(0, 5).join(", ")}`);
  } else {
    ok("charts-catalog.json contains zero duplicate svgFrameworks bloat");
  }
}

// ---------------------------------------------------------------------------
// 5. skills/ Vault
// ---------------------------------------------------------------------------
const prohibitedSkill = join(ROOT_DIR, "skills/daisyui-dashboard-skill");
if (existsSync(prohibitedSkill)) {
  fail(`skills/daisyui-dashboard-skill must NOT exist`);
} else {
  ok(`skills/daisyui-dashboard-skill does not exist`);
}

const REQUIRED_BASECOAT_FILES = [
  "skills/basecoat/SKILL.md",
  "skills/basecoat/design-system.md",
  "skills/basecoat/customization.md",
  "skills/basecoat/install.md",
  "skills/basecoat/mcp.md",
  "skills/basecoat/registry.md",
  "skills/basecoat/rules/styling.md",
  "skills/basecoat/rules/composition.md",
  "skills/basecoat/rules/forms.md",
  "skills/basecoat/rules/icons.md",
];

for (const rel of REQUIRED_BASECOAT_FILES) {
  if (!existsSync(join(ROOT_DIR, rel))) {
    fail(`Missing basecoat skill file: ${rel}`);
  }
}
ok(`skills/basecoat core documentation and rules exist (${REQUIRED_BASECOAT_FILES.length} files)`);

const REQUIRED_COMPONENT_DOCS = [
  ...REQUIRED_57_PRIMITIVES,
  "field-group",
  ...REQUIRED_BASECOAT_145_NEW,
];

let missingComponentDocs = 0;
for (const comp of REQUIRED_COMPONENT_DOCS) {
  const rel = `skills/basecoat/components/${comp}.md`;
  if (!existsSync(join(ROOT_DIR, rel))) {
    fail(`Missing component skill doc: ${rel}`);
    missingComponentDocs++;
  }
}
if (missingComponentDocs === 0) {
  ok(`skills/basecoat all ${REQUIRED_COMPONENT_DOCS.length} required component docs exist in skills/basecoat/components/*.md`);
}

const REQUIRED_DASHBOARD_FILES = [
  "skills/basecoat-dashboard/SKILL.md",
  "skills/basecoat-dashboard/foundations/SKILL.md",
  "skills/basecoat-dashboard/foundations/theme.md",
  "skills/basecoat-dashboard/block-patterns/SKILL.md",
  "skills/basecoat-dashboard/block-patterns/sidebars.md",
  "skills/basecoat-dashboard/block-patterns/metrics.md",
  "skills/basecoat-dashboard/block-patterns/tables.md",
  "skills/basecoat-dashboard/block-patterns/forms.md",
  "skills/basecoat-dashboard/block-patterns/charts.md",
  "skills/basecoat-dashboard/block-patterns/navigation.md",
  "skills/basecoat-dashboard/content-strategy/SKILL.md",
  "skills/basecoat-dashboard/page-types/SKILL.md",
  "skills/basecoat-dashboard/page-types/dashboard.md",
  "skills/basecoat-dashboard/page-types/auth.md",
  "skills/basecoat-dashboard/page-types/settings.md",
  "skills/basecoat-dashboard/page-types/reading-views.md",
  "skills/basecoat-dashboard/audit/SKILL.md",
  "skills/basecoat-dashboard/audit/checklist.md",
];

let missingDashboardFiles = 0;
for (const rel of REQUIRED_DASHBOARD_FILES) {
  if (!existsSync(join(ROOT_DIR, rel))) {
    fail(`Missing basecoat-dashboard file: ${rel}`);
    missingDashboardFiles++;
  }
}
if (missingDashboardFiles === 0) {
  ok(`skills/basecoat-dashboard all ${REQUIRED_DASHBOARD_FILES.length} required skill files exist`);
}

const REQUIRED_CHARTS_FILES = [
  "skills/basecoat-charts/SKILL.md",
  "skills/basecoat-charts/area.md",
  "skills/basecoat-charts/bar.md",
  "skills/basecoat-charts/line.md",
  "skills/basecoat-charts/pie.md",
  "skills/basecoat-charts/radar.md",
  "skills/basecoat-charts/radial.md",
  "skills/basecoat-charts/tooltip.md",
  "skills/basecoat-charts/audit/SKILL.md",
  "skills/basecoat-charts/audit/checklist.md",
];

let missingChartsFiles = 0;
for (const rel of REQUIRED_CHARTS_FILES) {
  if (!existsSync(join(ROOT_DIR, rel))) {
    fail(`Missing basecoat-charts file: ${rel}`);
    missingChartsFiles++;
  }
}
if (missingChartsFiles === 0) {
  ok(`skills/basecoat-charts all ${REQUIRED_CHARTS_FILES.length} required skill files exist`);
}

const skillMarkdownFiles = collectMarkdownFiles(join(ROOT_DIR, "skills"));
if (skillMarkdownFiles.length < 104) {
  fail(`Total skill markdown files: expected >= 104, got ${skillMarkdownFiles.length}`);
} else {
  ok(`skills vault total markdown files=${skillMarkdownFiles.length} (>= 104)`);
}

// ---------------------------------------------------------------------------
// 6. Semantics Snapshot, Stage 6 Catalogs & Principles Assertions
// ---------------------------------------------------------------------------
const semanticsSnapshot = loadJson("src/semantics/semantics.snapshot.json");
if (semanticsSnapshot) {
  const fsmCount = Object.keys(semanticsSnapshot.fsmRecipes || {}).length;
  if (fsmCount < 18) {
    fail(`semantics.snapshot.json: expected fsmRecipes >= 18, got ${fsmCount}`);
  } else {
    ok(`semantics.snapshot.json fsmRecipes=${fsmCount} (>= 18)`);
  }
}

const componentsCatalog = loadJson("src/data/catalog/components-catalog.json");
if (componentsCatalog) {
  const total = countEntries("components-catalog.json", componentsCatalog, "totalComponents", "components");
  if (total < 71) {
    fail(`components-catalog.json: expected totalComponents >= 71, got ${total}`);
  } else {
    ok(`components-catalog.json totalComponents=${total} (>= 71)`);
  }
}

const implementationRules = loadJson("src/data/catalog/implementation-rules.json");
if (implementationRules) {
  const total = countEntries("implementation-rules.json", implementationRules, "totalRules", "rules");
  if (total < 30) {
    fail(`implementation-rules.json: expected totalRules >= 30, got ${total}`);
  } else {
    ok(`implementation-rules.json totalRules=${total} (>= 30)`);
  }
}

const creativeDirectorSource = readFileSync(join(ROOT_DIR, "src/tools/creative-director.ts"), "utf8");
const principlesMatch = creativeDirectorSource.match(/export const CREATIVE_PRINCIPLES(?::\s*[^=]+)?\s*=\s*\[([\s\S]*?)\];/);
if (principlesMatch) {
  const count = (principlesMatch[1].match(/id:\s*'[^']+'/g) || []).length;
  if (count < 20) {
    fail(`CREATIVE_PRINCIPLES: expected >= 20 principles, got ${count}`);
  } else {
    ok(`creative-director.ts CREATIVE_PRINCIPLES count=${count} (>= 20)`);
  }
} else {
  fail("Could not find CREATIVE_PRINCIPLES export in src/tools/creative-director.ts");
}

const pageArchitectures = loadJson("src/data/catalog/page-architectures.json");
if (pageArchitectures) {
  const validComponentIds = new Set(Array.isArray(components?.index) ? components.index.map(c => c.id) : []);
  const pageEntries = Object.entries(pageArchitectures.pages || {});
  if (pageEntries.length < 200) {
    fail(`page-architectures.json: expected >= 200 pages, got ${pageEntries.length}`);
  } else {
    const rawText = JSON.stringify(pageArchitectures);
    const badComps = pageEntries.filter(
      ([, p]) =>
        !Array.isArray(p.suggested_component_ids) ||
        p.suggested_component_ids.length < 2 ||
        p.suggested_component_ids.some(id => !validComponentIds.has(id)),
    );
    if (/\b(?:btn-primary|modal-box|form-control|base-100|daisyui_)\b/.test(rawText)) {
      fail("page-architectures.json: contains untranslated daisyUI class/tool leaks");
    } else if (/[\u2013\u2014\u2264\u2265]/.test(rawText)) {
      fail("page-architectures.json: contains non-ASCII dashes or inequality symbols");
    } else if (badComps.length > 0) {
      fail(`page-architectures.json: ${badComps.length} page(s) have empty or invalid suggested_component_ids (e.g. ${badComps[0][0]})`);
    } else {
      const coveredInPages = new Set(pageEntries.flatMap(([, p]) => p.suggested_component_ids || []));
      const missingInPages = [...validComponentIds].filter(id => !coveredInPages.has(id));
      if (missingInPages.length > 0) {
        fail(`page-architectures.json: missing 71/71 component coverage for: ${missingInPages.join(", ")}`);
      } else {
        ok(`page-architectures.json pages=${pageEntries.length} (>= 200) covering all ${validComponentIds.size}/71 Basecoat components with zero daisyUI leaks and ASCII punctuation`);
      }
    }
  }
}

const creativePrinciples = loadJson("src/data/catalog/creative-principles.json");
if (creativePrinciples) {
  const groupCount = Object.keys(creativePrinciples.groups || {}).length;
  if (groupCount < 10) {
    fail(`creative-principles.json: expected >= 10 groups, got ${groupCount}`);
  } else {
    const rawText = JSON.stringify(creativePrinciples);
    if (/\b(?:btn-primary|modal-box|form-control|base-100|daisyui_)\b/.test(rawText)) {
      fail("creative-principles.json: contains untranslated daisyUI class/tool leaks");
    } else {
      ok(`creative-principles.json groups=${groupCount} (>= 10) with zero daisyUI leaks`);
    }
  }
}

// ---------------------------------------------------------------------------
// Exit gate
// ---------------------------------------------------------------------------
if (process.exitCode) {
  console.error("verify-catalog-counts: FAIL: catalog integrity check failed");
  process.exit(process.exitCode);
}

console.log(`verify-catalog-counts: ok: all catalog and skills thresholds satisfied (${passedCount} assertions passed)`);
