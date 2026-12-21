/* SpeakSpark procedural 3D classroom teachers.
   Self-contained Three.js avatar rig; falls back to the existing portrait if WebGL/CDN is unavailable. */
(function(){
 'use strict';
 const THREE=window.THREE;
 if(!THREE)return;
 const sceneEl=document.querySelector('.teacher-scene');
 if(!sceneEl)return;
 let renderer,scene,camera,root,faceParts={},teacher='female',emotion='warm',mouth=0,blink=0,raf=0;
 const mat=(color,roughness=.78,metalness=0)=>new THREE.MeshStandardMaterial({color,roughness,metalness});
 const skin=mat('#e7b394'),skinLight=mat('#f0c6a7'),hair=mat('#241a18'),hair2=mat('#35231f'),shirt=mat('#b66d42'),coat=mat('#e8d7c3'),shirtMale=mat('#244c70'),eyeWhite=mat('#fffaf2'),iris=mat('#38251f'),black=mat('#171313'),lip=mat('#934b50'),mouthInside=mat('#38151d'),gold=mat('#c69a4b',.35,.7);
 function mesh(g,m,x,y,z,sx=1,sy=1,sz=1){const o=new THREE.Mesh(g,m);o.position.set(x,y,z);o.scale.set(sx,sy,sz);root.add(o);return o}
 function sphere(m,x,y,z,sx,sy,sz){return mesh(new THREE.SphereGeometry(1,32,24),m,x,y,z,sx,sy,sz)}
 function build(which){
  teacher=which==='male'?'male':'female';root=new THREE.Group();faceParts={};
  const female=teacher==='female';
  const bodyMat=female?shirt:shirtMale;
  sphere(coat,0,-1.42,-.18,1.13,.66,.48);
  sphere(bodyMat,0,-1.32,.02,.94,.65,.48);
  if(female){
   sphere(hair,-.03,.04,-.34,.83,1.15,.48);
   sphere(hair,-.63,-.53,-.28,.25,.83,.31);sphere(hair,.63,-.53,-.28,.25,.83,.31);
   sphere(gold,-.48,-1.02,.35,.055,.055,.055);sphere(gold,.48,-1.02,.35,.055,.055,.055);
  }else{
   sphere(coat,0,-1.25,.24,.78,.15,.08);
   sphere(hair,0,.83,-.02,.78,.42,.72);
   sphere(hair,-.68,.48,-.02,.18,.42,.32);sphere(hair,.68,.48,-.02,.18,.42,.32);
  }
  sphere(skin,0,-.72,.03,.25,.48,.25);
  const head=new THREE.Group();head.position.set(0,.25,.06);root.add(head);faceParts.head=head;
  const headMesh=new THREE.Mesh(new THREE.SphereGeometry(1,48,40),skin);headMesh.scale.set(.72,.91,.62);head.add(headMesh);
  // Hairline and hairstyle
  const cap=new THREE.Mesh(new THREE.SphereGeometry(.745,40,24,0,Math.PI*2,0,Math.PI*.53),hair);cap.position.set(0,.24,-.015);head.add(cap);
  if(female){
   const fringe=new THREE.Mesh(new THREE.SphereGeometry(.72,32,20,0,Math.PI*2,0,Math.PI*.22),hair2);fringe.scale.set(1,.9,1);fringe.position.set(0,.42,.15);head.add(fringe);
   const lockL=new THREE.Mesh(new THREE.SphereGeometry(.18,24,20),hair);lockL.scale.set(.65,2.1,.7);lockL.position.set(-.62,-.26,-.02);head.add(lockL);
   const lockR=lockL.clone();lockR.position.x=.62;head.add(lockR);
  }else{
   const sideL=new THREE.Mesh(new THREE.SphereGeometry(.2,24,20),hair);sideL.scale.set(.8,1.3,.8);sideL.position.set(-.67,.05,.03);head.add(sideL);
   const sideR=sideL.clone();sideR.position.x=.67;head.add(sideR);
  }
  // ears
  for(const sign of [-1,1]){const ear=new THREE.Mesh(new THREE.SphereGeometry(.17,24,20),skinLight);ear.scale.set(.55,1,.5);ear.position.set(sign*.72,-.04,0);head.add(ear)}
  // eyes, eyelids and expressive brows
  for(const sign of [-1,1]){
   const eye=new THREE.Group();eye.position.set(sign*.265,.13,.545);head.add(eye);
   const white=new THREE.Mesh(new THREE.SphereGeometry(.105,24,20),eyeWhite);white.scale.set(1,.72,.45);eye.add(white);
   const pupil=new THREE.Mesh(new THREE.SphereGeometry(.052,20,16),iris);pupil.position.set(0,-.005,.045);eye.add(pupil);
   const glint=new THREE.Mesh(new THREE.SphereGeometry(.018,12,10),eyeWhite);glint.position.set(.018,.023,.085);eye.add(glint);
   faceParts['eye'+sign]=eye;
   const brow=new THREE.Mesh(new THREE.SphereGeometry(.045,20,12),hair2);brow.scale.set(3,.4,.55);brow.rotation.z=sign*.12;brow.position.set(sign*.265,.31,.54);head.add(brow);faceParts['brow'+sign]=brow;
  }
  const nose=new THREE.Mesh(new THREE.SphereGeometry(.105,24,20),skinLight);nose.scale.set(.62,1.2,.7);nose.position.set(0,-.055,.59);head.add(nose);
  const mouthGroup=new THREE.Group();mouthGroup.position.set(0,-.36,.575);head.add(mouthGroup);
  const upper=new THREE.Mesh(new THREE.SphereGeometry(1,24,16),lip);upper.scale.set(.17,.045,.035);mouthGroup.add(upper);
  const inside=new THREE.Mesh(new THREE.SphereGeometry(1,24,16),mouthInside);inside.scale.set(.13,.012,.04);inside.position.z=.018;mouthGroup.add(inside);
  const lower=new THREE.Mesh(new THREE.SphereGeometry(1,24,16),skinLight);lower.scale.set(.14,.025,.025);lower.position.y=-.025;mouthGroup.add(lower);
  faceParts.mouth=mouthGroup;faceParts.upper=upper;faceParts.inside=inside;faceParts.lower=lower;
  // Subtle cheek warmth
  for(const sign of [-1,1]){const cheek=new THREE.Mesh(new THREE.SphereGeometry(.11,20,16),mat(female?'#d98d82':'#c98670'));cheek.scale.set(1,.5,.12);cheek.position.set(sign*.43,-.2,.49);head.add(cheek)}
  return root;
 }
 function init(){
  try{
   scene=new THREE.Scene();camera=new THREE.PerspectiveCamera(34,1,.1,100);camera.position.set(0,.02,6.7);
   renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'});
   renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.6));renderer.setClearColor(0x000000,0);
   renderer.outputColorSpace=THREE.SRGBColorSpace||renderer.outputColorSpace;
   renderer.domElement.className='teacher-3d-canvas';renderer.domElement.setAttribute('aria-label','Animated 3D AI teacher');
   sceneEl.insertBefore(renderer.domElement,sceneEl.firstChild);
   scene.add(new THREE.HemisphereLight(0xffe8d2,0x4b536a,2.1));
   const key=new THREE.DirectionalLight(0xffe1c1,2.2);key.position.set(-3,4,5);scene.add(key);
   const fill=new THREE.DirectionalLight(0xb7d8ff,1.15);fill.position.set(3,1,2);scene.add(fill);
   root=build('female');scene.add(root);sceneEl.classList.add('has-3d-avatar');
   resize();window.addEventListener('resize',resize,{passive:true});
   const loop=()=>{raf=requestAnimationFrame(loop);const t=performance.now()*.001;
    if(root){root.position.y=Math.sin(t*1.15)*.018;root.rotation.y=Math.sin(t*.55)*.035;
     if(faceParts.head){faceParts.head.rotation.y=Math.sin(t*.7)*.035;faceParts.head.rotation.x=Math.sin(t*.9)*.012}
     for(const sign of [-1,1]){const e=faceParts['eye'+sign];if(e)e.scale.y=Math.max(.04,1-blink)}
     if(faceParts.mouth){const openness=Math.max(0,mouth);faceParts.mouth.scale.y=.7+openness*4.5;faceParts.inside.scale.y=.12+openness*3.8;faceParts.lower.position.y=-.025-openness*.035}
     const bL=faceParts['brow-1'],bR=faceParts['brow1'];
     if(bL&&bR){const lift=emotion==='happy'?.035:emotion==='curious'?.075:emotion==='focused'?-.035:0;bL.position.y=.31+lift;bR.position.y=.31+lift}
    }
    renderer.render(scene,camera);
   };loop();
  }catch(err){sceneEl.classList.remove('has-3d-avatar');if(renderer){renderer.dispose();renderer=null}}
 }
 function resize(){if(!renderer||!sceneEl)return;const w=Math.max(1,sceneEl.clientWidth),h=Math.max(1,sceneEl.clientHeight);renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();if(root){const scale=Math.min(1.15,h/285);root.scale.setScalar(scale);root.position.y=-.08}}
 function setTeacher(which){if(!scene)return;const next=which==='male'?'male':'female';if(next===teacher)return;scene.remove(root);root=build(next);scene.add(root);resize()}
 function setMouth(v){mouth=Math.max(0,Math.min(1,Number(v)||0))}
 function setEmotion(v){emotion=['warm','happy','curious','focused','laughing'].includes(v)?v:'warm';if(faceParts.head){faceParts.head.rotation.z=emotion==='curious'?.035:emotion==='laughing'?.015:0}if(faceParts.mouth){faceParts.mouth.scale.x=emotion==='happy'||emotion==='laughing'?1.28:1;faceParts.mouth.position.y=emotion==='happy'||emotion==='laughing'?-0.34:-0.36}}
 function setBlink(v){blink=Math.max(0,Math.min(1,Number(v)||0))}
 window.SpeakSpark3DTeacher={setTeacher,setMouth,setEmotion,setBlink};
 init();
})();
