"use strict";
var $=function(id){return document.getElementById(id)};
function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
function toast(m){var t=$("toast");t.textContent=m;t.classList.remove("hidden");clearTimeout(t._h);t._h=setTimeout(function(){t.classList.add("hidden")},2600)}
function pref(k,d){try{var v=localStorage.getItem("shamel_"+k);return v==null?d:v}catch(e){return d}}
function setPref(k,v){try{localStorage.setItem("shamel_"+k,v)}catch(e){}}
function xhrJson(url,cb){var x=new XMLHttpRequest(),done=false;
  function fin(e,d){if(done)return;done=true;cb(e,d)}
  x.open("GET",url,true);x.timeout=90000;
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
function showTab(t){curTab=t;["home","live","ent"].forEach(function(x){$("view-"+x).classList.toggle("hidden",x!==t)});
  var tabs=document.querySelectorAll("#mainTabs .tab");for(var i=0;i<tabs.length;i++)tabs[i].classList.toggle("on",tabs[i].dataset.tab===t);
  if(t==="live"&&!liveLoaded)loadLive();
  if(t==="ent"&&!entLoaded)loadEnt(false);
  var f=document.querySelector("#view-"+t+" .focusable");if(f&&viewMode==="tv")f.focus();}
var tabBtns=document.querySelectorAll("#mainTabs .tab");
for(var i=0;i<tabBtns.length;i++)(function(b){b.onclick=function(){showTab(b.dataset.tab)}})(tabBtns[i]);
var goBtns=document.querySelectorAll("[data-go]");
for(var i=0;i<goBtns.length;i++)(function(b){b.onclick=function(){showTab(b.dataset.go)}})(goBtns[i]);

/* ---------- A2 only: live packages + entertainment servers ---------- */
var PACKAGES=[["genral","جنرال TV"],["tod","TOD"],["ostora","الأسطورة"],["aymane","ايمن TV"],["drama","دراما لايف"],["sham","الشام TV"]];
var SERVERS=[["myseed","ماي سيد"],["akwam","أكوام"],["ahwak","أهواك TV"],["topcineema","توب سينما"],["laroza","لاروزا"],["aylol","أيلول"],["cimaaclub","سيما كلوب"],["mycima","ماي سيما"],["cimalight","سيما لايت"]];
function pkgName(p){for(var i=0;i<PACKAGES.length;i++)if(PACKAGES[i][0]===p)return PACKAGES[i][1];return p}
function srvName(s){for(var i=0;i<SERVERS.length;i++)if(SERVERS[i][0]===s)return SERVERS[i][1];return s}
function initials(n){var p=String(n||"?").trim().split(/\s+/);return (p[0]?p[0][0]:"?")+(p[1]?p[1][0]:"")}

/* ---------- live ---------- */
var liveLoaded=false,liveSource="all",liveCats=[],liveCat=null,liveItems=[],liveShown=0,liveFiltered=[];
var LIVE_PAGE=120,liveDead={};
function loadLive(){liveLoaded=true;buildLiveSources();loadLiveCats(false)}
function buildLiveSources(){var all=[["all","شامل"]].concat(PACKAGES),h="";
  all.forEach(function(s){h+='<button class="chip focusable'+(liveSource===s[0]?" on":"")+'" data-src="'+s[0]+'">'+esc(s[1])+'</button>'});
  $("liveSources").innerHTML=h;
  var bs=$("liveSources").querySelectorAll(".chip");
  for(var i=0;i<bs.length;i++)(function(b){b.onclick=function(){liveSource=b.dataset.src;buildLiveSources();loadLiveCats(false)}})(bs[i]);}
function loadLiveCats(force){liveCats=[];liveCat=null;liveItems=[];renderLive();
  $("liveStatus").textContent="جاري جلب أقسام الباقات من A2...";
  if(force)liveDead={};
  var pkgs=liveSource==="all"?PACKAGES.map(function(x){return x[0]}).filter(function(p){return !liveDead[p]}):[liveSource],pending=pkgs.length,errs=[];
  if(!pkgs.length){$("liveStatus").textContent="لا توجد باقات متاحة حاليًا";return}
  pkgs.forEach(function(p){xhrJson("/api/a2/cats?p="+p+(force?"&force=1":""),function(e,d){
    var cs=(d&&d.cats)||[];
    cs.forEach(function(c){c.pkg=p;liveCats.push(c)});
    if(e||(d&&d.error)){errs.push(pkgName(p));if(!cs.length)liveDead[p]=1}
    if(--pending===0){buildLiveGroups();
      $("liveStatus").textContent=liveCats.length+" قسم من "+pkgs.length+" باقة"+(errs.length?" · تعذر جلب: "+errs.join("، "):"");
      $("liveCount").textContent="قنوات مباشرة من باقات A2 الست";
      if(liveCats.length)selectLiveCat(0,true);}})});}
function buildLiveGroups(){var h="";
  liveCats.forEach(function(c,i){h+='<button class="chip focusable'+(liveCat===i?" on":"")+'" data-g="'+i+'">'+
    esc(liveSource==="all"?pkgName(c.pkg)+" · "+c.title:c.title)+'</button>'});
  $("liveGroups").innerHTML=h;
  var bs=$("liveGroups").querySelectorAll(".chip");
  for(var i=0;i<bs.length;i++)(function(b){b.onclick=function(){selectLiveCat(parseInt(b.dataset.g,10))}})(bs[i]);}
function selectLiveCat(i,auto){liveCat=i;buildLiveGroups();var c=liveCats[i];if(!c)return;
  $("liveStatus").textContent="جاري جلب قنوات "+c.title+"...";
  xhrJson("/api/a2/items?p="+c.pkg+"&c="+encodeURIComponent(c.c||""),function(e,d){
    liveItems=((d&&d.items)||[]).map(function(it){it.pkg=c.pkg;it.cat=c;return it});
    if(auto&&!liveItems.length&&i+1<liveCats.length){selectLiveCat(i+1,true);return}
    $("liveStatus").textContent=pkgName(c.pkg)+" · "+c.title+" · "+liveItems.length+" قناة"+
      (liveItems.length?"":" (هذا القسم فارغ من مصدر A2 نفسه، اختر قسمًا آخر)");
    applyLiveFilter();});}
function applyLiveFilter(){var q=$("liveSearch").value.trim().toLowerCase();
  liveFiltered=liveItems.filter(function(it){return !q||String(it.title||"").toLowerCase().indexOf(q)>=0});
  liveShown=0;$("liveGrid").innerHTML="";renderLiveMore();}
function renderLive(){liveFiltered=[];liveShown=0;$("liveGrid").innerHTML="";renderLiveMore()}
function renderLiveMore(){var end=Math.min(liveFiltered.length,liveShown+LIVE_PAGE),h="";
  for(var i=liveShown;i<end;i++){var it=liveFiltered[i];
    h+='<button class="card focusable" data-live="'+i+'">'+
      (it.img?'<img loading="lazy" src="'+esc(it.img)+'" alt="">':'<span class="ini">'+esc(initials(it.title))+'</span>')+
      '<b>'+esc(it.title)+'</b><small>'+esc(pkgName(it.pkg))+" · "+esc(it.cat?it.cat.title:"")+'</small></button>'}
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
  if(it.ch==null&&it.sub!=null){ /* تصنيف فرعي */
    $("liveStatus").textContent="جاري جلب "+it.title+"...";
    xhrJson("/api/a2/items?p="+it.pkg+"&c="+encodeURIComponent(it.c||"")+"&sub="+encodeURIComponent(it.sub),function(e,d){
      liveItems=((d&&d.items)||[]).map(function(x){x.pkg=it.pkg;x.cat=it.cat;return x});
      $("liveStatus").textContent=pkgName(it.pkg)+" · "+it.title+" · "+liveItems.length+" قناة";
      applyLiveFilter();});
    return;}
  playChannel(it,liveItems);}
function playChannel(it,groupItems){var g=++playGen;playerMsg("جاري جلب سيرفرات "+it.title+"...");
  var url="/api/a2/channel?p="+it.pkg+"&c="+encodeURIComponent(it.c||"")+
    (it.sub!=null?"&sub="+encodeURIComponent(it.sub):"")+"&ch="+encodeURIComponent(it.ch||"");
  xhrJson(url,function(e,d){if(g!==playGen)return;var sv=(d&&d.servers)||[];
    if(!sv.length){toast("لا توجد سيرفرات لهذه القناة حاليًا");hidePlayer();return}
    sv=sortServers(sv);
    playServerAt({title:(d&&d.title)||it.title,item:it,servers:sv,idx:0,kind:"live",
      groupItems:groupItems||[],groupTitle:it.cat?it.cat.title:""});});}

/* ---------- entertainment: A2 servers + ostora ent categories ---------- */
var entLoaded=false,entSource="all",entType="all",entItems=[],ostoraCats=null,ostoraCatSel="all",entGen=0;
var OSTORA_KIND={"18":"series","31":"series","28":"series","21":"series","30":"series","6":"series","19":"movies","20":"movies","24":"movies","23":"plays"};
function titleKind(title){title=String(title||"").trim();if(/^فيلم|^مشاهدة فيلم/.test(title))return "movies";if(/^مسلسل/.test(title))return "series";if(/^مسرحية/.test(title))return "plays";return ""}
var ENT_TYPES=[["all","الكل"],["movies","أفلام"],["series","مسلسلات"],["plays","مسرحيات"]];
function loadEnt(forceRecent){entLoaded=true;buildEntSources();buildEntTypes();fetchEnt(forceRecent)}
function buildEntSources(){var all=[["all","شامل"]].concat(SERVERS).concat([["ostora","الأسطورة"]]),h="";
  all.forEach(function(s){h+='<button class="chip focusable'+(entSource===s[0]?" on":"")+'" data-s="'+s[0]+'">'+esc(s[1])+'</button>'});
  $("entSources").innerHTML=h;var bs=$("entSources").querySelectorAll(".chip");
  for(var i=0;i<bs.length;i++)(function(b){b.onclick=function(){entSource=b.dataset.s;buildEntSources();fetchEnt(false)}})(bs[i]);}
function buildEntTypes(){var h="";
  ENT_TYPES.forEach(function(t){h+='<button class="chip focusable'+(entType===t[0]?" on":"")+'" data-t="'+t[0]+'">'+esc(t[1])+'</button>'});
  $("entTypes").innerHTML=h;var bs=$("entTypes").querySelectorAll(".chip");
  for(var i=0;i<bs.length;i++)(function(b){b.onclick=function(){entType=b.dataset.t;ostoraCatSel="all";buildEntTypes();fetchEnt(false)}})(bs[i]);}
var entAll=[],entShown=0,ENT_PAGE=90,entDead={},entRenderT=null;
function fetchEnt(force){var gen=++entGen;entItems=[];entAll=[];entShown=0;$("entGrid").innerHTML="";$("entStatus").textContent="جاري التحميل من A2...";
  if(force)entDead={};
  var jobs=[];
  if(entType!=="plays"){
    var types=entType==="all"?["movies","series"]:[entType];
    var srcs=entSource==="all"?SERVERS.map(function(x){return x[0]}):(entSource==="ostora"?[]:[entSource]);
    types.forEach(function(t){srcs.forEach(function(s){if(!entDead[t+":"+s]||entSource===s)jobs.push({kind:"srv",t:t,s:s})})});
  }
  if(entSource==="all"||entSource==="ostora")jobs.push({kind:"ostora"});
  if(!jobs.length){renderEnt();return}
  var pending=jobs.length,got=[],errs=[];
  function part(){if(gen!==entGen)return;
    /* نعرض أول ما يوصل بدل انتظار كل السيرفرات */
    clearTimeout(entRenderT);entRenderT=setTimeout(function(){if(gen===entGen&&pending>0)collectEnt(got,false,errs,pending)},250)}
  function done(){if(--pending===0&&gen===entGen){clearTimeout(entRenderT);collectEnt(got,true,errs,0);if(force)toast("تم تحديث المضاف حديثًا")}else part()}
  jobs.forEach(function(job,ji){
    if(job.kind==="srv"){
      xhrJson("/api/a2/ent?t="+job.t+"&s="+job.s+(force?"&force=1":""),function(e,d){
        var items=(d&&d.items)||[];
        if((e||(d&&d.error))&&!items.length){entDead[job.t+":"+job.s]=1;if(errs.indexOf(srvName(job.s))<0)errs.push(srvName(job.s))}
        got[ji]=items.filter(function(it){var k=titleKind(it.title);return !k||k===job.t})
          .map(function(it){return{title:it.title,poster:it.img||"",u:it.u||"",kind:job.t,
          t:job.t,s:job.s,src:srvName(job.s)+(job.t==="movies"?" · أفلام":" · مسلسلات")}});
        done();});
    }else{
      fetchOstoraEnt(force,function(items){got[ji]=items;done();});
    }});}
function collectEnt(got,final,errs,pending){entAll=[];got.forEach(function(g){entAll=entAll.concat(g||[])});
  applyEntFilter();
  var st=entItems.length?("المضاف حديثًا · "+entItems.length+" عمل من A2"):(final?"":"جاري التحميل من A2...");
  if(!final&&entItems.length)st+=" · جاري جلب الباقي...";
  if(final&&errs.length)st+=(st?" · ":"")+"لا يستجيب حاليًا: "+errs.join("، ");
  $("entStatus").textContent=st;}
function applyEntFilter(){var q=$("entSearch").value.trim().toLowerCase();
  entItems=q?entAll.filter(function(it){return String(it.title||"").toLowerCase().indexOf(q)>=0}):entAll.slice();
  renderEnt();}
function buildOstoraCats(cats){var el=$("entOstoraCats");if(!el)return;
  if(entSource!=="all"&&entSource!=="ostora"){el.innerHTML="";return}
  var h='<button class="chip focusable'+(ostoraCatSel==="all"?" on":"")+'" data-oc="all">كل أقسام الأسطورة</button>';
  cats.forEach(function(c){h+='<button class="chip focusable'+(ostoraCatSel===String(c.c)?" on":"")+'" data-oc="'+esc(c.c)+'">الأسطورة · '+esc(c.title)+'</button>'});
  el.innerHTML=h;var bs=el.querySelectorAll(".chip");
  for(var i=0;i<bs.length;i++)(function(b){b.onclick=function(){ostoraCatSel=b.dataset.oc;fetchEnt(false)}})(bs[i]);}
function fetchOstoraEnt(force,cb){
  xhrJson("/api/a2/cats?p=ostora&for=ent"+(force?"&force=1":""),function(e,d){
    var allCats=(d&&d.cats)||[];buildOstoraCats(allCats);
    var cats=allCats;
    if(ostoraCatSel!=="all")cats=cats.filter(function(c){return String(c.c)===ostoraCatSel});
    if(entType!=="all")cats=cats.filter(function(c){return OSTORA_KIND[String(c.c)]===entType});
    if(!cats.length){cb([]);return}
    var pending=cats.length,got=[];
    cats.forEach(function(c,ci){
      xhrJson("/api/a2/items?p=ostora&c="+encodeURIComponent(c.c||"")+(force?"&force=1":""),function(e2,d2){
        got[ci]=((d2&&d2.items)||[]).map(function(it){return{title:it.title,poster:it.img||"",kind:OSTORA_KIND[String(c.c)]||"",
          ostora:true,pkg:"ostora",c:it.c,sub:it.sub,ch:it.ch,cat:c,src:"الأسطورة · "+c.title}});
        if(--pending===0){var out=[];got.forEach(function(g){out=out.concat(g||[])});cb(out)}});});});}
function renderEnt(){entShown=0;$("entGrid").innerHTML="";renderEntMore()}
function renderEntMore(){var end=Math.min(entItems.length,entShown+ENT_PAGE),h="";
  for(var i=entShown;i<end;i++){var it=entItems[i];h+='<button class="card focusable" data-ent="'+i+'">'+
    (it.poster?'<img loading="lazy" src="'+esc(it.poster)+'" alt="">':'<span class="ini" style="margin:24px auto">'+esc(initials(it.title))+'</span>')+
    '<span class="pBody"><b>'+esc(it.title)+'</b><br><small>'+esc(it.src)+'</small></span></button>'}
  $("entGrid").insertAdjacentHTML("beforeend",h);entShown=end;bindCards($("entGrid"));
  $("entEmpty").classList.toggle("hidden",entItems.length>0);
  $("entMore").classList.toggle("hidden",entShown>=entItems.length);}
$("entMore").onclick=renderEntMore;
var entSearchT=null;
/* البحث يفلتر القائمة المحمّلة فورًا بدون إعادة جلبها من السيرفرات */
$("entSearch").oninput=function(){clearTimeout(entSearchT);entSearchT=setTimeout(applyEntFilter,250)};
$("refreshBtn").onclick=function(){if(curTab!=="ent")showTab("ent");loadEnt(true)};

/* ---------- detail: servers + episodes ---------- */
var detailItem=null,detailGen=0;
function openDetail(it){if(!it)return;detailItem=it;
  $("detailTitle").textContent=it.title;$("detailMeta").textContent=it.src;
  var p=$("detailPoster");if(it.poster){p.src=it.poster;p.classList.remove("hidden")}else p.classList.add("hidden");
  $("detailServers").innerHTML='<span class="muted">جاري جلب السيرفرات...</span>';
  $("detailEpisodes").innerHTML="";
  $("detail").classList.remove("hidden");
  if(it.ostora){openOstoraDetail(it);return}
  var dg=++detailGen;
  xhrJson("/api/a2/ent/detail?t="+it.t+"&s="+it.s+"&u="+encodeURIComponent(it.u||""),function(e,d){
    if(dg!==detailGen)return;
    var servers=[],hh=(d&&d.h)||"",ref=(d&&d.referer)||"";
    ((d&&d.direct)||[]).forEach(function(u,i){servers.push({label:"تشغيل مباشر "+(i+1),url:u,direct:true,h:hh,referer:ref})});
    ((d&&d.watch)||[]).forEach(function(u,i){
      var m=/eps?(\d+)/.exec(u);
      servers.push({label:m?("مشغّل الحلقة "+m[1]):("مشغّل "+(i+1)),url:u,direct:false,referer:ref})});
    servers=sortServers(servers);detailItem._servers=servers;
    if(!servers.length)$("detailServers").innerHTML='<span class="muted">لا توجد روابط تشغيل لهذا العمل في A2 حاليًا</span>';
    else $("detailServers").innerHTML=servers.map(function(s,i){return '<button class="focusable" data-sv="'+i+'">▶ '+esc(s.label)+'</button>'}).join("");
    var bs=$("detailServers").querySelectorAll("button");
    for(var i=0;i<bs.length;i++)(function(b){b.onclick=function(){playEntServer(it,servers,parseInt(b.dataset.sv,10))}})(bs[i]);
    var eps=(d&&d.episodes)||[];
    if(eps.length){
      var epServers=eps.map(function(ep){return{label:ep.label,url:ep.url,direct:false,referer:ref}});
      detailItem._episodes=epServers;
      $("detailEpisodes").innerHTML=epServers.map(function(s,i){return '<button class="focusable" data-ep="'+i+'">'+esc(s.label)+'</button>'}).join("");
      var eb=$("detailEpisodes").querySelectorAll("button");
      for(var j=0;j<eb.length;j++)(function(b){b.onclick=function(){playEntServer(it,epServers,parseInt(b.dataset.ep,10))}})(eb[j]);
    }else $("detailEpisodes").innerHTML='<span class="muted">لا توجد حلقات منفصلة لهذا العمل</span>';});}
function openOstoraDetail(it){
  if(it.ch==null&&it.sub!=null){
    xhrJson("/api/a2/items?p=ostora&c="+encodeURIComponent(it.c||"")+"&sub="+encodeURIComponent(it.sub),function(e,d){
      var items=((d&&d.items)||[]).map(function(x){return{title:x.title,poster:x.img||"",ostora:true,
        pkg:"ostora",c:x.c,sub:x.sub,ch:x.ch,cat:it.cat,src:it.src}});
      if(!items.length){$("detailServers").innerHTML='<span class="muted">لا توجد عناصر هنا حاليًا</span>';return}
      $("detailServers").innerHTML='<span class="muted">اختر حلقة من الأسفل</span>';
      $("detailEpisodes").innerHTML=items.map(function(x,i){return '<button class="focusable" data-ep="'+i+'">'+esc(x.title)+'</button>'}).join("");
      var bs=$("detailEpisodes").querySelectorAll("button");
      for(var i=0;i<bs.length;i++)(function(b){b.onclick=function(){openDetail(items[parseInt(b.dataset.ep,10)])}})(bs[i]);});
    return;}
  var url="/api/a2/channel?p=ostora&c="+encodeURIComponent(it.c||"")+
    (it.sub!=null?"&sub="+encodeURIComponent(it.sub):"")+"&ch="+encodeURIComponent(it.ch||"");
  xhrJson(url,function(e,d){var sv=(d&&d.servers)||[];
    if(!sv.length){$("detailServers").innerHTML='<span class="muted">لا توجد سيرفرات لهذا العمل حاليًا</span>';return}
    detailItem._servers=sv;
    $("detailServers").innerHTML=sv.map(function(s,i){return '<button class="focusable" data-sv="'+i+'">▶ '+esc(s.label||("سيرفر "+(i+1)))+'</button>'}).join("");
    var bs=$("detailServers").querySelectorAll("button");
    for(var i=0;i<bs.length;i++)(function(b){b.onclick=function(){
      playServerAt({title:it.title,item:it,servers:sv,idx:parseInt(b.dataset.sv,10),kind:"ent"});
    }})(bs[i]);});}
function sortServers(sv){var a=[],b=[];sv.forEach(function(s){(s.direct!==false&&isDirectUrl(s.url)?a:b).push(s)});return a.concat(b)}
function isDirectUrl(u){var l=(u||"").toLowerCase();return l.indexOf(".m3u8")>=0||l.indexOf(".mpd")>=0||
  l.indexOf(".mp4")>=0||l.indexOf("mono.json")>=0||/\.ts(\?|$)/.test(l)}
function playServerAt(o){var sv=o.servers||[],s=sv[o.idx];if(!s)return;var g=++playGen;
  var next=function(){if(o.idx+1<sv.length){toast("تعذر هذا المصدر، أجرّب التالي...");
      playServerAt({title:o.title,item:o.item,servers:sv,idx:o.idx+1,kind:o.kind,
        groupItems:o.groupItems,groupTitle:o.groupTitle});}
    else $("playerMsg").textContent="تعذر تشغيل كل المصادر، جرّب عملًا آخر"};
  $("detail").classList.add("hidden");
  if(s.direct!==false&&isDirectUrl(s.url)){
    openPlayer({title:o.title,url:s.url,h:s.h||"",kind:o.kind,item:o.item,servers:sv,
      serverIndex:o.idx,groupItems:o.groupItems,groupTitle:o.groupTitle,onFail:next});return}
  playerMsg("جاري استخراج البث من "+(s.label||"المصدر")+"...");
  xhrJson("/api/resolve-url?url="+encodeURIComponent(s.url)+
    "&referer="+encodeURIComponent(s.referer||"")+(o.fresh?"&fresh=1":""),function(e,d){
    if(g!==playGen)return;
    if(e||!d||!d.ok||!d.url){next();return}
    openPlayer({title:o.title,url:d.url,h:d.h||"",kind:o.kind,item:o.item,servers:sv,
      serverIndex:o.idx,groupItems:o.groupItems,groupTitle:o.groupTitle,onFail:next});});}
function playEntServer(it,servers,idx){var s=servers[idx];if(!s)return;var g=++playGen;
  var next=function(){if(idx+1<servers.length){toast("تعذر هذا المصدر، أجرّب التالي...");playEntServer(it,servers,idx+1)}
    else $("playerMsg").textContent="تعذر تشغيل كل المصادر، جرّب عملًا آخر"};
  $("detail").classList.add("hidden");
  if(s.direct||isDirectUrl(s.url)){
    openPlayer({title:it.title+" · "+(s.label||""),url:s.url,h:s.h||"",kind:"ent",item:it,servers:servers,serverIndex:idx,onFail:next});return}
  playerMsg("جاري استخراج البث من "+(s.label||"المصدر")+"...");
  xhrJson("/api/resolve-url?url="+encodeURIComponent(s.url)+"&referer="+encodeURIComponent(s.referer||""),function(e,d){
    if(g!==playGen)return;
    if(e||!d||!d.ok||!d.url){next();return}
    openPlayer({title:it.title+" · "+(s.label||""),url:d.url,h:d.h,kind:"ent",item:it,servers:servers,serverIndex:idx,onFail:next});});}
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
$("updatesBtn").onclick=function(){$("updates").classList.remove("hidden");
  $("updatesBody").innerHTML='<span class="muted">جاري الفحص...</span>';
  loadUpdates(true,function(d){$("updatesBody").innerHTML=updatesHtml(d);
    var b=$("dlUpdate");if(b)b.onclick=function(){b.disabled=true;b.textContent="جاري تنزيل التحديث... تابع الإشعار بالأعلى";setTimeout(function(){b.disabled=false;b.textContent="تنزيل التحديث"},8000);if(window.Android&&Android.downloadUpdate)Android.downloadUpdate(d.apkUrl);else if(window.Android&&Android.openExternal)Android.openExternal(d.apkUrl);else window.open(d.apkUrl)}});};
loadUpdates(false,function(d){$("homeUpdates").innerHTML="<h3 style='margin-top:0'>التحديثات</h3>"+updatesHtml(d)});

/* ---------- player (pure black, lowest quality first) ---------- */
var video=$("video"),hls=null,dash=null,cur=null,stretchMode=0,hideTimer=null,playGen=0;
function playerMsg(m){$("player").classList.remove("hidden");$("playerMsg").textContent=m||""}
function hidePlayer(){playGen++;stopPlayback();$("player").classList.add("hidden");$("pMenu").classList.add("hidden");
  if(window.Android&&Android.setImmersive)Android.setImmersive(false)}
function stopPlayback(){clearTimeout(loadTimer);video.onerror=null;video.style.opacity="0";if(hls){try{hls.destroy()}catch(e){}hls=null}
  if(dash){try{dash.reset()}catch(e){}dash=null}
  try{video.pause();video.removeAttribute("src");video.load()}catch(e){}}
function proxyUrl(url,h){return "/proxy?u="+encodeURIComponent(url)+"&h="+encodeURIComponent(h||"")}
function setQualityBadge(t){$("playerQuality").textContent=t||""}
function actualQuality(){if(video.videoHeight)setQualityBadge(video.videoHeight+"p")}
video.addEventListener("resize",actualQuality);
video.addEventListener("playing",function(){$("playerMsg").textContent="";video.style.opacity="1";actualQuality()});
video.addEventListener("waiting",function(){$("playerMsg").textContent="جاري التحميل..."});
video.addEventListener("timeupdate",function(){if(video.duration&&isFinite(video.duration)){
  $("pSeek").classList.remove("hidden");$("pSeek").value=Math.round(video.currentTime/video.duration*1000)}});
$("pSeek").oninput=function(){if(video.duration)video.currentTime=$("pSeek").value/1000*video.duration};
function openPlayer(opts){var g=playGen,fired=false,fail=opts.onFail;
  /* الانتقال للمصدر التالي مرة وحدة فقط، ولا شيء إذا قفل المشاهد المشغل أو غيّر المصدر */
  opts.onFail=function(){if(fired||g!==playGen)return;fired=true;stopPlayback();
    if(fail)fail();else $("playerMsg").textContent="تعذر تشغيل هذا المصدر، جرّب مصدرًا آخر"};
  cur=opts;video.removeAttribute("poster");video.style.background="#000";video.style.opacity="0";$("player").classList.remove("hidden");$("pMenu").classList.add("hidden");
  $("playerTitle").textContent=opts.title;setQualityBadge("");
  $("pEpisodes").classList.toggle("hidden",opts.kind!=="ent");
  if(window.Android&&Android.setImmersive)Android.setImmersive(true);
  startStream(opts.url,opts.h);pokePlayerBar();}
var loadTimer=null,netRetries=0,LOAD_WAIT=35000;
/* المهلة تُحسب من آخر بيانات وصلت: ما دام البث يتحمّل (ولو ببطء) ما ننتقل لمصدر ثاني */
function armLoadTimeout(){clearTimeout(loadTimer);
  loadTimer=setTimeout(function(){if(video.paused||video.readyState<3){
    if(cur&&cur.onFail)cur.onFail();
    else $("playerMsg").textContent="تعذر بدء البث، جرّب مصدرًا آخر"}},LOAD_WAIT)}
function gotData(){if(video.readyState<3&&!$("player").classList.contains("hidden"))armLoadTimeout()}
video.addEventListener("progress",gotData);
video.addEventListener("loadedmetadata",gotData);
video.addEventListener("playing",function(){clearTimeout(loadTimer);netRetries=0});
function startStream(url,h){stopPlayback();netRetries=0;playerMsg("جاري بدء البث بأقل جودة...");armLoadTimeout();
  var low=url.toLowerCase(),src=proxyUrl(url,h);
  if(low.indexOf("mono.json")>=0&&window.Hls&&Hls.isSupported()){
    startHls(proxyUrl(url.replace("mono.json","mono.m3u8"),h));return}
  if(low.indexOf(".mpd")>=0&&window.dashjs){startDash(src);return}
  if((low.indexOf(".m3u8")>=0||low.indexOf("m3u8")>=0)&&window.Hls&&Hls.isSupported()){startHls(src);return}
  video.src=src;video.play().catch(function(){});
  video.onerror=function(){if(window.Hls&&Hls.isSupported()&&!hls)startHls(src);
    else if(cur&&cur.onFail)cur.onFail();
    else $("playerMsg").textContent="تعذر تشغيل هذا الرابط، جرّب مصدرًا آخر"};}
function startHls(src){hls=new Hls({startLevel:0,capLevelToPlayerSize:false,
    maxBufferLength:20,maxMaxBufferLength:40,backBufferLength:10,maxBufferSize:30*1000*1000,
    startFragPrefetch:true,testBandwidth:false,abrEwmaDefaultEstimate:150000,
    manifestLoadingTimeOut:20000,manifestLoadingMaxRetry:3,manifestLoadingRetryDelay:800,
    levelLoadingTimeOut:20000,levelLoadingMaxRetry:4,levelLoadingRetryDelay:800,
    fragLoadingTimeOut:45000,fragLoadingMaxRetry:5,fragLoadingRetryDelay:600,
    liveSyncDurationCount:3,enableWorker:true,
    xhrSetup:function(xhr){xhr.withCredentials=false}});
  hls.on(Hls.Events.FRAG_LOADED,gotData);
  hls.on(Hls.Events.MANIFEST_LOADED,gotData);
  hls.loadSource(src);hls.attachMedia(video);
  hls.on(Hls.Events.MANIFEST_PARSED,function(e,data){
    if(data.levels&&data.levels.length){var lowest=0;
      data.levels.forEach(function(l,i){if((l.height||9999)<(data.levels[lowest].height||9999))lowest=i});
      hls.currentLevel=lowest;hls.nextLevel=lowest;}
    video.play().catch(function(){});});
  hls.on(Hls.Events.LEVEL_SWITCHED,function(e,data){var l=hls.levels[data.level];
    if(l&&l.height)setQualityBadge(l.height+"p")});
  hls.on(Hls.Events.ERROR,function(e,data){if(data.fatal){
    if(data.type===Hls.ErrorTypes.NETWORK_ERROR&&netRetries<3){netRetries++;
      $("playerMsg").textContent="انقطع البث، إعادة المحاولة...";hls.startLoad()}
    else if(data.type===Hls.ErrorTypes.MEDIA_ERROR&&netRetries<2){netRetries++;hls.recoverMediaError()}
    else if(cur&&cur.onFail)cur.onFail();
    else $("playerMsg").textContent="تعذر تشغيل هذا المصدر، جرّب مصدرًا آخر"}});}
function dashLowest(){try{var reps=dash.getRepresentationsByType("video")||[],lo=-1;
  for(var i=0;i<reps.length;i++)if(lo<0||(reps[i].bandwidth||0)<(reps[lo].bandwidth||0))lo=i;
  if(lo>=0)dash.setRepresentationForTypeByIndex("video",lo,true)}catch(e){}}
function startDash(src){dash=dashjs.MediaPlayer().create();
  /* dash.js 5: نثبت أقل جودة ونطفي الرفع التلقائي حتى نوفر البيانات */
  dash.updateSettings({streaming:{abr:{initialBitrate:{video:150,audio:64},
    autoSwitchBitrate:{video:false,audio:false}},buffer:{fastSwitchEnabled:false}}});
  dash.initialize(video,src,true);
  dash.on(dashjs.MediaPlayer.events.STREAM_INITIALIZED,function(){dashLowest();gotData()});
  if(dashjs.MediaPlayer.events.FRAGMENT_LOADING_COMPLETED)dash.on(dashjs.MediaPlayer.events.FRAGMENT_LOADING_COMPLETED,gotData);
  dash.on(dashjs.MediaPlayer.events.ERROR,function(){if(cur&&cur.onFail)cur.onFail()});
  dash.on(dashjs.MediaPlayer.events.QUALITY_CHANGE_RENDERED,function(e){
    try{var r=e.newRepresentation||dash.getCurrentRepresentationForType("video");
      if(r&&r.height)setQualityBadge(r.height+"p")}catch(err){}});}
function pokePlayerBar(){$("playerBar").style.opacity=1;$("playerTop").style.opacity=1;
  clearTimeout(hideTimer);hideTimer=setTimeout(function(){
    if($("pMenu").classList.contains("hidden")){$("playerBar").style.opacity=0;$("playerTop").style.opacity=0}},4500)}
$("player").addEventListener("mousemove",pokePlayerBar);
$("player").addEventListener("touchstart",pokePlayerBar);
video.addEventListener("click",function(){if(video.paused)video.play();else video.pause();pokePlayerBar()});
$("pPlay").onclick=function(){if(video.paused)video.play();else video.pause()};
$("pClose").onclick=hidePlayer;
$("pStretch").onclick=function(){stretchMode=(stretchMode+1)%3;
  video.className=["fit","fill","zoom"][stretchMode];
  toast(["ملاءمة الشاشة","تمديد كامل","تكبير"][stretchMode])};
video.className="fit";
function showMenu(title,items){var m=$("pMenu");
  m.innerHTML="<h4>"+esc(title)+"</h4>"+items.map(function(it,i){
    return '<button class="focusable'+(it.on?" on":"")+'" data-i="'+i+'">'+esc(it.label)+"</button>"}).join("");
  m.classList.remove("hidden");pokePlayerBar();
  var bs=m.querySelectorAll("button");
  for(var i=0;i<bs.length;i++)(function(b){b.onclick=function(){items[parseInt(b.dataset.i,10)].fn();
    m.classList.add("hidden");pokePlayerBar()}})(bs[i]);
  if(bs.length)bs[0].focus();}
$("pQualities").onclick=function(){
  if(hls&&hls.levels&&hls.levels.length){var items=hls.levels.map(function(l,i){
      return{label:(l.height?l.height+"p":"جودة "+(i+1))+(l.bitrate?" · "+Math.round(l.bitrate/1000)+"kbps":""),
        on:hls.currentLevel===i,fn:function(){hls.currentLevel=i}}});
    items.push({label:"تلقائي",on:hls.autoLevelEnabled,fn:function(){hls.currentLevel=-1}});
    showMenu("الجودات المتاحة",items);return}
  if(dash){try{var list=dash.getRepresentationsByType("video")||[],curR=dash.getCurrentRepresentationForType("video");
    if(list.length>1){var dItems=list.map(function(q,i){return{label:(q.height?q.height+"p":"جودة "+(i+1))+(q.bandwidth?" · "+Math.round(q.bandwidth/1000)+"kbps":""),
      on:!!(curR&&curR.id===q.id),fn:function(){dash.updateSettings({streaming:{abr:{autoSwitchBitrate:{video:false}}}});dash.setRepresentationForTypeByIndex("video",i,true)}}});
    dItems.push({label:"تلقائي",on:false,fn:function(){dash.updateSettings({streaming:{abr:{autoSwitchBitrate:{video:true}}}})}});
    showMenu("الجودات المتاحة",dItems);
    return}}catch(e){}}
  toast("هذا البث يوفر جودة واحدة فقط"+(video.videoHeight?": "+video.videoHeight+"p":""));};
$("pAudio").onclick=function(){
  if(hls&&hls.audioTracks&&hls.audioTracks.length>1){
    showMenu("المسارات الصوتية",hls.audioTracks.map(function(t,i){
      return{label:t.name||t.lang||("مسار "+(i+1)),on:hls.audioTrack===i,
        fn:function(){hls.audioTrack=i}}}));return}
  if(dash){try{var tracks=dash.getTracksFor("audio");
    if(tracks.length>1){showMenu("المسارات الصوتية",tracks.map(function(t,i){
      return{label:(t.lang||("مسار "+(i+1))),on:false,fn:function(){dash.setCurrentTrack(t)}}}));return}}catch(e){}}
  toast("هذا البث فيه مسار صوتي واحد");};
$("pGroup").onclick=function(){
  if(!cur||!cur.groupItems||!cur.groupItems.length){toast("لا توجد مجموعة لهذا العمل");return}
  var items=cur.groupItems.slice(0,200).map(function(it){return{label:it.title,
    on:!!(cur.item&&it.ch===cur.item.ch&&it.pkg===cur.item.pkg),
    fn:function(){playChannel(it,cur.groupItems)}}});
  showMenu("الباقة والمجموعة: "+(cur.groupTitle||""),items);};
$("pSources").onclick=function(){
  if(!cur||!cur.servers||cur.servers.length<2){toast("لا توجد مصادر بديلة لهذا العمل");return}
  showMenu("المصادر",cur.servers.map(function(s,i){return{label:s.label||s.name||("سيرفر "+(i+1)),
    on:i===cur.serverIndex,fn:function(){
      playServerAt({title:cur.title,item:cur.item,servers:cur.servers,idx:i,kind:cur.kind,
        groupItems:cur.groupItems,groupTitle:cur.groupTitle})}}}));};
$("pEpisodes").onclick=function(){
  if(!cur||cur.kind!=="ent")return;hidePlayer();openDetail(cur.item);};

/* ---------- remote / D-Pad / mouse ---------- */
function visibleFocusables(){var els=document.querySelectorAll(".focusable:not(.hidden),input.focusable"),out=[];
  for(var i=0;i<els.length;i++){var r=els[i].getBoundingClientRect();
    if(r.width>0&&r.height>0&&r.bottom>0&&r.top<window.innerHeight)out.push(els[i])}return out}
document.addEventListener("keydown",function(e){
  var playerOpen=!$("player").classList.contains("hidden");
  if(playerOpen&&["ArrowLeft","ArrowRight"].indexOf(e.key)>=0&&video.duration&&isFinite(video.duration)){
    video.currentTime+=e.key==="ArrowRight"?10:-10;pokePlayerBar();e.preventDefault();return}
  if(playerOpen&&(e.key===" "||e.key==="MediaPlayPause")){e.preventDefault();
    if(video.paused)video.play();else video.pause();pokePlayerBar();return}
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
  else if(e.key==="ArrowDown")window.scrollBy(0,300);
  else if(e.key==="ArrowUp")window.scrollBy(0,-300);});
window.__back=function(){
  if(!$("pMenu").classList.contains("hidden")){$("pMenu").classList.add("hidden");return true}
  if(!$("player").classList.contains("hidden")){hidePlayer();return true}
  if(!$("detail").classList.contains("hidden")){$("detail").classList.add("hidden");return true}
  if(!$("updates").classList.contains("hidden")){$("updates").classList.add("hidden");return true}
  if(curTab!=="home"){showTab("home");return true}
  return false};
showTab("home");
