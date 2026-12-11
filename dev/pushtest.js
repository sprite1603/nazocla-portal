/* 開発用: 通知設定の下に「テスト通知を送る」ボタンを出す(自分の端末にだけ届く) */
(function(){
  function add(){
    var box=document.getElementById("notifbody");
    if(!box||document.getElementById("ptest"))return;
    var w=document.createElement("div");w.style.cssText="margin-top:12px";
    w.innerHTML='<button type="button" class="btn sub" id="ptest" style="width:100%">🔔 テスト通知を送る(DEV)</button><p id="ptestm" style="margin:6px 0 0;font-size:.75rem;color:var(--mute);line-height:1.5">自分の端末(通知をオンにした端末)にだけ届きます。数秒〜十数秒かかります。</p>';
    box.appendChild(w);
    var b=w.querySelector("#ptest"),m=w.querySelector("#ptestm");
    b.onclick=async function(){
      var u=localStorage.getItem("bg_user"),p=localStorage.getItem("bg_ph");
      if(!u||!p){m.textContent="先にログインしてください";return;}
      b.disabled=true;m.textContent="送信を依頼しています…";
      try{
        var r=await fetch(APP_CONFIG.apiUrl,{method:"POST",body:JSON.stringify({action:"pushTest",u:u,passHash:p})});
        var j=await r.json();
        m.textContent=j.ok?"依頼しました。数秒〜十数秒で通知が届きます(届かない場合は、通知がオンか確認してください)":(j.error==="no_pat"?"開発用 Apps Script のスクリプト プロパティに GITHUB_PAT がありません":"送信できませんでした: "+(j.error||"不明"));
      }catch(e){m.textContent="送信できませんでした";}
      setTimeout(function(){b.disabled=false;},8000);
    };
  }
  new MutationObserver(add).observe(document.documentElement,{childList:true,subtree:true});add();
})();
