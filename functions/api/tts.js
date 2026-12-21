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
    const style = typeof body.style === "string" ? body.style.slice(0,500) : "Warm, natural and clear conversational delivery.";
    const voice = typeof body.voice === "string" ? body.voice : "Charon";
    const allowed = new Set(["Achernar","Achird","Algenib","Algieba","Alnilam","Aoede","Autonoe","Callirrhoe","Charon","Despina","Enceladus","Erinome","Fenrir","Gacrux","Iapetus","Kore","Laomedeia","Leda","Orus","Puck","Pulcherrima","Rasalgethi","Sadachbia","Sadaltager","Schedar","Sulafat","Umbriel","Vindemiatrix","Zephyr","Zubenelgenubi"]);
    if (!text || text.length > 3500) return json({ error: "Text must contain 1–3500 characters." }, 400, headers);
    if (!allowed.has(voice)) return json({ error: "Unsupported Gemini voice." }, 400, headers);
    const keys = [{ role: "PRIMARY", key: primaryKey }, { role: "BACKUP", key: backupKey }].filter(item => item.key);
    const attempts = [];
    let upstream = null;
    let payload = {};
    let usedRole = null;
    for (const item of keys) {
      try {
        const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash-tts:generateContent", {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": item.key },
          body: JSON.stringify({
            contents: [{ parts: [{ text, speechMetadata: { style } }] }],
            generationConfig: {
              responseModalities: ["AUDIO"],
              speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } }
            }
          })
        });
        const result = await response.json().catch(() => ({}));
        attempts.push({ key: item.role, httpStatus: response.status });
        upstream = response;
        payload = result;
        if (response.ok) {
          usedRole = item.role;
          break;
        }
        const detail = String(result?.error?.status || result?.error?.message || "");
        const quotaOrAuth = response.status === 429 ||
          /RESOURCE_EXHAUSTED|quota|rate.?limit|API_KEY_INVALID|invalid.*key|permission.*denied|unauthorized/i.test(detail) ||
          [401, 403].includes(response.status);
        if (!quotaOrAuth) break;
      } catch (error) {
        attempts.push({ key: item.role, networkError: true });
        // A network failure on the primary must not prevent trying the backup.
        if (item.role === "BACKUP") {
          return json({ error: "Gemini connection failed for both keys.", attempts }, 502, headers);
        }
      }
    }
    if (!usedRole) {
      const last = attempts[attempts.length - 1];
      const status = upstream?.status || 502;
      return json({
        error: payload?.error?.message || "Gemini speech generation failed.",
        upstreamStatus: status,
        attempts,
        backupConfigured: !!backupKey
      }, status, headers);
    }
    const audio = payload?.candidates?.[0]?.content?.parts?.find(part => part.inlineData?.data)?.inlineData;
    if (!audio?.data) return json({ error: "Gemini did not return audio. Try a shorter sentence." }, 502, headers);
    const raw = Uint8Array.from(atob(audio.data), c => c.charCodeAt(0));
    if (raw.length >= 12 && String.fromCharCode(...raw.slice(0, 4)) === "RIFF") {
      return new Response(raw, { status: 200, headers: { ...corsHeaders, "Content-Type": "audio/wav", "Cache-Control": "no-store", "X-Gemini-Key-Used": usedRole, "Access-Control-Expose-Headers": "X-Gemini-Key-Used" } });
    }
    const match = (audio.mimeType || "").match(/rate=(\d+)/i);
    const wav = wavFromPcm(raw, match ? Number(match[1]) : 24000);
    return new Response(wav, { status: 200, headers: { ...corsHeaders, "Content-Type": "audio/wav", "Cache-Control": "no-store", "X-Gemini-Key-Used": usedRole, "Access-Control-Expose-Headers": "X-Gemini-Key-Used" } });
  } catch {
    return json({ error: "Unable to generate Gemini speech from the server." }, 502, headers);
  }
}