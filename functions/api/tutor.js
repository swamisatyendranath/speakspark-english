const corsHeaders = {
  "Access-Control-Allow-Origin": "https://speakspark-english.pages.dev",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Vary": "Origin"
};

export async function onRequest({ request, env }) {
  const origin = request.headers.get("Origin") || "";
  const headers = { ...corsHeaders, "Content-Type": "application/json; charset=utf-8" };

  if (origin && origin !== "https://speakspark-english.pages.dev") {
    return new Response(JSON.stringify({ error: "Origin not allowed" }), { status: 403, headers });
  }
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (request.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), { status: 405, headers });
  }
  if (!env.GEMINI_API_KEY) {
    return new Response(JSON.stringify({ error: "GEMINI_API_KEY is missing from the Production environment." }), { status: 503, headers });
  }

  try {
    const body = await request.json();
    const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
    if (!prompt || prompt.length > 5000) {
      return new Response(JSON.stringify({ error: "A prompt of 1–5000 characters is required." }), { status: 400, headers });
    }

    const upstream = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": env.GEMINI_API_KEY
      },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.6, maxOutputTokens: 250 }
      })
    });

    const responseBody = await upstream.text();
    return new Response(responseBody, { status: upstream.status, headers });
  } catch {
    return new Response(JSON.stringify({ error: "Unable to reach the AI tutor from the server." }), { status: 502, headers });
  }
}
