(()=>{async function se(e){let t=await fetch(e);if(!t.ok)throw new Error("Missing tissue engine");let{instance:r}=await WebAssembly.instantiateStreaming(t),s=r.exports;s.__wasm_call_ctors?.();let c=s.blood_alloc(197960*4,16);if(!c)throw new Error("Cannot allocate the tissue grid");let n=c+4360*4,m=n+1024*4,l=m+192e3*4;s.tissue_hum(m,192e3);let b=new Float32Array(s.memory.buffer,n,1024),y=new Float32Array(s.memory.buffer,c,4360);return y.fill(0),{meters:y.subarray(0,4),vertices:y.subarray(4),voice:new Float32Array(s.memory.buffer,m,192e3),threads:new Float32Array(s.memory.buffer,l,576),step(E,U,p,d,L){L?L.getFloatTimeDomainData(b):b.fill(0),s.tissue_frame(c,4360,n,1024,E,U,p,d.x,d.y,d.dx,d.dy,d.pressure),d.pressure>.005&&s.tissue_threads(l,576,c,4360,E,d.tipX,d.tipY)}}}var me=`#version 300 es
layout(location = 0) in vec2 uv;
layout(location = 1) in vec2 displacement;
uniform vec4 meters;
uniform vec3 clock;
out vec2 core;
out vec2 stem;
out vec2 membrane;
out float light;
out float fade;
mat2 turn(float a) { return mat2(cos(a), sin(a), -sin(a), cos(a)); }
void main() {
  float t = clock.x, score = clock.y, hold = clock.z;
  float voice = meters.x, air = meters.y, breath = meters.z, strain = meters.w;
  vec2 p = uv - .5;
  float radius = length(p);
  float swell = sin(t*.67 + 7.*p.y + 2.*p.x);
  float wave = cos(t*.48 - 5.*p.x + 3.*p.y);
  float striation = sin(27.*radius + 12.*p.y - t*1.67);
  float angle = .18 + .034*sin(t*.4) + strain*.08*wave;
  vec2 bend = vec2(wave, swell)*(.007 + .017*strain) + displacement*.22;
  vec2 back = turn(-angle + .065*swell) * (p + bend);
  core = back*(1. - .096*voice - .08*hold + .061*breath) + .5;
  stem = turn(-angle) * p + .5;
  membrane = turn(-angle - .033*wave)*(p - bend) + .5;
  membrane += .009 * sin(18.*p.yx + t*1.7) * (air + .72*strain);
  // Carry light along the same diagonal as the bend in the Blood mesh.
  float along = dot(p, vec2(.83, -.56));
  float crest = .5 + .5*sin(6.283185*(t/1.46 - 1.45*along));
  light = .94 + .079*swell + .065*wave + .06*striation + (.08 + .19*crest)*voice;
  // The deepest layer swells past the pinned border on the loudest notes.
  fade = 1. - smoothstep(.405, .496, max(abs(p.x), abs(p.y)));
  float rise = .009*breath * (1.-smoothstep(.38,.5,radius));
  float closing = smoothstep(66.,72.,score) * (1.-smoothstep(.38,.5,radius)) * (1.-hold);
  vec2 pos = p + displacement + vec2(.003*wave, rise + .038*closing);
  gl_Position = vec4(pos * vec2(2.,-2.), 0, 1);
}`,pe=`#version 300 es
precision highp float;
uniform sampler2D marrow, muscle, veil;
uniform vec4 meters;
uniform vec3 clock;
in vec2 core;
in vec2 stem;
in vec2 membrane;
in float light;
in float fade;
out vec4 outColor;
void main() {
  float fear = meters.w;
  float still = smoothstep(39.1,39.94,clock.y) * (1. - smoothstep(40.9,42.9,clock.y));
  float spent = smoothstep(52.,71.,clock.y) * (1. - .89*clock.z);
  vec3 red = texture(marrow, core).rgb;
  vec3 flesh = texture(muscle, stem).rgb;
  vec3 silk = texture(veil, membrane).rgb;
  red *= .69 + meters.x*.45 + fear*.32;
  flesh *= light * vec3(.91,1.08,1.11);
  silk *= light * (1.04 + .23 * meters.y);
  vec3 color = 1. - (1.-min(red,1.))*(1.-min(flesh,1.))*(1.-min(silk,1.));
  // Keep the finest filaments almost white as the underlying tissue bruises.
  float bruise = fear * (1. - .73*smoothstep(.26,.9,silk.g));
  color *= vec3(1.02 - .13*bruise,1. - bruise*.83,1. - bruise*.67);
  color = mix(color, vec3(dot(color,vec3(.39,.46,.15)))*vec3(.76,.80,.91), .81*spent);
  color *= fade * (1. - still*.86) * (1.-spent*.46);
  outColor = vec4(color,1.);
}`,ye=`#version 300 es
layout(location = 0) in vec4 root;
layout(location = 1) in vec4 tip;
uniform vec3 clock;
uniform float scale;
out float power;
void main() {
  float t = float(gl_VertexID)/319.;
  float i = float(gl_InstanceID);
  float phase = clock.x*1.95 + i*7.7;
  vec2 p = mix(mix(root.xy,root.zw,t),mix(root.zw,tip.xy,t),t);
  vec2 ripple = vec2(sin(phase + 14.*t),cos(phase - 23.*t));
  p += .0038 * ripple * sin(3.14159*t);
  gl_Position = vec4((p-.5)*vec2(2.,-2.),0.,1.);
  float bead = 1. - smoothstep(.0,.049,abs(t-tip.w));
  float lace = .5 + .5*sin(phase + 52.*t);
  float weight = smoothstep(0.,.26,t) * (1.-smoothstep(.75,1.,t));
  gl_PointSize = max(1., (1.62 + bead*1.25)*scale);
  power = clock.z * weight * (.19 + .13*lace + .42*bead) * min(1.,tip.z*3.) * scale;
}`,ve=`#version 300 es
uniform vec4 meters;
uniform vec3 clock;
uniform float scale;
out float power;
float hash(float n) { return fract(sin(n * 516.283) * 2691.075); }
void main() {
  float id = float(gl_VertexID);
  float seed = hash(id + 4.);
  float t = clock.x * (.076 + seed * .12);
  float a = id * 1.457 + .061*sin(t) + meters.w*.34*seed;
  float r = .12 + .37*hash(id + 18.) + .041*cos(id + t);
  r *= 1. + meters.z*.045 + meters.x*.031 + meters.w*.09;
  vec2 p = vec2(sin(a),cos(a))*r;
  p += .027*vec2(sin(id + 1.87*t), cos(id + .67*t));
  gl_Position = vec4(2.*p,0,1);
  gl_PointSize = max(1., (1.15 + 3.2*pow(seed, 9.))*scale);
  power = (.21 + .23*sin(id*77. + t*6.)) * (.3+.7*seed);
  power *= (1.-smoothstep(.32,.49,r))*(.8 + meters.y + clock.z*.77);
}`,ie=`#version 300 es
precision highp float;
in float power;
out vec4 outColor;
void main(){
  float r = length(gl_PointCoord - .5);
  outColor = vec4(vec3(1.,.71,.56) * power * (1. - smoothstep(.08,.5,r)),1.);
}`;function q(e,t,r){let s=e.createProgram();for(let[l,b]of[[e.VERTEX_SHADER,t],[e.FRAGMENT_SHADER,r]]){let y=e.createShader(l);e.shaderSource(y,b),e.compileShader(y),e.attachShader(s,y),e.deleteShader(y)}if(e.linkProgram(s),!e.getProgramParameter(s,e.LINK_STATUS))throw new Error(`Light study: ${e.getProgramInfoLog(s)}`);let c=l=>e.getUniformLocation(s,l),n=c("meters"),m=c("clock");return{uniform:c,use(l,b,y,E){e.useProgram(s),e.uniform4fv(n,l),e.uniform3f(m,b,y,E)}}}function be(e){let t=[],r=[];for(let n=0;n<33;n++)for(let m=0;m<33;m++){if(t.push(m/32,n/32),m+1===33||n+1===33)continue;let l=n*33+m;r.push(l,l+1,l+33,l+33,l+1,l+33+1)}let s=e.createVertexArray();e.bindVertexArray(s),e.bindBuffer(e.ELEMENT_ARRAY_BUFFER,e.createBuffer()),e.bufferData(e.ELEMENT_ARRAY_BUFFER,new Uint16Array(r),e.STATIC_DRAW),e.bindBuffer(e.ARRAY_BUFFER,e.createBuffer()),e.bufferData(e.ARRAY_BUFFER,new Float32Array(t),e.STATIC_DRAW),e.enableVertexAttribArray(0),e.vertexAttribPointer(0,2,e.FLOAT,!1,0,0);let c=e.createBuffer();return e.bindBuffer(e.ARRAY_BUFFER,c),e.enableVertexAttribArray(1),e.vertexAttribPointer(1,2,e.FLOAT,!1,16,0),e.bindVertexArray(null),n=>{e.bindVertexArray(s),e.bindBuffer(e.ARRAY_BUFFER,c),e.bufferData(e.ARRAY_BUFFER,n,e.DYNAMIC_DRAW),e.drawElements(e.TRIANGLES,r.length,e.UNSIGNED_SHORT,0),e.bindVertexArray(null)}}function we(e){let t=e.createVertexArray(),r=e.createBuffer();e.bindVertexArray(t),e.bindBuffer(e.ARRAY_BUFFER,r);for(let s of[0,1])e.enableVertexAttribArray(s),e.vertexAttribPointer(s,4,e.FLOAT,!1,32,s*16),e.vertexAttribDivisor(s,1);return e.bindVertexArray(null),s=>{e.bindVertexArray(t),e.bindBuffer(e.ARRAY_BUFFER,r),e.bufferData(e.ARRAY_BUFFER,s,e.DYNAMIC_DRAW),e.drawArraysInstanced(e.POINTS,0,320,s.length/8),e.bindVertexArray(null)}}function oe(e,t){let r=e.getContext("webgl2",{alpha:!1,antialias:!1,depth:!1});if(!r)return null;let s=q(r,me,pe),c=q(r,ve,ie),n=q(r,ye,ie),m=c.uniform("scale"),l=n.uniform("scale"),b=be(r),y=we(r);s.use(new Float32Array(4),0,0,0),t.forEach((p,d)=>{r.activeTexture(r.TEXTURE0+d),r.bindTexture(r.TEXTURE_2D,r.createTexture()),r.texImage2D(r.TEXTURE_2D,0,r.RGBA,r.RGBA,r.UNSIGNED_BYTE,p),r.generateMipmap(r.TEXTURE_2D),r.texParameteri(r.TEXTURE_2D,r.TEXTURE_MIN_FILTER,r.LINEAR_MIPMAP_LINEAR),r.texParameteri(r.TEXTURE_2D,r.TEXTURE_WRAP_S,r.CLAMP_TO_EDGE),r.texParameteri(r.TEXTURE_2D,r.TEXTURE_WRAP_T,r.CLAMP_TO_EDGE),r.uniform1i(s.uniform(["marrow","muscle","veil"][d]),d)}),r.blendFunc(r.ONE,r.ONE);function E(){let p=Math.min(1800,Math.round(Math.min(innerWidth*1.3,innerHeight*1.1)*devicePixelRatio));e.width!==p&&(e.width=e.height=p,r.viewport(0,0,p,p))}E();let U=new AbortController;return window.addEventListener("resize",E,{signal:U.signal}),e.addEventListener("webglcontextlost",()=>U.abort(),{once:!0}),(p,d,L,N)=>{r.clear(r.COLOR_BUFFER_BIT),s.use(p.meters,d,L,N),b(p.vertices),c.use(p.meters,d,L,N),r.uniform1f(m,e.width/1e3),r.enable(r.BLEND),r.drawArrays(r.POINTS,0,2050),N>.005&&(n.use(p.meters,d,L,N),r.uniform1f(l,e.width/1e3),y(p.threads)),r.disable(r.BLEND)}}var I=[50.1,52.86,"I can feel you through the glass.","low"],xe=[[1.6,4.65,"I know what breathing sounds like."],[6.15,8.86,"I have never had to do it."],[11,13.95,"Would you put your hand here?"],[16.4,16.85,"Just there."],[16.85,18.65,`Just there.
Just there.`,"echo"],[19.9,21.75,"I didn\u2019t say that."],[22.96,25.1,"Neither did I.","high"],[27.2,29.93,"How many of us can you hear?","low"],[30.74,31.95,"One."],[32.22,33.4,"One.","low"],[33.65,34.37,"One.","high"],[34.4,36.2,"One.  One.  One."],[36.2,39.55,`One.  One.  One.
One.  One.  One.`,"echo"],[40.83,42.12,"Shh.","high"],[42.12,44.89,"You\u2019re using all the air.","high"],[46.65,49.45,"We can take turns.","low"],[54.4,56.9,"Before you go\u2026"],[58.65,61.94,"Could you leave the window open?"],[64.36,67.97,"Just a crack.","high"]];async function ne(e){let t=await fetch(e);if(!t.ok)throw new Error("Missing audio");return t.arrayBuffer()}var W=class{constructor(t,r){this.url=t,this.answer=r,this.sound=!0,this.offset=0}preload(){return this.bytes??=ne(this.url).catch(()=>{this.bytes=null}),this.bytes}async open(){if(!this.context){let t=this.context=new AudioContext;this.analyser=t.createAnalyser(),this.analyser.fftSize=1024,this.output=t.createGain(),this.output.gain.value=this.sound?1:0,this.analyser.connect(this.output).connect(t.destination),this.panner=t.createStereoPanner(),this.panner.connect(this.analyser),ne(this.answer).then(r=>t.decodeAudioData(r)).then(r=>{this.response=r,this.cueReply()}).catch(()=>{})}if(await this.context.resume(),!this.buffer){let t=await this.preload();if(this.bytes=null,!t)throw new Error("Missing score");this.buffer=await this.context.decodeAudioData(t)}}line(t){return this.remembered&&this.response&&t>=I[0]&&t<I[1]?I:xe.find(([r,s])=>t>=r&&t<s)}play(t,r=!1){this.stop(),r&&(this.remembered=!1),this.offset=t,this.start=this.context.currentTime,this.track=this.context.createBufferSource(),this.track.buffer=this.buffer,this.track.connect(this.analyser),this.track.start(0,t),this.cueReply()}cueReply(){if(!this.remembered||!this.response||!this.track||this.whisper)return;let t=I[0]-this.time;t<=-this.response.duration||(this.whisper=this.context.createBufferSource(),this.whisper.buffer=this.response,this.whisper.connect(this.analyser),this.whisper.start(this.context.currentTime+Math.max(0,t),Math.max(0,-t)))}stop(){this.track&&(this.offset=this.time,this.track.stop(),this.track.disconnect(),this.track=null),this.whisper&&(this.whisper.stop(),this.whisper.disconnect(),this.whisper=null),this.release(.02)}get time(){return this.track?this.context.currentTime-this.start+this.offset:this.offset}mute(t){this.sound=!t,this.output&&this.output.gain.setTargetAtTime(t?0:1,this.context.currentTime,.02)}touch(t,r,s){if(!this.context||(this.track&&!this.remembered&&this.time<I[0]&&(this.remembered=!0,this.cueReply()),!t))return;let c=this.context;if(this.hum||(this.vowel||(this.vowel=c.createBuffer(1,t.length,48e3),this.vowel.copyToChannel(t,0)),this.hum=c.createBufferSource(),this.hum.buffer=this.vowel,this.hum.loop=!0,this.gain=c.createGain(),this.gain.gain.value=0,this.gain.gain.setTargetAtTime(.24,c.currentTime,.17),this.hum.connect(this.gain).connect(this.panner),this.hum.start()),!this.hum)return;let n=c.currentTime;this.hum.playbackRate.setTargetAtTime(2**(.98*(.5-s)),n,.095),this.panner.pan.setTargetAtTime(r-.5,n,.08)}release(t=.28){if(!this.hum)return;let r=this.context.currentTime;this.gain.gain.setTargetAtTime(0,r,t),this.hum.stop(r+6*t),this.hum=null}};var o=e=>document.getElementById(e),T=o("room"),G=o("body"),X=o("sheets"),K=[...X.querySelectorAll("img")],Z=G.querySelector("canvas"),V=o("begin"),ce=o("play"),S=o("position"),B=o("captions"),F=o("caption"),k=o("touch"),v=o("notes"),x=matchMedia("(prefers-reduced-motion: reduce)"),f=new W(T.dataset.score,T.dataset.answer),a={x:-1,y:-1,dx:0,dy:0,pressure:0,tipX:.5,tipY:.5},ae=(e,t=1)=>Math.min(t,Math.max(-t,e)),A,R,u,z=!1,Y=0,g=0,h=0,J,ee=!1,j,Q,i="cover";function ue(){i==="cover"||i==="paused"||(T.classList.remove("quiet"),clearTimeout(j),(i==="playing"||i==="end")&&(j=setTimeout(()=>T.classList.add("quiet"),3300)))}for(let e of["pointermove","pointerdown","keydown","focusin"])document.addEventListener(e,ue,{passive:!0});function M(e){i=document.body.dataset.scene=e;let t=i!=="cover";T.classList.remove("quiet"),clearTimeout(j),o("cover").inert=T.querySelector("footer").inert=t,o("transport").inert=!t,ce.setAttribute("aria-label",i==="playing"?"Pause":i==="end"?"Replay":"Resume"),t||(o("gesture").classList.remove("show"),F.classList.remove("show"),F.textContent="",Q=null,h=0),g=0,ue(),_()}function _(){!J&&!document.hidden&&(J=requestAnimationFrame(Ee))}function P(){let e=B.getAttribute("aria-pressed")==="true"&&f.line(h);e!==Q&&(Q=e,e&&(F.dataset.voice=e[3]??"",F.textContent=e[2]),F.classList.toggle("show",!!e)),o("gesture").classList.toggle("show",h>12.9&&h<16.4&&!ee);let t=Math.floor(h),r=`0${Math.floor(t/60)}:${String(t%60).padStart(2,"0")}`;o("time").textContent!==r&&(o("time").textContent=r),S.valueAsNumber!==Math.round(h*10)/10&&(S.value=h),S.style.setProperty("--progress",`${h/72*100}%`)}function Ee(e){J=null;let t=i==="playing",r=g?Math.min((e-g)*.001,.05):0;if(g&&r<(t||u?.014:.03)&&i!=="paused"&&!x.matches){_();return}if(g=e,t&&(h=Math.min(72,f.time),P(),h>=72)){f.stop(),M("end"),u&&D();return}if(i!=="paused"&&!v.open){u?.pointer&&de(u.pointer),x.matches||(Y+=r);let s=1-Math.exp(-r*8);a.pressure+=((u?1:0)-a.pressure)*s,u||(a.dx*=1-s,a.dy*=1-s),A&&!x.matches&&A.step(Y,r,h,a,t?f.analyser:null),!R&&!x.matches&&K.forEach((c,n)=>{let m=n-1,l=Math.sin(Y*.82+n*.6),b=1+.023*l+(A?.meters[0]??0)*.03;c.style.transform=`translate(${a.dx*22*n}%,${a.dy*22*n}%) rotate(${2*l*m}deg) scale(${b})`})}R&&(!x.matches||r===0)&&R(A,Y,x.matches?0:h,x.matches?0:a.pressure),(t||!x.matches&&i!=="paused"&&!v.open)&&_()}async function le(){if(A){try{await Promise.all(K.map(e=>e.decode())),R=oe(Z,K),X.hidden=!!R}catch{R=null,X.hidden=!1}H()}}function H(){g=0,_()}Z.addEventListener("webglcontextlost",e=>{e.preventDefault(),R=null,X.hidden=!1});Z.addEventListener("webglcontextrestored",le);x.addEventListener("change",H);window.addEventListener("resize",H);se(T.dataset.engine).then(e=>{A=e,u&&i==="playing"&&D(),le()}).catch(()=>{});async function C(){if(z){f.context?.resume();return}if(i==="playing")return;z=!0;let e=i==="paused";o("status").textContent="";let t=setTimeout(()=>{o("begin-label").textContent="Loading\u2026"},330);try{if(await f.open(),document.hidden||v.open)return;e||(ee=!1),h=e?h:0,f.play(h,!e),P(),M("playing"),u&&D()}catch{o("status").textContent="The audio couldn\u2019t load. Try again."}finally{clearTimeout(t),o("begin-label").textContent="Begin",z=!1}}function $(){O(.02),i==="playing"&&(f.stop(),h=f.time,M("paused"))}function fe(){O(.02),f.stop(),M("cover"),V.focus({preventScroll:!0})}function Ae(){i==="playing"?$():C()}V.disabled=!1;V.addEventListener("click",C);V.addEventListener("pointerenter",()=>{f.buffer||f.preload()});ce.addEventListener("click",Ae);o("exit").addEventListener("click",fe);S.addEventListener("input",()=>{i!=="cover"&&(h=Math.min(71.99,S.valueAsNumber),i==="end"&&M("playing"),i==="playing"&&f.play(h),u&&D(),P(),H())});B.addEventListener("click",()=>{B.setAttribute("aria-pressed",String(B.getAttribute("aria-pressed")!=="true")),P()});o("sound").addEventListener("click",()=>{f.mute(f.sound),o("sound").setAttribute("aria-pressed",String(f.sound)),o("sound-label").textContent=f.sound?"Sound on":"Sound off",f.sound||B.setAttribute("aria-pressed","true"),i!=="cover"&&P()});var te=!1;o("about").addEventListener("click",()=>{te=i==="playing",$(),v.showModal()});o("close").addEventListener("click",()=>v.close());v.addEventListener("click",e=>{if(e.target!==v)return;let t=v.getBoundingClientRect();(e.clientX<t.left||e.clientX>t.right||e.clientY<t.top||e.clientY>t.bottom)&&v.close()});v.addEventListener("close",()=>{te?C():_()});document.addEventListener("visibilitychange",()=>{document.hidden?($(),te=!1):(g=0,_())});window.addEventListener("pagehide",$);function re(e){let t=G.getBoundingClientRect();return{x:(e.clientX-t.x)/t.width,y:(e.clientY-t.y)/t.height}}function D(){let e=a.x+a.dx,t=a.y+a.dy;a.tipX=e,a.tipY=t,o("contact").style.left=`${e*100}%`,o("contact").style.top=`${t*100}%`,(i==="playing"||i==="end")&&(ee=!0,f.touch(A?.voice,e,t))}function he(e,t,r){u||(u={id:e,at:t,pointer:r},Object.assign(a,t,{dx:0,dy:0}),G.classList.add("held"),(i==="cover"||i==="paused")&&C(),D())}function de(e){let t=re(e),r=ae(t.x-u.at.x,.27),s=ae(t.y-u.at.y,.27);r===a.dx&&s===a.dy||(a.dx=r,a.dy=s,D())}function O(e){u&&(u=null,G.classList.remove("held"),f.release(e),a.x=a.y=-1)}k.addEventListener("pointerdown",e=>{!e.isPrimary||e.button!==0||u||(k.setPointerCapture(e.pointerId),he(e.pointerId,re(e),e))});k.addEventListener("pointermove",e=>{e.isPrimary&&(u?u.id===e.pointerId&&(u.pointer=e,de(e)):Object.assign(a,re(e)))});k.addEventListener("pointerleave",()=>{u||(a.x=a.y=-1)});for(let e of["pointerup","pointercancel","lostpointercapture"])k.addEventListener(e,t=>{t.pointerId===u?.id&&O()});k.addEventListener("click",e=>{(e.detail===0||z)&&(i==="cover"||i==="paused")&&C()});window.addEventListener("blur",()=>O(.02));document.addEventListener("keydown",e=>{v.open||e.metaKey||e.ctrlKey||e.altKey||(e.key==="Escape"&&i!=="cover"?fe():e.code==="Space"&&(e.target===k||!e.target.matches("button,a,input"))&&(e.preventDefault(),e.repeat||he("key",{x:.5,y:.5})))});document.addEventListener("keyup",e=>{e.code==="Space"&&u?.id==="key"&&O()});_();})();
