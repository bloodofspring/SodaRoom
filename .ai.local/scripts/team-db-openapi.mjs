/**
 * The OpenAPI 3.1 document for the read-only team-db API.
 *
 * This module is the single source of the checked-in
 * `packages/ai-rules/docs/openapi/team-db.v1.json`: `check-team-db-contract.mjs
 * --write` serializes `OPENAPI_DOCUMENT` and the gate fails on any drift. The
 * server serves the same serialization, so `/openapi.json` equals the checked-in
 * bytes by construction.
 *
 * Versioning: the URL major and `info.version` major move together. Additive
 * operations, optional fields, optional parameters and new enum values are
 * allowed inside v1; removing or renaming anything is a v2 document.
 */

export const API_MAJOR = 1;
export const API_VERSION = '1.0.0';
export const OPENAPI_VERSION = '3.1.0';
export const OPENAPI_JSON_SCHEMA_DIALECT = 'https://json-schema.org/draft/2020-12/schema';
export const OPENAPI_SERVER_URL = 'http://127.0.0.1:4178';

/** Mirrors `SLUG_RE` in `team-db-project.mjs`; a path parameter, never a file path. */
export const SLUG_PATTERN = '^[a-z0-9]+(?:-[a-z0-9]+)*$';
export const AGENT_PATTERN = '^[a-z0-9][a-z0-9-]{0,63}$';
export const INTENT_PATTERN = '^[a-z][a-z0-9-]{0,31}$';

export const TASK_STATES = [
  'in_progress',
  'completed',
  'changes_requested',
  'validation_failed',
  'blocked',
  'awaiting_approval',
  'awaiting_artifact_receipt',
];
export const PROFILES = ['light', 'standard', 'full'];
export const SORT_VALUES = ['updatedAt', '-updatedAt', 'startAt', '-startAt', 'slug', '-slug'];
export const EVENT_TYPES = [
  'task_started',
  'task_completed',
  'attempt_started',
  'attempt_finished',
  'human_gate_started',
  'human_gate_ended',
  'retry_scheduled',
  'step_skipped',
  'parallel_wave_started',
  'step_joined',
  'parallel_attribution_repair',
  'conflict_deferred',
  'pipeline_parse_error',
  'unknown',
];
export const ERROR_CODES = [
  'E_BAD_REQUEST',
  'E_FORBIDDEN_HOST',
  'E_FORBIDDEN_ORIGIN',
  'E_NOT_FOUND',
  'E_METHOD_NOT_ALLOWED',
  'E_VALIDATION',
  'E_PAYLOAD_TOO_LARGE',
  'E_DOC_NOT_FOUND',
  'E_DOC_BINARY',
  'E_DOC_CONTENT_OMITTED',
  'E_RANGE',
  'E_DISABLED',
  'E_DB_MISSING',
  'E_DB_CORRUPT',
  'E_SCHEMA_MISMATCH',
  'E_SCHEMA_OUTDATED',
  'E_SCHEMA_NEWER',
  'E_BUSY',
  'E_INTERNAL',
];

const nullable = (type) => ({ type: [type, 'null'] });
const ref = (name) => ({ $ref: `#/components/schemas/${name}` });
const object = (properties, required = []) => ({
  type: 'object',
  additionalProperties: false,
  properties,
  ...(required.length > 0 ? { required } : {}),
});

const jsonResponse = (name, description) => ({
  description,
  content: { 'application/json': { schema: ref(name) } },
});
const errorResponse = (description, headers) => ({
  description,
  ...(headers ? { headers } : {}),
  content: { 'application/json': { schema: ref('ErrorEnvelope') } },
});
const assetResponse = (mediaType, description) => ({
  description,
  content: { [mediaType]: { schema: { type: 'string' } } },
});

const methodNotAllowedResponse = errorResponse('The route does not accept this method; the response carries an Allow header', {
  Allow: { description: 'HTTP methods allowed on this path, for example `GET, HEAD`', schema: { type: 'string' } },
});

const commonErrorResponses = {
  400: errorResponse('Malformed request: an invalid slug or an invalid document path'),
  403: errorResponse('A non-loopback Host or Origin was rejected before routing'),
  404: errorResponse('The task, document or route does not exist'),
  405: methodNotAllowedResponse,
  422: errorResponse('A query parameter is outside its documented bounds'),
  503: errorResponse('The projection database is missing, unusable, busy, or the projection is disabled'),
};

const csvParameterDescription = (label, values) =>
  `Comma-separated ${label}. Valid values: ${values.map((value) => `\`${value}\``).join(', ')}. Any value outside this list is rejected with 422 \`E_VALIDATION\`.`;

const paginationParameters = [
  {
    name: 'limit',
    in: 'query',
    description: 'Page size, 1..200.',
    required: false,
    schema: { type: 'integer', minimum: 1, maximum: 200, default: 50 },
  },
  {
    name: 'offset',
    in: 'query',
    description: 'Zero-based row offset, 0..1000000.',
    required: false,
    schema: { type: 'integer', minimum: 0, maximum: 1000000, default: 0 },
  },
];

const slugParameter = {
  name: 'slug',
  in: 'path',
  required: true,
  description: 'Task directory name.',
  schema: { type: 'string', pattern: SLUG_PATTERN },
};

const attemptOutcomeValues = ['completed', 'blocked', 'changes_requested', 'validation_failed', 'skipped'];

const schemas = {
  Error: object(
    {
      code: { type: 'string', enum: ERROR_CODES },
      message: { type: 'string' },
      details: { type: 'object', additionalProperties: true },
    },
    ['code', 'message'],
  ),
  ErrorEnvelope: object({ error: ref('Error') }, ['error']),
  Page: object(
    {
      total: { type: 'integer', minimum: 0 },
      limit: { type: 'integer', minimum: 1, maximum: 200 },
      offset: { type: 'integer', minimum: 0 },
      nextOffset: nullable('integer'),
    },
    ['total', 'limit', 'offset', 'nextOffset'],
  ),
  TaskSummary: object(
    {
      slug: { type: 'string', pattern: SLUG_PATTERN },
      title: nullable('string'),
      intent: nullable('string'),
      profile: nullable('string'),
      specMode: nullable('string'),
      state: nullable('string'),
      phase: nullable('string'),
      pipelineIndex: nullable('integer'),
      currentAgent: nullable('string'),
      awaitingHumanGate: { type: 'boolean' },
      stack: nullable('string'),
      platform: nullable('string'),
      updatedAt: nullable('string'),
      startAt: nullable('string'),
      endAt: nullable('string'),
      durationMs: nullable('integer'),
      attempts: { type: 'integer', minimum: 0 },
      artifacts: { type: 'integer', minimum: 0 },
      files: { type: 'integer', minimum: 0 },
      documentBytes: { type: 'integer', minimum: 0 },
      parseErrors: { type: 'integer', minimum: 0 },
      gateState: { type: 'string', enum: ['awaiting', 'closed', 'none'] },
      projectedAt: { type: 'string' },
      lastSeenAt: { type: 'string' },
      absentAt: nullable('string'),
      contentHash: { type: 'string' },
    },
    [
      'slug',
      'title',
      'intent',
      'profile',
      'specMode',
      'state',
      'phase',
      'pipelineIndex',
      'currentAgent',
      'awaitingHumanGate',
      'stack',
      'platform',
      'updatedAt',
      'startAt',
      'endAt',
      'durationMs',
      'attempts',
      'artifacts',
      'files',
      'documentBytes',
      'parseErrors',
      'gateState',
      'projectedAt',
      'lastSeenAt',
      'absentAt',
      'contentHash',
    ],
    ),
  TaskList: object(
    {
      items: { type: 'array', items: ref('TaskSummary') },
      total: { type: 'integer', minimum: 0 },
      limit: { type: 'integer', minimum: 1, maximum: 200 },
      offset: { type: 'integer', minimum: 0 },
      nextOffset: nullable('integer'),
    },
    ['items', 'total', 'limit', 'offset', 'nextOffset'],
  ),
  TaskDetail: object(
    {
      task: ref('TaskSummary'),
      routing: object({ summary: nullable('string'), decision: { type: 'object', additionalProperties: true } }, [
        'summary',
        'decision',
      ]),
      counts: object(
        {
          events: { type: 'integer', minimum: 0 },
          attempts: { type: 'integer', minimum: 0 },
          gates: { type: 'integer', minimum: 0 },
          prompts: { type: 'integer', minimum: 0 },
          documents: { type: 'integer', minimum: 0 },
        },
        ['events', 'attempts', 'gates', 'prompts', 'documents'],
      ),
      hasPrompt: { type: 'boolean' },
    },
    ['task', 'routing', 'counts', 'hasPrompt'],
  ),
  PipelineStep: object(
    {
      index: { type: 'integer', minimum: 0 },
      label: nullable('string'),
      agents: { type: 'array', items: { type: 'string' } },
      scope: nullable('string'),
      model: nullable('string'),
      skipIf: nullable('string'),
      parallel: { type: 'boolean' },
      dependsOn: { type: 'array', items: { type: 'string' } },
      taskIds: { type: 'array', items: { type: 'string' } },
      writeScopes: { type: 'array', items: { type: 'string' } },
      state: { type: 'string', enum: ['completed', 'in_progress', 'pending', 'skipped', 'blocked'] },
    },
    ['index', 'label', 'agents', 'scope', 'model', 'skipIf', 'parallel', 'dependsOn', 'taskIds', 'writeScopes', 'state'],
  ),
  Pipeline: object(
    {
      slug: { type: 'string', pattern: SLUG_PATTERN },
      steps: { type: 'array', items: ref('PipelineStep') },
    },
    ['slug', 'steps'],
  ),
  Attempt: object(
    {
      attemptId: { type: 'string' },
      agent: nullable('string'),
      role: nullable('string'),
      stepIndex: nullable('integer'),
      stepLabel: nullable('string'),
      attempt: nullable('integer'),
      startedAt: nullable('string'),
      finishedAt: nullable('string'),
      durationMs: nullable('integer'),
      outcome: nullable('string'),
      source: nullable('string'),
      attributionConfidence: nullable('string'),
      current: { type: 'boolean' },
    },
    [
      'attemptId',
      'agent',
      'role',
      'stepIndex',
      'stepLabel',
      'attempt',
      'startedAt',
      'finishedAt',
      'durationMs',
      'outcome',
      'source',
      'attributionConfidence',
      'current',
    ],
  ),
  AttemptList: object(
    {
      items: { type: 'array', items: ref('Attempt') },
      total: { type: 'integer', minimum: 0 },
      limit: { type: 'integer', minimum: 1, maximum: 200 },
      offset: { type: 'integer', minimum: 0 },
      nextOffset: nullable('integer'),
    },
    ['items', 'total', 'limit', 'offset', 'nextOffset'],
  ),
  Event: object(
    {
      eventId: { type: 'string' },
      seq: { type: 'integer' },
      type: { type: 'string' },
      at: nullable('string'),
      attemptId: nullable('string'),
      stepIndex: nullable('integer'),
      stepLabel: nullable('string'),
      agent: nullable('string'),
      role: nullable('string'),
      attempt: nullable('integer'),
      outcome: nullable('string'),
      waveId: nullable('string'),
      parallelGroupId: nullable('string'),
      durationMs: nullable('integer'),
      source: nullable('string'),
      attributionConfidence: nullable('string'),
      payload: { type: 'object', additionalProperties: true },
    },
    ['eventId', 'seq', 'type', 'at', 'payload'],
  ),
  EventList: object(
    {
      items: { type: 'array', items: ref('Event') },
      total: { type: 'integer', minimum: 0 },
      limit: { type: 'integer', minimum: 1, maximum: 200 },
      offset: { type: 'integer', minimum: 0 },
      nextOffset: nullable('integer'),
    },
    ['items', 'total', 'limit', 'offset', 'nextOffset'],
  ),
  TimelineItem: object(
    {
      at: nullable('string'),
      kind: { type: 'string', enum: ['attempt', 'gate', 'event'] },
      title: nullable('string'),
      agent: nullable('string'),
      attemptId: nullable('string'),
      outcome: nullable('string'),
      detail: nullable('string'),
    },
    ['at', 'kind', 'title', 'agent', 'attemptId', 'outcome', 'detail'],
  ),
  Timeline: object(
    {
      items: { type: 'array', items: ref('TimelineItem') },
      total: { type: 'integer', minimum: 0 },
      limit: { type: 'integer', minimum: 1, maximum: 200 },
      offset: { type: 'integer', minimum: 0 },
      nextOffset: nullable('integer'),
    },
    ['items', 'total', 'limit', 'offset', 'nextOffset'],
  ),
  Artifact: object(
    {
      id: { type: 'string' },
      producer: nullable('string'),
      status: nullable('string'),
      outcome: nullable('string'),
      summary: nullable('string'),
      receiptAttemptId: nullable('string'),
      timestamps: object(
        {
          createdAt: nullable('string'),
          updatedAt: nullable('string'),
          completedAt: nullable('string'),
        },
        ['createdAt', 'updatedAt', 'completedAt'],
      ),
      acceptanceCriteriaIds: { type: 'array', items: { type: 'string' } },
      taskIds: { type: 'array', items: { type: 'string' } },
      paths: object(
        {
          authoritative: { type: 'array', items: { type: 'string' } },
          evidence: { type: 'array', items: { type: 'string' } },
        },
        ['authoritative', 'evidence'],
      ),
    },
    [
      'id',
      'producer',
      'status',
      'outcome',
      'summary',
      'receiptAttemptId',
      'timestamps',
      'acceptanceCriteriaIds',
      'taskIds',
      'paths',
    ],
  ),
  ArtifactList: object({ items: { type: 'array', items: ref('Artifact') }, total: { type: 'integer', minimum: 0 } }, [
    'items',
    'total',
  ]),
  PromptEntry: object(
    {
      kind: { type: 'string', enum: ['prompt', 'log'] },
      seq: { type: 'integer', minimum: 0 },
      source: nullable('string'),
      command: nullable('string'),
      capturedAt: nullable('string'),
      language: nullable('string'),
      content: { type: 'string' },
      sha256: { type: 'string' },
      bytes: { type: 'integer', minimum: 0 },
    },
    ['kind', 'seq', 'source', 'command', 'capturedAt', 'language', 'content', 'sha256', 'bytes'],
  ),
  Prompts: object(
    {
      prompt: { oneOf: [ref('PromptEntry'), { type: 'null' }] },
      log: { type: 'array', items: ref('PromptEntry') },
    },
    ['prompt', 'log'],
  ),
  MetricsSummary: object(
    {
      runId: nullable('string'),
      eventCounts: { type: 'object', additionalProperties: { type: 'integer' } },
      totalAttemptDurationMs: { type: 'integer', minimum: 0 },
      byAgent: {
        type: 'array',
        items: object(
          {
            agent: nullable('string'),
            attempts: { type: 'integer', minimum: 0 },
            durationMs: { type: 'integer', minimum: 0 },
          },
          ['agent', 'attempts', 'durationMs'],
        ),
      },
      byStep: {
        type: 'array',
        items: object(
          {
            stepIndex: nullable('integer'),
            attempts: { type: 'integer', minimum: 0 },
            durationMs: { type: 'integer', minimum: 0 },
          },
          ['stepIndex', 'attempts', 'durationMs'],
        ),
      },
    },
    ['runId', 'eventCounts', 'totalAttemptDurationMs', 'byAgent', 'byStep'],
  ),
  Gate: object(
    {
      startEventId: { type: 'string' },
      startedAt: nullable('string'),
      endedAt: nullable('string'),
      durationMs: nullable('integer'),
      derived: { type: 'boolean' },
    },
    ['startEventId', 'startedAt', 'endedAt', 'durationMs', 'derived'],
  ),
  GateList: object({ items: { type: 'array', items: ref('Gate') }, total: { type: 'integer', minimum: 0 } }, [
    'items',
    'total',
  ]),
  DocumentSummary: object(
    {
      path: { type: 'string' },
      sha256: nullable('string'),
      bytes: nullable('integer'),
      mediaType: { type: 'string' },
      isText: { type: 'boolean' },
      contentOmitted: nullable('string'),
      parseError: nullable('string'),
      projectedAt: { type: 'string' },
    },
    ['path', 'sha256', 'bytes', 'mediaType', 'isText', 'contentOmitted', 'parseError', 'projectedAt'],
  ),
  DocumentSummaryList: object(
    {
      items: { type: 'array', items: ref('DocumentSummary') },
      total: { type: 'integer', minimum: 0 },
      limit: { type: 'integer', minimum: 1, maximum: 200 },
      offset: { type: 'integer', minimum: 0 },
      nextOffset: nullable('integer'),
    },
    ['items', 'total', 'limit', 'offset', 'nextOffset'],
  ),
  DocumentContent: object(
    {
      path: { type: 'string' },
      sha256: nullable('string'),
      bytes: nullable('integer'),
      mediaType: { type: 'string' },
      offset: { type: 'integer', minimum: 0 },
      limit: { type: 'integer', minimum: 1 },
      totalBytes: { type: 'integer', minimum: 0 },
      truncated: { type: 'boolean' },
      content: { type: 'string' },
    },
    ['path', 'sha256', 'bytes', 'mediaType', 'offset', 'limit', 'totalBytes', 'truncated', 'content'],
  ),
  Stats: object(
    {
      tasks: object(
        {
          total: { type: 'integer', minimum: 0 },
          active: { type: 'integer', minimum: 0 },
          absent: { type: 'integer', minimum: 0 },
          byState: { type: 'object', additionalProperties: { type: 'integer' } },
          byIntent: { type: 'object', additionalProperties: { type: 'integer' } },
          byProfile: { type: 'object', additionalProperties: { type: 'integer' } },
        },
        ['total', 'active', 'absent', 'byState', 'byIntent', 'byProfile'],
      ),
      attempts: object(
        {
          total: { type: 'integer', minimum: 0 },
          byOutcome: { type: 'object', additionalProperties: { type: 'integer' } },
          byAgent: { type: 'object', additionalProperties: { type: 'integer' } },
        },
        ['total', 'byOutcome', 'byAgent'],
      ),
      durations: object(
        {
          totalAttemptMs: { type: 'integer', minimum: 0 },
          p50Ms: { type: 'integer', minimum: 0 },
          p95Ms: { type: 'integer', minimum: 0 },
        },
        ['totalAttemptMs', 'p50Ms', 'p95Ms'],
      ),
      artifacts: object(
        {
          total: { type: 'integer', minimum: 0 },
          byStatus: { type: 'object', additionalProperties: { type: 'integer' } },
        },
        ['total', 'byStatus'],
      ),
      events: object({ byType: { type: 'object', additionalProperties: { type: 'integer' } } }, ['byType']),
    },
    ['tasks', 'attempts', 'durations', 'artifacts', 'events'],
  ),
  SyncRun: object(
    {
      runId: { type: 'integer', minimum: 1 },
      mode: { type: 'string', enum: ['full', 'slug'] },
      startedAt: { type: 'string' },
      finishedAt: nullable('string'),
      inserted: { type: 'integer', minimum: 0 },
      updated: { type: 'integer', minimum: 0 },
      unchanged: { type: 'integer', minimum: 0 },
      failed: { type: 'integer', minimum: 0 },
      absent: { type: 'integer', minimum: 0 },
      pruned: { type: 'integer', minimum: 0 },
      rebuilt: { type: 'boolean' },
      exitCode: nullable('integer'),
      error: nullable('string'),
    },
    ['runId', 'mode', 'startedAt', 'finishedAt', 'inserted', 'updated', 'unchanged', 'failed', 'absent', 'pruned', 'rebuilt'],
  ),
  SyncRunList: object(
    {
      items: { type: 'array', items: ref('SyncRun') },
      total: { type: 'integer', minimum: 0 },
      limit: { type: 'integer', minimum: 1, maximum: 200 },
      offset: { type: 'integer', minimum: 0 },
      nextOffset: nullable('integer'),
    },
    ['items', 'total', 'limit', 'offset', 'nextOffset'],
  ),
  SyncResult: object(
    {
      runId: nullable('integer'),
      mode: { type: 'string', enum: ['full', 'slug'] },
      startedAt: nullable('string'),
      finishedAt: nullable('string'),
      inserted: { type: 'integer', minimum: 0 },
      updated: { type: 'integer', minimum: 0 },
      unchanged: { type: 'integer', minimum: 0 },
      failed: { type: 'integer', minimum: 0 },
      absent: { type: 'integer', minimum: 0 },
      pruned: { type: 'integer', minimum: 0 },
      rebuilt: { type: 'boolean' },
      exitCode: { type: 'integer', minimum: 0 },
    },
    ['runId', 'mode', 'startedAt', 'finishedAt', 'inserted', 'updated', 'unchanged', 'failed', 'absent', 'pruned', 'rebuilt', 'exitCode'],
  ),
  Health: object(
    {
      status: { type: 'string', enum: ['ok', 'degraded'] },
      db: object(
        {
          file: { type: 'string' },
          present: { type: 'boolean' },
          schemaVersion: nullable('integer'),
          fingerprintOk: { type: 'boolean' },
          search: nullable('string'),
        },
        ['file', 'present', 'schemaVersion', 'fingerprintOk', 'search'],
      ),
      tasks: object(
        {
          total: { type: 'integer', minimum: 0 },
          absent: { type: 'integer', minimum: 0 },
        },
        ['total', 'absent'],
      ),
      projectedAt: nullable('string'),
    },
    ['status', 'db', 'tasks', 'projectedAt'],
  ),
  Migration: object(
    {
      version: { type: 'integer', minimum: 1 },
      name: { type: 'string' },
      checksum: { type: 'string' },
      appliedAt: nullable('string'),
    },
    ['version', 'name', 'checksum', 'appliedAt'],
  ),
  Meta: object(
    {
      apiVersion: { type: 'string' },
      openapiVersion: { type: 'string' },
      schemaVersion: { type: 'integer', minimum: 1 },
      migrations: { type: 'array', items: ref('Migration') },
      features: object(
        {
          fts5: { type: 'boolean' },
          search: { type: 'string', enum: ['fts5', 'like'] },
          nodeSqlite: { type: 'string' },
        },
        ['fts5', 'search', 'nodeSqlite'],
      ),
      generatedAt: { type: 'string' },
    },
    ['apiVersion', 'openapiVersion', 'schemaVersion', 'migrations', 'features', 'generatedAt'],
  ),
  TaskExport: object(
    {
      exportedAt: { type: 'string' },
      apiVersion: { type: 'string' },
      detail: ref('TaskDetail'),
      pipeline: ref('Pipeline'),
      attempts: { type: 'array', items: ref('Attempt') },
      events: { type: 'array', items: ref('Event') },
      gates: { type: 'array', items: ref('Gate') },
      artifacts: { type: 'array', items: ref('Artifact') },
      prompts: ref('Prompts'),
      metrics: ref('MetricsSummary'),
      documents: { type: 'array', items: ref('DocumentSummary') },
      documentContents: { type: 'object', additionalProperties: { type: 'string' } },
      documentsIncluded: { type: 'boolean' },
    },
    [
      'exportedAt',
      'apiVersion',
      'detail',
      'pipeline',
      'attempts',
      'events',
      'gates',
      'artifacts',
      'prompts',
      'metrics',
      'documents',
      'documentContents',
      'documentsIncluded',
    ],
  ),
};


/* --------------------------------- examples -------------------------------- */

const taskSummaryExample = {
  slug: 'agent-team-sqlite-dashboard',
  title: 'SQLite projection and read-only dashboard for .ai.local/team',
  intent: 'feature',
  profile: 'full',
  specMode: 'none',
  state: 'in_progress',
  phase: 'executing',
  pipelineIndex: 3,
  currentAgent: 'feature-developer',
  awaitingHumanGate: false,
  stack: 'next',
  platform: 'opencode',
  updatedAt: '2026-11-06T07:42:45.328Z',
  startAt: '2026-11-06T07:20:15.209Z',
  endAt: null,
  durationMs: null,
  attempts: 3,
  artifacts: 5,
  files: 16,
  documentBytes: 238335,
  parseErrors: 0,
  gateState: 'closed',
  projectedAt: '2026-11-06T08:05:34.977Z',
  lastSeenAt: '2026-11-06T08:05:34.977Z',
  absentAt: null,
  contentHash: 'af1608a27a04770c9dfbfedb47f4b1b69eb3cf5d2166e7e12049f0ff17074566',
};

const detailExample = {
  task: taskSummaryExample,
  routing: { summary: 'Add a SQLite projection and a read-only dashboard.', decision: { complexity: 'high', estimatedWorkPackages: 7 } },
  counts: { events: 15, attempts: 3, gates: 1, prompts: 4, documents: 16 },
  hasPrompt: true,
};

const attemptExample = {
  attemptId: 'agent-team-sqlite-dashboard-1793949615226-0468b58:step-1:solution-architect:attempt-1',
  agent: 'solution-architect',
  role: 'planning',
  stepIndex: 1,
  stepLabel: 'Design the projection',
  attempt: 1,
  startedAt: '2026-11-06T07:20:55.384Z',
  finishedAt: '2026-11-06T07:31:47.191Z',
  durationMs: 651807,
  outcome: 'completed',
  source: 'hook',
  attributionConfidence: 'high',
  current: false,
};

const eventExample = {
  eventId: 'agent-team-sqlite-dashboard-1793949615226:attempt_finished:1',
  seq: 4,
  type: 'attempt_finished',
  at: '2026-11-06T07:31:47.191Z',
  attemptId: attemptExample.attemptId,
  stepIndex: 1,
  stepLabel: 'Design the projection',
  agent: 'solution-architect',
  role: 'planning',
  attempt: 1,
  outcome: 'completed',
  waveId: null,
  parallelGroupId: null,
  durationMs: 651807,
  source: 'hook',
  attributionConfidence: 'high',
  payload: { eventId: 'agent-team-sqlite-dashboard-1793949615226:attempt_finished:1', type: 'attempt_finished' },
};

const artifactExample = {
  id: 'architecture',
  producer: 'solution-architect',
  status: 'completed',
  outcome: 'completed',
  summary: 'Froze the schema, the projection algorithm, the seams and the contract.',
  receiptAttemptId: attemptExample.attemptId,
  timestamps: { createdAt: '2026-11-06T07:31:07.329Z', updatedAt: '2026-11-06T07:31:07.329Z', completedAt: '2026-11-06T07:31:07.329Z' },
  acceptanceCriteriaIds: ['AC-5', 'AC-7'],
  taskIds: ['WP4'],
  paths: { authoritative: ['architecture.md'], evidence: ['brief.md'] },
};

const briefDocumentText = '# Brief: agent-team-sqlite-dashboard';

const promptExample = {
  kind: 'prompt',
  seq: 0,
  source: 'user',
  command: '/task',
  capturedAt: '2026-11-06T00:00:00.000Z',
  language: 'ru',
  content: 'Add a SQLite projection and a local dashboard.',
  sha256: 'e581f07bd9b9d7dddb7ffcddd6afacde48d93f7b23afbbf5b61a77e3cd27208c',
  bytes: 46,
};

const documentSummaryExample = {
  path: 'brief.md',
  sha256: '545dc4fbcd401214618b880e61801e0229d963ec715ac5c1bdfda83052ad9116',
  bytes: 52217,
  mediaType: 'text/markdown',
  isText: true,
  contentOmitted: null,
  parseError: null,
  projectedAt: '2026-11-06T08:05:34.977Z',
};

const syncRunExample = {
  runId: 42,
  mode: 'full',
  startedAt: '2026-11-06T08:00:00.000Z',
  finishedAt: '2026-11-06T08:00:04.000Z',
  inserted: 1,
  updated: 2,
  unchanged: 87,
  failed: 0,
  absent: 0,
  pruned: 0,
  rebuilt: false,
  exitCode: 0,
  error: null,
};

const EXAMPLES = {
  ErrorEnvelope: [{ error: { code: 'E_VALIDATION', message: 'limit must be an integer between 1 and 200', details: { parameter: 'limit' } } }],
  TaskSummary: [taskSummaryExample],
  TaskList: [{ items: [taskSummaryExample], total: 90, limit: 50, offset: 0, nextOffset: 50 }],
  TaskDetail: [detailExample],
  Pipeline: [
    {
      slug: 'agent-team-sqlite-dashboard',
      steps: [
        {
          index: 0,
          label: 'Clarify and decompose',
          agents: ['task-analyst'],
          scope: null,
          model: 'standard',
          skipIf: null,
          parallel: false,
          dependsOn: [],
          taskIds: ['T1'],
          writeScopes: [],
          state: 'completed',
        },
      ],
    },
  ],
  AttemptList: [{ items: [attemptExample], total: 3, limit: 50, offset: 0, nextOffset: null }],
  EventList: [{ items: [eventExample], total: 15, limit: 50, offset: 0, nextOffset: null }],
  Timeline: [
    {
      items: [
        { at: '2026-11-06T07:20:55.384Z', kind: 'attempt', title: 'Design the projection', agent: 'solution-architect', attemptId: attemptExample.attemptId, outcome: 'completed', detail: 'planning' },
      ],
      total: 15,
      limit: 50,
      offset: 0,
      nextOffset: null,
    },
  ],
  ArtifactList: [{ items: [artifactExample], total: 5 }],
  Prompts: [
    {
      prompt: promptExample,
      log: [
        {
          ...promptExample,
          kind: 'log',
          seq: 1,
          command: '/task-continue',
          content: 'Continue the task after the review fix.',
          sha256: '5e941aba3d81008388c7ea27b849f901070dfb5c0d992ef8b6602e94a7feb187',
          bytes: 39,
        },
      ],
    },
  ],
  MetricsSummary: [
    {
      runId: 'agent-team-sqlite-dashboard-1793949615226-0468b58',
      eventCounts: { task_started: 1, attempt_started: 2, attempt_finished: 2 },
      totalAttemptDurationMs: 2284854,
      byAgent: [{ agent: 'solution-architect', attempts: 1, durationMs: 651807 }],
      byStep: [{ stepIndex: 1, attempts: 1, durationMs: 651807 }],
    },
  ],
  GateList: [
    {
      items: [{ startEventId: 'agent-team-sqlite-dashboard:gate:1793949615226', startedAt: '2026-11-06T07:20:15.209Z', endedAt: '2026-11-06T07:20:55.384Z', durationMs: 40175, derived: true }],
      total: 1,
    },
  ],
  DocumentSummaryList: [{ items: [documentSummaryExample], total: 16, limit: 50, offset: 0, nextOffset: null }],
  DocumentContent: [
    {
      path: 'brief.md',
      sha256: '545dc4fbcd401214618b880e61801e0229d963ec715ac5c1bdfda83052ad9116',
      bytes: 52217,
      mediaType: 'text/markdown',
      offset: 0,
      limit: 36,
      totalBytes: 52217,
      truncated: true,
      content: briefDocumentText,
    },
  ],
  Stats: [
    {
      tasks: { total: 90, active: 90, absent: 0, byState: { completed: 62 }, byIntent: { feature: 40 }, byProfile: { full: 20 } },
      attempts: { total: 410, byOutcome: { completed: 380 }, byAgent: { 'feature-developer': 90 } },
      durations: { totalAttemptMs: 123456789, p50Ms: 120000, p95Ms: 900000 },
      artifacts: { total: 300, byStatus: { completed: 280 } },
      events: { byType: { attempt_finished: 410 } },
    },
  ],
  SyncRunList: [{ items: [syncRunExample], total: 1, limit: 50, offset: 0, nextOffset: null }],
  SyncResult: [
    {
      runId: 42,
      mode: 'full',
      startedAt: '2026-11-06T08:00:00.000Z',
      finishedAt: '2026-11-06T08:00:04.000Z',
      inserted: 1,
      updated: 2,
      unchanged: 87,
      failed: 0,
      absent: 0,
      pruned: 0,
      rebuilt: false,
      exitCode: 0,
    },
  ],
  Health: [
    {
      status: 'ok',
      db: { file: 'team.db', present: true, schemaVersion: 1, fingerprintOk: true, search: 'fts5' },
      tasks: { total: 90, absent: 0 },
      projectedAt: '2026-11-06T08:00:04.000Z',
    },
  ],
  Meta: [
    {
      apiVersion: API_VERSION,
      openapiVersion: OPENAPI_VERSION,
      schemaVersion: 1,
      migrations: [{ version: 1, name: '0001-init', checksum: '2f642c80d1049a1f90fffbccab603f12f4b8f5b7fc4eed7d9a3a018d70669b5f', appliedAt: '2026-11-06T08:05:34.940Z' }],
      features: { fts5: true, search: 'fts5', nodeSqlite: 'ok' },
      generatedAt: '2026-11-06T08:00:04.000Z',
    },
  ],
  TaskExport: [
    {
      exportedAt: '2026-11-06T08:10:00.000Z',
      apiVersion: API_VERSION,
      detail: detailExample,
      pipeline: {
        slug: 'agent-team-sqlite-dashboard',
        steps: [
          {
            index: 0,
            label: 'Clarify and decompose',
            agents: ['task-analyst'],
            scope: null,
            model: 'standard',
            skipIf: null,
            parallel: false,
            dependsOn: [],
            taskIds: ['T1'],
            writeScopes: [],
            state: 'completed',
          },
        ],
      },
      attempts: [attemptExample],
      events: [eventExample],
      gates: [{ startEventId: 'agent-team-sqlite-dashboard:gate:1793949615226', startedAt: '2026-11-06T07:20:15.209Z', endedAt: '2026-11-06T07:20:55.384Z', durationMs: 40175, derived: true }],
      artifacts: [artifactExample],
      prompts: { prompt: promptExample, log: [] },
      metrics: {
        runId: 'agent-team-sqlite-dashboard-1793949615226-0468b58',
        eventCounts: { task_started: 1 },
        totalAttemptDurationMs: 651807,
        byAgent: [{ agent: 'solution-architect', attempts: 1, durationMs: 651807 }],
        byStep: [{ stepIndex: 1, attempts: 1, durationMs: 651807 }],
      },
      documents: [
        {
          ...documentSummaryExample,
          sha256: '5f2a8d2298ea52f104580a1d7bb95d396497f12994fdf8f5f246abbe74aecda9',
          bytes: Buffer.byteLength(briefDocumentText),
        },
      ],
      documentContents: { 'brief.md': briefDocumentText },
      documentsIncluded: true,
    },
  ],
};

for (const [name, examples] of Object.entries(EXAMPLES)) {
  schemas[name] = { ...schemas[name], examples };
}

const taskIdParameters = [slugParameter];

const operation = (definition) => ({
  ...definition,
  security: [],
});

const listOperation = (tags, summary, operationId, responseRef, parameters, extraResponses = {}) =>
  operation({
    tags,
    summary,
    operationId,
    parameters,
    responses: {
      200: jsonResponse(responseRef, 'The filtered page'),
      ...commonErrorResponses,
      ...extraResponses,
    },
  });

const taskScopedOperation = (tags, summary, operationId, responseRef, parameters = taskIdParameters) =>
  operation({
    tags,
    summary,
    operationId,
    parameters,
    responses: {
      200: jsonResponse(responseRef, 'The task-scoped payload'),
      ...commonErrorResponses,
    },
  });

const LIST_TASK_PARAMETERS = [
  ...paginationParameters,
  { name: 'agent', in: 'query', required: false, schema: { type: 'string', pattern: AGENT_PATTERN } },
  {
    name: 'status',
    in: 'query',
    description: csvParameterDescription('task states (any subset)', TASK_STATES),
    required: false,
    schema: { type: 'string' },
  },
  { name: 'intent', in: 'query', required: false, schema: { type: 'string', pattern: INTENT_PATTERN } },
  { name: 'profile', in: 'query', required: false, schema: { type: 'string', enum: PROFILES } },
  { name: 'from', in: 'query', required: false, schema: { type: 'string', format: 'date-time' } },
  { name: 'to', in: 'query', required: false, schema: { type: 'string', format: 'date-time' } },
  { name: 'q', in: 'query', required: false, schema: { type: 'string', maxLength: 200 } },
  { name: 'sort', in: 'query', required: false, schema: { type: 'string', enum: SORT_VALUES, default: '-updatedAt' } },
  { name: 'includeAbsent', in: 'query', required: false, schema: { type: 'boolean', default: false } },
];

const attemptParameters = [
  slugParameter,
  ...paginationParameters,
  { name: 'agent', in: 'query', required: false, schema: { type: 'string', pattern: AGENT_PATTERN } },
  { name: 'outcome', in: 'query', required: false, schema: { type: 'string', enum: attemptOutcomeValues } },
  { name: 'order', in: 'query', required: false, schema: { type: 'string', enum: ['asc', 'desc'], default: 'asc' } },
];

const eventParameters = [
  slugParameter,
  ...paginationParameters,
  {
    name: 'type',
    in: 'query',
    description: csvParameterDescription('event types (any subset)', EVENT_TYPES),
    required: false,
    schema: { type: 'string' },
  },
  { name: 'from', in: 'query', required: false, schema: { type: 'string', format: 'date-time' } },
  { name: 'to', in: 'query', required: false, schema: { type: 'string', format: 'date-time' } },
  { name: 'order', in: 'query', required: false, schema: { type: 'string', enum: ['asc', 'desc'], default: 'asc' } },
];

const documentListParameters = [
  slugParameter,
  ...paginationParameters,
  {
    name: 'q',
    in: 'query',
    description: 'Substring filter on the document path; `%` and `_` are escaped.',
    required: false,
    schema: { type: 'string', maxLength: 200 },
  },
];

const documentContentParameters = [
  slugParameter,
  {
    name: 'path',
    in: 'query',
    required: true,
    description: 'Exact task-relative document path. Rejected when absolute, when it contains `..` or a backslash, and when decoding is needed twice.',
    schema: { type: 'string', minLength: 1, maxLength: 512 },
  },
  {
    name: 'offset',
    in: 'query',
    description: 'UTF-8 byte offset into the document.',
    required: false,
    schema: { type: 'integer', minimum: 0 },
  },
  {
    name: 'limit',
    in: 'query',
    description: 'Maximum bytes returned, 1..1048576.',
    required: false,
    schema: { type: 'integer', minimum: 1, maximum: 1048576, default: 262144 },
  },
];

export const OPENAPI_DOCUMENT = {
  openapi: OPENAPI_VERSION,
  jsonSchemaDialect: OPENAPI_JSON_SCHEMA_DIALECT,
  info: {
    title: 'Agent team SQLite projection API',
    summary:
      'Read-only projection of `.ai.local/team`. Task files are authoritative; the database is a rebuildable copy. The only mutation is an idempotent rescan.',
    description:
      'Loopback-only operator API. No authentication by design, no CORS, no outbound request. Errors use one `{error:{code,message,details?}}` envelope. Every non-GET/HEAD request to a read-only path returns 405 `E_METHOD_NOT_ALLOWED` with `Allow: GET, HEAD`; `GET` and `HEAD` on `/api/v1/sync` return 405 with `Allow: POST`.',
    version: API_VERSION,
    'x-api-major': API_MAJOR,
  },
  servers: [{ url: OPENAPI_SERVER_URL, description: 'Loopback default' }],
  security: [],
  tags: [
    { name: 'dashboard', description: 'No-build operator page and its same-origin assets' },
    { name: 'system', description: 'Health, document identity and the served contract' },
    { name: 'tasks', description: 'Task summaries, details and exports' },
    { name: 'pipeline', description: 'Pipeline steps and their derived state' },
    { name: 'attempts', description: 'Agent attempts in ledger order' },
    { name: 'events', description: 'Typed lifecycle events' },
    { name: 'artifacts', description: 'Artifact receipts and their paths' },
    { name: 'prompts', description: 'Verbatim prompt history (loopback only)' },
    { name: 'metrics', description: 'Event counts and derived durations' },
    { name: 'gates', description: 'Human gates with start, end and duration' },
    { name: 'documents', description: 'Raw documents by exact path' },
    { name: 'stats', description: 'Aggregate counts and durations' },
    { name: 'sync', description: 'Projection runs and the one idempotent rescan' },
  ],
  paths: {
    '/': {
      get: operation({
        tags: ['dashboard'],
        summary: 'The dashboard document',
        operationId: 'getDashboard',
        responses: {
          200: assetResponse('text/html', 'One HTML document with same-origin assets'),
          403: errorResponse('A non-loopback Host or Origin was rejected'),
          405: methodNotAllowedResponse,
          500: errorResponse('Unexpected server failure'),
        },
      }),
    },
    '/assets/app.css': {
      get: operation({
        tags: ['dashboard'],
        summary: 'The dashboard stylesheet',
        operationId: 'getDashboardCss',
        responses: {
          200: assetResponse('text/css', 'Stylesheet served from an in-memory constant'),
          403: errorResponse('A non-loopback Host or Origin was rejected'),
          404: errorResponse('Unknown asset'),
          405: methodNotAllowedResponse,
        },
      }),
    },
    '/assets/app.js': {
      get: operation({
        tags: ['dashboard'],
        summary: 'The dashboard client',
        operationId: 'getDashboardJs',
        responses: {
          200: assetResponse('text/javascript', 'Client served from an in-memory constant'),
          403: errorResponse('A non-loopback Host or Origin was rejected'),
          404: errorResponse('Unknown asset'),
          405: methodNotAllowedResponse,
        },
      }),
    },
    '/openapi.json': {
      get: operation({
        tags: ['system'],
        summary: 'The checked-in OpenAPI document',
        operationId: 'getOpenApiDocument',
        responses: {
          200: jsonResponse('OpenApiDocument', 'Byte-identical to `docs/openapi/team-db.v1.json`'),
          403: errorResponse('A non-loopback Host or Origin was rejected'),
          405: methodNotAllowedResponse,
        },
      }),
    },
    '/health': {
      get: operation({
        tags: ['system'],
        summary: 'Database and projection health',
        operationId: 'getHealth',
        responses: {
          200: jsonResponse('Health', 'The database opens and its schema matches'),
          403: errorResponse('A non-loopback Host or Origin was rejected'),
          405: methodNotAllowedResponse,
          503: errorResponse('The database is missing, corrupt, outdated or mismatched'),
        },
      }),
    },
    '/api/v1/meta': {
      get: operation({
        tags: ['system'],
        summary: 'API, OpenAPI and schema identity',
        operationId: 'getMeta',
        responses: {
          200: jsonResponse('Meta', 'Version, migrations and runtime features'),
          ...commonErrorResponses,
        },
      }),
    },
    '/api/v1/tasks': {
      get: listOperation(['tasks'], 'List task summaries', 'listTasks', 'TaskList', LIST_TASK_PARAMETERS),
    },
    '/api/v1/tasks/{slug}': {
      get: taskScopedOperation(['tasks'], 'One task with routing and counts', 'getTask', 'TaskDetail'),
    },
    '/api/v1/tasks/{slug}/pipeline': {
      get: taskScopedOperation(['pipeline'], 'Pipeline steps with derived state', 'getTaskPipeline', 'Pipeline'),
    },
    '/api/v1/tasks/{slug}/attempts': {
      get: listOperation(['attempts'], 'Attempts in ledger order', 'listTaskAttempts', 'AttemptList', attemptParameters),
    },
    '/api/v1/tasks/{slug}/events': {
      get: listOperation(['events'], 'Typed lifecycle events', 'listTaskEvents', 'EventList', eventParameters),
    },
    '/api/v1/tasks/{slug}/timeline': {
      get: listOperation(['events'], 'Attempts, gates and events merged by timestamp', 'getTaskTimeline', 'Timeline', [
        slugParameter,
        ...paginationParameters,
      ]),
    },
    '/api/v1/tasks/{slug}/artifacts': {
      get: taskScopedOperation(['artifacts'], 'Artifact receipts with AC ids and paths', 'listTaskArtifacts', 'ArtifactList'),
    },
    '/api/v1/tasks/{slug}/prompts': {
      get: taskScopedOperation(['prompts'], 'Verbatim prompt and prompt-log entries', 'getTaskPrompts', 'Prompts'),
    },
    '/api/v1/tasks/{slug}/metrics': {
      get: taskScopedOperation(['metrics'], 'Event counts and derived durations', 'getTaskMetrics', 'MetricsSummary'),
    },
    '/api/v1/tasks/{slug}/gates': {
      get: taskScopedOperation(['gates'], 'Human gates with start, end and duration', 'listTaskGates', 'GateList'),
    },
    '/api/v1/tasks/{slug}/documents': {
      get: listOperation(['documents'], 'Raw document summaries', 'listTaskDocuments', 'DocumentSummaryList', documentListParameters),
    },
    '/api/v1/tasks/{slug}/document': {
      get: operation({
        tags: ['documents'],
        summary: 'One raw document chunk',
        operationId: 'getTaskDocument',
        parameters: documentContentParameters,
        responses: {
          200: jsonResponse('DocumentContent', 'The requested chunk'),
          ...commonErrorResponses,
          409: errorResponse('The content is intentionally omitted (retention or size cap)'),
          410: errorResponse('The document is binary'),
          416: errorResponse('The offset is past the end of the document'),
        },
      }),
    },
    '/api/v1/tasks/{slug}/export': {
      get: taskScopedOperation(
        ['tasks'],
        'A per-task JSON bundle, with a 5 MiB raw-content cap',
        'exportTask',
        'TaskExport',
        [slugParameter, { name: 'includeAbsent', in: 'query', required: false, schema: { type: 'boolean', default: false } }],
      ),
    },
    '/api/v1/stats': {
      get: listOperation(['stats'], 'Aggregate counts and durations', 'getStats', 'Stats', [
        { name: 'includeAbsent', in: 'query', required: false, schema: { type: 'boolean', default: false } },
      ]),
    },
    '/api/v1/sync-runs': {
      get: listOperation(['sync'], 'Projection runs, newest first', 'listSyncRuns', 'SyncRunList', paginationParameters),
    },
    '/api/v1/sync': {
      post: operation({
        tags: ['sync'],
        summary: 'Rescan task files (idempotent)',
        description:
          'The only non-GET operation. It re-reads `.ai.local/team/tasks` into the database and never writes task state. A second call over an unchanged tree reports `unchanged` for every task.',
        operationId: 'triggerSync',
        parameters: [],
        requestBody: {
          required: false,
          description: 'Absent or an empty JSON object; any other body is rejected.',
          content: { 'application/json': { schema: object({}, []) } },
        },
        responses: {
          200: jsonResponse('SyncResult', 'The completed rescan'),
          ...commonErrorResponses,
          413: errorResponse('The request body exceeds 1 KiB'),
        },
      }),
    },
  },
  components: { schemas: { ...schemas, OpenApiDocument: { type: 'object', additionalProperties: true } } },
};

/** Deterministic serialization: authored key order, two spaces, one trailing newline. */
export const serializeOpenApiDocument = (document = OPENAPI_DOCUMENT) => `${JSON.stringify(document, null, 2)}\n`;
