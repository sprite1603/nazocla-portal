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
function build(){
  var bar=document.createElement("div");bar.id="thm";
  var o=document.createElement("button");o.className="off";o.textContent="元";o.title="元のダーク配色";o.onclick=function(){apply(-1);};bar.appendChild(o);
  C.forEach(function(c,i){var b=document.createElement("button");b.style.background=c[1];b.title=c[0];b.setAttribute("aria-label",c[0]);b.onclick=function(){apply(i);};bar.appendChild(b);});
  document.body.appendChild(bar);
  var s=4;try{var v=localStorage.getItem(K);if(v!==null)s=+v;}catch(e){}
  apply(s);
}
if(document.body)build();else document.addEventListener("DOMContentLoaded",build);
})();
