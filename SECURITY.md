# Security Policy

## Supported versions

Only the latest minor release on npm (`@intellmedia/basecoat-ui-mcp`) receives fixes.

## Reporting a vulnerability

Please report privately via [GitHub Security Advisories](https://github.com/zygiu-zygis/basecoat-ui-mcp/security/advisories/new). Do not open a public issue.
Expect an acknowledgement within 7 days.

## Scope and design

- The server runs over local stdio and makes no runtime network requests.
- File access is confined to the configured `--project-root` (or enclosing repo root inferred for `filePath` / `filePaths` when omitted):
  - `DESIGN.md` (`<= 6,000` UTF-8 bytes) and `.basecoat/rhythm.json` (`<= 65,536` UTF-8 bytes) refuse symlinks (`O_NOFOLLOW`) and non-regular files.
  - Explicit `filePath` / `filePaths` audit reads (`<= 256 KiB` for `validate_composition`, `<= 512 KiB` for `basecoat_quality_inspector`) and bounded project CSS/Astro/JS/TS class discovery resolve `realpath` inside `projectRoot`, refuse symlinked files (`O_NOFOLLOW`), and verify file size before reading into memory. Class discovery follows a linked source directory only when it resolves inside `projectRoot`.
  - Exception for explicit absolute `filePath` / `filePaths`: the server also reads files inside `~/.gemini/antigravity/brain/<id>/scratch/` and inside the directory named in `ANTIGRAVITY_SCRATCH_DIR`, with the same `realpath`, symlink and size checks.
  - Persistent macro sessions write only under `<project-root>/.basecoat/designer/`.
- Project files are treated as data, never as instructions.
- Tool responses are size-bounded (`<= 1,999` UTF-8 bytes for lookup tools; `<= 24,000` UTF-8 bytes for Stage 1-4 synthesis tools).

Reports about path escapes, unbounded output, or prompt-injection paths through project files are in scope.
