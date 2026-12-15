// DEV: マイページの「メンバーカード」。ドラッグでクルクル回せる(慣性つき・裏面あり・光沢が角度で動く)
(function(){
var st=document.createElement("style");
st.textContent=".c3d-wrap{perspective:900px;display:flex;justify-content:center;padding:6px 0 4px}"
+".c3d{width:min(100%,300px);aspect-ratio:5/7;position:relative;transform-style:preserve-3d;touch-action:none;cursor:grab;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}"
+".c3d:active{cursor:grabbing}"
+".c3d-f{position:absolute;inset:0;border-radius:18px;backface-visibility:hidden;-webkit-backface-visibility:hidden;overflow:hidden;box-shadow:0 10px 30px rgba(0,0,0,.35)}"
+".c3d-front{background:linear-gradient(160deg,var(--card),var(--bg));border:2px solid var(--acc);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:20px;text-align:center;color:var(--ink)}"
+".c3d-back{transform:rotateY(180deg);background:linear-gradient(160deg,#16233f,#0b1020);border:2px solid var(--acc);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;color:#fff;letter-spacing:.12em;font-weight:800}"
+".c3d-shine{position:absolute;inset:0;pointer-events:none;mix-blend-mode:soft-light;opacity:.8}"
+".c3d-front .ic{width:96px!important;height:96px!important}"
+".c3d-nm{font-size:1.25rem;font-weight:800;word-break:break-all}"
+".c3d-nt{font-size:.82rem;color:var(--mute);word-break:break-word;max-height:4.2em;overflow:hidden}"
+".c3d-st{font-size:.78rem;color:var(--mute);margin-top:4px}"
+".c3d-hint{text-align:center;font-size:.72rem;color:var(--mute);margin:6px 0 0}";
document.head.appendChild(st);
function build(){
  var my=document.getElementById("my");
  if(!my||my.hidden||document.getElementById("c3d-card"))return;
  var me=null,m={};
  try{me=curMemberName();m=(members||[]).find(function(x){return x.name===me;})||{};}catch(e){}
  if(!me)return;
  var esc2=function(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];});};
  var av="";try{av=avatarHTML(me,"ic lg");}catch(e){}
  var n=(m.owned||[]).length;
  var card=document.createElement("div");card.id="c3d-card";card.className="card";
  card.innerHTML='<div class="c3d-wrap"><div class="c3d" id="c3d"><div class="c3d-f c3d-front">'+av+'<div class="c3d-nm">'+esc2(me)+'</div>'+(m.note?'<div class="c3d-nt">'+esc2(m.note)+'</div>':'')+'<div class="c3d-st">🎲 持っているゲーム '+n+'個</div><div class="c3d-shine" id="c3d-sh"></div></div><div class="c3d-f c3d-back"><div style="font-size:3rem">🎲</div><div>NAZOCLA</div><div style="font-size:.7rem;opacity:.7">PORTAL</div></div></div></div><p class="c3d-hint">ドラッグでクルクル回せます</p>';
  var anchor=my.querySelector(".tools");
  if(anchor&&anchor.nextSibling)my.insertBefore(card,anchor.nextSibling);else my.appendChild(card);
  var el=card.querySelector("#c3d"),sh=card.querySelector("#c3d-sh");
  var ry=0,rx=0,vy=0,vx=0,drag=false,lx=0,ly=0,raf=0;
  function paint(){
    el.style.transform="rotateX("+rx+"deg) rotateY("+ry+"deg)";
    var a=((ry%360)+360)%360,k=Math.sin(a*Math.PI/180);
    sh.style.background="linear-gradient(115deg,rgba(255,80,80,.55),rgba(255,230,80,.5),rgba(80,255,160,.5),rgba(80,160,255,.55),rgba(200,80,255,.5))";
    sh.style.backgroundSize="300% 300%";sh.style.backgroundPosition=(50+k*50)+"% "+(50+Math.sin(rx*Math.PI/180)*50)+"%";
  }
  function tick(){
    if(!drag){
      ry+=vy;rx+=vx;vy*=0.95;vx*=0.95;
      rx*=0.92; // 縦の傾きは少しずつ元に戻す
      if(Math.abs(vy)<0.05&&Math.abs(vx)<0.05&&Math.abs(rx)<0.2){vy=vx=0;rx=0;paint();raf=0;return;}
    }
    paint();raf=requestAnimationFrame(tick);
  }
  function kick(){if(!raf)raf=requestAnimationFrame(tick);}
  el.addEventListener("pointerdown",function(e){drag=true;lx=e.clientX;ly=e.clientY;vy=vx=0;try{el.setPointerCapture(e.pointerId);}catch(_){}kick();});
  el.addEventListener("pointermove",function(e){if(!drag)return;var dx=e.clientX-lx,dy=e.clientY-ly;lx=e.clientX;ly=e.clientY;
    ry+=dx*0.8;rx=Math.max(-40,Math.min(40,rx-dy*0.5));vy=dx*0.8;vx=0;});
  var end=function(){drag=false;kick();};
  el.addEventListener("pointerup",end);el.addEventListener("pointercancel",end);
  paint();
}
new MutationObserver(build).observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:["hidden"]});
})();
