const corsHeaders = {
  "Access-Control-Allow-Origin": "https://speakspark-english.pages.dev",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Vary": "Origin"
};

function json(data, status, headers) {
  return new Response(JSON.stringify(data), { status, headers });
}

export async function onRequest({ request, env }) {
  const origin = request.headers.get("Origin") || "";
  const headers = { ...corsHeaders, "Content-Type": "application/json; charset=utf-8" };

  if (origin && origin !== "https://speakspark-english.pages.dev") return json({ error: "Origin not allowed" }, 403, headers);
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405, headers);
  if (!env.GEMINI_API_KEY) return json({ error: "GEMINI_API_KEY is missing from the Production environment." }, 503, headers);

  try {
    const body = await request.json();
    const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
    if (!prompt || prompt.length > 5000) return json({ error: "A prompt of 1–5000 characters is required." }, 400, headers);

    const requestBody = JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.6, maxOutputTokens: 1024, thinkingConfig: { thinkingLevel: "LOW" } }
    });
    const callModel = (model) => fetch("https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
      body: requestBody
    });

    let upstream = await callModel("gemini-3.8-flash");
    if (upstream.status === 429 || upstream.status === 503) {
      const primaryError = await upstream.text();
      upstream = await callModel("gemini-3.5-flash-lite");
      if (!upstream.ok) {
        const fallbackError = await upstream.text();
        return json({
          error: "Primary and backup Gemini models are temporarily unavailable.",
          primaryStatus: 503,
          fallbackStatus: upstream.status,
          details: fallbackError.slice(0, 500)
        }, upstream.status, headers);
      }
    }

    const responseBody = await upstream.text();
    if (!responseBody.trim()) {
      return json({ error: "Gemini returned an empty response.", upstreamStatus: upstream.status }, 502, headers);
    }

    let parsed;
    try {
      parsed = JSON.parse(responseBody);
    } catch {
      return json({ error: "Gemini returned a non-JSON response.", upstreamStatus: upstream.status }, 502, headers);
    }

    if (!upstream.ok) {
      const message = parsed?.error?.message || "Gemini API request failed.";
      return json({ error: message, upstreamStatus: upstream.status }, upstream.status, headers);
    }

    if (!parsed?.candidates?.[0]?.content?.parts?.length) {
      return json({ error: "Gemini response did not contain tutor text.", upstreamStatus: upstream.status }, 502, headers);
    }

    return json(parsed, 200, headers);
  } catch {
    return json({ error: "Unable to reach the Gemini API from the server." }, 502, headers);
  }
}
