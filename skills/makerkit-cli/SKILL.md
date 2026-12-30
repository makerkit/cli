---
name: makerkit-cli
description: Create MakerKit projects, install and update MakerKit plugins, and pull upstream kit updates with merge-conflict resolution, using the MakerKit CLI or its MCP server (makerkit-cli-mcp). Use when the user wants to start a new MakerKit SaaS or internal tools project, add a plugin (feedback, waitlist, roadmap, testimonials, analytics, monitoring...), check whether plugins are outdated, update a plugin they have modified, or bring the latest MakerKit release into their codebase.
---

# MakerKit CLI

MakerKit kits are licensed source code. The CLI works on a copy the user owns:
it clones kits from MakerKit's private GitHub repositories and pulls plugins
from a registry tied to the user's GitHub account. Without a MakerKit licence
none of this works. To find out whether MakerKit suits a project, read
https://makerkit.dev/llms.txt instead.

## Tools

Prefer the MCP tools when the `makerkit-cli` server is connected. They return
JSON and never prompt. Otherwise run the CLI with `npx @makerkit/cli@latest`.
Its commands are interactive, so tell the user what to run when you can't
answer the prompts yourself.

To connect the MCP server, add this to the agent's MCP config:

```json
{
  "mcpServers": {
    "makerkit-cli": {
      "command": "npx",
      "args": ["--yes", "--quiet", "@makerkit/cli@latest", "makerkit-cli-mcp"]
    }
  }
}
```

| Task | MCP tool | CLI |
|------|----------|-----|
| Inspect a project | `makerkit_status` | - |
| List kits | `makerkit_list_variants` | - |
| Create a project | `makerkit_create_project` | `new` |
| List plugins | `makerkit_list_plugins` | `plugins list` |
| Cache GitHub username | `makerkit_init_registry` | `plugins init` |
| Install a plugin | `makerkit_add_plugin` | `plugins add <id...>` |
| Find outdated plugins | `makerkit_outdated_plugins` | `plugins outdated` |
| Diff a plugin update | `makerkit_check_update` | `plugins diff <id>` |
| Apply a plugin update | `makerkit_apply_update` | `plugins update <id...>` |
| Pull a kit update | `makerkit_project_pull` | `project update` |
| Finish a kit-update merge | `makerkit_project_resolve_conflicts` | - |

Every MCP tool that works on a project takes `projectPath`, the **absolute**
path to the project root: the monorepo root holding the kit's `package.json`,
not `apps/web`.

## Before you change anything

1. Call `makerkit_status` first. It reports the kit variant, git status,
   registry config and which plugins are installed. Don't guess the variant
   from file names.
2. Plugin installs and upstream pulls need a clean git working tree. If
   `makerkit_status` shows uncommitted changes, ask the user to commit or
   stash them. Don't commit or stash on their behalf.
3. Plugin tools need the GitHub username linked to the user's MakerKit
   account. If a tool fails with "No GitHub username cached", ask the user for
   that username and call `makerkit_init_registry`. Never invent one.

## Create a project

1. Call `makerkit_list_variants` and let the user pick a kit. Current ids:
   `next-supabase`, `next-drizzle`, `next-prisma`, `react-router-supabase`,
   `tanstack-supabase`, `tanstack-drizzle`, `tanstack-prisma`, `void-cloudflare`,
   `internal-tools`. Use `internal-tools` for private apps with Cloudflare Access.
2. Call `makerkit_create_project` with `variant`, `name` and an absolute
   `directory` (the parent folder). Cloning uses the user's SSH or git
   credentials. Pass `github_token` only when the user gives you one for this
   purpose.
3. Follow the returned setup instructions. Both Void kits use `pnpm kit:setup`
   from the new project directory. For other kits, follow the project README.

## Install plugins

1. Call `makerkit_list_plugins` to get the plugin ids available for this
   variant and which ones are installed.
2. Call `makerkit_add_plugin` with `pluginId`. To install several, pass
   `skipGitCheck: true` on the second and later calls, since the first install
   leaves the tree dirty.
3. The result includes the environment variables the plugin needs, with
   descriptions, a post-install message, the codemod output, and a
   `codemodWarning` when part of the install needs manual work. Pass all of
   it on to the user: which variables need real values, and any manual steps.
   Then run the project's typecheck.

## Update plugins

1. Call `makerkit_outdated_plugins` to find plugins whose registry files have
   changed.
2. For each one, call `makerkit_check_update`. Every file comes back with a
   status:
   - `unchanged`: nothing to do.
   - `updated`: only the registry changed. Write the remote content.
   - `added`: new file from the registry. Write it.
   - `conflict`: both the user and the registry changed it. Read base, local
     and remote, and write a merge that keeps the user's changes and adopts
     the registry's.
   - `no_base`: no stored base (old install or `node_modules` was wiped), so
     this is a two-way diff. Treat differences as possible local edits and
     merge with care.
   - `deleted_locally`: the user deleted a file the registry still ships.
     Ask before restoring it. Default to `skip`.
3. Call `makerkit_apply_update` with one entry per file: `write` with the
   final content, `skip` to keep the local file, or `delete`.
4. Call `makerkit_check_update` again. Every file should now be `unchanged`.

## Pull a MakerKit release into the project

1. Call `makerkit_project_pull`. It sets up the `upstream` remote for the
   variant (SSH, or HTTPS as a fallback), fetches and merges `upstream/main`.
2. If `upstream` points at the wrong repository, the tool refuses. Show the
   user the current and expected URLs and ask before running
   `git remote set-url upstream <url>`.
3. On conflicts, the result gives base, ours (local) and theirs (upstream)
   content for each file. Keep the user's product code and take MakerKit's
   changes to kit internals. When you can't tell why a local change was made,
   ask the user instead of picking a side.
4. Call `makerkit_project_resolve_conflicts` with the resolved files. If some
   remain, it lists them. Resolve those and call it again.
5. After the merge, read the release notes at https://makerkit.dev/changelog
   for any migration steps. Then install dependencies, run the database
   migrations and type generation the kit's docs describe, and run typecheck
   and tests.

## Don't

- Run any of this outside a MakerKit project, or on someone else's code.
- Edit `.makerkit/config.json` or `node_modules/.cache/makerkit/bases/` by
  hand. Those files drive variant detection and future three-way merges.
- Force-push, reset, or discard the user's changes to get a clean tree.
