// 開発用: 渡された謎解き予定(.ics)を、いまログインしているアカウントで予定に登録するボタン。
// 登録済み(同じ日付+タイトル)はスキップ。終わるとボタンは消える。
(function(){
var EV=[["2026-12-12", "W ダブる", "12:45-14:45", "下北沢(タンブルウィード・ホール)", "ヒロ,はやと,カレン,おぎの", "謎解き公演"], ["2026-12-19", "ゲンカイ・コウカイ・モモタロウ", "19:00-21:00", "中野坂上(ALGO・ホール)", "ヒロ,はやと,おぎの,つーちゃん", "謎解き公演"], ["2026-12-27", "ONE WAY", "19:00-21:00", "下北沢(NANICA・ホール)", "ヒロ,まゆ,たか", "謎解き公演"], ["2026-12-28", "メリー・パニック・クリスマス", "19:30-21:30", "下北沢(タンブルウィード・ホール)", "ヒロ,カレン,はやと,おぎの", "謎解き公演"], ["2026-12-29", "TABOO 8", "16:00-18:00", "西新宿(XEOXY・ホール)", "ヒロ,まゆ,その他", "謎解き公演"], ["2026-12-29", "RE:BOOT", "19:00-20:30", "西新宿(XEOXY・ルーム)", "ヒロ,まゆ,その他", "謎解き公演"], ["2027-01-23", "ゾンビラボからの生還", "12:45-14:45", "下北沢(タンブルウィード・ホール)", "ヒロ,カレン,おぎの,はやと", "謎解き公演"], ["2027-01-23", "刷新", "16:00-18:00", "下北沢(タンブルウィード・ホール)", "ヒロ,カレン,はやと,おぎの", "謎解き公演"], ["2027-01-23", "GROOVE", "19:00-21:00", "下北沢(NANICA・ホール)", "ヒロ,カレン,はやと,おぎの", "謎解き公演"], ["2027-01-30", "盗まれすぎた美術館ルーベルへの潜入", "16:30-18:30", "新中野(空空・ホール)", "ヒロ,はやと,おぎの,まゆ", "謎解き公演"], ["2027-02-11", "暴走する麻雀AIからの脱出", "12:10-14:10", "新宿(SCRAP・ホール)", "ヒロ,カレン,はやと,おぎの", "謎解き公演"], ["2027-02-11", "ゾンビタワーからの生還", "16:00-18:00", "下北沢(タンブルウィード・ホール)", "ヒロ,カレン,おぎの,はやと", "謎解き公演"]];
function ready(f){if(document.body)f();else document.addEventListener("DOMContentLoaded",f);}
ready(function(){
  var b=document.createElement("button");b.type="button";b.id="seedbtn";
  b.style.cssText="position:fixed;left:12px;bottom:calc(env(safe-area-inset-bottom,0px) + 128px);z-index:36;padding:8px 12px;border-radius:99px;border:0;background:#14262b;color:#fff;font:inherit;font-size:.74rem;font-weight:800;box-shadow:0 4px 14px rgba(0,0,0,.35)";
  b.textContent="📥 謎解き予定を登録("+EV.length+"件)";
  var step=0;
  b.onclick=async function(){
    if(step===0){step=1;b.textContent="もう一度押すと、dev に登録します";setTimeout(function(){if(step===1){step=0;b.textContent="📥 謎解き予定を登録("+EV.length+"件)";}},5000);return;}
    if(step!==1)return;step=2;b.textContent="登録中…";
    try{
      var have=new Set((typeof events!=="undefined"?events:[]).map(function(e){return e.date+"|"+e.title;}));
      var n=0,skip=0;
      for(var i=0;i<EV.length;i++){var e=EV[i];if(have.has(e[0]+"|"+e[1])){skip++;continue;}
        await appendRow("events",[e[0],e[1],e[2],e[3],"","",e[4],e[5]]);n++;b.textContent="登録中… "+(i+1)+"/"+EV.length;}
      await loadAll(true);
      status(n+"件を登録しました"+(skip?"("+skip+"件は登録済みのためスキップ)":""));
      b.remove();
    }catch(err){step=0;b.textContent="失敗: もう一度押すと再試行(先にログインしてください)";}
  };
  document.body.appendChild(b);
});
})();
