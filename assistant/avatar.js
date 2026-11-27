import { markdown, routes } from './markdown.js';

const shell=document.createElement('aside');shell.className='ai-shell';shell.setAttribute('aria-label','AI 数字分身');
shell.innerHTML=`
<button class="ai-launch" aria-label="打开 AI 数字分身" aria-haspopup="dialog"><div class="ai-orb orb-fallback"></div><span>AI 导览</span></button>
<button class="ai-restore" hidden>重新启用 AI</button>
<dialog class="ai-panel" aria-labelledby="ai-title">
 <header class="ai-top"><div><div class="ai-kicker">M / DIGITAL COMPANION</div><h2 class="ai-title" id="ai-title">Murphy · 导航核心</h2></div><div class="ai-tools"><button class="ai-icon ai-settings-toggle" aria-label="助手设置">⚙</button><button class="ai-icon ai-expand" aria-label="切换沉浸模式" aria-pressed="false">⛶</button><button class="ai-icon ai-minimize" aria-label="收起面板">−</button><button class="ai-icon ai-close" aria-label="关闭数字分身">×</button></div></header>
 <section class="ai-settings" hidden><p>对话只保存在当前页面内存，刷新即清除。</p><label>访客口令<input type="password" class="ai-token" autocomplete="off" placeholder="仅后端启用口令时填写"></label><p class="ai-capabilities"></p><button class="ai-secondary ai-reconnect">重新连接</button></section>
 <div class="ai-stage"><div class="ai-orb-slot"></div><div><div class="ai-caption">CONTEXT / MURPHY</div><p class="ai-status" role="status" aria-live="polite">正在检查连接</p></div></div>
 <div class="ai-log" role="log" aria-label="聊天记录" aria-live="off"><div class="ai-welcome"><div class="ai-kicker">STRUCTURE × INTELLIGENCE</div><h3>从一个问题，<br>开始探索。</h3><p>我是本站的 AI 导览助手。可以聊聊 Murphy 的机械项目、科学交流，或帮你找到站内内容。</p><div class="ai-prompts"><button class="ai-chip">介绍这个网站</button><button class="ai-chip">他在捕鱼达人里做了什么？</button><button class="ai-chip" data-route="#experience">浏览项目与经历 ↗</button></div></div></div>
 <p class="ai-alert" role="alert"></p>
 <div class="ai-bottom"><form class="ai-form"><label class="ai-sr" for="ai-input">输入你的问题</label><textarea id="ai-input" rows="2" maxlength="4000" placeholder="问我关于这个网站的事…"></textarea><button class="ai-send" aria-label="发送" type="submit">↑</button></form>
 <div class="ai-foot"><button class="ai-record" type="button">◉ 录音</button><button class="ai-stop" type="button" hidden>停止生成</button><button class="ai-retry" type="button" hidden>重试</button><button class="ai-regenerate" type="button">重新生成</button><button class="ai-clear" type="button">清空对话</button></div>
 <div class="ai-voice"><button class="ai-play" type="button">朗读回复</button><button class="ai-pause" type="button">暂停</button><button class="ai-audio-stop" type="button">停止</button><button class="ai-mute" type="button" aria-pressed="false">静音</button><label>音量 <input class="ai-volume" aria-label="语音音量" type="range" min="0" max="1" step="0.05" value="0.8"></label><label>声音 <select class="ai-voice-select" aria-label="语音角色"></select></label></div>
 <p class="ai-disclosure">AI 生成内容，请核实。仅发送对话及本站公开摘要；点击录音会将录音交给配置的语音服务。录音结束后请确认文字再发送。非全双工语音。</p></div>
</dialog><div class="ai-sr ai-announcement" aria-live="polite"></div>`;
document.body.append(shell);
const $=s=>shell.querySelector(s), panel=$('.ai-panel'), input=$('#ai-input'), log=$('.ai-log'), orbHost=$('.ai-orb');
let state='idle', messages=[], generation=0, controller, config={}, opened=false, orb, orbPromise, statusTimer, permissionPending=false;
let recorder, micStream, micContext, analyser, micTimer, recordEpoch=0, recordSize=0;
let audio, audioContext, audioAnalyser, audioURL, speechEpoch=0, speechController, speaking=false;
const apiPath=window.MURPHY_ASSISTANT?.apiPath||'/api/assistant/';
const base=String(window.MURPHY_ASSISTANT?.apiBase||'').replace(/\/$/,'');
if(base && !(new URL(base)).protocol.startsWith('http'))throw Error('无效 API 地址');
const headers=()=>({'X-Assistant-Token':$('.ai-token').value});
function status(next,text){clearTimeout(statusTimer);state=next;$('.ai-status').dataset.state=next;orbHost.dataset.state=next;$('.ai-status').textContent=text||({idle:config.chat?'待机 · 可以提问':'AI 服务未配置',listening:'麦克风已启用 · 再点结束',thinking:'正在思考',speaking:'正在朗读',success:'已完成',error:'遇到问题'}[next]);}
function error(e){status('error');$('.ai-alert').textContent=e.message||'操作失败，请重试';$('.ai-retry').hidden=false;}
function success(text){status('success',text);statusTimer=setTimeout(()=>status('idle'),900);}
function level(){const a=state==='listening'?analyser:state==='speaking'&&speaking?audioAnalyser:null;if(!a)return 0;const b=new Uint8Array(a.fftSize);a.getByteTimeDomainData(b);let sum=0;for(const v of b)sum+=(v-128)**2;return Math.min(1,Math.sqrt(sum/b.length)/35);}
function initOrb(){return orbPromise ||= (async()=>{const {AvatarOrb}=await import('./orb.js');orbHost.classList.remove('orb-fallback');orb=new AvatarOrb(orbHost,()=>({state,level:level()}));})();}
async function api(path,options={}){
  const r=await fetch(base+apiPath+path,{...options,headers:{...headers(),...options.headers}});
  if(!r.ok){let data;try{data=await r.json();}catch{}throw Error(data?.error||`请求失败 (${r.status})`);}return r;
}
async function connect(){
  try{config=await (await api('config')).json();$('.ai-title').textContent=config.name;
    $('.ai-capabilities').textContent=`AI：${config.chat?'已配置':'未配置'} · 识别：${config.stt?'已配置':'未配置'} · 朗读：${config.tts?'已配置':'未配置'}`;
    const select=$('.ai-voice-select');select.replaceChildren();for(const v of config.voices){const o=document.createElement('option');o.value=o.textContent=v;select.append(o);}
    $('.ai-record').disabled=!config.stt||!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder;
    $('.ai-play').disabled=!config.tts;
    status('idle');if(!config.chat)$('.ai-alert').textContent='尚未配置模型服务。可以浏览站内项目；AI 与语音功能需站主配置后端。';else $('.ai-alert').textContent='';
  }catch(e){config={};$('.ai-record').disabled=true;$('.ai-play').disabled=true;error(Error('无法连接助手后端。GitHub Pages 需在配置文件中填写独立后端地址。'));}
}
function open(){panel.show();opened=true;$('.ai-launch').hidden=true;$('.ai-restore').hidden=true;$('.ai-orb-slot').append(orbHost);initOrb().catch(()=>orbHost.classList.add('orb-fallback'));input.focus();}
function close(disable=false){stop();stopRecording(true);stopSpeech();status('idle');panel.close();opened=false;panel.classList.remove('ai-full');$('.ai-expand').setAttribute('aria-pressed','false');$('.ai-launch').prepend(orbHost);$('.ai-launch').hidden=disable;$('.ai-restore').hidden=!disable;(disable?$('.ai-restore'):$('.ai-launch')).focus();}
$('.ai-launch').onclick=open;$('.ai-restore').onclick=open;$('.ai-minimize').onclick=()=>close();$('.ai-close').onclick=()=>close(true);
$('.ai-settings-toggle').onclick=()=>{$('.ai-settings').hidden=!$('.ai-settings').hidden;};
$('.ai-reconnect').onclick=connect;
$('.ai-expand').onclick=()=>{$('.ai-expand').setAttribute('aria-pressed',String(panel.classList.toggle('ai-full')));};
panel.addEventListener('cancel',e=>{e.preventDefault();if(panel.classList.contains('ai-full')){panel.classList.remove('ai-full');$('.ai-expand').setAttribute('aria-pressed','false');}else close();});
panel.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();if(panel.classList.contains('ai-full')){panel.classList.remove('ai-full');$('.ai-expand').setAttribute('aria-pressed','false');}else close();return;}if(e.key==='Tab'){const els=[...panel.querySelectorAll('button,input,textarea,select,a[href]')].filter(x=>!x.disabled&&x.getClientRects().length);if(e.shiftKey&&document.activeElement===els[0]){e.preventDefault();els.at(-1).focus();}else if(!e.shiftKey&&document.activeElement===els.at(-1)){e.preventDefault();els[0].focus();}}});
shell.addEventListener('click',e=>{const route=e.target.closest('[data-route],.ai-message a')?.getAttribute('data-route')||e.target.closest('.ai-message a')?.getAttribute('href');if(route){e.preventDefault();if(routes.has(route)&&document.querySelector(route)){close();location.hash=route;document.querySelector(route).scrollIntoView();}}});
$('.ai-prompts').addEventListener('click',e=>{const b=e.target.closest('button');if(b&&!b.dataset.route){input.value=b.textContent;send();}});
function bubble(role,text){const node=document.createElement('article');node.className='ai-message '+role;const label=document.createElement('div');label.className='ai-message-label';label.textContent=role==='user'?'YOU':'AI / MURPHY';const content=document.createElement('div');markdown(text,content);node.append(label,content);log.append(node);log.scrollTop=log.scrollHeight;return {node,content};}
function busy(on){$('.ai-send').disabled=on;$('.ai-stop').hidden=!on;$('.ai-regenerate').disabled=on;}
function stop(){generation++;controller?.abort();controller=null;busy(false);if(state==='thinking')status('idle','生成已停止');}
$('.ai-stop').onclick=stop;
async function send(regenerate=false){
  if(controller||permissionPending||recorder?.state==='recording')return;
  const text=input.value.trim();if(!regenerate&&!text)return;
  if(!config.chat){error(Error('AI 服务尚未配置，请先配置服务端的模型名称和密钥。'));return;}
  stopSpeech();$('.ai-alert').textContent='';$('.ai-retry').hidden=true;$('.ai-welcome')?.remove();
  if(regenerate){while(messages.at(-1)?.role==='assistant'){messages.pop();log.lastElementChild?.remove();}if(!messages.length)return;}
  else {if(messages.at(-1)?.role==='user'){messages.pop();log.lastElementChild?.remove();}messages.push({role:'user',content:text});bubble('user',text);input.value='';}
  const id=++generation;controller=new AbortController();const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(70000)]);busy(true);status('thinking');const {node,content}=bubble('assistant','');let output='',done=false;
  try {
    const route=routes.has(location.hash)?location.hash:'#home';
    const r=await api('chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({messages:messages.slice(-19),context:{route}}),signal});
    const reader=r.body.getReader(), decoder=new TextDecoder();let buffer='';
    while(true){const part=await reader.read();if(id!==generation)break;if(part.done)break;buffer+=decoder.decode(part.value,{stream:true});let split;
      while((split=buffer.indexOf('\n\n'))>=0){const frame=buffer.slice(0,split);buffer=buffer.slice(split+2);const data=frame.split('\n').find(l=>l.startsWith('data:'));if(!data)continue;const event=JSON.parse(data.slice(5));if(event.type==='error')throw Error(event.message);if(event.type==='done')done=true;if(event.type==='delta'){output+=event.text;const follow=log.scrollHeight-log.scrollTop-log.clientHeight<90;markdown(output,content);if(follow)log.scrollTop=log.scrollHeight;}}
    }
    if(id!==generation)return;
    if(!done||!output.trim())throw Error('回复未完整返回，请重新生成');
    messages.push({role:'assistant',content:output});$('.ai-announcement').textContent='AI 已完成回复';success('回复完成');
  }catch(e){if(id===generation&&e.name!=='AbortError')error(e);}
  finally{if(id===generation){controller=null;busy(false);}if(!done){if(output){const note=document.createElement('small');note.textContent='（未完成，未加入后续上下文）';node.append(note);node.dataset.partial='true';}else node.remove();}}
}
$('.ai-form').onsubmit=e=>{e.preventDefault();send();};input.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();send();}});
function regenerate(){log.querySelectorAll('[data-partial]').forEach(n=>n.remove());send(true);}
$('.ai-regenerate').onclick=regenerate;$('.ai-retry').onclick=()=>{if(messages.length)regenerate();else connect();};
$('.ai-clear').onclick=()=>{if(messages.length&&!confirm('清空当前页面内存中的对话？'))return;stop();stopRecording(true);stopSpeech();messages=[];log.replaceChildren();$('.ai-alert').textContent='';$('.ai-retry').hidden=true;status('idle');input.value='';};

function cleanupMic(){clearTimeout(micTimer);micStream?.getTracks().forEach(t=>t.stop());micStream=null;micContext?.close().catch(()=>{});micContext=null;analyser=null;$('.ai-record').classList.remove('active');$('.ai-record').textContent='◉ 录音';}
function stopRecording(discard=false){if(discard)recordEpoch++;if(recorder?.state==='recording')recorder.stop();cleanupMic();permissionPending=false;}
async function record(){
  if(recorder?.state==='recording'){stopRecording();return;}
  if(controller||permissionPending)return;
  if(!isSecureContext){error(Error('录音需要 HTTPS 或 localhost'));return;}
  stopSpeech();$('.ai-alert').textContent='';const epoch=++recordEpoch;permissionPending=true;$('.ai-record').disabled=true;
  try {
    const stream=await navigator.mediaDevices.getUserMedia({audio:true});
    if(epoch!==recordEpoch||!opened){stream.getTracks().forEach(t=>t.stop());return;}
    micStream=stream;micContext=new AudioContext();await micContext.resume();if(epoch!==recordEpoch||!opened){cleanupMic();return;}analyser=micContext.createAnalyser();analyser.fftSize=256;micContext.createMediaStreamSource(stream).connect(analyser);
    const type=['audio/webm;codecs=opus','audio/mp4','audio/ogg;codecs=opus'].find(t=>MediaRecorder.isTypeSupported(t));
    if(!type)throw Error('该浏览器没有可用录音格式');
    recorder=new MediaRecorder(stream,{mimeType:type});const chunks=[];recordSize=0;
    recorder.ondataavailable=e=>{if(e.data.size){recordSize+=e.data.size;chunks.push(e.data);if(recordSize>4*1024*1024){recordEpoch++;stopRecording(true);error(Error('录音超过 4MB，请缩短后重录'));}}};
    recorder.onstop=async()=>{
      cleanupMic();if(epoch!==recordEpoch)return;status('thinking','正在识别录音');const id=++generation;controller=new AbortController();busy(true);
      try{const r=await api('stt',{method:'POST',headers:{'Content-Type':type},body:new Blob(chunks,{type}),signal:controller.signal});const {text}=await r.json();if(id!==generation)return;input.value=text;input.focus();success('已识别 · 请确认文字后发送');}
      catch(e){if(id===generation&&e.name!=='AbortError')error(e);}
      finally{if(id===generation){controller=null;busy(false);}}
    };
    recorder.onerror=()=>{stopRecording(true);error(Error('录音中断，请重新录音'));};
    recorder.start(500);status('listening');$('.ai-record').classList.add('active');$('.ai-record').textContent='■ 结束录音';micTimer=setTimeout(()=>stopRecording(),55000);
  }catch(e){cleanupMic();if(epoch===recordEpoch)error(Error(e.name==='NotAllowedError'?'麦克风权限未获准，可改用文字':e.message));}
  finally{permissionPending=false;$('.ai-record').disabled=!config.stt;}
}
$('.ai-record').onclick=record;
function stopSpeech(){speechEpoch++;speechController?.abort();speechController=null;speaking=false;if(audio){audio.pause();audio.removeAttribute('src');audio.load();}if(audioURL)URL.revokeObjectURL(audioURL);audioURL=null;$('.ai-pause').textContent='暂停';if(state==='speaking')status('idle');}
async function play(){
  if(controller||recorder?.state==='recording'||permissionPending)return;
  const text=messages.findLast(m=>m.role==='assistant')?.content;if(!text){error(Error('先完成一条 AI 回复，再选择朗读'));return;}
  stopSpeech();const epoch=speechEpoch; speechController=new AbortController();const signal=speechController.signal;
  try {
    audioContext ||= new AudioContext();await audioContext.resume();if(epoch!==speechEpoch)return;
    if(!audio){audio=new Audio();const source=audioContext.createMediaElementSource(audio);audioAnalyser=audioContext.createAnalyser();audioAnalyser.fftSize=256;source.connect(audioAnalyser);audioAnalyser.connect(audioContext.destination);}
    const plain=text.replace(/\[([^\]]+)\]\([^)]+\)/g,'$1').replace(/[#*`]/g,'').slice(0,6000);
    const parts=plain.match(/[^。！？.!?\n]{1,500}[。！？.!?\n]?/g)||[plain];
    const synth=async part=>{const r=await api('tts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:part,voice:$('.ai-voice-select').value}),signal});return r.blob();};
    status('thinking','正在准备语音');let pending=synth(parts[0]);
    for(let i=0;i<parts.length;i++){
      const blob=await pending;if(epoch!==speechEpoch)return;
      // Prebuffer only the next sentence. Convert rejection to a value until awaited.
      if(i+1<parts.length)pending=synth(parts[i+1]).then(value=>({value}),error=>({error}));
      audioURL=URL.createObjectURL(blob);audio.src=audioURL;audio.volume=Number($('.ai-volume').value);audio.muted=$('.ai-mute').getAttribute('aria-pressed')==='true';
      await new Promise((resolve,reject)=>{
        const ended=()=>{clean();resolve();},failed=()=>{clean();reject(Error('语音播放失败'));},aborted=()=>{clean();resolve();};
        const clean=()=>{audio.removeEventListener('ended',ended);audio.removeEventListener('error',failed);signal.removeEventListener('abort',aborted);};
        audio.addEventListener('ended',ended,{once:true});audio.addEventListener('error',failed,{once:true});signal.addEventListener('abort',aborted,{once:true});
        audio.play().then(()=>{if(epoch===speechEpoch){speaking=true;status('speaking');}else audio.pause();}).catch(e=>{clean();reject(e);});
      });
      speaking=false;URL.revokeObjectURL(audioURL);audioURL=null;if(epoch!==speechEpoch)return;
      if(i+1<parts.length){const result=await pending;if(result.error)throw result.error;pending=Promise.resolve(result.value);status('thinking','正在缓冲下一句');}
    }
    success('朗读完成');
  }catch(e){if(epoch===speechEpoch&&e.name!=='AbortError')error(e);}
}
$('.ai-play').onclick=play;$('.ai-audio-stop').onclick=stopSpeech;
$('.ai-pause').onclick=()=>{if(!audio?.src)return;if(audio.paused){audio.play().then(()=>{speaking=true;status('speaking');$('.ai-pause').textContent='暂停';}).catch(error);}else{audio.pause();speaking=false;status('idle','朗读已暂停');$('.ai-pause').textContent='继续';}};
$('.ai-mute').onclick=()=>{const mute=$('.ai-mute').getAttribute('aria-pressed')!=='true';$('.ai-mute').setAttribute('aria-pressed',String(mute));$('.ai-mute').textContent=mute?'取消静音':'静音';if(audio)audio.muted=mute;};
$('.ai-volume').oninput=()=>{if(audio)audio.volume=Number($('.ai-volume').value);};$('.ai-voice-select').onchange=stopSpeech;
document.addEventListener('visibilitychange',()=>{if(document.hidden){stopRecording(true);stopSpeech();if(state==='listening')status('idle','录音已停止');}});
document.querySelector('#feedback-dialog')?.addEventListener('toggle',()=>{if(document.querySelector('#feedback-dialog').open&&opened)close();});
addEventListener('pagehide',()=>{stop();stopRecording(true);stopSpeech();audioContext?.close();orb?.destroy();},{once:true});
connect();(window.requestIdleCallback||((f)=>setTimeout(f,600)))(()=>initOrb().catch(()=>{}));
