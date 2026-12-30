import { VARIANT_REPO_MAP } from '@/src/utils/upstream';
import type { Variant } from '@/src/utils/workspace';

export interface VariantInfo {
  id: Variant;
  name: string;
  description: string;
  repo: string;
  tech: string[];
  database: string;
  auth: string;
  status: 'stable' | 'beta' | 'deprecated';
  // the kit's engines.node, when makerkit_prerequisites checks it
  node?: string;
  // the kit's own setup after cloning (its MCP server's kit_setup)
  setup?: string;
}

export const VARIANT_CATALOG: VariantInfo[] = [
  {
    id: 'next-supabase',
    name: 'Next.js + Supabase',
    description: 'Full-stack SaaS kit with Next.js App Router and Supabase',
    repo: VARIANT_REPO_MAP['next-supabase'],
    tech: ['Next.js', 'Supabase', 'Tailwind CSS', 'shadcn/ui'],
    database: 'PostgreSQL (Supabase)',
    auth: 'Supabase Auth',
    status: 'stable',
  },
  {
    id: 'next-drizzle',
    name: 'Next.js + Drizzle',
    description: 'Full-stack SaaS kit with Next.js and Drizzle ORM',
    repo: VARIANT_REPO_MAP['next-drizzle'],
    tech: ['Next.js', 'Drizzle', 'Tailwind CSS', 'shadcn/ui'],
    database: 'PostgreSQL',
    auth: 'Better Auth',
    status: 'stable',
  },
  {
    id: 'next-prisma',
    name: 'Next.js + Prisma',
    description: 'Full-stack SaaS kit with Next.js and Prisma ORM',
    repo: VARIANT_REPO_MAP['next-prisma'],
    tech: ['Next.js', 'Prisma', 'Tailwind CSS', 'shadcn/ui'],
    database: 'PostgreSQL',
    auth: 'Better Auth',
    status: 'stable',
  },
  {
    id: 'react-router-supabase',
    name: 'React Router + Supabase',
    description: 'Full-stack SaaS kit with React Router and Supabase',
    repo: VARIANT_REPO_MAP['react-router-supabase'],
    tech: ['React Router', 'Supabase', 'Tailwind CSS', 'shadcn/ui'],
    database: 'PostgreSQL (Supabase)',
    auth: 'Supabase Auth',
    status: 'stable',
  },
  {
    id: 'tanstack-supabase',
    name: 'TanStack Start + Supabase',
    description: 'Full-stack SaaS kit with TanStack Start and Supabase',
    repo: VARIANT_REPO_MAP['tanstack-supabase'],
    tech: ['TanStack Start', 'Supabase', 'Tailwind CSS', 'shadcn/ui'],
    database: 'PostgreSQL (Supabase)',
    auth: 'Supabase Auth',
    status: 'stable',
  },
  {
    id: 'tanstack-drizzle',
    name: 'TanStack Start + Drizzle',
    description: 'Full-stack SaaS kit with TanStack Start and Drizzle ORM',
    repo: VARIANT_REPO_MAP['tanstack-drizzle'],
    tech: ['TanStack Start', 'Drizzle', 'Tailwind CSS', 'shadcn/ui'],
    database: 'PostgreSQL',
    auth: 'Better Auth',
    status: 'stable',
  },
  {
    id: 'tanstack-prisma',
    name: 'TanStack Start + Prisma',
    description: 'Full-stack SaaS kit with TanStack Start and Prisma ORM',
    repo: VARIANT_REPO_MAP['tanstack-prisma'],
    tech: ['TanStack Start', 'Prisma', 'Tailwind CSS', 'shadcn/ui'],
    database: 'PostgreSQL',
    auth: 'Better Auth',
    status: 'stable',
  },
  {
    id: 'void-cloudflare',
    name: 'Void + Cloudflare',
    description:
      'Full-stack SaaS kit on Void Pages and Cloudflare Workers, set up and deployed by your coding agent',
    repo: VARIANT_REPO_MAP['void-cloudflare'],
    tech: ['Void', 'Cloudflare Workers', 'Drizzle', 'Tailwind CSS', 'shadcn/ui'],
    database: 'PostgreSQL (Hyperdrive)',
    auth: 'Better Auth',
    status: 'beta',
    node: '^24.22.0 || >=26.12.0',
    setup: 'pnpm kit:setup',
  },
  {
    id: 'internal-tools',
    name: 'Internal Tools (Void + Cloudflare)',
    description:
      'Private company apps with team permissions, background jobs and an admin console',
    repo: VARIANT_REPO_MAP['internal-tools'],
    tech: ['Void', 'Cloudflare Workers', 'Drizzle', 'Tailwind CSS', 'shadcn/ui'],
    database: 'PostgreSQL (Hyperdrive)',
    auth: 'Cloudflare Access',
    status: 'stable',
    node: '^24.22.0 || >=26.12.0',
    setup: 'pnpm kit:setup',
  },
];

export interface ListVariantsResult {
  variants: VariantInfo[];
}

export function getVariantInfo(variant: Variant): VariantInfo {
  return VARIANT_CATALOG.find((entry) => entry.id === variant)!;
}

export function listVariants(): ListVariantsResult {
  return { variants: VARIANT_CATALOG };
}
