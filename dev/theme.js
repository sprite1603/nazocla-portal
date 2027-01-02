// 開発用: テーマ色は管理者が決める(色の一覧はスプレッドシートの colors シート)。利用者は色を変えられない。
(function(){
var DEF=[["Red","#FF0033","#ffffff"],["Orange","#FF7A00","#2a1200"],["Yellow","#F5FF3B","#262a00"],["Green","#00FF66","#00260f"],["Cyan","#00E5FF","#00262b"],["Blue","#005BFF","#ffffff"],["Purple","#BF5FFF","#ffffff"],["Pink","#FF4FDB","#2b0026"]];
var pal=DEF.map(function(c){return{name:c[0],hex:c[1],on:c[2]};});
var K="dev_theme2",KM="dev_mode",css=document.getElementById("dev-css"),cur={hex:"#00E5FF",on:"#00262b"},dark=false; // cur=null は「元の配色」
function autoOn(hex){var n=parseInt(hex.slice(1),16),r=n>>16,g=(n>>8)&255,b=n&255;return(0.299*r+0.587*g+0.114*b)>150?"#161616":"#ffffff";}
function paint(){
  var r=document.documentElement;
  if(!cur){if(css)css.disabled=true;r.removeAttribute("data-dm");r.removeAttribute("data-rb");}
  else{if(css)css.disabled=false;r.style.setProperty("--nc",cur.hex);r.style.setProperty("--nc-on",cur.on);if(dark)r.setAttribute("data-dm","dark");else r.removeAttribute("data-dm");if(cur.rb)r.setAttribute("data-rb","1");else r.removeAttribute("data-rb");}
  var sw=document.getElementById("dmsw");if(sw){sw.checked=dark;sw.disabled=!cur;}
  var n=document.getElementById("dmnote");if(n)n.textContent=!cur?"「元」の配色のあいだは、ライト/ダークの切り替えは使えません":"";
}
window.DEV_THEME_COLORS=pal;
window.devSetPalette=function(list){var ok=(list||[]).filter(function(c){return c&&c.name&&/^#[0-9a-fA-F]{6}$/.test(c.hex);}).map(function(c){return{name:c.name,hex:c.hex,on:/^#[0-9a-fA-F]{6}$/.test(c.on||"")?c.on:autoOn(c.hex)};});if(ok.length){pal=ok;window.DEV_THEME_COLORS=pal;}};
window.devApplyTheme=function(name){
  var c;
  if(name==="orig")c=null;
  else if(name==="rainbow")c={hex:"#ff5fd2",on:"#161616",rb:true};
  else if(/^#[0-9a-fA-F]{6}$/.test(name||""))c={hex:name,on:autoOn(name)};
  else{var f=pal.find(function(p){return p.name===name;})||pal.find(function(p){return p.name==="Cyan";})||pal[0];c={hex:f.hex,on:f.on};}
  cur=c;try{localStorage.setItem(K,c?JSON.stringify(c):"orig");}catch(e){}paint();
};
function setMode(d){dark=d;try{localStorage.setItem(KM,d?"dark":"light");}catch(e){}paint();}
function build(){
  try{var v=localStorage.getItem(K);if(v==="orig")cur=null;else if(v){var o=JSON.parse(v);if(o&&o.hex)cur=o;}dark=localStorage.getItem(KM)==="dark";}catch(e){}
  paint();
}
function addCard(){
  var my=document.getElementById("my");
  if(!my||my.hidden||document.getElementById("dmcard"))return;
  var c=document.createElement("div");c.className="card";c.id="dmcard";
  c.innerHTML='<style>#dmcard .sw{position:relative;display:inline-block;width:52px;height:30px;flex:none}#dmcard .sw input{position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;cursor:pointer;z-index:1}#dmcard .sw span{position:absolute;inset:0;border-radius:30px;background:var(--line,#555);transition:background .2s}#dmcard .sw span:after{content:"";position:absolute;top:3px;left:3px;width:24px;height:24px;border-radius:50%;background:#fff;transition:transform .2s}#dmcard .sw input:checked+span{background:var(--nc,#00e5ff)}#dmcard .sw input:checked+span:after{transform:translateX(22px)}#dmcard .sw input:disabled{cursor:not-allowed}#dmcard .sw input:disabled+span{opacity:.4}</style><div style="display:flex;align-items:center;justify-content:space-between;gap:12px"><b style="font-size:.95rem">🌙 ダークモード(DEV)</b><label class="sw"><input type="checkbox" id="dmsw" aria-label="ダークモード"><span></span></label></div><p id="dmnote" style="margin:8px 0 0;font-size:.74rem;color:var(--mute);line-height:1.5"></p>';
  c.querySelector("#dmsw").onchange=function(){setMode(this.checked);};
  my.appendChild(c);paint();
  c.style.marginBottom="12px"; // 画面下に固定された色ボタンの帯と重ならないようにする
}
new MutationObserver(addCard).observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:["hidden"]});
if(document.body)build();else document.addEventListener("DOMContentLoaded",build);
})();
