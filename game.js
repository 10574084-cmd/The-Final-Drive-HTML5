(() => {
'use strict';

const $ = id => document.getElementById(id);
const canvas = $('view');
const gl = canvas.getContext('webgl', {alpha:false, antialias:true, powerPreference:'high-performance'});
const ui = {
  menu:$('menu'), game:$('game'), play:$('play'), selected:$('selectedName'),
  speed:$('speed'), distance:$('distance'), modeLabel:$('modeLabel'),
  message:$('message'), pause:$('pause'), fullscreen:$('fullscreen'), exit:$('exit'),
  paused:$('paused'), resume:$('resume'), pauseMenu:$('pauseMenu')
};

if (!gl) {
  ui.message.textContent = 'WEBGL IS NOT AVAILABLE IN THIS BROWSER.';
  ui.play.disabled = true;
  ui.play.textContent = 'WebGL unavailable';
  return;
}

const VERTEX = `
attribute vec3 aPosition;
attribute vec3 aColor;
uniform mat4 uViewProjection;
varying vec3 vColor;
varying float vDepth;
void main(){
  vec4 p = uViewProjection * vec4(aPosition, 1.0);
  gl_Position = p;
  vColor = aColor;
  vDepth = p.w;
}`;
const FRAGMENT = `
precision mediump float;
varying vec3 vColor;
varying float vDepth;
uniform vec3 uFog;
uniform float uFogNear;
uniform float uFogFar;
void main(){
  float fog = clamp((vDepth-uFogNear)/(uFogFar-uFogNear),0.0,1.0);
  fog = fog*fog*(3.0-2.0*fog);
  gl_FragColor = vec4(mix(vColor,uFog,fog),1.0);
}`;

function shader(type, source) {
  const s = gl.createShader(type);
  gl.shaderSource(s, source); gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
  return s;
}
function createProgram() {
  const p = gl.createProgram();
  gl.attachShader(p, shader(gl.VERTEX_SHADER, VERTEX));
  gl.attachShader(p, shader(gl.FRAGMENT_SHADER, FRAGMENT));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  return p;
}

let program;
try { program = createProgram(); }
catch (e) { console.error(e); ui.play.disabled = true; ui.play.textContent = 'Renderer error'; return; }

gl.useProgram(program);
const aPosition = gl.getAttribLocation(program, 'aPosition');
const aColor = gl.getAttribLocation(program, 'aColor');
const uVP = gl.getUniformLocation(program, 'uViewProjection');
const uFog = gl.getUniformLocation(program, 'uFog');
const uFogNear = gl.getUniformLocation(program, 'uFogNear');
const uFogFar = gl.getUniformLocation(program, 'uFogFar');
const buffer = gl.createBuffer();

const COLORS = {
  grass:[0.23,0.34,0.19], grassLight:[0.34,0.44,0.24], dirt:[0.48,0.39,0.25],
  road:[0.22,0.23,0.21], roadLite:[0.29,0.29,0.26], line:[0.82,0.76,0.56],
  edge:[0.72,0.68,0.53], mountain1:[0.31,0.39,0.27], mountain2:[0.40,0.46,0.31],
  trunk:[0.30,0.20,0.12], leaf:[0.24,0.38,0.19], rock:[0.43,0.43,0.37],
  jeep:[0.68,0.57,0.27], jeepDark:[0.36,0.34,0.20], glass:[0.36,0.54,0.56],
  tire:[0.075,0.085,0.075], metal:[0.62,0.63,0.52], black:[0.07,0.075,0.07],
  ramp:[0.55,0.39,0.21], rampTop:[0.72,0.56,0.31]
};
const clamp = (v,a,b) => Math.max(a,Math.min(b,v));
const mix = (a,b,t) => a+(b-a)*t;
const hash = n => { const x=Math.sin(n*127.1+311.7)*43758.5453; return x-Math.floor(x); };
const curve = z => Math.sin(z*0.011)*12 + Math.sin(z*0.0037)*22 + Math.sin(z*0.026)*3;

function pushTri(out,a,b,c,color){
  for (const v of [a,b,c]) out.push(v[0],v[1],v[2],color[0],color[1],color[2]);
}
function pushQuad(out,a,b,c,d,color){pushTri(out,a,b,c,color);pushTri(out,a,c,d,color);}
function box(out,x,y,z,w,h,d,color,shade=0.86){
  const x0=x-w/2,x1=x+w/2,y0=y-h/2,y1=y+h/2,z0=z-d/2,z1=z+d/2;
  const c=color, dark=c.map(v=>v*shade), light=c.map(v=>Math.min(1,v*1.12));
  pushQuad(out,[x0,y0,z0],[x1,y0,z0],[x1,y1,z0],[x0,y1,z0],dark);
  pushQuad(out,[x1,y0,z1],[x0,y0,z1],[x0,y1,z1],[x1,y1,z1],dark);
  pushQuad(out,[x0,y0,z1],[x0,y0,z0],[x0,y1,z0],[x0,y1,z1],c);
  pushQuad(out,[x1,y0,z0],[x1,y0,z1],[x1,y1,z1],[x1,y1,z0],light);
  pushQuad(out,[x0,y1,z0],[x1,y1,z0],[x1,y1,z1],[x0,y1,z1],light);
  pushQuad(out,[x0,y0,z1],[x1,y0,z1],[x1,y0,z0],[x0,y0,z0],dark);
}
function pyramid(out,x,y,z,w,h,d,color){
  const a=[x-w/2,y,z-d/2],b=[x+w/2,y,z-d/2],c=[x+w/2,y,z+d/2],e=[x-w/2,y,z+d/2],top=[x,y+h,z];
  pushQuad(out,a,b,c,e,color.map(v=>v*.8));
  pushTri(out,a,b,top,color);
  pushTri(out,b,c,top,color.map(v=>Math.min(1,v*1.12)));
  pushTri(out,c,e,top,color.map(v=>v*.9));
  pushTri(out,e,a,top,color.map(v=>v*.72));
}
function addRoadSegment(out,z1,z2,center1,center2,halfWidth,mode){
  const y=-0.72;
  const left1=center1-halfWidth,left2=center2-halfWidth,right1=center1+halfWidth,right2=center2+halfWidth;
  pushQuad(out,[left1,y,z1],[right1,y,z1],[right2,y,z2],[left2,y,z2],COLORS.road);
  const edgeW=.32;
  pushQuad(out,[left1,y+.025,z1],[left1+edgeW,y+.025,z1],[left2+edgeW,y+.025,z2],[left2,y+.025,z2],COLORS.edge);
  pushQuad(out,[right1-edgeW,y+.025,z1],[right1,y+.025,z1],[right2,y+.025,z2],[right2-edgeW,y+.025,z2],COLORS.edge);
  if (Math.floor((z1+500)/5)%4===0){
    pushQuad(out,[center1-.12,y+.035,z1],[center1+.12,y+.035,z1],[center2+.12,y+.035,z2],[center2-.12,y+.035,z2],COLORS.line);
  }
  const shoulder=1.8;
  pushQuad(out,[left1-shoulder,y+.005,z1],[left1,y+.005,z1],[left2,y+.005,z2],[left2-shoulder,y+.005,z2],COLORS.dirt);
  pushQuad(out,[right1,y+.005,z1],[right1+shoulder,y+.005,z1],[right2+shoulder,y+.005,z2],[right2,y+.005,z2],COLORS.dirt);
}
function addRamp(out,absZ,relZ){
  const x=curve(absZ), y=-.7, len=9, w=5, h=1.2;
  const a=[x-w/2,y,relZ],b=[x+w/2,y,relZ],c=[x+w/2,y,relZ+len],d=[x-w/2,y,relZ+len];
  const e=[x-w/2,y+h,relZ+len],f=[x+w/2,y+h,relZ+len];
  pushQuad(out,a,b,f,e,COLORS.ramp);
  pushQuad(out,e,f,c,d,COLORS.rampTop);
  pushTri(out,a,e,d,COLORS.ramp.map(v=>v*.75));
  pushTri(out,b,c,f,COLORS.ramp.map(v=>v*.9));
}
function createWorld(playerZ, mode){
  const out=[];
  const fog = mode==='classic' ? [0.65,0.72,0.63] : [0.58,0.72,0.76];
  // Ground slab.
  pushQuad(out,[-260,-1.12,playerZ-65],[260,-1.12,playerZ-65],[260,-1.12,playerZ+250],[-260,-1.12,playerZ+250],COLORS.grass);
  // Road and shoulders, generated around the player so the route continues indefinitely.
  for(let rel=-55;rel<220;rel+=5){
    const z1=playerZ+rel,z2=z1+5;
    addRoadSegment(out,z1,z2,curve(z1),curve(z2),8.5,mode);
  }
  // Mountain silhouettes and roadside trees.
  const first=Math.floor((playerZ-70)/23);
  for(let i=first;i<first+14;i++){
    const absZ=i*23+hash(i+3)*13;
    const rel=absZ-playerZ;
    for(const side of [-1,1]){
      const spread=44+hash(i*3+side*7)*57;
      const x=curve(absZ)+side*spread;
      pyramid(out,x,-1.05,absZ,30+hash(i*5+side)*22,12+hash(i*9+side)*25,18+hash(i*8+side)*18,hash(i+side)>0.5?COLORS.mountain1:COLORS.mountain2);
      const treeZ=absZ+8;
      const tx=curve(treeZ)+side*(17+hash(i*4+side)*12);
      box(out,tx,-.15,treeZ,0.8,2.0,0.8,COLORS.trunk);
      pyramid(out,tx,.7,treeZ,4,5,4,COLORS.leaf);
    }
  }
  // Scattered rocks along the shoulders and occasional road hazards.
  const rockFirst=Math.floor((playerZ-40)/82);
  for(let i=rockFirst;i<rockFirst+4;i++){
    const absZ=i*82+37, rel=absZ-playerZ;
    const side=hash(i+77)>.5?1:-1;
    const lateral=side*(2.6+hash(i+22)*1.1);
    const x=curve(absZ)+lateral;
    pyramid(out,x,-.4,absZ,1.8,1.2,2.0,COLORS.rock);
  }
  // A ramp every 150 metres.
  const rampIndex=Math.floor((playerZ-70)/150);
  for(let i=rampIndex-1;i<=rampIndex+2;i++){
    const absZ=70+i*150, rel=absZ-playerZ;
    if(rel>-20&&rel<205) addRamp(out,absZ,rel);
  }
  return {data:new Float32Array(out),fog};
}

function makeVehicle(mode, playerZ, lateral, jumpY, steer){
  const out=[];
  const x=curve(playerZ)+lateral;
  const y=.05+jumpY;
  const z=playerZ;
  const yaw=-steer*.09;
  function transform(lx,ly,lz){
    const rx=lx*Math.cos(yaw)-lz*Math.sin(yaw);
    const rz=lx*Math.sin(yaw)+lz*Math.cos(yaw);
    return [x+rx,y+ly,z+rz];
  }
  function localBox(cx,cy,cz,w,h,d,color,shade=.86){
    const x0=cx-w/2,x1=cx+w/2,y0=cy-h/2,y1=cy+h/2,z0=cz-d/2,z1=cz+d/2;
    const c=color,dark=c.map(v=>v*shade),light=c.map(v=>Math.min(1,v*1.12));
    const q=(a,b,c2,d2,col)=>pushQuad(out,transform(...a),transform(...b),transform(...c2),transform(...d2),col);
    q([x0,y0,z0],[x1,y0,z0],[x1,y1,z0],[x0,y1,z0],dark);
    q([x1,y0,z1],[x0,y0,z1],[x0,y1,z1],[x1,y1,z1],dark);
    q([x0,y0,z1],[x0,y0,z0],[x0,y1,z0],[x0,y1,z1],c);
    q([x1,y0,z0],[x1,y0,z1],[x1,y1,z1],[x1,y1,z0],light);
    q([x0,y1,z0],[x1,y1,z0],[x1,y1,z1],[x0,y1,z1],light);
    q([x0,y0,z1],[x1,y0,z1],[x1,y0,z0],[x0,y0,z0],dark);
  }
  localBox(0,.30,0,2.45,.62,4.1,COLORS.jeep);
  localBox(0,.82,-.32,1.78,.92,2.0,COLORS.jeepDark);
  localBox(0,.86,.72,1.58,.57,.08,COLORS.glass);
  localBox(0,.86,-1.34,1.58,.57,.08,COLORS.glass);
  localBox(-.91,-.33,-1.38,.43,.78,.9,COLORS.tire);
  localBox(.91,-.33,-1.38,.43,.78,.9,COLORS.tire);
  localBox(-.91,-.33,1.38,.43,.78,.9,COLORS.tire);
  localBox(.91,-.33,1.38,.43,.78,.9,COLORS.tire);
  localBox(-.84,.36,2.08,.34,.19,.07,COLORS.line);
  localBox(.84,.36,2.08,.34,.19,.07,COLORS.line);
  localBox(0,.36,-2.11,.72,.38,.22,COLORS.jeepDark);
  localBox(0,.82,-1.55,.55,.55,.25,COLORS.tire);
  return new Float32Array(out);
}

function normalize(v){const l=Math.hypot(...v)||1;return v.map(x=>x/l);}
function sub(a,b){return [a[0]-b[0],a[1]-b[1],a[2]-b[2]];}
function cross(a,b){return [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];}
function dot(a,b){return a[0]*b[0]+a[1]*b[1]+a[2]*b[2];}
function perspective(fovy,aspect,near,far){
  const f=1/Math.tan(fovy/2), nf=1/(near-far);
  return new Float32Array([f/aspect,0,0,0, 0,f,0,0, 0,0,(far+near)*nf,-1, 0,0,2*far*near*nf,0]);
}
function lookAt(eye,center,up){
  const z=normalize(sub(eye,center)), x=normalize(cross(up,z)), y=cross(z,x);
  return new Float32Array([
    x[0],y[0],z[0],0,
    x[1],y[1],z[1],0,
    x[2],y[2],z[2],0,
    -dot(x,eye),-dot(y,eye),-dot(z,eye),1
  ]);
}
function multiply(a,b){
  const o=new Float32Array(16);
  for(let c=0;c<4;c++) for(let r=0;r<4;r++) o[c*4+r]=a[r]*b[c*4]+a[4+r]*b[c*4+1]+a[8+r]*b[c*4+2]+a[12+r]*b[c*4+3];
  return o;
}

const keys=new Set();
let mode='remastered', running=false, paused=false, lastTime=0, raf=0;
let playerZ=0,lateral=0,speed=0,jumpY=0,jumpVelocity=0,steer=0,hitCooldown=0,messageTimer=0;
let distance=0, vehicleBuffer=null, worldBuffer=null, worldCount=0, vehicleCount=0, worldFog=[.58,.72,.76];
const state={fullscreenTried:false};

function resize(){
  const dpr=mode==='classic'?Math.min(1,(window.devicePixelRatio||1)*.62):Math.min(window.devicePixelRatio||1,2);
  const w=Math.max(1,Math.floor(canvas.clientWidth*dpr));
  const h=Math.max(1,Math.floor(canvas.clientHeight*dpr));
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
  gl.viewport(0,0,canvas.width,canvas.height);
}
function upload(data, target){
  gl.bindBuffer(gl.ARRAY_BUFFER,target);
  gl.bufferData(gl.ARRAY_BUFFER,data,gl.DYNAMIC_DRAW);
  return data.length/6;
}
function draw(data,count){
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  gl.bufferData(gl.ARRAY_BUFFER,data,gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(aPosition); gl.vertexAttribPointer(aPosition,3,gl.FLOAT,false,24,0);
  gl.enableVertexAttribArray(aColor); gl.vertexAttribPointer(aColor,3,gl.FLOAT,false,24,12);
  gl.drawArrays(gl.TRIANGLES,0,count);
}
function render(){
  resize();
  const world=createWorld(playerZ,mode);
  worldFog=world.fog;
  const vehicle=makeVehicle(mode,playerZ,lateral,jumpY,steer);
  const eye=[curve(playerZ)+lateral*.56,5.4+jumpY*.38,playerZ-13.8];
  const target=[curve(playerZ+14)+lateral*.18,1.0+jumpY*.22,playerZ+13];
  const view=lookAt(eye,target,[0,1,0]);
  const proj=perspective(Math.PI/3.2,canvas.width/canvas.height,.1,480);
  const vp=multiply(proj,view);
  gl.useProgram(program);
  gl.uniformMatrix4fv(uVP,false,vp);
  gl.uniform3fv(uFog,new Float32Array(worldFog));
  gl.uniform1f(uFogNear,95);
  gl.uniform1f(uFogFar,245);
  gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.CULL_FACE);
  gl.clearColor(worldFog[0],worldFog[1],worldFog[2],1);
  gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  draw(world.data,world.data.length/6);
  draw(vehicle,vehicle.length/6);
}

function setMessage(text,seconds=2){ui.message.textContent=text;messageTimer=seconds;}
function resetGame(){playerZ=0;lateral=0;speed=0;jumpY=0;jumpVelocity=0;steer=0;distance=0;hitCooldown=0;setMessage('WIND IT UP — FIND YOUR LINE.',3);}
function selectedMode(){const card=document.querySelector('.card.selected');return card?card.dataset.mode:'remastered';}
function chooseMode(next){mode=next;document.querySelectorAll('.card').forEach(card=>{const active=card.dataset.mode===next;card.classList.toggle('selected',active);card.setAttribute('aria-pressed',String(active));});ui.selected.textContent=next==='classic'?'Classic HTML5':'Remastered HD';}

async function requestFullscreen(){
  try{
    if(!document.fullscreenElement){
      const target=ui.game;
      if(target.requestFullscreen) await target.requestFullscreen({navigationUI:'hide'});
    }
  }catch(err){
    console.info('Fullscreen request was not allowed:',err);
    setMessage('PRESS THE FULLSCREEN BUTTON TO EXPAND.',3);
  }
}
async function startGame(){
  mode=selectedMode();
  ui.menu.style.display='none';
  ui.game.classList.add('active');
  ui.game.classList.toggle('classic',mode==='classic');
  ui.modeLabel.textContent=mode==='classic'?'CLASSIC HTML5 · RETRO RENDER':'REMASTERED HD · HIGH RES';
  resetGame(); paused=false;ui.paused.classList.remove('show');
  resize();
  // Fullscreen is requested directly from the user's Play button gesture.
  await requestFullscreen();
  running=true;lastTime=performance.now();cancelAnimationFrame(raf);raf=requestAnimationFrame(frame);
}
function stopGame(){running=false;paused=false;cancelAnimationFrame(raf);keys.clear();ui.game.classList.remove('active');ui.menu.style.display='block';ui.paused.classList.remove('show');if(document.fullscreenElement&&document.exitFullscreen)document.exitFullscreen().catch(()=>{});}
function setPaused(value){paused=value;ui.paused.classList.toggle('show',paused);ui.pause.textContent=paused?'▶ RESUME':'Ⅱ PAUSE';if(!paused){lastTime=performance.now();raf=requestAnimationFrame(frame);}}
function frame(now){
  if(!running||paused)return;
  const dt=Math.min(.04,Math.max(0,(now-lastTime)/1000));lastTime=now;
  update(dt);
  render();
  ui.speed.textContent=Math.round(speed);
  ui.distance.textContent=Math.floor(distance);
  if(messageTimer>0){messageTimer-=dt;if(messageTimer<=0)ui.message.textContent='WASD / ARROWS TO DRIVE.';}
  raf=requestAnimationFrame(frame);
}
function update(dt){
  const forward=keys.has('ArrowUp')||keys.has('KeyW');
  const reverse=keys.has('ArrowDown')||keys.has('KeyS');
  const left=keys.has('ArrowLeft')||keys.has('KeyA');
  const right=keys.has('ArrowRight')||keys.has('KeyD');
  const jumping=keys.has('Space');
  const throttle=forward?1:0, brake=reverse?1:0;
  if(throttle)speed+=34*dt;
  else if(brake)speed-=58*dt;
  else speed-=Math.min(speed,5.2*dt);
  speed=clamp(speed,-12,112);
  const direction=(right?1:0)-(left?1:0);
  steer=mix(steer,direction,Math.min(1,dt*7));
  lateral+=steer*dt*(2.5+Math.max(0,speed)*.105);
  lateral=clamp(lateral,-15,15);
  const absZ=playerZ;
  // Trigger a small automatic hop on the course ramps; Space also allows a manual hop.
  const nearestRamp=70+150*Math.round((playerZ-70)/150);
  if(((Math.abs(playerZ-nearestRamp)<1.25&&speed>13&&Math.abs(lateral)<3.6)|| (jumping&&jumpY<=.01))&&jumpY<=.01){jumpVelocity=7.3;setMessage('RAMP! NICE AIR!',1.6);}
  if(jumpY>0||jumpVelocity>0){jumpVelocity-=18*dt;jumpY+=jumpVelocity*dt;if(jumpY<0){jumpY=0;jumpVelocity=0;}}
  // Slow down if the Jeep leaves the road.
  if(Math.abs(lateral)>8.2){speed-=22*dt;if(Math.abs(lateral)>11.5)setMessage('OFF THE ROAD — STEER BACK!',.5);}
  // Small rocks on predictable spots; a hit knocks speed down.
  const rockIndex=Math.round((playerZ-37)/82);
  const rockZ=37+rockIndex*82;
  const rockSide=hash(rockIndex+77)>.5?1:-1;
  const rockLateral=rockSide*(2.6+hash(rockIndex+22)*1.1);
  if(hitCooldown<=0&&Math.abs(playerZ-rockZ)<1.25&&Math.abs(lateral-rockLateral)<1.65&&jumpY<.35){speed=Math.max(4,speed*.55);hitCooldown=1.2;setMessage('BUMP! WATCH THE ROCKS.',1.6);}
  hitCooldown=Math.max(0,hitCooldown-dt);
  speed=clamp(speed,-12,112);
  playerZ+=speed/3.6*dt;
  distance=Math.max(0,playerZ);
}

ui.play.addEventListener('click',startGame);
ui.pause.addEventListener('click',()=>{if(paused)setPaused(false);else setPaused(true);});
ui.resume.addEventListener('click',()=>setPaused(false));
ui.pauseMenu.addEventListener('click',stopGame);
ui.exit.addEventListener('click',stopGame);
ui.fullscreen.addEventListener('click',requestFullscreen);
document.querySelectorAll('.card').forEach(card=>{
  const activate=()=>chooseMode(card.dataset.mode);
  card.addEventListener('click',activate);
  card.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();activate();}});
});
window.addEventListener('keydown',event=>{
  const controls=['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'];
  if(controls.includes(event.code)||controls.includes(event.key))event.preventDefault();
  if(event.code==='Escape'&&running&&document.fullscreenElement){return;}
  if(event.code==='KeyP'&&running){setPaused(!paused);return;}
  if(event.code==='Escape'&&running&&!document.fullscreenElement){stopGame();return;}
  keys.add(event.code);
});
window.addEventListener('keyup',event=>keys.delete(event.code));
window.addEventListener('blur',()=>keys.clear());
document.querySelectorAll('.touch button').forEach(button=>{
  const code=button.dataset.key;
  const down=e=>{e.preventDefault();keys.add(code);};
  const up=e=>{e.preventDefault();keys.delete(code);};
  button.addEventListener('pointerdown',down);
  button.addEventListener('pointerup',up);
  button.addEventListener('pointercancel',up);
  button.addEventListener('pointerleave',up);
});
document.addEventListener('fullscreenchange',()=>{
  if(running&&!document.fullscreenElement)setMessage('FULLSCREEN CLOSED — GAME STILL RUNNING.',2);
  resize();
});
window.addEventListener('resize',resize);

})();
