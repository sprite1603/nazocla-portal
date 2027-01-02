// DEV: マイページの「メンバーカード」。ドラッグで回転(慣性・厚み・裏面つき)、ダブルタップ/ボタンで拡大表示(ピンチで拡大縮小)
(function(){
var st=document.createElement("style");
st.textContent=".c3d-wrap{perspective:1100px;display:flex;justify-content:center;padding:14px 0 10px}"
+".c3d{width:min(100%,340px);aspect-ratio:1017/639;position:relative;transform-style:preserve-3d;touch-action:none;cursor:grab;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}"
+".c3d:active{cursor:grabbing}"
+".c3d-l{position:absolute;inset:0;border-radius:6%/9.5%;background:#cfd3d6}"
+".c3d-f{position:absolute;inset:0;border-radius:6%/9.5%;background-size:100% 100%;background-repeat:no-repeat;backface-visibility:hidden;-webkit-backface-visibility:hidden;overflow:hidden}"
+".c3d-front{background-image:url(card-front.webp)}"
+".c3d-back{background-image:url(card-back.webp)}"
+".c3d-shine{position:absolute;inset:0;pointer-events:none;mix-blend-mode:soft-light;opacity:.45}"
+".c3d-hint{text-align:center;font-size:.72rem;color:var(--mute);margin:6px 0 0}"
+".c3d-btn{position:absolute;right:2px;bottom:0;width:32px;height:32px;display:flex;align-items:center;justify-content:center;background:none;border:0;padding:0;color:var(--mute);cursor:pointer;opacity:.55}.c3d-btn svg{width:18px;height:18px}"
+"#c3d-ovl{position:fixed;inset:0;z-index:99999;background:rgba(5,8,16,.92);display:flex;flex-direction:column;align-items:center;justify-content:center;overflow:hidden;touch-action:none}"
+"#c3d-ovl .c3d-wrap{width:100%;padding:0}"
+"#c3d-ovl .c3d{width:min(94vw,640px)}"
+"#c3d-x{position:absolute;top:max(14px,env(safe-area-inset-top));right:14px;width:44px;height:44px;border-radius:50%;border:1px solid rgba(255,255,255,.4);background:rgba(255,255,255,.12);color:#fff;font-size:1.3rem;cursor:pointer;z-index:2}"
+"#c3d-ovl .c3d-hint{color:#aab;position:absolute;bottom:max(18px,env(safe-area-inset-bottom));left:0;right:0}";
st.textContent+=".c3d-adm{margin:0 0 10px;padding:10px 14px;border-radius:16px;font-weight:800;font-size:.85rem;color:#161616;background:linear-gradient(90deg,#ff6b6b,#ffb347,#ffe66b,#7be07b,#5bc8ff,#9b8cff,#ff7ad9);text-align:center}"
+".c3d-car{display:flex;align-items:center;justify-content:space-between;gap:8px}"
+".c3d-car b{flex:1;text-align:center;font-size:1rem;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}"
+".c3d-nav{flex:none;width:44px;height:44px;border-radius:50%;border:1.5px solid var(--line,#999);background:var(--card2,#fff);color:var(--ink,#222);font-size:1.3rem;line-height:1;cursor:pointer;padding:0}"
+".c3d-dots{display:flex;justify-content:center;gap:6px;flex-wrap:wrap;margin:2px 0 4px}"
+".c3d-dot{width:9px;height:9px;border-radius:50%;border:0;padding:0;background:var(--line,#aaa);cursor:pointer}"
+".c3d-dot.on{background:var(--nc,#39f);transform:scale(1.3)}"
+".c3d-sl{animation:c3dsl .28s ease-out}@keyframes c3dsl{from{opacity:0;transform:translateX(var(--sx,20px))}to{opacity:1;transform:none}}";
document.head.appendChild(st);

// メンバーごとのカード面(dev/cards/<key>-f|b.webp)。未登録のメンバーは既定の card-front/back
var FACE={"ひろき":"hiroki","ヒロ":"hiro","たか":"taka","カレン":"karen","はやと":"hayato","おぎの":"ogino","まゆ":"mayu","ひより":"hiyori","つーちゃん":"tsuchan"};
function faceOf(n){return FACE[String(n||"").replace(/_dev$/,"")]||"";}
function faceKey(){var n="";try{n=curMemberName()||"";}catch(e){}return FACE[n.replace(/_dev$/,"")]||"";}

// カードを作って container に入れる。opts.onDouble: ダブルタップ時 / opts.zoom: ピンチ・ホイールで拡大縮小
function makeCard(container,opts){
  opts=opts||{};
  var wrap=document.createElement("div");wrap.className="c3d-wrap";
  var el=document.createElement("div");el.className="c3d";wrap.appendChild(el);container.appendChild(wrap);
  var w=el.getBoundingClientRect().width||340,T=Math.max(8,Math.round(w*0.03)),N=Math.max(8,Math.round(T/1.2));
  for(var i=0;i<=N;i++){var l=document.createElement("div");l.className="c3d-l";var z=-T/2+T*i/N;l.style.transform="translateZ("+z+"px)";if(i%2)l.style.background="#c2c7cb";el.appendChild(l);}
  var fr=document.createElement("div");fr.className="c3d-f c3d-front";fr.style.transform="translateZ("+(T/2+0.5)+"px)";
  var sh=document.createElement("div");sh.className="c3d-shine";fr.appendChild(sh);
  var bk=document.createElement("div");bk.className="c3d-f c3d-back";bk.style.transform="rotateY(180deg) translateZ("+(T/2+0.5)+"px)";
  var fk=opts.face!==undefined?opts.face:faceKey();if(fk){fr.style.backgroundImage="url(cards/"+fk+"-f.webp?v=2)";bk.style.backgroundImage="url(cards/"+fk+"-b.webp?v=2)";}
  el.appendChild(fr);el.appendChild(bk);
  var spin=opts.spin||0,vis=true,ry=-18,rx=8,vy=0,vx=0,sc=1,raf=0,ptr={},pd=0,moved=0,t0=0,lastTap=0,dragging=false,tx=0,ty=0,mid=null;
  function paint(){
    if(sc<=1.05){tx=ty=0;}else{var lim=sc*w*0.6;tx=Math.max(-lim,Math.min(lim,tx));ty=Math.max(-lim,Math.min(lim,ty));}
    el.style.transform="translate("+tx+"px,"+ty+"px) scale("+sc+") rotateX("+rx+"deg) rotateY("+ry+"deg)";
    var k=Math.sin(ry*Math.PI/180);
    sh.style.background="linear-gradient(115deg,rgba(255,80,80,.55),rgba(255,230,80,.5),rgba(80,255,160,.5),rgba(80,160,255,.55),rgba(200,80,255,.5))";
    sh.style.backgroundSize="300% 300%";sh.style.backgroundPosition=(50+k*50)+"% "+(50+Math.sin(rx*Math.PI/180)*50)+"%";
  }
  function tick(){
    if(!el.isConnected){raf=0;return;}
    if(!dragging){
      if(spin){vy+=(spin-vy)*0.03;rx+=(6-rx)*0.05;ry+=vy;}
      else{ry+=vy;rx+=vx;vy*=0.95;vx*=0.95;rx*=0.94;
        if(Math.abs(vy)<0.05&&Math.abs(vx)<0.05&&Math.abs(rx)<0.3){vy=vx=0;rx=0;paint();raf=0;return;}}
    }
    if(spin&&!vis){raf=0;return;}
    paint();raf=requestAnimationFrame(tick);
  }
  function kick(){if(!raf)raf=requestAnimationFrame(tick);}
  function midp(){var k=Object.keys(ptr);if(k.length<2)return null;var a=ptr[k[0]],b=ptr[k[1]];return {x:(a.x+b.x)/2,y:(a.y+b.y)/2};}
  function dist(){var k=Object.keys(ptr);if(k.length<2)return 0;var a=ptr[k[0]],b=ptr[k[1]];return Math.hypot(a.x-b.x,a.y-b.y);}
  var host=opts.gestureHost||el;
  host.addEventListener("pointerdown",function(e){
    ptr[e.pointerId]={x:e.clientX,y:e.clientY};
    try{host.setPointerCapture(e.pointerId);}catch(_){}
    if(Object.keys(ptr).length===1){dragging=true;vy=vx=0;moved=0;t0=Date.now();}
    else if(opts.zoom){pd=dist();mid=midp();}
    kick();
  });
  host.addEventListener("pointermove",function(e){
    var p=ptr[e.pointerId];if(!p)return;var dx=e.clientX-p.x,dy=e.clientY-p.y;p.x=e.clientX;p.y=e.clientY;
    if(Object.keys(ptr).length>=2){if(opts.zoom){var d=dist();if(pd>0&&d>0){sc=Math.max(0.6,Math.min(3,sc*d/pd));}pd=d;}if(opts.pan){var m=midp();if(m&&mid){tx+=m.x-mid.x;ty+=m.y-mid.y;}mid=m;paint();}return;}
    if(opts.pan&&sc>1.05){tx+=dx;ty+=dy;moved+=Math.abs(dx)+Math.abs(dy);vy=vx=0;paint();return;}
    moved+=Math.abs(dx)+Math.abs(dy);ry+=dx*0.8;rx=Math.max(-45,Math.min(45,rx-dy*0.5));vy=dx*0.8;vx=0;
  });
  function end(e){
    var wasOne=Object.keys(ptr).length===1;delete ptr[e.pointerId];
    if(Object.keys(ptr).length===0){
      dragging=false;
      if(wasOne&&moved<8&&Date.now()-t0<300){var now=Date.now();if(now-lastTap<350){lastTap=0;if(opts.onDouble)opts.onDouble();}else lastTap=now;}
      kick();
    }else pd=0;
  }
  host.addEventListener("pointerup",end);host.addEventListener("pointercancel",end);
  if(opts.zoom)host.addEventListener("wheel",function(e){e.preventDefault();sc=Math.max(0.6,Math.min(3,sc*(e.deltaY<0?1.1:0.9)));paint();},{passive:false});
  if(spin&&window.IntersectionObserver){new IntersectionObserver(function(en){vis=en[0].isIntersecting;if(vis)kick();}).observe(el);}
  paint();if(spin)kick();
  return {setScale:function(s){sc=s;paint();},getScale:function(){return sc;}};
}

function openOverlay(face){
  if(document.getElementById("c3d-ovl"))return;
  var o=document.createElement("div");o.id="c3d-ovl";document.body.appendChild(o);
  var x=document.createElement("button");x.id="c3d-x";x.type="button";x.setAttribute("aria-label","閉じる");x.textContent="✕";o.appendChild(x);
  var api=makeCard(o,{face:face,zoom:true,pan:true,gestureHost:o,onDouble:function(){api.setScale(api.getScale()>1.3?1:2);}});
  var close=function(){o.remove();};x.onclick=close;
  x.addEventListener("pointerdown",function(e){e.stopPropagation();});
}

function buildCarousel(card,names){
  var ban=document.createElement("div");ban.className="c3d-adm";ban.textContent="🛠 管理者ページ ・ メンバー全員のカードを見られます";card.appendChild(ban);
  var bar=document.createElement("div");bar.className="c3d-car";
  var pv=document.createElement("button");pv.type="button";pv.className="c3d-nav";pv.setAttribute("aria-label","前のメンバー");pv.textContent="‹";
  var nx=document.createElement("button");nx.type="button";nx.className="c3d-nav";nx.setAttribute("aria-label","次のメンバー");nx.textContent="›";
  var nm=document.createElement("b");bar.appendChild(pv);bar.appendChild(nm);bar.appendChild(nx);card.appendChild(bar);
  var area=document.createElement("div");card.appendChild(area);
  var dots=document.createElement("div");dots.className="c3d-dots";card.appendChild(dots);
  var idx=0;
  var dbtn=names.map(function(n,i){var d=document.createElement("button");d.type="button";d.className="c3d-dot";d.setAttribute("aria-label",n+"のカード");d.onclick=function(){go(i);};dots.appendChild(d);return d;});
  function go(i){var dir=i>=idx?1:-1;idx=(i+names.length)%names.length;var n=names[idx],fk=faceOf(n);card._face=fk;
    nm.textContent=n.replace(/_dev$/,"")+"  ("+(idx+1)+"/"+names.length+")";dbtn.forEach(function(d,k){d.classList.toggle("on",k===idx);});
    area.innerHTML="";area.className="c3d-sl";area.style.setProperty("--sx",(dir*24)+"px");void area.offsetWidth;
    makeCard(area,{face:fk,onDouble:function(){openOverlay(fk);},spin:0.35});}
  pv.onclick=function(){go(idx-1);};nx.onclick=function(){go(idx+1);};
  card.tabIndex=0;card.addEventListener("keydown",function(e){if(e.key==="ArrowLeft")go(idx-1);else if(e.key==="ArrowRight")go(idx+1);});
  go(0);
}
function build(){
  var my=document.getElementById("my");
  if(!my||my.hidden||document.getElementById("c3d-card"))return;
  var me=null;try{me=curMemberName();}catch(e){}
  if(!me)return;
  var card=document.createElement("div");card.id="c3d-card";card.style.cssText="margin:0 0 14px;padding:0;background:none;border:0;box-shadow:none";
  var anchor=my.querySelector(".tools");
  if(anchor&&anchor.nextSibling)my.insertBefore(card,anchor.nextSibling);else my.appendChild(card);
  var adm=false;try{adm=isAdminAcct(me);}catch(e){}
  var names=[];if(adm){try{names=members.filter(function(m){return m.name&&!isAdminAcct(m.name);}).map(function(m){return m.name;});}catch(e){}}
  if(adm&&names.length){buildCarousel(card,names);}
  else makeCard(card,{onDouble:function(){openOverlay();},spin:0.35});
  card.style.position="relative";
  var b=document.createElement("button");b.type="button";b.className="c3d-btn";b.setAttribute("aria-label","拡大して見る");
  b.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21M10.5 8v5M8 10.5h5"/></svg>';
  var cur0=function(){return card._face;};b.onclick=function(){openOverlay(card._face);};card.appendChild(b);
}
new MutationObserver(build).observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:["hidden"]});
})();
