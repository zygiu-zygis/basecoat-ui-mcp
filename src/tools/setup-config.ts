// Author & maintainer: Žygimantas Jasiulionis / Intellmedia.
import { z } from 'zod';
import { metadata } from '../registry/index.js';
import { resolveComponentId } from './component-id.js';
import { suggestIds } from './suggest.js';

const CSS_COMPONENT_FILES = new Set([
  'accordion', 'alert', 'attachment', 'avatar', 'badge', 'breadcrumb',
  'bubble', 'button', 'button-group', 'calendar', 'card', 'carousel', 'chart', 'checkbox',
  'code-block', 'collapsible', 'combobox', 'command', 'context-menu', 'dialog', 'drawer',
  'dropdown-menu', 'empty', 'field', 'form', 'hover-card', 'input', 'input-group',
  'input-otp', 'item', 'kbd', 'label', 'marker', 'menubar', 'message', 'native-select',
  'navigation-menu', 'popover', 'progress', 'questionnaire', 'radio', 'range', 'resizable',
  'scrollbar', 'select', 'sheet', 'shimmer', 'sidebar', 'skeleton', 'switch',
  'table', 'tabs', 'textarea', 'toast', 'tooltip', 'trace',
]);

// Null-prototype lookup tables: component ids come from the caller.
const COMPONENT_TO_CSS_FILE: Record<string, string[]> = Object.assign(Object.create(null), {
  'alert-dialog': ['dialog'],
  'radio-group': ['radio'],
  slider: ['range'],
  'field-group': ['field'],
  'data-table': ['table'],
  'date-picker': ['calendar', 'popover'],
  sonner: ['toast'],
  spinner: [],
  'theme-switcher': ['button'],
  toggle: ['button'],
  'message-scroller': ['scrollbar'],
  'scroll-area': ['scrollbar'],
  'segmented-toggle': ['button-group'],
  'svg-area-chart': ['card'],
  pagination: ['button'],
  'toggle-group': ['button'],
  'metric-card': ['card', 'badge'],
  'sidebar-shell': ['sidebar', 'button'],
  // Other spellings basecoat_component_syntax accepts for the composites above.
  'kpi-card': ['card', 'badge'],
  'metrics-card': ['card', 'badge'],
  'metrics-summary': ['card', 'badge'],
  datatable: ['table'],
  'sidebar-dashboard-shell': ['sidebar', 'button'],
  'aspect-ratio': [],
  direction: [],
  separator: [],
});

const CSS_COMPONENT_CODEPS: Record<string, readonly string[]> = Object.assign(Object.create(null), {
  'hover-card': ['popover'],
  'dropdown-menu': ['popover'],
  combobox: ['popover'],
  select: ['popover'],
  'navigation-menu': ['popover'],
  menubar: ['popover'],
  'date-picker': ['popover'],
});

export function resolveGranularCssComponents(components: readonly string[]): string[] {
  const files = new Set<string>();
  const addWithCodeps = (fileId: string) => {
    files.add(fileId);
    const codeps = CSS_COMPONENT_CODEPS[fileId];
    if (codeps) {
      for (const dep of codeps) files.add(dep);
    }
  };
  for (const raw of components) {
    const id = resolveComponentId(raw.trim().toLowerCase());
    if (CSS_COMPONENT_FILES.has(id)) {
      addWithCodeps(id);
      continue;
    }
    const mapped = COMPONENT_TO_CSS_FILE[id];
    if (mapped) {
      for (const item of mapped) addWithCodeps(item);
    }
    const directCodeps = CSS_COMPONENT_CODEPS[id];
    if (directCodeps) {
      for (const dep of directCodeps) files.add(dep);
    }
  }
  return [...files].sort();
}

export const setupConfigInputShape = {
  framework: z
    .enum(['astro', 'vanilla', 'nextjs', 'sveltekit', 'vite', 'htmx', 'php', 'wordpress'])
    .optional()
    .describe(
      'Target framework or environment for setup instructions and boilerplate (astro, vanilla, nextjs, sveltekit, vite, htmx, php, wordpress). Defaults to astro.',
    ),
  environment: z
    .enum(['html', 'astro', 'react', 'vue', 'svelte', 'php'])
    .optional()
    .describe('Target environment alias (html, astro, react, vue, svelte, php).'),
  id: z.string().optional().describe('Framework or style pack identifier alias.'),
  componentId: z.string().optional().describe('Framework or style pack identifier alias.'),
  name: z.string().optional().describe('Framework or style pack identifier alias.'),
  stylePack: z
    .enum(['vega', 'nova', 'maia', 'lyra', 'mira', 'luma', 'sera', 'rhea'])
    .optional()
    .describe(
      'Aesthetic style pack preset (vega: standard shadcn New York v4, nova: modern SaaS, maia: playful organic, lyra: brutalist technical, mira: compact editorial, luma: soft modern, sera: architectural flat, rhea: curved modern). Defaults to vega.',
    ),
  includeDarkThemeScript: z
    .boolean()
    .optional()
    .describe(
      'Whether to include the synchronous inline <head> dark mode bootstrap script to prevent theme flashing. Defaults to true.',
    ),
  includeTypeset: z
    .boolean()
    .optional()
    .describe('Whether to include @import "basecoat-css/typeset" for Markdown/chat prose typography. Defaults to false.'),
  components: z
    .array(z.string().max(80))
    .max(71)
    .optional()
    .describe(
      'Optional list of used Basecoat component IDs to generate a lean granular CSS import block instead of loading all 50+ component stylesheets (recommended for Mobile PageSpeed 100).',
    ),
};

export type SetupConfigInput = z.infer<z.ZodObject<typeof setupConfigInputShape>>;

export interface SetupConfigOutput {
  framework: 'astro' | 'vanilla' | 'nextjs' | 'sveltekit' | 'vite' | 'htmx' | 'php' | 'wordpress';
  stylePack: 'vega' | 'nova' | 'maia' | 'lyra' | 'mira' | 'luma' | 'sera' | 'rhea';
  cssImports: string;
  granularComponents?: string[];
  bundleTip?: string;
  themeInline: string;
  oklchVariables: string;
  themeBootstrapScript: string;
  frameworkSetup: string;
  templatesPath: string;
  nextStep: string;
}

const THEME_INLINE_BLOCK = `@theme inline {
  --color-background: var(--background);
  --color-foreground: var(--foreground);
  --color-card: var(--card);
  --color-card-foreground: var(--card-foreground);
  --color-popover: var(--popover);
  --color-popover-foreground: var(--popover-foreground);
  --color-primary: var(--primary);
  --color-primary-foreground: var(--primary-foreground);
  --color-secondary: var(--secondary);
  --color-secondary-foreground: var(--secondary-foreground);
  --color-muted: var(--muted);
  --color-muted-foreground: var(--muted-foreground);
  --color-accent: var(--accent);
  --color-accent-foreground: var(--accent-foreground);
  --color-destructive: var(--destructive);
  --color-destructive-foreground: var(--destructive-foreground);
  --color-border: var(--border);
  --color-input: var(--input);
  --color-ring: var(--ring);
  --color-sidebar: var(--sidebar-background, var(--sidebar));
  --color-sidebar-foreground: var(--sidebar-foreground);
  --color-sidebar-primary: var(--sidebar-primary);
  --color-sidebar-primary-foreground: var(--sidebar-primary-foreground);
  --color-sidebar-accent: var(--sidebar-accent);
  --color-sidebar-accent-foreground: var(--sidebar-accent-foreground);
  --color-sidebar-border: var(--sidebar-border);
  --color-sidebar-ring: var(--sidebar-ring);
  --color-chart-1: var(--chart-1);
  --color-chart-2: var(--chart-2);
  --color-chart-3: var(--chart-3);
  --color-chart-4: var(--chart-4);
  --color-chart-5: var(--chart-5);
  --radius-sm: calc(var(--radius) - 4px);
  --radius-md: calc(var(--radius) - 2px);
  --radius-lg: var(--radius);
  --radius-xl: calc(var(--radius) + 4px);
}`;

const OKLCH_VARIABLES_BLOCK = `:root {
  --background: oklch(1 0 0);
  --foreground: oklch(0.145 0 0);
  --card: oklch(1 0 0);
  --card-foreground: oklch(0.145 0 0);
  --popover: oklch(1 0 0);
  --popover-foreground: oklch(0.145 0 0);
  --primary: oklch(0.205 0 0);
  --primary-foreground: oklch(0.985 0 0);
  --secondary: oklch(0.97 0 0);
  --secondary-foreground: oklch(0.205 0 0);
  --muted: oklch(0.97 0 0);
  --muted-foreground: oklch(0.556 0 0);
  --accent: oklch(0.97 0 0);
  --accent-foreground: oklch(0.205 0 0);
  --destructive: oklch(0.577 0.245 27.325);
  --destructive-foreground: oklch(0.577 0.245 27.325);
  --border: oklch(0.922 0 0);
  --input: oklch(0.922 0 0);
  --ring: oklch(0.708 0 0);
  --radius: 0.625rem;

  /* Sidebar Tokens */
  --sidebar: oklch(0.985 0 0);
  --sidebar-background: oklch(0.985 0 0);
  --sidebar-foreground: oklch(0.145 0 0);
  --sidebar-primary: oklch(0.205 0 0);
  --sidebar-primary-foreground: oklch(0.985 0 0);
  --sidebar-accent: oklch(0.97 0 0);
  --sidebar-accent-foreground: oklch(0.205 0 0);
  --sidebar-border: oklch(0.922 0 0);
  --sidebar-ring: oklch(0.708 0 0);

  /* Chart Tokens */
  --chart-1: oklch(0.646 0.222 41.116);
  --chart-2: oklch(0.6 0.118 184.704);
  --chart-3: oklch(0.398 0.07 227.392);
  --chart-4: oklch(0.828 0.189 84.429);
  --chart-5: oklch(0.769 0.188 70.08);

  color-scheme: light;
}

.dark {
  --background: oklch(0.145 0 0);
  --foreground: oklch(0.985 0 0);
  --card: oklch(0.145 0 0);
  --card-foreground: oklch(0.985 0 0);
  --popover: oklch(0.145 0 0);
  --popover-foreground: oklch(0.985 0 0);
  --primary: oklch(0.985 0 0);
  --primary-foreground: oklch(0.205 0 0);
  --secondary: oklch(0.269 0 0);
  --secondary-foreground: oklch(0.985 0 0);
  --muted: oklch(0.269 0 0);
  --muted-foreground: oklch(0.708 0 0);
  --accent: oklch(0.269 0 0);
  --accent-foreground: oklch(0.985 0 0);
  --destructive: oklch(0.396 0.141 25.723);
  --destructive-foreground: oklch(0.637 0.237 25.331);
  --border: oklch(0.269 0 0);
  --input: oklch(0.269 0 0);
  --ring: oklch(0.439 0 0);

  /* Sidebar Tokens */
  --sidebar: oklch(0.145 0 0);
  --sidebar-background: oklch(0.145 0 0);
  --sidebar-foreground: oklch(0.985 0 0);
  --sidebar-primary: oklch(0.985 0 0);
  --sidebar-primary-foreground: oklch(0.205 0 0);
  --sidebar-accent: oklch(0.269 0 0);
  --sidebar-accent-foreground: oklch(0.985 0 0);
  --sidebar-border: oklch(0.269 0 0);
  --sidebar-ring: oklch(0.439 0 0);

  /* Chart Tokens */
  --chart-1: oklch(0.488 0.243 264.376);
  --chart-2: oklch(0.696 0.17 162.48);
  --chart-3: oklch(0.769 0.188 70.08);
  --chart-4: oklch(0.627 0.265 303.9);
  --chart-5: oklch(0.645 0.246 16.439);

  color-scheme: dark;
}

/* Native select popup theming contract */
.dark select,
.dark select option {
  background-color: var(--card);
  color: var(--foreground);
  color-scheme: dark;
}`;

const THEME_BOOTSTRAP_SCRIPT = `<script>
  try {
    var m = localStorage.getItem('themeMode');
    document.documentElement.classList.toggle('dark', m === 'dark' || (m !== 'light' && window.matchMedia('(prefers-color-scheme: dark)').matches));
  } catch (e) {}
</script>
<script>
  window.basecoat = window.basecoat || {};
  window.basecoat.theme = {
    get: function() {
      return localStorage.getItem('themeMode') || 'system';
    },
    set: function(mode) {
      localStorage.setItem('themeMode', mode);
      var isDark = mode === 'dark' || (mode === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
      document.documentElement.classList.toggle('dark', isDark);
      window.dispatchEvent(new CustomEvent('basecoat:themechange', { detail: { mode: mode, isDark: isDark } }));
    },
    toggle: function() {
      var isDark = document.documentElement.classList.contains('dark');
      window.basecoat.theme.set(isDark ? 'light' : 'dark');
    }
  };
</script>`;

function getFrameworkSetup(
  framework: 'astro' | 'vanilla' | 'nextjs' | 'sveltekit' | 'vite' | 'htmx' | 'php' | 'wordpress',
  cssImports: string,
  includeDarkThemeScript: boolean,
): string {
  const dark = (block: string) => (includeDarkThemeScript ? block : '');
  const script = (open: string, pad: string) => dark(`${pad}${open}
${pad}  try {
${pad}    var m = localStorage.getItem('themeMode');
${pad}    document.documentElement.classList.toggle('dark', m === 'dark' || (m !== 'light' && window.matchMedia('(prefers-color-scheme: dark)').matches));
${pad}  } catch (e) {}
${pad}</script>
`);
  switch (framework) {
    case 'astro':
      return `### Astro Integration Setup

1. **Install Dependencies**:
\`\`\`bash
npm install basecoat-css tailwindcss@4 @tailwindcss/vite@4
\`\`\`

2. **Configure Vite in \`astro.config.mjs\`**:
\`\`\`javascript
import { defineConfig } from "astro/config";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  vite: {
    plugins: [tailwindcss()],
  },
});
\`\`\`

3. **Create \`src/styles/global.css\`**:
\`\`\`css
${cssImports}

/* Optional @theme inline & custom OKLCH tokens */
\`\`\`

4. **Incorporate in \`src/layouts/Layout.astro\`**:
\`\`\`astro
---
import '../styles/global.css';
---
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
${script('<script is:inline>', '    ')}  </head>
  <body class="bg-background text-foreground min-h-screen antialiased">
    <slot />
  </body>
</html>
\`\`\``;

    case 'nextjs':
      return `### Next.js App Router (Tailwind CSS v4) Setup

1. **Install Dependencies**:
\`\`\`bash
npm install basecoat-css tailwindcss@4 @tailwindcss/postcss@4
\`\`\`

2. **Configure \`src/app/globals.css\`**:
\`\`\`css
${cssImports}
\`\`\`

3. **${includeDarkThemeScript ? 'Inject Theme Bootstrap in' : 'Root layout'} \`src/app/layout.tsx\`**:
\`\`\`tsx
import './globals.css';

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
${dark(`      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: \`try{var m=localStorage.getItem('themeMode');document.documentElement.classList.toggle('dark',m==='dark'||(m!=='light'&&window.matchMedia('(prefers-color-scheme: dark)').matches));}catch(e){}\`,
          }}
        />
      </head>
`)}      <body className="bg-background text-foreground min-h-screen antialiased">
        {children}
      </body>
    </html>
  );
}
\`\`\``;

    case 'sveltekit':
      return `### SvelteKit Setup

1. **Install Dependencies**:
\`\`\`bash
npm install basecoat-css tailwindcss@4 @tailwindcss/vite@4
\`\`\`

2. **Configure \`vite.config.ts\`**:
\`\`\`typescript
import { sveltekit } from '@sveltejs/kit/vite';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [sveltekit(), tailwindcss()],
});
\`\`\`

${dark(`3. **In \`src/app.html\` <head>**:
\`\`\`html
${script('<script>', '')}\`\`\`

`)}${includeDarkThemeScript ? 4 : 3}. **Import in \`src/routes/+layout.svelte\`**:
\`\`\`svelte
<script>
  import '../app.css';
  let { children } = $props();
</script>

{@render children()}
\`\`\``;

    case 'vite':
      return `### Vite Setup

1. **Install Dependencies**:
\`\`\`bash
npm install basecoat-css tailwindcss@4 @tailwindcss/vite@4
\`\`\`

2. **Configure \`vite.config.ts\`**:
\`\`\`typescript
import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [tailwindcss()],
});
\`\`\`

3. **Include in \`index.html\`**:
\`\`\`html
<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <link rel="stylesheet" href="/src/styles/global.css" />
${script('<script>', '    ')}  </head>
  <body class="bg-background text-foreground min-h-screen antialiased">
    <div id="app"></div>
  </body>
</html>
\`\`\``;

    case 'htmx':
      return `### HTMX Server-Rendered Setup (Basecoat 1.4.5)

1. **Static Stylesheet Compilation**:
Compile Tailwind CSS v4 and Basecoat into your server's static assets directory:
\`\`\`bash
npx @tailwindcss/cli -i src/input.css -o public/assets/basecoat.css --minify
# Server templates (replacing deprecated basecoat-cli):
# node_modules/basecoat-css/templates/nunjucks | node_modules/basecoat-css/templates/jinja
\`\`\`

2. **Include in Base HTML Layout Template (Offline-Safe Local Assets)**:
\`\`\`html
<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <link rel="stylesheet" href="/assets/basecoat.css" />
${script('<script>', '    ')}    <script src="/assets/htmx.min.js" defer></script>
    <script src="/assets/basecoat.min.js" defer></script>
  </head>
  <body class="bg-background text-foreground min-h-screen antialiased">
    <!-- Server endpoints return pure Basecoat HTML fragments; use window.basecoat.deferMutations() during multi-step morphs -->
  </body>
</html>
\`\`\``;

    case 'php':
    case 'wordpress':
      return `### ${framework === 'wordpress' ? 'WordPress Theme/Plugin' : 'PHP'} Static Tailwind v4 + Basecoat 1.4.5 Setup

1. **Install Dev Build Dependencies (zero Node runtime in production)**:
\`\`\`bash
npm install -D tailwindcss@4 @tailwindcss/cli@4 basecoat-css@1.4.5
\`\`\`

2. **Author \`src/input.css\` with \`@source\` template scanning**:
\`\`\`css
/* Paste cssImports + @theme inline + :root tokens here */
@source "../**/*.php";
\`\`\`

3. **Compile Minified Static CSS**:
\`\`\`bash
npx @tailwindcss/cli -i src/input.css -o assets/app.css --minify
\`\`\`

4. **Enqueue / Link in PHP** (with \`filemtime()\` cache busting):
\`\`\`php
wp_enqueue_style( 'app-basecoat', get_stylesheet_directory_uri() . '/assets/app.css', array(), (string) filemtime( get_stylesheet_directory() . '/assets/app.css' ) );
\`\`\`${dark(`
\`\`\`html
${script('<script>', '')}\`\`\``)}`;

    case 'vanilla':
    default:
      return `### Vanilla HTML Setup (Basecoat 1.4.5)

1. **Option A: Local Standalone Bundle (Copy from node_modules/basecoat-css/dist/)**:
\`\`\`html
<link rel="stylesheet" href="/assets/basecoat.cdn.min.css">
<script src="/assets/basecoat.min.js" defer></script>
<!-- Server templates: node_modules/basecoat-css/templates/{nunjucks,jinja} -->
\`\`\`

2. **Option B: Production Vite Build**:
\`\`\`bash
npm install basecoat-css@1.4.5 tailwindcss@4 @tailwindcss/vite@4
\`\`\`

${dark(`3. **Theme Bootstrap in <head>**:
\`\`\`html
${script('<script>', '')}\`\`\``)}`;
  }
}

export function runSetupConfig(input: SetupConfigInput = {}): SetupConfigOutput {
  const identifier = (input.id ?? input.componentId ?? input.name ?? '').trim().toLowerCase();
  const KNOWN_FRAMEWORKS = ['astro', 'vanilla', 'nextjs', 'sveltekit', 'vite', 'htmx', 'php', 'wordpress'] as const;
  const KNOWN_STYLE_PACKS = ['vega', 'nova', 'maia', 'lyra', 'mira', 'luma', 'sera', 'rhea'] as const;

  let framework: 'astro' | 'vanilla' | 'nextjs' | 'sveltekit' | 'vite' | 'htmx' | 'php' | 'wordpress' = input.framework ?? 'astro';
  const ENVIRONMENT_FRAMEWORKS = new Map<string, typeof framework>([
    ['react', 'nextjs'], ['svelte', 'sveltekit'], ['html', 'vanilla'], ['php', 'php'], ['astro', 'astro'], ['vue', 'vite'],
  ]);
  if (identifier && !ENVIRONMENT_FRAMEWORKS.has(identifier)
    && !(KNOWN_FRAMEWORKS as readonly string[]).includes(identifier)
    && !(KNOWN_STYLE_PACKS as readonly string[]).includes(identifier)) {
    const known = [...KNOWN_FRAMEWORKS, ...KNOWN_STYLE_PACKS];
    throw new Error(`Unknown framework or style pack "${identifier}". Did you mean "${suggestIds(identifier, known, 1)[0]}"? Valid: ${known.join(', ')}.`);
  }
  if (!input.framework) {
    if (identifier && (KNOWN_FRAMEWORKS as readonly string[]).includes(identifier)) {
      framework = identifier as typeof framework;
    } else {
      framework = ENVIRONMENT_FRAMEWORKS.get(input.environment ?? identifier) ?? framework;
    }
  }
  for (const raw of input.components ?? []) {
    const id = resolveComponentId(raw.trim().toLowerCase());
    if (!CSS_COMPONENT_FILES.has(id) && !(id in COMPONENT_TO_CSS_FILE) && !metadata.some(c => c.id === id)) {
      const known = [...CSS_COMPONENT_FILES, ...metadata.map(c => c.id)];
      throw new Error(`Unknown component "${raw.trim()}". Did you mean "${suggestIds(id, known, 1)[0]}"? Use search_components.`);
    }
  }

  let stylePack: 'vega' | 'nova' | 'maia' | 'lyra' | 'mira' | 'luma' | 'sera' | 'rhea' = input.stylePack ?? 'vega';
  if (!input.stylePack && identifier && (KNOWN_STYLE_PACKS as readonly string[]).includes(identifier)) {
    stylePack = identifier as typeof stylePack;
  }

  const includeDarkThemeScript = input.includeDarkThemeScript ?? true;
  const typesetImport = input.includeTypeset ? `\n@import "basecoat-css/typeset";` : '';
  const granularComponents = input.components?.length
    ? resolveGranularCssComponents(input.components)
    : undefined;
  const bundleTip = granularComponents?.length
    ? `For ultra-lean (< 20 KB) public/CMS CSS bundles, basecoat-css/styles/${stylePack} (~42 KB raw @layer components) can optionally be trimmed to only the component sections listed in granularComponents.`
    : undefined;

  const cssImports = granularComponents?.length
    ? [
        `@import "tailwindcss";`,
        `@import "basecoat-css/base";`,
        `@import "basecoat-css/styles/${stylePack}";`,
        ...granularComponents.map(comp => `@import "basecoat-css/components/${comp}.css";`),
        ...(input.includeTypeset ? [`@import "basecoat-css/typeset";`] : []),
      ].join('\n')
    : `@import "tailwindcss";\n@import "basecoat-css/${stylePack}";${typesetImport}`;
  const frameworkSetup = getFrameworkSetup(framework, cssImports, includeDarkThemeScript);
  const themeBootstrapScript = includeDarkThemeScript ? THEME_BOOTSTRAP_SCRIPT : '';

  return {
    framework,
    stylePack,
    cssImports,
    ...(granularComponents?.length ? { granularComponents } : {}),
    ...(bundleTip ? { bundleTip } : {}),
    themeInline: THEME_INLINE_BLOCK,
    oklchVariables: OKLCH_VARIABLES_BLOCK,
    themeBootstrapScript,
    frameworkSetup,
    templatesPath: 'node_modules/basecoat-css/templates/{nunjucks,jinja}',
    nextStep:
      "Call 'basecoat_compose_stack' to hydrate a full shell architecture (e.g. sidebar-07) with pre-built component stacks, or 'basecoat_page_architect' to plan custom layout scaffolds.",
  };
}
