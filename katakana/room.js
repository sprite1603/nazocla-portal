// 部屋の同期。暗号化した状態を Apps Script(dev/gas/Katakana.gs)に置き、各自が約1秒ごとに確認する
{
const API="https://script.google.com/macros/s/AKfycbzgDlcnqYNxa9uZOt7Rlr4Wib-vWWf36OISbYH7t-4DcbW4lU3bhdz3bJaHOTddHQ7khA/exec";
const ABC='ABCDEFGHJKLMNPQRSTUVWXYZ23456789',MY='自分のお題';
const $=i=>document.getElementById(i),esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const get=(k,s=localStorage)=>{try{return s.getItem(k)}catch(e){return null}},put=(k,v,s=localStorage)=>{try{s.setItem(k,v)}catch(e){}};
const rstr=n=>[...crypto.getRandomValues(new Uint8Array(n))].map(x=>ABC[x%32]).join('');
let me=get('nk_id',sessionStorage)||get('nk_id')||rstr(10);if(!get('nk_id'))put('nk_id',me);
// 同じブラウザの別のタブが使っている番号なら、別の人として入る
const hold=id=>new Promise(ok=>{if(!navigator.locks)return ok(true);navigator.locks.request('nk_'+id,{ifAvailable:true},l=>{ok(!!l);return l?new Promise(()=>{}):null}).catch(()=>ok(true))});
const ready=(async()=>{if(!await hold(me)){me=rstr(10);hold(me)}put('nk_id',me,sessionStorage)})();
const face=`<svg viewBox="0 0 240 200" aria-hidden="true"><path d="M40 14h160a30 30 0 0 1 30 30v84a30 30 0 0 1-30 30h-78l-42 36 4-36H40a30 30 0 0 1-30-30V44a30 30 0 0 1 30-30z" fill="#152a9c" transform="translate(5 6)"/><path d="M40 10h160a30 30 0 0 1 30 30v84a30 30 0 0 1-30 30h-78l-42 36 4-36H40a30 30 0 0 1-30-30V40a30 30 0 0 1 30-30z" fill="var(--f,#ffd21f)"/><circle cx="76" cy="62" r="17" fill="#fff"/><circle cx="164" cy="62" r="17" fill="#fff"/><circle cx="81" cy="64" r="9" fill="#1b1a22"/><circle cx="159" cy="64" r="9" fill="#1b1a22"/><path d="M58 36l30 6M182 36l-30 6" stroke="#1b1a22" stroke-width="7" stroke-linecap="round"/><circle cx="48" cy="92" r="11" fill="#ff9a5c"/><circle cx="192" cy="92" r="11" fill="#ff9a5c"/><ellipse cx="120" cy="110" rx="34" ry="22" fill="#8d1519"/><path d="M78 88l84 44M162 88l-84 44" stroke="#9f9bb0" stroke-width="20"/><path d="M78 86l84 44M162 86l-84 44" stroke="#fff" stroke-width="18"/></svg>`;
$('art').innerHTML=face.replace('viewBox','style="--f:#fff" viewBox');

let R=null,M={},room=null,code='',key=null,joined=0,open=false,buzz=[],bq=-1,online=false,fired=-1;
// ---- 通信 ----
const te=new TextEncoder(),td=new TextDecoder();
async function derive(c){
  const k=await crypto.subtle.importKey('raw',te.encode(c),'PBKDF2',false,['deriveBits']);
  const b=new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:te.encode('nokatakana-v1'),iterations:100000},k,384));
  key=await crypto.subtle.importKey('raw',b.slice(0,32),'AES-GCM',false,['encrypt','decrypt']);
  return [...b.slice(32)].map(x=>x.toString(16).padStart(2,'0')).join('');
}
const enc=async o=>{const iv=crypto.getRandomValues(new Uint8Array(12)),d=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},key,te.encode(JSON.stringify(o))));let s='';for(const x of [...iv,...d])s+=String.fromCharCode(x);return btoa(s)};
const dec=async t=>{try{const p=Uint8Array.from(atob(t),c=>c.charCodeAt(0));return JSON.parse(td.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:p.slice(0,12)},key,p.slice(12))))}catch(e){return null}};
// 1つの部屋とのやりとり。書き込みは queue にためて、次の問い合わせと一緒に送る
async function post(rm,items){
  const set=[];
  for(const i of items)set.push({t:i.t,p:i.o===null?null:await enc(i.o),rev:i.t==='state'?i.o.rev:0});
  const ab=new AbortController(),to=setTimeout(()=>ab.abort(),20000);
  try{
    const r=await fetch(API,{method:'POST',body:JSON.stringify({action:'kt',r:rm.id,v:rm.v,set}),signal:ab.signal}),j=await r.json();
    if(!j.ok)throw new Error(j.error||'error');
    return j;
  }finally{clearTimeout(to)}
}
async function take(rm,j){
  if(j.none){ // サーバーから消えていたら、手元の内容で作り直す
    rm.v=0;if(joined&&R&&!rm.queue.length)rm.queue.push({t:'state',o:R},{t:'p/'+me,o:M[me]});
    return;
  }
  rm.v=j.v;if(!j.m)return;
  const m={},ev=[];let st=null;
  for(const t in j.m){const o=await dec(j.m[t]);if(!o)continue;if(t==='state')st=o;else if(t.startsWith('p/'))m[t.slice(2)]=o}
  for(const p of j.e||[]){const o=await dec(p);if(o)ev.push(o)}
  if(rm!==room)return;
  if(st&&!rm.queue.some(i=>i.t==='state'))R=st;
  if(joined&&!m[me]&&!rm.queue.some(i=>i.t==='p/'+me)){if(j.x?.['p/'+me])return quit('部屋から外れました。');rm.queue.push({t:'p/'+me,o:M[me]})}
  if(joined&&!m[me]&&M[me])m[me]=M[me];
  M=m;
  if(bq!==R?.q)render();
  for(const o of ev)if(R&&o.q===R.q&&!buzz.some(b=>b.id===o.id&&b.k===o.k)){
    buzz.push(o);
    if(R.turn===me){buzzNoise(o.k==='f'?300:900);try{navigator.vibrate?.(120)}catch(e){}}
  }
  render();
}
async function loop(rm){
  let bad=0;
  while(rm===room){
    const items=rm.queue.splice(0);
    try{
      const j=await post(rm,items);if(rm!==room)return;
      bad=0;if(!online){online=true;render()}
      await take(rm,j);
    }catch(e){
      if(rm!==room)return;
      const later=new Set(rm.queue.filter(i=>i.t!=='e').map(i=>i.t));
      rm.queue.unshift(...items.filter(i=>!later.has(i.t)));
      if(++bad>1&&online){online=false;render()}
    }
    if(rm!==room)return;
    if(!rm.queue.length||bad)await new Promise(r=>{rm.kick=r;setTimeout(r,bad?2000:document.hidden?6000:900)});
  }
}
const send=(t,o)=>{
  if(!room)return;
  if(t!=='e')room.queue=room.queue.filter(i=>i.t!==t);
  room.queue.push({t,o});room.kick?.();
};
const NG='通信できませんでした。電波を確認して、もう一度押してください。';
async function enter(c0,name){
  await ready;
  const create=!c0;
  if(!create&&!/^[A-Z2-9]{6}$/.test(c0))throw '部屋番号が違うようです。';
  code=c0||rstr(6);
  const rm=room={id:await derive(code),v:0,queue:[],kick:null};
  const old=(get('nk_j')||'').split(':'),j0=(old[0]===code+me&&+old[1])||Date.now();
  if(create){
    R={rev:1,by:me,host:me,turn:me,s:{},used:[],hist:[],q:0,win:0,msg:'',cfg:{g:Object.keys(W),d:'どちらも',t:60,b:'ときどき',goal:10,mine:''}};
    draw(R);
  }else{
    let j;try{j=await post(rm,[])}catch(e){throw NG}
    await take(rm,j);
    if(!R)throw 'その番号の部屋が見つかりません。';
  }
  joined=j0;M[me]={n:name,j:joined};put('nk_j',code+me+':'+joined);
  const first=[{t:'p/'+me,o:M[me]}];if(create)first.unshift({t:'state',o:R});
  let j;try{j=await post(rm,first)}catch(e){throw NG}
  online=true;await take(rm,j);loop(rm);
  put('nk_in',code,sessionStorage);history.replaceState(null,'','#'+code);
  $('home').hidden=true;$('app').hidden=false;wake();render();
  if(create)roomSheet();
}
function quit(msg=''){
  room=null;joined=0;R=null;M={};buzz=[];bq=-1;open=false;
  put('nk_in','',sessionStorage);history.replaceState(null,'',location.pathname);
  document.querySelectorAll('dialog[open]').forEach(d=>d.close());
  $('app').hidden=true;$('net').hidden=true;$('home').hidden=false;$('err').textContent=msg;
}
// ---- ゲーム ----
const rnd=a=>a[Math.floor(Math.random()*a.length)];
const pool=c=>{
  const r=[];
  for(const g of c.g)if(W[g])W[g].forEach((t,i)=>{if(c.d==='どちらも'||(c.d==='やさしい')===(i===0))r.push(...t.split(' '))});
  if(c.g.includes(MY))r.push(...c.mine.split('\n').map(x=>x.trim()).filter(Boolean));
  return [...new Set(r)];
};
function draw(r){
  let p=pool(r.cfg);if(!p.length)p=pool({g:Object.keys(W),d:'どちらも',mine:''});
  let q=p.filter(w=>!r.used.includes(w));
  if(!q.length){r.used=r.used.filter(w=>!p.includes(w));q=p.length>1?p.filter(w=>w!==r.word):p}
  r.word=rnd(q);r.used.push(r.word);
  r.bind=r.cfg.b==='毎回'||(r.cfg.b==='ときどき'&&Math.random()<.34)?rnd(B):'';
  r.seen=false;r.end=0;r.q++;
}
const ids=()=>Object.keys(M).sort((a,b)=>M[a].j-M[b].j||(a<b?-1:1));
const nm=id=>M[id]?.n||'いない人';
const act=fn=>{
  if(!R||!online)return;
  const r=structuredClone(R);fn(r);r.rev++;r.by=me;R=r;send('state',R);render();
};
const snap=r=>{r.hist.push({s:{...r.s},turn:r.turn,word:r.word,bind:r.bind,msg:r.msg,left:r.end?Math.max(0,r.end-Date.now()):0});r.hist=r.hist.slice(-8)};
const advance=(r,msg)=>{
  const l=ids(),i=l.indexOf(r.turn);
  r.msg=`「${r.word}」 ${msg}`;r.turn=l[(i+1)%l.length];
  if(r.cfg.goal&&l.some(x=>(r.s[x]||0)>=r.cfg.goal))r.win=1;
  draw(r);
};
// ---- 表示 ----
let ac=null;
addEventListener('pointerdown',()=>{try{ac=ac||new (window.AudioContext||window.webkitAudioContext)();ac.resume()}catch(e){}});
const buzzNoise=(f,d=0)=>{if(!ac)return;const o=ac.createOscillator(),g=ac.createGain(),t=ac.currentTime+d;o.frequency.value=f;o.connect(g).connect(ac.destination);g.gain.setValueAtTime(.2,t);g.gain.exponentialRampToValueAtTime(.001,t+.18);o.start(t);o.stop(t+.2)};
function clock(){
  const t=$('time');if(!t||!R?.cfg.t)return;
  const r=Math.min(R.cfg.t,Math.max(0,R.end?(R.end-Date.now())/1000:0));
  t.className=r<=10?'low':'';t.firstElementChild.style.transform=`scaleX(${r/R.cfg.t})`;
  const s=r>0?'残り'+Math.ceil(r)+'秒':'時間切れ';
  if(t.lastElementChild.textContent!==s)t.lastElementChild.textContent=s;
  if(r<=0&&fired!==R.q){if(R.end&&Date.now()-R.end<3000){[0,.22,.44].forEach(d=>buzzNoise(780,d));try{navigator.vibrate?.([200,100,300])}catch(e){}}fired=R.q}
  if(r>0&&fired===R.q)fired=-1;
}
setInterval(()=>{if(R?.seen)clock()},200);
function render(){
  if(!R||!joined)return;
  if(bq!==R.q){bq=R.q;buzz=[];open=false;if($('dPick').open)$('dPick').close()}
  const l=ids(),mine=R.turn===me,gone=!M[R.turn],c=$('card');
  $('net').hidden=online;
  $('scores').innerHTML=l.map(i=>`<button data-i="${esc(i)}" class="${i===R.turn?'on':''}"><span>${esc(M[i].n)}${i===me?'（あなた）':''}</span><b>${+R.s[i]||0}</b></button>`).join('');
  $('scores').querySelector('.on')?.scrollIntoView({block:'nearest',inline:'center'});
  const show=mine&&open&&R.seen,timer=R.cfg.t?'<div id="time"><i></i><span></span></div>':'<div></div>';
  const bz=`<div id="buzz">${buzz.map(b=>`<span class="${b.k==='f'?'f':''}">${esc(nm(b.id))}：${b.k==='f'?'カタカナ言った！':'わかった！'}</span>`).join('')}</div>`;
  const bind=R.bind&&R.seen?`<div id="bind">${esc(R.bind)}</div>`:'';
  c.className=show?'':mine?'back':'back wait';
  if(show){
    c.innerHTML=timer+`<div class="big" id="word"></div><div>${bz}${bind}<small>タップで隠す</small></div>`;
    $('word').textContent=R.word;$('word').style.setProperty('--n',Math.max(4,[...R.word].length+.3));
  }else{
    const sub=l.length<2?'「部屋」から、ほかの人を呼んでください':gone?'説明する人がいません':mine?'タップでお題を見る':R.seen?'説明を聞いて当てよう':'お題を見るのを待っています';
    c.innerHTML=(R.seen?timer:`<small>${R.msg?esc(R.msg):'ようこそ'}</small>`)+face+`<div>${R.seen?bz+bind:''}<div class="big" id="who">${mine?'あなた':esc(nm(R.turn))}の番</div>${sub}</div>`;
  }
  clock();
  const did=k=>buzz.some(b=>b.id===me&&b.k===k)?'disabled':'';
  $('act').innerHTML=gone?'<button class="ok" data-a="take">自分が説明する</button>'
    :mine?(R.seen?'<button class="ok" data-a="ok">正解</button><button class="ng" data-a="ng">カタカナ言った</button><button data-a="skip">パス</button>':'<button data-a="redraw" style="grid-column:1/-1">お題を引き直す</button>')
    :R.seen?`<button class="ok" data-a="b" ${did('b')}>わかった！</button><button class="ng" data-a="f" style="grid-column:1/-1" ${did('f')}>カタカナ言った！</button>`:'<p>始まるまでお待ちください</p>';
  $('undo').disabled=!R.hist.length;
  document.querySelectorAll('#act button,#undo').forEach(b=>{if(!online)b.disabled=true});
  if(R.win&&!$('dWin').open){
    const r=[...l].sort((a,b)=>(R.s[b]||0)-(R.s[a]||0)),t=r.filter(x=>(R.s[x]||0)===(R.s[r[0]]||0));
    $('winT').textContent=t.map(nm).join('と')+(t.length>1?'の同点優勝':'の勝ち');
    $('winL').innerHTML=r.map(x=>`<div class="rank"><span>${esc(nm(x))}</span><b>${+R.s[x]||0}点</b></div>`).join('');
    document.querySelectorAll('dialog[open]').forEach(d=>d.close());$('dWin').showModal();
  }
  if(!R.win&&$('dWin').open)$('dWin').close();
  if($('dRoom').open)members();
}
$('dWin').addEventListener('cancel',e=>e.preventDefault());
function pick(title,list,fn){
  const q=R.q;
  $('pickT').textContent=title;
  $('pickL').innerHTML=list.map(([v,t])=>`<button data-i="${esc(v)}">${esc(t)}</button>`).join('')+'<button style="background:none;color:#5c586b">やめる</button>';
  $('pickL').onclick=e=>{const b=e.target.closest('button');if(!b)return;$('dPick').close();if(b.dataset.i&&R.q===q)fn(b.dataset.i)};
  $('dPick').showModal();
}
const others=k=>{const f=buzz.filter(b=>b.k===k&&M[b.id]).map(b=>b.id);return [...f,...ids().filter(i=>!f.includes(i))].filter(i=>i!==me).map(i=>[i,nm(i)+(f.includes(i)?'（押した）':'')])};
$('card').onclick=()=>{
  if(!R||R.turn!==me)return;
  if(ids().length<2)return roomSheet();
  open=!open;
  if(!R.seen){open=true;act(r=>{r.seen=true;r.end=r.cfg.t?Date.now()+r.cfg.t*1000:0})}else render();
};
$('act').onclick=e=>{
  const a=e.target.closest('button')?.dataset.a;if(!a||!online)return;
  if(a==='redraw')act(draw);
  if(a==='take')act(r=>{r.turn=me;draw(r)});
  if(a==='skip')act(r=>{snap(r);advance(r,'パス')});
  if(a==='ok')pick('だれが当てた？',others('b'),i=>act(r=>{snap(r);r.s[i]=(r.s[i]||0)+1;r.s[me]=(r.s[me]||0)+1;advance(r,nm(i)+'が正解')}));
  if(a==='ng')pick('だれが気づいた？',others('f'),i=>act(r=>{snap(r);r.s[i]=(r.s[i]||0)+1;r.s[me]=Math.max(0,(r.s[me]||0)-1);advance(r,nm(i)+'がカタカナを指摘')}));
  if(a==='b'||a==='f'){const o={id:me,k:a,q:R.q};buzz.push(o);send('e',o);render()}
};
$('undo').onclick=()=>act(r=>{const h=r.hist.pop();if(!h)return;Object.assign(r,{s:h.s,turn:h.turn,word:h.word,bind:h.bind,msg:h.msg,seen:true,win:0,end:h.left?Date.now()+h.left:0});r.q++});
$('scores').onclick=e=>{const i=e.target.closest('button')?.dataset.i;if(!i||i===R.turn)return;pick('説明する人を代わる？',[[i,nm(i)+'の番にする']],()=>act(r=>{r.turn=i;draw(r)}))};
$('again').onclick=()=>act(r=>{r.win=0;r.s={};r.hist=[];r.msg=''});
$('cont').onclick=()=>act(r=>{r.win=0;r.cfg.goal=0});
// ---- 部屋の画面 ----
let C=null,dirty=false;
const link=()=>location.origin+location.pathname+'#'+code;
const boss=()=>R.host===me||!M[R.host];
function members(){
  $('mem').innerHTML=ids().map(i=>`<div class="rank"><span>${esc(nm(i))}${i===R.host?'（部屋を作った人）':''}</span>${boss()&&i!==me?`<button data-i="${esc(i)}">外す</button>`:''}</div>`).join('');
  $('cfg').hidden=!boss();$('notHost').hidden=boss();
}
const opts=(id,list,cur,fn)=>{$(id).innerHTML=list.map(([l,v],i)=>`<button data-i="${i}" aria-pressed="${cur(v)}">${l}</button>`).join('');$(id).onclick=e=>{const b=e.target.closest('button');if(b){fn(list[b.dataset.i][1]);dirty=true;setup()}}};
function setup(){
  const one=(id,k,l)=>opts(id,l.map(x=>Array.isArray(x)?x:[x,x]),v=>C[k]===v,v=>C[k]=v);
  opts('oG',[...Object.keys(W),MY].map(x=>[x,x]),v=>C.g.includes(v),v=>{C.g=C.g.includes(v)?C.g.filter(x=>x!==v):[...C.g,v]});
  one('oD','d',['やさしい','むずかしい','どちらも']);
  one('oT','t',[['なし',0],['30秒',30],['60秒',60],['90秒',90],['2分',120]]);
  one('oB','b',['なし','ときどき','毎回']);
  one('oW','goal',[['なし',0],['5点',5],['10点',10],['15点',15]]);
  const p=pool(C);$('left').textContent=p.length?`今の設定のお題は${p.length}個、まだ出ていないのは${p.filter(w=>!R.used.includes(w)).length}個です。`:'お題がありません。ジャンルを選ぶか、自分のお題を書いてください。';
}
function roomSheet(){
  C=structuredClone(R.cfg);dirty=false;$('mine').value=C.mine;$('rc').textContent=code;
  const q=qrcode(0,'M');q.addData(link());q.make();
  const n=q.getModuleCount(),v=$('qr'),x=v.getContext('2d');v.width=v.height=n+4;x.fillStyle='#fff';x.fillRect(0,0,n+4,n+4);x.fillStyle='#000';
  for(let a=0;a<n;a++)for(let b=0;b<n;b++)if(q.isDark(a,b))x.fillRect(b+2,a+2,1,1);
  members();setup();$('dRoom').showModal();$('dRoom').scrollTop=0;
}
$('room').onclick=roomSheet;
$('rule').onclick=()=>$('dRule').showModal();
$('mine').oninput=e=>{C.mine=e.target.value;if(C.mine.trim()&&!C.g.includes(MY))C.g.push(MY);dirty=true;setup()};
$('dRoom').addEventListener('close',()=>{if(dirty&&R&&boss())act(r=>{const t=r.cfg.t;r.cfg=C;if(!r.seen)draw(r);else if(t!==C.t)r.end=C.t?Date.now()+C.t*1000:0});dirty=false});
$('mem').onclick=e=>{const i=e.target.closest('button')?.dataset.i;if(i&&online){delete M[i];send('p/'+i,null);render()}};
$('share').onclick=async()=>{
  try{if(navigator.share)return await navigator.share({title:'カタカナなしお題',text:'部屋番号 '+code,url:link()})}catch(e){if(e.name==='AbortError')return}
  try{await navigator.clipboard.writeText(link());$('share').textContent='リンクをコピーしました'}catch(e){$('share').textContent=link()}
  setTimeout(()=>$('share').textContent='招待リンクを送る',3000);
};
$('leave').onclick=async()=>{
  dirty=false;
  if(R.turn===me&&ids().length>1)act(r=>{const l=ids();r.turn=l[(l.indexOf(me)+1)%l.length];draw(r)});
  const rm=room,items=rm.queue.filter(i=>i.t==='state');room=null;quit();post(rm,[...items,{t:'p/'+me,o:null}]).catch(()=>{});
};
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close());
// ---- 入口 ----
let busy=false;
async function go(c){
  const n=$('name').value.trim();
  if(!n){$('err').textContent='先に名前を入れてください。';return $('name').focus()}
  if(busy)return;busy=true;put('nk_name',n);$('err').textContent='つないでいます…';
  $('make').disabled=$('enter').disabled=true;
  try{await enter(c,n);$('err').textContent=''}catch(e){quit(typeof e==='string'?e:'うまくつながりませんでした。もう一度押してください。')}
  busy=false;$('make').disabled=$('enter').disabled=false;
}
$('make').onclick=()=>go('');
$('enter').onclick=()=>{const c=$('code').value.trim().toUpperCase();c?go(c):$('err').textContent='部屋番号を入れてください。'};
$('code').onkeydown=e=>{if(e.key==='Enter')$('enter').click()};
// 画面が消えないようにする。戻ってきたらつなぎ直す
const wake=async()=>{try{await navigator.wakeLock?.request('screen')}catch(e){}};
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&room&&joined){wake();room.kick?.()}});
addEventListener('online',()=>room?.kick?.());
$('name').value=get('nk_name')||'';
const h=location.hash.slice(1).toUpperCase();
if(/^[A-Z2-9]{6}$/.test(h)){$('code').value=h;$('make').className='';$('enter').className='go';if(get('nk_in',sessionStorage)===h)go(h)}
}
