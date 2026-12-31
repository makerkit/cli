# Changelog

All notable changes to this project will be documented in this file.

## 2.2.2 - 2026-12-31

- Add AI Agentic to the bundled catalog for all eight web kits. `makerkit plugins add agentic` installs the shared controls, including follow-up queues, optional questions and scroll shadows, under `@kit/ui/plugins/agentic`. Import the stream model from `@kit/ui/plugins/agentic/model`.

## 2.2.1 - 2026-12-30

- Add the Internal Tools Kit (`internal-tools`, `makerkit/void-internal-tools-kit`) to `makerkit new` and MCP project creation, with prerequisite checks and `pnpm kit:setup` guidance
- Detect Internal Tools projects by the Void web app's `@kit/access` dependency so `makerkit project update` uses the correct upstream even after a project is renamed
- Include all 23 MakerKit UI components in the bundled plugin catalog across eight web kits, including Next.js Prisma.
- Install new UI components in `packages/ui/src/plugins/<id>` and expose their entry points through `@kit/ui/plugins/<id>`. Existing standalone installs keep their original locations and imports.
- Check required components, exports and dependencies before writing. Run one pnpm install for a batch of UI components.

## 2.2.0 - 2026-11-12

- Add the Void kit (`void-cloudflare`, `makerkit/void-cloudflare-saas-kit`) to the catalog, upstream map and variant detection. It is a Vite+ workspace, not a Turbo monorepo, so it is detected before the `turbo` check; `makerkit project update` now works on it
- Add `makerkit_prerequisites`: Node in the kit's range (catalog `node`), pnpm, Git, and GitHub access to the kit's private repository over SSH or the GitHub CLI. Read-only; a missing item is a step for the owner with a link
- `makerkit_create_project` returns a `@makerkit/handoff` result (`refused` for a folder problem, `failed` naming the stage and the folder left on disk), sends progress per stage (download, install, mark) and stops the running `git`/`pnpm` when cancelled
- Clone with the GitHub CLI (`gh repo clone`) when there is no SSH key but `gh` is signed in, instead of an HTTPS clone with no credentials
- The MCP server never lets `git`, `gh` or `ssh` prompt (`GIT_TERMINAL_PROMPT=0`, SSH `BatchMode`, set once for the process): a missing credential fails fast instead of hanging a call. The interactive CLI keeps its prompts
- Build `dist/console/mcp.mjs`: the MCP server with every dependency bundled and minified (about 730 kB), for the Makerkit Console
- zod 4 and MCP SDK 1.32; depends on `@makerkit/handoff`

## 2.1.1 - 2026-08-13

- Fix codemods being killed mid-run: the idle guard fired after 3s without output, which is shorter than a git clone, a `pnpm install` or a typecheck. Raised to 3 minutes, and the overall timeout to 15
- Fix a killed codemod being reported as a success. A `null` exit code means a signal ended the process, and treating it as success printed an install summary over a half-applied repo. It is now a failure that says so, and points at `git status`

## 2.1.0 - 2026-08-01

- Add the Expo Mobile App plugin (`expo`) for `next-supabase`, which installs the Expo app, the `@kit/mobile-ui` package and the `/api/v1` mobile API
- Add a `selfDistributing` flag for plugins that bring their own files: installing them skips the registry download and the base-version snapshot, and runs the codemod alone. The file registry stores content as strings, so it cannot carry binary assets
- Exclude self-distributing plugins from `plugins outdated`, and return an explanatory reason from `plugins update`/`apply` instead of failing on a missing registry entry
- Add `paths` to the plugin variant config for plugins that span more than one directory. A plugin now counts as installed only when all of its directories are present, so a partially removed one can be reinstalled rather than being mistaken for a complete install

## 2.0.9 - 2026-07-10

- Add support for the new TanStack Start kits: `tanstack-supabase`, `tanstack-drizzle`, and `tanstack-prisma`
- Detect TanStack Start kits via `@tanstack/react-start` (checked before the Next.js Supabase branch so the TanStack Supabase kit isn't misclassified)
- Register upstream repos and project-creation catalog entries for all three TanStack variants

## 2.0.8 - 2026-03-25

- Switch codemod runner to native `spawn` with idle timeout to work around codemod CLI hang bug
- Use `codemod run` subcommand with `--no-interactive` by default, with opt-in interactive mode
- Pin `codemod@latest` for consistent CLI resolution
- Stop ora spinner during codemod execution so output and prompts are visible

## 2.0.7 - 2026-03-25

- Use `codemod run` subcommand and `--no-interactive` flag for non-interactive codemod execution

## 2.0.6 - 2026-03-25

- Fix execa conflict between `stdin` and `stdio` options in codemod runner

## 2.0.5 - 2026-03-25

- Fix codemod CLI not recognizing package name due to argument ordering
- Prevent codemod interactive prompts from hanging by ignoring stdin

## 2.0.4 - 2026-03-25

- Version-aware plugin registry: plugin files are now fetched from versioned URLs (`r/{variant}/v{major}/`) based on the kit's `package.json` version
- Version-aware codemods: codemod packages are resolved at minor-level precision (e.g. `@makerkit/next-supabase-feedback@3.2`)
- Backwards compatible: projects with unknown or unparseable versions fall back to unversioned URLs
- Add `makerkit_outdated_plugins` MCP tool to check all installed plugins for available updates
- Updated dependencies
- Switched from tsup to tsdown

## 2.0.3 - 2026-02-27

- Add 'quiet' option to dotenv to remove outputs that break MCP

## 2.0.2 - 2026-02-12

- Added Honeybadger variants
- Fix Directus plugin name

## 2.0.1 - 2026-02-11

- Fix `pnpm dlx @makerkit/cli` failing with `ERR_PNPM_DLX_MULTIPLE_BINS` by adding a default `cli` bin entry matching the unscoped package name

## 2.0.0 - 2026-02-08

Complete rewrite of the plugin system. Replaced git subtree distribution with a registry-based architecture using shadcn's JSON format and AST-powered codemods. Added a new `project update` command and MCP tools for pulling upstream kit updates with AI-assisted conflict resolution.

### New `project update` command

- `project update` - Pull latest changes from the upstream MakerKit repository
- Auto-detects kit variant and maps to the correct upstream repo
- Detects SSH access to GitHub; falls back to HTTPS URLs when SSH is unavailable
- Configures `upstream` git remote automatically (with user confirmation)
- Warns when the existing upstream remote points to the wrong repository
- Reports merge conflicts with step-by-step resolution instructions

### New plugin commands

- `plugins add [id...]` - Install one or more plugins (interactive multi-select when no arguments given)
- `plugins update [id...]` - Update installed plugins with confirmation before overwriting modified files
- `plugins outdated` - Check which installed plugins have newer versions available
- `plugins diff [id]` - Show a colored unified diff between local files and the latest registry version
- `plugins init` - Configure GitHub username for registry access
- `plugins list` - List available and installed plugins with filesystem-based detection

### MCP tools

- `makerkit_status` - Project introspection: variant, git status, registry config, installed plugins
- `makerkit_list_plugins` - List available plugins with install status and metadata
- `makerkit_add_plugin` - Install a plugin (codemod, env vars, base version storage)
- `makerkit_init_registry` - Cache GitHub username for registry auth
- `makerkit_check_update` - Three-way diff analysis (base/local/remote) with per-file status and content
- `makerkit_apply_update` - Write AI-resolved files to disk and update base versions
- `makerkit_project_pull` - Pull upstream kit updates with AI-assisted conflict resolution; returns base/ours/theirs content for each conflicting file
- `makerkit_project_resolve_conflicts` - Write AI-resolved files, stage them, and complete the merge commit

### Architecture changes

- Built custom file download orchestrator (shadcn CLI doesn't support nested file paths)
- Plugin catalog fetched from remote registry with 1-hour local cache and bundled fallback
- Variant auto-detection from `package.json` dependencies (Next.js Supabase, Drizzle, Prisma, React Router)
- Filesystem-based installation detection (no manifest file needed)
- Clean git state enforcement with `git checkout . && git clean -fd` rollback
- Registry authentication via GitHub organization membership
- SSH/HTTPS detection is now automatic across CLI and MCP tools

### Other changes

- Added Next.js Drizzle and Prisma kits to `new` command
- Removed deprecated commands: `blog`, `i18n`, `license`
- Removed legacy git subtree install/update/service commands

## 1.3.14 - 2025-10-01

- Added Signoz plugin
- Added Paddle plugin

## 1.3.11 - 2024-08-16

- Added analytics plugins to the Remix Supabase kit

## 1.3.10 - 2024-07-30

- Added `kanban` and `roadmap` plugins to Next.js Supabase kit model

## 1.3.9 - 2024-07-30

- Added `kanban` plugin to Next.js Supabase kit
- Added `roadmap` plugin to Next.js Supabase kit

## 1.3.8 - 2024-07-23

- Fix Workspace detection

## 1.3.7 - 2024-07-23

- Added Analytics Plugins to Next.js Supabase kit

## 1.3.5 - 2024-07-14

- Added Testimonial Plugin to Remix Supabase kit

## 1.3.4 - 2024-07-14

- Added Testimonial Plugin to Next.js Supabase kit

## 1.3.3 - 2024-06-23

- Updated IDs of the turbo plugins

## 1.3.2 - 2024-06-22

- Added more plugins to the Next.js Supabase kit

## 1.3.1 - 2024-06-18

- Only list plugins compatible with the current kit

## 1.3.0 - 2024-06-16

- Added `waitlist` plugin and introduced Turbo repositories

## 1.2.10 - 2023-10-29

- Added AI Text Editor plugin to Supabase kits

## 1.2.9 - 2023-10-17

- Added AI Chatbot plugin to Next.js Firebase kit

## 1.2.8 - 2023-10-16

- Republish 1.2.7

## 1.2.7 - 2023-10-16

- Added Feedback plugin to Next.js Firebase kit

## 1.2.6 - 2023-10-12

- Added plugins to Remix Supabase kit
-

## 1.2.5 - 2023-10-11

- Added feedback plugin

## 1.2.4 - 2023-10-11

- Fix kit detection

## 1.2.3 - 2023-09-21

- Rebuild release dist

## 1.2.2 - 2023-09-21

- Fix version detection for Supabase kits

## 1.2.1 - 2023-09-21

- Added `chatbot` plugin to add a chatbot to the Next.js Supabase Kit.

## 1.2.0 - 2023-08-25

- Added `blog generate` command to generate blog posts using OpenAI.

## 1.1.1 - 2023-08-25

- Added `license` command to activate a Makerkit license using the CLI.

## 1.1.0 - 2023-08-24

- Added `new` command to create a new project from a starter kit.
- Minor refactoring.

## 1.0.0 - 2023-08-24

- Initial release. Added `plugins` and `i18n` commands.
