const DEFAULT_MANIFEST_URL = "https://kegel-reminder-downloads.wu-clan.cc/latest.json";

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
  "Content-Type": "application/json; charset=utf-8",
};

export async function onRequest(context) {
  if (context.request.method === "OPTIONS") {
    return new Response(null, { headers });
  }
  if (context.request.method !== "GET") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers,
    });
  }

  const source = context.env.RELEASE_MANIFEST_URL || DEFAULT_MANIFEST_URL;
  const url = new URL(source);
  url.searchParams.set("_", String(Date.now()));

  const response = await fetch(url.toString(), {
    cache: "no-store",
    cf: { cacheTtl: 0, cacheEverything: false },
  });
  if (!response.ok) {
    return new Response(JSON.stringify({ error: `Manifest ${response.status}` }), {
      status: 502,
      headers,
    });
  }

  const body = await response.text();
  return new Response(body, { headers });
}
