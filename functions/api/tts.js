const corsHeaders = {
  "Access-Control-Allow-Origin": "https://speakspark-english.pages.dev",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Vary": "Origin"
};
function json(data, status, headers) {
  return new Response(JSON.stringify(data), { status, headers });
}
function wavFromPcm(pcm, sampleRate = 24000) {
  const header = new ArrayBuffer(44), view = new DataView(header);
  const write = (offset, value) => { for (let i = 0; i < value.length; i++) view.setUint8(offset + i, value.charCodeAt(i)); };
  write(0, "RIFF"); view.setUint32(4, 36 + pcm.length, true);
  write(8, "WAVE"); write(12, "fmt "); view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true); view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  write(36, "data"); view.setUint32(40, pcm.length, true);
  const out = new Uint8Array(44 + pcm.length);
  out.set(new Uint8Array(header)); out.set(pcm, 44);
  return out;
}
export async function onRequest({ request, env }) {
  const origin = request.headers.get("Origin") || "";
  const headers = { ...corsHeaders, "Content-Type": "application/json; charset=utf-8" };
  if (origin && origin !== "https://speakspark-english.pages.dev") return json({ error: "Origin not allowed" }, 403, headers);
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405, headers);
  const primaryKey = env.GEMINI_API_KEY;
  const backupKey = env.GEMINI_API_KEY_2;
  if (!primaryKey && !backupKey) return json({ error: "Add GEMINI_API_KEY or GEMINI_API_KEY_2 in the Production environment." }, 503, headers);
  try {
    const body = await request.json();
    const text = typeof body.text === "string" ? body.text.trim() : "";
    const voice = typeof body.voice === "string" ? body.voice : "Charon";
    const allowed = new Set(["Achernar","Achird","Algenib","Algieba","Alnilam","Aoede","Autonoe","Callirrhoe","Charon","Despina","Enceladus","Erinome","Fenrir","Gacrux","Iapetus","Kore","Laomedeia","Leda","Orus","Puck","Pulcherrima","Rasalgethi","Sadachbia","Sadaltager","Schedar","Sulafat","Umbriel","Vindemiatrix","Zephyr","Zubenelgenubi"]);
    if (!text || text.length > 3500) return json({ error: "Text must contain 1–3500 characters." }, 400, headers);
    if (!allowed.has(voice)) return json({ error: "Unsupported Gemini voice." }, 400, headers);
    const keys = [primaryKey, backupKey].filter(Boolean);
    let upstream;
    for (let i = 0; i < keys.length; i++) {
      upstream = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash-tts:generateContent", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": keys[i] },
        body: JSON.stringify({
          contents: [{ parts: [{ text }] }],
          generationConfig: {
            responseModalities: ["AUDIO"],
            speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } }
          }
        })
      });
      if (upstream.ok) break;
      // Try the separately configured backup key if the primary is quota-limited.
      if (i === keys.length - 1 || ![400, 401, 403, 429].includes(upstream.status)) break;
      const failure = await upstream.clone().json().catch(() => ({}));
      const reason = String(failure?.error?.status || failure?.error?.message || "");
      const quotaLimited = upstream.status === 429 || /RESOURCE_EXHAUSTED|quota|rate.?limit/i.test(reason);
      const authFailure = [400, 401, 403].includes(upstream.status);
      if (!quotaLimited && !authFailure) break;
    }
    const payload = await upstream.json().catch(() => ({}));
    if (!upstream.ok) return json({ error: payload?.error?.message || "Gemini speech generation failed.", upstreamStatus: upstream.status }, upstream.status, headers);
    const audio = payload?.candidates?.[0]?.content?.parts?.find(part => part.inlineData?.data)?.inlineData;
    if (!audio?.data) return json({ error: "Gemini did not return audio. Try a shorter sentence." }, 502, headers);
    const raw = Uint8Array.from(atob(audio.data), c => c.charCodeAt(0));
    if (raw.length >= 12 && String.fromCharCode(...raw.slice(0, 4)) === "RIFF") {
      return new Response(raw, { status: 200, headers: { ...corsHeaders, "Content-Type": "audio/wav", "Cache-Control": "no-store" } });
    }
    const match = (audio.mimeType || "").match(/rate=(\d+)/i);
    const wav = wavFromPcm(raw, match ? Number(match[1]) : 24000);
    return new Response(wav, { status: 200, headers: { ...corsHeaders, "Content-Type": "audio/wav", "Cache-Control": "no-store" } });
  } catch {
    return json({ error: "Unable to generate Gemini speech from the server." }, 502, headers);
  }
}