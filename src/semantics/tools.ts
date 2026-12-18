// Author & maintainer: Žygimantas Jasiulionis / Intellmedia.
// Semantic tools: rhythm rules and FSM recipes with bounded pagination.
import { createHash } from 'node:crypto';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import { contentRef, defaultSemanticsStore } from './index.js';
import {
  MacroError,
  boundedMacroResult,
  createCursorFactory,
  pageRecords,
  validateMacroCursor,
} from '../macros/packets.js';
import { LIMITS, idSchema } from '../macros/schema.js';
import type {
  CompiledRhythmProfile,
  CompiledFsmRecipe,
  RhythmFamily,
  SemanticMapping,
} from './types.js';

// --- Input Schemas ---

export const getRhythmRulesInputShape = {
  profile: idSchema.optional().describe('Rhythm profile identifier to query (e.g. "default", "compact", "comfortable"). Defaults to "default".'),
  profileId: idSchema.optional().describe('Alias for profile (e.g. "default", "compact").'),
  density: idSchema.optional().describe('Density alias for profile (e.g. "compact", "comfortable").'),
  densityProfile: idSchema.optional().describe('Alias for profile (e.g. "compact", "comfortable").'),
  family: idSchema.optional().describe('Semantic rhythm family to filter by (e.g. "spacing", "layout", "typography", "colors", "elevation"). Accepts aliases like "layouts".'),
  id: idSchema.optional().describe('Alternative identifier alias for profile or family.'),
  componentId: idSchema.optional().describe('Alternative identifier alias for profile or family.'),
  name: idSchema.optional().describe('Alternative identifier alias for profile or family.'),
  environment: z.enum(['html', 'astro', 'react', 'vue', 'svelte']).optional().describe('Target environment.'),
  limit: z.number().int().min(1).max(100).optional().describe('Maximum number of rhythm mappings to return per page (1-100, default 10).'),
  cursor: z.string().min(1).max(LIMITS.cursorMaxBytes).optional().describe('Pagination cursor for bounded continuation of rhythm rules.'),
};

export const getFsmRecipeInputShape = {
  recipe: idSchema.optional().describe('FSM recipe identifier or alias (e.g. "dialog", "alert-dialog", "drawer", "sheet", "tabs", "navigation", "collapsible-navigation", "dropdown-menu", "popover", "select", "combobox", "command", "toast", "accordion", "slider", "carousel", "context-menu", "menubar", "navigation-menu", "resizable", "input-otp", "auth-flow").'),
  id: idSchema.optional().describe('Alternative recipe identifier alias.'),
  componentId: idSchema.optional().describe('Alternative recipe identifier alias.'),
  name: idSchema.optional().describe('Alternative recipe identifier alias.'),
  environment: z.enum(['html', 'astro', 'react', 'vue', 'svelte']).optional().describe('Target environment.'),
  section: z.enum(['states', 'events', 'guards', 'actions', 'transitions', 'controller']).optional().describe('Specific FSM recipe contract section to inspect ("states", "events", "guards", "actions", "transitions", or "controller").'),
  limit: z.number().int().min(1).max(100).optional().describe('Maximum number of FSM entries to return per page (1-100; omitted returns as many as fit the packet, enough for all 22 controllers).'),
  cursor: z.string().min(1).max(LIMITS.cursorMaxBytes).optional().describe('Pagination cursor for bounded continuation of FSM recipe details.'),
};

const FSM_CONTROLLER_MODULES: Record<string, { controllerImport: string | null; usageNote: string }> = {
  dialog: { controllerImport: null, usageNote: 'Native <dialog class="dialog"> using showModal() and close() with aria-labelledby.' },
  'alert-dialog': { controllerImport: null, usageNote: 'Native <dialog class="alert-dialog"> using showModal() and close() with Cancel/Confirm.' },
  drawer: { controllerImport: 'basecoat-css/drawer', usageNote: 'Load "basecoat-css/basecoat" before "basecoat-css/drawer".' },
  sheet: { controllerImport: 'basecoat-css/drawer', usageNote: 'Uses <dialog class="sheet" data-side="right"> with "basecoat-css/basecoat" + "basecoat-css/drawer".' },
  tabs: { controllerImport: 'basecoat-css/tabs', usageNote: 'Load "basecoat-css/basecoat" then "basecoat-css/tabs"; keep unique role="tab" aria-controls IDs.' },
  navigation: { controllerImport: 'basecoat-css/sidebar', usageNote: 'Load "basecoat-css/basecoat" + "basecoat-css/sidebar"; sync aria-controls and inert on mobile.' },
  'collapsible-navigation': { controllerImport: 'basecoat-css/sidebar', usageNote: 'Load "basecoat-css/basecoat" + "basecoat-css/sidebar"; toggle() owns aria-hidden and inert.' },
  'dropdown-menu': { controllerImport: 'basecoat-css/dropdown-menu', usageNote: 'Load "basecoat-css/basecoat" then "basecoat-css/dropdown-menu".' },
  popover: { controllerImport: 'basecoat-css/popover', usageNote: 'Load "basecoat-css/basecoat" then "basecoat-css/popover".' },
  select: { controllerImport: 'basecoat-css/select', usageNote: 'Custom .select listbox uses "basecoat-css/basecoat" + "basecoat-css/select"; native <select class="select"> needs no JS.' },
  combobox: { controllerImport: 'basecoat-css/combobox', usageNote: 'Load "basecoat-css/basecoat" then "basecoat-css/combobox".' },
  command: { controllerImport: 'basecoat-css/command', usageNote: 'Load "basecoat-css/basecoat" then "basecoat-css/command" for Cmd/Ctrl+K palette.' },
  toast: { controllerImport: 'basecoat-css/toast', usageNote: 'Load "basecoat-css/basecoat" then "basecoat-css/toast" with one #toaster container.' },
  accordion: { controllerImport: 'basecoat-css/accordion', usageNote: 'Load "basecoat-css/basecoat" then "basecoat-css/accordion".' },
  slider: { controllerImport: 'basecoat-css/range', usageNote: 'Load "basecoat-css/basecoat" then "basecoat-css/range" for --range-fill updates.' },
  carousel: { controllerImport: 'basecoat-css/carousel', usageNote: 'Load "basecoat-css/basecoat" then "basecoat-css/carousel".' },
  'context-menu': { controllerImport: 'basecoat-css/context-menu', usageNote: 'Load "basecoat-css/basecoat" then "basecoat-css/context-menu".' },
  menubar: { controllerImport: 'basecoat-css/menubar', usageNote: 'Load "basecoat-css/basecoat" then "basecoat-css/menubar".' },
  'navigation-menu': { controllerImport: 'basecoat-css/navigation-menu', usageNote: 'Load "basecoat-css/basecoat" then "basecoat-css/navigation-menu".' },
  resizable: { controllerImport: 'basecoat-css/resizable', usageNote: 'Load "basecoat-css/basecoat" then "basecoat-css/resizable".' },
  'input-otp': { controllerImport: 'basecoat-css/input-otp', usageNote: 'Load "basecoat-css/basecoat" then "basecoat-css/input-otp".' },
  'auth-flow': { controllerImport: null, usageNote: 'Server/native form validation paired with .field and dual data-invalid/aria-invalid.' },
};

// --- Helper Types ---

interface RhythmRuleEntry {
  profileId: string;
  familyId: string;
  mapping: SemanticMapping;
}

type FsmRecipeEntry =
  | {
      recipeId: string;
      recipeDescription: string;
      recipeRef: string;
      section: string;
      item: unknown;
    }
  | {
      id: string;
      js: string | null;
    };

// --- Utilities ---

function compactFingerprint(parts: string[]): string {
  return createHash('sha256').update(parts.join('\0'), 'utf8').digest('hex').slice(0, 32);
}

function macroErrorResult(
  error: unknown,
  extras: Record<string, unknown> = {},
): CallToolResult {
  let code = 'INTERNAL_ERROR';
  let message: string | undefined;
  const details: Record<string, unknown> = { ...extras };

  if (error instanceof MacroError) {
    code = error.code;
    if (error.message && error.message !== error.code) {
      message = error.message.length <= LIMITS.messageMax ? error.message : error.message.slice(0, LIMITS.messageMax);
    }
  } else if (error instanceof z.ZodError) {
    code = 'INVALID_INPUT';
    message = error.issues[0]?.message ?? 'Invalid input';
    message = message.length <= LIMITS.messageMax ? message : message.slice(0, LIMITS.messageMax);
  } else if (error instanceof Error && error.message) {
    message = error.message.length <= LIMITS.messageMax ? error.message : error.message.slice(0, LIMITS.messageMax);
  }

  const packet = {
    v: 1 as const,
    error: {
      code,
      ...(message ? { message } : {}),
      ...details,
    },
  };

  try {
    return boundedMacroResult(packet, true);
  } catch {
    return boundedMacroResult({ v: 1, error: { code } }, true);
  }
}

// --- Rhythm Rules Handler ---

export async function handleGetRhythmRules(
  input: z.infer<z.ZodObject<typeof getRhythmRulesInputShape>>,
  projectRoot?: string,
): Promise<CallToolResult> {
  try {
    const registry = defaultSemanticsStore.getRegistry();
    let { family: familyFilter, limit, cursor } = input;
    let profileFilter = input.profile ?? input.profileId ?? input.density ?? input.densityProfile;
    const RHYTHM_PROFILE_ALIASES: Record<string, string> = {
      compact: 'default',
      comfortable: 'default',
      standard: 'default',
      spacious: 'default',
      mira: 'default',
      lyra: 'default',
      kanso: 'default',
      vega: 'default',
      nova: 'default',
      maia: 'default',
      luma: 'default',
      sera: 'default',
      rhea: 'default',
    };
    const identifier = input.id ?? input.componentId ?? input.name;
    let rawRequested = input.profile ?? input.profileId ?? input.density ?? input.densityProfile;
    if (identifier) {
      const idLower = identifier.toLowerCase();
      if (!profileFilter && (Object.values(registry.rhythmProfiles).some(p => p.id === identifier) || RHYTHM_PROFILE_ALIASES[idLower])) {
        rawRequested = rawRequested ?? identifier;
        profileFilter = RHYTHM_PROFILE_ALIASES[idLower] ?? identifier;
      } else if (!familyFilter) {
        familyFilter = identifier;
      }
    }
    if (profileFilter && RHYTHM_PROFILE_ALIASES[profileFilter.toLowerCase()]) {
      profileFilter = RHYTHM_PROFILE_ALIASES[profileFilter.toLowerCase()];
    }
    const rawLower = rawRequested?.toLowerCase();
    const aliasMapped = Boolean(rawLower && RHYTHM_PROFILE_ALIASES[rawLower] && rawLower !== profileFilter);
    const resolvedDensity: 'compact' | 'comfortable' =
      rawLower && ['compact', 'mira', 'lyra'].includes(rawLower) ? 'compact' : 'comfortable';
    const approvedSpacingSteps =
      resolvedDensity === 'compact'
        ? ['0', '1', '1.5', '2', '2.5', '3', '4', '5', '6', '8', '12']
        : ['0', '2', '4', '6', '8', '12'];
    const FAMILY_ALIASES: Record<string, string> = {
      surface: 'surfaces',
      border: 'borders',
      layouts: 'layout',
    };
    if (familyFilter && FAMILY_ALIASES[familyFilter]) {
      familyFilter = FAMILY_ALIASES[familyFilter];
    }
    if (profileFilter && !Object.values(registry.rhythmProfiles).some(profile => profile.id === profileFilter)) {
      throw new MacroError('NOT_FOUND', `Unknown rhythm profile: ${profileFilter}`);
    }
    if (
      familyFilter &&
      !Object.values(registry.rhythmProfiles).some(
        profile => (!profileFilter || profile.id === profileFilter) && profile.families.some(family => family.id === familyFilter),
      )
    ) {
      throw new MacroError('NOT_FOUND', `Unknown rhythm family: ${familyFilter}`);
    }

    // Collect all rhythm rule entries
    const allEntries: RhythmRuleEntry[] = [];
    const descriptions: {
      profiles: Record<string, string>;
      families: Record<string, string>;
    } = {
      profiles: {},
      families: {},
    };

    const effectiveProfiles = Object.values(registry.rhythmProfiles)
      .map(profile => {
        const effective = defaultSemanticsStore.getEffectiveRhythmProfile(profile.id, projectRoot);
        return { profile: effective, ref: contentRef(effective) };
      })
      .sort((a, b) => a.profile.id.localeCompare(b.profile.id));
    const effectiveRevision = contentRef(effectiveProfiles.map(({ profile, ref }) => [profile.id, ref]));

    for (const { profile } of effectiveProfiles) {
      if (profileFilter && profile.id !== profileFilter) continue;
      descriptions.profiles[profile.id] = profile.description;

      for (const family of profile.families) {
        if (familyFilter && family.id !== familyFilter) continue;
        descriptions.families[`${profile.id}:${family.id}`] = family.description;

        for (const mapping of family.mappings) {
          allEntries.push({
            profileId: profile.id,
            familyId: family.id,
            mapping,
          });
        }
      }
    }

    // Sort by profile ID, then family ID, then mapping ID for stable pagination
    allEntries.sort((a, b) => {
      const profileCmp = a.profileId.localeCompare(b.profileId);
      if (profileCmp !== 0) return profileCmp;

      const familyCmp = a.familyId.localeCompare(b.familyId);
      if (familyCmp !== 0) return familyCmp;

      return a.mapping.id.localeCompare(b.mapping.id);
    });

    // Handle cursor validation and pagination
    const fingerprint = compactFingerprint([
      'get_rhythm_rules',
      profileFilter ?? '',
      familyFilter ?? '',
      registry.revision,
    ]);

    let start = 0;
    if (cursor) {
      const payload = validateMacroCursor(cursor, {
        fingerprint,
        snapshot: effectiveRevision,
        registryRevision: registry.revision,
      });
      start = payload.offset;
    }

    const cursorFactory = createCursorFactory({
      v: 1,
      fingerprint,
      snapshot: effectiveRevision,
      registryRevision: registry.revision,
    });

    const header = {
      v: 1 as const,
      rhythmRules: {
        total: allEntries.length,
        registryRevision: registry.revision,
        effectiveRevision,
        ...(profileFilter ? { profileFilter } : {}),
        ...(aliasMapped && rawRequested ? { requestedProfile: rawRequested, resolvedDensity } : {}),
        ...(start === 0 && (aliasMapped || familyFilter === 'spacing') ? { approvedSpacingSteps } : {}),
        ...(familyFilter ? { familyFilter } : {}),
        ...(start === 0 ? { descriptions } : {}),
      },
    };

    return pageRecords(allEntries, start, header, cursorFactory, { maxItems: limit });

  } catch (error) {
    return macroErrorResult(error);
  }
}

// --- FSM Recipe Handler ---

const FSM_RECIPE_ALIASES: Record<string, string> = {
  sidebar: 'navigation',
  modal: 'dialog',
  dropdown: 'dropdown-menu',
  disclosure: 'collapsible-navigation',
  auth: 'auth-flow',
  login: 'auth-flow',
  range: 'slider',
  otp: 'input-otp',
  context: 'context-menu',
  'nav-menu': 'navigation-menu',
  cmd: 'command',
  'command-palette': 'command',
  'split-pane': 'resizable',
  toaster: 'toast',
  sonner: 'toast',
};

export async function handleGetFsmRecipe(
  input: z.infer<z.ZodObject<typeof getFsmRecipeInputShape>>,
): Promise<CallToolResult> {
  try {
    const registry = defaultSemanticsStore.getRegistry();
    const identifier = input.id ?? input.componentId ?? input.name;
    let recipeFilter = input.recipe ?? identifier;
    if (recipeFilter && FSM_RECIPE_ALIASES[recipeFilter]) {
      recipeFilter = FSM_RECIPE_ALIASES[recipeFilter];
    }
    const { section: sectionFilter, limit, cursor } = input;
    if (recipeFilter && !Object.values(registry.fsmRecipes).some(recipe => recipe.id === recipeFilter)) {
      throw new MacroError('NOT_FOUND', `Unknown FSM recipe: ${recipeFilter}`);
    }

    // Collect all FSM recipe entries
    const allEntries: FsmRecipeEntry[] = [];

    for (const [ref, recipe] of Object.entries(registry.fsmRecipes)) {
      if (recipeFilter && recipe.id !== recipeFilter) continue;

      if (sectionFilter === 'controller') {
        const mod = FSM_CONTROLLER_MODULES[recipe.id] ?? { controllerImport: null, usageNote: 'Consult basecoat://integration/frameworks.' };
        if (!recipeFilter) {
          allEntries.push({
            id: recipe.id,
            js: mod.controllerImport,
          });
        } else {
          allEntries.push({
            recipeId: recipe.id,
            recipeDescription: recipe.description,
            recipeRef: ref,
            section: 'controller',
            item: {
              id: recipe.id,
              controllerImport: mod.controllerImport,
              scriptSnippet: mod.controllerImport
                ? `<script>\n  import "basecoat-css/basecoat";\n  import "${mod.controllerImport}";\n</script>`
                : null,
              usageNote: mod.usageNote,
            },
          });
        }
        continue;
      }

      const sections = [
        { name: 'states', items: recipe.states },
        { name: 'events', items: recipe.events },
        { name: 'guards', items: recipe.guards },
        { name: 'actions', items: recipe.actions },
        { name: 'transitions', items: recipe.transitions },
      ];

      for (const section of sections) {
        if (sectionFilter && section.name !== sectionFilter) continue;

        for (const item of section.items) {
          allEntries.push({
            recipeId: recipe.id,
            recipeDescription: recipe.description,
            recipeRef: ref,
            section: section.name,
            item,
          });
        }
      }
    }

    // Sort by recipe ID, then section, then item ID for stable pagination
    allEntries.sort((a, b) => {
      const aRecipeId = 'recipeId' in a ? a.recipeId : a.id;
      const bRecipeId = 'recipeId' in b ? b.recipeId : b.id;
      const recipeCmp = aRecipeId.localeCompare(bRecipeId);
      if (recipeCmp !== 0) return recipeCmp;

      const aSection = 'section' in a ? a.section : 'controller';
      const bSection = 'section' in b ? b.section : 'controller';
      const sectionCmp = aSection.localeCompare(bSection);
      if (sectionCmp !== 0) return sectionCmp;

      const aItem = 'item' in a ? a.item : null;
      const bItem = 'item' in b ? b.item : null;
      const aId = typeof aItem === 'object' && aItem !== null && 'id' in aItem
        ? String(aItem.id)
        : '';
      const bId = typeof bItem === 'object' && bItem !== null && 'id' in bItem
        ? String(bItem.id)
        : '';
      return aId.localeCompare(bId);
    });

    // Handle cursor validation and pagination
    const fingerprint = compactFingerprint([
      'get_fsm_recipe',
      recipeFilter ?? '',
      sectionFilter ?? '',
      registry.revision,
    ]);

    let start = 0;
    if (cursor) {
      const payload = validateMacroCursor(cursor, {
        fingerprint,
        snapshot: registry.revision,
        registryRevision: registry.revision,
      });
      start = payload.offset;
    }

    const cursorFactory = createCursorFactory({
      v: 1,
      fingerprint,
      snapshot: registry.revision,
      registryRevision: registry.revision,
    });

    const wiring = recipeFilter ? FSM_CONTROLLER_MODULES[recipeFilter] : undefined;
    const header = {
      v: 1 as const,
      fsmRecipe: {
        total: allEntries.length,
        registryRevision: registry.revision,
        ...(recipeFilter ? { recipeFilter } : {}),
        ...(wiring ? { controllerImport: wiring.controllerImport, usageNote: wiring.usageNote } : {}),
        ...(sectionFilter ? { sectionFilter } : {}),
        ...(!recipeFilter && sectionFilter === 'controller' ? { prerequisite: 'basecoat-css/basecoat' } : {}),
      },
    };

    return pageRecords(allEntries, start, header, cursorFactory, { maxItems: limit });

  } catch (error) {
    return macroErrorResult(error);
  }
}