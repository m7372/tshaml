"use strict";
var $=function(id){return document.getElementById(id)};
function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
function toast(m){var t=$("toast");if(!t)return;t.textContent=m;t.classList.remove("hidden");clearTimeout(t._h);t._h=setTimeout(function(){t.classList.add("hidden")},2800)}
function pref(k,d){try{var v=localStorage.getItem("shamel_"+k);return v==null?d:v}catch(e){return d}}
function setPref(k,v){try{localStorage.setItem("shamel_"+k,v)}catch(e){}}
function xhrJson(url,cb,timeout){var x=new XMLHttpRequest(),done=false;
  function fin(e,d){if(done)return;done=true;cb(e,d)}
  x.open("GET",url,true);x.timeout=timeout||90000;
  x.onload=function(){var d=null;try{d=JSON.parse(x.responseText)}catch(e){fin(e,null);return}fin(null,d)};
  x.onerror=function(){fin(new Error("net"),null)};x.ontimeout=function(){fin(new Error("timeout"),null)};
  x.onabort=function(){fin(new Error("abort"),null)};x.send()}

/* ---------- view mode + theme ---------- */
var viewMode=pref("view",window.innerWidth>=900?"tv":"phone");
var theme=pref("theme","dark");
function applyView(){document.body.dataset.view=viewMode;$("viewBtn").textContent=viewMode==="tv"?"🖥":"📱";$("viewBtn").title=viewMode==="tv"?"طريقة العرض: شاشة":"طريقة العرض: جوال"}
function applyTheme(){document.body.dataset.theme=theme;$("themeBtn").textContent=theme==="dark"?"🌙":theme==="light"?"☀":"🌫"}
$("viewBtn").onclick=function(){viewMode=viewMode==="tv"?"phone":"tv";setPref("view",viewMode);applyView();toast(viewMode==="tv"?"عرض الشاشة":"عرض الجوال")};
$("themeBtn").onclick=function(){theme=theme==="dark"?"light":theme==="light"?"calm":"dark";setPref("theme",theme);applyTheme();toast(theme==="dark"?"الأسود الداكن":theme==="light"?"الأبيض الناصع":"الهادئ رمادي كحلي")};
applyView();applyTheme();

/* ---------- tabs ---------- */
var curTab="home";
function firstFocusable(scope){var els=(scope||document).querySelectorAll(".focusable");for(var i=0;i<els.length;i++){var r=els[i].getBoundingClientRect();if(r.width>0&&r.height>0&&!els[i].classList.contains("hidden"))return els[i]}return null}
function showTab(t){curTab=t;["home","live","ent"].forEach(function(x){$("view-"+x).classList.toggle("hidden",x!==t)});
  var tabs=document.querySelectorAll("#mainTabs .tab");for(var i=0;i<tabs.length;i++)tabs[i].classList.toggle("on",tabs[i].dataset.tab===t);
  if(t==="live"&&!liveLoaded)loadLive();
  if(t==="ent"&&!entLoaded)loadEnt(false);
  if(viewMode==="tv"){var f=firstFocusable($("view-"+t));if(f)f.focus();}}
var tabBtns=document.querySelectorAll("#mainTabs .tab");
for(var i=0;i<tabBtns.length;i++)(function(b){b.onclick=function(){showTab(b.dataset.tab)}})(tabBtns[i]);
var goBtns=document.querySelectorAll("[data-go]");
for(var i=0;i<goBtns.length;i++)(function(b){b.onclick=function(){showTab(b.dataset.go)}})(goBtns[i]);

/* ---------- A2 live packages + entertainment servers, plus الوي TV (aloytv.video) ---------- */
var PACKAGES=[["genral","جنرال TV"],["tod","TOD"],["ostora","الأسطورة"],["aymane","ايمن TV"],["aloytv","الوي TV"]];
var SERVERS=[["myseed","ماي سيد"],["akwam","أكوام"],["topcineema","توب سينما"],["laroza","لاروزا"],["aylol","أيلول"],["aloytv","الوي TV"]];
function pkgName(p){for(var i=0;i<PACKAGES.length;i++)if(PACKAGES[i][0]===p)return PACKAGES[i][1];return p}
function srvName(s){for(var i=0;i<SERVERS.length;i++)if(SERVERS[i][0]===s)return SERVERS[i][1];return s}
function initials(n){var p=String(n||"?").trim().split(/\s+/);return (p[0]?p[0][0]:"?")+(p[1]?p[1][0]:"")}

/* ---------- live ---------- */
var liveLoaded=false,liveSource="all",liveCats=[],liveCat=null,liveSelKey=null,liveCatTitle="",liveItems=[],liveShown=0,liveFiltered=[],liveGen=0,liveCatReq=0,liveItemsSeq=0,liveStack=[],liveByPkg={};
var LIVE_PAGE=120,deadLivePkgs={};
function loadLive(){liveLoaded=true;buildLiveSources();loadLiveCats(false)}
function buildLiveSources(){var all=[["all","شامل"]].concat(PACKAGES.filter(function(p){return !deadLivePkgs[p[0]]})),h="";
  all.forEach(function(s){h+='<button class="chip focusable'+(liveSource===s[0]?" on":"")+'" data-src="'+s[0]+'">'+esc(s[1])+'</button>'});
  $("liveSources").innerHTML=h;
  var bs=$("liveSources").querySelectorAll(".chip");
  for(var i=0;i<bs.length;i++)(function(b){b.onclick=function(){if(liveSource===b.dataset.src)return;liveSource=b.dataset.src;buildLiveSources();loadLiveCats(false)}})(bs[i]);}
function liveSelectedKey(){return liveCat!=null&&liveCats[liveCat]?liveCats[liveCat].pkg+"|"+liveCats[liveCat].c:null}
function rebuildLiveCats(pkgs){var arr=[];pkgs.forEach(function(p){(liveByPkg[p]||[]).forEach(function(c){c.pkg=p;arr.push(c)})});
  var key=liveSelKey||liveSelectedKey();liveCats=arr;
  if(key){for(var i=0;i<liveCats.length;i++)if(liveCats[i].pkg+"|"+liveCats[i].c===key){liveCat=i;break}}else liveCat=null;}
function loadLiveCats(force){if(force)deadLivePkgs={};var gen=++liveGen;liveCatReq++;liveCats=[];liveCat=null;liveSelKey=null;liveCatTitle="";liveItems=[];liveStack=[];liveByPkg={};liveFiltered=[];liveShown=0;
  $("liveGrid").innerHTML="";$("liveMore").classList.add("hidden");$("liveEmpty").classList.add("hidden");buildLiveGroups();
  $("liveStatus").textContent="جاري جلب أقسام الباقات من A2...";
  var pkgs=liveSource==="all"?PACKAGES.map(function(x){return x[0]}):[liveSource];
  var pending=pkgs.length,errs=[],doneCount=0;
  function refreshStatus(){
    var st=liveCats.length+" قسم من "+doneCount+"/"+pkgs.length+" باقة";
    if(pending>0)st+=" · جاري جلب الباقي...";
    if(errs.length)st+=" · تعذر جلب: "+errs.join("، ");
    if(!pending&&!liveCats.length)st="تعذر جلب الأقسام حاليًا"+(errs.length?" · "+errs.join("، "):" · جرب التحديث لاحقًا");
    $("liveStatus").textContent=st;
    $("liveCount").textContent=liveCats.length?("قنوات مباشرة من باقات A2 · "+liveCats.length+" قسم"):"قنوات مباشرة من باقات A2";
  }
  $("liveCount").textContent="جاري جلب باقات A2...";
  if(!pkgs.length){refreshStatus();return}
  pkgs.forEach(function(p){
    xhrJson("/api/a2/cats?p="+p+(force?"&force=1":""),function(e,d){
      if(gen!==liveGen)return;
      var cs=(d&&d.cats)||[];
      liveByPkg[p]=cs;doneCount++;
      if(!cs.length){deadLivePkgs[p]=1;if(liveSource===p)liveSource="all";}else delete deadLivePkgs[p];
      buildLiveSources();
      if(e||(d&&d.error)){if(errs.indexOf(pkgName(p))<0)errs.push(pkgName(p))}
      pending--;rebuildLiveCats(pkgs);buildLiveGroups();refreshStatus();
      if(liveCat==null&&liveCats.length){selectLiveCat(0,true);}
      else if(liveCat!=null){liveCatTitle=liveCats[liveCat].title;}
    },35000);
  });}
function buildLiveGroups(){var h="";
  if(liveStack.length)h+='<button class="chip focusable backChip" id="liveBack">↩ رجوع</button>';
  liveCats.forEach(function(c,i){h+='<button class="chip focusable'+(liveCat===i?" on":"")+'" data-g="'+i+'">'+
    esc(liveSource==="all"?pkgName(c.pkg)+" · "+c.title:c.title)+'</button>'});
  $("liveGroups").innerHTML=h;
  var bs=$("liveGroups").querySelectorAll(".chip");
  for(var i=0;i<bs.length;i++)(function(b){b.onclick=function(){if(b.id==="liveBack"){liveBack();return}selectLiveCat(parseInt(b.dataset.g,10))}})(bs[i]);}
function liveBack(){if(!liveStack.length)return;var st=liveStack.pop();liveItems=st.items;liveCatTitle=st.title;liveItemsSeq++;
  buildLiveGroups();applyLiveFilter();
  var c=liveCats[liveCat];$("liveStatus").textContent=(c?pkgName(c.pkg)+" · ":"")+liveCatTitle+" · "+liveItems.length+" قناة";}
function selectLiveCat(i,auto){var c=liveCats[i];if(!c)return;var gen=liveGen,req=++liveCatReq;
  liveCat=i;liveSelKey=c.pkg+"|"+c.c;liveCatTitle=c.title;liveStack=[];liveCatTitle=c.title;liveItems=[];liveItemsSeq++;
  buildLiveGroups();renderLive();
  $("liveStatus").textContent="جاري جلب قنوات "+c.title+"...";
  xhrJson("/api/a2/items?p="+c.pkg+"&c="+encodeURIComponent(c.c||""),function(e,d){
    if(gen!==liveGen||req!==liveCatReq)return;
    var items=((d&&d.items)||[]).map(function(it){it.pkg=c.pkg;it.cat=c;return it});
    if(e||(d&&(d.error||!d.ok))&&!items.length){
      if(auto&&i+1<liveCats.length){selectLiveCat(i+1,true);return}
      liveItems=[];applyLiveFilter();$("liveStatus").textContent="تعذر جلب قنوات "+c.title+(e?" · "+e.message:"")+"، اختر قسمًا آخر أو حدّث";return;
    }
    if(auto&&!items.length&&i+1<liveCats.length){selectLiveCat(i+1,true);return}
    liveItems=items;liveCatTitle=c.title;buildLiveGroups();applyLiveFilter();
    $("liveStatus").textContent=pkgName(c.pkg)+" · "+c.title+" · "+liveItems.length+" قناة"+
      (liveItems.length?"":" (هذا القسم فارغ من مصدر A2 نفسه، اختر قسمًا آخر)");
  },45000);}
function applyLiveFilter(){var q=$("liveSearch").value.trim().toLowerCase();
  liveFiltered=liveItems.filter(function(it){return !q||String(it.title||"").toLowerCase().indexOf(q)>=0});
  liveShown=0;$("liveGrid").innerHTML="";renderLiveMore();}
function renderLive(){liveFiltered=[];liveShown=0;$("liveGrid").innerHTML="";$("liveMore").classList.add("hidden");$("liveEmpty").classList.add("hidden")}
function renderLiveMore(){var end=Math.min(liveFiltered.length,liveShown+LIVE_PAGE),h="";
  for(var i=liveShown;i<end;i++){var it=liveFiltered[i];
    h+='<button class="card focusable" data-live="'+i+'">'+
      (it.img?'<img loading="lazy" src="'+esc(it.img)+'" alt="">':'<span class="ini">'+esc(initials(it.title))+'</span>')+
      '<b>'+esc(it.title)+'</b><small>'+esc(pkgName(it.pkg))+(it.cat?" · "+esc(it.cat.title):"")+'</small></button>'}
  $("liveGrid").insertAdjacentHTML("beforeend",h);liveShown=end;
  $("liveMore").classList.toggle("hidden",liveShown>=liveFiltered.length);
  $("liveEmpty").classList.toggle("hidden",liveFiltered.length>0);
  bindCards($("liveGrid"));}
$("liveMore").onclick=renderLiveMore;
var liveSearchT=null;
$("liveSearch").oninput=function(){clearTimeout(liveSearchT);liveSearchT=setTimeout(applyLiveFilter,300)};
function bindCards(grid){var bs=grid.querySelectorAll(".card:not([data-bound])");
  for(var i=0;i<bs.length;i++)(function(b){b.dataset.bound=1;b.onclick=function(){
    if(b.dataset.live!=null)openLiveItem(liveFiltered[parseInt(b.dataset.live,10)]);
    else if(b.dataset.ent!=null)openDetail(entItems[parseInt(b.dataset.ent,10)]);
  }})(bs[i]);}
function openLiveItem(it){if(!it)return;
  if(it.ch==null&&it.sub!=null){
    var gen=liveGen,seq=++liveItemsSeq;liveStack.push({items:liveItems,title:liveCatTitle});liveCatTitle=it.title;liveItems=[];buildLiveGroups();renderLive();
    $("liveStatus").textContent="جاري جلب "+it.title+"...";
    xhrJson("/api/a2/items?p="+it.pkg+"&c="+encodeURIComponent(it.c||"")+"&sub="+encodeURIComponent(it.sub),function(e,d){
      if(gen!==liveGen||seq!==liveItemsSeq)return;
      var items=((d&&d.items)||[]).map(function(x){x.pkg=it.pkg;x.cat=it.cat;return x});
      if(e||(d&&d.error)&&!items.length){var st=liveStack.pop();if(st){liveItems=st.items;liveCatTitle=st.title}buildLiveGroups();applyLiveFilter();toast("تعذر فتح "+it.title);return}
      liveItems=items;applyLiveFilter();$("liveStatus").textContent=pkgName(it.pkg)+" · "+it.title+" · "+liveItems.length+" قناة";},45000);
    return;}
  playChannel(it,liveItems,liveCatTitle);}
function playChannel(it,groupItems,groupTitle){var g=++playGen;showPlayerLoading("جاري جلب سيرفرات "+it.title+"...");
  var url="/api/a2/channel?p="+it.pkg+"&c="+encodeURIComponent(it.c||"")+
    (it.sub!=null?"&sub="+encodeURIComponent(it.sub):"")+"&ch="+encodeURIComponent(it.ch||"");
  xhrJson(url,function(e,d){if(g!==playGen)return;var sv=(d&&d.servers)||[];
    if(!sv.length||e){if(!e)hideFailedItem(it,"live");hidePlayer();toast("لا توجد سيرفرات لهذه القناة حاليًا"+(e?" ("+e.message+")":""));return}
    sv=sortServers(sv);
    playServerAt({title:(d&&d.title)||it.title,baseTitle:(d&&d.title)||it.title,item:it,servers:sv,idx:0,kind:"live",
      groupItems:groupItems||[],groupTitle:groupTitle||(it.cat?it.cat.title:"")});},60000);}

/* ---------- entertainment: A2 servers + ostora ent categories ---------- */
var entLoaded=false,entSource="all",entType="all",entItems=[],entAll=[],entShown=0,entDead={},entRenderT=null,entGen=0,ostoraCats=null,ostoraCatSel="all";
var OSTORA_KIND={"18":"series","31":"series","28":"series","21":"series","30":"series","6":"series","26":"series","2":"series","19":"movies","20":"movies","24":"movies","23":"plays","10":"programs","34":"programs"};
function titleKind(title){title=String(title||"").trim();if(/^فيلم|^مشاهدة فيلم/.test(title))return "movies";if(/^مسلسل/.test(title))return "series";if(/^مسرحية/.test(title))return "plays";if(/^برنامج|^عرض|^مصارعة|^أهداف|^ملخص/.test(title))return "programs";return ""}
var ENT_TYPES=[["all","الكل"],["movies","أفلام"],["series","مسلسلات"],["plays","مسرحيات"],["programs","برامج"]];
function loadEnt(forceRecent){entLoaded=true;buildEntSources();buildEntTypes();fetchEnt(forceRecent)}
function buildEntSources(){var all=[["all","شامل"]].concat(SERVERS.filter(function(s){return entType==="all"?!(entDead["movies:"+s[0]]&&entDead["series:"+s[0]]):!entDead[entType+":"+s[0]]})).concat([["ostora","الأسطورة"]]),h="";
  all.forEach(function(s){h+='<button class="chip focusable'+(entSource===s[0]?" on":"")+'" data-s="'+s[0]+'">'+esc(s[1])+'</button>'});
  $("entSources").innerHTML=h;var bs=$("entSources").querySelectorAll(".chip");
  for(var i=0;i<bs.length;i++)(function(b){b.onclick=function(){if(entSource===b.dataset.s)return;entSource=b.dataset.s;ostoraCatSel="all";buildEntSources();fetchEnt(false)}})(bs[i]);}
function buildEntTypes(){var h="";
  ENT_TYPES.forEach(function(t){h+='<button class="chip focusable'+(entType===t[0]?" on":"")+'" data-t="'+t[0]+'">'+esc(t[1])+'</button>'});
  $("entTypes").innerHTML=h;var bs=$("entTypes").querySelectorAll(".chip");
  for(var i=0;i<bs.length;i++)(function(b){b.onclick=function(){if(entType===b.dataset.t)return;entType=b.dataset.t;ostoraCatSel="all";buildEntTypes();fetchEnt(false)}})(bs[i]);}
var ENT_PAGE=90;
function fetchEnt(force){var gen=++entGen;entItems=[];entAll=[];entShown=0;$("entGrid").innerHTML="";$("entMore").classList.add("hidden");$("entEmpty").classList.add("hidden");
  $("entStatus").textContent="جاري التحميل من A2...";
  if(force){entDead={};buildEntSources();}
  var jobs=[];
  if(entType!=="plays"&&entType!=="programs"){
    var types=entType==="all"?["movies","series"]:[entType];
    var srcs=entSource==="all"?SERVERS.map(function(x){return x[0]}):(entSource==="ostora"?[]:[entSource]);
    types.forEach(function(t){srcs.forEach(function(s){if(!entDead[t+":"+s])jobs.push({kind:"srv",t:t,s:s})})});
  }
  if(entSource==="all"||entSource==="ostora")jobs.push({kind:"ostora"});
  if(!jobs.length){renderEnt();$("entEmpty").classList.remove("hidden");$("entEmpty").textContent=((entType==="plays"||entType==="programs")&&entSource!=="all"&&entSource!=="ostora")?"المسرحيات والبرامج متاحة من مصدر الأسطورة فقط.":"لا توجد نتائج";$("entStatus").textContent="المضاف حديثًا · 0 عمل";return}
  var pending=jobs.length,got=[],errs=[];
  function part(){if(gen!==entGen)return;
    clearTimeout(entRenderT);entRenderT=setTimeout(function(){if(gen===entGen&&pending>0)collectEnt(gen,got,false,errs,pending)},250)}
  function done(){if(gen!==entGen)return;pending--;if(pending===0){clearTimeout(entRenderT);collectEnt(gen,got,true,errs,0);if(force)toast("تم تحديث المضاف حديثًا")}else part()}
  jobs.forEach(function(job,ji){
    if(job.kind==="srv"){
      xhrJson("/api/a2/ent?t="+job.t+"&s="+job.s+(force?"&force=1":""),function(e,d){
        if(gen!==entGen)return;
        var items=(d&&d.items)||[];
        if((e||(d&&d.error))&&!items.length){entDead[job.t+":"+job.s]=1;if(errs.indexOf(srvName(job.s))<0)errs.push(srvName(job.s))}
        got[ji]=items.filter(function(it){var k=titleKind(it.title);return !k||k===job.t})
          .map(function(it){return{title:it.title,poster:it.img||"",u:it.u||"",kind:job.t,
          t:job.t,s:job.s,src:srvName(job.s)+(job.t==="movies"?" · أفلام":" · مسلسلات")}});
        done();},35000);
    }else{
      fetchOstoraEnt(force,gen,function(items,err){if(gen!==entGen)return;if(err&&errs.indexOf(err)<0)errs.push(err);got[ji]=items;done()});
    }});}
function collectEnt(gen,got,final,errs,pending){if(gen!==entGen)return;entAll=[];got.forEach(function(g){entAll=entAll.concat(g||[])});
  applyEntFilter();
  var st=entItems.length?("المضاف حديثًا · "+entItems.length+" عمل من A2"):(final?"":"جاري التحميل من A2...");
  if(!final&&entItems.length)st+=" · جاري جلب الباقي...";
  if(final)buildEntSources();
  if(final&&errs.length)st+=(st?" · ":"")+"لا يستجيب حاليًا: "+errs.join("، ");
  if(!final&&errs.length&&entItems.length)st+=" · تعذر: "+errs.join("، ");
  $("entStatus").textContent=st;
  if(entItems.length)$("entEmpty").classList.add("hidden");
  else if(final){$("entEmpty").textContent="لا توجد نتائج";$("entEmpty").classList.remove("hidden")}}
function applyEntFilter(){var q=$("entSearch").value.trim().toLowerCase();
  entItems=q?entAll.filter(function(it){return String(it.title||"").toLowerCase().indexOf(q)>=0}):entAll.slice();
  renderEnt();
  if(entItems.length)$("entEmpty").classList.add("hidden");
  else if(entAll.length){$("entEmpty").textContent="لا توجد نتائج";$("entEmpty").classList.remove("hidden")}}
function buildOstoraCats(cats){var el=$("entOstoraCats");if(!el)return;
  if(entSource!=="all"&&entSource!=="ostora"){el.innerHTML="";return}
  var h='<button class="chip focusable'+(ostoraCatSel==="all"?" on":"")+'" data-oc="all">كل أقسام الأسطورة</button>';
  cats.forEach(function(c){h+='<button class="chip focusable'+(ostoraCatSel===String(c.c)?" on":"")+'" data-oc="'+esc(c.c)+'">الأسطورة · '+esc(c.title)+'</button>'});
  el.innerHTML=h;var bs=el.querySelectorAll(".chip");
  for(var i=0;i<bs.length;i++)(function(b){b.onclick=function(){ostoraCatSel=b.dataset.oc;fetchEnt(false)}})(bs[i]);}
function fetchOstoraEnt(force,gen,cb){
  xhrJson("/api/a2/cats?p=ostora&for=ent"+(force?"&force=1":""),function(e,d){
    if(gen!==entGen)return;
    if(e||(d&&d.error)){buildOstoraCats([]);cb([],"الأسطورة");return}
    var allCats=(d&&d.cats)||[];ostoraCats=allCats;buildOstoraCats(allCats);
    var cats=allCats;
    if(ostoraCatSel!=="all")cats=cats.filter(function(c){return String(c.c)===ostoraCatSel});
    if(entType!=="all")cats=cats.filter(function(c){return OSTORA_KIND[String(c.c)]===entType});
    if(!cats.length){cb([],"");return}
    var pending=cats.length,got=[],errs=[];
    cats.forEach(function(c,ci){
      xhrJson("/api/a2/items?p=ostora&c="+encodeURIComponent(c.c||"")+(force?"&force=1":""),function(e2,d2){
        if(gen!==entGen)return;
        var items=((d2&&d2.items)||[]);
        if(e2||(d2&&d2.error)){if(!items.length&&errs.indexOf("الأسطورة · "+c.title)<0)errs.push("الأسطورة · "+c.title)}
        got[ci]=items.map(function(it){return{title:it.title,poster:it.img||"",kind:OSTORA_KIND[String(c.c)]||"",
          ostora:true,pkg:"ostora",c:it.c,sub:it.sub,ch:it.ch,cat:c,src:"الأسطورة · "+c.title}});
        if(--pending===0){var out=[];got.forEach(function(g){out=out.concat(g||[])});cb(out,errs.join("، "))}
      },45000);});},35000);}
function renderEnt(){entShown=0;$("entGrid").innerHTML="";renderEntMore()}
function renderEntMore(){var end=Math.min(entItems.length,entShown+ENT_PAGE),h="";
  for(var i=entShown;i<end;i++){var it=entItems[i];h+='<button class="card focusable" data-ent="'+i+'">'+
    (it.poster?'<img loading="lazy" src="'+esc(it.poster)+'" alt="">':'<span class="ini">'+esc(initials(it.title))+'</span>')+
    '<span class="pBody"><b>'+esc(it.title)+'</b><br><small>'+esc(it.src)+'</small></span></button>'}
  $("entGrid").insertAdjacentHTML("beforeend",h);entShown=end;bindCards($("entGrid"));
  $("entMore").classList.toggle("hidden",entShown>=entItems.length);}
$("entMore").onclick=renderEntMore;
var entSearchT=null;
$("entSearch").oninput=function(){clearTimeout(entSearchT);entSearchT=setTimeout(applyEntFilter,250)};

/* ---------- detail: servers + episodes ---------- */
var detailItem=null,detailGen=0;
function loadingHtml(t){return '<span class="loadingLine"><span class="spinner"></span> '+esc(t)+'</span>'}
function openDetail(it){if(!it)return;detailItem=it;
  $("detailTitle").textContent=it.title;$("detailMeta").textContent=it.src||"";
  var p=$("detailPoster");if(it.poster){p.src=it.poster;p.classList.remove("hidden")}else p.classList.add("hidden");
  $("detailServers").innerHTML=loadingHtml("جاري جلب السيرفرات...");
  $("detailEpisodes").innerHTML="";
  $("detail").classList.remove("hidden");
  var dg=++detailGen;
  if(it.ostora){openOstoraDetail(it,dg);return}
  xhrJson("/api/a2/ent/detail?t="+it.t+"&s="+it.s+"&u="+encodeURIComponent(it.u||""),function(e,d){
    if(dg!==detailGen)return;
    if(e){$("detailServers").innerHTML='<span class="muted">تعذر جلب السيرفرات ('+esc(e.message||"خطأ")+')</span>';return}
    var servers=[],hh=(d&&d.h)||"",ref=(d&&d.referer)||"";
    ((d&&d.direct)||[]).forEach(function(u,i){servers.push({label:"تشغيل مباشر "+(i+1),url:u,direct:true,h:hh,referer:ref})});
    ((d&&d.watch)||[]).forEach(function(u,i){
      var m=/eps?(\d+)/.exec(u);
      servers.push({label:m?("مشغّل الحلقة "+m[1]):("مشغّل "+(i+1)),url:u,direct:false,referer:ref})});
    servers=sortServers(servers);detailItem._servers=servers;
    if(!servers.length)$("detailServers").innerHTML='<span class="muted">'+(d&&d.error?esc(d.error):"لا توجد روابط تشغيل لهذا العمل في A2 حاليًا")+'</span>';
    else $("detailServers").innerHTML=servers.map(function(s,i){return '<button class="focusable" data-sv="'+i+'">▶ '+esc(s.label)+'</button>'}).join("");
    var bs=$("detailServers").querySelectorAll("button");
    for(var i=0;i<bs.length;i++)(function(b){b.onclick=function(){playEntServer(it,servers,parseInt(b.dataset.sv,10))}})(bs[i]);
    var eps=(d&&d.episodes)||[];
    if(eps.length){
      if(!servers.length)$("detailServers").innerHTML='<span class="muted">اختر حلقة من الأسفل</span>';
      var epServers=eps.map(function(ep){return{label:ep.label,url:ep.url,direct:false,referer:ref}});
      detailItem._episodes=epServers;
      $("detailEpisodes").innerHTML=epServers.map(function(s,i){return '<button class="focusable" data-ep="'+i+'">'+esc(s.label)+'</button>'}).join("");
      var eb=$("detailEpisodes").querySelectorAll("button");
      for(var j=0;j<eb.length;j++)(function(b){b.onclick=function(){playEntServer(it,epServers,parseInt(b.dataset.ep,10))}})(eb[j]);
    }else $("detailEpisodes").innerHTML='<span class="muted">لا توجد حلقات منفصلة لهذا العمل</span>';});}
function openOstoraDetail(it,dg){
  if(it.ch==null&&it.sub!=null){
    $("detailServers").innerHTML=loadingHtml("جاري جلب الحلقات...");
    xhrJson("/api/a2/items?p=ostora&c="+encodeURIComponent(it.c||"")+"&sub="+encodeURIComponent(it.sub),function(e,d){
      if(dg!==detailGen)return;
      if(e){$("detailServers").innerHTML='<span class="muted">تعذر جلب الحلقات ('+esc(e.message||"خطأ")+')</span>';return}
      var items=((d&&d.items)||[]).map(function(x){return{title:x.title,poster:x.img||"",ostora:true,
        pkg:"ostora",c:x.c,sub:x.sub,ch:x.ch,cat:it.cat,src:it.src}});
      if(!items.length){$("detailServers").innerHTML='<span class="muted">'+(d&&d.error?esc(d.error):"لا توجد عناصر هنا حاليًا")+'</span>';return}
      $("detailServers").innerHTML='<span class="muted">اختر حلقة من الأسفل</span>';
      $("detailEpisodes").innerHTML=items.map(function(x,i){return '<button class="focusable" data-ep="'+i+'">'+esc(x.title)+'</button>'}).join("");
      var bs=$("detailEpisodes").querySelectorAll("button");
      for(var i=0;i<bs.length;i++)(function(b){b.onclick=function(){openDetail(items[parseInt(b.dataset.ep,10)])}})(bs[i]);});
    return;}
  $("detailServers").innerHTML=loadingHtml("جاري جلب سيرفرات العمل...");
  var url="/api/a2/channel?p=ostora&c="+encodeURIComponent(it.c||"")+
    (it.sub!=null?"&sub="+encodeURIComponent(it.sub):"")+"&ch="+encodeURIComponent(it.ch||"");
  xhrJson(url,function(e,d){
    if(dg!==detailGen)return;
    if(e){$("detailServers").innerHTML='<span class="muted">تعذر جلب السيرفرات ('+esc(e.message||"خطأ")+')</span>';return}
    var sv=sortServers((d&&d.servers)||[]);
    if(!sv.length){$("detailServers").innerHTML='<span class="muted">لا توجد سيرفرات لهذا العمل حاليًا</span>';return}
    detailItem._servers=sv;
    $("detailServers").innerHTML=sv.map(function(s,i){return '<button class="focusable" data-sv="'+i+'">▶ '+esc(s.label||("سيرفر "+(i+1)))+'</button>'}).join("");
    var bs=$("detailServers").querySelectorAll("button");
    for(var i=0;i<bs.length;i++)(function(b){b.onclick=function(){
      playServerAt({title:it.title,baseTitle:it.title,item:it,servers:sv,idx:parseInt(b.dataset.sv,10),kind:"ent"});
    }})(bs[i]);});}
function hideFailedItem(it,kind){if(!it)return;
  if(kind==="live"){liveItems=liveItems.filter(function(x){return x!==it});applyLiveFilter();}
  else{entAll=entAll.filter(function(x){return histItemKey(x)!==histItemKey(it)});applyEntFilter();}}
function streamRank(s){var u=String(s&&s.url||"").toLowerCase();
  if(!s||s.direct===false||!isDirectUrl(u))return 3;
  if(isHlsUrl(u)||isDashUrl(u))return 0;
  if(/\.(mp4|webm|m4v|mov|3gp|mp3|aac|m4a)([?#]|$)/.test(u))return 1;
  return 2;}
function sortServers(sv){return (sv||[]).slice().sort(function(a,b){return streamRank(a)-streamRank(b)})}
function isDirectUrl(u){var l=String(u||"").toLowerCase();return l.indexOf(".m3u8")>=0||l.indexOf(".m3u")>=0||l.indexOf(".mpd")>=0||
  /\.mp4(?![a-z])/.test(l)||l.indexOf(".webm")>=0||l.indexOf(".mkv")>=0||l.indexOf(".m4v")>=0||l.indexOf(".mov")>=0||
  l.indexOf(".3gp")>=0||l.indexOf(".flv")>=0||l.indexOf(".avi")>=0||l.indexOf("mono.json")>=0||/\.ts(\?|$)/.test(l)||/\.(mp3|aac|m4a)(\?|$)/.test(l)}

/* ---------- playback helpers ---------- */
function playServerAt(o){var sv=o.servers||[],s=sv[o.idx];if(!s)return;var g=++playGen;
  var title=o.baseTitle&&s.label?o.baseTitle+" · "+s.label:(o.title||"");
  var next=function(){if(o.idx+1<sv.length){toast("تعذر هذا المصدر، أجرّب التالي...");
      playServerAt({title:o.baseTitle||o.title,baseTitle:o.baseTitle,item:o.item,servers:sv,idx:o.idx+1,kind:o.kind,groupItems:o.groupItems,groupTitle:o.groupTitle});}
    else {hideFailedItem(o.item,o.kind);showPlayerFail("تعذر تشغيل المصادر المتاحة، أُخفي العنصر لهذه الجلسة. يمكنك إعادة الفحص بالتحديث");}};
  $("detail").classList.add("hidden");
  if(s.direct!==false&&isDirectUrl(s.url)&&s.url.indexOf("<<R>>")<0){
    openPlayer({title:title,baseTitle:o.baseTitle,url:s.url,h:s.h||"",kind:o.kind,item:o.item,servers:sv,
      serverIndex:o.idx,groupItems:o.groupItems,groupTitle:o.groupTitle,sourceUrl:s.url,sourceLabel:s.label||"",onFail:next});return}
  showPlayerLoading("جاري استخراج البث من "+(s.label||"المصدر")+"...");
  xhrJson("/api/resolve-url?url="+encodeURIComponent(s.url)+
    "&referer="+encodeURIComponent(s.referer||"")+"&fresh=1",function(e,d){
    if(g!==playGen)return;
    if(e||!d||!d.ok||!d.url){next();return}
    openPlayer({title:title,baseTitle:o.baseTitle,url:d.url,h:d.h||"",kind:o.kind,item:o.item,servers:sv,
      serverIndex:o.idx,groupItems:o.groupItems,groupTitle:o.groupTitle,sourceUrl:s.url,sourceLabel:s.label||"",onFail:next});},70000);}
function playEntServer(it,servers,idx){playServerAt({title:it.title,baseTitle:it.title,item:it,servers:servers,idx:idx,kind:"ent"})}
var closeBtns=document.querySelectorAll("[data-close]");
for(var i=0;i<closeBtns.length;i++)(function(b){b.onclick=function(){$(b.dataset.close).classList.add("hidden")}})(closeBtns[i]);

/* ---------- updates ---------- */
function loadUpdates(check,cb){xhrJson("/api/updates"+(check?"?check=1":""),function(e,d){cb(d||null)})}
function updatesHtml(d){if(!d)return '<span class="muted">تعذر جلب التحديثات</span>';
  var h="<p>الإصدار الحالي: <b>"+esc(d.currentVersion||d.version||"")+"</b>";
  if(d.hasUpdate)h+="<br>يوجد تحديث جديد: <b>"+esc(d.version)+"</b>";
  else h+="<br>أنت على أحدث إصدار معروف";
  h+="</p>";
  if(d.releaseNotes&&d.releaseNotes.length)h+="<ul>"+d.releaseNotes.map(function(n){return "<li>"+esc(n)+"</li>"}).join("")+"</ul>";
  if(d.upcoming&&d.upcoming.length)h+="<h3>القادم</h3><ul>"+d.upcoming.map(function(u){
    return "<li><b>"+esc(u.title)+"</b> — "+esc(u.desc||"")+" <span class='muted'>("+esc(u.status||"")+")</span></li>"}).join("")+"</ul>";
  if(d.hasUpdate&&d.apkUrl)h+='<button class="moreBtn focusable" id="dlUpdate">تنزيل التحديث</button>';
  return h}
function refreshCurrent(){
  if(curTab==="live"){if(!liveLoaded){showTab("live");return}toast("جاري تحديث أقسام المباشر...");loadLiveCats(true);}
  else if(curTab==="ent"){if(!entLoaded){showTab("ent");return}fetchEnt(true);}
  else{$("homeUpdates").innerHTML='<span class="muted">جاري فحص التحديثات...</span>';loadUpdates(true,function(d){$("homeUpdates").innerHTML="<h3 style='margin-top:0'>التحديثات</h3>"+updatesHtml(d);toast("تم فحص التحديثات")})}
}
$("refreshBtn").onclick=refreshCurrent;
$("updatesBtn").onclick=function(){$("updates").classList.remove("hidden");
  $("updatesBody").innerHTML=loadingHtml("جاري الفحص...");
  loadUpdates(true,function(d){$("updatesBody").innerHTML=updatesHtml(d);
    var b=$("dlUpdate");if(b)b.onclick=function(){b.disabled=true;b.textContent="جاري تنزيل التحديث... تابع الإشعار بالأعلى";setTimeout(function(){b.disabled=false;b.textContent="تنزيل التحديث"},8000);if(window.Android&&Android.downloadUpdate)Android.downloadUpdate(d.apkUrl);else if(window.Android&&Android.openExternal)Android.openExternal(d.apkUrl);else window.open(d.apkUrl)}});};
loadUpdates(false,function(d){$("homeUpdates").innerHTML="<h3 style='margin-top:0'>التحديثات</h3>"+updatesHtml(d)});
renderHistory();

/* ---------- watch history + resume ---------- */
var HIST_LIMIT=60,histSaveTimer=null;
function loadHistory(){try{var a=JSON.parse(localStorage.getItem("shamel_history")||"[]");return Array.isArray(a)?a.filter(function(x){return x&&x.item&&x.kind}):[]}catch(e){return []}}
function storeHistory(a){try{localStorage.setItem("shamel_history",JSON.stringify(a.slice(0,HIST_LIMIT)))}catch(e){}}
function histItemKey(it){it=it||{};if(it.pkg||(it.ch!=null&&it.c!=null))return [it.pkg||"",it.c||"",it.sub==null?"":it.sub,it.ch==null?"":it.ch].join("|");return [it.s||"",it.u||it.title||""].join("|")}
function histKey(o){o=o||{};var k=(o.kind||"ent")+"|"+histItemKey(o.item);if(o.kind!=="live")k+="|"+(o.sourceUrl||o.title||"");return k}
function histIndex(h,o){var k=histKey(o);for(var i=0;i<h.length;i++)if(histKey(h[i])===k)return i;return -1}
function findResume(o){if(!o||o.kind==="live"||!o.item)return 0;var h=loadHistory(),i=histIndex(h,o);if(i<0)return 0;var e=h[i],p=Number(e.pos)||0,d=Number(e.dur)||0;if(p<5)return 0;if(d>0&&p>=d-10)return 0;return p}
function recordPlay(o){if(!o||!o.item)return;var h=loadHistory(),i=histIndex(h,o),old=i>=0?h[i]:null;
  var servers=null;
  if(o.kind!=="live"&&o.servers&&o.servers.length){var from=Math.max(0,o.serverIndex||0),to=Math.min(o.servers.length,from+8);
    servers=o.servers.slice(from,to).map(function(s){return{label:s.label,url:s.url,direct:s.direct,referer:s.referer||"",h:s.h||""}})}
  var e={kind:o.kind||"ent",item:o.item,title:o.title||o.baseTitle||"",baseTitle:o.baseTitle||o.title||"",sourceUrl:o.sourceUrl||"",serverLabel:o.sourceLabel||"",groupTitle:o.groupTitle||"",servers:servers,serverIndex:servers?0:(o.serverIndex||0),pos:old?(Number(old.pos)||0):0,dur:old?(Number(old.dur)||0):0,ts:Date.now()};
  if(i>=0)h.splice(i,1);h.unshift(e);storeHistory(h);renderHistory();}
function saveProgress(force){if(!cur||cur.kind==="live"||!cur.item||!cur.startedPlayback)return;var p=video.currentTime,d=video.duration;if(!isFinite(p)||p<=0)return;
  var h=loadHistory(),i=histIndex(h,cur);if(i<0)return;var e=h[i];if(e.kind==="live")return;
  if(d&&isFinite(d)&&d>0){e.dur=Math.floor(d);e.pos=(p>=d-10||video.ended)?0:Math.floor(p)}else e.pos=Math.floor(p);
  storeHistory(h);if(force)renderHistory();}
function scheduleProgressSave(){if(histSaveTimer||!cur||cur.kind==="live")return;histSaveTimer=setTimeout(function(){histSaveTimer=null;saveProgress(true)},7000)}
function applyResume(){if(!cur||cur.resumeApplied||cur.kind==="live"||!cur.resumePos)return;var d=video.duration;if(!d||!isFinite(d)||d<=1)return;
  var p=Number(cur.resumePos)||0;if(p<5||p>=d-5){cur.resumeApplied=true;return}
  try{video.currentTime=p;cur.resumeApplied=true;toast("متابعة من "+fmtTime(p))}catch(e){}}
function histKindName(e){return e.kind==="live"?"مباشر":"ترفيه"}
function renderHistory(){var box=$("homeHistory");if(!box)return;var h=loadHistory();if(!h.length){box.classList.add("hidden");box.innerHTML="";return}
  var s='<div class="histHead"><h3>سجل المشاهدة</h3><button class="chip focusable" id="histClear">مسح السجل</button></div><div class="histList">';
  h.forEach(function(e,i){var p=e.kind!=="live"&&e.dur>0&&e.pos>0?Math.min(100,Math.round(e.pos/e.dur*100)):0;var img=e.item&&e.item.poster?e.item.poster:"";
    s+='<button class="histItem focusable" data-h="'+i+'">'+(img?'<img loading="lazy" src="'+esc(img)+'" alt="">':'<span class="histIcon">'+(e.kind==="live"?"📺":"🎬")+'</span>')+
      '<span class="histText"><b>'+esc(e.title||e.baseTitle||"")+'</b><small>'+esc(histKindName(e))+(e.kind!=="live"&&e.dur>0?" · "+(e.pos>0?"توقف عند "+fmtTime(e.pos)+" · "+p+"%":"مكتمل"):"")+'</small>'+
      (p>0?'<i class="histBar"><u style="width:'+p+'%"></u></i>':'')+'</span></button>';});
  box.innerHTML=s+'</div>';box.classList.remove("hidden");
  var bs=box.querySelectorAll(".histItem");for(var j=0;j<bs.length;j++)(function(b){b.onclick=function(){playHistory(parseInt(b.dataset.h,10))}})(bs[j]);
  var c=$("histClear");if(c)c.onclick=function(){try{localStorage.removeItem("shamel_history")}catch(e){}renderHistory();toast("تم مسح سجل المشاهدة")};}
function playHistory(i){var h=loadHistory(),e=h[i];if(!e||!e.item){toast("العنصر غير متاح");return}
  if(e.kind==="live"){if(e.item.pkg)playChannel(e.item,[],e.groupTitle||"");else openDetail(e.item);return}
  var sv=(e.servers||[]).filter(function(s){return s&&s.url});
  if(sv.length)playServerAt({title:e.baseTitle||e.title,baseTitle:e.baseTitle||e.title,item:e.item,servers:sv,idx:0,kind:"ent"});
  else openDetail(e.item);}

/* ---------- player (lowest quality first, native/HLS/DASH) ---------- */
var ICON_PLAY='<svg viewBox="0 0 24 24" width="100%" height="100%" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>';
var ICON_PAUSE='<svg viewBox="0 0 24 24" width="100%" height="100%" fill="currentColor"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>';
var ICON_VOL='<svg viewBox="0 0 24 24" width="100%" height="100%" fill="currentColor"><path d="M4 9v6h4l5 4V5L8 9H4zm12.5 3a4.5 4.5 0 0 1-1.5 3.35V8.65A4.5 4.5 0 0 1 16.5 12zm0-7.9v2.1a7.5 7.5 0 0 1 0 11.6v2.1a9.5 9.5 0 0 0 0-15.8z"/></svg>';
var ICON_MUTE='<svg viewBox="0 0 24 24" width="100%" height="100%" fill="currentColor"><path d="M4 9v6h4l5 4V5L8 9H4zm12.2.4L14.8 10.8 16.5 12.5l-1.7 1.7 1.4 1.4 1.7-1.7 1.7 1.7 1.4-1.4-1.7-1.7 1.7-1.7-1.4-1.4-1.7 1.7-1.7-1.7z"/></svg>';
var video=$("video"),hls=null,dash=null,cur=null,stretchMode=0,hideTimer=null,loadTimer=null,LOAD_WAIT=25000,netRetries=0,playGen=0,menuOpen=false,lastFocus=null;
var playerPlaybackRate=parseFloat(pref("speed","1"))||1;
function proxyUrl(url,h){return "/proxy?u="+encodeURIComponent(url)+"&h="+encodeURIComponent(h||"")}
function pLoadingShow(text){var l=$("pLoading");l.classList.remove("hidden");l.classList.remove("error");$("pLoadingText").textContent=text||""}
function pLoadingHide(){$("pLoading").classList.add("hidden");$("pLoading").classList.remove("error")}
function setControls(on){$("player").classList.toggle("controls-on",!!on)}
function showControls(){if($("player").classList.contains("hidden"))return;setControls(true);clearTimeout(hideTimer);
  if(!video.paused&&!menuOpen&&!$("player").classList.contains("failed")){hideTimer=setTimeout(function(){if(!video.paused&&!menuOpen&&!$("player").classList.contains("hidden"))setControls(false)},4500)}}
function pokePlayerBar(){showControls()}
function setQualityBadge(t){var b=$("playerQuality");b.textContent=t||"";b.classList.toggle("hidden",!t)}
function actualQuality(){if(video.videoHeight)setQualityBadge(video.videoHeight+"p")}
function fmtTime(s){s=Math.max(0,Math.floor(s||0));var h=Math.floor(s/3600),m=Math.floor((s%3600)/60),x=s%60;
  return (h?h+":"+(m<10?"0":"")+m:m)+":"+(x<10?"0":"")+x}
function updateTimeUI(){var live=cur&&cur.kind==="live",seek=$("pSeek");
  if(live){seek.disabled=true;seek.value=0;seek.style.setProperty("--p","0%");$("pBuf").style.width="0%";$("pCur").textContent="مباشر";$("pDur").textContent="";return}
  var d=video.duration;
  if(!d||!isFinite(d)){seek.disabled=true;seek.value=0;seek.style.setProperty("--p","0%");$("pBuf").style.width="0%";$("pCur").textContent=fmtTime(video.currentTime);$("pDur").textContent="--:--";return}
  seek.disabled=false;var p=Math.max(0,Math.min(1,video.currentTime/d));seek.value=Math.round(p*1000);seek.style.setProperty("--p",(p*100).toFixed(2)+"%");
  $("pCur").textContent=fmtTime(video.currentTime);$("pDur").textContent=fmtTime(d);
  var buf=0;try{if(video.buffered.length)buf=video.buffered.end(video.buffered.length-1)}catch(e){}
  $("pBuf").style.width=Math.max(0,Math.min(100,buf/d*100)).toFixed(2)+"%";}
function updatePlayButton(){var playing=!video.paused&&!video.ended;var svg=playing?ICON_PAUSE:ICON_PLAY;
  $("pPlay").innerHTML=svg;$("pBigPlay").innerHTML=svg;$("player").classList.toggle("paused",!playing);}
function updateMuteButton(){var m=video.muted||video.volume===0;$("pMute").innerHTML=m?ICON_MUTE:ICON_VOL;}
function updateSpeedLabel(){var r=video.playbackRate||1;var s=(Math.round(r*100)/100)+"x";$("pSpeedLabel").textContent=s}
function resetTimeUI(){var seek=$("pSeek");if(!seek)return;try{seek.disabled=true;seek.value=0;seek.style.setProperty("--p","0%");$("pBuf").style.width="0%";$("pCur").textContent="0:00";$("pDur").textContent="--:--"}catch(e){}}
function stopPlayback(){clearTimeout(loadTimer);loadTimer=null;clearTimeout(histSaveTimer);histSaveTimer=null;
  if(hls){var h=hls;hls=null;try{h.destroy()}catch(e){}}
  if(dash){var d=dash;dash=null;try{d.reset()}catch(e){}}
  try{video.onerror=null;video.pause();video.removeAttribute("src");video.load()}catch(e){}
  try{video.currentTime=0}catch(e){}
  try{video.removeAttribute("poster");video.style.opacity="0"}catch(e){}
  $("player").classList.remove("loading","paused");$("player").classList.remove("failed");pLoadingHide();setQualityBadge("");resetTimeUI();updatePlayButton();}
function hidePlayer(){saveProgress(true);playGen++;var open=!$("player").classList.contains("hidden");stopPlayback();hideMenu(true);cur=null;
  clearTimeout(hideTimer);$("player").classList.add("hidden");$("player").classList.remove("controls-on","paused","loading","failed");$("playerLive").classList.add("hidden");
  if(open){if(window.Android&&Android.setImmersive)Android.setImmersive(false);if(window.Android&&Android.keepAwake)Android.keepAwake(false)}}
function showPlayerLoading(text){saveProgress(false);stopPlayback();cur=null;hideMenu(true);
  $("player").classList.remove("hidden","failed");$("playerTitle").textContent="";$("playerSub").textContent="";setQualityBadge("");$("playerLive").classList.add("hidden");$("pEpisodes").classList.add("hidden");
  $("player").classList.add("controls-on");pLoadingShow(text);clearTimeout(hideTimer);
  if(window.Android&&Android.setImmersive)Android.setImmersive(true);if(window.Android&&Android.keepAwake)Android.keepAwake(true);}
function showPlayerFail(msg){saveProgress(false);playGen++;stopPlayback();cur=null;hideMenu(true);
  $("player").classList.remove("hidden","paused","loading");$("player").classList.add("failed","controls-on");
  $("playerTitle").textContent="تعذر التشغيل";$("playerSub").textContent=msg||"";setQualityBadge("");$("playerLive").classList.add("hidden");$("pEpisodes").classList.add("hidden");
  pLoadingShow(msg||"تعذر تشغيل هذا المصدر");$("pLoading").classList.add("error");clearTimeout(hideTimer);}
function togglePlay(){if(!cur)return;if(video.paused){var p=video.play();if(p&&p.catch)p.catch(function(){})}else video.pause();}
function seekBy(sec){if(!cur)return;var d=video.duration;if(!d||!isFinite(d)){toast("هذا البث لا يدعم التقديم");return}
  video.currentTime=Math.max(0,Math.min(d,video.currentTime+sec));showControls();updateTimeUI();}
function isHlsUrl(u){var l=String(u||"").toLowerCase();return l.indexOf(".m3u8")>=0||l.indexOf(".m3u")>=0||l.indexOf("mono.json")>=0||l.indexOf("m3u8")>=0}
function isDashUrl(u){return String(u||"").toLowerCase().indexOf(".mpd")>=0}
function hideMenu(silent){if(!menuOpen){$("pMenu").classList.add("hidden");return}
  $("pMenu").classList.add("hidden");$("pMenu").innerHTML="";menuOpen=false;
  if(!silent&&lastFocus&&document.documentElement.contains(lastFocus)&&lastFocus.focus){try{lastFocus.focus()}catch(e){}}
  lastFocus=null;if(!silent&&!$("player").classList.contains("hidden"))showControls();}
function showMenu(title,items){if(!items||!items.length){toast("لا توجد خيارات متاحة");return}
  lastFocus=document.activeElement;var h='<div class="pMenuHead"><b>'+esc(title)+'</b><button class="menuClose focusable" id="menuClose" aria-label="إغلاق القائمة">✕</button></div>';
  h+=items.map(function(it,i){return '<button class="menuItem focusable'+(it.on?' on':'')+'" data-i="'+i+'"><span>'+esc(it.label)+(it.sub?'<br><span class="menuSub">'+esc(it.sub)+'</span>':'')+'</span>'+(it.on?'<span class="menuCheck">✓</span>':'')+'</button>'}).join("");
  var m=$("pMenu");m.innerHTML=h;m.classList.remove("hidden");menuOpen=true;showControls();
  $("menuClose").onclick=function(){hideMenu()};
  var bs=m.querySelectorAll(".menuItem");
  for(var i=0;i<bs.length;i++)(function(b){b.onclick=function(){var it=items[parseInt(b.dataset.i,10)];hideMenu(true);if(it&&it.fn)it.fn();showControls();}})(bs[i]);
  var first=bs.length?bs[0]:$("menuClose");if(first)try{first.focus()}catch(e){}}
function openPlayer(opts){var g=playGen,fired=false,fail=opts.onFail;
  opts.onFail=function(){if(fired||g!==playGen)return;fired=true;stopPlayback();if(fail)fail();else showPlayerFail("تعذر تشغيل هذا المصدر، جرّب مصدرًا آخر")};
  saveProgress(false);opts.resumePos=findResume(opts);opts.resumeApplied=false;
  cur=opts;hideMenu(true);$("player").classList.remove("hidden","failed","loading");
  $("playerTitle").textContent=opts.title||"";$("playerSub").textContent=opts.subtitle||"";
  $("playerLive").classList.toggle("hidden",opts.kind!=="live");setQualityBadge("");
  $("pEpisodes").classList.toggle("hidden",opts.kind!=="ent");
  $("pGroup").classList.toggle("hidden",!(opts.groupItems&&opts.groupItems.length));
  $("pSources").classList.toggle("hidden",!(opts.servers&&opts.servers.length>1));
  video.removeAttribute("poster");video.style.background="#000";video.style.opacity="0";video.playbackRate=playerPlaybackRate;updateSpeedLabel();updatePlayButton();updateMuteButton();
  $("player").classList.add("paused","controls-on");pLoadingShow("جاري بدء البث...");clearTimeout(hideTimer);
  if(window.Android&&Android.setImmersive)Android.setImmersive(true);if(window.Android&&Android.keepAwake)Android.keepAwake(true);
  if(viewMode==="tv"){try{$("pPlay").focus()}catch(e){}}
  startStream(opts.url,opts.h);}
function armLoadTimeout(){clearTimeout(loadTimer);
  loadTimer=setTimeout(function(){if($("player").classList.contains("hidden"))return;if(video.paused||video.readyState<3){if(cur&&cur.onFail)cur.onFail();else showPlayerFail("تعذر بدء البث، جرّب مصدرًا آخر")}},LOAD_WAIT)}
function gotData(){if(!loadTimer&&video.readyState<3&&!$("player").classList.contains("hidden"))armLoadTimeout()}
function startStream(url,h){stopPlayback();try{video.currentTime=0}catch(e){}resetTimeUI();netRetries=0;$("player").classList.add("loading");pLoadingShow("جاري بدء البث...");armLoadTimeout();
  var low=String(url||"").toLowerCase(),src=proxyUrl(url,h);
  if(isDashUrl(low)){if(window.dashjs){startDash(src);return}if(cur&&cur.onFail)cur.onFail();return}
  if(isHlsUrl(low)&&window.Hls&&Hls.isSupported()){startHls(src);return}
  video.onerror=function(){
    if(window.Hls&&Hls.isSupported()&&!hls&&!isDashUrl(low)&&!/\.(mp4|webm|mkv|m4v|mov|flv|avi|mp3|aac|m4a)(\?|$)/.test(low)){startHls(src);return}
    if(cur&&cur.onFail)cur.onFail();};
  video.src=src;video.load();var p=video.play();if(p&&p.catch)p.catch(function(){});
  if(isHlsUrl(low)&&!(window.Hls&&Hls.isSupported())){/* native HLS */}}
function startHls(src){try{hls=new Hls({startLevel:0,capLevelToPlayerSize:false,
    maxBufferLength:20,maxMaxBufferLength:40,backBufferLength:10,maxBufferSize:30*1000*1000,
    startFragPrefetch:true,testBandwidth:false,abrEwmaDefaultEstimate:150000,
    manifestLoadingTimeOut:20000,manifestLoadingMaxRetry:3,manifestLoadingRetryDelay:800,
    levelLoadingTimeOut:20000,levelLoadingMaxRetry:4,levelLoadingRetryDelay:800,
    fragLoadingTimeOut:45000,fragLoadingMaxRetry:5,fragLoadingRetryDelay:600,
    liveSyncDurationCount:3,enableWorker:true,lowLatencyMode:false,
    xhrSetup:function(xhr){xhr.withCredentials=false}});
  }catch(e){if(cur&&cur.onFail)cur.onFail();return}
  hls.on(Hls.Events.FRAG_LOADED,gotData);
  hls.on(Hls.Events.MANIFEST_LOADED,gotData);
  hls.loadSource(src);hls.attachMedia(video);
  hls.on(Hls.Events.MANIFEST_PARSED,function(e,data){
    if(data.levels&&data.levels.length){var lowest=0;
      data.levels.forEach(function(l,i){if((l.height||9999)<(data.levels[lowest].height||9999))lowest=i});
      try{hls.currentLevel=lowest;hls.nextLevel=lowest}catch(err){}}
    video.play().catch(function(){});});
  hls.on(Hls.Events.LEVEL_SWITCHED,function(e,data){var l=hls.levels[data.level];if(l&&l.height)setQualityBadge(l.height+"p")});
  hls.on(Hls.Events.ERROR,function(e,data){if(!data||!data.fatal)return;
    if(data.type===Hls.ErrorTypes.NETWORK_ERROR&&netRetries<3){netRetries++;pLoadingShow("انقطع البث، إعادة المحاولة...");$("player").classList.add("loading");try{hls.startLoad()}catch(err){}}
    else if(data.type===Hls.ErrorTypes.MEDIA_ERROR&&netRetries<2){netRetries++;try{hls.recoverMediaError()}catch(err){}}
    else if(cur&&cur.onFail)cur.onFail();
    else showPlayerFail("تعذر تشغيل هذا المصدر، جرّب مصدرًا آخر");});}
function dashLowest(){try{var reps=dash.getRepresentationsByType("video")||[],lo=-1;
  for(var i=0;i<reps.length;i++)if(lo<0||(reps[i].bandwidth||0)<(reps[lo].bandwidth||0))lo=i;
  if(lo>=0)dash.setRepresentationForTypeByIndex("video",lo,true)}catch(e){}}
function startDash(src){try{dash=dashjs.MediaPlayer().create();
  dash.updateSettings({streaming:{abr:{initialBitrate:{video:150,audio:64},autoSwitchBitrate:{video:false,audio:false}},buffer:{fastSwitchEnabled:false}}});
  dash.initialize(video,src,true);
  dash.on(dashjs.MediaPlayer.events.STREAM_INITIALIZED,function(){dashLowest();gotData()});
  if(dashjs.MediaPlayer.events.FRAGMENT_LOADING_COMPLETED)dash.on(dashjs.MediaPlayer.events.FRAGMENT_LOADING_COMPLETED,gotData);
  dash.on(dashjs.MediaPlayer.events.ERROR,function(){if(cur&&cur.onFail)cur.onFail()});
  dash.on(dashjs.MediaPlayer.events.QUALITY_CHANGE_RENDERED,function(e){try{var r=e.newRepresentation||dash.getCurrentRepresentationForType("video");if(r&&r.height)setQualityBadge(r.height+"p")}catch(err){}});
  }catch(e){if(cur&&cur.onFail)cur.onFail()}}
function onPlaying(){if($("player").classList.contains("hidden"))return;clearTimeout(loadTimer);loadTimer=null;netRetries=0;pLoadingHide();$("player").classList.remove("loading","failed");video.style.opacity="1";if(cur)cur.startedPlayback=true;applyResume();recordPlay(cur);updatePlayButton();actualQuality();showControls()}
video.addEventListener("playing",onPlaying);
video.addEventListener("play",function(){if($("player").classList.contains("hidden"))return;$("player").classList.remove("paused");updatePlayButton();if(!menuOpen)showControls()});
video.addEventListener("pause",function(){if($("player").classList.contains("hidden"))return;saveProgress(false);if(cur&&cur.startedPlayback){clearTimeout(loadTimer);loadTimer=null;}$("player").classList.add("paused");updatePlayButton();showControls()});
video.addEventListener("ended",function(){if($("player").classList.contains("hidden"))return;saveProgress(true);$("player").classList.add("paused");updatePlayButton();showControls()});
video.addEventListener("waiting",function(){if($("player").classList.contains("hidden"))return;$("player").classList.add("loading");pLoadingShow("جاري التحميل...");if(!video.paused)armLoadTimeout()});
video.addEventListener("canplay",function(){if($("player").classList.contains("hidden"))return;applyResume();if(video.paused){pLoadingHide();$("player").classList.remove("loading")}updateTimeUI()});
video.addEventListener("loadedmetadata",function(){if($("player").classList.contains("hidden"))return;applyResume();updateTimeUI();gotData()});
video.addEventListener("durationchange",function(){if(!$("player").classList.contains("hidden"))updateTimeUI()});
video.addEventListener("timeupdate",function(){if(!$("player").classList.contains("hidden")){updateTimeUI();scheduleProgressSave()}});
video.addEventListener("progress",function(){if(!$("player").classList.contains("hidden")){gotData();updateTimeUI()}});
video.addEventListener("volumechange",updateMuteButton);
video.addEventListener("ratechange",function(){updateSpeedLabel();var r=Math.round((video.playbackRate||1)*100)/100;if(playerPlaybackRate!==r){playerPlaybackRate=r;setPref("speed",r)}});
video.addEventListener("resize",actualQuality);
$("pSeek").oninput=function(){if(!cur||cur.kind==="live")return;var d=video.duration;if(d&&isFinite(d)){video.currentTime=($("pSeek").value/1000)*d;updateTimeUI()}};
$("player").addEventListener("mousemove",function(){if(!$("player").classList.contains("hidden"))showControls()});
$("player").addEventListener("touchstart",function(){if(!$("player").classList.contains("hidden"))showControls()},{passive:true});
video.addEventListener("click",function(){if(menuOpen){hideMenu();return}if(!$("player").classList.contains("controls-on")){showControls();return}togglePlay()});
$("pPlay").onclick=togglePlay;$("pBigPlay").onclick=togglePlay;$("pClose").onclick=hidePlayer;
$("pRew").onclick=function(){seekBy(-10)};$("pFwd").onclick=function(){seekBy(10)};
$("pMute").onclick=function(){video.muted=!video.muted;updateMuteButton();showControls()};
$("pStretch").onclick=function(){stretchMode=(stretchMode+1)%3;video.className=["fit","fill","zoom"][stretchMode];toast(["ملاءمة الشاشة","تمديد كامل","تكبير"][stretchMode]);showControls()};
$("pSpeed").onclick=function(){var rates=[0.5,0.75,1,1.25,1.5,2];showMenu("سرعة التشغيل",rates.map(function(r){return{label:(r===1?"عادي":r+"x"),on:Math.abs((video.playbackRate||1)-r)<0.01,fn:function(){video.playbackRate=r;playerPlaybackRate=r;setPref("speed",r);updateSpeedLabel();toast("السرعة: "+(r===1?"عادي":r+"x"))}}}))};
$("pQualities").onclick=function(){
  if(hls&&hls.levels&&hls.levels.length){var items=hls.levels.map(function(l,i){
      return{label:(l.height?l.height+"p":"جودة "+(i+1))+(l.bitrate?" · "+Math.round(l.bitrate/1000)+"kbps":""),sub:(l.width&&l.height?l.width+"×"+l.height:""),on:hls.currentLevel===i,fn:function(){hls.currentLevel=i;toast("الجودة: "+(l.height?l.height+"p":("جودة "+(i+1))))}}});
    items.push({label:"تلقائي",sub:"اختيار أفضل جودة مناسبة",on:hls.autoLevelEnabled,fn:function(){hls.currentLevel=-1;toast("جودة تلقائية")}});showMenu("الجودات المتاحة",items);return}
  if(dash){try{var list=dash.getRepresentationsByType("video")||[],curR=dash.getCurrentRepresentationForType("video");
    if(list.length>1){var dItems=list.map(function(q,i){return{label:(q.height?q.height+"p":"جودة "+(i+1))+(q.bandwidth?" · "+Math.round(q.bandwidth/1000)+"kbps":""),sub:(q.width&&q.height?q.width+"×"+q.height:""),on:!!(curR&&curR.id===q.id),fn:function(){dash.updateSettings({streaming:{abr:{autoSwitchBitrate:{video:false}}}});dash.setRepresentationForTypeByIndex("video",i,true);toast("الجودة: "+(q.height?q.height+"p":("جودة "+(i+1))))}}});
    dItems.push({label:"تلقائي",sub:"اختيار أفضل جودة مناسبة",on:false,fn:function(){dash.updateSettings({streaming:{abr:{autoSwitchBitrate:{video:true}}}});toast("جودة تلقائية")}});showMenu("الجودات المتاحة",dItems);return}}catch(e){}}
  toast("هذا البث يوفر جودة واحدة فقط"+(video.videoHeight?": "+video.videoHeight+"p":""));};
$("pAudio").onclick=function(){
  if(hls&&hls.audioTracks&&hls.audioTracks.length>1){showMenu("المسارات الصوتية",hls.audioTracks.map(function(t,i){return{label:t.name||t.lang||("مسار "+(i+1)),sub:t.lang||"",on:hls.audioTrack===i,fn:function(){hls.audioTrack=i;toast("تم اختيار المسار الصوتي")}}}));return}
  if(dash){try{var tracks=dash.getTracksFor("audio"),curT=dash.getCurrentTrackFor("audio");
    if(tracks.length>1){showMenu("المسارات الصوتية",tracks.map(function(t,i){return{label:t.lang||t.codec||("مسار "+(i+1)),sub:t.codec||"",on:!!(curT&&curT.index===t.index),fn:function(){dash.setCurrentTrack(t);toast("تم اختيار المسار الصوتي")}}}));return}}catch(e){}}
  toast("هذا البث فيه مسار صوتي واحد");};
$("pSubtitles").onclick=function(){
  if(hls&&hls.subtitleTracks&&hls.subtitleTracks.length){
    var items=[{label:"إيقاف الترجمة",on:hls.subtitleTrack===-1,fn:function(){hls.subtitleTrack=-1;hls.subtitleDisplay=false;toast("تم إيقاف الترجمة")}}];
    hls.subtitleTracks.forEach(function(t,i){items.push({label:t.name||t.lang||("ترجمة "+(i+1)),sub:t.lang||"",on:hls.subtitleTrack===i,fn:function(){hls.subtitleTrack=i;hls.subtitleDisplay=true;toast("تم اختيار الترجمة")}})});
    showMenu("الترجمات",items);return}
  if(dash){try{var texts=dash.getTracksFor("text");if(texts.length){
    var dItems=[{label:"إيقاف الترجمة",on:true,fn:function(){dash.setTextTrack(-1);toast("تم إيقاف الترجمة")}}];
    texts.forEach(function(t,i){dItems.push({label:t.lang||t.codec||("ترجمة "+(i+1)),sub:t.codec||"",on:false,fn:function(){dash.setTextTrack(i);toast("تم اختيار الترجمة")}})});
    showMenu("الترجمات",dItems);return}}catch(e){}}
  if(video.textTracks&&video.textTracks.length){
    var nItems=[{label:"إيقاف الترجمة",on:true,fn:function(){for(var k=0;k<video.textTracks.length;k++)video.textTracks[k].mode="disabled";toast("تم إيقاف الترجمة")}}];
    for(var i=0;i<video.textTracks.length;i++)(function(t,i){nItems.push({label:t.label||t.language||("ترجمة "+(i+1)),on:t.mode==="showing",fn:function(){for(var k=0;k<video.textTracks.length;k++)video.textTracks[k].mode=(k===i)?"showing":"disabled";toast("تم اختيار الترجمة")}})})(video.textTracks[i],i);
    showMenu("الترجمات",nItems);return}
  toast("لا توجد ترجمات متاحة لهذا البث");};
$("pGroup").onclick=function(){
  if(!cur||!cur.groupItems||!cur.groupItems.length){toast("لا توجد مجموعة لهذا العمل");return}
  var items=cur.groupItems.slice(0,200).map(function(it){return{label:it.title,sub:pkgName(it.pkg),on:!!(cur.item&&it.ch===cur.item.ch&&it.pkg===cur.item.pkg),fn:function(){playChannel(it,cur.groupItems,cur.groupTitle)}}});
  showMenu("القنوات في: "+(cur.groupTitle||"المجموعة"),items);};
$("pSources").onclick=function(){
  if(!cur||!cur.servers||cur.servers.length<2){toast("لا توجد مصادر بديلة لهذا العمل");return}
  showMenu("مصادر التشغيل",cur.servers.map(function(s,i){return{label:s.label||s.name||("سيرفر "+(i+1)),on:i===cur.serverIndex,fn:function(){playServerAt({title:cur.baseTitle||cur.title,baseTitle:cur.baseTitle,item:cur.item,servers:cur.servers,idx:i,kind:cur.kind,groupItems:cur.groupItems,groupTitle:cur.groupTitle})}}}));};
$("pEpisodes").onclick=function(){if(!cur||cur.kind!=="ent"||!cur.item)return;var it=cur.item;hidePlayer();openDetail(it)};
window.addEventListener("pagehide",function(){saveProgress(false)});
document.addEventListener("visibilitychange",function(){if(document.hidden)saveProgress(true)});

/* ---------- remote / D-Pad / keyboard ---------- */
function activeScope(){var p=$("player"),d=$("detail"),u=$("updates");
  if(!p.classList.contains("hidden"))return !$("pMenu").classList.contains("hidden")?$("pMenu"):p;
  if(!d.classList.contains("hidden"))return d;if(!u.classList.contains("hidden"))return u;return null}
function visibleFocusables(){var scope=activeScope(),els=scope?scope.querySelectorAll(".focusable"):document.querySelectorAll("#topbar .focusable, #view-"+curTab+" .focusable"),out=[];
  for(var i=0;i<els.length;i++){var el=els[i];if(el.classList.contains("hidden"))continue;var r=el.getBoundingClientRect();
    if(r.width>0&&r.height>0&&r.bottom>0&&r.top<window.innerHeight)out.push(el)}return out}
document.addEventListener("keydown",function(e){
  var playerOpen=!$("player").classList.contains("hidden");
  if(e.key==="Escape"){
    if(menuOpen){hideMenu();e.preventDefault();return}
    if(playerOpen){hidePlayer();e.preventDefault();return}
    if(!$("detail").classList.contains("hidden")){$("detail").classList.add("hidden");e.preventDefault();return}
    if(!$("updates").classList.contains("hidden")){$("updates").classList.add("hidden");e.preventDefault();return}
    return}
  if(playerOpen){
    if(menuOpen){if(["ArrowUp","ArrowDown","ArrowLeft","ArrowRight"].indexOf(e.key)<0)return;/* يتنقل داخل القائمة */}
    else{
      var controlsOn=$("player").classList.contains("controls-on");
      var ae=document.activeElement,onCtrl=controlsOn&&ae&&ae!==document.body&&$("player").contains(ae)&&(ae.tagName==="BUTTON"||ae.tagName==="INPUT");
      if(e.key===" "||e.key==="MediaPlayPause"){e.preventDefault();togglePlay();showControls();return}
      if(e.key==="MediaFastForward"){e.preventDefault();seekBy(10);return}
      if(e.key==="MediaRewind"){e.preventDefault();seekBy(-10);return}
      if(e.key==="ArrowLeft"||e.key==="ArrowRight"){
        if(!onCtrl){e.preventDefault();seekBy(e.key==="ArrowRight"?10:-10);return}}
      if((e.key==="ArrowUp"||e.key==="ArrowDown")&&!controlsOn){e.preventDefault();showControls();if(viewMode==="tv"){try{$("pPlay").focus()}catch(err){}}return}
    }
  }
  if(["ArrowUp","ArrowDown","ArrowLeft","ArrowRight"].indexOf(e.key)<0)return;
  var els=visibleFocusables();if(!els.length)return;
  var curEl=document.activeElement,ci=els.indexOf(curEl);
  if(ci<0){els[0].focus();e.preventDefault();return}
  var r=curEl.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2,best=null,bestScore=1e18;
  els.forEach(function(el){if(el===curEl)return;var q=el.getBoundingClientRect(),
      dx=(q.left+q.width/2)-cx,dy=(q.top+q.height/2)-cy,ok=false,score=0;
    if(e.key==="ArrowDown"&&dy>8){ok=true;score=dy*2+Math.abs(dx)}
    if(e.key==="ArrowUp"&&dy<-8){ok=true;score=-dy*2+Math.abs(dx)}
    if(e.key==="ArrowLeft"&&dx<-8){ok=true;score=-dx*2+Math.abs(dy)}
    if(e.key==="ArrowRight"&&dx>8){ok=true;score=dx*2+Math.abs(dy)}
    if(ok&&score<bestScore){bestScore=score;best=el}});
  if(best){best.focus();best.scrollIntoView({block:"nearest"});e.preventDefault()}
  else if(e.key==="ArrowDown"){if(menuOpen)$("pMenu").scrollBy(0,120);else window.scrollBy(0,300);e.preventDefault()}
  else if(e.key==="ArrowUp"){if(menuOpen)$("pMenu").scrollBy(0,-120);else window.scrollBy(0,-300);e.preventDefault()}});
window.__back=function(){
  if(!$("pMenu").classList.contains("hidden")){hideMenu();return true}
  if(!$("player").classList.contains("hidden")){hidePlayer();return true}
  if(!$("detail").classList.contains("hidden")){$("detail").classList.add("hidden");return true}
  if(!$("updates").classList.contains("hidden")){$("updates").classList.add("hidden");return true}
  if(curTab!=="home"){showTab("home");return true}
  return false};
showTab("home");
