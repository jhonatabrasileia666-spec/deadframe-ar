/* DEAD FRAME AR — original Ch10 skin and animation palette runtime. */
'use strict';
const Zombie3D=(()=>{
 let asset=null,loading=null;
 async function bytes(url){let r=await fetch(url);if(!r.ok)throw new Error('Falha ao baixar '+url);let b=await r.arrayBuffer();if(new Uint8Array(b)[0]===31&&new Uint8Array(b)[1]===139){if(!window.DecompressionStream)throw Error('Navegador sem descompressão GZIP');b=await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()}return b}
 function img(url){return new Promise((resolve,reject)=>{let im=new Image();im.onload=()=>resolve(im);im.onerror=()=>reject(Error('Falha ao carregar '+url));im.src=url})}
 function fromHalf(v){let s=v&32768?-1:1,e=(v>>10)&31,f=v&1023;return e===0?s*Math.pow(2,-14)*f/1024:e===31?0:s*Math.pow(2,e-15)*(1+f/1024)}
 async function load(){
  if(asset)return asset;if(loading)return loading;
  loading=(async()=>{let [meta,mesh,raw]=await Promise.all([fetch('assets/zombie.json').then(r=>{if(!r.ok)throw Error('Modelo indisponível');return r.json()}),bytes('assets/zombie.mesh.gz'),bytes('assets/zombie.anim.gz')]);let half=new Uint16Array(raw),frames=new Float32Array(half.length);for(let i=0;i<half.length;i++)frames[i]=fromHalf(half[i]);let textures=await Promise.all(meta.materials.map(async m=>[await img('assets/'+m.color),await img('assets/'+m.normal)]));let samples=Object.values(meta.clips).reduce((n,c)=>Math.max(n,c.offset+c.frames),0);if(mesh.byteLength!==meta.vertexCount*40+meta.indexCount*meta.indexBytes||frames.length!==samples*meta.bones*12)throw Error('Modelo 3D incompleto');asset={meta,mesh,frames,textures};return asset})().catch(e=>{loading=null;throw e});return loading
 }
 function duration(name){return asset?.meta.clips[name]?.seconds||1}
 function pose(z,dt){
  if(!asset)return;let target=z.anim||'idle_1';if(z._clip!==target){z._prev=z._palette?.slice()||null;z._clip=target;z._time=z.animStart||0;z._blend=0}
  let c=asset.meta.clips[target]||asset.meta.clips.idle_1;
  z._time+=(dt||0)*(z.animRate||1);z._blend=Math.min(1,(z._blend||0)+(dt||0)/.16);
  let loop=/^(idle|walk|run|crawl)/.test(target);let t=loop?(z._time%c.seconds):Math.min(c.seconds,z._time);let v=t/c.seconds*(c.frames-1),a=Math.floor(v),b=Math.min(c.frames-1,a+1),f=v-a,n=asset.meta.bones*12;
  let out=z._palette||(z._palette=new Float32Array(n)),i1=(c.offset+a)*n,i2=(c.offset+b)*n;
  for(let i=0;i<n;i++){let val=asset.frames[i1+i]*(1-f)+asset.frames[i2+i]*f;out[i]=z._prev&&z._blend<1?z._prev[i]*(1-z._blend)+val*z._blend:val}if(z._blend===1)z._prev=null;
 }
 function shader(gl,type,src){let s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s}
 function create(gl){
  if(!asset)throw Error('Modelo não carregado');const {meta,mesh,textures}=asset;let p=gl.createProgram();
  gl.attachShader(p,shader(gl,gl.VERTEX_SHADER,`#version 300 es
precision highp float;
layout(location=0) in vec3 pos;layout(location=1) in vec3 normal;layout(location=2) in vec2 uv;layout(location=3) in vec4 joints;layout(location=4) in vec4 weights;
uniform vec4 palette[${meta.bones*3}];uniform mat4 projection,view;uniform vec3 origin;uniform float angle,floorY;
out vec2 vuv;out vec3 vn;out vec3 vpos;
void main(){vec3 q=vec3(0),n=vec3(0);for(int k=0;k<4;k++){int j=int(joints[k])*3;float w=weights[k];vec4 a=palette[j],b=palette[j+1],c=palette[j+2];q+=w*vec3(dot(a,vec4(pos,1)),dot(b,vec4(pos,1)),dot(c,vec4(pos,1)));n+=w*vec3(dot(a.xyz,normal),dot(b.xyz,normal),dot(c.xyz,normal));}float cs=cos(angle),sn=sin(angle);vec3 h=vec3(q.x*cs+q.z*sn,q.y-floorY,-q.x*sn+q.z*cs);vpos=h+origin;vn=normalize(vec3(n.x*cs+n.z*sn,n.y,-n.x*sn+n.z*cs));vuv=uv;gl_Position=projection*view*vec4(vpos,1);}
`));
  gl.attachShader(p,shader(gl,gl.FRAGMENT_SHADER,`#version 300 es
precision mediump float;in vec2 vuv;in vec3 vn;in vec3 vpos;out vec4 color;
uniform sampler2D albedo,normalMap;uniform float flash,opacity;
void main(){vec3 base=texture(albedo,vuv).rgb;vec3 N=normalize(vn);vec3 dp1=dFdx(vpos),dp2=dFdy(vpos);vec2 du1=dFdx(vuv),du2=dFdy(vuv);vec3 T=normalize(dp1*du2.y-dp2*du1.y+vec3(.000001));vec3 B=normalize(-dp1*du2.x+dp2*du1.x+vec3(.000001));vec3 m=texture(normalMap,vuv).rgb*2.-1.;N=normalize(N+T*m.x*.34+B*m.y*.34);float lit=.67+.42*max(dot(N,normalize(vec3(-.35,.8,.43))),0.);vec3 rgb=base*lit;rgb=mix(rgb,vec3(.83,.24,.14),flash*.24);color=vec4(rgb,opacity);}
`));
  gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));let vao=gl.createVertexArray();gl.bindVertexArray(vao);
  let v=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,v);gl.bufferData(gl.ARRAY_BUFFER,new Uint8Array(mesh,0,meta.vertexCount*40),gl.STATIC_DRAW);
  for(let [loc,size,type,norm,offset] of [[0,3,gl.FLOAT,false,0],[1,3,gl.FLOAT,false,12],[2,2,gl.FLOAT,false,24],[3,4,gl.UNSIGNED_BYTE,false,32],[4,4,gl.UNSIGNED_BYTE,true,36]]){gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,size,type,norm,40,offset)}
  let e=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,e);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint8Array(mesh,meta.vertexCount*40),gl.STATIC_DRAW);gl.bindVertexArray(null);
  function texture(image){let t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.REPEAT);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);gl.generateMipmap(gl.TEXTURE_2D);return t}
  let ts=textures.map(m=>m.map(texture)),u={};for(let n of ['palette[0]','projection','view','origin','angle','floorY','albedo','normalMap','flash','opacity'])u[n]=gl.getUniformLocation(p,n);
  gl.useProgram(p);gl.uniform1i(u.albedo,0);gl.uniform1i(u.normalMap,1);gl.uniform1f(u.floorY,meta.floor);
  let type=meta.indexBytes===2?gl.UNSIGNED_SHORT:gl.UNSIGNED_INT;
  function draw(projection,view,zs,eye){
   gl.enable(gl.DEPTH_TEST);gl.depthMask(true);gl.disable(gl.CULL_FACE);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.useProgram(p);gl.bindVertexArray(vao);gl.uniformMatrix4fv(u.projection,false,projection);gl.uniformMatrix4fv(u.view,false,view);
   for(let z of zs){if(!z._palette)pose(z,0);if(!z._palette)continue;let a=z.alive?Math.atan2(eye[0]-z.x,eye[2]-z.z):(z.facing??0);z.facing=a;gl.uniform4fv(u['palette[0]'],z._palette);gl.uniform3f(u.origin,z.x,z.y,z.z);gl.uniform1f(u.angle,a);gl.uniform1f(u.flash,z.flash>0?1:0);gl.uniform1f(u.opacity,z.alive?1:Math.max(0,Math.min(1,(z.removeAfter-z.die)*2)));
    let off=0;for(let i=0;i<meta.materials.length;i++){gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,ts[i][0]);gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,ts[i][1]);gl.drawElements(gl.TRIANGLES,meta.materials[i].count,type,off);off+=meta.materials[i].count*meta.indexBytes}
   }
   gl.bindVertexArray(null);
  }
  return {draw,dispose(){gl.deleteProgram(p);gl.deleteVertexArray(vao);gl.deleteBuffer(v);gl.deleteBuffer(e);ts.flat().forEach(t=>gl.deleteTexture(t))}};
 }
 function camera(eye,yaw,pitch,aspect){
  let cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch),x=[cy,0,sy],y=[-sy*sp,cp,cy*sp],z=[-sy*cp,-sp,cy*cp];let dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);let view=new Float32Array([x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,eye),-dot(y,eye),-dot(z,eye),1]);let f=1/Math.tan(.59),near=.08,far=50;let projection=new Float32Array([f/aspect,0,0,0,0,f,0,0,0,0,(far+near)/(near-far),-1,0,0,2*far*near/(near-far),0]);return {view,projection}
 }
 return {load,create,duration,pose,camera,get ready(){return !!asset}};
})();
