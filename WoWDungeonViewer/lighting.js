const MAX_LIGHTS = 20;
export const sunSpace = `
const vec3 sun = normalize(vec3(-0.67, 0.82, 0.41));
vec3 sunClip(vec3 world){
  vec3 side = normalize(cross(vec3(0,1,0),sun));
  vec3 offset = world - vec3(-90,25,0);
  return vec3(dot(offset,side)/194., dot(offset,cross(sun,side))/183., -dot(offset,sun)/240.);
}`;

export const lightingShader = `
uniform highp sampler2DShadow sunDepth;
uniform highp sampler2DArray wallDepth;
uniform vec3 eye;
uniform bool atmosphere;
uniform int lightCount;
uniform vec4 lamp[${MAX_LIGHTS}], tint[${MAX_LIGHTS}];
${sunSpace}
float sunlight(vec3 p, float bias){
  vec3 uvz = sunClip(p)*.5+.5;
  if(any(lessThan(uvz,vec3(0))) || any(greaterThan(uvz,vec3(1)))) return 1.;
  return texture(sunDepth,vec3(uvz.xy,uvz.z-bias));
}
float wallVisibility(vec3 direction,float rangeFraction,float layer){
  vec3 n=direction/max(dot(abs(direction),vec3(1)),.0001);
  vec2 uv=n.z>=0. ? n.xy : (1.-abs(n.yx))*mix(vec2(-1),vec2(1),greaterThanEqual(n.xy,vec2(0)));
  float depth=texture(wallDepth,vec3(uv*.5+.5,layer)).r;
  return 1.-smoothstep(depth+.018,depth+.09,rangeFraction);
}
vec3 illuminate(vec3 world, vec3 normal){
  float cosine=max(dot(normal,sun),0.);
  float direct=0.;
  if(cosine>0.){
    float bias=.00028+.0005*(1.-cosine);
    vec3 surfacePoint=world+normal*.06;
    direct=cosine*(sunlight(surfacePoint,bias)+sunlight(surfacePoint+vec3(.15,0,.13),bias)
                    +sunlight(surfacePoint-vec3(.15,0,.13),bias))/3.;
  }
  vec3 light=vec3(.51,.52,.56)+vec3(.69,.63,.49)*direct;
  for(int i=0;i<lightCount;i++){
    vec3 delta=world-lamp[i].xyz;
    float fraction=length(delta)/lamp[i].w;
    if(fraction>=1.) continue;
    float falloff=(1.-fraction)*(1.-fraction);
    float facing=max(0.,dot(normal,-delta/max(length(delta),.001)));
    light+=tint[i].rgb*falloff*(.12+1.8*facing)*wallVisibility(delta,fraction,tint[i].a);
  }
  return light;
}
vec3 airLight(vec3 world){
  if(!atmosphere) return vec3(0);
  vec3 ray=world-eye;
  float dist=min(length(ray),60.);
  vec3 stepVector=normalize(ray)*dist/8.;
  float visibility=0.;
  for(int i=0;i<8;i++) visibility+=sunlight(eye+(float(i)+.5)*stepVector,.00015);
  float forwardGlow=pow(max(0.,dot(normalize(ray),sun)),4.);
  return vec3(1.,.84,.61)*(visibility/8.)*(1.-exp(-.012*dist))*(.075+.21*forwardGlow);
}`;

export function compileProgram(gl,vertex,fragment){
  const program=gl.createProgram();
  for(const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
    const shader=gl.createShader(type);
    gl.shaderSource(shader,source);
    gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program,shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  return program;
}

export function buildSunMap(gl,draws,textures){
  const program=compileProgram(gl,`#version 300 es
    layout(location=0) in vec3 pos;
    layout(location=2) in vec2 uv;
    layout(location=3) in vec4 placement;
    layout(location=4) in vec4 rot;
    out vec2 coord;
    ${sunSpace}
    void main(){
      vec3 world=(pos+2.*cross(rot.xyz,cross(rot.xyz,pos)+rot.w*pos))*placement.w+placement.xyz;
      coord=uv; gl_Position=vec4(sunClip(world),1);
    }`,`#version 300 es
    precision highp float;
    in vec2 coord;
    uniform bool cutout;
    uniform sampler2D diffuse;
    void main(){if(cutout && texture(diffuse,coord).a<.5) discard;}`);
  const size=Math.min(2048,gl.getParameter(gl.MAX_TEXTURE_SIZE));
  const depth=gl.createTexture();
  gl.activeTexture(gl.TEXTURE5);
  gl.bindTexture(gl.TEXTURE_2D,depth);
  gl.texStorage2D(gl.TEXTURE_2D,1,gl.DEPTH_COMPONENT24,size,size);
  for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,axis,gl.CLAMP_TO_EDGE);
  for(const filter of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D,filter,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE);
  const fb=gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,depth,0);
  gl.drawBuffers([gl.NONE]);
  gl.readBuffer(gl.NONE);
  if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE) throw Error("Sun shadow map unavailable");
  gl.viewport(0,0,size,size);
  gl.enable(gl.DEPTH_TEST);
  gl.clear(gl.DEPTH_BUFFER_BIT);
  gl.useProgram(program);
  const cutout=gl.getUniformLocation(program,"cutout");
  gl.activeTexture(gl.TEXTURE0);
  for(const d of draws){
    if(d.blend>1) continue;
    gl.uniform1i(cutout,d.blend===1);
    gl.bindTexture(gl.TEXTURE_2D,textures.get(d.texture));
    gl.bindVertexArray(d.vao);
    gl.drawElementsInstanced(gl.TRIANGLES,d.elements,gl.UNSIGNED_INT,d.indices,d.count);
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  gl.deleteFramebuffer(fb);
  gl.deleteProgram(program);
}

export function fixtureLights(gl,program,catalog,depthBytes){
  const {size,lights}=catalog;
  gl.activeTexture(gl.TEXTURE6);
  gl.bindTexture(gl.TEXTURE_2D_ARRAY,gl.createTexture());
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
  gl.texImage3D(gl.TEXTURE_2D_ARRAY,0,gl.R8,size,size,lights.length,0,gl.RED,gl.UNSIGNED_BYTE,new Uint8Array(depthBytes));
  for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D_ARRAY,axis,gl.CLAMP_TO_EDGE);
  for(const f of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D_ARRAY,f,gl.LINEAR);
  gl.activeTexture(gl.TEXTURE0);
  const glow=compileProgram(gl,`#version 300 es
    uniform vec3 eye; uniform mat3 axes; uniform vec2 lens;
    uniform vec4 lamp[${MAX_LIGHTS}], tint[${MAX_LIGHTS}];
    uniform float radius[${MAX_LIGHTS}]; out vec2 uv; out vec3 rgb;
    void main(){
      int i=gl_InstanceID;
      uv=vec2((gl_VertexID & 1)*2-1,(gl_VertexID >> 1)*2-1);
      vec3 view=transpose(axes)*(lamp[i].xyz-eye);
      view.xy+=uv*radius[i]; rgb=tint[i].rgb;
      gl_Position=vec4(view.xy*lens,1.0001*view.z-.100005,view.z);
    }`,`#version 300 es
    precision highp float; in vec2 uv; in vec3 rgb; out vec4 color;
    void main(){float r=dot(uv,uv); if(r>=1.) discard;
      color=vec4(rgb*(.16*exp(-5.*r)+.45*exp(-44.*r))*(1.-r),1);}
    `);
  const locations=p=>Object.fromEntries(["lamp","tint","radius","eye","axes","lens","lightCount"].map(n=>[n,gl.getUniformLocation(p,n)]));
  const main=locations(program), halo=locations(glow);
  const lamps=new Float32Array(MAX_LIGHTS*4), colors=new Float32Array(MAX_LIGHTS*4), radii=new Float32Array(MAX_LIGHTS);
  let count=0;
  return {
    update(eye,time,flicker){
      const ranked=lights.map((l,id)=>({l,id,dist:Math.hypot(...l.position.map((v,i)=>v-eye[i]))}))
        .sort((a,b)=>a.dist-b.dist);
      const limit=Math.min(65,ranked[MAX_LIGHTS]?.dist ?? 65);
      count=0;
      for(const {l,id,dist} of ranked){
        if(dist>=limit || count===MAX_LIGHTS) break;
        const fade=Math.min(1,(limit-dist)/4);
        const phase=id*2.39996;
        const pulse=flicker && l.flicker ? 1+.045*Math.sin(time*3.4+phase)+.025*Math.sin(time*5.7+2*phase) : 1;
        lamps.set([...l.position,l.radius],4*count);
        colors.set([...l.color.map(v=>v*fade*pulse),id],4*count);
        radii[count++]=l.halo;
      }
      gl.uniform1i(main.lightCount,count);
      gl.uniform4fv(main.lamp,lamps);
      gl.uniform4fv(main.tint,colors);
    },
    halos(eye,axes,lens){
      gl.useProgram(glow);
      gl.uniform4fv(halo.lamp,lamps); gl.uniform4fv(halo.tint,colors);
      gl.uniform1fv(halo.radius,radii); gl.uniform3fv(halo.eye,eye);
      gl.uniformMatrix3fv(halo.axes,false,axes); gl.uniform2fv(halo.lens,lens);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE,gl.ONE); gl.depthMask(false);
      gl.bindVertexArray(null);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,count);
      gl.disable(gl.BLEND); gl.depthMask(true);
      gl.useProgram(program);
    }
  };
}

