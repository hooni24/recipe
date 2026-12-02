const R=[
 {id:1,e:"🍲",bg:"#FFE0D6",title:"묵은지 김치찜",desc:"돼지 앞다리살을 푹 익혀 밥 위에 올려 먹는 찜. 신김치일수록 맛있다.",time:"60분",serv:"3~4인분",tags:["고기","찌개·찜","손님상"],
  ing:["## 본재료",["묵은지","1/2포기"],["돼지 앞다리살","600g"],["양파","1개"],["대파","1대"],"## 양념",["고춧가루","1큰술"],["다진 마늘","1큰술"],["멸치육수","3컵"],["설탕","1작은술"]],
  steps:["돼지고기를 찬물에 20분 담가 핏물을 뺀다.","묵은지는 속을 털어 내고 큰 포기째 한 장씩 벌려 둔다.","냄비 바닥에 양파를 깔고 고기, 김치 순으로 켜켜이 쌓는다.","양념을 고루 얹고 육수를 붓는다. 김치가 반쯤 잠기면 된다.","센 불에 끓어오르면 약불로 줄여 40분 익힌다.","대파를 올리고 5분 더 끓인다."],
  note:"김치가 너무 시면 설탕을 반 작은술 더. 엄마 레시피 그대로."},
 {id:2,e:"🍳",bg:"#FFF0B8",title:"계란말이",desc:"도시락 반찬으로도, 술안주로도.",time:"15분",serv:"2인분",tags:["반찬","빠른요리"],
  ing:[["계란","5개"],["당근","약간"],["쪽파","2줄기"],["소금","한 꼬집"],["맛술","1큰술"]],
  steps:["당근과 쪽파를 잘게 다진다.","계란을 풀고 재료와 소금, 맛술을 섞는다.","약불에서 얇게 부어 돌돌 말기를 반복한다."],note:""},
 {id:3,e:"🥘",bg:"#E6EBD2",title:"된장찌개",desc:"멸치육수에 애호박과 두부를 넣는 기본 된장찌개.",time:"25분",serv:"2인분",tags:["찌개·찜","빠른요리"],
  ing:[["된장","2큰술"],["멸치육수","2컵"],["애호박","1/3개"],["두부","1/2모"],["청양고추","1개"]],
  steps:["육수에 된장을 풀어 끓인다.","애호박, 양파를 넣고 5분 끓인다.","두부와 고추를 넣고 3분 더 끓인다."],note:"집 된장이 짜서 1큰술 반이면 충분."},
 {id:4,e:"🍅",bg:"#FFD9D9",title:"토마토 달걀볶음",desc:"중국집 그 맛. 밥에 얹어 덮밥으로.",time:"15분",serv:"2인분",tags:["반찬","빠른요리"],
  ing:[["토마토","2개"],["계란","3개"],["설탕","1작은술"],["굴소스","1작은술"]],
  steps:["계란을 스크램블해서 덜어 둔다.","토마토를 볶다가 설탕과 굴소스를 넣는다.","계란을 다시 넣고 30초 섞는다."],note:""},
 {id:5,e:"🥣",bg:"#D8EEF0",title:"소고기 미역국",desc:"생일날 끓이는 미역국.",time:"40분",serv:"4인분",tags:["국","손님상"],
  ing:[["불린 미역","2줌"],["소고기 국거리","200g"],["국간장","2큰술"],["참기름","1큰술"]],
  steps:["미역은 물에 불려 먹기 좋게 자른다.","참기름에 고기와 미역을 볶는다.","물을 붓고 30분 푹 끓이다 국간장으로 간한다."],note:""},
 {id:6,e:"🥔",bg:"#F3E5CF",title:"감자조림",desc:"달달 짭짤한 밑반찬.",time:"30분",serv:"4인분",tags:["반찬"],
  ing:[["감자","3개"],["간장","3큰술"],["올리고당","2큰술"],["물","1컵"]],
  steps:["감자를 깍둑 썰어 물에 헹군다.","양념과 물을 붓고 중불로 졸인다.","국물이 자작해지면 불을 끈다."],note:""}
];
const TAGS=["전체","찌개·찜","반찬","국","빠른요리","손님상"];
const V=document.body.dataset.v;
const S={login:false,tag:"전체",q:"",tab:"ing",done:{}};
const $=s=>document.querySelector(s), app=$("#app");
const e=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const sv=(p,w=22)=>`<svg width="${w}" height="${w}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
const I={back:sv('<path d="M15 5l-7 7 7 7"/>'),x:sv('<path d="M6 6l12 12M18 6L6 18"/>'),search:sv('<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',20),
 user:sv('<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>'),plus:sv('<path d="M12 5v14M5 12h14"/>',28),
 check:sv('<path d="M5 12.5l4.5 4.5L19 7.5"/>',18),go:sv('<path d="M9 5l7 7-7 7"/>',20)};
function toast(m){const t=document.createElement("div");t.className="toast";t.textContent=m;document.body.append(t);setTimeout(()=>t.remove(),1800)}
const tile=(r,c="")=>`<div class="tile ${c}" style="background:${r.bg}">${r.e}</div>`;
const heads={a:["우리집 레시피","오늘은 뭘 해 먹을까요?"],b:["오늘 뭐 해 먹을까요?","가족이 모아 둔 레시피 "+R.length+"개"],c:["레시피","가족이 함께 쓰는 레시피북"]};

function item(r){
  if(V==="a")return `<button class="gc" data-id="${r.id}">${tile(r)}<h3>${e(r.title)}</h3><p>${r.time} · ${r.serv}</p></button>`;
  if(V==="b")return `<button class="bc" data-id="${r.id}">${tile(r)}<div class="bi"><h3>${e(r.title)}</h3><p>${r.time} · ${r.serv}</p><div class="tg">${r.tags.map(t=>`<span>${e(t)}</span>`).join("")}</div></div></button>`;
  return `<button class="rc" data-id="${r.id}">${tile(r)}<div class="tx"><h3>${e(r.title)}</h3><p>${r.time} · ${r.serv}</p><p class="tgs">${r.tags.map(e).join(", ")}</p></div><span class="go">${I.go}</span></button>`;
}
function list(){
  const items=R.filter(r=>(S.tag==="전체"||r.tags.includes(S.tag))&&(!S.q||(r.title+r.ing.map(i=>Array.isArray(i)?i[0]:i).join(" ")+r.tags.join(" ")).includes(S.q)));
  const cls={a:"grid",b:"cards",c:"rows"}[V];
  app.innerHTML=`<div class="pad"><div class="top"><div><h1>${heads[V][0]}</h1><p>${heads[V][1]}</p></div>
  <button class="me ${S.login?"on":""}" id="lg" aria-label="${S.login?"로그아웃":"가족 로그인"}">${I.user}</button></div>
  <label class="search">${I.search}<input id="q" type="search" placeholder="이름이나 재료로 찾기" value="${e(S.q)}"></label>
  <div class="chips">${TAGS.map(t=>`<button class="chip ${t===S.tag?"on":""}" data-t="${t}">${t}</button>`).join("")}</div>
  ${V==="c"?`<p class="cnt">전체 ${items.length}개</p>`:""}
  ${items.length?`<div class="${cls}">${items.map(item).join("")}</div>`:`<p class="empty">찾는 레시피가 없어요.<br>다른 재료로 찾아 보세요.</p>`}</div>
  ${S.login?`<button class="fab" id="add" aria-label="레시피 올리기">${I.plus}</button>`:""}`;
  $("#lg").onclick=()=>{S.login=!S.login;toast(S.login?"가족으로 로그인했어요 (시안)":"로그아웃했어요");list()};
  $("#q").oninput=ev=>{S.q=ev.target.value;const p=ev.target.selectionStart;list();const q=$("#q");q.focus();q.setSelectionRange(p,p)};
  document.querySelectorAll(".chip").forEach(b=>b.onclick=()=>{S.tag=b.dataset.t;list()});
  document.querySelectorAll("[data-id]").forEach(b=>b.onclick=()=>{S.tab="ing";location.hash="#/r/"+b.dataset.id});
  if($("#add"))$("#add").onclick=()=>toast("등록 폼은 다음 시안에서 보여 드릴게요");
  scrollTo(0,0);
}
function detail(r){
  const body=S.tab==="ing"
   ?`<ul class="il">${r.ing.map(i=>typeof i==="string"?`<li class="g">${e(i.slice(3))}</li>`:`<li><span>${e(i[0])}</span><b>${e(i[1])}</b></li>`).join("")}</ul>`
   :`<ol class="sl">${r.steps.map(s=>`<li>${e(s)}</li>`).join("")}</ol>${r.note?`<div class="memo"><b>메모</b>${e(r.note)}</div>`:""}`;
  app.innerHTML=`<div class="bar"><button class="cbtn" id="bk" aria-label="목록으로">${I.back}</button>${S.login?`<button class="cbtn" id="ed">수정</button>`:""}</div>
  <div class="tile hero" style="background:${r.bg}">${r.e}<small>사진을 올리면 이 자리에 나와요</small></div>
  <div class="sheet"><h1>${e(r.title)}</h1><p class="desc">${e(r.desc)}</p>
  <div class="stats"><div class="stat"><b>시간</b><span>${r.time}</span></div><div class="stat"><b>분량</b><span>${r.serv}</span></div></div>
  <div class="seg"><button data-tab="ing" class="${S.tab==="ing"?"on":""}">재료 ${r.ing.filter(i=>typeof i!=="string").length}</button><button data-tab="st" class="${S.tab==="st"?"on":""}">순서 ${r.steps.length}</button></div>
  ${body}</div>
  <div class="cta"><button id="go">요리 시작</button></div>`;
  $("#bk").onclick=()=>location.hash="#/";
  $("#go").onclick=()=>location.hash="#/cook/"+r.id;
  document.querySelectorAll("[data-tab]").forEach(b=>b.onclick=()=>{S.tab=b.dataset.tab;const y=scrollY;detail(r);scrollTo(0,y)});
  if($("#ed"))$("#ed").onclick=()=>toast("수정 폼은 다음 시안에서 보여 드릴게요");
  scrollTo(0,0);
}
function cook(r){
  const d=S.done[r.id]=S.done[r.id]||{};let ix=0;
  app.innerHTML=`<div class="cook"><div class="ctop"><div class="crow"><button class="xbtn" id="ex" aria-label="나가기">${I.x}</button><span class="ttl">${e(r.title)}</span><span class="pill"><i></i>화면 켜짐</span></div>
  <div class="prog"><div id="pb"></div></div></div>
  <h2>재료</h2>${r.ing.map(i=>typeof i==="string"?`<div class="cg">${e(i.slice(3))}</div>`:`<button class="ci" data-k="i${ix++}"><span class="dot"></span><span class="t">${e(i[0])}</span><span class="am">${e(i[1])}</span></button>`).join("")}
  <h2>순서</h2>${r.steps.map((s,i)=>`<button class="cs" data-k="s${i}"><div class="h"><span>${i+1}단계</span><span class="dot"></span></div><p>${e(s)}</p></button>`).join("")}</div>`;
  const paint=()=>{document.querySelectorAll("[data-k]").forEach(b=>{const on=!!d[b.dataset.k];b.classList.toggle("done",on);b.querySelector(".dot").innerHTML=on?I.check:""});
    $("#pb").style.width=(r.steps.filter((_,i)=>d["s"+i]).length/r.steps.length*100)+"%"};
  document.querySelectorAll("[data-k]").forEach(b=>b.onclick=()=>{d[b.dataset.k]=!d[b.dataset.k];paint()});
  $("#ex").onclick=()=>location.hash="#/r/"+r.id;
  paint();scrollTo(0,0);
}
function route(){const m=location.hash.match(/^#\/(r|cook)\/(\d+)/),r=m&&R.find(x=>x.id==m[2]);if(!r)return list();m[1]==="r"?detail(r):cook(r)}
addEventListener("hashchange",route);route();
