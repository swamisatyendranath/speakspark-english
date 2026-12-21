/* SpeakSpark shared audio-reactive teacher lip-sync + expression engine.
   Uses the exact Gemini TTS audio stream for both teachers; no alternate voice fallback. */
(function(){
 'use strict';
 let current=null,ctx=null,raf=0,objectUrl=null,session=0,nextBlink=0,blinkStart=0;
 const byId=id=>document.getElementById(id);
 const scene=()=>document.querySelector('.teacher-scene');
 function emotionFor(text){
  const t=String(text||'').toLowerCase();
  if(/haha|ha ha|that was funny|😂|😄|😆/.test(t))return 'laughing';
  if(/excellent|well done|wonderful|brilliant|you got it|very good|proud of you|fantastic|great job/.test(t))return 'happy';
  if(/\?|what if|why do you think|can you guess|which one|how would you/.test(t))return 'curious';
  if(/remember|important|careful|mistake|incorrect|not quite|pay attention/.test(t))return 'focused';
  return 'warm';
 }
 function setFace(state,emotion){
  const el=scene();if(!el)return;
  ['warm','happy','curious','focused','laughing'].forEach(x=>el.classList.toggle('emotion-'+x,x===(emotion||'warm')));
  el.classList.toggle('speaking',state==='talking'||state==='laughing');
  el.classList.toggle('laughing',state==='laughing');
  el.classList.toggle('thinking',state==='thinking');
  el.classList.toggle('listening',state==='listening');
  const label=byId('teacherAvatarState');
  if(label)label.textContent=state==='talking'?'TEACHER IS SPEAKING':state==='listening'?'LISTENING TO YOU':state==='thinking'?'PREPARING AI VOICE':state==='laughing'?'TEACHER IS LAUGHING':'READY TO TEACH';
 }
 function resetMouth(){
  const m=byId('teacherMouthSync');if(m){m.style.setProperty('--mouth-open','.06');m.style.width='18px';m.style.height='5px';m.style.borderRadius='50%'}
  ['teacherEyeLeft','teacherEyeRight'].forEach(id=>{const e=byId(id);if(e){e.style.opacity='0';e.style.transform='translate(-50%,-50%) scaleY(0)'}});
 }
 function stop(){
  session++;
  if(raf)cancelAnimationFrame(raf);raf=0;
  if(current){const a=current;current=null;a.pause();a.onended=a.onerror=null;a.removeAttribute('src');a.load()}
  if(objectUrl){URL.revokeObjectURL(objectUrl);objectUrl=null}
  resetMouth();setFace('','warm');
 }
 async function speak(text,opts){
  stop();const mySession=session;
  const teacher=opts&&opts.teacher==='male'?'male':'female';
  const voice=teacher==='male'?'Charon':'Gacrux';
  const emotion=emotionFor(text),status=byId('classStatus');
  setFace('thinking',emotion);
  if(status)status.textContent=(teacher==='male'?'Male Teacher':'Miss Asha')+' is preparing Gemini '+voice+' voice…';
  const response=await fetch('/api/tts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
   text:String(text||'').slice(0,3500),voice,
   style:teacher==='male'
    ? 'Expressive, warm, confident Indian male English teacher. Natural bilingual Hindi-English delivery, clear pronunciation, varied pitch and pace, encouraging emphasis, natural pauses, friendly authentic laughter when appropriate.'
    : 'Expressive, warm, friendly professional female English teacher. Natural bilingual Hindi-English delivery, clear pronunciation, gentle enthusiasm, varied pitch and pace, encouraging emphasis, natural pauses and a smiling voice.'
  })});
  if(mySession!==session)return;
  if(!response.ok){const data=await response.json().catch(()=>({}));throw new Error(data.error||('Gemini TTS HTTP '+response.status))}
  const blob=await response.blob();if(mySession!==session)return;
  objectUrl=URL.createObjectURL(blob);
  const audio=new Audio();audio.preload='auto';audio.src=objectUrl;current=audio;
  let analyser=null,source=null,timeData=null,freqData=null;
  try{
   const AC=window.AudioContext||window.webkitAudioContext;
   if(AC){
    if(!ctx)ctx=new AC();if(ctx.state==='suspended')await ctx.resume();
    analyser=ctx.createAnalyser();analyser.fftSize=512;analyser.smoothingTimeConstant=.58;
    source=ctx.createMediaElementSource(audio);source.connect(analyser);analyser.connect(ctx.destination);
    timeData=new Uint8Array(analyser.fftSize);freqData=new Uint8Array(analyser.frequencyBinCount);
   }
  }catch(e){analyser=null}
  const mouth=byId('teacherMouthSync');
  nextBlink=performance.now()+2600+Math.random()*2400;blinkStart=0;
  function tick(){
   if(current!==audio||mySession!==session)return;
   let rms=0,low=0,mid=0,high=0;
   if(analyser&&timeData&&freqData){
    analyser.getByteTimeDomainData(timeData);let sum=0;
    for(let i=0;i<timeData.length;i++){const v=(timeData[i]-128)/128;sum+=v*v}
    rms=Math.sqrt(sum/timeData.length);
    analyser.getByteFrequencyData(freqData);
    const band=(a,b)=>{let z=0,n=0;for(let i=a;i<Math.min(b,freqData.length);i++){z+=freqData[i];n++}return n?z/n:0};
    low=band(1,5);mid=band(5,22);high=band(22,75);
   }
   const now=performance.now();
   if(now>=nextBlink&&!blinkStart){blinkStart=now;nextBlink=now+2800+Math.random()*3000}
   const blinkProgress=blinkStart?Math.min(1,(now-blinkStart)/170):0;
   const blinkAmount=blinkStart?Math.sin(blinkProgress*Math.PI):0;
   ['teacherEyeLeft','teacherEyeRight'].forEach(id=>{const eye=byId(id);if(eye){eye.style.opacity=String(blinkAmount>.05?Math.min(1,blinkAmount*1.4):0);eye.style.transform='translate(-50%,-50%) scaleY('+Math.max(.02,blinkAmount)+')'}});
   if(blinkStart&&blinkProgress>=1)blinkStart=0;
   if(mouth){
    const openness=Math.max(.05,Math.min(1,(rms*5.8)+(mid/255*.2)));
    const rounded=low>mid*1.12;
    const spread=high>mid*1.08;
    mouth.style.setProperty('--mouth-open',String(openness));
    mouth.style.height=(5+openness*13)+'px';
    mouth.style.width=(rounded?13:spread?23:18)+'px';
    mouth.style.borderRadius=rounded?'48%':'4px 4px 50% 50%';
   }
   raf=requestAnimationFrame(tick);
  }
  audio.onplay=()=>{
   if(current!==audio||mySession!==session)return;
   setFace(emotion==='laughing'?'laughing':'talking',emotion);
   if(status)status.textContent=(teacher==='male'?'Male Teacher · Gemini Charon':'Miss Asha · Gemini Gacrux')+' · live audio-synchronised mouth animation';
   tick();
  };
  audio.onended=()=>{
   if(current!==audio||mySession!==session)return;
   if(raf)cancelAnimationFrame(raf);raf=0;current=null;
   if(objectUrl){URL.revokeObjectURL(objectUrl);objectUrl=null}
   resetMouth();setFace('','warm');
   if(status)status.textContent='Teacher is ready. Your turn — speak or type your answer.';
  };
  audio.onerror=()=>{
   if(current!==audio||mySession!==session)return;
   if(raf)cancelAnimationFrame(raf);raf=0;current=null;
   if(objectUrl){URL.revokeObjectURL(objectUrl);objectUrl=null}
   resetMouth();setFace('','warm');
   if(status)status.textContent='Teacher audio could not play. Please tap Start class and try again.';
  };
  await audio.play();
 }
 window.SpeakSparkTeacherMotion={speak,stop,setListening:()=>setFace('listening','curious')};
})();