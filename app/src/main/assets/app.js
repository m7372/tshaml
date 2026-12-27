"use strict";
var $=function(id){return document.getElementById(id)};
function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
function toast(m){var t=$("toast");t.textContent=m;t.classList.remove("hidden");clearTimeout(t._h);t._h=setTimeout(function(){t.classList.add("hidden")},2600)}
function pref(k,d){try{var v=localStorage.getItem("shamel_"+k);return v==null?d:v}catch(e){return d}}
function setPref(k,v){try{localStorage.setItem("shamel_"+k,v)}catch(e){}}
function xhrJson(url,cb){var x=new XMLHttpRequest();x.open("GET",url,true);x.timeout=60000;x.onreadystatechange=function(){if(x.readyState===4){try{cb(null,JSON.parse(x.responseText))}catch(e){cb(e,null)}}};x.onerror=function(){cb(new Error("net"),null)};x.ontimeout=function(){cb(new Error("timeout"),null)};x.send()}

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

/* ---------- live ---------- */
var catalog=null,liveLoaded=false,liveSource=-1,liveGroup=-1,liveShown=0,liveFiltered=[],daxItems=null;
var LIVE_PAGE=120;
function loadLive(){liveLoaded=true;$("liveGrid").innerHTML='<div class="empty">جاري تحميل القنوات...</div>';
  xhrJson("/api/catalog",function(e,d){if(e||!d){$("liveGrid").innerHTML='<div class="empty">تعذر تحميل القنوات</div>';return}
    catalog=d;$("liveCount").textContent=d.channels.length.toLocaleString("ar")+" قناة مباشرة من كل المصادر";
    buildLiveSources();applyLiveFilter();});}
function buildLiveSources(){var h='<button class="chip focusable'+(liveSource===-1?" on":"")+'" data-src="-1">شامل</button>';
  catalog.sources.forEach(function(s,i){h+='<button class="chip focusable'+(liveSource===i?" on":"")+'" data-src="'+i+'">'+esc(s.name)+'</button>'});
  $("liveSources").innerHTML=h;
  var bs=$("liveSources").querySelectorAll(".chip");
  for(var i=0;i<bs.length;i++)(function(b){b.onclick=function(){liveSource=parseInt(b.dataset.src,10);liveGroup=-1;buildLiveSources();buildLiveGroups();applyLiveFilter();
    if(liveSource===2)loadDax();}})(bs[i]);
  buildLiveGroups();}
function buildLiveGroups(){if(!catalog)return;var h='<button class="chip focusable'+(liveGroup===-1?" on":"")+'" data-g="-1">كل الباقات</button>';
  catalog.groups.forEach(function(g,i){if(liveSource!==-1&&g.s!==liveSource)return;
    h+='<button class="chip focusable'+(liveGroup===i?" on":"")+'" data-g="'+i+'">'+esc(g.n)+'</button>'});
  $("liveGroups").innerHTML=h;
  var bs=$("liveGroups").querySelectorAll(".chip");
  for(var i=0;i<bs.length;i++)(function(b){b.onclick=function(){liveGroup=parseInt(b.dataset.g,10);buildLiveGroups();applyLiveFilter()}})(bs[i]);}
function loadDax(){if(daxItems){applyLiveFilter();return}
  $("liveGrid").innerHTML='<div class="empty">جاري جلب قنوات DAX...</div>';
  xhrJson("/api/ent/list?src=DAX&q=&page=1",function(e,d){daxItems=(d&&d.items)||[];applyLiveFilter();
    if(!daxItems.length)toast("تعذر جلب DAX حاليًا")});}
function applyLiveFilter(){if(!catalog)return;var q=$("liveSearch").value.trim().toLowerCase();liveFiltered=[];
  if(liveSource===2){(daxItems||[]).forEach(function(it,i){if(!q||String(it.title||"").toLowerCase().indexOf(q)>=0)liveFiltered.push({dax:i})});}
  else{for(var i=0;i<catalog.channels.length;i++){var c=catalog.channels[i],g=catalog.groups[c[2]];
    if(liveSource!==-1&&g.s!==liveSource)continue;
    if(liveGroup!==-1&&c[2]!==liveGroup)continue;
    if(q&&c[0].toLowerCase().indexOf(q)<0)continue;
    liveFiltered.push(i);}}
  liveShown=0;$("liveGrid").innerHTML="";renderLiveMore();}
function initials(n){var p=String(n||"?").trim().split(/\s+/);return (p[0]?p[0][0]:"?")+(p[1]?p[1][0]:"")}
function renderLiveMore(){var end=Math.min(liveFiltered.length,liveShown+LIVE_PAGE),h="";
  for(var i=liveShown;i<end;i++){var f=liveFiltered[i];
    if(typeof f==="object"){var it=daxItems[f.dax];h+='<button class="card focusable" data-dax="'+f.dax+'"><span class="ini">'+esc(initials(it.title))+'</span><b>'+esc(it.title)+'</b><small>DAX</small></button>'}
    else{var c=catalog.channels[f],g=catalog.groups[c[2]];
      h+='<button class="card focusable" data-ch="'+f+'"><span class="ini">'+esc(initials(c[0]))+'</span><b>'+esc(c[0])+'</b><small>'+esc(catalog.sources[g.s].name)+" · "+esc(g.n)+'</small></button>'}}
  $("liveGrid").insertAdjacentHTML("beforeend",h);liveShown=end;
  $("liveMore").classList.toggle("hidden",liveShown>=liveFiltered.length);
  $("liveEmpty").classList.toggle("hidden",liveFiltered.length>0);
  bindCards($("liveGrid"));}
$("liveMore").onclick=renderLiveMore;
var liveSearchT=null;
$("liveSearch").oninput=function(){clearTimeout(liveSearchT);liveSearchT=setTimeout(applyLiveFilter,300)};
function bindCards(grid){var bs=grid.querySelectorAll(".card:not([data-bound])");
  for(var i=0;i<bs.length;i++)(function(b){b.dataset.bound=1;b.onclick=function(){
    if(b.dataset.ch!=null)playLiveChannel(parseInt(b.dataset.ch,10));
    else if(b.dataset.dax!=null)playDax(parseInt(b.dataset.dax,10));
    else if(b.dataset.ent!=null)openDetail(entItems[parseInt(b.dataset.ent,10)]);
  }})(bs[i]);}
function playLiveChannel(ci){playerMsg("جاري تجهيز القناة...");
  xhrJson("/api/resolve?c="+ci,function(e,d){if(e||!d||!d.ok){toast("تعذر تجهيز القناة");hidePlayer();return}
    var c=catalog.channels[ci];
    openPlayer({title:d.channel,url:d.urls[0],h:d.h,kind:"live",channelIndex:ci,groupIndex:c[2]});});}
function playDax(i){var it=daxItems[i];playerMsg("جاري جلب سيرفرات DAX...");
  xhrJson("/api/ent/servers?src=DAX&url="+encodeURIComponent(it.url||"")+"&slug="+encodeURIComponent(it.slug||""),function(e,d){
    var sv=(d&&d.servers)||[];if(!sv.length){toast("لا توجد سيرفرات لهذه القناة");hidePlayer();return}
    openPlayer({title:it.title,url:sv[0].url,h:"",kind:"live",servers:sv,serverIndex:0});});}

/* ---------- entertainment ---------- */
var ENT_SOURCES=["WeCima","أكوام","ماي سيد","شوف فري","سيما وبس","ألوي TV","أنمي سلاير","أنمي توم","شوف لايف"];
var entLoaded=false,entSource="شامل",entItems=[],entPage=1,entQuery="";
var CACHE_MS=10*24*3600*1000;
function entCacheGet(k){try{var v=JSON.parse(localStorage.getItem("shamel_cache_"+k)||"null");
  if(v&&Date.now()-v.t<CACHE_MS)return v.d}catch(e){}return null}
function entCacheSet(k,d){try{localStorage.setItem("shamel_cache_"+k,JSON.stringify({t:Date.now(),d:d}))}catch(e){}}
function buildEntSources(){var all=["شامل"].concat(ENT_SOURCES),h="";
  all.forEach(function(s){h+='<button class="chip focusable'+(entSource===s?" on":"")+'" data-s="'+esc(s)+'">'+esc(s)+'</button>'});
  $("entSources").innerHTML=h;var bs=$("entSources").querySelectorAll(".chip");
  for(var i=0;i<bs.length;i++)(function(b){b.onclick=function(){entSource=b.dataset.s;buildEntSources();loadEnt(false)}})(bs[i]);}
function normItem(it,src){return{title:it.title||it.name||"",poster:it.thumbnail||it.poster||it.image||"",
  url:it.url||"",slug:it.slug||it.wecima_slug||"",realId:String(it.realId||it.realid||it.id||""),src:it.src||src}}
function fetchEntSource(src,q,page,force,cb){var key=src+"|"+q+"|"+page;
  if(!force){var c=entCacheGet(key);if(c){cb(c);return}}
  xhrJson("/api/ent/list?src="+encodeURIComponent(src)+"&q="+encodeURIComponent(q)+"&page="+page,function(e,d){
    var items=((d&&d.items)||[]).map(function(it){return normItem(it,src)}).filter(function(it){return it.title});
    if(items.length)entCacheSet(key,items);cb(items);});}
function loadEnt(forceRecent){entLoaded=true;buildEntSources();entPage=1;entQuery=$("entSearch").value.trim();
  $("entStatus").textContent="جاري التحميل...";$("entGrid").innerHTML="";entItems=[];
  var srcs=entSource==="شامل"?ENT_SOURCES:[entSource],pending=srcs.length,got={};
  srcs.forEach(function(s){fetchEntSource(s,entQuery,1,forceRecent,function(items){got[s]=items;
    if(--pending===0){entItems=[];srcs.forEach(function(x){entItems=entItems.concat(got[x]||[])});
      renderEnt();$("entStatus").textContent=entItems.length?("المضاف حديثًا · "+entItems.length+" عمل"):"";
      if(forceRecent)toast("تم تحديث المضاف حديثًا");}})});}
function renderEnt(){var h="";
  entItems.forEach(function(it,i){h+='<button class="card focusable" data-ent="'+i+'">'+
    (it.poster?'<img loading="lazy" src="'+esc(it.poster)+'" alt="">':'<span class="ini" style="margin:24px auto">'+esc(initials(it.title))+'</span>')+
    '<span class="pBody"><b>'+esc(it.title)+'</b><br><small>'+esc(it.src)+'</small></span></button>'});
  $("entGrid").innerHTML=h;bindCards($("entGrid"));
  $("entEmpty").classList.toggle("hidden",entItems.length>0);
  $("entMore").classList.toggle("hidden",entSource==="شامل"||!entItems.length);}
$("entMore").onclick=function(){entPage++;$("entStatus").textContent="جاري تحميل المزيد...";
  fetchEntSource(entSource,entQuery,entPage,false,function(items){
    if(!items.length){toast("لا يوجد المزيد");$("entMore").classList.add("hidden")}
    entItems=entItems.concat(items);renderEnt();$("entStatus").textContent="";});};
var entSearchT=null;
$("entSearch").oninput=function(){clearTimeout(entSearchT);entSearchT=setTimeout(function(){loadEnt(false)},500)};
$("refreshBtn").onclick=function(){if(curTab!=="ent")showTab("ent");loadEnt(true)};

/* ---------- detail: servers + episodes/seasons ---------- */
var detailItem=null;
function cleanTitle(t){return String(t||"").replace(/الحلقة\s*\d+/g,"").replace(/الموسم\s*\d+/g,"")
  .replace(/episode\s*\d+/gi,"").replace(/season\s*\d+/gi,"").replace(/\s+/g," ").trim()}
function openDetail(it){if(!it)return;detailItem=it;
  $("detailTitle").textContent=it.title;$("detailMeta").textContent=it.src;
  var p=$("detailPoster");if(it.poster){p.src=it.poster;p.classList.remove("hidden")}else p.classList.add("hidden");
  $("detailServers").innerHTML='<span class="muted">جاري جلب السيرفرات...</span>';
  $("detailEpisodes").innerHTML='<span class="muted">جاري البحث عن الحلقات...</span>';
  $("detail").classList.remove("hidden");
  xhrJson("/api/ent/servers?src="+encodeURIComponent(it.src)+"&url="+encodeURIComponent(it.url)+
    "&slug="+encodeURIComponent(it.slug)+"&realId="+encodeURIComponent(it.realId),function(e,d){
    var sv=(d&&d.servers)||[];
    if(!sv.length){$("detailServers").innerHTML='<span class="muted">تعذر جلب سيرفرات هذا العمل من مصدره</span>';return}
    $("detailServers").innerHTML=sv.map(function(s,i){return '<button class="focusable" data-sv="'+i+'">▶ '+esc(s.name||("سيرفر "+(i+1)))+'</button>'}).join("");
    var bs=$("detailServers").querySelectorAll("button");
    for(var i=0;i<bs.length;i++)(function(b){b.onclick=function(){playEntServer(it,sv,parseInt(b.dataset.sv,10))}})(bs[i]);
    detailItem._servers=sv;});
  var base=cleanTitle(it.title);
  fetchEntSource(it.src,base,1,false,function(items){
    var eps=items.filter(function(x){return cleanTitle(x.title)===base||x.title.indexOf(base)>=0});
    if(eps.length<=1){$("detailEpisodes").innerHTML='<span class="muted">عمل واحد أو لم تظهر حلقات أخرى في المصدر</span>';return}
    $("detailEpisodes").innerHTML=eps.map(function(x,i){return '<button class="focusable" data-ep="'+i+'">'+esc(x.title)+'</button>'}).join("");
    var bs=$("detailEpisodes").querySelectorAll("button");
    for(var i=0;i<bs.length;i++)(function(b){b.onclick=function(){openDetail(eps[parseInt(b.dataset.ep,10)])}})(bs[i]);
    detailItem._episodes=eps;});}
function playEntServer(it,servers,idx){var s=servers[idx];playerMsg("جاري استخراج البث من "+(s.name||"السيرفر")+"...");
  xhrJson("/api/ent/resolve?url="+encodeURIComponent(s.url)+"&referer="+encodeURIComponent(s.referer||""),function(e,d){
    if(e||!d||!d.ok){toast("تعذر استخراج البث، جرّب سيرفرًا آخر");hidePlayer();return}
    $("detail").classList.add("hidden");
    openPlayer({title:it.title,url:d.url,h:d.h,kind:"ent",item:it,servers:servers,serverIndex:idx});});}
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
    var b=$("dlUpdate");if(b)b.onclick=function(){if(window.Android&&Android.openExternal)Android.openExternal(d.apkUrl);else window.open(d.apkUrl)}});};
loadUpdates(false,function(d){$("homeUpdates").innerHTML="<h3 style='margin-top:0'>التحديثات</h3>"+updatesHtml(d)});

/* ---------- player (pure black, lowest quality first) ---------- */
var video=$("video"),hls=null,dash=null,cur=null,stretchMode=0,hideTimer=null;
function playerMsg(m){$("player").classList.remove("hidden");$("playerMsg").textContent=m||""}
function hidePlayer(){stopPlayback();$("player").classList.add("hidden");$("pMenu").classList.add("hidden");
  if(window.Android&&Android.setImmersive)Android.setImmersive(false)}
function stopPlayback(){if(hls){try{hls.destroy()}catch(e){}hls=null}
  if(dash){try{dash.reset()}catch(e){}dash=null}
  try{video.pause();video.removeAttribute("src");video.load()}catch(e){}}
function proxyUrl(url,h){return "/proxy?u="+encodeURIComponent(url)+"&h="+encodeURIComponent(h||"")}
function setQualityBadge(t){$("playerQuality").textContent=t||""}
function actualQuality(){if(video.videoHeight)setQualityBadge(video.videoHeight+"p")}
video.addEventListener("resize",actualQuality);
video.addEventListener("playing",function(){$("playerMsg").textContent="";actualQuality()});
video.addEventListener("waiting",function(){$("playerMsg").textContent="جاري التحميل..."});
video.addEventListener("timeupdate",function(){if(video.duration&&isFinite(video.duration)){
  $("pSeek").classList.remove("hidden");$("pSeek").value=Math.round(video.currentTime/video.duration*1000)}});
$("pSeek").oninput=function(){if(video.duration)video.currentTime=$("pSeek").value/1000*video.duration};
function openPlayer(opts){cur=opts;$("player").classList.remove("hidden");$("pMenu").classList.add("hidden");
  $("playerTitle").textContent=opts.title;setQualityBadge("");
  $("pEpisodes").classList.toggle("hidden",opts.kind!=="ent");
  if(window.Android&&Android.setImmersive)Android.setImmersive(true);
  startStream(opts.url,opts.h);pokePlayerBar();}
function startStream(url,h){stopPlayback();playerMsg("جاري بدء البث بأقل جودة...");
  var low=url.toLowerCase(),src=proxyUrl(url,h);
  if(low.indexOf(".mpd")>=0&&window.dashjs){startDash(src);return}
  if((low.indexOf(".m3u8")>=0||low.indexOf("m3u8")>=0)&&window.Hls&&Hls.isSupported()){startHls(src);return}
  video.src=src;video.play().catch(function(){});
  video.onerror=function(){if(window.Hls&&Hls.isSupported()&&!hls)startHls(src);
    else $("playerMsg").textContent="تعذر تشغيل هذا الرابط، جرّب مصدرًا آخر"};}
function startHls(src){hls=new Hls({startLevel:0,capLevelToPlayerSize:false,maxBufferLength:30,
    xhrSetup:function(xhr){xhr.withCredentials=false}});
  hls.loadSource(src);hls.attachMedia(video);
  hls.on(Hls.Events.MANIFEST_PARSED,function(e,data){
    if(data.levels&&data.levels.length){var lowest=0;
      data.levels.forEach(function(l,i){if((l.height||9999)<(data.levels[lowest].height||9999))lowest=i});
      hls.currentLevel=lowest;hls.nextLevel=lowest;}
    video.play().catch(function(){});});
  hls.on(Hls.Events.LEVEL_SWITCHED,function(e,data){var l=hls.levels[data.level];
    if(l&&l.height)setQualityBadge(l.height+"p")});
  hls.on(Hls.Events.ERROR,function(e,data){if(data.fatal){
    if(data.type===Hls.ErrorTypes.NETWORK_ERROR){$("playerMsg").textContent="انقطع البث، إعادة المحاولة...";hls.startLoad()}
    else if(data.type===Hls.ErrorTypes.MEDIA_ERROR)hls.recoverMediaError();
    else $("playerMsg").textContent="تعذر تشغيل هذا المصدر، جرّب مصدرًا آخر"}});}
function startDash(src){dash=dashjs.MediaPlayer().create();
  dash.initialize(video,src,true);
  dash.updateSettings({streaming:{abr:{initialBitrate:{video:200,audio:64},
    autoSwitchBitrate:{video:true,audio:true}}}});
  dash.on(dashjs.MediaPlayer.events.QUALITY_CHANGE_RENDERED,function(e){
    try{var q=dash.getBitrateInfoListFor("video")[e.newQuality];
      if(q&&q.height)setQualityBadge(q.height+"p")}catch(err){}});}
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
  if(dash){try{var list=dash.getBitrateInfoListFor("video"),curQ=dash.getQualityFor("video");
    var dItems=list.map(function(q,i){return{label:(q.height?q.height+"p":"جودة "+(i+1)),
      on:curQ===i,fn:function(){dash.setQualityFor("video",i)}}});
    dItems.push({label:"تلقائي",on:false,fn:function(){dash.updateSettings({streaming:{abr:{autoSwitchBitrate:{video:true}}}})}});
    showMenu("الجودات المتاحة",dItems);
    return}catch(e){}}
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
  if(!cur)return;
  if(cur.kind==="live"&&cur.channelIndex!=null&&catalog){var gi=cur.groupIndex,items=[];
    for(var i=0;i<catalog.channels.length&&items.length<200;i++){var c=catalog.channels[i];
      if(c[2]===gi)(function(idx){items.push({label:c[0],on:idx===cur.channelIndex,
        fn:function(){playLiveChannel(idx)}})})(i)}
    showMenu("الباقة والمجموعة: "+catalog.groups[gi].n,items);return}
  toast("لا توجد مجموعة لهذا العمل");};
$("pSources").onclick=function(){
  if(!cur)return;
  if(cur.servers&&cur.servers.length>1){var it=cur.item;
    showMenu("المصادر",cur.servers.map(function(s,i){return{label:s.name||("سيرفر "+(i+1)),
      on:i===cur.serverIndex,fn:function(){
        if(cur.kind==="ent")playEntServer(it,cur.servers,i);
        else openPlayer({title:cur.title,url:s.url,h:"",kind:"live",servers:cur.servers,serverIndex:i})}}}));
    return}
  if(cur.kind==="live"&&cur.channelIndex!=null&&catalog){var name=catalog.channels[cur.channelIndex][0]
      .replace(/\s*(4k|fhd|hd|sd|low|s\d+)\s*$/i,"").trim().toLowerCase(),items=[];
    for(var i=0;i<catalog.channels.length&&items.length<60;i++){var c=catalog.channels[i];
      if(c[0].toLowerCase().indexOf(name)>=0)(function(idx){items.push({
        label:c[0]+" · "+catalog.sources[catalog.groups[c[2]].s].name,
        on:idx===cur.channelIndex,fn:function(){playLiveChannel(idx)}})})(i)}
    if(items.length>1){showMenu("المصادر البديلة",items);return}}
  toast("لا توجد مصادر بديلة لهذا العمل");};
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
