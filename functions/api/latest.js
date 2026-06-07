const DEFAULT_MANIFEST_URL = "https://kegel-reminder-downloads.wu-clan.cc/latest.json";

function jsonResponse(body, init = {}) {
  return new Response(JSON.stringify(body, null, 2), {
    ...init,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
      "Content-Type": "application/json; charset=utf-8",
      ...init.headers,
    },
  });
}

export async function onRequest(context) {
  try {
    const method = context?.request?.method || "GET";
    if (method === "OPTIONS") {
      return new Response(null, {
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "GET, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type",
          "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
        },
      });
    }
    if (method !== "GET") {
      return jsonResponse({ error: "Method not allowed" }, { status: 405 });
    }

    const configuredUrl = context?.env?.RELEASE_MANIFEST_URL || DEFAULT_MANIFEST_URL;
    const manifestUrl = new URL(configuredUrl);
    manifestUrl.searchParams.set("_", String(Date.now()));

    const response = await fetch(manifestUrl.toString(), {
      headers: { "Cache-Control": "no-cache" },
    });
    const text = await response.text();
    if (!response.ok) {
      return jsonResponse(
        {
          error: "Manifest request failed",
          status: response.status,
          body: text.slice(0, 300),
        },
        { status: 502 },
      );
    }

    let manifest;
    try {
      manifest = JSON.parse(text);
    } catch (error) {
      return jsonResponse(
        {
          error: "Manifest is not valid JSON",
          message: error instanceof Error ? error.message : String(error),
        },
        { status: 502 },
      );
    }

    return jsonResponse(manifest);
  } catch (error) {
    return jsonResponse(
      {
        error: "Latest manifest function failed",
        message: error instanceof Error ? error.message : String(error),
      },
      { status: 500 },
    );
  }
}
