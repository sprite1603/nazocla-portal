// 開発用: 8色のネオン配色を試す(選んだ色は端末に保存)。「元」で今のダーク配色に戻せる。
(function(){
var C=[["Red","#FF0033","#fff"],["Orange","#FF7A00","#2a1200"],["Yellow","#F5FF3B","#262a00"],["Green","#00FF66","#00260f"],["Cyan","#00E5FF","#00262b"],["Blue","#005BFF","#fff"],["Purple","#BF5FFF","#fff"],["Pink","#FF4FDB","#2b0026"]];
var K="dev_theme",KM="dev_mode",css=document.getElementById("dev-css"),cur=4,dark=false;
function paint(){
  var r=document.documentElement;
  if(cur<0){if(css)css.disabled=true;r.removeAttribute("data-dm");}
  else{if(css)css.disabled=false;r.style.setProperty("--nc",C[cur][1]);r.style.setProperty("--nc-on",C[cur][2]);if(dark)r.setAttribute("data-dm","dark");else r.removeAttribute("data-dm");}
  [].forEach.call(document.querySelectorAll("#thm button[data-i]"),function(b){b.classList.toggle("on",+b.dataset.i===cur);});
  [].forEach.call(document.querySelectorAll("#dmcard button[data-m]"),function(b){b.classList.toggle("on",(b.dataset.m==="dark")===dark);});
  var n=document.getElementById("dmnote");if(n)n.textContent=cur<0?"「元」の配色のあいだは、ライト/ダークの切り替えは使えません(下の色ボタンから色を選ぶと有効になります)":"";
}
function apply(i){cur=i;try{localStorage.setItem(K,String(i));}catch(e){}paint();}
function setMode(d){dark=d;try{localStorage.setItem(KM,d?"dark":"light");}catch(e){}if(cur<0)cur=+(localStorage.getItem(K+"_last")||4);paint();}
var BAR_CSS="#thm{position:fixed;left:0;right:0;bottom:calc(env(safe-area-inset-bottom,0px) + 96px);z-index:36;display:flex;justify-content:center;gap:8px;pointer-events:none}#thm button{pointer-events:auto;box-sizing:border-box;width:26px;height:26px;min-width:26px;border-radius:50%;border:2px solid #fff;box-shadow:0 1px 6px rgba(0,0,0,.35);padding:0;margin:0;cursor:pointer;font:inherit;line-height:1}#thm button.on{outline:2px solid #888;outline-offset:1px}#thm button.off{background:#0b1220;color:#fff;font-size:.62rem;font-weight:800;display:flex;align-items:center;justify-content:center}";
function build(){
  var st=document.createElement("style");st.textContent=BAR_CSS;document.head.appendChild(st);
  var bar=document.createElement("div");bar.id="thm";
  var o=document.createElement("button");o.className="off";o.dataset.i="-1";o.textContent="元";o.title="元のダーク配色";o.onclick=function(){try{if(cur>=0)localStorage.setItem(K+"_last",String(cur));}catch(e){}apply(-1);};bar.appendChild(o);
  C.forEach(function(c,i){var b=document.createElement("button");b.style.background=c[1];b.title=c[0];b.setAttribute("aria-label",c[0]);b.dataset.i=i;b.onclick=function(){apply(i);};bar.appendChild(b);});
  document.body.appendChild(bar);
  try{var v=localStorage.getItem(K);if(v!==null)cur=+v;dark=localStorage.getItem(KM)==="dark";}catch(e){}
  paint();
}
function addCard(){
  var my=document.getElementById("my");
  if(!my||my.hidden||document.getElementById("dmcard"))return;
  var c=document.createElement("div");c.className="card";c.id="dmcard";
  c.innerHTML='<b style="font-size:.95rem">表示モード(DEV)</b><div style="display:flex;gap:8px;margin-top:10px"><button type="button" class="btn sub" data-m="light" style="flex:1">☀️ ライト</button><button type="button" class="btn sub" data-m="dark" style="flex:1">🌙 ダーク</button></div><p id="dmnote" style="margin:8px 0 0;font-size:.74rem;color:var(--mute);line-height:1.5"></p>';
  [].forEach.call(c.querySelectorAll("button"),function(b){b.onclick=function(){setMode(b.dataset.m==="dark");};});
  my.appendChild(c);paint();
  c.style.marginBottom="70px"; // 画面下に固定された色ボタンの帯と重ならないようにする
}
new MutationObserver(addCard).observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:["hidden"]});
if(document.body)build();else document.addEventListener("DOMContentLoaded",build);
})();
