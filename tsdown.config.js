import { defineConfig } from 'tsdown';

export default defineConfig([
  {
    clean: true,
    dts: true,
    entry: ['src/index.ts'],
    format: ['esm'],
    sourcemap: true,
    target: 'esnext',
    outDir: 'dist',
  },
  {
    dts: false,
    entry: ['src/mcp.ts'],
    format: ['esm'],
    sourcemap: true,
    target: 'esnext',
    outDir: 'dist',
  },
  // the MCP server as one file with every dependency inside: the Makerkit
  // Console ships it at a pinned version and runs it with `node`, no install
  {
    dts: false,
    entry: { mcp: 'src/mcp.ts' },
    format: ['esm'],
    platform: 'node',
    target: 'node22',
    outDir: 'dist/console',
    noExternal: [/.*/],
    minify: true,
  },
]);
