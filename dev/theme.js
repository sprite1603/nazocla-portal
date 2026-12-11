// 開発用: 8色のネオン配色を試す(選んだ色は端末に保存)。「元」で今のダーク配色に戻せる。
(function(){
var C=[["Red","#FF0033","#fff"],["Orange","#FF7A00","#2a1200"],["Yellow","#F5FF3B","#262a00"],["Green","#00FF66","#00260f"],["Cyan","#00E5FF","#00262b"],["Blue","#005BFF","#fff"],["Purple","#BF5FFF","#fff"],["Pink","#FF4FDB","#2b0026"]];
var K="dev_theme",css=document.getElementById("dev-css");
function apply(i){
  var r=document.documentElement;
  if(i<0){if(css)css.disabled=true;}
  else{if(css)css.disabled=false;r.style.setProperty("--nc",C[i][1]);r.style.setProperty("--nc-on",C[i][2]);}
  try{localStorage.setItem(K,String(i));}catch(e){}
  [].forEach.call(document.querySelectorAll("#thm button"),function(b,j){b.classList.toggle("on",j===i+1);});
}
var BAR_CSS="#thm{position:fixed;left:0;right:0;bottom:calc(env(safe-area-inset-bottom,0px) + 96px);z-index:36;display:flex;justify-content:center;gap:8px;pointer-events:none}#thm button{pointer-events:auto;box-sizing:border-box;width:26px;height:26px;min-width:26px;border-radius:50%;border:2px solid #fff;box-shadow:0 1px 6px rgba(0,0,0,.35);padding:0;margin:0;cursor:pointer;font:inherit;line-height:1}#thm button.on{outline:2px solid #888;outline-offset:1px}#thm button.off{background:#0b1220;color:#fff;font-size:.62rem;font-weight:800;display:flex;align-items:center;justify-content:center}";
function build(){
  var st=document.createElement("style");st.textContent=BAR_CSS;document.head.appendChild(st);
  var bar=document.createElement("div");bar.id="thm";
  var o=document.createElement("button");o.className="off";o.textContent="元";o.title="元のダーク配色";o.onclick=function(){apply(-1);};bar.appendChild(o);
  C.forEach(function(c,i){var b=document.createElement("button");b.style.background=c[1];b.title=c[0];b.setAttribute("aria-label",c[0]);b.onclick=function(){apply(i);};bar.appendChild(b);});
  document.body.appendChild(bar);
  var s=4;try{var v=localStorage.getItem(K);if(v!==null)s=+v;}catch(e){}
  apply(s);
}
if(document.body)build();else document.addEventListener("DOMContentLoaded",build);
})();
