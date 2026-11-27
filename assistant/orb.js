export class AvatarOrb {
  constructor(host, getState) {
    this.host=host;this.getState=getState;this.pointer=[0,0];this.frame=0;
    this.motion=matchMedia('(prefers-reduced-motion: reduce)');
    this.canvas=document.createElement('canvas');this.canvas.setAttribute('aria-hidden','true');host.append(this.canvas);
    const gl=this.gl=this.canvas.getContext('webgl',{alpha:true,antialias:false,premultipliedAlpha:false,powerPreference:'low-power'});
    this.fallback=()=>{this.host.classList.add('orb-fallback');cancelAnimationFrame(this.frame);};
    if(!gl){this.fallback();return;}
    try {
      const shader=(type,source)=>{const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error('shader');return s;};
      this.vs=shader(gl.VERTEX_SHADER,'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}');
      this.fs=shader(gl.FRAGMENT_SHADER,`precision mediump float;
      uniform float t,level,mode;uniform vec2 pointer;varying vec2 uv;
      void main(){
        vec2 p=(gl_FragCoord.xy/vec2(${innerWidth<600?'192.0':'320.0'})-.5)*2.0-pointer*.06;
        float r=length(p), a=atan(p.y,p.x), speed=mode==2.?2.8:.45;
        float pulse=1.+.035*sin(t*1.4)+level*.22;
        float core=r/(.43*pulse);float z=sqrt(max(0.,1.-core*core));
        vec3 col=mix(vec3(.18,.26,.95),vec3(.1,.92,.92),z);
        if(mode==1.)col=vec3(.05,.94,.85);if(mode==2.)col=mix(col,vec3(.64,.3,1.),.5);
        if(mode==4.)col=vec3(.25,1.,.62);if(mode==5.)col=vec3(1.,.25,.39);
        float volume=smoothstep(1.,.87,core)*(.23+.6*z+.18*sin(a*5.+z*15.-t*speed));
        float rim=exp(-abs(core-1.)*35.);
        float ring=exp(-abs(length(vec2(p.x,p.y*2.7))-.72)*80.);
        vec2 q=vec2(p.x*.73-p.y*.68,p.x*.68+p.y*.73);
        ring+=exp(-abs(length(vec2(q.x,q.y*2.5))-.77-level*.06)*85.);
        float arc=exp(-abs(r-.85)*100.)*pow(max(0.,cos(a+t*speed)),8.);
        float glow=exp(-r*r*5.)*.17;
        float particles=0.;
        for(int i=0;i<${innerWidth<600||navigator.hardwareConcurrency<4?12:24};i++){
          float f=float(i),u=f*2.399+t*.13;float rad=.61+.23*sin(f*3.1+t*.2);
          if(mode==2.)rad*=.65+.35*sin(t*2.+f);
          vec2 pos=vec2(cos(u),sin(u))*rad;
          particles+=exp(-length(p-pos)*300.)*.85;
        }
        float v=volume+rim*.5+ring*.26+arc*.55+glow+particles;
        vec3 rgb=col*v+vec3(.65,.8,1.)*pow(max(z,0.),20.)*volume*.5;
        gl_FragColor=vec4(rgb,clamp(v,0.,1.));
      }`);
      const program=this.program=gl.createProgram();gl.attachShader(program,this.vs);gl.attachShader(program,this.fs);gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('link');gl.useProgram(program);
      this.buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]),gl.STATIC_DRAW);
      const pos=gl.getAttribLocation(program,'p');gl.enableVertexAttribArray(pos);gl.vertexAttribPointer(pos,2,gl.FLOAT,false,0,0);
      this.uniforms=Object.fromEntries(['t','level','mode','pointer'].map(k=>[k,gl.getUniformLocation(program,k)]));
      this.canvas.width=this.canvas.height=innerWidth<600?192:320;gl.viewport(0,0,this.canvas.width,this.canvas.height);
      this.move=e=>{const b=this.host.getBoundingClientRect();this.pointer=[(e.clientX-b.x)/b.width-.5,.5-(e.clientY-b.y)/b.height];};
      this.leave=()=>{this.pointer=[0,0];};host.addEventListener('pointermove',this.move);host.addEventListener('pointerleave',this.leave);
      this.visibility=()=>{cancelAnimationFrame(this.frame);if(!document.hidden)this.tick(performance.now());};
      document.addEventListener('visibilitychange',this.visibility);
      this.loss=e=>{e.preventDefault();this.fallback();};this.canvas.addEventListener('webglcontextlost',this.loss);
      this.tick(performance.now());
    }catch{this.fallback();}
  }
  tick(time) {
    if(document.hidden||this.host.hidden)return;
    const {state,level}=this.getState(), gl=this.gl;
    if(!this.host.getClientRects().length || (this.motion.matches && this.lastState===state)){this.frame=requestAnimationFrame(t=>this.tick(t));return;}
    const interval=this.motion.matches?250:33;
    if(time-(this.last||0)<interval){this.frame=requestAnimationFrame(t=>this.tick(t));return;}this.last=time;
    this.host.dataset.state=state;this.lastState=state;
    gl.uniform1f(this.uniforms.t,this.motion.matches?0:time/1000);
    gl.uniform1f(this.uniforms.level,level);gl.uniform1f(this.uniforms.mode,['idle','listening','thinking','speaking','success','error'].indexOf(state));
    gl.uniform2f(this.uniforms.pointer,...this.pointer);gl.drawArrays(gl.TRIANGLES,0,6);
    this.frame=requestAnimationFrame(t=>this.tick(t));
  }
  destroy(){cancelAnimationFrame(this.frame);document.removeEventListener('visibilitychange',this.visibility);this.host.removeEventListener('pointermove',this.move);this.host.removeEventListener('pointerleave',this.leave);if(this.gl){this.gl.deleteBuffer(this.buffer);this.gl.deleteProgram(this.program);this.gl.deleteShader(this.vs);this.gl.deleteShader(this.fs);}this.canvas.remove();}
}
