/* SpeakSpark shared audio-reactive teacher lip-sync and emotion engine */
(function(){
 let current=null,ctx=null,raf=0,objectUrl=null;
 const byId=id=>document.getElementById(id);
 function emotionFor(text){
  const t=String(text||'').toLowerCase();
  if(/haha|ha ha|that was funny|😂|😄/.test(t))return 'laughing';
  if(/excellent|well done|wonderful|brilliant|you got it|very good|proud of you/.test(t))return 'happy';
  if(/\?|what if|why do you think|can you guess|which one/.test(t))return 'curious';
  if(/remember|important|careful|mistake|incorrect|not quite/.test(t))return 'focused';
  return 'warm';
 }
 function setFace(state,emotion){
  const scene=document.querySelector('.teacher-scene');if(!scene)return;
  scene.classList.remove('emotion-warm','emotion-happy','emotion-curious','emotion-focused','emotion-laughing');
  scene.classList.add('emotion-'+(emotion||'warm'));
  scene.classList.toggle('speaking',state==='talking'||state==='laughing');
  scene.classList.toggle('laughing',state==='laughing');
  const label=byId('teacherAvatarState');
  if(label)label.textContent=state==='talking'?'TEACHER IS SPEAKING':state==='listening'?'LISTENING TO YOU':state==='thinking'?'PREPARING LESSON':state==='laughing'?'TEACHER IS LAUGHING':'READY TO TEACH';
 }
 function stop(){
  if(raf)cancelAnimationFrame(raf);raf=0;
  if(current){current.pause();current.removeAttribute('src');current.load();current=null}
  if(objectUrl){URL.revokeObjectURL(objectUrl);objectUrl=null}
  const mouth=byId('teacherMouthSync');if(mouth)mouth.style.setProperty('--mouth-open','0.08');
  setFace('','warm');
 }
 async function speak(text,opts){
  stop();
  const teacher=opts&&opts.teacher==='male'?'male':'female';
  const voice=opts&&opts.voice?opts.voice:(teacher==='male'?'Charon':'Gacrux');
  const emotion=emotionFor(text),status=byId('classStatus');
  setFace('thinking',emotion);
  if(status)status.textContent=(teacher==='male'?'Male teacher':'Miss Asha')+' is preparing Gemini '+voice+' voice…';
  const response=await fetch('/api/tts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
   text:String(text||'').slice(0,3500),voice,
   style:teacher==='male'
    ? 'Warm, expressive, confident and friendly Indian male English teacher. Natural bilingual Hindi-English delivery, clear pronunciation, varied pitch and pace, encouraging emphasis, natural pauses and authentic light laughter when appropriate.'
    : 'Warm, expressive, friendly and professional female English teacher. Natural bilingual Hindi-English delivery, clear pronunciation, gentle enthusiasm, varied pitch and pace, encouraging emphasis, natural pauses and a genuine smile in the voice.'
  })});
  if(!response.ok){const data=await response.json().catch(()=>({}));throw new Error(data.error||('Gemini TTS HTTP '+response.status))}
  objectUrl=URL.createObjectURL(await response.blob());
  const audio=new Audio(objectUrl);current=audio;
  let analyser=null,source=null,data=null;
  try{
   const AC=window.AudioContext||window.webkitAudioContext;
   if(AC){if(!ctx)ctx=new AC();if(ctx.state==='suspended')await ctx.resume();analyser=ctx.createAnalyser();analyser.fftSize=256;analyser.smoothingTimeConstant=.68;source=ctx.createMediaElementSource(audio);source.connect(analyser);analyser.connect(ctx.destination);data=new Uint8Array(analyser.fftSize)}
  }catch(e){analyser=null}
  const mouth=byId('teacherMouthSync');
  function tick(){
   if(current!==audio)return;
   let level=0;
   if(analyser&&data){analyser.getByteTimeDomainData(data);let sum=0;for(let i=0;i<data.length;i++){const v=(data[i]-128)/128;sum+=v*v}level=Math.sqrt(sum/data.length)}
   if(mouth)mouth.style.setProperty('--mouth-open',String(Math.max(.06,Math.min(1,level*7.5))));
   raf=requestAnimationFrame(tick);
  }
  audio.onplay=()=>{setFace(emotion==='laughing'?'laughing':'talking',emotion);if(status)status.textContent=(teacher==='male'?'Male teacher':'Miss Asha')+' is speaking with Gemini '+voice+' voice · audio-synced mouth movement';tick()};
  audio.onended=()=>{if(current!==audio)return;stop();if(status)status.textContent='Teacher is ready. Your turn — speak or type your answer.'};
  audio.onerror=()=>{if(current!==audio)return;stop();if(status)status.textContent='Teacher audio could not play. Tap Start class and try again.'};
  await audio.play();
 }
 window.SpeakSparkTeacherMotion={speak,stop,setListening:()=>setFace('listening','curious')};
})();