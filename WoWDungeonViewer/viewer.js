import {buildSunMap, compileProgram, fixtureLights, lightingShader} from "./lighting.js";
const canvas = document.querySelector("#view");
const status = document.querySelector("#status");
const keys = new Set();
let speed = 8, yaw, pitch, position, velocity, looking = false;
function reset() {
  position = [-179.1, 0.2, 94.5];
  velocity = [0, 0, 0];
  yaw = 0.12;
  pitch = 0.04;
  keys.clear();
}
reset();
document.querySelector("#reset").onclick = () => {reset(); canvas.focus();};
const flightKeys = ["KeyW", "KeyA", "KeyS", "KeyD", "ShiftLeft", "Space"];
window.addEventListener("keydown", e => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest("button,summary,input")) return;
  if (e.code === "KeyR") reset();
  if (flightKeys.includes(e.code)) { e.preventDefault(); keys.add(e.code); }
});
window.addEventListener("keyup", e => keys.delete(e.code));
canvas.oncontextmenu = e => e.preventDefault();
function release() {
  looking = false;
  if (document.pointerLockElement === canvas) document.exitPointerLock();
}
canvas.onmousedown = e => {
  canvas.focus();
  if (e.button !== 2) return;
  looking = true;
  // Drag still works inside the window when the browser declines pointer lock.
  canvas.requestPointerLock?.()?.catch(() => {});
};
document.onpointerlockchange = () => {
  if (!document.pointerLockElement) looking = false;
  else if (!looking) release();
};
window.addEventListener("mouseup", e => {if (e.button === 2) release();});
window.addEventListener("blur", () => {release(); keys.clear(); velocity.fill(0);});
window.addEventListener("mousemove", e => {
  if (!looking) return;
  yaw += e.movementX * 0.002;
  pitch = Math.max(-1.56, Math.min(1.56, pitch - e.movementY * 0.002));
});
canvas.addEventListener("wheel", e => {
  e.preventDefault();
  speed = Math.min(160, Math.max(0.5, speed * 1.2 ** -Math.sign(e.deltaY)));
  document.querySelector("#speed").textContent = Number(speed.toFixed(1));
}, {passive:false});

function camera(dt) {
  const c = Math.cos(yaw), s = Math.sin(yaw), h = Math.cos(pitch), v = Math.sin(pitch);
  const forward = [s*h, v, -c*h], right = [c, 0, s], up = [-s*v, h, c*v];
  const target = forward.map((n,i) => n*(keys.has("KeyW")-keys.has("KeyS")) +
    right[i]*(keys.has("KeyD")-keys.has("KeyA")) + (i===1 ? keys.has("Space")-keys.has("ShiftLeft") : 0));
  const length = Math.hypot(...target);
  const blend = -Math.expm1(-18 * dt);
  for (let i=0; i<3; i++) {
    const desired = length ? target[i]*speed/length : 0;
    // Integrate exponential easing exactly, including on key release.
    position[i] += desired*dt + (velocity[i]-desired)*blend/18;
    velocity[i] += (desired-velocity[i])*blend;
  }
  return [...right,...up,...forward];
}

const vertex = `#version 300 es
layout(location=0) in vec3 pos;
layout(location=1) in vec3 normal;
layout(location=2) in vec2 uv;
layout(location=3) in vec4 placement;
layout(location=4) in vec4 rot;
uniform vec3 eye;
uniform mat3 axes;
uniform vec2 lens;
out vec2 texCoord;
out vec3 surface, world;
vec3 rotateVector(vec3 p){return p+2.0*cross(rot.xyz,cross(rot.xyz,p)+rot.w*p);}
void main(){
  world=rotateVector(pos)*placement.w+placement.xyz;
  vec3 view=transpose(axes)*(world-eye);
  gl_Position=vec4(view.xy*lens,1.0001*view.z-0.100005,view.z);
  surface=rotateVector(normal);
  texCoord=uv;
}`;
const fragment = `#version 300 es
precision highp float;
in vec2 texCoord;
in vec3 surface, world;
${lightingShader}
uniform sampler2D diffuse;
uniform int mode, layerCount;
uniform sampler2D maskMap, layer1, layer2, layer3;
uniform vec4 scales;
out vec4 color;
void main(){
  vec4 tex=texture(diffuse,texCoord);
  if(layerCount>0){
    vec3 weights=texture(maskMap,texCoord).rgb;
    tex=texture(diffuse,texCoord*scales.x);
    if(layerCount>1) tex=mix(tex,texture(layer1,texCoord*scales.y),weights.r);
    if(layerCount>2) tex=mix(tex,texture(layer2,texCoord*scales.z),weights.g);
    if(layerCount>3) tex=mix(tex,texture(layer3,texCoord*scales.w),weights.b);
  }
  if(mode==1 && tex.a<0.5) discard;
  vec3 lit = tex.rgb * illuminate(world,normalize(surface));
  if(mode>=2) lit=max(lit,tex.rgb*.82);
  color=vec4(lit+airLight(world),mode<2?1.0:tex.a);
}`;
async function fetchAsset(name) {
  const response = await fetch("./assets/"+name);
  if (!response.ok) throw Error(name+" ("+response.status+")");
  return response;
}
async function main(){
  const gl = canvas.getContext("webgl2",{alpha:false,antialias:true});
  if (!gl) throw Error("WebGL 2 is unavailable. Enable browser graphics acceleration.");
  const program=compileProgram(gl,vertex,fragment);
  gl.useProgram(program);
  const uniform = Object.fromEntries(["eye","axes","lens","mode","scales","layerCount","atmosphere"].map(k=>[k,gl.getUniformLocation(program,k)]));
  for (const [i,name] of ["diffuse","layer1","layer2","layer3","maskMap","sunDepth","wallDepth"].entries())
    gl.uniform1i(gl.getUniformLocation(program,name),i);
  const [draws,bytes,catalog,wallDepth] = await Promise.all([fetchAsset("scene.json").then(r=>r.json()),fetchAsset("geometry.bin").then(r=>r.arrayBuffer()),
    fetchAsset("lights.json").then(r=>r.json()),fetchAsset("light-depth.bin").then(r=>r.arrayBuffer())]);
  const upload = target => {
    const buffer=gl.createBuffer();
    gl.bindBuffer(target,buffer);
    gl.bufferData(target,bytes,gl.STATIC_DRAW);
    return buffer;
  };
  const vertices=upload(gl.ARRAY_BUFFER), indices=upload(gl.ELEMENT_ARRAY_BUFFER);
  const textures = new Map();
  const names = [...new Set(draws.flatMap(d=>d.layers?[...d.layers,d.mask]:[d.texture]))];
  let loaded=0;
  async function loadTextures(){
    while(names.length){
      const name=names.pop(), image=new Image();
      image.src="./assets/"+name;
      await image.decode();
      const tex=gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D,tex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
      textures.set(name,tex);
      status.textContent="Loading textures · "+(++loaded)+" / "+texturesTotal;
    }
  }
  const texturesTotal=names.length;
  await Promise.all(Array.from({length:8},loadTextures));
  draws.sort((a,b)=>a.blend-b.blend);
  for(const d of draws){
    d.vao=gl.createVertexArray();
    gl.bindVertexArray(d.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,vertices);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,indices);
    for(const [i,size,offset] of [[0,3,d.vertices],[1,3,d.vertices+12],[2,2,d.vertices+24],[3,4,d.instances],[4,4,d.instances+16]]){
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i,size,gl.FLOAT,false,32,offset);
      gl.vertexAttribDivisor(i,i>=3?1:0);
    }
  }
  buildSunMap(gl,draws,textures);
  gl.useProgram(program);
  const lights=fixtureLights(gl,program,catalog,wallDepth);
  const atmosphere=document.querySelector("#atmosphere"), flicker=document.querySelector("#flicker");
  gl.enable(gl.DEPTH_TEST);
  gl.clearColor(0.17,0.19,0.23,1);
  status.hidden=true;
  let previous=performance.now();
  let lastView = null;
  function frame(now){
    const axes=camera(Math.min(0.1,(now-previous)/1000));
    previous=now;
    const ratio=Math.min(devicePixelRatio,2);
    const width=Math.round(canvas.clientWidth*ratio),height=Math.round(canvas.clientHeight*ratio);
    requestAnimationFrame(frame);
    const view = [...position,yaw,pitch,width,height,+atmosphere.checked,+flicker.checked,flicker.checked?Math.floor(now/80):0];
    if(lastView && view.every((value,i)=>Math.abs(value-lastView[i])<1e-7)) return;
    lastView = view;
    if(canvas.width!==width || canvas.height!==height){canvas.width=width;canvas.height=height;}
    gl.viewport(0,0,width,height);
    gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    lights.update(position,now/1000,flicker.checked);
    gl.uniform1i(uniform.atmosphere,atmosphere.checked);
    gl.uniform3fv(uniform.eye,position);
    gl.uniformMatrix3fv(uniform.axes,false,axes);
    gl.uniform2f(uniform.lens,1.43*height/width,1.43);
    for(const d of draws){
      if(d.blend>=2){
        gl.enable(gl.BLEND);
        gl.depthMask(false);
        if(d.blend===3 || d.blend===4) gl.blendFunc(d.blend===3?gl.ONE:gl.SRC_ALPHA,gl.ONE);
        else if(d.blend===5) gl.blendFunc(gl.DST_COLOR,gl.ZERO);
        else if(d.blend===6) gl.blendFunc(gl.DST_COLOR,gl.SRC_COLOR);
        else gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
      }else gl.disable(gl.BLEND);
      gl.uniform1i(uniform.layerCount,d.layers?.length || 0);
      if(d.layers){
        gl.uniform4fv(uniform.scales,[...d.scales,1,1,1].slice(0,4));
        for(let i=1;i<d.layers.length;i++){
          gl.activeTexture(gl.TEXTURE0+i);
          gl.bindTexture(gl.TEXTURE_2D,textures.get(d.layers[i]));
        }
        gl.activeTexture(gl.TEXTURE4);
        gl.bindTexture(gl.TEXTURE_2D,textures.get(d.mask));
        gl.activeTexture(gl.TEXTURE0);
      }
      gl.uniform1i(uniform.mode,d.blend);
      gl.bindTexture(gl.TEXTURE_2D,textures.get(d.texture));
      gl.bindVertexArray(d.vao);
      gl.drawElementsInstanced(gl.TRIANGLES,d.elements,gl.UNSIGNED_INT,d.indices,d.count);
    }
    lights.halos(position,axes,[1.43*height/width,1.43]);
  }
  requestAnimationFrame(frame);
}
main().catch(error=>{status.hidden=false;status.textContent="Could not load the keep. "+error.message;console.error(error);});
