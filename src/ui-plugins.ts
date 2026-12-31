import type { PluginDefinition } from './plugins-model';
import type { Variant } from './utils/workspace';

// Default public catalog from makerkit/ui. The registry item checks the kit
// major, host controls and dependencies before any workspace files are written.
const components: [id: string, name: string, description: string][] = [
  ['kanban', 'Kanban', 'Controlled, paginated board for application records'],
  [
    'data-table',
    'Advanced Data Table',
    'Sortable, editable tables for local and server records',
  ],
  [
    'filters',
    'Filters and saved views',
    'Build record queries and switch saved layouts',
  ],
  ['entity-picker', 'Entity Picker', 'Search, assign and link records'],
  [
    'properties',
    'Editable Properties',
    'Inspect records, edit individual fields and review changes',
  ],
  ['editor', 'Editor', 'Rich text, comments and message composers'],
  [
    'inbox',
    'Inbox',
    'Shared queues, customer chat, voice and assisted replies',
  ],
  [
    'file-manager',
    'File Manager',
    'Browse folders, upload files and review revisions and sharing',
  ],
  [
    'logic-engine',
    'Logic Engine',
    'Order conditions, choose outcomes and test decisions against a sample record',
  ],
  [
    'integration-center',
    'Integration Center',
    'Connect workspace apps, check access and repair expired connections',
  ],
  [
    'document-builder',
    'Document Builder',
    'Compose reusable documents with ordered blocks and merge fields',
  ],
  [
    'global-search',
    'Global Search',
    'Search across records and run actions from the keyboard',
  ],
  [
    'agentic',
    'AI Agentic',
    'Compose coding, research and operations experiences with shared controls for agent work',
  ],
  [
    'approvals',
    'Approvals',
    'Review proposed changes, record a decision and follow its history',
  ],
  [
    'custom-dashboard',
    'Custom Dashboard',
    'Arrange, resize and configure widgets in a personal dashboard',
  ],
  [
    'money-input',
    'Money Input',
    'Enter precise amounts in fixed or searchable currencies',
  ],
  [
    'timeline',
    'Activity Timeline',
    'Record history, team activity and threaded discussions',
  ],
  [
    'importer',
    'Import & Export',
    'Map files, review changes, migrate records and export saved views',
  ],
  [
    'calendar',
    'Calendar & Scheduling',
    'Plan work, manage availability and reserve resources',
  ],
  [
    'metrics',
    'Metrics & Reporting',
    'Inspect KPIs, explore charts and build scoped reports',
  ],
  [
    'notification-center',
    'Notification Center',
    'Recipient inboxes, notification preferences and delivery status',
  ],
  [
    'workflow-builder',
    'Workflow Builder',
    'Design automations and resource transitions, test routes and inspect runs',
  ],
  [
    'forms',
    'Forms',
    'Collect responses with Stack sessions, pages and conversational journeys',
  ],
  [
    'form-review',
    'Submission management',
    'Review historical responses, compare amendments and measure conversion',
  ],
];

const variants: Variant[] = [
  'tanstack-supabase',
  'tanstack-drizzle',
  'tanstack-prisma',
  'next-supabase',
  'next-prisma',
  'void-cloudflare',
  'internal-tools',
  'next-drizzle',
];

export const uiPlugins: Record<string, PluginDefinition> = Object.fromEntries(
  components.map(([id, name, description]) => [
    id,
    {
      id,
      name,
      description,
      variants: Object.fromEntries(
        variants.map((variant) => [
          variant,
          { path: 'packages/ui/src/plugins/' + id, envVars: [] },
        ])
      ),
    },
  ])
);
