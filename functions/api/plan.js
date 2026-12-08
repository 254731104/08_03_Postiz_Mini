import { generatePlan } from '../../lib/schedule.js';

const headers = {
  'Content-Type': 'application/json; charset=utf-8',
  'Access-Control-Allow-Origin': '*'
};

export async function onRequest(context) {
  if (context.request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        ...headers,
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type'
      }
    });
  }
  if (context.request.method !== 'POST') {
    return new Response(JSON.stringify({ success: false, error: { code: 'METHOD_NOT_ALLOWED', message: 'Use POST.' } }), { status: 405, headers });
  }
  let input;
  try {
    input = await context.request.json();
  } catch {
    return new Response(JSON.stringify({ success: false, error: { code: 'INVALID_JSON', message: 'Request body must be JSON.' } }), { status: 400, headers });
  }
  const result = generatePlan(input);
  return new Response(JSON.stringify(result), { status: result.success ? 200 : 400, headers });
}
