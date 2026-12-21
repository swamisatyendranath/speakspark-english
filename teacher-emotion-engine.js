/* SpeakSpark shared audio-reactive teacher lip-sync + emotional teaching engine.
   One engine serves both Gemini teacher voices; no device-voice fallback. */
(function(){
 'use strict';
 let current=null,ctx=null,raf=0,objectUrl=null,session=0,nextBlink=0,blinkStart=0;
 const byId=id=>document.getElementById(id);
 const scene=()=>document.querySelector('.teacher-scene');
 const emotions=['warm','happy','curious','focused','laughing'];
 function emotionFor(text){
  const t=String(text||'').toLowerCase();
  if(/haha|ha ha|that was funny|😂|😄|😆|that's hilarious|हाहा|मज़ेदार|मजेदार/.test(t))return 'laughing';
  if(/excellent|well done|wonderful|brilliant|you got it|very good|proud of you|fantastic|great job|perfect|शाबाश|बहुत अच्छा|बढ़िया|सही जवाब/.test(t))return 'happy';
  if(/\?|what if|why do you think|can you guess|which one|how would you|tell me|क्यों|क्या आपको लगता|बताइए|सोचिए/.test(t))return 'curious';
  if(/remember|important|careful|mistake|incorrect|not quite|pay attention|notice|ध्यान दीजिए|याद रखिए|गलती|महत्वपूर्ण/.test(t))return 'focused';
  return 'warm';
 }
 function expressionTimeline(text){
  const parts=String(text||'').match(/[^.!?।]+[.!?।]?/g)||[String(text||'')];
  const clean=parts.map(x=>x.trim()).filter(Boolean);
  const weights=clean.map(x=>Math.max(1,x.split(/\s+/).length));
  const total=weights.reduce((a,b)=>a+b,0)||1;
  let at=0;
  return clean.map((phrase,i)=>{const start=at;at+=weights[i]/total;return {start,end:at,emotion:emotionFor(phrase)}});
 }
 function setFace(state,emotion){
  const el=scene();if(!el)return;
  try{window.SpeakSpark3DTeacher?.setEmotion(emotion||'warm');window.SpeakSpark3DTeacher?.setState(state)}catch(e){}
  emotions.forEach(x=>el.classList.toggle('emotion-'+x,x===(emotion||'warm')));
  el.classList.toggle('speaking',state==='talking'||state==='laughing');
  el.classList.toggle('laughing',state==='laughing');
  el.classList.toggle('thinking',state==='thinking');
  el.classList.toggle('listening',state==='listening');
  el.classList.toggle('teacher-idle',state!=='talking'&&state!=='laughing');
  const label=byId('teacherAvatarState');
  if(label)label.textContent=state==='talking'?(emotion==='curious'?'ASKING A QUESTION':emotion==='focused'?'EXPLAINING CAREFULLY':emotion==='happy'?'ENCOURAGING YOU':'TEACHER IS EXPLAINING'):state==='listening'?'LISTENING TO YOU':state==='thinking'?'THINKING OF AN EXPLANATION':state==='laughing'?'SHARING A LAUGH':state==='happy'?'ENCOURAGING YOU':state==='curious'?'ASKING A QUESTION':'READY TO TEACH';
 }
 function resetMouth(){
  const m=byId('teacherMouthSync');if(m){m.style.setProperty('--mouth-open','.06');m.style.width='18px';m.style.height='5px';m.style.borderRadius='50%'}
  ['teacherEyeLeft','teacherEyeRight'].forEach(id=>{const e=byId(id);if(e){e.style.opacity='0';e.style.transform='translate(-50%,-50%) scaleY(0)'}});
  ['teacherBrowLeft','teacherBrowRight'].forEach(id=>{const e=byId(id);if(e)e.style.transform='translate(-50%,-50%) rotate(0deg)'});
 }
 function stop(){
  session++;
  try{window.SpeakSpark3DTeacher?.setMouth(0);window.SpeakSpark3DTeacher?.setBlink(0)}catch(e){}
  if(raf)cancelAnimationFrame(raf);raf=0;
  if(current){const a=current;current=null;a.pause();a.onended=a.onerror=null;a.removeAttribute('src');a.load()}
  if(objectUrl){URL.revokeObjectURL(objectUrl);objectUrl=null}
  resetMouth();setFace('','warm');
 }
 async function speak(text,opts){
  stop();const mySession=session;
  const teacher=opts&&opts.teacher==='male'?'male':'female';
  try{window.SpeakSpark3DTeacher?.setTeacher(teacher)}catch(e){}
  const voice=teacher==='male'?'Charon':'Gacrux';
  const timeline=expressionTimeline(text),status=byId('classStatus');
  setFace('thinking',emotionFor(text));
  if(status)status.textContent=(teacher==='male'?'Male Teacher':'Miss Asha')+' is preparing Gemini '+voice+' voice…';
  const response=await fetch('/api/tts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
   text:String(text||'').slice(0,3500),voice,
   style:teacher==='male'
    ? 'Expressive, warm, confident Indian male English teacher. Sound like a real teacher teaching a student: varied pitch, clear emphasis on important words, natural pauses, friendly curiosity in questions, encouraging warmth, genuine light laughter only when appropriate. Natural bilingual Hindi-English delivery.'
    : 'Expressive, warm, friendly professional female English teacher in her early twenties. Sound like a real teacher teaching a student: smiling voice, varied pitch, clear emphasis, natural pauses, curious questions, encouraging warmth, genuine light laughter only when appropriate. Natural bilingual Hindi-English delivery.'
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
  nextBlink=performance.now()+2100+Math.random()*1900;blinkStart=0;
  let activeEmotion='';
  function tick(){
   if(current!==audio||mySession!==session)return;
   let rms=0,low=0,mid=0,high=0;
   if(analyser&&timeData&&freqData){
    analyser.getByteTimeDomainData(timeData);let sum=0;
    for(let i=0;i<timeData.length;i++){const v=(timeData[i]-128)/128;sum+=v*v}
    rms=Math.sqrt(sum/timeData.length);analyser.getByteFrequencyData(freqData);
    const band=(a,b)=>{let z=0,n=0;for(let i=a;i<Math.min(b,freqData.length);i++){z+=freqData[i];n++}return n?z/n:0};
    low=band(1,5);mid=band(5,22);high=band(22,75);
   }else{
    /* Browser/device fallback: keep speech-shaped mouth motion when Web Audio analysis is unavailable. */
    const t=audio.currentTime;
    const syllable=(Math.sin(t*17.3)+Math.sin(t*11.1+0.8)+Math.sin(t*23.7+1.4))/3;
    rms=audio.paused?0:0.075+Math.max(0,syllable)*0.16;
    low=syllable<-.15?170:65;mid=105+Math.max(0,syllable)*90;high=syllable>.45?155:55;
   }
   const now=performance.now();
   if(now>=nextBlink&&!blinkStart){blinkStart=now;nextBlink=now+2600+Math.random()*2600}
   const blinkProgress=blinkStart?Math.min(1,(now-blinkStart)/155):0;
   const blinkAmount=blinkStart?Math.sin(blinkProgress*Math.PI):0;
   try{window.SpeakSpark3DTeacher?.setBlink(blinkAmount)}catch(e){}
   ['teacherEyeLeft','teacherEyeRight'].forEach(id=>{const eye=byId(id);if(eye){eye.style.opacity=String(blinkAmount>.05?Math.min(1,blinkAmount*1.4):0);eye.style.transform='translate(-50%,-50%) scaleY('+Math.max(.02,blinkAmount)+')'}});
   if(blinkStart&&blinkProgress>=1)blinkStart=0;
   const duration=audio.duration||0,progress=duration>0?audio.currentTime/duration:0;
   const phrase=timeline.find(x=>progress>=x.start&&progress<x.end);
   const emotion=phrase?.emotion||'warm';
   if(emotion!==activeEmotion){activeEmotion=emotion;setFace(emotion==='laughing'?'laughing':'talking',emotion)}
   const brows={happy:[-7,-7],curious:[-13,9],focused:[7,7],laughing:[-9,-9],warm:[-2,-2]}[emotion]||[0,0];
   [['teacherBrowLeft',brows[0]],['teacherBrowRight',brows[1]]].forEach(([id,deg])=>{const b=byId(id);if(b)b.style.transform='translate(-50%,-50%) rotate('+deg+'deg)'});
   if(mouth){
    const openness=Math.max(.045,Math.min(1,(rms*5.8)+(mid/255*.2)));
    try{window.SpeakSpark3DTeacher?.setMouth(openness)}catch(e){}
    const rounded=low>mid*1.12,spread=high>mid*1.08;
    mouth.style.setProperty('--mouth-open',String(openness));
    mouth.style.height=(4+openness*13)+'px';
    mouth.style.width=(rounded?13:spread?22:18)+'px';
    mouth.style.borderRadius=rounded?'48%':'4px 4px 50% 50%';
   }
   raf=requestAnimationFrame(tick);
  }
  audio.onplay=()=>{
   if(current!==audio||mySession!==session)return;
   setFace('talking',timeline[0]?.emotion||'warm');
   if(status)status.textContent=(teacher==='male'?'Male Teacher · Gemini Charon':'Miss Asha · Gemini Gacrux')+' · expressive teaching mode active';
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
 window.SpeakSparkTeacherMotion={speak,stop,setState:(state)=>setFace(state,state==='listening'?'curious':state==='thinking'?'focused':'warm'),setListening:()=>setFace('listening','curious')};
})();