# MakerKit CLI

Create and manage MakerKit SaaS and internal tools projects.

The CLI auto-detects whether you have SSH access to GitHub. If SSH is not available, it falls back to HTTPS URLs automatically.

## Installation

You can run commands using `npx`:

```
npx @makerkit/cli@latest <command>
```

If you use PNPM, use:

```
pnpm dlx @makerkit/cli@latest <command>
```

This ensures that you always run the latest version of the CLI.

### Some commands require a Makerkit repository

Commands that interact with the repository (plugins, i18n) must be 
launched from the root of the repository, as they will read and write files 
from the codebase.

## Usage

Running the CLI without any arguments will display the help:

```
Usage: makerkit [options] [command]

Create and manage MakerKit SaaS and internal tools projects.

Options:
  display the version number  output the version number
  -h, --help                  display help for command

Commands:
  new                         Initialize a new Makerkit project
  plugins                     Manage MakerKit plugins.
  project                     Manage your MakerKit project.
  help [command]              display help for command
```

## Creating a new Makerkit project

To create a new Makerkit project, you can use the `new` command:

```
> npx @makerkit/cli@latest new
```

The CLI will prompt you to select a starter kit to use and a name. Once 
selected, the CLI will create a new project in the current directory by 
pulling the starter kit from GitHub.

The command will also install the dependencies.

For private company apps with Cloudflare Access, select **Internal Tools** in
`makerkit new` or use the MCP variant `internal-tools`. Run `pnpm kit:setup`
from the new project directory to start the local database and app.

## Project

The `project` command group helps you manage your MakerKit project.

### Pulling upstream updates

```
makerkit project update
```

This command pulls the latest changes from the official MakerKit repository into your project. It:

1. Detects which kit variant you're using (Next.js Supabase, Next.js Drizzle, etc.)
2. Checks for SSH access to GitHub and falls back to HTTPS if unavailable
3. Configures the `upstream` git remote if it doesn't exist (prompts for confirmation)
4. Warns if the existing `upstream` remote points to the wrong repository
5. Runs `git fetch upstream` followed by `git merge upstream/main`
6. Reports success, already-up-to-date, or merge conflicts with resolution instructions

| Variant | Upstream Repository |
|---------|-------------------|
| Next.js Supabase | `makerkit/next-supabase-saas-kit-turbo` |
| Next.js Drizzle | `makerkit/next-drizzle-saas-kit-turbo` |
| Next.js Prisma | `makerkit/next-prisma-saas-kit-turbo` |
| React Router Supabase | `makerkit/react-router-supabase-saas-kit-turbo` |
| TanStack Start Supabase | `makerkit/tanstack-supabase-saas-kit-turbo` |
| TanStack Start Drizzle | `makerkit/tanstack-drizzle-saas-kit-turbo` |
| TanStack Start Prisma | `makerkit/tanstack-prisma-saas-kit-turbo` |
| Void + Cloudflare | `makerkit/void-cloudflare-saas-kit` |
| Internal Tools (Void + Cloudflare) | `makerkit/void-internal-tools-kit` |

## Plugins

The CLI can help you manage plugins in your project. You can list, install, update, and diff plugins.

| Command | Description |
|---------|-------------|
| `plugins list` | List available and installed plugins |
| `plugins add [id...]` | Install one or more plugins |
| `plugins update [id...]` | Update installed plugins to the latest version |
| `plugins outdated` | Check which installed plugins have updates |
| `plugins diff [id]` | Show a git-style diff against the latest version |
| `plugins init` | Set up your GitHub username for registry access |

### Listing plugins

```
makerkit plugins list
```

### Installing plugins

```
makerkit plugins add feedback
```

Install multiple at once:

```
makerkit plugins add umami posthog feedback
```

Running `plugins add` with no arguments shows a multi-select list of available plugins.

### MakerKit UI

The bundled catalog includes 24 [MakerKit UI components](https://ui.makerkit.dev/docs) for Next.js and TanStack Start with Supabase, Drizzle or Prisma, plus both Void kits. Run `makerkit plugins list` in your kit to check availability. Each new component lives in `packages/ui/src/plugins/<id>`. The CLI adds the public entry points and runtime dependencies to `packages/ui/package.json` and runs pnpm once for the batch. Your web app keeps its existing `@kit/ui` dependency.

```ts
import { KanbanBoard } from '@kit/ui/plugins/kanban';
import { Calendar } from '@kit/ui/plugins/calendar';
```

Keep subpaths such as `@kit/ui/plugins/editor/render`. The original controls, including `@kit/ui/calendar`, keep their existing exports. Previously installed workspace packages keep their paths and imports on update. Install related components in the same layout.

Follow the order in the component guide and omit packages already installed. For example, Inbox needs Editor and Approvals needs both Data Table and Properties.

```sh
makerkit plugins add editor inbox
makerkit plugins add data-table properties approvals
```

[AI Agentic](https://ui.makerkit.dev/docs/agentic) includes the [coding agent](https://ui.makerkit.dev/examples/agentic-coding-agent), [research](https://ui.makerkit.dev/examples/agentic-deep-research), [operations](https://ui.makerkit.dev/examples/agentic-agent-operations) and [trip planner](https://ui.makerkit.dev/examples/agentic-trip-planner) examples. Install the shared controls with one command.

```bash
makerkit plugins add agentic
```

Use `AgentQueue` for follow-ups and `AgentQuestion` for choices, custom replies and optional skips. The transcript and queue already show scroll shadows. Use `ScrollShadow` for other scrollable panels and the model entry point for stream handling outside React.

```ts
import {
  AgentComposer,
  AgentQuestion,
  AgentQueue,
  AgentTasks,
  AgentTranscript,
  ScrollShadow,
} from '@kit/ui/plugins/agentic';
import { consumeAgentStream, reduceSession } from '@kit/ui/plugins/agentic/model';
```

### Updating plugins

```
makerkit plugins update
```

Or specify plugin IDs directly:

```
makerkit plugins update umami feedback
```

If your local files differ from the registry, the command lists the modified files and asks for confirmation before overwriting.

### Checking for updates

```
makerkit plugins outdated
```

### Diffing plugins

```
makerkit plugins diff umami
```

Running `plugins diff` with no arguments prompts you to select an installed plugin. Shows a colored unified diff (via `git diff`) between your local files and the latest registry version.

## MCP Server

The CLI ships an MCP server (`makerkit-cli-mcp`) that exposes plugin management and project operations as tools for AI agents. This enables AI-powered workflows such as installing plugins, checking for updates, **three-way merge conflict resolution** when updating plugins with local customizations, and **pulling upstream kit updates with AI-assisted conflict resolution**.

> **Warning:** AI conflict merging is non-deterministic. Merged output can contain mistakes — always review the result and run your test suite before committing.

### Available tools

| Tool | Description |
|------|-------------|
| `makerkit_status` | Project introspection: variant, git status, registry config, installed plugins |
| `makerkit_list_variants` | The kits a project can be created from |
| `makerkit_prerequisites` | Whether this computer can create a kit: Node in the kit's range, pnpm, Git, GitHub access to the kit's repository (handoff result) |
| `makerkit_create_project` | Clone a kit (SSH, else the GitHub CLI, else HTTPS), install it, mark it; progress and cancel (handoff result) |
| `makerkit_list_plugins` | List available plugins with install status and metadata |
| `makerkit_add_plugin` | Install a plugin (codemod, env vars, base version storage) |
| `makerkit_init_registry` | Cache your GitHub username for registry auth |
| `makerkit_check_update` | Three-way diff analysis (base/local/remote) with per-file status and content |
| `makerkit_apply_update` | Write AI-resolved files to disk and update base versions |
| `makerkit_project_pull` | Pull upstream kit updates, returning conflict details (base/ours/theirs) for AI resolution |
| `makerkit_project_resolve_conflicts` | Write AI-resolved conflict files, stage them, and complete the merge commit |

Results of `makerkit_prerequisites` and `makerkit_create_project` follow the [`@makerkit/handoff`](https://github.com/makerkit/makerkit/tree/main/packages/handoff) contract: `status`, `steps`, `nextSteps` (who acts: agent or human), `summary`. `dist/console/mcp.mjs` is the same server as one file with every dependency inside, for the Makerkit Console to ship and run with `node`.

### Installation

Install the package globally (or use `npx`/`pnpm dlx`):

```
npm i -g @makerkit/cli@latest
```

Then configure your AI client to use the MCP server.

**Claude Desktop** (`~/.claude/claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "makerkit-cli": {
      "command": "makerkit-cli-mcp"
    }
  }
}
```

**Cursor** (`.cursor/mcp.json` in your project root):

```json
{
  "mcpServers": {
    "makerkit-cli": {
      "command": "makerkit-cli-mcp"
    }
  }
}
```

If you haven't installed the package globally, use `npx` instead:

```json
{
  "mcpServers": {
    "makerkit-cli": {
      "command": "npx",
      "args": ["-y", "--quiet", "@makerkit/cli@latest", "makerkit-cli-mcp"]
    }
  }
}
```

### Three-way merge workflow

When a plugin is installed or updated, the CLI stores the original registry files as **base versions** in `./node_modules/.cache/makerkit/bases/`. On the next update, the `makerkit_check_update` tool computes a three-way diff (base vs. local vs. remote) for each file and returns one of these statuses:

| Status | Meaning |
|--------|---------|
| `unchanged` | Local matches remote — nothing to do |
| `updated` | Only the registry changed — safe to auto-apply |
| `conflict` | Both sides changed — AI merge needed |
| `no_base` | Legacy install (no stored base) — two-way diff |
| `added` | New file from registry |
| `deleted_locally` | You deleted the file, but registry still ships it |

The AI agent reads the base, local, and remote content for `conflict` files, produces a merged version, then calls `makerkit_apply_update` to write the resolved files.

Base versions are stored in `node_modules/.cache/makerkit/bases/` — already gitignored by default. They get cleared on `npm ci` or deleting `node_modules/`, in which case plugins fall back to two-way diff (`no_base`) until the next apply restores them.

### Upstream pull workflow

The `makerkit_project_pull` and `makerkit_project_resolve_conflicts` tools automate pulling updates from the official MakerKit repository with AI-assisted conflict resolution.

**How it works:**

1. The agent calls `makerkit_project_pull` with the project path
2. The tool detects the kit variant, configures the `upstream` remote (SSH or HTTPS), fetches, and attempts a merge
3. If the merge succeeds, it returns a success response
4. If merge conflicts occur, it returns the **base**, **ours** (local), and **theirs** (upstream) content for each conflicting file
5. The agent reviews the three versions, produces resolved content, and asks the user for guidance when the intent behind local changes is unclear
6. The agent calls `makerkit_project_resolve_conflicts` with the resolved files to write them, stage them, and complete the merge commit
7. If some conflicts remain unresolved, the tool reports them so the agent can resolve them in another round
