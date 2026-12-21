/* SpeakSpark photorealistic rigged classroom teachers.
   Character meshes, textures, ARKit blendshapes and motion clips are from Microsoft Rocketbox
   Avatar Library, via Avatar Studio (MIT). See THIRD_PARTY_AVATAR_NOTICES.md.
*/
const THREE_URL='three';
const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js');
const THREE=await import(THREE_URL);
const sceneEl=document.querySelector('.teacher-scene');
if(!sceneEl)throw new Error('SpeakSpark classroom scene not found');

const MODELS={
 female:'https://raw.githubusercontent.com/memoriesrohit/avatar-studio/main/models/priya_casual.glb',
 male:'https://raw.githubusercontent.com/memoriesrohit/avatar-studio/main/models/arjun_smart.glb'
};
let renderer,scene,camera,mixer,root,clock,activeAction=null,teacher='female',emotion='warm',mouth=0,externalBlink=0,blink=0,nextBlink=2.2,blinkAt=0;
let morphMeshes=[],morphTargets={},modelCache=new Map(),loadToken=0;
const current={},target={};
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,Number(v)||0));
const findAction=(names)=>{if(!mixer||!root?.userData.clips)return null;for(const n of names){const key=root.userData.clips.find(k=>k.toLowerCase()===n.toLowerCase())||root.userData.clips.find(k=>k.toLowerCase().includes(n.toLowerCase()));if(key)return mixer.clipAction(root.userData.animations.find(a=>a.name===key));}return null};
function play(names){
 const next=findAction(names);if(!next||next===activeAction)return;
 next.reset().setEffectiveWeight(1).play();
 if(activeAction)next.crossFadeFrom(activeAction,.45,false);
 activeAction=next;
}
function addMorph(name,value){target[name]=Math.max(target[name]||0,clamp(value))}
function faceTargets(){
 Object.keys(target).forEach(k=>delete target[k]);
 if(emotion==='happy'){
  addMorph('mouthSmileLeft',.62);addMorph('mouthSmileRight',.62);addMorph('cheekSquintLeft',.2);addMorph('cheekSquintRight',.2);
 }else if(emotion==='curious'){
  addMorph('browInnerUp',.48);addMorph('browOuterUpLeft',.34);addMorph('browOuterUpRight',.34);addMorph('eyeWideLeft',.2);addMorph('eyeWideRight',.2);
 }else if(emotion==='focused'){
  addMorph('browDownLeft',.28);addMorph('browDownRight',.28);addMorph('eyeSquintLeft',.12);addMorph('eyeSquintRight',.12);
 }else if(emotion==='laughing'){
  addMorph('mouthSmileLeft',.92);addMorph('mouthSmileRight',.92);addMorph('jawOpen',.42);addMorph('cheekSquintLeft',.48);addMorph('cheekSquintRight',.48);addMorph('eyeSquintLeft',.32);addMorph('eyeSquintRight',.32);
 }else{
  addMorph('mouthSmileLeft',.12);addMorph('mouthSmileRight',.12);
 }
}
function applyFace(dt,t){
 const k=1-Math.exp(-dt*13);
 if(t>nextBlink&&!blinkAt){blinkAt=t;nextBlink=t+2.3+Math.random()*3.5}
 const pulse=blinkAt?Math.sin(Math.min(1,(t-blinkAt)/.16)*Math.PI):0;
 if(blinkAt&&t-blinkAt>=.16)blinkAt=0;
 const eyeBlink=Math.max(pulse,externalBlink);
 const values={...target,jawOpen:Math.max(target.jawOpen||0,mouth*.78),eyeBlinkLeft:eyeBlink,eyeBlinkRight:eyeBlink};
 for(const [name,val] of Object.entries(values)){
  current[name]=(current[name]||0)+(val-(current[name]||0))*k;
  for(const mesh of morphMeshes){const idx=mesh.morphTargetDictionary?.[name];if(idx!==undefined)mesh.morphTargetInfluences[idx]=current[name]}
 }
 // Reset morphs no longer requested smoothly, preventing expressions sticking between phrases.
 for(const name of Object.keys(current)){if(!(name in values)){current[name]+=(0-current[name])*k;for(const mesh of morphMeshes){const idx=mesh.morphTargetDictionary?.[name];if(idx!==undefined)mesh.morphTargetInfluences[idx]=current[name]}}}
}
function init(){
 renderer=new THREE.WebGLRenderer({alpha:false,antialias:true,powerPreference:'low-power'});
 renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.2));
 renderer.setClearColor(0x17243a,1);
 renderer.outputColorSpace=THREE.SRGBColorSpace;
 renderer.toneMapping=THREE.ACESFilmicToneMapping;
 renderer.toneMappingExposure=1.05;
 renderer.domElement.className='teacher-3d-canvas';
 const avatarStyle=document.createElement('style');avatarStyle.textContent='.teacher-scene.has-rigged-human-avatar .teacher-photo,.teacher-scene.has-rigged-human-avatar .teacher-figure,.teacher-scene.has-rigged-human-avatar .teacher-mouth-sync,.teacher-scene.has-rigged-human-avatar .teacher-eyelid,.teacher-scene.has-rigged-human-avatar .teacher-brow-sync{display:none!important}.teacher-scene .teacher-3d-canvas{display:block!important;position:absolute!important;inset:0!important;width:100%!important;height:100%!important;z-index:1!important;background:#17243a}.teacher-model-error{position:absolute;z-index:7;top:50%;left:12px;right:12px;transform:translateY(-50%);padding:12px;background:#7f1d1d;color:white;border-radius:10px;text-align:center;font-size:13px}';document.head.appendChild(avatarStyle);
 sceneEl.querySelector('.teacher-3d-canvas')?.remove();
 sceneEl.insertBefore(renderer.domElement,sceneEl.firstChild);
 scene=new THREE.Scene();
 camera=new THREE.PerspectiveCamera(28,1,.08,30);
 camera.position.set(0,1.42,2.55);
 scene.add(new THREE.HemisphereLight(0xffe9dc,0x35415a,2.0));
 const key=new THREE.DirectionalLight(0xffe5d0,2.3);key.position.set(-2.5,4,4);scene.add(key);
 const fill=new THREE.DirectionalLight(0xb8d6ff,1.0);fill.position.set(3,1.5,2);scene.add(fill);
 const rim=new THREE.DirectionalLight(0xffc99b,1.4);rim.position.set(-1,3,-3);scene.add(rim);
 clock=new THREE.Clock();
 const resize=()=>{const w=Math.max(1,sceneEl.clientWidth),h=Math.max(1,sceneEl.clientHeight);renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix()};
 new ResizeObserver(resize).observe(sceneEl);window.addEventListener('resize',resize,{passive:true});resize();
 renderer.setAnimationLoop(()=>{
  const dt=Math.min(clock.getDelta(),.05),t=clock.elapsedTime;
  mixer?.update(dt);applyFace(dt,t);
  if(root&&!sceneEl.classList.contains('speaking')){const head=root.getObjectByName('mixamorigHead');if(head){head.rotation.y+= (Math.sin(t*.55)*.025-head.rotation.y)*Math.min(1,dt*1.5)}}
  renderer.render(scene,camera);
 });
}
async function loadTeacher(which){
 const next=which==='male'?'male':'female';teacher=next;
 if(!renderer)init();
 const token=++loadToken;
 sceneEl.classList.add('loading-3d');
 try{
  let gltf=modelCache.get(next);
  if(!gltf){gltf=await new GLTFLoader().loadAsync(MODELS[next]);modelCache.set(next,gltf)}
  if(token!==loadToken)return;
  if(root)scene.remove(root);
  root=gltf.scene;root.userData.clips=gltf.animations.map(a=>a.name);root.userData.animations=gltf.animations;
  root.scale.setScalar(1);
  root.position.set(0,0,0);
  morphMeshes=[];
  root.traverse(o=>{if(o.isMesh){o.frustumCulled=false;o.castShadow=true;o.receiveShadow=true;if(o.morphTargetDictionary)morphMeshes.push(o)}});
  mixer=new THREE.AnimationMixer(root);scene.add(root);
  // Match the upstream Avatar Studio portrait-stage framing. The previous
  // bounding-box-derived camera aimed at the head and cropped the model to shoes.
  camera.position.set(0.9,1.25,4.4);
  camera.lookAt(0,0.92,0);
  camera.fov=30;
  camera.updateProjectionMatrix();
  nextBlink=clock.elapsedTime+1.8;Object.keys(current).forEach(k=>delete current[k]);faceTargets();
  play(['Idle','Stand','Standing']);
  sceneEl.classList.add('has-rigged-human-avatar');
  sceneEl.classList.toggle('male',next==='male');
  const plate=sceneEl.querySelector('.teacher-nameplate');if(plate)plate.innerHTML=next==='male'?'MALE TEACHER <span>· SpeakSpark</span>':'MISS ASHA <span>· Your English Teacher</span>';
  sceneEl.classList.remove('loading-3d');
  if(state)state.textContent='READY TO TALK';
  window.dispatchEvent(new CustomEvent('speakspark-avatar-ready',{detail:{teacher:next,clips:gltf.animations.map(a=>a.name),morphMeshes:morphMeshes.length}}));
 }catch(err){
  sceneEl.classList.remove('loading-3d','has-rigged-human-avatar');
  sceneEl.dataset.avatarError=String(err?.message||err||'Could not load 3D teacher model');
  const state=sceneEl.querySelector('#teacherAvatarState');if(state)state.textContent='3D MODEL UNAVAILABLE';
  const warning=document.createElement('div');warning.className='teacher-model-error';warning.textContent='Teacher model could not load. Please refresh.';sceneEl.appendChild(warning);
  console.error('SpeakSpark realistic avatar load failed',err);
 }
}
function setTeacher(which){const next=which==='male'?'male':'female';if(next!==teacher||!root)loadTeacher(next)}
function setMouth(v){mouth=clamp(v)}
function setEmotion(v){
 emotion=['warm','happy','curious','focused','laughing'].includes(v)?v:'warm';faceTargets();
 if(emotion==='laughing')play(['Laugh','Happy','Talk']);else if(sceneEl.classList.contains('speaking'))play(['Talk','Confident','Idle']);
}
function setBlink(v){externalBlink=clamp(v)}
function setState(state){
 if(state==='talking')play(['Talk','Confident','Idle']);
 else if(state==='laughing')play(['Laugh','Happy','Talk']);
 else if(state==='thinking')play(['Think','Idle']);
 else play(['Idle','Stand','Standing']);
}
window.SpeakSpark3DTeacher={setTeacher,setMouth,setEmotion,setBlink,setState};
init();loadTeacher('female');
