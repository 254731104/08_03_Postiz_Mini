import { PLATFORMS, TIMEZONES } from '../../lib/schedule.js';

const headers = {
  'Content-Type': 'application/json; charset=utf-8',
  'Access-Control-Allow-Origin': '*'
};

export async function onRequest() {
  return new Response(JSON.stringify({ success: true, platforms: PLATFORMS, timezones: TIMEZONES }), { status: 200, headers });
}
