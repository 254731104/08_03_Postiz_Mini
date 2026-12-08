const headers = {
  'Content-Type': 'application/json; charset=utf-8',
  'Access-Control-Allow-Origin': '*'
};

const tools = [
  {
    name: 'generate_schedule',
    description: 'Turn a batch of drafts into a cross-platform schedule with UTC/local times and preflight issues. Does not publish anything.',
    inputSchema: {
      type: 'object',
      properties: {
        drafts: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 20, description: 'One draft per line item.' },
        platforms: { type: 'array', items: { type: 'string', enum: ['x', 'linkedin', 'bluesky', 'mastodon', 'telegram'] }, minItems: 1, maxItems: 5 },
        startDate: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$', description: 'First local posting date.' },
        timezone: { type: 'string', enum: ['UTC', 'Asia/Shanghai', 'Asia/Tokyo', 'Europe/London', 'America/New_York'] },
        slots: { type: 'array', items: { type: 'string', pattern: '^([01]\\d|2[0-3]):[0-5]\\d$' }, minItems: 1, maxItems: 4 },
        days: { type: 'integer', minimum: 1, maximum: 14 }
      },
      required: ['drafts', 'platforms', 'startDate', 'timezone', 'slots', 'days']
    }
  },
  {
    name: 'list_platforms',
    description: 'List supported platforms with character limits, counting modes and link policies.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false }
  },
  {
    name: 'validate_post',
    description: 'Check a single draft against one platform rule set. Returns status, issues and link policy result.',
    inputSchema: {
      type: 'object',
      properties: {
        text: { type: 'string', minLength: 1, maxLength: 5000 },
        platform: { type: 'string', enum: ['x', 'linkedin', 'bluesky', 'mastodon', 'telegram'] }
      },
      required: ['text', 'platform']
    }
  }
];

export async function onRequest() {
  return new Response(JSON.stringify({ success: true, tools, transport: 'descriptive-manifest', note: 'POST /api/plan and GET /api/platforms implement these tools.' }), { status: 200, headers });
}
