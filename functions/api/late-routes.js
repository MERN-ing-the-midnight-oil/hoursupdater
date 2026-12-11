// Serves the school-day report written into the site at deploy time.
export async function onRequestGet(context) {
  const dataUrl = new URL('/late-routes-data.json', context.request.url);
  const asset = await context.env.ASSETS.fetch(new Request(dataUrl));
  if (!asset.ok) {
    return new Response(JSON.stringify({ error: 'Late to School could not be opened.' }), {
      status: 500,
      headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
    });
  }
  return new Response(asset.body, {
    status: 200,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  });
}
