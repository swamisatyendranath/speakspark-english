const corsHeaders = {"Access-Control-Allow-Origin":"https://speakspark-english.pages.dev","Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"Content-Type","Vary":"Origin"};
function json(data,status,headers){return new Response(JSON.stringify(data),{status,headers});}
async function testKey(key,role){
 if(!key)return {role,status:"NOT_CONFIGURED",message:"Key not configured"};
 try{
  const r=await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash-tts:generateContent",{method:"POST",headers:{"Content-Type":"application/json","x-goog-api-key":key},body:JSON.stringify({contents:[{parts:[{text:"Hello."}]}],generationConfig:{responseModalities:["AUDIO"],speechConfig:{voiceConfig:{prebuiltVoiceConfig:{voiceName:"Charon"}}}}})});
  const p=await r.json().catch(()=>({}));
  if(r.ok){const audio=!!p?.candidates?.[0]?.content?.parts?.find(x=>x.inlineData?.data);return {role,status:audio?"READY":"NO_AUDIO",message:audio?"Key ready; audio generated":"Request accepted but no audio returned"};}
  const d=String(p?.error?.status||p?.error?.message||"");
  if(r.status===429||/RESOURCE_EXHAUSTED|quota|rate.?limit/i.test(d))return {role,status:"QUOTA_EXCEEDED",message:"Quota exceeded"};
  if([400,401,403].includes(r.status)&&/API_KEY_INVALID|invalid|key|credential|permission|unauthorized/i.test(d))return {role,status:"INVALID_KEY",message:"Invalid key or permission denied"};
  return {role,status:"ERROR",message:"Gemini request failed (HTTP "+r.status+")"};
 }catch{return {role,status:"NETWORK_ERROR",message:"Network connection failed"};}
}
export async function onRequest({request,env}){
 const origin=request.headers.get("Origin")||"",headers={...corsHeaders,"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"};
 if(origin&&origin!=="https://speakspark-english.pages.dev")return json({error:"Origin not allowed"},403,headers);
 if(request.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(request.method!=="POST")return json({error:"Method not allowed"},405,headers);
 const results=await Promise.all([testKey(env.GEMINI_API_KEY,"PRIMARY"),testKey(env.GEMINI_API_KEY_2,"BACKUP")]);
 return json({results,checkedAt:new Date().toISOString()},200,headers);
}