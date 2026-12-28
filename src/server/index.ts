// Author & maintainer: Žygimantas Jasiulionis / Intellmedia.
import {
  closeSync,
  constants,
  existsSync,
  fstatSync,
  lstatSync,
  openSync,
  readdirSync,
  readFileSync,
  readSync,
  realpathSync,
  statSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import {
  CallToolRequestSchema,
  ErrorCode,
  GetPromptRequestSchema,
  ListPromptsRequestSchema,
  ListResourcesRequestSchema,
  ListResourceTemplatesRequestSchema,
  ListToolsRequestSchema,
  McpError,
  ReadResourceRequestSchema,
  type CallToolResult,
} from '@modelcontextprotocol/sdk/types.js';
import { z, type ZodType } from 'zod';
import { FRAMEWORK_INTEGRATION } from '../design/integration.js';
import { readProjectContext } from '../design/project.js';
import { RHYTHM } from '../design/rhythm.js';
import { THEMING } from '../design/theming.js';
import {
  applyDesignPatchInputShape,
  beginDesignInputShape,
  ensureMacroRegistryLoaded,
  getDesignContextInputShape,
  getMacroBlockInputShape,
  handleApplyDesignPatch,
  handleBeginDesign,
  handleGetDesignContext,
  handleGetMacroBlock,
  handleSearchMacroBlocks,
  handleValidateDesign,
  searchMacroBlocksInputShape,
  validateDesignInputShape,
} from '../macros/tools.js';
import { registry } from '../registry/index.js';
import {
  getFsmRecipeInputShape,
  getRhythmRulesInputShape,
  handleGetFsmRecipe,
  handleGetRhythmRules,
} from '../semantics/tools.js';
import { DEFAULT_STAGE_MAX_BYTES, jsonResult, stageJsonResult } from '../tools/budget.js';
import { componentSyntaxInputShape, runComponentSyntax, runComponentSyntaxBatch } from '../tools/component-syntax.js';
import { composeStackInputShape, fitComposeStackOutput, runComposeStack, stacksCatalog } from '../tools/compose-stack.js';
import { creativeDirectorInputShape, runCreativeDirector } from '../tools/creative-director.js';
import { getComponentDetails } from '../tools/details.js';
import { fitChartBlueprintOutput, getChartBlueprintInputShape, runGetChartBlueprint } from '../tools/get-chart-blueprint.js';
import { listChartsInputShape, chartsCatalog, runListCharts } from '../tools/list-charts.js';
import { pageArchitectInputShape, pageBlueprintsCatalog, runPageArchitect } from '../tools/page-architect.js';
import { QUALITY_INSPECTOR_MAX_BYTES, qualityInspectorInputShape, runQualityInspector, runQualityInspectorBatch } from '../tools/quality-inspector.js';
import { rulesEnforcerInputShape, runRulesEnforcer, TECHNICAL_RULES } from '../tools/rules-enforcer.js';
import { searchComponents } from '../tools/search.js';
import { setupConfigInputShape, runSetupConfig } from '../tools/setup-config.js';
import { suggestIds } from '../tools/suggest.js';
import { parseToolInput } from '../tools/tool-input.js';
import { VALIDATE_COMPOSITION_MAX_BYTES, validateComposition } from '../tools/validate.js';
import { SERVER_VERSION } from './version.js';

export const SERVER_NAME = 'basecoat-ui-mcp';
export { SERVER_VERSION };

/** MCP resource not found (custom JSON-RPC code). */
export const RESOURCE_NOT_FOUND_CODE = -32002;

const READ_ANNOTATIONS = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
} as const;

/** Mutations are idempotent when the same operationId and request are replayed. */
const MUTATION_ANNOTATIONS = {
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
} as const;

interface ToolDefinition {
  name: string;
  title: string;
  description: string;
  inputSchema: ZodType;
  annotations: typeof READ_ANNOTATIONS | typeof MUTATION_ANNOTATIONS;
  run: (parsedInput: unknown, projectRoot: string) => CallToolResult | Promise<CallToolResult>;
}

const SearchComponentsSchema = z.strictObject({
  intent: z.string().max(200).optional().describe('Semantic intent or use case (e.g., "modal dialog", "user menu", "data table", "form field").'),
  query: z.string().max(200).optional().describe('Direct component ID or name keyword to filter (e.g., "dialog", "button", "table").'),
  id: z.string().max(80).optional().describe('Alternative component identifier alias.'),
  componentId: z.string().max(80).optional().describe('Alternative component identifier alias.'),
  component: z.string().max(80).optional().describe('Component identifier alias (matches basecoat_component_syntax).'),
  name: z.string().max(80).optional().describe('Alternative component identifier alias.'),
  environment: z.enum(['html', 'astro', 'react', 'vue', 'svelte']).optional().describe('Accepted, unused.'),
});

const ComponentDetailsSchema = z.strictObject({
  id: z.string().max(80).optional().describe('Basecoat component ID from search_components (e.g., "button", "dialog", "sheet", "trace").'),
  componentId: z.string().max(80).optional().describe('Alternative component identifier alias.'),
  component: z.string().max(80).optional().describe('Component identifier alias (matches basecoat_component_syntax).'),
  name: z.string().max(80).optional().describe('Alternative component identifier alias.'),
  environment: z.enum(['html', 'astro', 'react', 'vue', 'svelte']).optional().describe('Target framework/environment template to output (defaults to "html").'),
});

const ValidateCompositionSchema = z.strictObject({
  code: z.string().max(VALIDATE_COMPOSITION_MAX_BYTES).optional().describe('HTML, Astro, JS, or TS source code to validate statically against Basecoat 1.5.2 rules and tokens.'),
  html: z.string().max(VALIDATE_COMPOSITION_MAX_BYTES).optional().describe('Alias for code parameter. Pass code, html, or markup.'),
  markup: z.string().max(VALIDATE_COMPOSITION_MAX_BYTES).optional().describe('Alias for code parameter. Pass code, html, or markup.'),
  filePath: z.string().max(512).optional().describe('Relative or workspace project file path (HTML, Astro, JS, or TS) to validate directly from disk.'),
  projectRoot: z.string().max(512).optional().describe('Optional project/workspace root directory within the host boundary.'),
  semanticProfile: z.string().max(64).optional().describe('Rhythm profile ID, e.g. "default". Omit to skip the profile check.'),
  densityProfile: z.enum(['comfortable', 'compact']).optional().describe('Optical spacing density profile ("comfortable" or "compact").'),
  environment: z.enum(['html', 'astro', 'js', 'ts', 'react', 'vue', 'svelte']).optional().describe('Target environment (auto-inferred for .astro/.js/.ts paths).'),
  stylePack: z.enum(['vega', 'nova', 'maia', 'lyra', 'mira', 'luma', 'sera', 'rhea']).optional().describe('Basecoat style pack context (mira/lyra default densityProfile to compact).'),
  allowClasses: z.array(z.string().max(80)).max(64).optional().describe('Additional custom project CSS classes allowed alongside Basecoat namespaces.'),
  scope: z.enum(['document', 'main']).optional().describe('Inspection scope: "document" (default) or "main" (isolate <main>...</main> preserving line numbers).'),
  cms: z.boolean().optional().describe('Rendered CMS/SSR live-page mode (ignores CMS core inline resets, host scripts, and third-party plugin embeds).'),
  allowedOrigins: z.array(z.string().max(200)).max(16).optional().describe('Self-hosted site origins treated as local assets rather than CDN dependencies.'),
});

const SearchMacroBlocksSchema = z.strictObject({
  ...searchMacroBlocksInputShape,
  query: z.string().max(200).optional().describe('Search query alias for q.'),
});
const GetMacroBlockSchema = z.strictObject(getMacroBlockInputShape);
const BeginDesignSchema = z.strictObject(beginDesignInputShape);
const GetDesignContextSchema = z.strictObject(getDesignContextInputShape);
const ApplyDesignPatchSchema = z.strictObject(applyDesignPatchInputShape);
const ValidateDesignSchema = z.strictObject(validateDesignInputShape);
const GetRhythmRulesSchema = z.strictObject(getRhythmRulesInputShape);
const GetFsmRecipeSchema = z.strictObject(getFsmRecipeInputShape);
const SetupConfigSchema = z.strictObject(setupConfigInputShape);
const PageArchitectSchema = z.strictObject(pageArchitectInputShape);
const RulesEnforcerSchema = z.strictObject(rulesEnforcerInputShape);
const CreativeDirectorSchema = z.strictObject(creativeDirectorInputShape);
const ComposeStackSchema = z.strictObject(composeStackInputShape);
const ComponentSyntaxSchema = z.strictObject(componentSyntaxInputShape);
const ListChartsSchema = z.strictObject(listChartsInputShape);
const GetChartBlueprintSchema = z.strictObject(getChartBlueprintInputShape);
const QualityInspectorSchema = z.strictObject(qualityInspectorInputShape);

function handleComponentDetailsCall(raw: unknown): CallToolResult {
  const input = raw as z.infer<typeof ComponentDetailsSchema>;
  const targetId = input.id ?? input.componentId ?? input.component ?? input.name;
  return jsonResult(getComponentDetails(targetId, input.environment ?? 'html'));
}

function isWithinRoot(targetAbs: string, rootAbs: string): boolean {
  return targetAbs === rootAbs || targetAbs.startsWith(rootAbs + sep);
}

function canonicalizeExistingDir(dirPath: string): string | null {
  try {
    const real = realpathSync(resolve(dirPath));
    return statSync(real).isDirectory() ? real : null;
  } catch {
    return null;
  }
}

function resolveCandidateWithinRoot(rootReal: string, rawFilePath: string): string | null {
  const candidateLex = resolve(rootReal, rawFilePath);
  if (isWithinRoot(candidateLex, rootReal)) return candidateLex;
  if (isAbsolute(rawFilePath) && !rawFilePath.split(/[\\/]+/).includes('..')) {
    const parentReal = canonicalizeExistingDir(dirname(candidateLex));
    if (parentReal && isWithinRoot(parentReal, rootReal)) return candidateLex;
  }
  return null;
}

function resolveSanctionedScratchRoot(rawFilePath: string): string | null {
  if (!isAbsolute(rawFilePath)) return null;
  if (rawFilePath.split(/[\\/]+/).includes('..')) return null;
  const resolvedInput = resolve(rawFilePath);

  const envScratch = process.env.ANTIGRAVITY_SCRATCH_DIR?.trim();
  if (envScratch) {
    const envScratchReal = canonicalizeExistingDir(envScratch);
    if (envScratchReal) {
      const envScratchLex = resolve(envScratch);
      if (isWithinRoot(resolvedInput, envScratchReal) || isWithinRoot(resolvedInput, envScratchLex)) {
        return envScratchReal;
      }
    }
  }

  const match = /^(.+?)[\\/]\.gemini[\\/]antigravity[\\/]brain[\\/]([0-9a-fA-F-]{8,64})[\\/]scratch(?:[\\/]|$)/.exec(resolvedInput);
  if (!match) return null;
  const [, homePrefix, convId] = match;
  const homeReal = canonicalizeExistingDir(process.env.HOME || homedir());
  const prefixReal = canonicalizeExistingDir(homePrefix!);
  if (!homeReal || !prefixReal || prefixReal !== homeReal) return null;
  return canonicalizeExistingDir(join(homeReal, '.gemini', 'antigravity', 'brain', convId!, 'scratch'));
}

function readBoundedProjectFile(
  effectiveRootReal: string,
  rawFilePath: string,
  maxBytes: number,
  ceilingAbs?: string,
): { ok: true; content: string; targetReal: string } | { ok: false; error: string } {
  let targetLex = resolveCandidateWithinRoot(effectiveRootReal, rawFilePath);
  let allowedRoot = effectiveRootReal;
  let existsUnderEffective = false;
  if (targetLex) {
    try {
      lstatSync(targetLex);
      existsUnderEffective = true;
    } catch {
      existsUnderEffective = false;
    }
  }

  if (!existsUnderEffective && ceilingAbs && ceilingAbs !== effectiveRootReal) {
    const hasDotDot = rawFilePath.split(/[\\/]+/).includes('..');
    if (isAbsolute(rawFilePath) || !hasDotDot) {
      const ceilingCandidate = resolveCandidateWithinRoot(ceilingAbs, rawFilePath);
      if (ceilingCandidate) {
        try {
          lstatSync(ceilingCandidate);
          targetLex = ceilingCandidate;
          allowedRoot = ceilingAbs;
        } catch {
          // Entry does not exist under ceilingAbs; fall through to scratch or containment/ENOENT.
        }
      }
    }
  }

  if (!targetLex) {
    const scratchReal = resolveSanctionedScratchRoot(rawFilePath);
    if (scratchReal) {
      targetLex = resolve(rawFilePath);
      allowedRoot = scratchReal;
    }
  }

  if (!targetLex) {
    return { ok: false, error: `filePath must stay within projectRoot (${effectiveRootReal}): ${rawFilePath}` };
  }

  let linkStat;
  try {
    linkStat = lstatSync(targetLex);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return { ok: false, error: `File not found: ${rawFilePath}` };
    }
    return { ok: false, error: `File cannot be accessed: ${rawFilePath}` };
  }
  if (linkStat.isSymbolicLink()) {
    return { ok: false, error: `Symlink files are not followed: ${rawFilePath}` };
  }
  if (!linkStat.isFile()) {
    return { ok: false, error: `Path is not a regular file: ${rawFilePath}` };
  }
  if (linkStat.size > maxBytes) {
    return { ok: false, error: `File exceeds the ${Math.round(maxBytes / 1024)} KiB UTF-8 limit: ${rawFilePath}` };
  }

  let targetReal: string;
  try {
    targetReal = realpathSync(targetLex);
  } catch {
    return { ok: false, error: `File not found: ${rawFilePath}` };
  }
  if (!isWithinRoot(targetReal, allowedRoot)) {
    return { ok: false, error: `filePath must stay within projectRoot (${allowedRoot}): ${rawFilePath}` };
  }

  let fd: number | undefined;
  try {
    fd = openSync(targetReal, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    const fdStat = fstatSync(fd);
    if (!fdStat.isFile()) {
      return { ok: false, error: `Path is not a regular file: ${rawFilePath}` };
    }
    if (fdStat.size > maxBytes) {
      return { ok: false, error: `File exceeds the ${Math.round(maxBytes / 1024)} KiB UTF-8 limit: ${rawFilePath}` };
    }
    const buf = Buffer.alloc(maxBytes + 1);
    let total = 0;
    while (total < buf.length) {
      const bytesRead = readSync(fd, buf, total, buf.length - total, null);
      if (bytesRead === 0) break;
      total += bytesRead;
    }
    if (total > maxBytes) {
      return { ok: false, error: `File exceeds the ${Math.round(maxBytes / 1024)} KiB UTF-8 limit: ${rawFilePath}` };
    }
    return { ok: true, content: buf.toString('utf8', 0, total), targetReal };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ELOOP') {
      return { ok: false, error: `Symlink files are not followed: ${rawFilePath}` };
    }
    return { ok: false, error: `File cannot be read: ${rawFilePath}` };
  } finally {
    if (fd !== undefined) closeSync(fd);
  }
}

function inferEnclosingProjectRoot(targetAbs: string, ceilingAbs: string): string {
  let dir = dirname(targetAbs);
  let gitOrWorkspaceRoot: string | null = null;
  let nearestPkgRoot: string | null = null;

  while (isWithinRoot(dir, ceilingAbs)) {
    if (existsSync(join(dir, '.git')) || existsSync(join(dir, 'pnpm-workspace.yaml'))) {
      gitOrWorkspaceRoot = dir;
    }
    if (
      !nearestPkgRoot &&
      (existsSync(join(dir, 'package.json')) ||
        existsSync(join(dir, 'astro.config.mjs')) ||
        existsSync(join(dir, 'astro.config.ts')))
    ) {
      nearestPkgRoot = dir;
    }
    if (dir === ceilingAbs) break;
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }

  return gitOrWorkspaceRoot ?? nearestPkgRoot ?? ceilingAbs;
}

function resolveEffectiveRoot(
  serverProjectRoot: string,
  requestedProjectRoot?: string,
): { ok: true; effectiveRoot: string; ceilingAbs: string } | { ok: false; result: CallToolResult } {
  const ceilingLex = resolve(serverProjectRoot);
  const ceilingAbs = canonicalizeExistingDir(ceilingLex) ?? ceilingLex;
  if (!requestedProjectRoot) {
    return { ok: true, effectiveRoot: ceilingAbs, ceilingAbs };
  }
  const candidateLex = resolve(ceilingAbs, requestedProjectRoot);
  const candidateReal = canonicalizeExistingDir(candidateLex);
  // One message for missing and outside, so a caller cannot probe which directories exist.
  if (!candidateReal || !isWithinRoot(candidateReal, ceilingAbs)) {
    return {
      ok: false,
      result: { ...jsonResult({ error: `projectRoot must be an existing directory within host root (${ceilingAbs}).` }), isError: true },
    };
  }
  return { ok: true, effectiveRoot: candidateReal, ceilingAbs };
}

export function inferEnvironmentFromPath(filePath: string): 'html' | 'astro' | 'js' | 'ts' | 'vue' | 'svelte' | undefined {
  const lower = filePath.toLowerCase();
  if (lower.endsWith('.astro')) return 'astro';
  if (lower.endsWith('.vue')) return 'vue';
  if (lower.endsWith('.svelte')) return 'svelte';
  if (lower.endsWith('.ts') || lower.endsWith('.mts') || lower.endsWith('.cts')) return 'ts';
  if (lower.endsWith('.js') || lower.endsWith('.mjs') || lower.endsWith('.cjs')) return 'js';
  if (lower.endsWith('.php') || lower.endsWith('.phtml')) return 'html';
  return undefined;
}

function resolveSourceInput(
  input: {
    code?: string;
    html?: string;
    markup?: string;
    filePath?: string;
    projectRoot?: string;
    environment?: 'html' | 'astro' | 'js' | 'ts' | 'react' | 'vue' | 'svelte';
  },
  serverProjectRoot: string,
  requiredMessage: string,
  maxBytes: number = VALIDATE_COMPOSITION_MAX_BYTES,
):
  | { ok: true; source: string; effectiveProjectRoot: string; environment?: 'html' | 'astro' | 'js' | 'ts' | 'react' | 'vue' | 'svelte' }
  | { ok: false; result: CallToolResult } {
  const rootCheck = resolveEffectiveRoot(serverProjectRoot, input.projectRoot);
  if (!rootCheck.ok) return rootCheck;
  const { effectiveRoot, ceilingAbs } = rootCheck;

  const inlineCandidates = [input.code, input.html, input.markup].filter((v): v is string => v !== undefined);
  if (inlineCandidates.length > 1 && new Set(inlineCandidates).size > 1) {
    return {
      ok: false,
      result: { ...jsonResult({ error: 'code, html, and markup differ; pass one field or matching values.' }), isError: true },
    };
  }
  if (inlineCandidates.length > 0 && input.filePath !== undefined) {
    return {
      ok: false,
      result: { ...jsonResult({ error: 'Pass either inline markup (code/html/markup) or filePath, not both.' }), isError: true },
    };
  }
  if (input.filePath !== undefined) {
    const fileRead = readBoundedProjectFile(effectiveRoot, input.filePath, maxBytes, ceilingAbs);
    if (!fileRead.ok) {
      return {
        ok: false,
        result: { ...jsonResult({ error: fileRead.error }), isError: true },
      };
    }
    const inferredEnv = input.environment ?? inferEnvironmentFromPath(input.filePath);
    const resolvedProjectRoot = input.projectRoot ? effectiveRoot : inferEnclosingProjectRoot(fileRead.targetReal, effectiveRoot);
    return { ok: true, source: fileRead.content, effectiveProjectRoot: resolvedProjectRoot, environment: inferredEnv };
  }
  const inlineSource = input.code ?? input.html ?? input.markup;
  if (inlineSource === undefined) {
    return {
      ok: false,
      result: { ...jsonResult({ error: requiredMessage }), isError: true },
    };
  }
  return { ok: true, source: inlineSource, effectiveProjectRoot: effectiveRoot, environment: input.environment };
}

function handleValidateCall(raw: unknown, projectRoot: string): CallToolResult {
  const input = raw as z.infer<typeof ValidateCompositionSchema>;
  const resolved = resolveSourceInput(input, projectRoot, 'Provide code or html (or markup/filePath) (required).');
  if (!resolved.ok) return resolved.result;
  return jsonResult(validateComposition(resolved.source, {
    semanticProfile: input.semanticProfile,
    densityProfile: input.densityProfile,
    environment: resolved.environment,
    stylePack: input.stylePack,
    allowClasses: input.allowClasses,
    scope: input.scope,
    cms: input.cms,
    allowedOrigins: input.allowedOrigins,
    projectRoot: resolved.effectiveProjectRoot,
  }));
}

function toolTitle(name: string): string {
  const special: Record<string, string> = {
    get_fsm_recipe: 'Get FSM Recipe',
    get_component_html: 'Get Component HTML',
    basecoat_setup_config: 'Basecoat Setup Config',
    basecoat_page_architect: 'Basecoat Page Architect',
    basecoat_rules_enforcer: 'Basecoat Rules Enforcer',
    basecoat_creative_director: 'Basecoat Creative Director',
    basecoat_compose_stack: 'Basecoat Compose Stack',
    basecoat_component_syntax: 'Basecoat Component Syntax',
    basecoat_list_charts: 'Basecoat List Charts',
    basecoat_get_chart_blueprint: 'Basecoat Get Chart Blueprint',
    basecoat_quality_inspector: 'Basecoat Quality Inspector',
  };
  if (special[name]) return special[name]!;
  return name
    .split('_')
    .map(part => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function jsonSchemaFor(schema: ZodType): Record<string, unknown> {
  const js = z.toJSONSchema(schema) as Record<string, unknown>;
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(js)) {
    if (key === '$schema') continue;
    clean[key] = value;
  }
  const props = clean.properties as Record<string, Record<string, unknown>> | undefined;
  if (props && Array.isArray(clean.required)) {
    const required = (clean.required as string[]).filter(key => {
      const prop = props[key];
      return prop !== undefined && !('default' in prop);
    });
    if (required.length > 0) clean.required = required;
    else delete clean.required;
  }
  return clean;
}

function buildTools(counts: {
  components: number;
  charts: number;
  blocks: number;
  pages: number;
  stacks: number;
  fsmRecipes: number;
}): ToolDefinition[] {
  return [
    {
      name: 'search_components',
      title: toolTitle('search_components'),
      description: `Find up to 8 compact Basecoat 1.5.2 component summaries across ${counts.components} components by intent, query, or component/id/componentId/name. Next step: Call get_component_details or basecoat_component_syntax with the selected id.`,
      inputSchema: SearchComponentsSchema,
      annotations: READ_ANNOTATIONS,
      run: raw => jsonResult(searchComponents(raw as z.infer<typeof SearchComponentsSchema>)),
    },
    {
      name: 'get_component_details',
      title: toolTitle('get_component_details'),
      description: `Get one minimal component template (<= 1999 B), dependencies, and composition tips across ${counts.components} Basecoat components using id, componentId, component, or name (html, astro, react, vue, svelte). Empty {} returns the catalog index.`,
      inputSchema: ComponentDetailsSchema,
      annotations: READ_ANNOTATIONS,
      run: raw => handleComponentDetailsCall(raw),
    },
    {
      name: 'get_component_html',
      title: toolTitle('get_component_html'),
      description: `Fetch HTML markup template (<= 1999 B) and dependencies for any of the ${counts.components} Basecoat components using id, componentId, component, or name. Empty {} returns the catalog index.`,
      inputSchema: ComponentDetailsSchema,
      annotations: READ_ANNOTATIONS,
      run: raw => handleComponentDetailsCall(raw),
    },
    {
      name: 'validate_composition',
      title: toolTitle('validate_composition'),
      description: '[STAGE 4: QUALITY AUDIT] Statically check HTML/Astro/PHP/JS/TS source (inline code/html/markup, workspace filePath, or sanctioned brain scratch/ path) with optional scope="main", cms=true, and allowedOrigins (auto-detects canonical same-origin assets) for Basecoat 1.5.2 traps, rhythm, FSM bindings, unlayered resets, legacy classes, and WCAG/APCA contrast.',
      inputSchema: ValidateCompositionSchema,
      annotations: READ_ANNOTATIONS,
      run: (raw, projectRoot) => handleValidateCall(raw, projectRoot),
    },
    {
      name: 'validate_markup',
      title: toolTitle('validate_markup'),
      description: '[STAGE 4: QUALITY AUDIT] Alias of validate_composition. Statically check HTML/Astro/PHP/JS/TS markup (inline, filePath, or scratch/ path; supports scope="main", cms=true, allowedOrigins) for Basecoat 1.5.2 syntax, rhythm, FSM, and contrast issues.',
      inputSchema: ValidateCompositionSchema,
      annotations: READ_ANNOTATIONS,
      run: (raw, projectRoot) => handleValidateCall(raw, projectRoot),
    },
    {
      name: 'search_macro_blocks',
      title: toolTitle('search_macro_blocks'),
      description: `Search ${counts.blocks} approved macro layout blocks by query, role, family, or tag. Returns summaries and immutable refs; use cursors for more.`,
      inputSchema: SearchMacroBlocksSchema,
      annotations: READ_ANNOTATIONS,
      run: (raw, projectRoot) => {
        const { query, ...rest } = raw as z.infer<typeof SearchMacroBlocksSchema>;
        const normalized = {
          ...rest,
          ...(rest.q === undefined && query !== undefined ? { q: query } : {}),
        };
        return handleSearchMacroBlocks(normalized, projectRoot);
      },
    },
    {
      name: 'get_macro_block',
      title: toolTitle('get_macro_block'),
      description: `Retrieve sections of a compiled macro block blueprint across ${counts.blocks} blocks (default "all" returns manifest + structure; pass section or cursor for details).`,
      inputSchema: GetMacroBlockSchema,
      annotations: READ_ANNOTATIONS,
      run: (raw, projectRoot) => handleGetMacroBlock(raw as z.infer<typeof GetMacroBlockSchema>, projectRoot),
    },
    {
      name: 'begin_design',
      title: toolTitle('begin_design'),
      description: 'Create a persistent design session under the host project root. Pass designId, profile, operationId, and optional decisions.',
      inputSchema: BeginDesignSchema,
      annotations: MUTATION_ANNOTATIONS,
      run: (raw, projectRoot) => handleBeginDesign(raw as z.infer<typeof BeginDesignSchema>, projectRoot),
    },
    {
      name: 'get_design_context',
      title: toolTitle('get_design_context'),
      description: 'Read a focused design view (sessions when no designId, overview, decisions, graph, rules, focus, or next). Does not create sessions.',
      inputSchema: GetDesignContextSchema,
      annotations: READ_ANNOTATIONS,
      run: (raw, projectRoot) => handleGetDesignContext(raw as z.infer<typeof GetDesignContextSchema>, projectRoot),
    },
    {
      name: 'apply_design_patch',
      title: toolTitle('apply_design_patch'),
      description: 'Apply design graph operations atomically. A replay is idempotent if it passes operationId or expectedRevision.',
      inputSchema: ApplyDesignPatchSchema,
      annotations: MUTATION_ANNOTATIONS,
      run: (raw, projectRoot) => handleApplyDesignPatch(raw as z.infer<typeof ApplyDesignPatchSchema>, projectRoot),
    },
    {
      name: 'validate_design',
      title: toolTitle('validate_design'),
      description: 'Validate a design session (or one page) in draft or complete mode. Returns totals plus paginated diagnostics.',
      inputSchema: ValidateDesignSchema,
      annotations: READ_ANNOTATIONS,
      run: (raw, projectRoot) => handleValidateDesign(raw as z.infer<typeof ValidateDesignSchema>, projectRoot),
    },
    {
      name: 'get_rhythm_rules',
      title: toolTitle('get_rhythm_rules'),
      description: 'Read effective semantic rhythm rules by family using profile, profileId, density, or densityProfile ("compact", "comfortable", "mira" aliases supported; exposes requestedProfile, resolvedDensity, and approvedSpacingSteps) and limit up to 100. Supports .basecoat/rhythm.json overrides.',
      inputSchema: GetRhythmRulesSchema,
      annotations: READ_ANNOTATIONS,
      run: (raw, projectRoot) => handleGetRhythmRules(raw as z.infer<typeof GetRhythmRulesSchema>, projectRoot),
    },
    {
      name: 'get_fsm_recipe',
      title: toolTitle('get_fsm_recipe'),
      description: `Read ${counts.fsmRecipes} deterministic FSM recipes covering Basecoat 1.5.2 controllers (states, events, guards, actions, transitions, or section="controller" wiring). section="controller" without recipe lists all.`,
      inputSchema: GetFsmRecipeSchema,
      annotations: READ_ANNOTATIONS,
      run: raw => handleGetFsmRecipe(raw as z.infer<typeof GetFsmRecipeSchema>),
    },
    {
      name: 'basecoat_setup_config',
      title: toolTitle('basecoat_setup_config'),
      description: '[STAGE 1: ARCHITECT] Generate Tailwind CSS v4 @import directives, Basecoat 1.5.2 style pack, php/wordpress @tailwindcss/cli + @source setup, optional typeset.css, OKLCH tokens, and dark-mode bootstrap. Pass components: [...] for lean modular CSS (< 85 KB) targeting Mobile PageSpeed 100.',
      inputSchema: SetupConfigSchema,
      annotations: READ_ANNOTATIONS,
      run: raw => stageJsonResult(runSetupConfig(raw as z.infer<typeof SetupConfigSchema>), DEFAULT_STAGE_MAX_BYTES),
    },
    {
      name: 'basecoat_page_architect',
      title: toolTitle('basecoat_page_architect'),
      description: `[STAGE 1: ARCHITECT] Browse ${counts.pages} SaaS & editorial page blueprints (list=true, shellKind, or saasArchetype), ${counts.blocks} macro blocks, and 11 recipes with container grid contracts and antiSlopRequirements (shells live in basecoat_compose_stack).`,
      inputSchema: PageArchitectSchema,
      annotations: READ_ANNOTATIONS,
      run: raw => stageJsonResult(runPageArchitect(raw as z.infer<typeof PageArchitectSchema>), DEFAULT_STAGE_MAX_BYTES),
    },
    {
      name: 'basecoat_rules_enforcer',
      title: toolTitle('basecoat_rules_enforcer'),
      description: `[STAGE 2: RULES & RHYTHM] Tailwind v4, FSM, token and landmark rules, or a snippet audit. Returns a few cut rules; id=<ruleId> gives one whole, all ${TECHNICAL_RULES.length} are at basecoat://catalog/rules.`,
      inputSchema: RulesEnforcerSchema,
      annotations: READ_ANNOTATIONS,
      run: raw => jsonResult(runRulesEnforcer(raw as z.infer<typeof RulesEnforcerSchema>)),
    },
    {
      name: 'basecoat_creative_director',
      title: toolTitle('basecoat_creative_director'),
      description: '[STAGE 2: RULES & RHYTHM] Kanso guidance and 8 style packs (vega..rhea). topic "all" (default) is a digest without anti-slop, composition, motion, trend or density guidance: request those, icons, images and experience by topic.',
      inputSchema: CreativeDirectorSchema,
      annotations: READ_ANNOTATIONS,
      run: (raw, projectRoot) => jsonResult(runCreativeDirector(raw as z.infer<typeof CreativeDirectorSchema>, projectRoot)),
    },
    {
      name: 'basecoat_compose_stack',
      title: toolTitle('basecoat_compose_stack'),
      description: `[STAGE 3: SYNTAX & STACKS] Hydrate 24 canonical shells (editorial-portal-shell, ai-agent-studio-shell, saas-*, sidebar-01..16) and ${counts.stacks} stacks covering 71/71 Basecoat components (list=true, includeController=true).`,
      inputSchema: ComposeStackSchema,
      annotations: READ_ANNOTATIONS,
      run: raw => stageJsonResult(fitComposeStackOutput(runComposeStack(raw as z.infer<typeof ComposeStackSchema>)), DEFAULT_STAGE_MAX_BYTES),
    },
    {
      name: 'basecoat_component_syntax',
      title: toolTitle('basecoat_component_syntax'),
      description: `[STAGE 3: SYNTAX & STACKS] Retrieve FSM-bound markup (single component or batch components: [...] up to 16) with state, variant, size (xs..lg/icon*; Mira button 20/24/28/32px, form-bar 36px vs Vega 32/36/40px), icon, and skillUri across ${counts.components} Basecoat components.`,
      inputSchema: ComponentSyntaxSchema,
      annotations: READ_ANNOTATIONS,
      run: raw => {
        const input = raw as z.infer<typeof ComponentSyntaxSchema>;
        if (Array.isArray(input.components)) {
          return stageJsonResult(runComponentSyntaxBatch(input), DEFAULT_STAGE_MAX_BYTES);
        }
        return jsonResult(runComponentSyntax(input));
      },
    },
    {
      name: 'basecoat_list_charts',
      title: toolTitle('basecoat_list_charts'),
      description: `[STAGE 3: SYNTAX & STACKS] List and filter ${counts.charts} Basecoat ApexCharts and SVG data visualization blueprints by category or keyword.`,
      inputSchema: ListChartsSchema,
      annotations: READ_ANNOTATIONS,
      run: raw => stageJsonResult(runListCharts(raw as z.infer<typeof ListChartsSchema>), DEFAULT_STAGE_MAX_BYTES),
    },
    {
      name: 'basecoat_get_chart_blueprint',
      title: toolTitle('basecoat_get_chart_blueprint'),
      description: `[STAGE 3: SYNTAX & STACKS] Retrieve chart markup, CSS tokens (--chart-1..5), and framework mount code across ${counts.charts} chart blueprints.`,
      inputSchema: GetChartBlueprintSchema,
      annotations: READ_ANNOTATIONS,
      run: raw => stageJsonResult(fitChartBlueprintOutput(runGetChartBlueprint(raw as z.infer<typeof GetChartBlueprintSchema>)), DEFAULT_STAGE_MAX_BYTES),
    },
    {
      name: 'basecoat_quality_inspector',
      title: toolTitle('basecoat_quality_inspector'),
      description: '[STAGE 4: QUALITY AUDIT] Audit inline code, single filePath, batch filePaths/files (up to 1000, including sanctioned brain scratch/ paths) across HTML/Astro/PHP/JS/TS, or inline snippets (up to 200) with Score (0-100), Grade (A-F), scope="main" & cms=true live-page mode, auto canonical same-origin detection, zero-JS <details name>/--slider-value support, auto-inferred projectRoot CSS/JS discovery, and 21 Basecoat & modern-web layout/theme/a11y traps.',
      inputSchema: QualityInspectorSchema,
      annotations: READ_ANNOTATIONS,
      run: (raw, projectRoot) => {
        const input = raw as z.infer<typeof QualityInspectorSchema>;
        if (Array.isArray(input.snippets)) {
          if (
            input.code !== undefined ||
            input.html !== undefined ||
            input.markup !== undefined ||
            input.filePath !== undefined ||
            input.filePaths !== undefined ||
            input.files !== undefined
          ) {
            return {
              ...jsonResult({ error: 'Pass snippets alone without code/html/markup/filePath/filePaths/files.' }),
              isError: true,
            };
          }
          const rootCheck = resolveEffectiveRoot(projectRoot, input.projectRoot);
          if (!rootCheck.ok) return rootCheck.result;
          const { effectiveRoot } = rootCheck;
          const batchItems = input.snippets.map((item, idx) =>
            typeof item === 'string'
              ? {
                  filePath: `snippet-${idx + 1}`,
                  code: item,
                  projectRoot: effectiveRoot,
                  environment: input.environment,
                }
              : {
                  filePath: item.id ?? item.label ?? `snippet-${idx + 1}`,
                  code: item.code,
                  projectRoot: effectiveRoot,
                  environment: item.environment ?? input.environment,
                },
          );
          return stageJsonResult(
            runQualityInspectorBatch(batchItems, {
              semanticProfile: input.semanticProfile,
              densityProfile: input.densityProfile,
              stylePack: input.stylePack,
              allowClasses: input.allowClasses,
              scope: input.scope,
              cms: input.cms,
              allowedOrigins: input.allowedOrigins,
              enforceFsm: input.enforceFsm,
              includeResults: true,
            }),
            DEFAULT_STAGE_MAX_BYTES,
          );
        }

        if (Array.isArray(input.files)) {
          if (
            input.code !== undefined ||
            input.html !== undefined ||
            input.markup !== undefined ||
            input.filePath !== undefined ||
            input.filePaths !== undefined ||
            input.snippets !== undefined
          ) {
            return {
              ...jsonResult({ error: 'Pass files alone without code/html/markup/filePath/filePaths/snippets.' }),
              isError: true,
            };
          }
          const rootCheck = resolveEffectiveRoot(projectRoot, input.projectRoot);
          if (!rootCheck.ok) return rootCheck.result;
          const { effectiveRoot } = rootCheck;
          const batchItems = input.files.map(item => ({
            filePath: item.filePath,
            code: item.code,
            projectRoot: effectiveRoot,
            environment:
              item.environment ??
              input.environment ??
              inferEnvironmentFromPath(item.filePath),
          }));
          return stageJsonResult(
            runQualityInspectorBatch(batchItems, {
              semanticProfile: input.semanticProfile,
              densityProfile: input.densityProfile,
              stylePack: input.stylePack,
              allowClasses: input.allowClasses,
              scope: input.scope,
              cms: input.cms,
              allowedOrigins: input.allowedOrigins,
              enforceFsm: input.enforceFsm,
            }),
            DEFAULT_STAGE_MAX_BYTES,
          );
        }

        if (Array.isArray(input.filePaths)) {
          if (
            input.code !== undefined ||
            input.html !== undefined ||
            input.markup !== undefined ||
            input.filePath !== undefined ||
            input.snippets !== undefined
          ) {
            return {
              ...jsonResult({ error: 'Pass filePaths alone without code/html/markup/filePath/snippets.' }),
              isError: true,
            };
          }
          const rootCheck = resolveEffectiveRoot(projectRoot, input.projectRoot);
          if (!rootCheck.ok) return rootCheck.result;
          const { effectiveRoot, ceilingAbs } = rootCheck;
          const batchItems: Array<{
            filePath: string;
            code: string;
            projectRoot: string;
            environment?: 'html' | 'astro' | 'js' | 'ts' | 'react' | 'vue' | 'svelte';
          }> = [];
          for (const rawPath of input.filePaths) {
            const fileRead = readBoundedProjectFile(effectiveRoot, rawPath, QUALITY_INSPECTOR_MAX_BYTES, ceilingAbs);
            if (!fileRead.ok) {
              return {
                ...jsonResult({ error: fileRead.error }),
                isError: true,
              };
            }
            const inferredEnv = input.environment ?? inferEnvironmentFromPath(rawPath);
            const resolvedProjectRoot = input.projectRoot
              ? effectiveRoot
              : inferEnclosingProjectRoot(fileRead.targetReal, effectiveRoot);
            batchItems.push({
              filePath: rawPath,
              code: fileRead.content,
              projectRoot: resolvedProjectRoot,
              environment: inferredEnv,
            });
          }
          return stageJsonResult(
            runQualityInspectorBatch(batchItems, {
              semanticProfile: input.semanticProfile,
              densityProfile: input.densityProfile,
              stylePack: input.stylePack,
              allowClasses: input.allowClasses,
              scope: input.scope,
              cms: input.cms,
              allowedOrigins: input.allowedOrigins,
              enforceFsm: input.enforceFsm,
            }),
            DEFAULT_STAGE_MAX_BYTES,
          );
        }

        const resolved = resolveSourceInput(
          input,
          projectRoot,
          'Provide code, html, markup, filePath, filePaths, files, or snippets (required).',
          QUALITY_INSPECTOR_MAX_BYTES,
        );
        if (!resolved.ok) return resolved.result;
        return stageJsonResult(
          runQualityInspector(resolved.source, {
            semanticProfile: input.semanticProfile,
            densityProfile: input.densityProfile,
            environment: resolved.environment,
            stylePack: input.stylePack,
            allowClasses: input.allowClasses,
            scope: input.scope,
            cms: input.cms,
            allowedOrigins: input.allowedOrigins,
            enforceFsm: input.enforceFsm,
            projectRoot: resolved.effectiveProjectRoot,
          }),
          DEFAULT_STAGE_MAX_BYTES,
        );
      },
    },
  ];
}

export const TOOL_ALIASES: Record<string, string> = {
  list_charts: 'basecoat_list_charts',
  get_chart_blueprint: 'basecoat_get_chart_blueprint',
  get_page_architect: 'basecoat_page_architect',
  enforce_rules: 'basecoat_rules_enforcer',
  get_creative_direction: 'basecoat_creative_director',
  get_component_syntax: 'basecoat_component_syntax',
  inspect_quality: 'basecoat_quality_inspector',
  compose_stack: 'basecoat_compose_stack',
  setup_config: 'basecoat_setup_config',
  list_blocks: 'search_macro_blocks',
  get_design_rules: 'basecoat_rules_enforcer',
  basecoat_search_components: 'search_components',
  basecoat_get_component_details: 'get_component_details',
  basecoat_get_component_html: 'get_component_html',
  basecoat_validate_composition: 'validate_composition',
  basecoat_validate_markup: 'validate_markup',
  basecoat_search_macro_blocks: 'search_macro_blocks',
  basecoat_get_macro_block: 'get_macro_block',
  basecoat_get_rhythm_rules: 'get_rhythm_rules',
  basecoat_get_fsm_recipe: 'get_fsm_recipe',
  basecoat_get_design_context: 'get_design_context',
  basecoat_begin_design: 'begin_design',
  basecoat_apply_design_patch: 'apply_design_patch',
  basecoat_validate_design: 'validate_design',
};

export const CANONICAL_TOOLS = [
  'apply_design_patch',
  'basecoat_component_syntax',
  'basecoat_compose_stack',
  'basecoat_creative_director',
  'basecoat_get_chart_blueprint',
  'basecoat_list_charts',
  'basecoat_page_architect',
  'basecoat_quality_inspector',
  'basecoat_rules_enforcer',
  'basecoat_setup_config',
  'begin_design',
  'get_component_details',
  'get_component_html',
  'get_design_context',
  'get_fsm_recipe',
  'get_macro_block',
  'get_rhythm_rules',
  'search_components',
  'search_macro_blocks',
  'validate_composition',
  'validate_design',
  'validate_markup',
] as const;

export const RESOURCE_TEMPLATES = [
  {
    uriTemplate: 'basecoat://skills/components/{id}',
    name: 'Component skill',
    description: 'Basecoat 1.5.2 component skill markdown by component id (e.g. button, sheet, trace).',
    mimeType: 'text/markdown',
  },
  {
    uriTemplate: 'basecoat://skills/files/{path}',
    name: 'Skills vault file',
    description: 'Raw Basecoat skill markdown file by relative path inside skills/.',
    mimeType: 'text/markdown',
  },
  {
    uriTemplate: 'basecoat://skills/{id}',
    name: 'Distilled skill',
    description: 'Master Basecoat skill markdown (core, dashboard, charts).',
    mimeType: 'text/markdown',
  },
  {
    uriTemplate: 'basecoat://design/{topic}',
    name: 'Design guide',
    description: 'Basecoat design guide markdown (rhythm, theming).',
    mimeType: 'text/markdown',
  },
  {
    uriTemplate: 'basecoat://catalog/{name}',
    name: 'Catalog dataset',
    description: 'Offline catalog JSON shard (components, stacks, charts, rules, pages, principles).',
    mimeType: 'application/json',
  },
] as const;

export interface PromptDef {
  name: string;
  description: string;
  arguments: Array<{ name: string; description: string; required?: boolean }>;
}

export const PROMPTS: readonly PromptDef[] = [
  {
    name: 'build_page',
    description: 'Plan and build a Basecoat UI 1.5.2 page using the 4-stage offline catalog workflow.',
    arguments: [
      { name: 'pageType', description: 'Page template id or intent (e.g. dashboard, auth-split-flow, settings).', required: true },
      { name: 'stylePack', description: 'Optional Basecoat style pack (vega, nova, maia, lyra, mira, luma, sera, rhea).', required: false },
      { name: 'density', description: 'Optional spatial density (compact, standard, comfortable).', required: false },
    ],
  },
  {
    name: 'audit_markup',
    description: 'Audit existing HTML/Astro markup with basecoat_quality_inspector and validate_composition.',
    arguments: [
      { name: 'markup', description: 'HTML or Astro markup snippet to audit.', required: true },
      { name: 'densityProfile', description: 'Optional density profile (comfortable or compact).', required: false },
    ],
  },
  {
    name: 'build_agent_chat',
    description: 'Build an AI agent chat and reasoning trace UI with Basecoat 1.5.2 chat primitives.',
    arguments: [
      {
        name: 'features',
        description: 'Optional comma-separated primitives (message-scroller, message, bubble, trace, code-block, attachment, questionnaire, marker).',
        required: false,
      },
    ],
  },
] as const;

function expandPrompt(name: string, args: Record<string, string>): string {
  switch (name) {
    case 'build_page': {
      const pageType = args.pageType!;
      const stylePack = args.stylePack || 'vega';
      const density = args.density || 'standard';
      // list: true filters by substring, so only a template id can be passed straight through.
      const architect = Object.hasOwn(pageBlueprintsCatalog.pages, pageType)
        ? `basecoat_page_architect { pageId: "${pageType}" } for scaffold + antiSlopRequirements`
        : `basecoat_page_architect { intent: "${pageType}" } for a scaffold ({ list: true } browses page ids)`;
      return (
        `Build a Basecoat UI 1.5.2 "${pageType}" page (stylePack: ${stylePack}, density: ${density}) using the 4-stage offline workflow:\n` +
        `1. Stage 1: Call basecoat_setup_config { stylePack: "${stylePack}", components: [...] } (supports astro, vanilla, nextjs, sveltekit, vite, htmx, php, wordpress; keep CSS < 85 KB) and ${architect}.\n` +
        `2. Stage 2: Call basecoat_rules_enforcer { category: "all" } and basecoat_creative_director { topic: "all", stylePack: "${stylePack}" }, then { topic: "anti-slop" } and { topic: "composition" }.\n` +
        `3. Stage 3: Call basecoat_compose_stack ({ shellId | stacks, includeController: true }) or basecoat_component_syntax ({ components: [...], size }) (set data-icon="inline-start|inline-end" on .btn SVGs; Mira .btn heights 20/24/28/32px, form-bar h-9=36px vs Vega 32/36/40px; never put border or max-w-prose on .card).\n` +
        `4. Stage 4: Audit assembled HTML/Astro/PHP via basecoat_quality_inspector (filePaths/code, stylePack: "${stylePack}", enforceFsm: true; pass scope: "main", cms: true for live CMS pages) targeting Score >= 90 / Grade A.`
      );
    }
    case 'audit_markup': {
      const markup = args.markup!;
      const density = args.densityProfile ? ` with densityProfile: "${args.densityProfile}"` : '';
      return (
        `Audit this Basecoat markup${density}:\n\n${markup}\n\n` +
        `Run basecoat_quality_inspector (enforceFsm: true; accepts filePaths/files up to 1000 incl. scratch/, snippets up to 200, or inline code; use scope: "main" + cms: true for rendered WordPress/CMS pages) for Score/Grade and 21 layout/theme/a11y/modern-web traps (monolithic CSS, --card==--secondary, .card+max-w-prose, inline height mismatch, missing .btn data-icon, :invalid vs :user-invalid, IME !isComposing, nested forms, headings in <summary>, redundant dialog role/aria-modal, nested links), then validate_composition. Check basecoat://design/theming and basecoat://design/rhythm for repairs.`
      );
    }
    case 'build_agent_chat': {
      const defaultFeatures = 'message-scroller, message, bubble, trace, code-block, attachment, questionnaire, marker';
      const requested = args.features?.trim() || defaultFeatures;
      return (
        `Build a Basecoat 1.5.2 AI agent chat and reasoning workspace incorporating: ${requested}.\n` +
        `1. Load basecoat-css/typeset in CSS (@import "basecoat-css/typeset";) for streaming prose inside .message / .bubble / .trace without layout shifts.\n` +
        `2. Inspect component templates via get_component_details or basecoat_component_syntax for: message-scroller, message, bubble, trace, code-block, attachment, questionnaire, and marker.\n` +
        `3. Load basecoat-css/basecoat + basecoat-css/code-block when copy buttons are included, use field-sizing-content (with min-h-*/max-h-*) on auto-growing prompt textareas, guard Enter-to-submit handlers with !event.isComposing && !event.shiftKey for IME safety, and use window.basecoat.deferMutations() during streaming DOM updates.\n` +
        `4. Verify the assembled chat view with basecoat_quality_inspector.`
      );
    }
    default:
      throw new McpError(ErrorCode.InvalidParams, `Unknown prompt "${name}".`);
  }
}

interface ResourceEntry {
  uri: string;
  name: string;
  description: string;
  mimeType: string;
  content: () => string | Promise<string>;
}

const CATALOG_SHARDS: ReadonlyArray<{ name: string; file: string; description: string }> = [
  { name: 'components', file: 'components-catalog.json', description: 'Curated Basecoat 1.5.2 components catalog JSON.' },
  { name: 'stacks', file: 'component-stacks.json', description: 'Composable shell, header, and content stack templates JSON.' },
  { name: 'charts', file: 'charts-catalog.json', description: 'Offline ApexCharts and SVG chart blueprints catalog JSON.' },
  { name: 'rules', file: 'implementation-rules.json', description: 'Indexed Tailwind v4, FSM, token, and accessibility rules JSON.' },
  { name: 'pages', file: 'page-architectures.json', description: '211 SaaS and editorial page blueprints catalog JSON.' },
  { name: 'principles', file: 'creative-principles.json', description: '11 Basecoat Kanso creative direction and anti-slop groups JSON.' },
];

function resolveExistingDir(relPath: string): string {
  const fromModule = fileURLToPath(new URL(`../../${relPath}`, import.meta.url));
  if (existsSync(fromModule)) return fromModule;
  const alt = fileURLToPath(new URL(`../${relPath}`, import.meta.url));
  if (existsSync(alt)) return alt;
  return fromModule;
}

function buildResources(projectRoot: string, skillsDir: string, catalogDir: string, componentCount: number): ResourceEntry[] {
  const resources: ResourceEntry[] = [
    {
      uri: 'basecoat://design/rhythm',
      name: 'design-rhythm',
      description: 'Content hierarchy, spatial rhythm, density, typography, and composition constraints.',
      mimeType: 'text/markdown',
      content: () => RHYTHM,
    },
    {
      uri: 'basecoat://design/theming',
      name: 'design-theming',
      description: 'Basecoat 1.5.2 token contract, html.dark resolver, unlayered reset rule, and style packs.',
      mimeType: 'text/markdown',
      content: () => THEMING,
    },
    {
      uri: 'basecoat://integration/frameworks',
      name: 'framework-integration',
      description: 'Basecoat 1.5.2 integration (Astro, Next.js, Vite, HTMX), deferMutations(), typeset.css, and templates.',
      mimeType: 'text/markdown',
      content: () => FRAMEWORK_INTEGRATION,
    },
    {
      uri: 'basecoat://project/context',
      name: 'project-context',
      description: 'Read DESIGN.md from the explicitly configured host project root; bounded local data.',
      mimeType: 'application/json',
      content: async () => JSON.stringify(await readProjectContext(projectRoot)),
    },
  ];

  for (const shard of CATALOG_SHARDS) {
    const filePath = join(catalogDir, shard.file);
    if (existsSync(filePath)) {
      resources.push({
        uri: `basecoat://catalog/${shard.name}`,
        name: `catalog-${shard.name}`,
        description: shard.description,
        mimeType: 'application/json',
        content: () => readFileSync(filePath, 'utf-8'),
      });
    }
  }

  if (!existsSync(skillsDir)) {
    return resources;
  }

  const corePath = join(skillsDir, 'basecoat', 'SKILL.md');
  if (existsSync(corePath)) {
    resources.push({
      uri: 'basecoat://skills/core',
      name: 'skills-core',
      description: `Master UI/UX protocol and ${componentCount}-component reference for Basecoat UI (pure Basecoat CSS, Tailwind CSS v4, Kanso minimalism, and FSM data-state contracts).`,
      mimeType: 'text/markdown',
      content: () => readFileSync(corePath, 'utf-8'),
    });
  }

  const dashboardPath = join(skillsDir, 'basecoat-dashboard', 'SKILL.md');
  if (existsSync(dashboardPath)) {
    resources.push({
      uri: 'basecoat://skills/dashboard',
      name: 'skills-dashboard',
      description: 'Master UI/UX architecture and generation protocol for Basecoat UI dashboard layouts, shell architectures, and block patterns.',
      mimeType: 'text/markdown',
      content: () => readFileSync(dashboardPath, 'utf-8'),
    });
  }

  const chartsPath = join(skillsDir, 'basecoat-charts', 'SKILL.md');
  if (existsSync(chartsPath)) {
    resources.push({
      uri: 'basecoat://skills/charts',
      name: 'skills-charts',
      description: 'Basecoat Charts skill for ApexCharts and SVG data visualization mapped to CSS tokens (--chart-1..5).',
      mimeType: 'text/markdown',
      content: () => readFileSync(chartsPath, 'utf-8'),
    });
  }

  function walk(currentDir: string): void {
    const entries = readdirSync(currentDir, { withFileTypes: true });
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      const fullPath = join(currentDir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.isFile() && entry.name.endsWith('.md')) {
        const relPath = relative(skillsDir, fullPath).replace(/\\/g, '/');
        resources.push({
          uri: `basecoat://skills/files/${relPath}`,
          name: `skills-file-${relPath.replace(/[^a-zA-Z0-9_-]/g, '-')}`,
          description: `Basecoat skill reference file: ${relPath}`,
          mimeType: 'text/markdown',
          content: () => readFileSync(fullPath, 'utf-8'),
        });

        if (relPath.startsWith('basecoat/components/')) {
          const componentId = relPath.slice('basecoat/components/'.length, -'.md'.length);
          resources.push({
            uri: `basecoat://skills/components/${componentId}`,
            name: `skills-component-${componentId}`,
            description: `Basecoat component skill markdown: ${componentId}`,
            mimeType: 'text/markdown',
            content: () => readFileSync(fullPath, 'utf-8'),
          });
        }

        if (relPath.startsWith('basecoat-charts/')) {
          const aliasRel = relPath.replace(/^basecoat-charts\//, 'charts/');
          resources.push({
            uri: `basecoat://skills/files/${aliasRel}`,
            name: `skills-file-${aliasRel.replace(/[^a-zA-Z0-9_-]/g, '-')}`,
            description: `Basecoat skill reference file alias: ${aliasRel}`,
            mimeType: 'text/markdown',
            content: () => readFileSync(fullPath, 'utf-8'),
          });
        }
      }
    }
  }

  walk(skillsDir);
  return resources;
}

function suggestResourceUris(requested: string, allUris: readonly string[], limit = 5): string[] {
  const ranked = suggestIds(requested, allUris, limit);
  const needle = requested.toLowerCase();
  const parts = needle.split('/').filter(p => p.length > 2);
  const scored = allUris
    .map(uri => {
      const lower = uri.toLowerCase();
      let score = 0;
      if (lower.includes(needle) || needle.includes(lower)) score += 20;
      for (const part of parts) {
        if (lower.includes(part)) score += 5;
      }
      const rankIdx = ranked.indexOf(uri);
      if (rankIdx >= 0) score += 10 - rankIdx * 2;
      return { uri, score };
    })
    .filter(item => item.score > 0)
    .sort((a, b) => b.score - a.score || a.uri.localeCompare(b.uri))
    .slice(0, limit)
    .map(item => item.uri);
  return scored.length > 0 ? scored : ranked;
}

function readDynamicSkillFile(skillsDir: string, rawPath: string): { text: string; mimeType: string } | null {
  const normalized = rawPath.replace(/^charts\//, 'basecoat-charts/');
  if (!normalized || normalized.startsWith('/') || normalized.includes('..') || normalized.includes('\\')) {
    return null;
  }
  const absSkills = resolve(skillsDir);
  const target = resolve(absSkills, normalized);
  if (!target.startsWith(absSkills + sep) || !target.endsWith('.md') || !existsSync(target)) {
    return null;
  }
  return { text: readFileSync(target, 'utf-8'), mimeType: 'text/markdown' };
}

export function createServer(projectRoot = process.cwd()): Server {
  // Reject oversized registry entries before advertising a healthy server.
  for (const { id } of registry.index) {
    getComponentDetails(id, 'astro');
    getComponentDetails(id, 'html');
    runComponentSyntax({ component: id, state: 'default', environment: 'html' });
  }
  const macroRegistry = ensureMacroRegistryLoaded();
  const sampleRules = runRulesEnforcer({ category: 'all' });

  const counts = {
    components: registry.index.length,
    charts: chartsCatalog.totalCharts,
    blocks: Object.keys(macroRegistry.blocks).length,
    pages: pageBlueprintsCatalog.totalPages,
    stacks: stacksCatalog.totalStacks,
    fsmRecipes: sampleRules.fsmContracts.length,
  };

  const MACRO_INSTRUCTIONS = [
    `Offline Basecoat UI 1.5.2 MCP (${counts.components} components, ${counts.pages} page blueprints, ${counts.blocks} macro blocks, 24 shells / ${counts.stacks} stacks, ${counts.charts} charts, ${counts.fsmRecipes} FSM recipes).`,
    '4-Stage Workflow (cheap-first):',
    '1. Stage 1: basecoat_setup_config (supports astro..htmx, php, wordpress; pass components: [...] for < 85 KB modular CSS; single pack only) & basecoat_page_architect ({ list: true, shellKind, saasArchetype } -> pageId).',
    '2. Stage 2: basecoat_rules_enforcer & basecoat_creative_director (11 creative groups incl. anti-slop/composition, Kanso rhythm, style packs vega..rhea).',
    '3. Stage 3: basecoat_compose_stack ({ shellId | stacks, includeController: true }), basecoat_component_syntax ({ component | components: [...], size }; set data-icon on labeled .btn SVGs; Mira button 20/24/28/32px, form-bar 36px vs Vega 32/36/40px), basecoat_list_charts & basecoat_get_chart_blueprint.',
    '4. Stage 4: basecoat_quality_inspector (supports batch filePaths/files up to 1000 incl. scratch/, snippets up to 200, HTML/Astro/PHP/JS/TS, scope="main" + cms=true live CMS mode, auto canonical same-origin assets, zero-JS <details name>/--slider-value, projectRoot CSS/hook/const discovery, 21 layout/theme/a11y/modern-web traps) & validate_composition / validate_markup.',
    'Stateful macro graph: begin_design -> search_macro_blocks / get_macro_block -> apply_design_patch -> get_design_context -> validate_design -> search_components / get_component_details -> get_rhythm_rules (exposes requestedProfile, resolvedDensity, approvedSpacingSteps; limit<=100) / get_fsm_recipe.',
    'Compose leaves in this order: content hierarchy -> layout -> component selection -> spacing -> typography -> final composition.',
    'Invariants: keep .card clean (no border, no max-w-prose), open hairline rows for dense feeds, match inline control heights in flex/grid bars, min-w-0 inside grid lists, html.dark + themeMode only.',
    'Resources: basecoat://design/{theming,rhythm}, basecoat://integration/frameworks, basecoat://project/context, basecoat://catalog/{components,stacks,charts,rules,pages,principles}, basecoat://skills/components/{id}.',
  ].join('\n');

  const tools = buildTools(counts);
  const toolByName = new Map(tools.map(t => [t.name, t]));

  const skillsDir = resolveExistingDir('skills');
  const catalogDir = resolveExistingDir(join('src', 'data', 'catalog'));
  const resources = buildResources(projectRoot, skillsDir, catalogDir, counts.components);
  const resourceByUri = new Map(resources.map(r => [r.uri, r]));
  const allResourceUris = resources.map(r => r.uri);

  const server = new Server(
    { name: SERVER_NAME, version: SERVER_VERSION },
    {
      capabilities: {
        tools: {},
        resources: { listChanged: false },
        prompts: {},
      },
      instructions: MACRO_INSTRUCTIONS,
    },
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: tools.map(t => ({
      name: t.name,
      title: t.title,
      description: t.description,
      inputSchema: jsonSchemaFor(t.inputSchema),
      annotations: { ...t.annotations },
    })),
  }));

  server.setRequestHandler(CallToolRequestSchema, async request => {
    const { name, arguments: rawArgs } = request.params;
    const canonicalName = toolByName.has(name) ? name : TOOL_ALIASES[name];
    const tool = canonicalName ? toolByName.get(canonicalName) : undefined;
    if (!tool) {
      throw new McpError(
        ErrorCode.MethodNotFound,
        `Unknown tool "${name}". Available tools: ${tools.map(t => t.name).join(', ')}.`,
      );
    }

    const parsed = parseToolInput(name, tool.inputSchema, rawArgs);
    if (!parsed.ok) {
      return {
        content: [{ type: 'text' as const, text: parsed.text }],
        isError: true,
      };
    }

    try {
      return await tool.run(parsed.data, projectRoot);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return {
        ...jsonResult({ error: message }),
        isError: true,
      };
    }
  });

  server.setRequestHandler(ListResourcesRequestSchema, async () => ({
    resources: resources.map(r => ({
      uri: r.uri,
      name: r.name,
      description: r.description,
      mimeType: r.mimeType,
    })),
  }));

  server.setRequestHandler(ListResourceTemplatesRequestSchema, async () => ({
    resourceTemplates: [...RESOURCE_TEMPLATES],
  }));

  server.setRequestHandler(ReadResourceRequestSchema, async request => {
    const uri = request.params.uri;
    const exact = resourceByUri.get(uri);
    if (exact) {
      return {
        contents: [
          {
            uri,
            mimeType: exact.mimeType,
            text: await exact.content(),
          },
        ],
      };
    }

    if (uri.startsWith('basecoat://skills/files/')) {
      const rel = uri.slice('basecoat://skills/files/'.length);
      const dynamicFile = readDynamicSkillFile(skillsDir, rel);
      if (dynamicFile) {
        return {
          contents: [
            {
              uri,
              mimeType: dynamicFile.mimeType,
              text: dynamicFile.text,
            },
          ],
        };
      }
    }

    const suggestions = suggestResourceUris(uri, allResourceUris, 5);
    const hint = suggestions.length > 0 ? ` Did you mean: ${suggestions.slice(0, 3).join(', ')}?` : '';
    throw new McpError(RESOURCE_NOT_FOUND_CODE, `Unknown resource "${uri}".${hint}`, {
      uri,
      suggestions,
    });
  });

  server.setRequestHandler(ListPromptsRequestSchema, async () => ({
    prompts: PROMPTS.map(p => ({
      name: p.name,
      description: p.description,
      arguments: p.arguments.map(a => ({
        name: a.name,
        description: a.description,
        required: a.required ?? false,
      })),
    })),
  }));

  server.setRequestHandler(GetPromptRequestSchema, async request => {
    const { name, arguments: promptArgs } = request.params;
    const def = PROMPTS.find(p => p.name === name);
    if (!def) {
      throw new McpError(
        ErrorCode.InvalidParams,
        `Unknown prompt "${name}". Available: ${PROMPTS.map(p => p.name).join(', ')}.`,
      );
    }
    const args: Record<string, string> = {};
    if (promptArgs) {
      for (const [key, value] of Object.entries(promptArgs)) {
        if (typeof value === 'string') args[key] = value;
      }
    }
    for (const arg of def.arguments) {
      if (arg.required && (!args[arg.name] || args[arg.name]!.trim().length === 0)) {
        throw new McpError(ErrorCode.InvalidParams, `Missing required prompt argument "${arg.name}".`);
      }
    }
    const text = expandPrompt(name, args);
    return {
      description: def.description,
      messages: [{ role: 'user' as const, content: { type: 'text' as const, text } }],
    };
  });

  return server;
}

export function getCatalogRootForTest(): string {
  return dirname(resolveExistingDir(join('src', 'data', 'catalog', 'components-catalog.json')));
}
