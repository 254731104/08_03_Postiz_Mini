const headers = {
  'Content-Type': 'application/json; charset=utf-8',
  'Access-Control-Allow-Origin': '*'
};

export async function onRequest() {
  return new Response(JSON.stringify({
    success: true,
    service: 'postiz-mini',
    version: '1.0.0',
    time: new Date().toISOString()
  }), { status: 200, headers });
}
