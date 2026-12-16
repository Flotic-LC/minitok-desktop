import{Z as I,_ as W,$ as B,a0 as P,a1 as R}from"./BtyWvVtu.js";import"./DV50teGR.js";import"./CQD6JH7W.js";import"./CEyc1OtW.js";import"./B-aLN9jY.js";import"./D0QJHMTP.js";import"./DExRv6oR.js";import"./Y_RAtMJ4.js";import"./DssOu1_O.js";import"./C9mPDzhz.js";import"./BIDs7Ugf.js";import"./C5-V-F0k.js";import"./wPpTINrc.js";import"./D5_vqDbo.js";import"./DR4rL6w2.js";function q(e=25){const M=e*e,g=new Float32Array(M*2),n=new Float32Array(M*3),p=new Float32Array(M*3),c=new Float32Array(M*3),b=new Uint16Array((e-1)**2*6);let l=0,A=0;for(let f=0;f<e;f+=1)for(let d=0;d<e;d+=1){const o=f*e+d;g[o*2]=d/(e-1),g[o*2+1]=f/(e-1),d<e-1&&f<e-1&&(b.set([o,o+e,o+1,o+1,o+e,o+e+1],A),A+=6)}function G(){l=0,n.fill(0),p.fill(0),c.fill(0)}function C(f,d){for(let r=0;r<e;r+=1)for(let v=0;v<e;v+=1){const w=r*e+v,i=w*3;for(let a=0;a<3;a+=1){const h=n[i+a];let y=-.05*h;v>0&&(y+=.22*(n[i-3+a]-h)),v<e-1&&(y+=.22*(n[i+3+a]-h)),r>0&&(y+=.22*(n[i-e*3+a]-h)),r<e-1&&(y+=.22*(n[i+e*3+a]-h)),c[i+a]=y}if(!f.active)continue;const E=f.x-((g[w*2]*2-1)*d+n[i]),D=f.y-(1-g[w*2+1]*2+n[i+1]),t=Math.hypot(E,D),m=t/.84;if(m>=1)continue;const x=.4*.009;if(c[i+2]+=x*(1-m*m)**2*6,t>1e-4){const a=x*m*(1-m)**2*6.75*1.6/t;c[i]+=E*a,c[i+1]+=D*a}}let o=0;l=0;for(let r=0;r<n.length;r+=1)p[r]=(p[r]+c[r])*.8,l=Math.max(l,Math.abs(p[r])),n[r]=Math.max(-1.2,Math.min(1.2,n[r]+p[r])),o=Math.max(o,Math.abs(n[r]),Math.abs(p[r]));return o}return{grid:g,offsets:n,indices:b,step:C,reset:G,get speed(){return l}}}const S=`
precision highp float;
attribute vec2 aGrid;
attribute vec3 aOffset;
uniform float uAspect;
varying vec2 vUv;
varying float vDepth;
void main() {
  vUv = aGrid;
  vDepth = aOffset.z;
  vec2 base = vec2((aGrid.x * 2.0 - 1.0) * uAspect, 1.0 - aGrid.y * 2.0);
  vec2 p = base + aOffset.xy;
  float perspective = 4.6 / (4.6 - aOffset.z);
  gl_Position = vec4(vec2(p.x / uAspect, p.y) * perspective, 0.0, 1.0);
}
`,V=`
precision highp float;
uniform sampler2D tMap;
varying vec2 vUv;
varying float vDepth;
void main() {
  vec4 color = texture2D(tMap, vUv);
  // 平面时原色输出，仅在形变处加入轻微明暗。
  color.rgb *= 1.0 + clamp(vDepth, 0.0, 1.0) * 0.08;
  gl_FragColor = color;
}
`;function ie(e,M,g){const n=document.createElement("canvas"),p=new I({canvas:n,alpha:!0,antialias:!0,dpr:Math.min(devicePixelRatio||1,2)}),c=p.gl;try{let b=function(){!y||F||O||(w.attributes.aOffset.needsUpdate=!0,p.render({scene:D}))},l=function(){cancelAnimationFrame(x),x=0,h=0,t.active=!1,v.reset(),_=0,b()},A=function(s){if(x=0,F||document.hidden||!Y||O)return;const u=Math.min((s-a)/1e3,5/120);a=s;const X=1-Math.exp(-u/.06);for(t.x+=(t.targetX-t.x)*X,t.y+=(t.targetY-t.y)*X,h+=u;h>=.008333333333333333;)_=v.step(t,m),h-=.008333333333333333;if(!t.active&&_<1e-4){l();return}b(),!(t.active&&_>.005&&v.speed<1e-5&&Math.hypot(t.targetX-t.x,t.targetY-t.y)<1e-4)&&(x=requestAnimationFrame(A))},G=function(){x||!y||F||document.hidden||!Y||O||(a=performance.now(),x=requestAnimationFrame(A))},C=function(s){if(s.pointerType!=="mouse"&&s.pointerType!=="pen")return;const u=e.getBoundingClientRect();!u.width||!u.height||(t.targetX=((s.clientX-u.left)/u.width*2-1)*m,t.targetY=1-(s.clientY-u.top)/u.height*2,t.active||(t.x=t.targetX,t.y=t.targetY),t.active=!0,G())},f=function(){t.active=!1,G()},d=function(){document.hidden&&l()},o=function(s){s.preventDefault(),O=!0,l(),n.style.opacity="0",g(!1)},r=function(){const s=e.clientWidth,u=e.clientHeight;!s||!u||(p.setSize(s,u),m=s/u,E.uniforms.uAspect.value=m,l())};const v=q(),w=new W(c,{aGrid:{size:2,data:v.grid},aOffset:{size:3,data:v.offsets},index:{data:v.indices}}),i=new R(c,{generateMipmaps:!1,flipY:!1}),E=new P(c,{vertex:S,fragment:V,transparent:!0,cullFace:null,depthTest:!1,depthWrite:!1,uniforms:{tMap:{value:i},uAspect:{value:1.5}}}),D=new B(c,{geometry:w,program:E});n.className="absolute inset-0 size-full pointer-events-none",n.setAttribute("aria-hidden","true"),n.style.opacity="0",e.appendChild(n);const t={x:0,y:0,targetX:0,targetY:0,active:!1};let m=1.5,x=0,a=0,h=0,y=!1,F=!1,Y=!0,O=!1,_=0;const T=new ResizeObserver(r),U=new IntersectionObserver(([s])=>{Y=s.isIntersecting,Y||l()});T.observe(e),U.observe(e),r(),e.addEventListener("pointermove",C),e.addEventListener("pointerleave",f),e.addEventListener("pointercancel",f),n.addEventListener("webglcontextlost",o),document.addEventListener("visibilitychange",d),window.addEventListener("blur",l);const L=new Image;return L.onload=()=>{F||O||(i.image=L,y=!0,b(),n.style.opacity="1",g(!0))},L.onerror=()=>g(!1),L.src=M,()=>{F=!0,l(),L.onload=null,L.onerror=null,T.disconnect(),U.disconnect(),e.removeEventListener("pointermove",C),e.removeEventListener("pointerleave",f),e.removeEventListener("pointercancel",f),n.removeEventListener("webglcontextlost",o),document.removeEventListener("visibilitychange",d),window.removeEventListener("blur",l),w.remove(),E.remove(),c.deleteTexture(i.texture),n.remove(),c.getExtension("WEBGL_lose_context")?.loseContext()}}catch(b){throw n.remove(),c.getExtension("WEBGL_lose_context")?.loseContext(),b}}export{ie as createElasticMeshRenderer};
