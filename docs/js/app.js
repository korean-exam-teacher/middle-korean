/* 국어의 모든 것 — 화면과 라우팅 */
(function () {
  var $app = document.getElementById("app");
  var K = window.KOREAN;
  var LV = [
    { key: "basic", s: "b", name: "기본", cls: "basic", sc: "s-basic", gc: "", ms: "사례를 보고 개념 찾기", hs: "개념 확인 · 기본 기출" },
    { key: "advanced", s: "a", name: "심화", cls: "adv", sc: "s-adv", gc: "adv", ms: "사례 비교·분석 자료", hs: "적용 · 심화 기출" },
    { key: "extension", s: "e", name: "발전", cls: "ext", sc: "s-ext", gc: "ext", ms: "삶과 매체에 적용하기", hs: "탐구 과제 · 도전 기출" }
  ];
  var LVBY = {}; LV.forEach(function (l) { LVBY[l.key] = l; LVBY[l.s] = l; });
  var CIRC = ["", "①", "②", "③", "④", "⑤"];
  var progress = { done: {}, recent: [], solved: {} };
  var myAssign = [];   // 학생: 내 과제 목록 [{a, cls, sub}]
  var dataReady = false, dataErrors = [];
  /* v88 시안: 문제은행과 같은 디자인(흰 바탕·남색·상단 메뉴·영상 머리). index_v88.html 의 <html data-skin="v88"> 일 때만 */
  var SKIN = document.documentElement.getAttribute("data-skin") || "";
  var V88 = !!SKIN, V89 = SKIN === "v89";   /* v89 시안: 조선 백자 — 더 담백하게, 설명 줄이기 */

  /* ───────── 유틸 ───────── */
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  /* v186: 학생 화면과 과제에는 성취기준 부호를 보이지 않는다 — 다른 주제를 가리키는 부호는 그 주제 이름으로, 출처의 부호는 뺀다 */
  var STDRE = /\[(?:2|4|6|9|10|12)[가-힣]{1,4}\d?-?\d{2}-\d{2}\]/;
  function noStd(s) {
    s = String(s == null ? "" : s); if (!STDRE.test(s)) return s;
    return s.replace(/(교육과정)\s*\[[^\]]+\]\s*(?:성취기준\s*)?(해설)/g, "$1 $2").replace(new RegExp(STDRE.source + "(\s*성취기준)?(\s*해설)?", "g"), function (m, a, b) {
      if (a || b) return "해설"; var f = window.KOREAN && KOREAN.find(m); return f ? "‘" + f.std.title + "’" : ""; });
  }
  function forMe(s) { return T() ? s : noStd(s); }
  function rich(s) { return esc(forMe(s)).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/\n/g, "<br>"); }
  function bank(s) { /* 문제은행 표시: 밑줄(U+FDD0~1)·글자 상자(2~3)·굵은 글씨(4~5)·고딕(6~7) — v141 */
    var h = esc(s);
    if (/[\uFDD0-\uFDD7]/.test(h)) h = bankR(h);
    return h.indexOf("■◤") < 0 ? h : h.split("■◤").join('<img class="inl" src="/suneung-korean/fig/inl_shape01.png" alt="■◤">');   /* v142 */
  }
  var bankR = function (h) {
    var out = "", u = 0, d = 0, g = 0, box = 0, i, k, nu, nd, ng;
    function op() { return (g ? '<span class="gt">' : "") + (d ? '<b class="bd">' : "") + (u ? '<u class="ul">' : ""); }
    function cl() { return (u ? "</u>" : "") + (d ? "</b>" : "") + (g ? "</span>" : ""); }
    for (i = 0; i < h.length; i++) { k = h.charCodeAt(i);
      if (k < 0xFDD0 || k > 0xFDD7) { out += h.charAt(i); continue; }
      if (k === 0xFDD2 || k === 0xFDD3) { if ((k === 0xFDD2) === !!box) continue; out += cl() + (k === 0xFDD2 ? '<span class="bx">' : "</span>") + op(); box = k === 0xFDD2 ? 1 : 0; continue; }
      nu = k === 0xFDD0 ? 1 : k === 0xFDD1 ? 0 : u; nd = k === 0xFDD4 ? 1 : k === 0xFDD5 ? 0 : d; ng = k === 0xFDD6 ? 1 : k === 0xFDD7 ? 0 : g;
      if (nu === u && nd === d && ng === g) continue;
      out += cl(); u = nu; d = nd; g = ng; out += op(); }
    out += cl() + (box ? "</span>" : "");
    for (i = 0; i < 3; i++) out = out.replace(/<span class="gt"><\/span>|<b class="bd"><\/b>|<u class="ul"><\/u>/g, "");
    return out;
  };

  function plain(s) { return String(s == null ? "" : s).replace(/[\uFDD0-\uFDD7]/g, ""); }
  /* 꺾쇠: brs = [[표시, 쪽(R/L), 첫 줄 앞 글자, 끝 줄 뒤 글자]] (data/kichul/brackets.js)
     시험지처럼 묶인 부분 옆에 꺾음선을 긋고 표시([A])를 선 가운데에 둔다. 따로 떠 있던 [A] 글자는 지운다. */
  /* 대화 지문: 화자 표시(학생1:, 진행자 :, 시청 담당자:, Y동 대표: 등) 앞에서 줄을 바꾼다(시험지처럼). 화자 표시가 3번 이상일 때만
     v177: 두 낱말 화자(시청 담당자)·영문 섞인 화자(Y동 대표)도 — 수능 사이트·과제 화면(account.js)과 같은 규칙 */
  var SPK_W = "[가-힣A-Za-z0-9]{1,6}";
  function speakers(t) {
    t = String(t == null ? "" : t);
    var M = "[\\uFDD0-\\uFDD7]*", lab = M + SPK_W + M + "(?: " + M + SPK_W + M + "){0,2}" + " ?[:：]" + M + "(?=\\s)";
    var cnt = (t.replace(/[\uFDD0-\uFDD7]/g, "").match(new RegExp("(?:^|\\s)" + SPK_W + "(?: " + SPK_W + "){0,2} ?[:：](?=\\s)", "g")) || []).length;
    if (cnt < 3) return t;
    return t.replace(new RegExp("([.?!”’\"')…~」』][\\uFDD0-\\uFDD7]*)((?:\\s+\\[[A-E]\\])?)[ \\t]+(" + lab + ")", "g"), "$1$2\n$3");
  }
  function bankBr(text, brs) {
    text = speakers(String(text == null ? "" : text));
    brs = brs || [];
    /* 네모 빈칸([표시, "X", "wide"|""]): 표시 글자를 상자로 바꿀 자리표(U+E000)로 둔다 */
    var brLabs = brs.filter(function (b) { return b[1] !== "X"; }).map(function (b) { return b[0]; });
    var boxes = brs.filter(function (b) { return b[1] === "X" && brLabs.indexOf(b[0]) < 0; }), wide = {};
    boxes.forEach(function (b) { wide[b[0]] = b[2] === "wide"; text = text.split("[" + b[0] + "]").join("" + b[0]); });
    brs = brs.filter(function (b) { return b[1] !== "X"; });
    var html = bankBr2(text, brs);
    return boxes.length ? html.replace(/([A-E])/g, function (m, l) { return '<span class="blank' + (wide[l] ? " wide" : "") + '">[' + l + "]</span>"; }) : html;
  }
  function bankBr2(text, brs) {
    if (!brs || !brs.length) return bank(text);
    var masked = text.replace(/\[[A-E]\]/g, function (m) { return "\u0000\u0000\u0000"; });
    var map = [], buf = [];
    for (var i = 0; i < masked.length; i++) if (/[가-힣0-9A-Za-z]/.test(masked[i])) { buf.push(masked[i]); map.push(i); }
    var N = buf.join(""), ranges = [];
    brs.forEach(function (b) {
      var lab = "[" + b[0] + "]", li = text.indexOf(lab), best = -1, bd = 1e9, k = -1;
      while ((k = N.indexOf(b[2], k + 1)) >= 0) { var dd = Math.abs(map[k] - li); if (dd < bd) { bd = dd; best = k; } }
      if (best < 0) return;
      var ib = N.indexOf(b[3], best); if (ib < 0) return;
      var s = map[best], e = map[ib + b[3].length - 1] + 1;
      while (s > 0 && !/\s/.test(text[s - 1])) s--;                 // 앞쪽 따옴표·기호까지
      while (e < text.length && !/\s/.test(text[e]) && text[e] !== "[") e++;   // 뒤쪽 문장부호까지
      if (ranges.some(function (r) { return s < r.e && e > r.s; })) return;
      ranges.push({ s: s, e: e, l: b[0], side: b[1], lab: lab });
    });
    if (!ranges.length) return bank(text);
    var labs = ranges.map(function (r) { return r.lab; });
    ranges.sort(function (a, b) { return a.s - b.s; });
    var out = "", pos = 0;
    function seg(t) { /* 꺾쇠 표시 글자와 그 줄의 빈 줄바꿈 정리 */
      labs.forEach(function (lb) { t = t.split("\n" + lb + "\n").join("\n").split(" " + lb + "\n").join("\n").split(lb).join(""); });
      return t;
    }
    ranges.forEach(function (r) {
      var before = seg(text.slice(pos, r.s)).replace(/\n$/, "");
      var inner = seg(text.slice(r.s, r.e));
      out += bank(before) + '<span class="brk ' + (r.side === "L" ? "brk-l" : "brk-r") + '"><span class="brk-t">' + bank(inner) + '</span><span class="brk-lab">[' + r.l + "]</span></span>";
      pos = r.e;
      if (text[pos] === "\n") pos++;
    });
    return out + bank(seg(text.slice(pos)));
  }
  function h(html) { $app.innerHTML = html; window.scrollTo(0, 0); }
  function toast(m) { var t = document.getElementById("toast"); t.textContent = m; t.classList.add("show"); clearTimeout(toast._t); toast._t = setTimeout(function () { t.classList.remove("show"); }, 2000); }
  function user() { return Auth.current(); }
  function T() { var u = user(); return !!(u && u.isTeacher); }
  function link(code, lv) { return "#/learn/" + encodeURIComponent(code) + (lv ? "/" + lv : ""); }
  function isMiddle(subject) { return subject.school === "middle"; }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function fmtDate(t) { if (!t) return ""; var d = new Date(t); return (d.getMonth() + 1) + "월 " + d.getDate() + "일"; }
  function dueText(due) {
    if (!due) return "기한 없음";
    var d = new Date(due + "T23:59:59"), now = new Date(), days = Math.ceil((d - now) / 86400000);
    return fmtDate(d) + (days < 0 ? " (마감)" : days === 0 ? " (오늘 마감)" : " (D-" + days + ")");
  }
  function doneOf(code) { return progress.done[code] || {}; }
  function pips(code) { var d = doneOf(code); return '<span class="pips" title="기본·심화·발전">' + LV.map(function (l) { return '<i class="pip ' + l.cls + (d[l.s] ? " on" : "") + '"></i>'; }).join("") + "</span>"; }
  function subjPct(s) { var t = 0, g = 0; s.areas.forEach(function (a) { a.standards.forEach(function (st) { t += 3; var d = doneOf(st.code); g += (d.b ? 1 : 0) + (d.a ? 1 : 0) + (d.e ? 1 : 0); }); }); return t ? Math.round(g / t * 100) : 0; }
  function saveProgress() { if (user()) Auth.saveProgress(progress).catch(function (e) { console.error(e); toast("학습 기록을 저장하지 못했습니다."); }); }
  function draftKey(k) { return "kme.draft." + (user() ? user().uid : "") + "." + k; }
  function getDraft(k) { try { return localStorage.getItem(draftKey(k)) || ""; } catch (e) { return ""; } }
  function setDraft(k, v) { try { localStorage.setItem(draftKey(k), v); } catch (e) {} }
  function schoolName(id) { var s = K.SCHOOLS.filter(function (x) { return x.id === id; })[0]; return s ? s.name : ""; }
  function kw(st) { return (st.keywords || []).slice(0, 5).join(" · "); }

  /* ───────── 틀 ───────── */
  function shell(active, inner) {
    var u = user();
    if (V88) return shell88(active, inner);
    var nav = [["home", "#/", "홈"], ["middle", "#/school/middle", "중학교"], ["common", "#/school/common", "고등 공통"], ["elective", "#/school/elective", "고등 선택"], ["standards", "#/standards", "성취기준"], ["fav", "#/fav", '즐겨찾기<span class="kfav-n" data-ns="hak sn">' + ((window.KFAV && KFAV.count("hak sn")) || "") + "</span>"]];
    /* v197: 최소 성취수준 보장지도 탭은 없앰(선생님 요청 — 나중에 새로 만들기로) */
    if (T()) { nav.push(["share", "#/share", "내 활동 자료"]); nav.push(["teacher", "#/teacher", "교사 자료실"]); }
    else nav.push(["my", "#/my", "내 학습"]);
    return '<header class="topbar"><div class="board"><div class="topbar-in">' +
      '<a class="brand" href="#/">국어의 <b>모든 것</b><small class="stage">1단계 · 개념 학습</small></a>' +
      '<nav class="nav">' + nav.map(function (n) { return '<a href="' + n[1] + '"' + (active === n[0] ? ' class="on"' : "") + ">" + n[2] + "</a>"; }).join("") + "</nav>" +
      '<div class="who"><span id="live-slot"></span>' + (Auth.canTeach && !Auth.canTeach() ? "" : '<label class="tv-sw" title="성취기준 원문·지도 유의점·정답 보기·학습지 인쇄·수업 열기를 보여 줍니다."><input type="checkbox" data-act="tv"' + (T() ? " checked" : "") + '><span>교사용 보기</span></label>') +
      '<a class="hub" href="/suneung-korean/" title="국어의 모든 것 첫 화면(1~5단계)">첫 화면</a></div>' +
      "</div></div></header>" + inner +
      '<footer class="foot">국어의 모든 것 · 1단계 개념 학습 · 2022 개정 국어과 교육과정 기반 · 기출 문항 저작권: 한국교육과정평가원(비영리 학습용) · 학습 기록은 이 브라우저에만 저장됩니다</footer>';
  }
  function shell88(active, inner) {
    /* v186: 네 공간(개념·문제·기초학력·최소 성취수준). 성취기준·활동·자료실은 선생님의 '교사 자료'에만 */
    active = { middle: "concept", high: "concept", common: "concept", elective: "concept", fav: "practice", set: "practice", standards: "teacher", share: "teacher" }[active] || active;
    var nav = [["concept", "#/concept", "개념"], ["practice", "#/practice", "문제"], ["basic", "#/basic", "기초학력"]];
    if (asgCan()) nav.push(["assign", "/suneung-korean/teacher.html#asg", '과제<span class="kfav-n tr-n" title="담아 두고 아직 내지 않은 자료">' + trN() + "</span>"]);   /* v193: 과제는 첫 화면 '과제' 한 곳에서 — 자료를 고르면 이 사이트의 고르는 화면(#/assign/…)으로 온다 */
    nav.push(T() ? ["teacher", "#/teacher", "교사 자료"] : ["my", "#/my", "내 학습"]);
    return '<header class="gnb"><div class="inner">' +
      (V89 ? '<div class="logo"><span class="crumb"><a class="logo-old" href="/suneung-korean/">국어의 모든 것</a><i aria-hidden="true">›</i><a class="logo-old here" lang="okm" href="#/" aria-current="page" title="개념 학습 · 뿌리 깊은 나무는">불휘 기픈 남ᄀᆞᆫ</a></span></div>' :
      '<a class="logo" href="#/" aria-label="1단계 개념 학습 처음 화면"><span class="logo-text"><span class="logo-old" lang="okm">불휘 기픈 남ᄀᆞᆫ</span><span class="logo-sub">개념 학습</span><span class="logo-gloss">뿌리 깊은 나무는</span></span></a>') +
      '<nav class="gnb-nav" aria-label="주 메뉴">' + nav.map(function (n) { return '<a class="gnb-link' + (active === n[0] ? " active" : "") + '" href="' + n[1] + '">' + n[2] + "</a>"; }).join("") +
      '<a class="gnb-link sub" href="/suneung-korean/">' + (V89 ? "전체" : "처음 화면") + "</a></nav>" +
      '<div class="gnb-tools"><span id="live-slot"></span>' + (Auth.canTeach && !Auth.canTeach() ? "" : '<label class="tv-sw" title="교사용 내용 보기 — 선생님 아이디로 로그인했을 때만 보여요"><input type="checkbox" data-act="tv"' + (T() ? " checked" : "") + '><span>' + (V89 ? "교사" : "교사용 보기") + "</span></label>") + "</div>" +
      "</div></header>" + inner + (V89 ? '<footer class="foot89"><div class="inner"><span class="okm" lang="okm">불휘 기픈 남ᄀᆞᆫ ᄇᆞᄅᆞ매 아니 뮐ᄊᆡ 곶 됴코 여름 하ᄂᆞ니</span><span>국어의 모든 것 · 기출 저작권 한국교육과정평가원</span></div></footer>' : "") + (V89 ? "" :
      '<footer class="foot88"><div class="inner"><div class="foot-top"><span class="foot-name"><span class="okm" lang="okm">불휘 기픈 남ᄀᆞᆫ</span> · 뿌리 깊은 나무는' +
      '<span class="foot-verse" lang="okm">불휘 기픈 남ᄀᆞᆫ ᄇᆞᄅᆞ매 아니 뮐ᄊᆡ 곶 됴코 여름 하ᄂᆞ니<small>「용비어천가」 제2장</small></span></span>' +
      "<span>국어의 모든 것 · 1단계 개념 학습 · 2022 개정 국어과 교육과정</span></div>" +
      '<p class="foot-copy">기출 문항의 저작권은 한국교육과정평가원에 있습니다(비영리 학습용). 학습 기록은 이 브라우저에만 저장됩니다.</p></div></footer>');
  }
  function hero88(w) {
    return '<section class="hero88"><div class="hero-media" aria-hidden="true"><video class="hv" muted playsinline loop autoplay preload="metadata" poster="/suneung-korean/media/hero3.jpg" src="/suneung-korean/media/hero3.mp4"></video><div class="hero-shade"></div></div>' +
      '<div class="inner hero-inner"><p class="hero-eyebrow">2022 개정 교육과정<i></i>중학교 · 고등학교 국어</p>' +
      '<p class="hero-copy">뿌리 깊은 나무는<br>바람에 흔들리지 않는다.</p>' +
      "<h1>국어 개념 학습</h1>" +
      '<p class="sub">성취기준 170개를 개념 → 기본 → 심화 → 발전으로 공부하고, 고등학교 주제는 평가원 기출로 확인합니다.</p>' +
      '<form class="search-form" data-search role="search"><input name="q" type="search" autocomplete="off" placeholder="개념어로 찾기 (예: 음운 변동, 비유, 논증)" aria-label="개념어 검색"><button type="submit"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>찾기</button></form>' +
      (w ? '<p class="hero-word">오늘의 낱말 <a href="' + link(w.r.std.code) + '">' + esc(w.c.term) + "</a> — " + esc(plain(w.c.desc).replace(/\*\*/g, "").slice(0, 60)) + (w.c.desc.length > 60 ? "…" : "") + "</p>" : "") +
      "</div></section>";
  }
  function hero89() {
    return '<section class="hero89"><div class="inner"><span class="jar" aria-hidden="true"></span>' +
      "<h1>뿌리 깊은 나무</h1>" +
      '<form class="search-form" data-search role="search"><input name="q" type="search" autocomplete="off" placeholder="개념어 찾기" aria-label="개념어 찾기"><button type="submit">찾기</button></form>' +
      '<form class="join89" data-live-join><input name="code" maxlength="6" placeholder="수업 코드" autocomplete="off" aria-label="수업 코드"><button>참여</button></form>' +
      "</div></section>";
  }
  function todayStr() { var d = new Date(); return (d.getMonth() + 1) + "월 " + d.getDate() + "일 " + "일월화수목금토"[d.getDay()] + "요일"; }

  /* ───────── 로그인 ───────── */
  function viewAuth(tab) {
    document.title = "국어의 모든 것";
    var local = Auth.mode === "local";
    h('<div class="auth"><section class="auth-board board">' +
      '<div class="auth-date">' + todayStr() + "</div>" +
      "<div><h1>국어의<br><b>모든 것</b></h1>" +
      '<p class="lead">중학교부터 고등학교까지,<br>국어 시간에 배우는 모든 개념을 한 칠판에.</p>' +
      '<div class="auth-steps"><span class="c1">개념</span><span class="c2">기본</span><span class="c3">심화</span><span class="c4">발전</span></div></div>' +
      '<div class="auth-date" style="font-size:21px">교사와 학생 모두 로그인 후 이용합니다.</div></section>' +
      '<section class="auth-main"><div class="auth-form">' +
      "<h2>" + (tab === "signup" ? "회원 가입" : tab === "reset" ? "비밀번호 찾기" : "로그인") + "</h2>" +
      '<p class="muted small">' + (tab === "signup" ? "교사 계정은 관리자 승인 후 교사 기능이 열립니다." : "학교에서 안내받은 이메일로 로그인하세요.") + "</p>" +
      '<div class="auth-tabs"><button data-tab="login"' + (tab === "login" ? ' class="on"' : "") + '>로그인</button><button data-tab="signup"' + (tab === "signup" ? ' class="on"' : "") + ">회원 가입</button></div>" +
      (tab === "login" ? formLogin() : tab === "signup" ? formSignup() : formReset()) +
      (local ? '<div class="note"><b>체험 모드</b> — 계정·학급·과제가 이 브라우저에만 저장됩니다. 같은 브라우저에서 교사·학생 계정을 번갈아 로그인해 기능을 시험해 볼 수 있습니다.</div>' : "") +
      "</div></section></div>");
    $app.querySelectorAll("[data-tab]").forEach(function (b) { b.onclick = function () { location.hash = "#/" + b.dataset.tab; }; });
    var f = $app.querySelector("form"), msg = $app.querySelector(".msg");
    f.onsubmit = function (ev) {
      ev.preventDefault();
      var fd = new FormData(f), btn = f.querySelector("[type=submit]"), p;
      msg.className = "msg"; msg.textContent = ""; btn.disabled = true;
      function fail(t) { msg.className = "msg err"; msg.textContent = t; btn.disabled = false; }
      if (tab === "signup") {
        if (fd.get("password") !== fd.get("password2")) return fail("비밀번호 확인이 일치하지 않습니다.");
        if (!String(fd.get("name") || "").trim()) return fail("이름을 입력해 주세요.");
        p = Auth.signUp({ name: String(fd.get("name")).trim(), email: fd.get("email"), password: fd.get("password"), role: fd.get("role"), school: fd.get("school") });
      } else if (tab === "reset") {
        p = Auth.resetPassword(fd.get("email")).then(function () { msg.className = "msg ok"; msg.textContent = "재설정 메일을 보냈습니다."; });
      } else p = Auth.signIn(fd.get("email"), fd.get("password"));
      p.then(function () { btn.disabled = false; if (tab !== "reset") { var nx = ""; try { nx = sessionStorage.getItem("kme.next") || ""; sessionStorage.removeItem("kme.next"); } catch (e) {} location.hash = nx || "#/"; } }).catch(function (e) { fail(e.message); });
    };
  }
  function formLogin() {
    return '<form><label class="field"><span>이메일</span><input class="input" name="email" type="email" required autocomplete="username"></label>' +
      '<label class="field"><span>비밀번호</span><input class="input" name="password" type="password" required autocomplete="current-password"></label>' +
      '<div class="msg"></div><button class="btn dark block" type="submit">로그인</button>' +
      '<p class="small" style="margin-top:12px"><a class="muted" href="#/reset">비밀번호를 잊으셨나요?</a></p></form>';
  }
  function formSignup() {
    return '<form><div class="field"><span>구분</span><div class="seg"><label><input type="radio" name="role" value="student" checked>학생</label><label><input type="radio" name="role" value="teacher">교사</label></div></div>' +
      '<label class="field"><span>이름</span><input class="input" name="name" required></label>' +
      '<label class="field"><span>학교급</span><select class="input" name="school"><option value="middle">중학교</option><option value="high">고등학교</option><option value="etc">기타</option></select></label>' +
      '<label class="field"><span>이메일</span><input class="input" name="email" type="email" required autocomplete="username"></label>' +
      '<label class="field"><span>비밀번호 (6자 이상)</span><input class="input" name="password" type="password" minlength="6" required autocomplete="new-password"></label>' +
      '<label class="field"><span>비밀번호 확인</span><input class="input" name="password2" type="password" minlength="6" required autocomplete="new-password"></label>' +
      '<div class="msg"></div><button class="btn dark block" type="submit">가입하기</button></form>';
  }
  function formReset() {
    return '<form><label class="field"><span>가입한 이메일</span><input class="input" name="email" type="email" required></label>' +
      '<div class="msg"></div><button class="btn dark block" type="submit">재설정 메일 받기</button>' +
      '<p class="small" style="margin-top:12px"><a class="muted" href="#/login">로그인으로 돌아가기</a></p></form>';
  }

  /* ───────── 홈 ───────── */
  function wordOfDay() {
    var all = K.all(); if (!all.length) return null;
    var d = new Date(), seed = d.getFullYear() * 400 + d.getMonth() * 31 + d.getDate();
    for (var i = 0; i < 20; i++) {
      var r = all[(seed * 7 + i * 13) % all.length], c = (r.std.concepts || [])[(seed + i) % Math.max(1, (r.std.concepts || []).length)];
      if (c) return { r: r, c: c };
    }
    return null;
  }
  function subjCard(s) {
    var p = subjPct(s);
    return '<a class="subj c-' + s.school + (s.count ? "" : " empty") + '" href="#/subject/' + s.id + '"><span class="spine"></span><span class="in">' +
      (V89 ? "" : '<span class="kind">' + esc(s.kind) + " · " + esc(s.grade) + "</span>") + "<h3>" + esc(s.name) + "</h3>" +
      '<span class="meta">' + (s.count ? (V89 ? "주제 " + s.count : s.areas.length + "개 영역 · 학습 주제 " + s.count + "개") : "자료 준비 중") + "</span>" +
      (s.count && !T() ? '<div class="bar"><i style="width:' + p + '%"></i></div>' : "") + "</span></a>";
  }
  function viewHome() {
    document.title = "국어의 모든 것";
    var u = user(), w = wordOfDay();
    var html = V89 ? hero89() + '<main class="wrap">' : V88 ? hero88(w) + '<main class="wrap">' : '<main class="wrap"><section class="today board"><div class="today-top"><h1>오늘의 칠판,<br>개념부터 차근차근.</h1>' +
      '<div class="date">' + todayStr() + "<br>" + (T() ? "교사용 보기" : "1단계 · 개념 학습") + "</div></div>" +
      (w ? '<div class="word">오늘의 낱말 — <a href="' + link(w.r.std.code) + '"><em>' + esc(w.c.term) + '</em></a><span class="wd">' + esc(plain(w.c.desc).replace(/\*\*/g, "").slice(0, 70)) + (w.c.desc.length > 70 ? "…" : "") + "</span></div>" : "") +
      '<form data-search><input class="input" name="q" placeholder="개념어로 찾기 (예: 음운, 비유, 논증)"><button>찾기</button></form></section>';
    if (!V89) html += '<div class="live-join no-print"><b>수업 참여</b><span class="muted">선생님이 알려 준 수업 코드를 넣으면 선생님 화면과 메모를 함께 봅니다.</span><form data-live-join><input class="input" name="code" maxlength="6" placeholder="수업 코드 6자리" autocomplete="off" style="text-transform:uppercase"><button class="btn dark">참여</button></form></div>';
    if (!V89) html += '<div class="legend"><span><i class="dot basic"></i>기본</span><span><i class="dot adv"></i>심화</span><span><i class="dot ext"></i>발전</span><span class="muted">중학교는 사례·그림·영상으로 개념을 찾고, 고등학교는 평가원 기출로 확인합니다.</span></div>';
    html += (V89 ? doors() : "") + '<div id="home-extra"></div>';
    var recent = (progress.recent || []).map(function (c) { return K.find(c); }).filter(Boolean).slice(0, 4);
    if (recent.length) html += '<h2 class="h2">' + (V89 ? "이어서" : "이어서 공부하기") + '</h2><div class="grid g4">' + recent.map(function (r) {
      return '<a class="subj c-' + r.subject.school + '" href="' + link(r.std.code) + '"><span class="spine"></span><span class="in"><span class="kind">' + esc(r.subject.name) + " · " + esc(r.area.name) + '</span><h3 style="font-size:17px">' + esc(r.std.title) + "</h3>" + pips(r.std.code) + "</span></a>";
    }).join("") + "</div>";
    if (!V89) K.SCHOOLS.forEach(function (sc) {
      html += '<h2 class="h2">' + esc(sc.name) + (V89 ? "" : " <small>" + esc(sc.note) + "</small>") + '</h2><div class="grid g3">' + K.SUBJECTS.filter(function (s) { return s.school === sc.id; }).map(subjCard).join("") + "</div>";
    });
    if (dataErrors.length) html += '<p class="small muted" style="margin-top:28px">불러오지 못한 자료: ' + esc(dataErrors.join(", ")) + "</p>";
    h(shell("home", html + "</main>"));
    homeExtra();
  }
  function homeExtra() {
    var box = document.getElementById("home-extra"); if (!box) return;
    return; /* 학급·과제는 사이트 전체 로그인 단계에서 다시 연다 */
    if (T()) {
      DB.where("classes", "teacherUid", user().uid).then(function (cls) {
        if (!cls.length) { box.innerHTML = '<h2 class="h2">내 학급</h2><div class="empty">아직 만든 학급이 없습니다. <a class="btn sm" href="#/classes">학급 만들기</a></div>'; return; }
        box.innerHTML = '<h2 class="h2">내 학급 <small><a href="#/classes">전체 보기</a></small></h2><div class="grid g4">' + cls.map(classCard).join("") + "</div>";
      });
    } else {
      loadMyAssign().then(function () {
        var open = myAssign.filter(function (x) { return !x.sub || x.sub.status !== "submitted"; });
        if (!open.length) return;
        box.innerHTML = '<h2 class="h2">해야 할 과제 <small>' + open.length + "개</small></h2>" + assignTable(open);
      });
    }
  }

  /* ───────── 학습 요소 ─────────
     성취기준마다 배우는 핵심 요소. 따로 적은 elements가 있으면 그것을, 없으면 근거 대조를 마친 개념어(concepts)를 쓴다. */
  function elemsOf(st) {
    if (st.elements && st.elements.length) return st.elements;
    var out = [];
    (st.concepts || []).forEach(function (c) { var t = String(c.term || "").trim(); if (t && out.indexOf(t) < 0) out.push(t); });
    if (!out.length) (st.keywords || []).forEach(function (k) { if (out.indexOf(k) < 0) out.push(k); });
    return out;
  }
  function elemHtml(st) {
    var e = elemsOf(st); if (!e.length) return "";
    return '<div class="elem"><span class="lb">학습 요소</span>' + e.map(function (x) { return "<span>" + esc(x) + "</span>"; }).join("") + "</div>";
  }
  /* ───────── 2015 ↔ 2022 성취기준 신구 대조 ───────── */
  var mapsP = null;
  function loadMaps() {
    function sc(src) { return new Promise(function (res) { var x = document.createElement("script"); x.src = src + "?v=95"; x.onload = res; x.onerror = res; document.body.appendChild(x); }); }
    if (!mapsP) mapsP = Promise.all([window.MAP2015 ? 1 : sc("data/mapping-2015.js"), window.MAP2015_MS ? 1 : sc("data/mapping-2015-ms.js")]);
    return mapsP;
  }
  function oldFor(code) {   /* 2022 성취기준 → 2015 대응 목록 */
    return (window.MAP2015_MS || []).concat(window.MAP2015 || []).filter(function (o) { return (o.to || []).indexOf(code) >= 0; });
  }
  function changeOf(o, all) {
    var to = o.to || [];
    if (!to.length) return ["gone", "삭제·이동"];
    if (to.length > 1) return ["split", "나뉨"];
    var n = all.filter(function (x) { return (x.to || []).indexOf(to[0]) >= 0; }).length;
    return n > 1 ? ["merge", "통합"] : ["keep", "이어짐"];
  }
  function viewCompare(lv) {
    lv = lv === "high" ? "high" : "middle";
    document.title = "성취기준 신구 대조 · 국어의 모든 것";
    var head = '<main class="wrap"><div class="crumbs"><a href="#/">홈</a><i>›</i><a href="#/standards">성취기준</a><i>›</i>신구 대조</div><h1 class="title">성취기준 신구 대조</h1>' +
      '<div class="chips mode-row no-print"><a class="chip" href="#/standards">성취기준 목록</a><a class="chip on" href="#/compare/' + lv + '">2015 ↔ 2022 신구 대조</a></div>' +
      '<nav class="area-tabs"><a href="#/compare/middle"' + (lv === "middle" ? ' class="on"' : "") + '>중학교</a><a href="#/compare/high"' + (lv === "high" ? ' class="on"' : "") + ">고등학교</a></nav>";
    h(shell("standards", head + '<div class="loading">불러오는 중…</div></main>'));
    loadMaps().then(function () {
      var M = lv === "middle" ? (window.MAP2015_MS || []) : (window.MAP2015 || []);
      var groups = [], by = {};
      M.forEach(function (o) { var g = lv === "middle" ? o.area : o.subject; if (!by[g]) { by[g] = []; groups.push(g); } by[g].push(o); });
      var used = {}; M.forEach(function (o) { (o.to || []).forEach(function (c) { used[c] = 1; }); });
      var newOnes = K.all().filter(function (r) { return (lv === "middle" ? r.subject.school === "middle" : r.subject.school !== "middle") && !used[r.std.code]; });
      var cnt = { keep: 0, merge: 0, split: 0, gone: 0 }; M.forEach(function (o) { cnt[changeOf(o, M)[0]]++; });
      var html = '<p class="sub">' + (lv === "middle" ? "2015 개정 중학교 「국어」 성취기준 " + M.length + "개" : "2015 개정 고등학교 「국어」·「화법과 작문」·「독서」·「언어와 매체」·「문학」 성취기준 " + M.length + "개") +
        "가 2022 개정 교육과정의 어느 성취기준으로 이어지는지 나란히 보여 줍니다. 2022 쪽을 누르면 그 학습 주제로 갑니다.</p>" +
        '<div class="cmp-legend small"><span class="cg keep">이어짐 ' + cnt.keep + '</span><span class="cg merge">통합 ' + cnt.merge + '</span><span class="cg split">나뉨 ' + cnt.split + "</span>" + (cnt.gone ? '<span class="cg gone">삭제·이동 ' + cnt.gone + "</span>" : "") + '<span class="cg new">2022 신설 ' + newOnes.length + "</span></div>";
      groups.forEach(function (g) {
        html += '<h2 class="h2">' + esc(g) + " <small>" + by[g].length + '개</small></h2><div class="scroll"><table class="tbl cmp-tbl"><thead><tr><th style="width:38%">2015 개정 (구)</th><th style="width:44%">2022 개정 (신)</th><th>달라진 점</th></tr></thead><tbody>' +
          by[g].map(function (o) {
            var ch = changeOf(o, M);
            var right = (o.to || []).map(function (c) {
              var r = K.find(c);
              return r ? '<div class="cmp-new"><a href="' + link(c) + '"><b>' + esc(c) + "</b> " + esc(r.std.text) + '</a> <span class="muted">(' + esc(r.subject.name + (r.subject.school === "middle" ? " · " + r.area.name : "")) + ")</span></div>" : '<div class="cmp-new"><b>' + esc(c) + "</b></div>";
            }).join("") || '<span class="muted">—</span>';
            return '<tr><td><b>' + esc(o.code) + "</b> " + esc(o.text) + "</td><td>" + right + '</td><td><span class="cg ' + ch[0] + '">' + ch[1] + "</span>" + (o.why ? '<div class="small muted" style="margin-top:4px">' + esc(o.why) + "</div>" : "") + "</td></tr>";
          }).join("") + "</tbody></table></div>";
      });
      if (newOnes.length) {
        html += '<h2 class="h2">2022에 새로 생긴 성취기준 <small>' + newOnes.length + '개 — 2015에 바로 대응하는 성취기준 없음</small></h2><div class="scroll"><table class="tbl cmp-tbl"><thead><tr><th style="width:38%">2015 개정 (구)</th><th style="width:44%">2022 개정 (신)</th><th>달라진 점</th></tr></thead><tbody>' +
          newOnes.map(function (r) {
            return '<tr><td><span class="muted">—</span></td><td><a href="' + link(r.std.code) + '"><b>' + esc(r.std.code) + "</b> " + esc(r.std.text) + '</a> <span class="muted">(' + esc(r.subject.name + (r.subject.school === "middle" ? " · " + r.area.name : "")) + ')</span></td><td><span class="cg new">신설</span></td></tr>';
          }).join("") + "</tbody></table></div>";
      }
      html += '<p class="small muted" style="margin-top:18px">' + (lv === "middle" ?
        "2015 성취기준 원문: 2015 개정 국어과 교육과정(교육부 고시 제2015-74호 [별책 5]) — 공개 자료 두 가지로 문장 대조. 대응 관계는 성취기준 내용을 보고 짝지은 것으로, 교사 검토가 필요합니다." :
        "2015 성취기준 원문: 교육부 [고등] 2015 개정 국어과 평가기준. 대응 관계는 평가원 기출 연결에 쓰는 매핑 표(교사 자료실 › 성취기준 매핑)와 같습니다.") + "</p>";
      h(shell("standards", head + html + "</main>"));
    });
  }
  function oldStdHtml(code) {
    var L = oldFor(code); if (!L.length) return '<span class="lb">2015 개정</span> <span class="muted">대응하는 2015 성취기준 없음(2022 신설)</span>';
    return '<span class="lb">2015 개정</span> ' + L.map(function (o) { return "<b>" + esc(o.code) + "</b> " + esc(o.text); }).join("<br>") + ' <a href="#/compare/' + (/^\[9/.test(code) ? "middle" : "high") + '">신구 대조표</a>';
  }

  /* 성취기준·학습 요소 한눈에 보기 (#/standards, #/standards/<과목>) */
  function viewStandards(sid) {
    document.title = "성취기준·학습 요소 · 국어의 모든 것";
    var subs = K.SUBJECTS.filter(function (s) { return s.count; }), t = T(), tot = 0;
    subs.forEach(function (s) { tot += s.count; });
    var cur = sid ? K.subject(sid) : null;
    var html = '<main class="wrap"><div class="crumbs"><a href="#/">홈</a><i>›</i>성취기준·학습 요소</div><h1 class="title">성취기준·학습 요소</h1>' +
      (V89 ? "" : '<p class="sub">2022 개정 국어과 교육과정 중학교 「국어」, 고등학교 공통국어1·2와 선택 과목 9개의 성취기준 ' + tot + '개를 모두 담았습니다. 주제를 누르면 개념 → 기본 → 심화 → 발전으로 공부합니다.' + (t ? "" : " (성취기준 원문은 '교사용 보기'를 켜면 보입니다.)") + "</p>") +
      '<div class="chips mode-row no-print"><a class="chip on" href="#/standards">성취기준 목록</a><a class="chip" href="#/compare/middle">2015 ↔ 2022 신구 대조</a></div>' +
      '<div class="chips no-print"><a class="chip' + (cur ? "" : " on") + '" href="#/standards">전체</a>' + subs.map(function (s) { return '<a class="chip' + (cur === s ? " on" : "") + '" href="#/standards/' + s.id + '">' + esc(s.name) + " <small>" + s.count + "</small></a>"; }).join("") + "</div>";
    (cur ? [cur] : subs).forEach(function (s) {
      html += '<section class="std-sec"><h2 class="h2">' + esc(s.name) + " <small>" + esc(s.kind) + " · " + esc(s.grade) + " · " + s.count + "개</small></h2>";
      s.areas.forEach(function (a) {
        html += (s.areas.length > 1 ? '<h3 class="std-area">' + esc(a.name) + "</h3>" : "") + '<div class="scroll"><table class="tbl std-tbl"><thead><tr>' + (t ? '<th style="width:30%">성취기준</th>' : "") + '<th style="width:' + (t ? 26 : 36) + '%">학습 주제</th><th>학습 요소</th><th class="n">단계</th></tr></thead><tbody>' +
          a.standards.map(function (st) {
            return "<tr>" + (t ? '<td class="small"><b>' + esc(st.code) + "</b> " + esc(st.text) + "</td>" : "") + '<td><a href="' + link(st.code) + '"><b>' + esc(st.title) + "</b></a></td>" +
              '<td class="small">' + esc(elemsOf(st).join(" · ")) + '</td><td class="n">' + pips(st.code) + "</td></tr>";
          }).join("") + "</tbody></table></div>";
      });
      html += "</section>";
    });
    h(shell("standards", html + "</main>"));
  }

  /* ───────── 학교급·과목 ───────── */
  /* 고등학교: '공통'과 '선택'을 고르는 화면 */
  function highCards() {
    var com = K.SUBJECTS.filter(function (s) { return s.school === "common" && s.count; }), ele = K.SUBJECTS.filter(function (s) { return s.school === "elective" && s.count; });
    var n = function (l) { return l.reduce(function (t, s) { return t + s.count; }, 0); };
    var card = function (href, name, meta) { return '<a class="subj c-high" href="' + href + '"><span class="spine"></span><span class="in"><h3>' + name + '</h3><span class="meta">' + meta + "</span></span></a>"; };
    return card("#/school/common", "공통", com.map(function (s) { return esc(s.name); }).join(" · ") + " · 주제 " + n(com)) +
      card("#/school/elective", "선택", "일반 · 진로 · 융합 " + ele.length + "과목 · 주제 " + n(ele)) +
      card("#/hp/1", "고1 학력평가", "2022~2026 · 6·9·10(11)월") +
      card("#/hp/2", "고2 학력평가", "2022~2026 · 3·6·9·10(11)월") +
      card("#/hp/3", "고3 학력평가", "2022~2026 · 3·4(5)·7·10월");
  }
  /* 중학교: 국어 영역별 카드(듣기·말하기 · 읽기 · 쓰기 · 문법 · 문학 · 매체) */
  function middleCards() {
    var s = K.subject("ms-korean"); if (!s) return "";
    return s.areas.map(function (a) {
      var dn = 0; a.standards.forEach(function (st) { var d = doneOf(st.code); if (d.b && d.a && d.e) dn++; });
      return '<a class="subj c-middle" href="#/subject/' + s.id + "/" + encodeURIComponent(a.code) + '"><span class="spine"></span><span class="in"><h3>' + esc(a.name) + '</h3><span class="meta">주제 ' + a.standards.length + "</span>" +
        (!T() ? '<div class="bar"><i style="width:' + Math.round(dn / Math.max(1, a.standards.length) * 100) + '%"></i></div>' : "") + "</span></a>";
    }).join("");
  }
  function viewHigh() {
    document.title = "고등학교 · 국어의 모든 것";
    h(shell("high", '<main class="wrap"><div class="crumbs"><a href="#/">홈</a><i>›</i>고등학교</div><h1 class="title">고등학교</h1><div class="grid g3">' + highCards() + "</div></main>"));
  }
  function viewSchool(id) {
    if (id === "high") return viewHigh();
    var sc = K.SCHOOLS.filter(function (x) { return x.id === id; })[0]; if (!sc) return notFound();
    document.title = sc.name + " · 국어의 모든 것";
    var groups = {}, order = [];
    K.SUBJECTS.filter(function (s) { return s.school === id; }).forEach(function (s) { if (!groups[s.kind]) { groups[s.kind] = []; order.push(s.kind); } groups[s.kind].push(s); });
    var high = id !== "middle";
    if (!high && V89) { h(shell(id, '<main class="wrap"><div class="crumbs"><a href="#/">홈</a><i>›</i>' + esc(sc.name) + '</div><h1 class="title">' + esc(sc.name) + '</h1><div class="grid g3">' + middleCards() + "</div></main>")); return; }
    var html = '<main class="wrap"><div class="crumbs"><a href="#/">홈</a><i>›</i>' + (high ? '<a href="#/school/high">고등학교</a><i>›</i>' + (id === "common" ? "공통" : "선택") : esc(sc.name)) + '</div><h1 class="title">' + (V89 && high ? (id === "common" ? "공통" : "선택") : esc(sc.name)) + "</h1>" + (V89 ? "" : '<p class="sub">' + esc(sc.note) + "</p>");
    order.forEach(function (g) { html += (order.length > 1 || !V89 ? '<h2 class="h2">' + esc(g) + "</h2>" : "") + '<div class="grid g3">' + groups[g].map(subjCard).join("") + "</div>"; });
    h(shell(id, html + "</main>"));
  }
  function viewSubject(id, ac) {
    var s = K.subject(id); if (!s) return notFound();
    document.title = s.name + " · 국어의 모든 것";
    var html = '<main class="wrap narrow"><div class="crumbs"><a href="#/">홈</a><i>›</i>' + '<a href="#/concept">개념</a><i>›</i>' + esc(s.name) + "</div>" +
      '<h1 class="title">' + esc(s.name) + "</h1>" + (V89 ? "" : '<p class="sub">' + esc(s.kind) + " · " + esc(s.grade) + " — " + esc(s.desc) + "</p>");
    if (!s.count) html += '<div class="empty">이 과목의 학습 자료를 준비하고 있습니다.</div>';
    /* 영역이 여럿이면 탭으로 하나씩 (긴 스크롤 대신) */
    var areas = s.areas;
    if (areas.length > 1) {
      var cur = areas.filter(function (a) { return a.code === ac; })[0] || areas[0];
      html += '<nav class="area-tabs">' + areas.map(function (a) { return '<a href="#/subject/' + s.id + "/" + encodeURIComponent(a.code) + '"' + (a === cur ? ' class="on"' : "") + ">" + esc(a.name) + " <small>" + a.standards.length + "</small></a>"; }).join("") + "</nav>";
      areas = [cur];
    }
    areas.forEach(function (a) {
      html += '<section class="area">' + (s.areas.length > 1 ? "" : '<div class="area-head"><h2>' + esc(a.name) + "</h2></div>") +
        (a.intro && !V89 ? '<p class="area-intro">' + rich(a.intro) + "</p>" : "") +
        '<ul class="topics">' + a.standards.map(function (st) {
          return '<li><a class="topic" href="' + link(st.code) + '"><span><div class="t">' + esc(st.title) + '</div><div class="kw">' + esc(kw(st)) + "</div>" +
            (T() ? '<div class="std"><b>' + esc(st.code) + "</b>" + esc(st.text) + "</div>" : "") + "</span>" + (T() ? "" : pips(st.code)) + "</a></li>";
        }).join("") + "</ul></section>";
    });
    h(shell(s.school, html + "</main>"));
  }

  /* ───────── v186: 개념 그림 (viz/*.svg, data/viz.js — tools/make_viz.py 가 만든다) ───────── */
  function vz(c) { return ((window.VIZ || {}).pics || {})[c]; }
  function vizFig(c, named) {
    var p = vz(c); if (!p) return "";
    return '<figure class="vz"><img src="viz/' + c + '.svg?v=186" width="480" height="' + p.h + '" alt="' + esc(p.t + " 그림. " + p.l) + '" loading="lazy"><figcaption>' + (named ? "<b>" + esc(p.t) + "</b> " : "") + esc(p.l) + "</figcaption></figure>";
  }
  function vizGrid(list) { list = (list || []).filter(vz); return list.length ? '<div class="vz-grid">' + list.map(function (c) { return vizFig(c, 1); }).join("") + "</div>" : ""; }
  function vizStd(code) { return ((window.VIZ || {}).std || {})[code] || []; }
  /* 중학교 주제: 단계 자료에 이미 있는 첫 그림을 개념 화면 맨 앞에 */
  function midPic(st) {
    var out = null;
    LV.some(function (l) { return (((st.levels || {})[l.key] || {}).blocks || []).some(function (b) { var m = b.kind === "svg" ? b : b.media && (b.media.type || b.media.kind) === "svg" ? b.media : null; if (m) out = m; return !!m; }); });
    return out ? '<div class="vz-mid">' + mediaHtml(out) + "</div>" : "";
  }

  /* ───────── v186: 네 공간 — 개념(#/concept) · 문제(#/practice) · 기초학력(#/basic) · 최소 성취수준(#/mas) ───────── */
  function door(href, name, sub) { return '<a class="door" href="' + href + '"><b>' + name + "</b>" + (sub ? "<span>" + sub + "</span>" : "") + "</a>"; }
  function doors() { return '<nav class="doors" aria-label="학습 공간">' + door("#/concept", "개념") + door("#/practice", "문제") + door("#/basic", "기초학력") + "</nav>"; }
  function spHead(name) { return '<div class="crumbs"><a href="#/">홈</a><i>›</i>' + name + '</div><h1 class="title">' + name + "</h1>"; }
  function viewConcept() {
    document.title = "개념 · 국어의 모든 것";
    var pick = function (sc) { return K.SUBJECTS.filter(function (s) { return s.school === sc && s.count; }).map(subjCard).join(""); };
    h(shell("concept", '<main class="wrap">' + spHead("개념") + '<h2 class="cu-h2 first">중학교</h2><div class="grid g4">' + middleCards() + '</div><h2 class="cu-h2">고등학교 공통</h2><div class="grid g4">' + pick("common") + '</div><h2 class="cu-h2">고등학교 선택</h2><div class="grid g4">' + pick("elective") + "</div></main>"));
  }
  function viewPractice(sid) {
    document.title = "문제 · 국어의 모든 것";
    var s = sid ? K.subject(sid) : null;
    if (s) {
      h(shell("practice", '<main class="wrap"><div class="crumbs"><a href="#/">홈</a><i>›</i><a href="#/practice">문제</a><i>›</i>' + esc(s.name) + '</div><h1 class="title">' + esc(s.name) + "</h1>" + s.areas.map(function (a) {
        return (s.areas.length > 1 ? '<h2 class="cu-h2">' + esc(a.name) + "</h2>" : "") + '<ul class="as-l">' + a.standards.map(function (st) {
          var d = doneOf(st.code);
          return '<li><span class="as-t">' + esc(st.title) + '</span><span class="as-c">' + LV.map(function (l) { return '<a class="btn sm line" href="' + link(st.code, l.key) + '">' + l.name + (!T() && d[l.s] ? " ✓" : "") + "</a>"; }).join("") + "</span></li>";
        }).join("") + "</ul>";
      }).join("") + "</main>"));
      return;
    }
    var n = function (x) { return x ? " <small>" + x + "</small>" : ""; }, fv = window.KFAV ? KFAV.count("hak sn") : 0;
    var card = function (href, t) { return '<a class="subj" href="' + href + '"><span class="in"><h3>' + t + "</h3></span></a>"; };
    h(shell("practice", '<main class="wrap">' + spHead("문제") + '<div class="grid g4">' + card("#/basic/today", "오늘의 5문항") + card("#/wrong", "오답 노트" + n(wrongKeys().length)) + card("#/set", "담은 문항" + n(BK.length)) + card("#/fav", "즐겨찾기" + n(fv)) + "</div>" +
      '<h2 class="cu-h2">학력평가</h2><div class="grid g4">' + [1, 2, 3].map(function (g) { return card("#/hp/" + g, "고" + g); }).join("") + "</div>" +
      '<h2 class="cu-h2">과목별</h2><div class="grid g4">' + K.SUBJECTS.filter(function (x) { return x.count; }).map(function (x) { return card("#/practice/" + x.id, (isMiddle(x) ? "중학교 " : "") + esc(x.name)); }).join("") + "</div></main>"));
  }

  /* ───────── v186: 과제에 담기 — 여러 공간의 자료를 골라 한 과제로(선생님) ─────────
     담은 자료 = [{ i: 열쇠, t: 이름 }] (이 기기, 아이디마다 따로). 열쇠:
       st|성취기준 주제 개념 · sw|성취기준|단계(그 단계의 문제) · hp|회차|선택 · bk(담은 문항)
       ar|영역|단계 · cu|단원(개념) · cuq|단원(문제) · c|개념(그림) · cq|개념 문제 · uq|책|소단원 · big|책|대단원
     내기를 누르면 자료마다 과제 문항으로 바꾸어(trItems) 공용 과제 틀 KMA.assign 으로 넘긴다. 개념 자료는 그림·설명을 보고 한 문장을 쓰는 문항이 된다 */
  var TR = null, TRU = "", TRC = {};
  function trKey() { return "kme.tray:" + ((window.KFAV && KFAV.user && KFAV.user()) || "_"); }
  function tray() {
    if (!TR || TRU !== trKey()) { TRU = trKey(); try { TR = JSON.parse(localStorage.getItem(TRU) || "[]"); } catch (e) { TR = []; } if (!Array.isArray(TR)) TR = []; TR = TR.filter(function (x) { return x && x.i && x.t; }); }
    return TR;
  }
  function trN() { var n = tray().length; return n ? "담음 " + n : ""; }   /* v211: 낸 과제 수로 읽히지 않게 */
  function trAt(id) { var L = tray(); for (var i = 0; i < L.length; i++) if (L[i].i === id) return i; return -1; }
  function trLab(l, on) { return !on ? l : l === "＋ 과제에 담기" ? "✓ 담음" : "✓ " + l.replace(/^＋ /, ""); }
  function trBtn(id, title, label) {
    if (!asgCan()) return "";
    var on = trAt(id) >= 0, l = label || "＋ 과제에 담기";
    return '<button type="button" class="btn sm line tr1' + (on ? " on" : "") + '" data-tr="' + esc(id) + '" data-tt="' + esc(title) + '" data-tl="' + esc(l) + '" aria-pressed="' + on + '">' + esc(trLab(l, on)) + "</button>";
  }
  function trSave() { try { localStorage.setItem(TRU, JSON.stringify(TR)); } catch (e) {} trPaint(); }
  function trPaint() {
    document.querySelectorAll("[data-tr]").forEach(function (b) { var on = trAt(b.dataset.tr) >= 0, l = b.dataset.tl; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); b.textContent = trLab(l, on); });
    document.querySelectorAll(".tr-n").forEach(function (n) { n.textContent = trN(); });
    if (document.getElementById("trBox")) trBox();
  }
  /* v188: 단원째 담기 — u1 소단원 · ub 대단원 전체 · cx 따라잡기 단원 · sx 주제 · arx 영역 전체. 끝 글자: a 개념과 문제, q 문제만, c 개념만.
     같은 단원을 다른 방식으로 담으면 바꿔 담고, 대단원을 담으면 그 안의 소단원은 뺀다 */
  var TRM = "a", TRMN = { a: "", q: " 문제", c: " 개념", r: " 다시 짚기" };
  function trAdd(id, t) {
    var m = /^((?:u1|ub|ua|cx|sx)\|.+\|)[aqcr]$/.exec(id), g = /^ub\|(\d)\|(\d+)\|/.exec(id), ga = /^ua\|(\d)\|(\d+)\|/.exec(id), inA = function (x) { var q = /^u1\|(\d)\|([^|]+)\|/.exec(x); if (!q || q[1] !== ga[1]) return false; var r = K.find(masCodes(+q[1], q[2])[0]); return !!r && r.area.code === ga[2]; };
    TR = tray().filter(function (x) { return !(x.i === id || (m && x.i.indexOf(m[1]) === 0) || (g && (x.i.indexOf("u1|" + g[1] + "|" + g[2] + "-") === 0 || (!/c$/.test(id) && x.i === "big|" + g[1] + "|" + g[2]))) || (ga && inA(x.i))); });
    TR.push({ i: id, t: t });
  }
  function trTitle() { var L = tray(); return L.length ? L[0].t + (L.length > 1 ? " 외 " + (L.length - 1) : "") : ""; }
  function trUnit(b, u, m) {   /* 소단원 하나: 개념은 한 장으로 모으고(쓰기 한 문항) 문제는 모두. r = 보충지도(다시 짚기 글 + 보충 문항) */
    var cs = masTC(b, u), U = masUnit(b, u), nt = masUT(b, u);
    if (m === "r") { var rm = masMats(b, u, "remedy"); return (rm.length ? [trNote("masr|" + b + "|" + u, nt + " 다시 짚기", rm.map(function (x) { return x.body; }).join("\n\n"), cs.map(function (c) { return c.c; }))] : []).concat(asgFromKeys(masRemOf(b, u))); }
    return (m === "q" || !cs.length ? [] : [trNote("masu|" + b + "|" + u, nt, cs.map(function (c) { return "**" + c.name + "**\n" + c.desc; }).join("\n\n"), cs.map(function (c) { return c.c; }))]).concat(m === "c" ? [] : asgFromKeys(masOwn(b, u)));
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-tr]"); if (!b) return;
    var i = trAt(b.dataset.tr); if (i >= 0) TR.splice(i, 1); else trAdd(b.dataset.tr, b.dataset.tt);
    trSave(); if (!document.getElementById("trBox")) toast(i >= 0 ? "과제에서 뺐습니다." : "과제에 담았습니다.");
  });
  function trNote(key, title, text, pics) {   /* 개념 자료 → 그림·설명을 보고 한 문장 쓰기 */
    return { k: ("hak:ws|" + key).slice(0, 90), a: "개념", title: title, topic: "", src: "", nc: 0, p: null, ans: 0,
      q: (pics || []).filter(vz).slice(0, 6).map(function (c) { return { s: "/middle-korean/viz/" + c + ".svg", w: 480, h: vz(c).h }; }),
      txt: { pk: "", pas: noStd(text).replace(/\*\*(.+?)\*\*/g, "$1").slice(0, 6900), ask: "‘" + title + "’에서 알게 된 것을 한 문장으로 써 보세요.", body: "", ch: [] } };
  }
  function trCu(u) {
    var t = u.know.slice(); u.cards.forEach(function (c) { t.push("\n" + c.t); if (c.lead) t.push(c.lead); (c.rows || []).forEach(function (r) { t.push("· " + r[0] + " : " + r[1] + (r[2] ? " (예: " + r[2] + ")" : "")); }); (c.list || []).forEach(function (x) { t.push("· " + x); }); (c.p || []).forEach(function (x) { t.push(x); }); });
    return trNote("cu|" + u.id, u.name, t.join("\n"), ((window.VIZ || {}).cu || {})[u.id]);
  }
  function trItems(id) {
    if (id !== "bk" && TRC[id]) return TRC[id];
    var p = id.split("|"), k = p[0], keys = function (l) { return asgFromKeys(l); }, hp = function (l) { return HP.load().then(function () { return HP.loadFor(l.filter(isHpKey)); }).then(function () { return keys(l); }); }, r;
    var run = k === "u1" ? masLoad().then(function () { return trUnit(+p[1], p[2], p[3]); }) :
      k === "ua" ? masLoad().then(function () { var A = masAreas(+p[1]).filter(function (x) { return x.code === p[2]; })[0]; return A ? trJoin(A.us.map(function (u) { return trUnit(+p[1], u.u, p[3]); })) : null; }).then(function (l) { if (!l) throw new Error("없는 영역"); return l; }) :
      k === "ub" ? masLoad().then(function () { var G = masBigs(+p[1]).filter(function (x) { return x.no === p[2]; })[0]; return trJoin(G.us.map(function (u) { return trUnit(+p[1], u.u, p[3]); }).concat(p[3] === "c" || p[3] === "r" ? [] : [keys(masItemsOf(p[1], p[2] + "-0"))])); }) :
      k === "cx" ? loadBasic().then(function () { var u = basicArea(p[1]); return (p[2] === "q" ? [] : [trCu(u)]).concat(p[2] === "c" ? [] : keys(u.sets["1"] || [])); }) :
      k === "sx" ? trAll((p[2] === "q" ? [] : ["st|" + p[1]]).concat(p[2] === "c" ? [] : LV.map(function (l) { return "sw|" + p[1] + "|" + l.key; }))) :
      k === "arx" ? trAll([1, 2, 3].map(function (l) { return "ar|" + p[1] + "|" + l; })) :
      k === "c" ? masLoad().then(function () { var c = MASX.C[p[1]]; return [trNote("mas|" + c.c, c.name, c.desc, [c.c])]; }) :
      k === "cq" ? masLoad().then(function () { return keys(MASX.C[p[1]].keys.filter(function (x) { return !masIsBig(x); })); }) :
      k === "uq" ? masLoad().then(function () { return keys(masOwn(p[1], p[2])); }) :
      k === "big" ? masLoad().then(function () { return keys(masItemsOf(p[1], p[2] + "-0")); }) :
      k === "cu" ? loadBasic().then(function () { return [trCu(basicArea(p[1]))]; }) :
      k === "cuq" ? loadBasic().then(function () { return keys(basicArea(p[1]).sets["1"] || []); }) :
      k === "ar" ? loadBasic().then(function () { var l = basicArea(p[1]).sets[p[2]] || []; return p[2] === "3" ? hp(l) : keys(l); }) :
      k === "st" ? Promise.resolve().then(function () { var st = K.find(p[1]).std; return [trNote(st.code + "|concept", st.title, (st.concepts || []).map(function (c) { return c.term + " : " + c.desc; }).join("\n"), vizStd(st.code))]; }) :
      k === "sw" ? Promise.resolve().then(function () { r = K.find(p[1]); return isMiddle(r.subject) ? null : Kichul.load(); }).then(function () { var on = {}; on[p[2]] = 1; return asgWorksheet(r, on, { kq: true }, {}, []); }) :
      k === "hp" ? HP.load().then(function () { return HP.loadText(p[1]); }).then(function () { return keys(hpKeys(HP.exam(p[1]), p[2])); }) :
      k === "bk" ? Promise.all([BK.some(isBasicKey) ? loadBasic() : 0, BK.some(isHpKey) ? hp(BK) : 0, BK.some(function (x) { return !isBasicKey(x) && !isHpKey(x); }) ? Kichul.load() : 0]).then(function () { return keys(BK); }) : Promise.resolve([]);
    run = run.catch(function (e) { console.error(id, e); delete TRC[id]; return null; });
    return (TRC[id] = run);
  }
  function trAll(ids) { return Promise.all(ids.map(trItems)).then(function (R) { if (R.some(function (l) { return !l; })) throw new Error("자료를 불러오지 못했습니다."); return trJoin(R); }); }
  function hpKeys(e, sel) {   /* 시험지의 문항(고3은 선택 과목 하나만) */
    var skip = sel === "화작" ? "언어와 매체" : sel === "언매" ? "화법과 작문" : null;
    return e.order.filter(function (k) { return !/~/.test(k.split("||")[2]) && !(skip && k.indexOf("||" + skip + "||") > 0); });
  }
  /* 자료마다 따로 바꾼 문항을 잇는다: 겹친 문항은 한 번만(지문을 싣고 있던 문항이 빠지면 다음 문항이 지문을 넘겨받는다) */
  function trJoin(lists) {
    var out = [], seen = {}, hasP = {};
    lists.forEach(function (l) {
      var give = {};
      (l || []).forEach(function (x0) {
        var x = {}, t = {}; Object.keys(x0).forEach(function (k) { x[k] = x0[k]; }); Object.keys(x0.txt || {}).forEach(function (k) { t[k] = x0.txt[k]; }); x.txt = t;
        if (t.pk && (t.pas || x.p) && seen[x.k]) give[t.pk] = x;
        if (seen[x.k]) return; seen[x.k] = 1;
        if (t.pk && !t.pas && !x.p && give[t.pk] && !hasP[t.pk]) { t.pas = give[t.pk].txt.pas; t.brs = give[t.pk].txt.brs; x.p = give[t.pk].p; }
        if (t.pk && (t.pas || x.p)) hasP[t.pk] = 1;
        out.push(x);
      });
    });
    return out;
  }
  var trSeq = 0, TROP = false;
  function trBox() {
    var box = document.getElementById("trBox"), L = tray(), my = ++trSeq; if (!box) return;
    box.classList.toggle("open", TROP);
    box.innerHTML = '<div class="tr-h"><b>담은 자료' + (L.length ? " " + L.length : "") + '</b><button type="button" class="btn sm line tr-op" aria-expanded="' + TROP + '">' + (TROP ? "접기" : "펼치기") + "</button>" + (L.length ? '<button type="button" class="btn sm text" data-trx="all">비우기</button>' : "") + "</div>" +
      (L.length ? '<ol class="tr-l">' + L.map(function (x, i) { return '<li><span class="tr-t">' + esc(x.t) + '</span><small data-trc="' + i + '"></small><button type="button" data-trx="up" data-i="' + i + '" aria-label="위로"' + (i ? "" : " disabled") + '>↑</button><button type="button" data-trx="dn" data-i="' + i + '" aria-label="아래로"' + (i < L.length - 1 ? "" : " disabled") + '>↓</button><button type="button" data-trx="rm" data-i="' + i + '" aria-label="빼기">✕</button></li>'; }).join("") + "</ol>" : '<p class="muted">왼쪽에서 자료를 고르세요.</p>') +
      '' + gdSendHtml() + '<button type="button" class="btn dark tr-go" id="trGo" disabled>과제로 내기</button><p class="small tr-m" id="trM" role="status"></p>';
    box.querySelector(".tr-op").onclick = function () { TROP = !TROP; trBox(); };
    box.querySelectorAll("[data-trx]").forEach(function (b) {
      b.onclick = function () { var i = Number(b.dataset.i), x = b.dataset.trx; if (x === "all") TR = []; else if (x === "rm") TR.splice(i, 1); else { var j = x === "up" ? i - 1 : i + 1, v = TR[i]; TR[i] = TR[j]; TR[j] = v; } trSave(); };
    });
    var m = document.getElementById("trM"), go = document.getElementById("trGo"); gdSendBind(go);
    if (!L.length) { m.textContent = "아직 담은 자료가 없어요. 왼쪽에서 ‘담기’를 누르면 여기 모이고, 그때 ‘과제로 내기’를 누를 수 있어요."; return; }   /* v196: 단추가 왜 안 눌리는지 알린다 */ m.textContent = "문항을 세는 중…";
    Promise.all(L.map(function (x) { return trItems(x.i); })).then(function (R) {
      if (my !== trSeq || !document.getElementById("trBox")) return;
      var bad = R.some(function (l) { return !l; }), all = trJoin(R);
      R.forEach(function (l, i) { var c = box.querySelector('[data-trc="' + i + '"]'); if (c) c.textContent = l ? l.length : "오류"; });
      go.disabled = bad || !all.length || all.length > ASG_MAX || go.dataset.no === "1";
      if (go.dataset.no === "1") return;
      m.textContent = bad ? "불러오지 못한 자료가 있습니다. 빼거나 새로 고쳐 주세요." : !all.length ? "담은 자료에 문항이 없습니다." : all.length > ASG_MAX ? "모두 " + all.length + "문항입니다. " + ASG_MAX + "문항까지 낼 수 있으니 자료를 줄여 주세요." : "모두 " + all.length + "문항";
      m.classList.toggle("over", bad || all.length > ASG_MAX);
      var th = document.getElementById("gdTh"); if (th && GDF.th == null && !gdTo() && all.length && window.KMA && KMA.themeAuto) { var ta = KMA.themeAuto(all, "", ""); if (th.tagName === "SELECT" && !Array.prototype.some.call(th.options, function (o) { return o.value === ta; })) th.insertAdjacentHTML("afterbegin", "<option>" + esc(ta) + "</option>"); th.value = ta; }   /* v193: 담은 자료로 테마를 정해 보인다(고쳐 쓸 수 있다) */
      go.onclick = function () { if (gdTo() || gdDirect()) return gdSend(all, go); asgGo(all, "담은 자료", { title: trTitle(), theme: gdTo() ? "최소 성취수준 보장지도" : "" }); };
    }).catch(function (e) { console.error(e); if (my === trSeq) { m.textContent = "담은 자료를 정리하지 못했습니다. 새로 고친 뒤 다시 해 주세요."; m.classList.add("over"); } });   /* v196 */
  }
  function viewAssign(tab, sub) {
    document.title = "과제 만들기 · 국어의 모든 것";
    if (!asgCan()) return h(shell("", '<main class="wrap"><div class="empty">선생님 아이디로 로그인하면 쓸 수 있습니다.</div></main>'));
    if (!tab) gdSet("");   /* 메뉴로 들어오면 보통 과제 — 지도 과제는 예방·보충지도 화면의 ‘과제 만들기’로 */
    var TB = [["concept", "개념"], ["practice", "문제"], ["basic", "기초학력"]];
    tab = TB.some(function (x) { return x[0] === tab; }) ? tab : "concept";
    var TBN = { concept: "개념 학습", practice: "학력평가", basic: "기초학력", mas: "최소 성취수준 보장지도" };
    var row = function (t, chips) { return '<li><span class="as-t">' + esc(t) + '</span><span class="as-c">' + chips + "</span></li>"; };
    var pills = function (list, on) { return '<nav class="area-tabs">' + list.map(function (x) { return '<a href="#/assign/' + tab + "/" + x[0] + '"' + (String(x[0]) === String(on) ? ' class="on"' : "") + ">" + esc(x[1]) + "</a>"; }).join("") + "</nav>"; };
    if (tab !== "mas" && TRM === "r") TRM = "a";
    var mode = function () { return '<div class="as-m" role="group" aria-label="담을 것">' + [["a", "개념과 문제"], ["q", "문제만"], ["c", "개념만"]].concat(tab === "mas" ? [["r", "보충(다시 짚기)"]] : []).map(function (x) { return '<button type="button" data-asm="' + x[0] + '" aria-pressed="' + (TRM === x[0]) + '">' + x[1] + "</button>"; }).join("") + "</div>"; };
    var one = function (id, t, label) { return trBtn(id + "|" + TRM, t + TRMN[TRM], label || "담기"); };
    var cnt = function (c, q) { var n = (TRM === "q" ? 0 : c) + (TRM === "c" ? 0 : q); return ' <small class="muted">' + n + "문항</small>"; };
    var bar = function (x) { return '<div class="as-b">' + x + mode() + "</div>"; };
    var paint = function (inner) {
      if (!/^#\/assign/.test(location.hash)) return;
      var old = document.getElementById("asPick");
      if (old && old.dataset.tab === tab) { old.innerHTML = inner; document.querySelectorAll(".sp-tabs [data-as]").forEach(function (a) { a.classList.toggle("on", a.dataset.as === tab); }); }
      else {
        /* v193: 자료는 첫 화면 '과제 › 새 과제 만들기'에서 고르고 온다 — 여기서는 그 자료만 보인다(다른 자료는 '다른 자료 고르기') */
        /* v200: 과제 만들기는 사이트 머리(불휘 기픈 남ᄀᆞᆫ)·바닥글·떠 있는 단추 없이, 선생님 화면처럼 깔끔한 전용 화면으로 */
        var AT = [["concept", "개념 학습"], ["practice", "학력평가"], ["basic", "기초학력"]].concat(tab === "mas" ? [["mas", "보장지도"]] : []);
        document.body.classList.add("asg-mode");
        h('<header class="asg-top"><div class="asg-in"><a class="asg-back" href="/suneung-korean/teacher.html#asg">← 과제 목록</a><b class="asg-ttl">과제 만들기</b>' +
          '<nav class="asg-tabs" aria-label="자료">' + AT.map(function (x) { return '<a href="#/assign/' + x[0] + '"' + (x[0] === tab ? ' class="on" aria-current="page"' : "") + ">" + x[1] + "</a>"; }).join("") + '</nav><a class="asg-oth" href="/suneung-korean/teacher.html#new">다른 자료(수능·논술 등)</a></div></header>' +
          '<main class="wrap asg-main"><div class="as2"><div><div id="asPick" data-tab="' + tab + '">' + inner + '</div></div><aside id="trBox" aria-label="담은 자료"></aside></div></main>');
      }
      document.querySelectorAll("[data-asm]").forEach(function (b) { b.onclick = function () { TRM = b.dataset.asm; viewAssign(tab, sub); }; });
      trPaint();
    };
    var fail = function (e) { paint('<div class="empty">' + esc(e.message || "불러오지 못했습니다.") + "</div>"); };
    if (tab === "concept") {
      var S = K.SUBJECTS.filter(function (s) { return s.count; }), s = K.subject(sub) || K.subject("hs-common1") || S[0];
      /* v200: 과목 단추 12개 대신 고르는 칸 하나 */
      var sel = '<label class="as-subj">과목 <select data-subj>' + S.map(function (x) { return '<option value="' + esc(x.id) + '"' + (x.id === s.id ? " selected" : "") + ">" + esc(x.name) + "</option>"; }).join("") + "</select></label>";
      var r0 = paint(bar(sel) + s.areas.map(function (a) {
        return (s.areas.length > 1 ? "<h3>" + esc(a.name) + "</h3>" : "") + '<ul class="as-l">' + a.standards.map(function (st) {
          return row(st.title, one("sx|" + st.code, st.title));
        }).join("") + "</ul>";
      }).join(""));
      var sj = document.querySelector("[data-subj]"); if (sj) sj.onchange = function () { location.hash = "#/assign/concept/" + sj.value; };
      return r0;
    }
    if (tab === "practice") {
      var g = Number(sub) || 1;
      return HP.load().then(function () {
        var L = HP.exams(g).filter(function (e) { return !(g === 1 && e.m === 3); }).sort(function (a, b) { return b.y - a.y || b.m - a.m; });
        paint((BK.length ? '<ul class="as-l">' + row("담은 문항 " + BK.length + "개", trBtn("bk", "담은 문항", "담기") + '<a class="btn sm text" href="#/set">보기</a>') + "</ul>" : "") + pills([[1, "고1 학력평가"], [2, "고2 학력평가"], [3, "고3 학력평가"]], g) + '<ul class="as-l">' +
          L.map(function (e) { var n = e.y + "년 " + e.m + "월"; return row(n, g === 3 ? trBtn("hp|" + e.id + "|화작", n + " 고3(화작)", "화작") + trBtn("hp|" + e.id + "|언매", n + " 고3(언매)", "언매") : trBtn("hp|" + e.id + "|", n + " 고" + g, "시험지")); }).join("") + "</ul>");
      }).catch(fail);
    }
    if (tab === "basic") return loadBasic().then(function () {
      var B = window.BASIC, gs = [["area", "영역별"]].concat(CU_GS.filter(function (x) { return cuGrp(x[1]).length; }).map(function (x) { return [x[0], x[2]]; })), on = gs.some(function (x) { return x[0] === sub; }) ? sub : "area";
      var cg = CU_GS.filter(function (x) { return x[0] === on; })[0];
      paint((cg ? bar(pills(gs, on)) : pills(gs, on)) + '<ul class="as-l">' + (cg ? cuGrp(cg[1]).map(function (u) { return '<li><span class="as-t">' + esc(cuNo(u) + "  " + u.name) + cnt(1, (u.sets["1"] || []).length) + '</span><span class="as-c">' + one("cx|" + u.id, cuNo(u) + " " + u.name) + "</span></li>"; }) :
        B.areas.map(function (a) { return row(a.name, [1, 2, 3].map(function (l) { return trBtn("ar|" + a.id + "|" + l, a.name + " " + l + "단계", l + "단계"); }).join("") + trBtn("arx|" + a.id, a.name + " 전체", "전체")); })).join("") + "</ul>");
    }).catch(fail);
    return masLoad().then(function () {
      var b = Number(sub) === 2 ? 2 : 1;
      /* v196: 영역 → 성취기준(교과서 단원명 대신). 영역째 담기 ua|책|영역 */
      paint(bar(pills([[1, "공통국어1"], [2, "공통국어2"]], b)) + '<p class="muted small">성취기준별로 묶었습니다. 다른 교과서로 가르쳐도 같은 성취기준을 고르면 됩니다.</p>' + masAreas(b).map(function (A) {
        return '<div class="sp-h"><h3>' + esc(A.name) + '</h3><span class="sp"></span>' + one("ua|" + b + "|" + A.code, "공통국어" + b + " " + A.name + " 영역", "영역 전체 담기") + '</div><ul class="as-l">' + A.us.map(function (u) {
          return '<li><span class="as-t"><small class="muted">' + esc(masUN(b, u.u)) + "</small> " + esc(masUL(b, u.u)) + (TRM === "r" ? ' <small class="muted">' + ((masMats(b, u.u, "remedy").length ? 1 : 0) + masRemOf(b, u.u).length) + "문항</small>" : cnt(masTC(b, u.u).length ? 1 : 0, masOwn(b, u.u).length)) + '</span><span class="as-c">' + one("u1|" + b + "|" + u.u, masUT(b, u.u)) + "</span></li>";
        }).join("") + "</ul>";
      }).join("") + (TRM === "c" || TRM === "r" ? "" : '<div class="sp-h"><h3>종합 점검</h3></div><ul class="as-l">' + masBigs(b).map(function (G) {
        var cs = masBigCodes(b, G).map(masSC).join("·");
        return '<li><span class="as-t">종합 점검 ' + esc(G.no) + ' <small class="muted">' + esc(cs) + " · " + masItemsOf(b, G.no + "-0").length + '문항</small></span><span class="as-c">' + trBtn("big|" + b + "|" + G.no, "공통국어" + b + " 종합 점검 " + cs, "담기") + "</span></li>";
      }).join("") + "</ul>"));
    }).catch(fail);
  }

  /* ───────── 학습 화면 ───────── */
  function viewLearn(code, tab) {
    var r = K.find(code); if (!r) return notFound();
    var st = r.std, s = r.subject, mid = isMiddle(s), d = doneOf(code), t = T();
    tab = tab || "concept";
    document.title = st.title + " · 국어의 모든 것";
    { progress.recent = [code].concat((progress.recent || []).filter(function (c) { return c !== code; })).slice(0, 8); saveProgress(); }
    var order = K.order(), i = order.indexOf(code);
    var prev = i > 0 && K.find(order[i - 1]).subject === s ? K.find(order[i - 1]) : null;
    var next = i < order.length - 1 && K.find(order[i + 1]).subject === s ? K.find(order[i + 1]) : null;
    var asg = [];

    var html = '<main class="wrap narrow"><div class="crumbs"><a href="#/">홈</a><i>›</i><a href="#/concept">개념</a><i>›</i><a href="#/subject/' + s.id + "/" + encodeURIComponent(r.area.code) + '">' + esc(s.name) + (s.areas.length > 1 ? " " + esc(r.area.name) : "") + "</a></div>";
    if (asg.length) html += '<div class="assign-banner">과제 <b>' + asg.map(function (x) { return '<a href="#/assignment/' + x.a.id + '">' + esc(x.a.title) + "</a>"; }).join(", ") + "</b>에 포함된 주제입니다. 단계 학습을 마치면 '완료'를 눌러 주세요.</div>";
    html += '<header class="lesson-head">' + (V89 ? "" : '<div class="area-tag">' + esc(s.name) + " · " + esc(r.area.name) + "</div>") + "<h1>" + esc(st.title) + "</h1>" +
      (V89 ? "" : '<div class="kw-list">' + (st.keywords || []).map(function (k) { return "<span>" + esc(k) + "</span>"; }).join("") + "</div>") + (V89 && !t ? "" : elemHtml(st));
    if (t) html += '<div class="std-box"><span class="lb">성취기준</span><b>' + esc(st.code) + "</b> " + esc(st.text) +
      (st.verified === false ? '<div class="warn">※ 공식 문서와 문장 대조가 필요합니다.</div>' : "") +
      '<details class="kq-src-box"><summary>교과서 단원 · 2015 개정</summary>' + tbHtml(st.code) + '<div class="small tb-units" id="old-std"></div></details>' +
      (mid ? "" : '<details class="kq-src-box"><summary>기출 연결 근거</summary><div id="kq-src" class="small">불러오는 중…</div></details>') + "</div>" +
      '<div class="no-print" style="display:flex;gap:6px;flex-wrap:wrap;margin-top:12px"><button class="btn sm dark" data-act="live-open">이 화면으로 수업 열기</button>' +
      '<a class="btn sm line" href="#/print/' + encodeURIComponent(code) + '">학습지 미리보기·인쇄</a><a class="btn sm line" href="#/res-new/' + encodeURIComponent(code) + '">활동 만들기</a><button class="btn sm line" data-act="reveal">답 모두 펼치기</button></div>';
    if (asgCan()) html += '<div class="asg-bar">' + trBtn("st|" + code, st.title + " 개념", "＋ 개념 담기") + LV.map(function (l) { return trBtn("sw|" + code + "|" + l.key, st.title + " " + l.name, "＋ " + l.name + " 담기"); }).join("") + "</div>";
    html += "</header>";

    html += '<nav class="steps"><button class="step' + (tab === "concept" ? " on" : "") + '" data-tab="concept">개념</button>' +
      LV.map(function (l) { return '<button class="step ' + l.sc + (tab === l.key ? " on" : "") + '" data-tab="' + l.key + '">' + l.name + (d[l.s] && !t ? '<span class="ck">✓</span>' : "") + "</button>"; }).join("") + "</nav>";

    /* 개념 */
    html += '<section class="pane" data-pane="concept"' + (tab === "concept" ? "" : ' hidden') + ">" +
      (vizStd(code).length ? vizGrid(vizStd(code)) : mid ? midPic(st) : "") +
      '<div class="panseo board"><div class="lb">오늘의 판서</div><h2>' + esc(st.title) + "</h2>" +
      ((st.concepts || []).length ? "<dl>" + st.concepts.map(function (c) { return "<dt>" + esc(c.term) + "</dt><dd>" + rich(c.desc) + srcMark(st, c.src) + "</dd>"; }).join("") + "</dl>" : "") + "</div>" +
      ((st.explain || []).length ? '<details class="more"><summary>자세히 읽기</summary><div class="prose">' + st.explain.map(function (p) { return "<p>" + rich(p) + "</p>"; }).join("") + "</div></details>" : "") +
      sourcesHtml(st) + '<div id="tb-works"></div><div id="basic-help" class="no-print"></div>' +
      '<div class="done-row"><span></span><button class="btn dark" data-tab="basic">기본 단계로 →</button></div></section>';

    LV.forEach(function (l, li) {
      var lv = (st.levels || {})[l.key] || {};
      html += '<section class="pane" data-pane="' + l.key + '"' + (tab === l.key ? "" : " hidden") + ">" +
        '<div class="goal ' + l.gc + '">' + (V89 ? "" : '<div class="lb">' + l.name + " — " + (mid ? l.ms : l.hs) + "</div>") + "<h3>" + esc(lv.goal || "") + "</h3>" +
        ((!V89 || t) && (lv.points || []).length ? "<ul>" + lv.points.map(function (p) { return "<li>" + rich(p) + "</li>"; }).join("") + "</ul>" : "") + "</div>";
      html += mid ? renderBlocks(lv, code, l) : renderHigh(lv, code, l);
      html += '<div class="done-row">' + (t ? "<span></span>" : '<button class="btn' + (d[l.s] ? " line" : " dark") + '" data-done="' + l.s + '">' + (d[l.s] ? "✓ 완료함 (취소)" : l.name + " 단계 완료") + "</button>") +
        (li < 2 ? '<button class="btn text" data-tab="' + LV[li + 1].key + '">' + LV[li + 1].name + " 단계로 →</button>" : "<span></span>") + "</div></section>";
    });

    if (t && st.teacherNote) html += '<div class="tnote"><h4>지도 유의점</h4>' + rich(st.teacherNote) + "</div>";
    /* v210: 고등 주제 → 2단계 '문항 모음'의 같은 주제 */
    if (!mid) html += '<p class="no-print"><a class="btn line" href="/seonsul-korean/#/b/' + encodeURIComponent(code.replace(/[\[\]]/g, "")) + '">이 주제 서·논술형 문항 써 보기 →</a></p>';
    html += '<section id="res-box" class="no-print"></section>';
    html += '<nav class="pager">' + (prev ? '<a class="btn line" href="' + link(prev.std.code) + '"><span><small>이전</small>← ' + esc(prev.std.title) + "</span></a>" : "<span></span>") +
      (next ? '<a class="btn line" href="' + link(next.std.code) + '"><span><small>다음</small>' + esc(next.std.title) + " →</span></a>" : "<span></span>") + "</nav></main>";
    h(shell(s.school, html));
    bindLearn(r, tab);
    fillResources(code);
    fillTbWorks(code);
    /* v179: 이 성취기준과 이어진 공통국어 따라잡기 단원이 있으면 '기초가 부족하면' 안내 */
    if (/공국/.test(code)) loadBasic().then(function () {
      var box = document.getElementById("basic-help"), us = (window.BASIC.units || []).filter(function (u) { return (u.stds || []).indexOf(code) >= 0; });
      if (!box || !us.length) return;
      box.innerHTML = '<div class="cu-rel"><b>더 쉽게 배우기</b><div class="cu-go">' + cuLinks(us) + "</div></div>";
    }).catch(function () {});
  }

  /* v205: 교과서 제재·학습활동(data/tbworks.js, window.TBWORKS) — 개념 칸 아래 '교과서로 배우기'.
     교과서에 실린 제재(제목·지은이·갈래·쪽)와 학습활동 물음(짧게)만 싣는다. 본문은 싣지 않는다(저작권). 자료가 없으면 아무것도 보이지 않는다. */
  var tbwP = null;
  function loadTbWorks() {
    if (!tbwP) tbwP = new Promise(function (res) { if (window.TBWORKS) return res(); var x = document.createElement("script"); x.src = "data/tbworks.js?v=205"; x.onload = res; x.onerror = res; document.body.appendChild(x); });
    return tbwP;
  }
  function fillTbWorks(code) {
    loadTbWorks().then(function () {
      var box = document.getElementById("tb-works"), W = window.TBWORKS || {}, rows = [];
      if (!box) return;
      (window.TEXTBOOKS || []).forEach(function (b) {
        b.units.forEach(function (u) { var w = W[b.id + "|" + u.u]; if (w && u.std.indexOf(code) >= 0 && ((w.works || []).length || (w.acts || []).length)) rows.push({ b: b, u: u, w: w }); });
      });
      if (!rows.length) return;
      var t = T();
      box.innerHTML = '<details class="tbw" open><summary>교과서로 배우기 <span class="muted small">' + rows.length + "개 단원</span></summary>" +
        '<p class="muted small">이 성취기준을 다루는 교과서 단원의 제재와 학습활동입니다. 학습활동은 교과서 물음을 짧게 줄인 요지이고, 본문은 각자의 교과서에서 읽어 주세요.</p>' +
        rows.map(function (r, ri) {
          var w = r.w;
          return '<details class="tbw-u"' + (ri === 0 || rows.length < 3 ? " open" : "") + '><summary class="tbw-h"><b>' + esc(r.b.pub) + " 「" + esc(r.b.name) + "」</b> " + esc(r.u.u) + " " + esc(r.u.t) + (r.u.p ? ' <span class="muted">p.' + r.u.p + "</span>" : "") + ' <span class="muted small">제재 ' + (w.works || []).length + "</span></summary>" +
            (w.goal ? '<div class="tbw-goal small"><span class="lb">학습 목표</span> ' + esc(w.goal) + "</div>" : "") +
            ((w.works || []).length ? '<div class="tbw-sec"><span class="lb">제재</span><ul>' + w.works.map(function (x) {
              return "<li>「" + esc(x.t) + "」" + (x.a ? " " + esc(x.a) : "") + (x.g ? ' <span class="tbw-g">' + esc(x.g) + "</span>" : "") + (x.p ? ' <span class="muted small">p.' + x.p + "</span>" : "") + "</li>"; }).join("") + "</ul></div>" : "") +
            ((w.acts || []).length ? '<div class="tbw-sec"><span class="lb">학습활동 <span class="muted">(요지)</span></span>' + tbwActs(w.acts) + "</div>" : "") +
            (t && w.src ? '<div class="muted small">근거: ' + esc(w.src) + "</div>" : "") + "</details>";
        }).join("") + "</details>";
    });
  }
  /* 학습활동: 작품별 묶음(w)이 있으면 작품 이름 아래로, '이해 1'처럼 번호가 숫자가 아니면 번호를 그대로 앞에 */
  function tbwActs(acts) {
    var groups = [];
    acts.forEach(function (x) { var g = groups[groups.length - 1]; if (!g || g.w !== (x.w || "")) groups.push(g = { w: x.w || "", a: [] }); g.a.push(x); });
    return groups.map(function (g) {
      return (g.w ? '<div class="tbw-w">「' + esc(g.w) + "」</div>" : "") + '<ul class="tbw-acts">' + g.a.map(function (x) {
        return '<li><span class="tbw-n">' + esc(String(x.n)) + "</span>" + esc(x.q) + "</li>"; }).join("") + "</ul>";
    }).join("");
  }
  /* 교과서 단원(data/textbooks.js) */
  function tbHtml(code) {
    var out = [];
    (window.TEXTBOOKS || []).forEach(function (b) {
      b.units.forEach(function (u) { if (u.std.indexOf(code) >= 0) out.push(esc(b.pub) + " 「" + esc(b.name) + "」" + (b.author ? "(" + esc(b.author) + ") " : " ") + esc(u.u) + " " + esc(u.t) + (u.p ? " <span class=\"muted\">p." + u.p + "</span>" : "")); });
    });
    return out.length ? '<div class="small tb-units"><span class="lb">교과서</span> ' + out.join("<br>") + "</div>" : "";
  }
  /* 근거 자료 표시 */
  function srcMark(st, i) {
    var s = (st.sources || [])[i];
    if (!s) return "";
    /* 교과서·학술서처럼 주소가 없는 근거는 링크 없이 번호만 */
    return s.u ? ' <a class="src-mark" href="' + esc(s.u) + '" target="_blank" rel="noopener" title="' + esc(s.t) + '">[' + (i + 1) + "]</a>" : ' <span class="src-mark" title="' + esc(s.t) + '">[' + (i + 1) + "]</span>";
  }
  function forSrc(s) { return T() ? s : noStd(String(s || "").replace(/^(2022 개정 국어과 교육과정(?:\([^)]*\))?).*$/, "$1")); }   /* 학생에게는 문서 이름까지만 */
  function sourcesHtml(st) {
    var S = st.sources || [];
    if (!S.length) return T() ? '<div class="sources warn-src">이 주제의 개념 설명은 아직 공식 자료와 대조 중입니다.</div>' : "";
    return '<details class="sources"><summary>근거 자료 <span class="muted small">' + S.length + "</span></summary><ol>" +
      S.map(function (s) { return "<li>" + (s.u ? '<a href="' + esc(s.u) + '" target="_blank" rel="noopener">' + esc(forSrc(s.t)) + "</a>" : esc(forSrc(s.t))) + (s.k ?' <span class="muted small">' + esc(forSrc(s.k)) + "</span>" : "") + "</li>"; }).join("") + "</ol>" + (st.checked ? '<p class="muted small">' + esc(st.checked) + " 대조</p>" : "") + "</details>";
  }

  /* 중학교: 사례·그림·영상 블록 */
  function ytId(u) { var m = /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})/.exec(u || ""); return m ? m[1] : null; }
  function cleanSvg(s) { return String(s || "").replace(/<script[\s\S]*?<\/script>/gi, "").replace(/\son\w+\s*=\s*("[^"]*"|'[^']*')/gi, ""); }
  function mediaHtml(m) {
    if (!m) return "";
    var type = m.type || m.kind, cap = m.caption || m.note || "", src = m.source ? " — " + m.source : "", lic = m.license ? " (" + m.license + ")" : "";
    if (type === "video") {
      var id = ytId(m.url);
      return '<div class="media">' + (id ? '<div class="vid"><iframe src="https://www.youtube-nocookie.com/embed/' + id + '" title="' + esc(m.title || "영상") + '" loading="lazy" allow="encrypted-media; picture-in-picture" allowfullscreen></iframe></div>' : "") +
        '<div class="cap">' + (m.title ? "<b>" + esc(m.title) + "</b>" : "") + esc(src) + (cap ? "<br>" + rich(cap) : "") + ' <a href="' + esc(m.url) + '" target="_blank" rel="noopener">영상 열기 ↗</a></div></div>';
    }
    if (type === "image") return '<figure class="media" style="margin:0 0 10px"><img src="' + esc(m.src || m.url) + '" alt="' + esc(m.title || cap) + '" loading="lazy"><figcaption class="cap">' + rich(cap || m.title || "") + esc(src) + esc(lic) + "</figcaption></figure>";
    if (type === "svg") return '<figure class="media" style="margin:0 0 10px"><div class="svg">' + cleanSvg(m.svg) + "</div>" + (cap ? '<figcaption class="cap">' + rich(cap) + "</figcaption>" : "") + "</figure>";
    return "";
  }
  function renderBlocks(lv, code, l) {
    var blocks = lv.blocks;
    if (!blocks) { /* 이전 형식 자료: 문제는 빼고 과제만 */
      blocks = (lv.items || []).filter(function (it) { return it.kind === "task"; }).map(function (it) { return { kind: "activity", title: it.q, text: it.passage, steps: it.guide, output: "", sample: it.sample }; });
      if (!blocks.length) return '<div class="empty">이 단계의 사례 자료를 준비하고 있습니다.</div>';
    }
    var KN = { case: ["case", "사례"], video: ["video", "영상"], image: ["img", "그림"], svg: ["img", "그림"], note: ["note", "정리"], activity: ["act", "활동"] };
    return blocks.map(function (b, bi) {
      var key = code + "|" + l.key + "|" + bi, kn = KN[b.kind] || ["", "자료"];
      var out = '<div class="blk"><div class="blk-h"><span class="k ' + kn[0] + '">' + kn[1] + "</span>" + esc(b.title || "") + "</div>";
      if (b.kind === "video" || b.kind === "image" || b.kind === "svg") out += mediaHtml(b);
      if (b.media) out += mediaHtml(b.media);
      if (b.text) out += b.kind === "note" ? '<div class="prose"><p>' + rich(b.text) + "</p></div>" : '<div class="scene">' + rich(b.text) + "</div>";
      if (b.think && b.think.length) out += '<div class="think"><div class="lb">생각 열기</div><ol>' + b.think.map(function (q) { return "<li>" + rich(q) + "</li>"; }).join("") + "</ol>" +
        '<textarea class="input" data-draft="' + esc(key) + '" placeholder="떠오르는 생각을 자유롭게 적어 보세요."></textarea></div>';
      if (b.kind === "activity") {
        if (b.steps && b.steps.length) out += '<ol class="act-steps">' + b.steps.map(function (x) { return "<li>" + rich(x) + "</li>"; }).join("") + "</ol>";
        if (b.output) out += '<div class="act-meta">결과물: ' + rich(b.output) + "</div>";
        if (b.tip) out += '<div class="act-meta">도움말: ' + rich(b.tip) + "</div>";
        out += '<textarea class="input" style="margin-top:8px" data-draft="' + esc(key) + '" placeholder="활동 결과를 정리해 보세요."></textarea>';
        if (b.sample) out += '<div class="answer hidden"><b>참고 예시</b> <span class="muted small">(정답이 아니라 한 가지 예입니다)</span><br>' + rich(b.sample) + '</div><button class="btn sm line" style="margin-top:8px" data-reveal>참고 예시 보기</button>';
      }
      return out + "</div>";
    }).join("") + hpList(l, "고1 3월 학력평가");
  }
  /* 학력평가 문항 목록(심화·발전) — js/hakpyeong.js 자료로 채운다 */
  function hpList(l, sub) {
    if (l.key === "basic") return "";
    return '<h3 class="hp-h">' + (l.key === "advanced" ? "학력평가로 적용하기" : "학력평가 도전 문항") + ' <small class="muted">' + esc(sub) + "</small></h3>" +
      '<div class="kq-list hp" data-level="' + l.key + '"><div class="kq-empty">학력평가 문항을 불러오는 중…</div></div>';
  }

  /* v203: 2025~ 고1·고2 학력평가 — 2022 개정 성취기준에 연결한 문항(심화 2점 · 발전 3점) */
  function hp22List(l) {
    if (l.key === "basic") return "";
    return '<h3 class="hp-h hp22-h">' + (l.key === "advanced" ? "학력평가로 심화하기" : "학력평가로 발전하기") + ' <small class="muted">2025~2026 고1·고2 · 이 성취기준에 연결</small></h3>' +
      '<div class="kq-list hp hp22" data-level="' + l.key + '"><div class="kq-empty">학력평가 문항을 불러오는 중…</div></div>';
  }
  /* 고등학교: 기출 + 탐구 과제 */
  function renderHigh(lv, code, l) {
    var out = "";
    if (l.key === "extension") {
      var tasks = (lv.items || []).filter(function (it) { return it.kind === "task"; });
      if (tasks.length) out += '<h3 style="font-size:18px;margin:0 0 10px">탐구 과제</h3>' + tasks.map(function (it, k) {
        var key = code + "|extension|" + k;
        return '<div class="task">' + (it.passage ? '<div class="passage">' + rich(it.passage) + "</div>" : "") + '<div class="q">' + (k + 1) + ". " + rich(it.q) + "</div>" +
          (it.guide && it.guide.length ? '<div class="small"><b>평가 기준</b></div><ul class="guide">' + it.guide.map(function (g) { return "<li>" + rich(g) + "</li>"; }).join("") + "</ul>" : "") +
          '<textarea class="input" data-draft="' + esc(key) + '" placeholder="과제 수행 내용을 정리해 보세요."></textarea>' +
          (it.sample ? '<button class="btn sm line" style="margin-top:8px" data-reveal>참고 예시 답안 보기</button><div class="answer hidden"><b>참고 예시 답안</b> <span class="muted small">(정답이 아니라 한 가지 예입니다)</span><br>' + rich(it.sample) + "</div>" : "") + "</div>";
      }).join("");
    }
    out += '<h3 style="font-size:18px;margin:18px 0 10px">' + (l.key === "basic" ? "기출로 확인하기" : l.key === "advanced" ? "기출로 적용하기" : "도전 기출") + ' <small class="muted" style="font-weight:400;font-size:14px">평가원 수능·모의평가</small></h3>' +
      '<div class="kq-list" data-level="' + l.key + '"><div class="kq-empty">기출 문항을 불러오는 중…</div></div>' + hp22List(l) + hpList(l, "전국연합학력평가");
    return out;
  }
  function kqSummary(it) {
    var s = progress.solved[it.key], ex = it.hp ? it.exam.replace("학력평가", "학평") + (it.area === "화법과 작문" ? "(화작)" : it.area === "언어와 매체" ? "(언매)" : "") : it.exam.replace("학년도 ", " ").replace("대학수학능력시험", "수능").replace("모의평가", "모평");
    return '<details class="kq" data-key="' + esc(it.key) + '"><summary><span class="src">' + esc(ex) + " " + it.no + "번</span>" +
      '<span class="st">' + esc(plain(it.stem).replace(/^\d+\.\s*/, "")) + '</span><span class="res' + (s ? (s.ok ? " o" : " x") : "") + '">' + (s ? (s.ok ? "맞힘" : "틀림") : "") + "</span></summary><div class=\"kq-body\"></div></details>";
  }
  function figImgs(f, alt, eager, w) { return String(f).split(" ").map(function (x) { return '<img class="fig" src="' + esc(window.Kichul && Kichul.figBase ? Kichul.figBase() : "data/kichul/") + esc(x) + '" alt="' + esc(alt) + '"' + (eager ? "" : ' loading="lazy"') + (w ? ' style="width:' + (w / 872 * 100).toFixed(1) + 'mm"' : "") + ">"; }).join(""); }
  /* v164: 선지가 상자(<보기>·제시 자료·선택지 그림) 안에 ①~⑤로 들어 있는 문항은 선지를 따로 되풀이하지 않는다(번호만 고름, 인쇄에서는 뺌).
     INBOX_FIG: '보기' 그림이 선지까지 담고 있는 평가원 문항의 그림 이름(원본 그림을 하나씩 보고 정함), INBOX_HP: 같은 경우의 학력평가 문항 */
  var INBOX_FIG = " i008 i009 i030 i037 i046 i052 i065 i073 i078 i079 i084 i092 i100 i114 i116 i117 i132 i160 i203 i204 i206 i208 i222 i223 i227 i229 i231 i233 i241 m07 e07 ";
  var INBOX_HP = { "2022-06-고1||국어||34": 1, "2023-06-고1||국어||24": 1, "2023-06-고2||국어||12": 1, "2023-06-고2||국어||21": 1, "2025-06-고2||국어||15": 1, "2025-10-고2||국어||13": 1, "2026-06-고2||국어||7": 1 };
  function chInBox(it) {
    if (!it || it.basic) return false;
    var ch = (it.choices || []).map(function (c) { return plain(c).replace(/\s+/g, ""); }), full = ch.filter(Boolean).length;
    if (!full) return true;                                   /* 선지 글이 아예 없음(그림·상자 안에만 있음) */
    if (it.hp) { if (it.choiceCrops && full < 5) return true; if (INBOX_HP[it.key]) return true; if (it.bogiCrops) return false; }
    else if (it.fig) { if (it.fig.m === "ch") return true; return INBOX_FIG.indexOf(" " + String(it.fig.f).replace(/^.*\//, "").replace(/\.\w+$/, "") + " ") >= 0; }
    var b = plain(it.bogi), nb = b.replace(/[\s·…‥.]/g, "");
    for (var n = 1; n <= 5; n++) if (b.indexOf(CIRC[n]) < 0) return false;
    var inc = ch.filter(function (c) { c = c.replace(/[·…‥.]/g, ""); return c.length >= 2 && nb.indexOf(c) >= 0; }).length, lead = {};
    (b.match(/[…·.‥]{2,}\s*[①-⑤]/g) || []).forEach(function (m) { lead[m.slice(-1)] = 1; });
    return inc >= 4 || Object.keys(lead).length === 5;
  }
  function numChoices() { var o = '<ul class="choices hp-ch">'; for (var n = 1; n <= 5; n++) o += '<li><button type="button" data-n="' + n + '" aria-label="' + n + '번"><span class="cn">' + CIRC[n] + "</span></button></li>"; return o + "</ul>"; }
  /* 원본 쪽 그림에서 한 부분만 보이기(문항 모양 그대로) */
  function cropHtml(list, alt) {
    return (list || []).map(function (c) {
      var w = c.x1 - c.x0, hh = c.y1 - c.y0, px = Math.round(w / c.W * 1400);
      return '<div class="hp-crop" style="max-width:' + px + 'px"><div class="hp-in" style="padding-top:' + (hh / w * 100).toFixed(3) + '%">' +
        '<img src="' + esc(c.src) + '" alt="' + esc(alt) + '" loading="lazy" style="width:' + (c.W / w * 100).toFixed(3) + '%;left:' + (-c.x0 / w * 100).toFixed(3) + '%;top:' + (-c.y0 / hh * 100).toFixed(3) + '%"></div></div>';
    }).join("");
  }
  /* 학력평가 지문: 글자로(밑줄·글자 상자·꺾쇠). 그림·표가 있는 지문은 원본 그림을 먼저, 글자로 바꿔 볼 수 있게 */
  function hpPassageHtml(p, alt) {
    var txt = p.text ? bankBr(p.text, p.brackets) : "";
    if (p.isNote && !p.figCrops) return p.label ? '<div class="bogi"><span class="bl">&lt; ' + esc(p.label) + " &gt;</span>" + txt + "</div>" : '<div class="ptext">' + txt + "</div>";
    if (p.figCrops) return '<div class="pfig-bar"><span>원본 문제지 그림</span>' + (txt ? '<button type="button" class="btn sm line" data-pfig>글자로 보기</button>' : "") + "</div>" +
      '<div class="ptext pfig">' + cropHtml(p.figCrops, alt) + "</div>" + (txt ? '<div class="ptext hidden' + (p.poem ? " poem" : "") + '" data-ptext>' + txt + "</div>" : "");
    return '<div class="ptext' + (p.poem ? " poem" : "") + '">' + txt + "</div>";
  }
  function bindPfig(root) {
    root.querySelectorAll("[data-pfig]").forEach(function (pt) {
      if (pt._b) return; pt._b = 1;
      var box = pt.closest(".pfig-wrap") || pt.parentNode.parentNode;
      pt.onclick = function () {
        var fig = box.querySelector(".pfig"), txt = box.querySelector("[data-ptext]"), toText = txt.classList.contains("hidden");
        txt.classList.toggle("hidden", !toText); fig.classList.toggle("hidden", toText);
        pt.textContent = toText ? "원본 그림으로 보기" : "글자로 보기";
        box.querySelector(".pfig-bar span").textContent = toText ? "글자로 보는 중 (그림은 빠져 있음)" : "원본 문제지 그림";
      };
    });
  }
  /* v130: 지문 즐겨찾기 — 별 단추(js/fav.js). 학력평가·기초학력 지문은 'hak', 평가원 기출 지문은 수능 화면과 같은 자리 'sn' */
  function fav(ns, key, label) { return window.KFAV && key ? KFAV.btn(ns, key, label == null ? "즐겨찾기" : label) : ""; }
  function hpHead(p) { return '<div class="hp-ph' + (p.isNote ? "" : " fav") + '"><span>' + (p.isNote ? "※ " : "[" + esc(p.range) + "] ") + esc(p.head) + "</span>" + (p.isNote ? "" : fav("hak", p.key)) + "</div>"; }
  function hpNoteHtml(n) {
    return '<div class="hp-note pfig-wrap"><div class="hp-ph">※ ' + esc(n.head) + "</div>" + hpPassageHtml(n, n.range + "번 자료") + "</div>";
  }
  /* 묶음 안 문항들(지문은 왼쪽에 한 번) — 공통 자료(※)는 처음 쓰는 문항 앞에 한 번 */
  function hpItemsHtml(items) {
    var seen = {};
    return items.map(function (it) {
      var pre = "";
      if (it.note && !seen[it.note.key]) { seen[it.note.key] = 1; pre = hpNoteHtml(it.note); }
      return pre + kqSummary(it).replace('<details class="kq"', '<details class="kq hp-exam" open');
    }).join("");
  }
  function kqBodyHp(it) {
    var left = it.passage ? '<div class="pfig-wrap">' + (it.passage.isNote ? '<div class="hp-ph">※ ' + esc(it.passage.head) + "</div>" : "") + hpPassageHtml(it.passage, it.range + "번 지문") + "</div>" : "";
    var right = (it.note ? hpNoteHtml(it.note) : "") + (it.stemCrops ? '<div class="hp-fig">' + cropHtml(it.stemCrops, it.no + "번 발문") + "</div>" : '<p class="stem">' + bank(it.stem) + (it.score === 3 ? " [3점]" : "") + "</p>");
    if (it.bogiCrops) right += '<div class="hp-fig">' + cropHtml(it.bogiCrops, it.no + "번 자료") + "</div>";
    else if (it.bogi || it.bogiLabel) right += '<div class="bogi">' + (it.bogiLabel ? '<span class="bl">&lt; ' + esc(it.bogiLabel) + " &gt;</span>" : "") + bankBr(it.bogi, it.bogiBrackets) + "</div>";
    if (it.choiceCrops) right += '<div class="hp-fig">' + cropHtml(it.choiceCrops, it.no + "번 선택지") + "</div>";
    var onlyNum = chInBox(it);
    if (onlyNum) right += numChoices();
    else { right += '<ul class="choices">';
      for (var n = 1; n <= 5; n++) right += '<li><button type="button" data-n="' + n + '"><span class="cn">' + CIRC[n] + "</span><span>" + bank(it.choices[n - 1] || "") + "</span></button></li>";
      right += "</ul>"; }
    right += '<div class="verdict hidden"></div><div class="kq-tools"><button type="button" class="btn sm dark" data-grade disabled>채점하기</button><button class="btn sm line" data-exp>해설 보기</button>' + bkBtn(it.key) + '<button class="btn sm line tv-only" data-showans>정답 보기</button></div><div class="explain hidden"></div>';
    return { two: !!left, html: left ? left + "<div>" + right + "</div>" : right };
  }
  function kqBody(it) {
    if (it.hp) return kqBodyHp(it);
    var left = "", right = "";
    if (it.passage) {
      var ptxt = bankBr(it.passage.text, it.passage.brackets);
      /* 원본 문제지 그림이 있는 지문(그림·화면이 많은 지문): 그림을 먼저 보여 주고 글자로 바꿔 볼 수 있게 */
      left = it.passage.fig ?
        '<div class="pfig-bar"><span>원본 문제지 그림</span>' + (it.passage.text ? '<button type="button" class="btn sm line" data-pfig>글자로 보기</button>' : "") + "</div>" +
        '<div class="ptext pfig">' + figImgs(it.passage.fig, it.range + "번 지문") + "</div>" +
        (it.passage.text ? '<div class="ptext hidden" data-ptext>' + ptxt + "</div>" : "") :
        '<div class="ptext">' + ptxt + "</div>";
      left = "<div>" + (it.passage.key ? '<div class="hp-ph fav"><span>[' + esc(it.range) + "] " + esc(it.passage.inst || "지문") + "</span>" + fav("sn", it.passage.key) + "</div>" : "") + left + "</div>";
    }
    right += '<p class="stem">' + bank(it.stem) + (it.score === 3 && !/3점/.test(it.stem) ? " [3점]" : "") + "</p>";
    if (it.fig && it.fig.m === "bogi") right += figImgs(it.fig.f, "보기");
    else if (it.bogi && !(it.fig && it.fig.m === "ch")) { var m = /^<\s*([^<>]{1,12}?)\s*>\s*/.exec(plain(it.bogi)); right += '<div class="bogi">' + (m ? '<span class="bl">&lt; ' + esc(m[1]) + " &gt;</span>" + bankBr(it.bogi.slice(it.bogi.indexOf(">") + 1).replace(/^\s+/, ""), it.bogiBrackets) : bankBr(it.bogi, it.bogiBrackets)) + "</div>"; }
    if (it.fig && it.fig.m === "ch") right += figImgs(it.fig.f, "선택지");   /* v164: 이 그림은 <보기>와 선지를 함께 담고 있다 → 글 <보기>·글 선지를 되풀이하지 않음 */
    if (chInBox(it)) right += numChoices();
    else { right += '<ul class="choices">';
      for (var n = 1; n <= (it.basic ? it.choices.length : 5); n++) right += '<li><button type="button" data-n="' + n + '"><span class="cn">' + CIRC[n] + "</span><span>" + bank(it.choices[n - 1] != null ? it.choices[n - 1] : "") + "</span></button></li>";
      right += "</ul>"; }
    right += '<div class="verdict hidden"></div><div class="kq-tools"><button type="button" class="btn sm dark" data-grade disabled>채점하기</button><button class="btn sm line" data-exp>해설 보기</button>' + bkBtn(it.key) + '' + '<button class="btn sm line tv-only" data-showans>정답 보기</button>' + '</div><div class="explain hidden"></div>';
    return { two: !!left, html: left ? left + "<div>" + right + "</div>" : right };
  }
  function fillHp(code) {
    var lists = $app.querySelectorAll(".kq-list.hp"); if (!lists.length || !window.HP) return;
    var seen22 = {};
    function keysOf(box) {
      if (box.classList.contains("hp22")) return HP.forStd22(code, box.dataset.level);
      /* 예전 연결(2022~2026 섞음)에서 새 연결에 이미 나온 문항은 뺀다 */
      return HP.forStd(code, box.dataset.level).filter(function (k) { return !seen22[k]; });
    }
    HP.load().then(function () {
      var all = [];
      lists.forEach(function (box) { if (box.classList.contains("hp22")) HP.forStd22(code, box.dataset.level).forEach(function (k) { seen22[k] = 1; }); });
      lists.forEach(function (box) { all = all.concat(keysOf(box)); });
      return HP.loadFor(all);
    }).then(function () {
      lists.forEach(function (box) {
        var keys = keysOf(box), is22 = box.classList.contains("hp22");
        if (!keys.length) { box.previousElementSibling.hidden = true; box.hidden = true; return; }
        /* 같은 지문의 문항은 한 묶음으로(지문은 한 번만) */
        var groups = [], byP = {};
        keys.forEach(function (k) {
          var it = HP.item(k), pk = it.passage ? it.passage.key : null;
          if (pk && byP[pk]) { byP[pk].keys.push(k); return; }
          var g = { p: pk, keys: [k] }; groups.push(g); if (pk) byP[pk] = g;
        });
        var SHOW = 6, html = groups.map(function (g, gi) {
          var h = g.p ? hpGroupSummary(g.p, g.keys) : kqSummary(HP.item(g.keys[0]));
          if (!is22) return h;
          return '<div class="hp22-g"' + (gi >= SHOW ? " data-more hidden" : "") + ">" + h + hp22Why(g.keys) + "</div>";
        }).join("");
        if (is22) {
          var sure = keys.filter(function (k) { var x = HP.ev22(k); return x && x.sure; }).length;
          html = '<div class="hp22-note">' + keys.length + "문항 · 확실 " + sure + " · 검토 " + (keys.length - sure) + ' <button type="button" class="btn sm line" data-hp22src>연결 근거</button><div class="hp22-src" hidden>' + esc(HP.src22()) + "</div></div>" + html +
            (groups.length > SHOW ? '<button type="button" class="btn sm line hp22-more" data-hp22more>' + (groups.length - SHOW) + "묶음 더 보기</button>" : "");
        }
        box.innerHTML = html;
        var mb = box.querySelector("[data-hp22more]"); if (mb) mb.addEventListener("click", function () { box.querySelectorAll("[data-more]").forEach(function (d) { d.hidden = false; }); mb.remove(); });
        var sb = box.querySelector("[data-hp22src]"); if (sb) sb.addEventListener("click", function () { var d = box.querySelector(".hp22-src"); d.hidden = !d.hidden; });
        box.querySelectorAll(".kq").forEach(function (d) { d.addEventListener("toggle", function () { if (d.open) openKq(d); }); });
      });
    }).catch(function (e) { lists.forEach(function (b) { b.innerHTML = '<div class="kq-empty">학력평가 자료를 불러오지 못했습니다: ' + esc(e.message) + "</div>"; }); });
  }
  /* v203: 묶음 머리 아래 연결 근거(교육청 출제 의도 → 성취기준) */
  function hp22Why(keys) {
    var parts = keys.map(function (k) {
      var it = HP.item(k), x = HP.ev22(k); if (!x) return "";
      return '<li><b>' + it.no + "번</b> " + (x.sure ? '<span class="hp22-b ok">확실</span>' : '<span class="hp22-b chk">검토</span>') + " 출제 의도 ‘" + esc(it.intent || "") + "’ → " + esc(x.why) + ' <span class="muted">' + esc(x.codes.join(" ")) + "</span></li>";
    }).join("");
    return parts ? '<ul class="hp22-why">' + parts + "</ul>" : "";
  }
  function hpGroupSummary(pkey, keys) {
    var it0 = HP.item(keys[0]), ex = it0.exam.replace("학력평가", "학평") + (it0.area === "화법과 작문" ? "(화작)" : it0.area === "언어와 매체" ? "(언매)" : "");
    var nos = keys.map(function (k) { return HP.item(k).no; }), done = keys.filter(function (k) { return progress.solved[k]; }).length;
    return '<details class="kq hp-grp" data-p="' + esc(pkey) + '" data-keys="' + esc(keys.join(",")) + '"><summary><span class="src">' + esc(ex) + " " + nos.join("·") + "번</span>" +
      '<span class="st">' + (keys.length > 1 ? "지문 하나 · " + keys.length + "문항 — " : "") + esc(plain(it0.stem)) + '</span><span class="res">' + (done ? done + "/" + keys.length : "") + "</span></summary><div class=\"kq-body\"></div></details>";
  }
  function openGrp(d) {
    var b = d.querySelector(".kq-body"); if (b.innerHTML) return;
    var keys = d.dataset.keys.split(","), p = HP.item(keys[0]).passage;
    b.innerHTML = '<section class="hp-set in-grp"><div class="hp-p pfig-wrap">' + hpHead(p) + hpPassageHtml(p, p.range + "번 지문") + '</div><div class="hp-items">' +
      hpItemsHtml(keys.map(HP.item)) + "</div></section>";
    bindPfig(b);
    b.querySelectorAll(".kq").forEach(function (x) { x.addEventListener("toggle", function () { if (x.open) openKq(x); }); openKq(x); });
  }
  function openGroups() { $app.querySelectorAll(".hp-grp").forEach(function (g) { g.open = true; openGrp(g); }); }
  function isHpKey(k) { return /^\d{4}-\d\d-고\d\|\|/.test(k || ""); }
  function fillKichul(r) {
    var lists = $app.querySelectorAll(".kq-list:not(.hp)"); if (!lists.length) return;
    Kichul.load().then(function () {
      var sel = Kichul.select(r.std, r.subject, r.area);
      var srcBox = document.getElementById("kq-src");
      if (srcBox) {
        var src = Kichul.sources(r.std.code);
        srcBox.innerHTML = src.length ? "<b>기출 연결 근거(2015 성취기준)</b> — 후보 " + Kichul.candidates(r.std.code) + "문항 중 단계별로 골라 보여 줍니다.<br>" +
          src.map(function (s) { return esc(s.code) + " " + esc(s.text) + ' <span class="muted">(' + (s.exam ? s.n + "문항" : "수능 문항 대상 아님") + ")</span>"; }).join("<br>") +
          ' <a href="#/mapping">매핑 표 보기</a>' :
          "<b>기출 연결 근거</b> — 대응하는 2015 성취기준이 없어 기출을 연결하지 않았습니다. <a href=\"#/mapping\">매핑 표 보기</a>";
      }
      lists.forEach(function (box) {
        var keys = sel[box.dataset.level] || [];
        box.innerHTML = keys.length ? keys.map(function (k) { return kqSummary(Kichul.item(k)); }).join("") :
          '<div class="kq-empty">' + (box.dataset.level === "extension" ? "이 주제에 더 연결된 기출이 없습니다. 탐구 과제에 집중해 보세요." : "이 주제(2022 개정)에 맞는 평가원 기출이 아직 없습니다. 개념과 탐구 과제로 공부해 보세요.") + "</div>";
      });
      $app.querySelectorAll(".kq-list:not(.hp) .kq").forEach(function (d) {
        d.addEventListener("toggle", function () { if (d.open) openKq(d); });
      });
    }).catch(function (e) { lists.forEach(function (b) { b.innerHTML = '<div class="kq-empty">기출 자료를 불러오지 못했습니다: ' + esc(e.message) + "</div>"; }); });
  }
  function openKq(d) {
    if (d.classList.contains("hp-grp")) return openGrp(d);
    var b = d.querySelector(".kq-body"); if (b.innerHTML) return;
    var it = isBasicKey(d.dataset.key) ? basicItem(d.dataset.key) : isHpKey(d.dataset.key) ? HP.item(d.dataset.key) : Kichul.item(d.dataset.key);
    if (it.hp && d.classList.contains("hp-exam")) { it.passage = null; it.note = null; }
    if (d.classList.contains("no-p")) it.passage = null;   /* v130: 즐겨찾기에서 연 평가원 기출 지문 */
    if (d.classList.contains("with-p") && it.basic && it.pid && window.BASIC.passages[it.pid]) it.passage = { text: window.BASIC.passages[it.pid].text, brackets: [] };   /* v131: 오답 노트 */   /* 시험지 보기에서는 지문을 위에 한 번만 */
    var r = kqBody(it);
    b.className = "kq-body" + (r.two ? " two" : ""); b.innerHTML = r.html;
    /* v111: 번호를 누르면 고르기만 하고, '채점하기'를 눌러야 채점된다. 지난번에 고른 답은 다시 보여 주지 않는다 */
    var gb = b.querySelector("[data-grade]");
    function pick(n) {
      d._sel = n;
      b.querySelectorAll(".choices button").forEach(function (x) { x.classList.remove("o", "x", "ans"); x.classList.toggle("sel", Number(x.dataset.n) === n); });
      var v0 = b.querySelector(".verdict"); v0.className = "verdict hidden"; v0.textContent = "";
      if (gb) gb.disabled = false;
    }
    function grade(n, silent) {
      if (!silent && window.Live && Live.locked()) {   /* 수업 중 '정답 잠금': 고른 것만 표시, 공개되면 채점 */
        var vl = b.querySelector(".verdict"); vl.className = "verdict"; vl.textContent = CIRC[n] + "을(를) 골랐습니다. 선생님이 정답을 공개하면 채점됩니다.";
        return;
      }
      d._sel = null; if (gb) gb.disabled = true;
      var ok = n === it.answer;
      b.querySelectorAll(".choices button").forEach(function (x) {
        var k = Number(x.dataset.n); x.classList.remove("o", "x", "ans", "sel");
        if (k === n) x.classList.add(ok ? "o" : "x"); if (k === it.answer) x.classList.add("ans");
      });
      var v = b.querySelector(".verdict"); v.className = "verdict " + (ok ? "o" : "x");
      v.textContent = ok ? "정답입니다. (" + CIRC[it.answer] + ")" : "아쉬워요. 정답은 " + CIRC[it.answer] + "입니다. 해설을 확인해 보세요.";
      if (!silent && !T()) {
        progress.solved[it.key] = { ok: ok, n: n, t: Date.now() }; saveProgress(); if (wrOnId()) KFAV.put(WRNS, it.key, !ok, progress.solved[it.key].t);
        if (window.KMA) KMA.record("hak:" + it.key, ok, (it.mas ? "보장지도" : isBasicKey(it.key) ? "기초학력" : it.hp ? "학력평가" : "평가원 기출") + (it.area ? "·" + it.area : ""), n);
        var res = d.querySelector("summary .res"); res.className = "res " + (ok ? "o" : "x"); res.textContent = ok ? "맞힘" : "틀림";
        try { document.dispatchEvent(new CustomEvent("kq:graded", { detail: { key: it.key, ok: ok } })); } catch (e) {}   /* v182 */
      }
    }
    d._grade = function () { if (d._sel) grade(d._sel); };
    b.querySelectorAll(".choices button").forEach(function (x) { x.onclick = function () { pick(Number(x.dataset.n)); }; });
    if (gb) gb.onclick = function () { if (d._sel) grade(d._sel); };
    var sa = b.querySelector("[data-showans]"); if (sa) sa.onclick = function () { grade(it.answer, true); };
    var pt = it.hp ? null : b.querySelector("[data-pfig]");
    if (it.hp) bindPfig(b);
    if (pt) pt.onclick = function () {
      var fig = b.querySelector(".pfig"), txt = b.querySelector("[data-ptext]"), toText = txt.classList.contains("hidden");
      txt.classList.toggle("hidden", !toText); fig.classList.toggle("hidden", toText);
      pt.textContent = toText ? "원본 그림으로 보기" : "글자로 보기";
      b.querySelector(".pfig-bar span").textContent = toText ? "글자로 보는 중 (그림은 빠져 있음)" : "원본 문제지 그림";
    };
    b.querySelector("[data-exp]").onclick = function () {
      var ex = b.querySelector(".explain");
      if (!ex.classList.contains("hidden")) { ex.classList.add("hidden"); return; }
      ex.classList.remove("hidden"); ex.textContent = "해설을 불러오는 중…";
      if (it.basic) { ex.innerHTML = "<b>정답 " + CIRC[it.answer] + "</b> " + rich(it.explain || "") + '<div class="muted small" style="margin-top:6px">' + (it.orig ? "원문항: 기초학력 진단-보정 시스템 보정 자료(고등학교 진단+A형 국어 1권) · 정답과 풀이는 「국어의 모든 것」" : it.mas ? "「국어의 모든 것」 최소 성취수준 보장지도 문항" : "「국어의 모든 것」 기초학력 문항(새로 만듦)") + "</div>"; return; }
      (it.hp ? HP.loadExplain() : Kichul.loadExplain()).then(function (E) { ex.innerHTML = E[it.key] ? (it.hp ? rich(E[it.key]) : bank(E[it.key])) + '<div class="muted small" style="margin-top:6px">해설 출처: ' + (it.hp ? "전국연합학력평가 「정답 및 해설」(시·도 교육청, EBSi 제공)" : "문제은행 수록 「정답 및 해설」 원자료") + "</div>" : "이 문항은 해설이 아직 없습니다. 정답: " + CIRC[it.answer]; });
    };
  }

  function bindLearn(r, tab) {
    var code = r.std.code;
    function show(t) {
      $app.querySelectorAll("[data-pane]").forEach(function (p) { p.hidden = p.dataset.pane !== t; });
      $app.querySelectorAll(".steps .step").forEach(function (b) { b.classList.toggle("on", b.dataset.tab === t); });
      history.replaceState(null, "", link(code, t === "concept" ? "" : t));
      var st = $app.querySelector(".steps"); if (st.getBoundingClientRect().top < 0) st.scrollIntoView({ behavior: "smooth" });
    }
    $app.querySelectorAll("[data-tab]").forEach(function (b) { b.onclick = function () { show(b.dataset.tab); }; });
    $app.querySelectorAll("[data-draft]").forEach(function (ta) { ta.value = getDraft(ta.dataset.draft); ta.oninput = function () { setDraft(ta.dataset.draft, ta.value); }; });
    $app.querySelectorAll("[data-reveal]").forEach(function (b) { b.onclick = function () { var a = b.parentNode.querySelector(".answer"); a.classList.toggle("hidden"); }; });
    $app.querySelectorAll("[data-done]").forEach(function (b) {
      b.onclick = function () {
        var dd = progress.done[code] = progress.done[code] || {}, k = b.dataset.done;
        dd[k] = dd[k] ? 0 : 1; saveProgress(); syncAssign(code, k, dd[k]);
        toast(dd[k] ? "완료로 표시했습니다." : "완료 표시를 취소했습니다.");
        viewLearn(code, (location.hash.split("/")[3]) || "concept");
      };
    });
    var act = function (n, f) { var b = $app.querySelector('[data-act="' + n + '"]'); if (b) b.onclick = f; };
    act("reveal", function () {
      openGroups();
      $app.querySelectorAll(".answer").forEach(function (x) { x.classList.remove("hidden"); });
      $app.querySelectorAll(".kq").forEach(function (d) { d.open = true; openKq(d); var s = d.querySelector("[data-showans]"); if (s) s.click(); });
    });
    function doPrint(ans) {
      openGroups();
      $app.querySelectorAll(".kq").forEach(function (d) { openKq(d); d.open = true; });
      document.body.classList.add("print-all"); if (ans) document.body.classList.add("print-answers");
      setTimeout(function () { window.print(); document.body.classList.remove("print-all", "print-answers"); }, 300);
    }
    act("print", function () { doPrint(false); });
    act("print-ans", function () { doPrint(true); });
    if (!isMiddle(r.subject)) fillKichul(r);
    fillHp(r.std.code);
    var ob = document.getElementById("old-std"); if (ob) loadMaps().then(function () { ob.innerHTML = oldStdHtml(code); });
  }

  /* 수업 코드: 교사가 '정답 공개'를 누르면 학생 화면에서도 답을 펼친다 (js/live.js) */
  window.KmeApp = {
    revealAll: function () {
      openGroups();
      $app.querySelectorAll(".answer").forEach(function (x) { x.classList.remove("hidden"); });
      $app.querySelectorAll(".kq").forEach(function (d) { d.open = true; openKq(d); if (d._sel) return; var v = d.querySelector(".verdict"); if (v && /(^| )(o|x)( |$)/.test(v.className)) return; var s = d.querySelector("[data-showans]"); if (s) s.click(); });
    }
  };

  /* ───────── 기초학력 증진 (#/basic, #/basic/<영역>/<단계>) — data/basic.js ───────── */
  var basicP = null;
  var CU_MORE = [
    "basic-cu-a1.js?v=185",
    "basic-cu-a2.js?v=185",
    "basic-cu-a3.js?v=185",
    "basic-cu-a4.js?v=185",
    "basic-cu-b1.js?v=185",
    "basic-cu-b2.js?v=185",
    "basic-cu-b3.js?v=185"
  ];
  function loadBasic() {
    if (!basicP) basicP = new Promise(function (res, rej) { if (window.BASIC) return res(); var x = document.createElement("script"); x.src = "data/basic.js?v=181"; x.onload = res; x.onerror = function () { rej(new Error("기초학력 자료를 불러오지 못했습니다.")); }; document.body.appendChild(x); })
      /* v178: 공통국어 따라잡기(data/basic-cu.js) — 단원을 BASIC.units 로, 문항·지문은 BASIC 에 함께 넣는다(못 받아도 기존 영역은 그대로 쓴다) */
      .then(function () { return new Promise(function (res) { if (window.BASIC_CU) return res(); var x = document.createElement("script"); x.src = "data/basic-cu.js?v=178"; x.onload = res; x.onerror = res; document.body.appendChild(x); }); })
      /* v185: 더하는 단원 묶음(data/basic-cu-*.js, BASIC_CU_ADD) — 보정 자료 주제(grp "more")·늘품이(grp "nup"). 한 묶음을 못 받아도 나머지는 그대로 쓴다 */
      .then(function () { return Promise.all(CU_MORE.map(function (f) { return new Promise(function (res) { var x = document.createElement("script"); x.src = "data/" + f; x.onload = res; x.onerror = res; document.body.appendChild(x); }); })); })
      .then(function () { var B = window.BASIC, C = window.BASIC_CU; if (!C || B.units) return;
        (window.BASIC_CU_ADD || []).slice().sort(function (x, y) { return x.seq - y.seq; }).forEach(function (m) { C.units = C.units.concat(m.units); ["items", "passages"].forEach(function (f) { Object.keys(m[f]).forEach(function (k) { C[f][k] = m[f][k]; }); }); });
        B.units = C.units; B.units.forEach(function (u) { u.unit = 1; });
        Object.keys(C.items).forEach(function (k) { B.items[k] = C.items[k]; }); Object.keys(C.passages).forEach(function (k) { B.passages[k] = C.passages[k]; }); })
      /* v197: 최소 성취수준 보장지도 자료(data/mas.js)는 없앰 — 나중에 새로 만들면 여기서 다시 불러온다 */;
    return basicP;
  }
  function isBasicKey(k) { return /^basic:/.test(k || ""); }
  function basicArea(id) { var B = window.BASIC; return (B.areas || []).concat(B.units || []).filter(function (a) { return a.id === id; })[0]; }
  function basicLab(a, lv) { return a.unit ? (a.grp === "nup" ? cuNo(a) : "따라잡기 " + cuNo(a)) : a.name + " " + lv + "단계"; }
  function basicItem(key) {
    var B = window.BASIC, x = B.items[key]; if (!x) return null;
    var p = key.split(":"), a = basicArea(p[1]), lv = Number(p[2]), n = Number(p[3]);
    if (p[1] === "mas") { var mq = x.mas || {}; n = Number(String(mq.q || "").split("-").pop()) || 0; a = null; }   /* v184: 보장지도 문항 basic:mas:<Q코드> */
    var bogi = x.bogi ? (/<보기>/.test(x.st) ? "<보기> " + x.bogi : x.bogi) : "";
    return { key: key, basic: true, mas: p[1] === "mas" ? 1 : 0, exam: p[1] === "mas" ? "공통국어" + ((x.mas || {}).book || "") + " " + masUN(+(x.mas || {}).book, String((x.mas || {}).u || "")) + ((x.mas || {}).lv === "보충" ? " 보충" : "") : basicLab(a, lv), no: p[1] === "mas" && (x.mas || {}).lv === "보충" && n > 10 ? n - 10 : n, stem: x.st, bogi: bogi, choices: x.ch, answer: x.a, explain: x.ex, pid: x.p, passage: null, orig: x.o ? 1 : 0 };
  }
  function basicSummary(it) {
    var s = progress.solved[it.key];
    return '<details class="kq hp-exam" open data-key="' + esc(it.key) + '"><summary><span class="src">' + esc(it.exam) + " " + it.no + "번</span>" +
      '<span class="st">' + esc(plain(it.stem)) + '</span><span class="res' + (s ? (s.ok ? " o" : " x") : "") + '">' + (s ? (s.ok ? "맞힘" : "틀림") : "") + "</span></summary><div class=\"kq-body\"></div></details>";
  }
  function basicCard(a) {
    var n = 0, ok = 0; ["1", "2", "3"].forEach(function (l) { (a.sets[l] || []).forEach(function (k) { n++; if (progress.solved[k] && progress.solved[k].ok) ok++; }); });
    return '<a class="subj c-basic" href="#/basic/' + a.id + '/1"><span class="spine"></span><span class="in"><h3>' + esc(a.name) + "</h3>" +
      (!T() ? '<div class="bar"><i style="width:' + Math.round(ok / Math.max(1, n) * 100) + '%"></i></div>' : "") + "</span></a>";
  }
  /* v178: 공통국어 따라잡기 — 단원 카드, 단원 머리(알아두기·개념 정리), 단원 꼬리(이어 공부하기·출처·앞뒤 단원) */
  /* v185: 단원 묶음 — 자료집 12단원(grp 없음), 보정 자료로 더 배우기(grp "more", 13단원부터), 늘품이로 쉽게 시작하기(grp "nup", 번호 따로) */
  function cuNo(u) { return u.grp === "nup" ? "늘품이 " + u.no : u.no + "단원"; }
  var CU_GS = [["cu", "", "공통국어 따라잡기"], ["more", "more", "더 배우기"], ["nup", "nup", "늘품이"]];   /* v186: [주소, grp, 이름] — 기초학력 첫 화면의 탭 */
  function cuGrp(g) { return (window.BASIC.units || []).filter(function (u) { return (u.grp || "") === g; }); }
  function cuCard(u) {
    var ks = u.sets["1"] || [], ok = 0; ks.forEach(function (k) { if (progress.solved[k] && progress.solved[k].ok) ok++; });
    return '<a class="subj c-basic" href="#/basic/' + u.id + '"><span class="spine"></span><span class="in"><span class="cu-no">' + cuNo(u) + "</span><h3>" + esc(u.name) + "</h3>" +
      (!T() ? '<div class="bar"><i style="width:' + Math.round(ok / Math.max(1, ks.length) * 100) + '%"></i></div>' : "") + "</span></a>";
  }
  /* v179: 기초 영역 ↔ 공통국어 따라잡기 단원 대응(영역 화면·단원 화면·성취기준 학습 화면에서 서로 잇는다) */
  var AREA_CU = { vocab: [3, 1], spell: [11, 5], sent: [11, 4], fact: [3, 9, 10], infer: [9, 10, 12], lit: [6, 7], speak: [1, 2, 8], write: [4, 9] };   /* v181: 화법·작문 영역 */
  function cuByNo(n) { return (window.BASIC.units || []).filter(function (u) { return u.grp !== "nup" && u.no === n; })[0]; }
  function cuLinks(us) { return us.map(function (u) { return '<a class="btn sm line" href="#/basic/' + u.id + '">' + cuNo(u) + " " + esc(u.name) + "</a>"; }).join(""); }
  function nupOfCu(n) { return cuGrp("nup").filter(function (u) { return (u.rel || []).indexOf(n) >= 0; }); }
  function cuLinkBtns(nos) { return cuLinks(nos.map(cuByNo).filter(Boolean)); }
  function areaOfCu(n) { return (window.BASIC.areas || []).filter(function (a) { return (AREA_CU[a.id] || []).indexOf(n) >= 0; }); }
  var CU_SRC = { a: "보정 자료(진단+A형)에서 옮김", k: "학습지원교육자료집을 바탕으로 정리", r: "한글 맞춤법 규정" };
  function cuConcept(c) {
    var x = '<section class="cu-card"><h3>' + esc(c.t) + "</h3>" + (c.lead ? '<p class="cu-lead">' + esc(c.lead) + "</p>" : "");
    if (c.rows) x += '<table class="cu-t"><tbody>' + c.rows.map(function (r) { return "<tr><th>" + esc(r[0]) + "</th><td>" + esc(r[1]) + (r[2] ? '<span class="cu-ex">' + esc(r[2]) + "</span>" : "") + "</td></tr>"; }).join("") + "</tbody></table>";
    if (c.list) x += (c.listT ? '<p class="cu-lt">' + esc(c.listT) + "</p>" : "") + '<ul class="cu-l">' + c.list.map(function (l) { return "<li>" + esc(l) + "</li>"; }).join("") + "</ul>";
    if (c.p) x += c.p.map(function (t) { return '<p class="cu-p">' + esc(t) + "</p>"; }).join("");
    return x + (T() && c.src && CU_SRC[c.src] ? '<p class="cu-src">' + CU_SRC[c.src] + "</p>" : "") + "</section>";
  }
  function cuHead(u, q) {
    var g = CU_GS.filter(function (x) { return x[1] === (u.grp || ""); })[0], ks = u.sets["1"] || [];
    return '<div class="crumbs"><a href="#/">홈</a><i>›</i><a href="#/basic">기초학력</a><i>›</i><a href="#/basic/' + g[0] + '">' + g[2] + "</a><i>›</i>" + cuNo(u) + '</div><h1 class="title"><span class="cu-no big">' + cuNo(u) + "</span> " + esc(u.name) + "</h1>" +
      '<nav class="sp-tabs"><a href="#/basic/' + u.id + '"' + (q ? "" : ' class="on"') + '>개념</a><a href="#/basic/' + u.id + '/q"' + (q ? ' class="on"' : "") + ">문제 <small>" + ks.length + '</small></a><span class="sp"></span>' +
      trBtn("cx|" + u.id + "|a", cuNo(u) + " " + u.name) + (q ? (asgCan() ? '<button type="button" class="btn sm line" data-asg>이것만 과제로 내기</button>' : "") : "") + "</nav>";
  }
  function cuBody(u) {
    return vizGrid(((window.VIZ || {}).cu || {})[u.id]) + '<div class="cu-know">' + u.know.map(function (t) { return "<p>" + esc(t) + "</p>"; }).join("") + "</div>" +
      '<div class="cu-cards">' + u.cards.map(cuConcept).join("") + '</div><div class="sp-go"><a class="btn dark" href="#/basic/' + u.id + '/q">문제 풀기</a></div>';
  }
  function cuFoot(u, q) {
    var L = cuGrp(u.grp || ""), i = L.indexOf(u), pv = L[i - 1], nx = L[i + 1], nup = u.grp === "nup", tail = q ? "/q" : "";
    var st = (u.stds || []).map(function (c) { var f = window.KOREAN && KOREAN.find(c); return f ? '<a class="btn sm line" href="#/learn/' + encodeURIComponent(c) + '">' + (T() ? esc(c) + " " : "") + esc(f.std.title || "") + "</a>" : ""; }).join("");
    var ar = (nup ? [] : areaOfCu(u.no)).map(function (x) { return '<a class="btn sm line" href="#/basic/' + x.id + '/1">' + esc(x.name) + " 1단계</a>"; }).join("");
    var np = cuLinks(nup ? (u.rel || []).map(cuByNo).filter(Boolean) : nupOfCu(u.no));
    var easy = (nup ? "" : np) + ar, up = (nup ? np : "") + st;
    var note = nup ? "기초학력 진단-보정 시스템 「늘품이」(고등학교 1학년 B·C형 국어) ‘" + esc(u.a) + "’의 짜임을 따라 새로 씀" :
      u.grp ? "기초학력 진단-보정 시스템 보정 자료(고등학교 진단+A형 국어) ‘" + esc(u.a) + "’의 짜임을 따라 새로 씀" :
      "한국교육과정평가원 「고등학교 공통국어 학습지원교육자료집」 " + u.no + "단원, 기초학력 진단-보정 시스템 보정 자료 ‘" + esc(u.a) + "’";
    return (easy || up ? '<div class="cu-rel">' + (easy ? '<div class="cu-go"><b>더 쉽게</b>' + easy + "</div>" : "") + (up ? '<div class="cu-go"><b>더 깊게</b>' + up + "</div>" : "") + "</div>" : "") +
      '<details class="sources"><summary>근거 자료</summary><p>' + note + "</p></details>" +
      '<div class="basic-next">' + (pv ? '<a class="btn line" href="#/basic/' + pv.id + tail + '">← ' + cuNo(pv) + "</a>" : '<a class="btn line" href="#/basic/' + CU_GS.filter(function (x) { return x[1] === (u.grp || ""); })[0][0] + '">목록</a>') + (nx ? '<a class="btn line" href="#/basic/' + nx.id + tail + '">' + cuNo(nx) + " " + esc(nx.name) + " →</a>" : '<a class="btn line" href="#/basic">목록</a>') + "</div>";
  }
  /* ───────── v182: 오늘의 5문항 · 내 진단 결과 ─────────
     기초학력 영역의 1·2단계 문항만 쓴다(따라잡기 단원, 3단계 학력평가는 빼고 — 5분 안에 풀 수 있게).
     기록은 이 기기의 학습 기록(progress.today)에 함께 둔다: set = 오늘 고른 문항, log = { 날짜: 맞힌 수 } */
  function dayOf(t) { return new Date((t || Date.now()) + 9 * 3600000).toISOString().slice(0, 10); }   /* 한국 날짜 */
  function basicStat(a, lv) {
    var ks = a.sets[String(lv)] || [], done = 0, ok = 0, cells = [];
    ks.forEach(function (k) { var s = progress.solved[k]; if (s) { done++; if (s.ok) ok++; } cells.push(s ? (s.ok ? "o" : "x") : ""); });
    return { n: ks.length, done: done, ok: ok, cells: cells };
  }
  var TODAY_SLOTS = [["vocab"], ["fact", "infer"], ["spell", "sent"], ["lit", "speak", "write"], ["vocab", "fact", "infer", "spell", "sent", "lit", "speak", "write"]];
  function todaySet() {
    var B = window.BASIC, d = dayOf(), T0 = progress.today || (progress.today = {}), S = progress.solved || {};
    if (T0.set && T0.set.d === d && T0.set.keys && T0.set.keys.length && T0.set.keys.every(function (k) { return B.items[k]; })) return T0.set;
    var keys = [], re = {}, dn = Math.floor((Date.now() + 9 * 3600000) / 86400000);
    function inArea(k) { var p = k.split(":"); return !!B.items[k] && (p[2] === "1" || p[2] === "2") && B.areas.some(function (a) { return a.id === p[1]; }); }
    function fresh(aid) { var a = basicArea(aid), out = null; if (!a) return null; ["1", "2"].some(function (lv) { return (a.sets[lv] || []).some(function (k) { if (!S[k] && keys.indexOf(k) < 0) { out = k; return true; } return false; }); }); return out; }
    /* ① 다시 만나기 — 틀린 채로 하루가 지난 문항, 오래된 것부터 2개까지 */
    Object.keys(S).filter(function (k) { return inArea(k) && !S[k].ok && dayOf(S[k].t) < d; }).sort(function (a, b) { return (S[a].t || 0) - (S[b].t || 0); }).slice(0, 2).forEach(function (k) { keys.push(k); re[k] = 1; });
    /* ② 새 문항 — 묶음마다 한 영역(날마다 돌아가며), 1단계부터 아직 안 푼 문항 */
    TODAY_SLOTS.forEach(function (sl, si) {
      if (keys.length >= 5) return;
      var cand = [], usedA = keys.map(function (k) { return k.split(":")[1]; });
      for (var i = 0; i < sl.length; i++) cand.push(sl[(dn + si + i) % sl.length]);
      cand = cand.filter(function (x) { return usedA.indexOf(x) < 0; }).concat(cand.filter(function (x) { return usedA.indexOf(x) >= 0; }));   /* 오늘 아직 안 나온 영역을 먼저 */
      for (var j = 0; j < cand.length; j++) { var k = fresh(cand[j]); if (k) { keys.push(k); return; } }
    });
    B.areas.forEach(function (a) { while (keys.length < 5) { var k = fresh(a.id); if (!k) break; keys.push(k); } });
    /* ③ 새 문항이 떨어지면 가장 오래전에 푼 문항으로 복습 */
    if (keys.length < 5) Object.keys(S).filter(function (k) { return inArea(k) && keys.indexOf(k) < 0; }).sort(function (a, b) { return (S[a].t || 0) - (S[b].t || 0); }).slice(0, 5 - keys.length).forEach(function (k) { keys.push(k); re[k] = 1; });
    T0.set = { d: d, keys: keys.slice(0, 5), re: re };
    if (!T() && user()) saveProgress();
    return T0.set;
  }
  function todayState(set) {
    var S = progress.solved || {}, done = 0, ok = 0, cells = [];
    set.keys.forEach(function (k) { var s = S[k], on = s && dayOf(s.t) === set.d; if (on) { done++; if (s.ok) ok++; } cells.push(on ? (s.ok ? "o" : "x") : ""); });
    return { n: set.keys.length, done: done, ok: ok, cells: cells };
  }
  function todayStreak() { var L = (progress.today || {}).log || {}, n = 0, t = Date.now(); if (L[dayOf(t)] == null) t -= 86400000; while (L[dayOf(t)] != null) { n++; t -= 86400000; } return n; }
  function cellsHtml(cells, cls) { return '<span class="td-cells' + (cls ? " " + cls : "") + '" aria-hidden="true">' + cells.map(function (c) { return '<i class="' + c + '"></i>'; }).join("") + "</span>"; }
  function todayWeek() {
    var L = (progress.today || {}).log || {}, out = "", W = "일월화수목금토";
    for (var i = 6; i >= 0; i--) { var t = Date.now() - i * 86400000, d = dayOf(t), wd = new Date(t + 9 * 3600000).getUTCDay(); out += '<span class="' + (L[d] != null ? "on" : "") + (i === 0 ? " now" : "") + '"><i></i>' + W.charAt(wd) + '<span class="sr-only">' + (L[d] != null ? " 풀었음" : " 안 풀었음") + "</span></span>"; }
    return '<div class="td-week" aria-label="지난 7일">' + out + "</div>";
  }
  function todayEntry() {
    var st = T() ? null : todayState(todaySet());
    return '<div class="td-entry"><a class="td-card" href="#/basic/today"><b>오늘의 5문항</b>' + (st ? cellsHtml(st.cells) : "") + '</a><a class="td-card" href="#/basic/me"><b>내 진단 결과</b></a></div>';
  }
  function todayHead(set) {
    var st = todayState(set), sk = todayStreak(), dd = set.d.split("-");
    var msg = T() ? "교사용 보기(기록되지 않음)" : st.done >= st.n ? "맞힌 문제 " + st.ok + "개" : "";
    return '<p class="sub">' + Number(dd[1]) + "월 " + Number(dd[2]) + "일" + (msg ? " · " + msg : "") + "</p>" +
      '<div class="td-bar"><span class="td-n"><b>' + st.done + "</b> / " + st.n + "</span>" + cellsHtml(st.cells, "big") + (sk ? '<span class="td-sk">이어서 <b>' + sk + "</b>일째</span>" : "") + todayWeek() + "</div>" +
      (st.done >= st.n && !T() ? '<div class="td-done"><a class="btn dark" href="#/basic/me">내 진단 결과 보기</a><a class="btn line" href="#/wrong">오답 노트</a><a class="btn line" href="#/basic">영역별로 더 풀기</a></div>' : "");
  }
  function todayPaint() {
    var hd = document.getElementById("tdHead"); if (!hd || !window.BASIC) return;
    var T0 = progress.today || (progress.today = {}), set = todaySet(), st = todayState(set);
    if (!T() && st.done >= st.n && st.n) { T0.log = T0.log || {}; if (T0.log[set.d] !== st.ok) { T0.log[set.d] = st.ok; var ds = Object.keys(T0.log).sort(); while (ds.length > 120) delete T0.log[ds.shift()]; saveProgress(); } }
    hd.innerHTML = todayHead(set);
  }
  document.addEventListener("kq:graded", function () { todayPaint(); });
  function viewBasicToday() {
    document.title = "오늘의 5문항 · 국어의 모든 것";
    var set = todaySet();
    var list = set.keys.map(function (k) {
      var it = basicItem(k); if (!it) return "";
      return basicSummary(it).replace('class="kq hp-exam" open', 'class="kq with-p" open').replace('<span class="src">', '<span class="src">' + (set.re && set.re[k] ? '<b class="td-re">다시 만나기</b>' : ""));
    }).join("");
    h(shell("basic", '<main class="wrap"><div class="crumbs"><a href="#/">홈</a><i>›</i><a href="#/basic">기초학력</a><i>›</i>오늘의 5문항</div><h1 class="title">오늘의 5문항</h1><div id="tdHead"></div>' +
      (list ? '<div class="kq-list td-list">' + list + "</div>" : '<div class="fav-empty"><b>오늘 풀 문항을 고르지 못했습니다.</b>영역별 문제를 먼저 풀어 보세요.</div>') +
      '<div class="basic-next"><a class="btn line" href="#/basic">기초학력</a><a class="btn line" href="#/basic/me">내 진단 결과</a></div></main>'));
    todayPaint();
    $app.querySelectorAll(".kq").forEach(function (d) { openKq(d); d.addEventListener("toggle", function () { if (d.open) openKq(d); }); });
  }
  /* 진단: 영역마다 1단계 6문항 — 다 풀고 5개 이상 맞히면 탄탄(good), 4개면 조금 더(mid), 3개 이하면 보충(weak) */
  function basicDiag() {
    return (window.BASIC.areas || []).map(function (a) {
      var s1 = basicStat(a, 1), s2 = basicStat(a, 2), s3 = basicStat(a, 3);
      return { a: a, s: [s1, s2, s3], st: s1.done < s1.n ? (s1.done ? "ing" : "none") : s1.ok >= s1.n - 1 ? "good" : s1.ok >= s1.n - 2 ? "mid" : "weak" };
    });
  }
  var DG_LAB = { none: "아직 안 풀었어요", ing: "진단하는 중", good: "탄탄해요", mid: "조금 더", weak: "보충이 필요해요" };
  function basicNext(D) {
    var todo = D.filter(function (x) { return x.st === "none" || x.st === "ing"; });
    if (todo.length) return { t: "먼저 진단을 마치세요", d: "‘" + todo[0].a.name + "’ 1단계 " + (todo[0].s[0].n - todo[0].s[0].done) + "문제가 남았습니다. 영역마다 1단계를 다 풀어야 어디가 약한지 알 수 있습니다." + (todo.length > 1 ? " (진단이 남은 영역 " + todo.length + "개)" : ""), b: [["#/basic/" + todo[0].a.id + "/1", todo[0].a.name + " 1단계 풀기", 1]] };
    var ord = D.filter(function (x) { return x.st === "weak"; }).sort(function (x, y) { return x.s[0].ok - y.s[0].ok; }).concat(D.filter(function (x) { return x.st === "mid"; }));
    var w = ord.filter(function (x) { return x.s[1].done < x.s[1].n; })[0];
    if (w) return { t: "‘" + w.a.name + "’부터 보충하세요", d: "1단계에서 " + w.s[0].n + "문제 가운데 " + w.s[0].ok + "문제를 맞혔습니다. 틀린 문제의 해설을 다시 읽고 2단계를 풀어 보세요." + (AREA_CU[w.a.id] ? " 개념이 흐릿하면 이어진 ‘공통국어 따라잡기’ 단원의 개념 정리부터 읽습니다." : ""),
      b: [["#/basic/" + w.a.id + "/2", w.a.name + " 2단계 풀기", 1], ["#/wrong", "오답 노트"]], cu: AREA_CU[w.a.id] };
    var n2 = D.filter(function (x) { return x.s[1].done < x.s[1].n; })[0];
    if (n2) return { t: "2단계로 올라가세요", d: "1단계 진단을 모두 마쳤습니다. ‘" + n2.a.name + "’ 2단계를 풀어 보세요.", b: [["#/basic/" + n2.a.id + "/2", n2.a.name + " 2단계 풀기", 1]] };
    var n3 = D.filter(function (x) { return x.s[2].done < x.s[2].n; })[0];
    if (n3) return { t: "실전 기출로 확인하세요", d: "1·2단계를 모두 풀었습니다. ‘" + n3.a.name + "’ 3단계 학력평가 문항으로 실제 시험에서도 풀리는지 확인합니다.", b: [["#/basic/" + n3.a.id + "/3", n3.a.name + " 3단계 풀기", 1]] };
    return { t: "모든 단계를 풀었습니다", d: "틀린 문제는 오답 노트에서 다시 풀고, ‘공통국어 따라잡기’ 단원으로 넘어가세요.", b: [["#/wrong", "오답 노트", 1], ["#/basic", "공통국어 따라잡기"]] };
  }
  function viewBasicMe() {
    document.title = "내 진단 결과 · 국어의 모든 것";
    var D = basicDiag(), nx = basicNext(D), sk = todayStreak(), cnt = { good: 0, mid: 0, weak: 0, fin: 0 };
    D.forEach(function (x) { if (cnt[x.st] != null) { cnt[x.st]++; cnt.fin++; } });
    var cell = function (s) { return '<td><div class="dg-c">' + cellsHtml(s.cells) + '<span class="small">' + (s.done ? s.ok + " / " + s.n : "–") + "</span></div></td>"; };
    var html = '<main class="wrap"><div class="crumbs"><a href="#/">홈</a><i>›</i><a href="#/basic">기초학력</a><i>›</i>내 진단 결과</div><h1 class="title">내 진단 결과</h1>' +
      '<div class="grid g4 dg-stats"><div class="stat"><div class="v">' + cnt.fin + ' <small>/ ' + D.length + '</small></div><div class="l">진단을 마친 영역</div></div><div class="stat"><div class="v">' + cnt.good + '</div><div class="l">탄탄한 영역</div></div><div class="stat"><div class="v">' + cnt.weak + '</div><div class="l">보충이 필요한 영역</div></div><div class="stat"><div class="v">' + sk + ' <small>일</small></div><div class="l">오늘의 5문항 이어서</div></div></div>' +
      '<section class="dg-next"><h2>' + esc(nx.t) + '</h2><div class="cu-go">' + nx.b.map(function (b) { return '<a class="btn ' + (b[2] ? "dark" : "line") + '" href="' + b[0] + '">' + esc(b[1]) + "</a>"; }).join("") + (nx.cu && window.BASIC.units ? cuLinkBtns(nx.cu) : "") + "</div></section>" +
      '<h2 class="h2">영역별 결과</h2><div class="scroll"><table class="tbl dg-t"><thead><tr><th>영역</th><th>진단</th><th>1단계</th><th>2단계</th><th>3단계</th><th></th></tr></thead><tbody>' +
      D.map(function (x) {
        var lv = x.s[0].done < x.s[0].n ? 1 : x.s[1].done < x.s[1].n ? 2 : 3;
        return '<tr><td><a href="#/basic/' + x.a.id + '/1"><b>' + esc(x.a.name) + '</b></a></td><td><span class="dg-chip ' + x.st + '">' + DG_LAB[x.st] + "</span></td>" + cell(x.s[0]) + cell(x.s[1]) + cell(x.s[2]) + '<td><a class="btn sm line" href="#/basic/' + x.a.id + "/" + lv + '">' + lv + "단계 풀기</a></td></tr>";
      }).join("") + '</tbody></table></div><p class="muted small dg-key">' + cellsHtml(["o"]) + " 맞힘 " + cellsHtml(["x"]) + " 틀림 " + cellsHtml([""]) + " 아직 안 풂 · 기록은 이 기기에 저장됩니다.</p>" +
      '<div class="basic-next"><a class="btn line" href="#/basic">기초학력</a><a class="btn dark" href="#/basic/today">오늘의 5문항 →</a></div></main>';
    h(shell("basic", html));
  }
  function viewBasic(aid, lv) {
    document.title = "기초학력 · 국어의 모든 것";
    h(shell("basic", '<main class="wrap"><div class="loading">불러오는 중…</div></main>'));
    loadBasic().then(function () {
      if (aid === "today") return viewBasicToday();
      if (aid === "me") return viewBasicMe();
      var B = window.BASIC, grp = CU_GS.filter(function (x) { return x[0] === aid && cuGrp(x[1]).length; })[0], a = aid && !grp ? basicArea(aid) : null;
      var crumbs = '<div class="crumbs"><a href="#/">홈</a><i>›</i>' + (a ? '<a href="#/basic">기초학력</a><i>›</i>' + esc(a.name) : "기초학력") + "</div>";
      if (!a) {
        var gt = [["", "영역별"]].concat(CU_GS.filter(function (x) { return cuGrp(x[1]).length; }).map(function (x) { return [x[0], x[2]]; }));
        var html = '<main class="wrap">' + crumbs + '<h1 class="title">기초학력</h1>' + todayEntry() +
          '<nav class="sp-tabs">' + gt.map(function (x) { return '<a href="#/basic' + (x[0] ? "/" + x[0] : "") + '"' + (x[0] === (grp ? grp[0] : "") ? ' class="on"' : "") + ">" + x[1] + "</a>"; }).join("") + "</nav>" +
          '<div class="grid g4">' + (grp ? cuGrp(grp[1]).map(cuCard) : B.areas.map(basicCard)).join("") + "</div></main>";
        return h(shell("basic", html));
      }
      if (a.unit) {
        var asgU = /(?:^|&)asg=1/.test(location.hash.split("?")[1] || ""), isQ = lv === "q" || asgU;   /* v186: 개념과 문제를 나눈다(선생님 화면의 '과제 만들기'에서 온 주소는 문제 쪽) */
        var keysU = a.sets["1"] || [], htmlU = '<main class="wrap">' + cuHead(a, isQ);
        if (!isQ) return h(shell("basic", htmlU + cuBody(a) + cuFoot(a) + "</main>"));
        var segsU = [], curU = null;
        keysU.forEach(function (k) {
          var it = basicItem(k);
          if (it.pid) { if (curU && curU.pid === it.pid) curU.items.push(it); else { curU = { pid: it.pid, items: [it] }; segsU.push(curU); } }
          else { curU = null; segsU.push({ pid: null, items: [it] }); }
        });
        segsU.forEach(function (sg) {
          var q = sg.items.map(basicSummary).join("");
          if (sg.pid) { var p = B.passages[sg.pid]; htmlU += '<section class="hp-set"><div class="hp-p"><div class="hp-ph fav"><span>' + esc(p.title) + "</span>" + fav("hak", "basic:" + sg.pid) + '</div><div class="ptext' + (p.poem ? " poem" : "") + '">' + bank(speakers(p.text)) + '</div></div><div class="hp-items">' + q + "</div></section>"; }
          else htmlU += '<section class="hp-solo">' + q + "</section>";
        });
        h(shell("basic", htmlU + cuFoot(a, 1) + "</main>"));
        $app.querySelectorAll(".kq").forEach(function (d) { openKq(d); });
        var abU = $app.querySelector("[data-asg]"); if (abU) abU.onclick = function () { asgGo(asgFromKeys(keysU), cuNo(a) + " 문항", { title: "공통국어 따라잡기 " + cuNo(a), msg: "‘불휘 기픈 남ᄀᆞᆫ’ 기초학력 증진의 ‘공통국어 따라잡기 " + cuNo(a) + "’에서 개념 정리를 먼저 읽고 풀어 보세요." }); };
        return;
      }
      lv = Number(lv) || 1; if (lv < 1 || lv > 3) lv = 1;
      var keys = a.sets[String(lv)] || [];
      var head = '<main class="wrap">' + crumbs + '<h1 class="title">' + esc(a.name) + "</h1>" +
        '<nav class="sp-tabs">' + B.levels.map(function (l) { return '<a href="#/basic/' + a.id + "/" + l.lv + '"' + (l.lv === lv ? ' class="on"' : "") + ">" + esc(l.name) + " <small>" + esc(l.title) + '</small></a>'; }).join("") + '<span class="sp"></span>' + trBtn("ar|" + a.id + "|" + lv, a.name + " " + lv + "단계") + "</nav>" +
        (lv === 1 && vz(((window.VIZ || {}).area || {})[a.id]) ? '<div class="vz-one">' + vizFig(VIZ.area[a.id], 1) + "</div>" : "");
      var cuB = B.units && AREA_CU[a.id] ? cuLinkBtns(AREA_CU[a.id]) : "";
      var foot = cuB ? '<div class="cu-rel"><div class="cu-go"><b>개념 보기</b>' + cuB + "</div></div>" : "";
      if (lv < 3) {
        var segs = [], cur = null;
        keys.forEach(function (k) {
          var it = basicItem(k);
          if (it.pid) { if (cur && cur.pid === it.pid) cur.items.push(it); else { cur = { pid: it.pid, items: [it] }; segs.push(cur); } }
          else { cur = null; segs.push({ pid: null, items: [it] }); }
        });
        var html2 = head;
        segs.forEach(function (sg) {
          var q = sg.items.map(basicSummary).join("");
          if (sg.pid) { var p = B.passages[sg.pid]; html2 += '<section class="hp-set"><div class="hp-p"><div class="hp-ph fav"><span>' + esc(p.title) + "</span>" + fav("hak", "basic:" + sg.pid) + '</div><div class="ptext' + (p.poem ? " poem" : "") + '">' + bank(p.text) + '</div></div><div class="hp-items">' + q + "</div></section>"; }
          else html2 += '<section class="hp-solo">' + q + "</section>";
        });
        h(shell("basic", html2 + foot + basicNav(a, lv) + "</main>"));
        $app.querySelectorAll(".kq").forEach(function (d) { openKq(d); });
        return;
      }
      /* 3단계: 학력평가 문항(같은 지문은 한 묶음) */
      HP.load().then(function () { return HP.loadFor(keys); }).then(function () {
        var segs = [], byP = {};
        keys.forEach(function (k) { var it = HP.item(k), pk = it.passage ? it.passage.key : null; if (pk && byP[pk]) { byP[pk].items.push(it); return; } var g = { p: it.passage, items: [it] }; segs.push(g); if (pk) byP[pk] = g; });
        var html3 = head;
        segs.forEach(function (sg) {
          html3 += sg.p ? '<section class="hp-set"><div class="hp-p pfig-wrap">' + hpHead(sg.p) + hpPassageHtml(sg.p, sg.p.range + "번 지문") + '</div><div class="hp-items">' + hpItemsHtml(sg.items) + "</div></section>" :
            '<section class="hp-solo">' + hpItemsHtml(sg.items) + "</section>";
        });
        h(shell("basic", html3 + foot + basicNav(a, lv) + "</main>"));
        bindPfig($app);
        $app.querySelectorAll(".kq").forEach(function (d) { openKq(d); });
      }).catch(function (e) { toast(e.message); });
    }).catch(function (e) { toast(e.message); });
  }
  function basicNav(a, lv) {
    var B = window.BASIC, i = B.areas.indexOf(a), nx = lv < 3 ? "#/basic/" + a.id + "/" + (lv + 1) : (B.areas[i + 1] ? "#/basic/" + B.areas[i + 1].id + "/1" : "#/basic");
    return '<div class="basic-next"><a class="btn line" href="#/basic">영역 목록</a><a class="btn dark" href="' + nx + '">' + (lv < 3 ? (lv + 1) + "단계로 →" : (B.areas[i + 1] ? esc(B.areas[i + 1].name) + " 1단계로 →" : "처음으로")) + "</a></div>";
  }

  /* ───────── 학력평가: 회차 목록 · 시험지 ───────── */
  function viewHpList(g) {
    document.title = "고" + g + " 학력평가 · 국어의 모든 것";
    var head = '<main class="wrap"><div class="crumbs"><a href="#/">홈</a><i>›</i><a href="#/practice">문제</a><i>›</i>고' + g + ' 학력평가</div><h1 class="title">고' + g + " 학력평가</h1>";
    h(shell("practice", head + '<div class="kq-empty">불러오는 중…</div></main>'));
    HP.load().then(function () {
      var L = HP.exams(g).filter(function (e) { return !(g === 1 && e.m === 3); });
      var years = [], months = [];
      L.forEach(function (e) { if (years.indexOf(e.y) < 0) years.push(e.y); if (months.indexOf(e.m) < 0) months.push(e.m); });
      years.sort(function (a, b) { return b - a; }); months.sort(function (a, b) { return a - b; });
      var t = '<div class="scroll"><table class="tbl hp-tbl"><thead><tr><th>연도</th>' + months.map(function (m) { return "<th>" + m + "월</th>"; }).join("") + "</tr></thead><tbody>" +
        years.map(function (y) {
          return "<tr><td><b>" + y + "</b></td>" + months.map(function (m) {
            var e = L.filter(function (x) { return x.y === y && x.m === m; })[0];
            return "<td>" + (e ? '<a class="btn sm line" href="#/hp/' + g + "/" + e.id + '">' + m + "월" + (e.nf ? " <small>새 체제</small>" : "") + "</a>" : '<span class="muted">-</span>') + "</td>";
          }).join("") + "</tr>";
        }).join("") + "</tbody></table></div>";
      var note = g === 1 ? '<p class="muted small">고1 3월 학력평가는 중학교 성취기준에 해당해 <a href="#/subject/ms-korean">중학교</a> 주제의 심화·발전 단계에 넣었습니다.</p>' : "";
      h(shell("practice", head + t + note + '<p class="muted small">새 체제: 2028학년도 수능(선택 과목 없음)과 같은 문항 배치</p></main>'));
    }).catch(function (e) { toast(e.message); });
  }
  function viewHpExam(id) {
    HP.load().then(function () { return HP.exam(id) ? HP.loadText(id) : null; }).then(function () {
      var e = HP.exam(id); if (!e) return notFound();
      document.title = HP.name(e) + " · 국어의 모든 것";
      var qm = /(?:^|&)s=([^&]*)/.exec(location.hash.split("?")[1] || ""), qs = qm ? decodeURIComponent(qm[1]) : "", sel = e.g === 3 ? (qs === "언매" ? "언매" : "화작") : "";   /* v177: ?asg=1 이 붙어도 */
      var html = '<main class="wrap"><div class="crumbs"><a href="#/">홈</a><i>›</i><a href="#/practice">문제</a><i>›</i><a href="#/hp/' + e.g + '">고' + e.g + " 학력평가</a><i>›</i>" + e.y + "년 " + e.m + "월</div>" +
        '<h1 class="title">' + esc(HP.name(e)) + "</h1><p class=\"muted small\">" + esc(e.org) + " 주관 · 원본 문제지에서 글자로 옮김(그림·표는 원본 그림)" + (e.nf ? " · 새 체제(2028학년도 수능 배치)" : "") + "</p>";
      if (e.g === 3) html += '<nav class="area-tabs"><a href="#/hp/3/' + id + '?s=화작"' + (sel === "화작" ? ' class="on"' : "") + '>화법과 작문</a><a href="#/hp/3/' + id + '?s=언매"' + (sel === "언매" ? ' class="on"' : "") + ">언어와 매체</a></nav>";
      var skip = sel === "화작" ? "언어와 매체" : sel === "언매" ? "화법과 작문" : null;
      /* 지문 묶음: 왼쪽 지문(따라 내려옴), 오른쪽 문항 — 지문은 한 번만 */
      var segs = [], cur = null;
      e.order.forEach(function (k) {
        if (skip && k.indexOf("||" + skip + "||") > 0) return;
        if (/~/.test(k.split("||")[2])) { cur = { p: HP.passage(k), items: [] }; segs.push(cur); return; }
        var it = HP.item(k);
        if (cur && it.range && cur.p.range === it.range) cur.items.push(it);
        else if (it.passage && it.passage.isNote) {
          if (cur && cur.p.key === it.passage.key) cur.items.push(it);
          else { cur = { p: it.passage, items: [it] }; segs.push(cur); }
        }
        else { cur = null; segs.push({ p: null, items: [it] }); }
      });
      segs.forEach(function (sg) {
        var q = sg.p && sg.p.isNote ? sg.items.map(function (it) { return kqSummary(it).replace('<details class="kq"', '<details class="kq hp-exam" open'); }).join("") : hpItemsHtml(sg.items);
        html += sg.p ? '<section class="hp-set"><div class="hp-p pfig-wrap">' + hpHead(sg.p) + hpPassageHtml(sg.p, sg.p.range + "번 지문") + '</div><div class="hp-items">' + q + "</div></section>" :
          '<section class="hp-solo">' + q + "</section>";
      });
      if (asgCan()) html = html.replace("</h1>", '</h1><div class="asg-bar"><button type="button" class="btn sm line" data-asg>이것만 과제로 내기</button>' + trBtn("hp|" + e.id + "|" + sel, e.y + "년 " + e.m + "월 고" + e.g + (sel ? "(" + sel + ")" : "")) + "</div>");
      h(shell("practice", html + "</main>"));
      bindPfig($app);
      $app.querySelectorAll(".kq").forEach(function (d) { d.addEventListener("toggle", function () { if (d.open) openKq(d); }); openKq(d); });
      var ab = $app.querySelector("[data-asg]");
      if (ab) ab.onclick = function () { asgGo(asgFromKeys(hpKeys(e, sel)), "이 시험지", { title: e.y + "년 " + e.m + "월 고" + e.g + " 학력평가" + (sel ? "(" + sel + ")" : "") }); };
    }).catch(function (er) { toast(er.message); });
  }


  /* ───────── v130: 지문 즐겨찾기 ─────────
     별(☆)을 누른 지문이 모인다. 줄을 누르면 그 지문과 문항만 열린다.
     갈래: hak = 학력평가 지문(회차||영역||범위)·기초학력 지문(basic:지문 이름), sn = 평가원 기출 지문(수능 화면의 즐겨찾기와 같은 자리) */
  var favBy = "new";
  (function () {
    var c = document.createElement("style"); c.id = "v130-fav";
    c.textContent =
      ".hp-ph.fav{display:flex;align-items:flex-start;justify-content:space-between;gap:10px}.hp-ph.fav>span{min-width:0}.hp-ph .kfav{font-weight:500}" +
      ".kfav-n{display:inline-block;margin-left:6px;min-width:18px;padding:0 6px;border-radius:999px;background:var(--brand,#2F4F7F);color:#fff;font-size:11px;font-weight:700;line-height:18px;text-align:center;vertical-align:1px}" +
      ".favl{list-style:none;margin:18px 0 0;padding:0;border-top:1px solid var(--line,#E7E7E4)}" +
      ".favl li{display:flex;align-items:center;gap:8px;border-bottom:1px solid var(--line,#E7E7E4)}" +
      ".favr{flex:1;min-width:0;display:grid;grid-template-columns:132px 64px minmax(0,1fr);gap:12px;align-items:center;padding:14px 8px;color:inherit;text-decoration:none}" +
      ".favr:hover{background:var(--paper-2,#F5F5F3)}" +
      ".favr .fa b{display:block;font-size:14.5px;font-weight:700}.favr .fa small{display:block;font-size:12.5px;color:var(--text-faint,#9A9A95)}" +
      ".favr .fb{font-size:13.5px;color:var(--brand,#2F4F7F);white-space:nowrap}" +
      ".favr .fc b{display:block;font-size:15px;font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.favr .fc small{display:block;font-size:12.5px;color:var(--text-faint,#9A9A95);margin-top:2px}" +
      ".favl .kfav{margin-right:6px}" +
      ".fav-top{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;flex-wrap:wrap}.fav-top .title{margin-bottom:6px}" +
      ".fav-sort{font-size:13px;color:var(--text-sub,#62625E);display:flex;align-items:center;gap:6px;white-space:nowrap}.fav-sort select{font:inherit;padding:6px 10px;border:1px solid var(--line,#E7E7E4);border-radius:10px;background:var(--surface,#fff);color:inherit}" +
      ".fav-empty{margin-top:18px;padding:26px 18px;border:1px solid var(--line,#E7E7E4);color:var(--text-sub,#62625E);font-size:14.5px;line-height:1.7}.fav-empty b{display:block;color:var(--text,#262625);font-size:16px;margin-bottom:4px}" +
      ".fav-one{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:0 0 4px}" +
      "@media (max-width:640px){.favr{grid-template-columns:minmax(0,1fr);gap:2px;padding:12px 6px}.favr .fa b,.favr .fa small{display:inline;margin-right:6px}}";
    document.head.appendChild(c);
    if (window.KFAV) KFAV.use("hak", "sn");
    document.addEventListener("kfav:change", function () { if (/^#\/fav\/?$/.test(location.hash) && dataReady) favPaint(); });
  })();
  function favSnip(t) { t = plain(String(t || "")).replace(/<[^>]*>/g, " ").replace(/[-]/g, "").replace(/\s+/g, " ").trim(); return t.length > 64 ? t.slice(0, 64) + "…" : t; }
  function favWhen(ns, k) { var d = new Date(KFAV.at(ns, k)); return (d.getMonth() + 1) + "." + d.getDate() + ". 넣음"; }
  function basicWhere(pid) {   /* 기초학력 지문이 쓰인 영역·단계 */
    var B = window.BASIC, out = null;
    (B.areas || []).concat(B.units || []).forEach(function (a) { ["1", "2"].forEach(function (lv) { (a.sets[lv] || []).forEach(function (k) { if (!out && B.items[k] && B.items[k].p === pid) out = { a: a, lv: Number(lv) }; }); }); });
    return out;
  }
  function favRows() {
    var out = [];
    KFAV.keys("hak").forEach(function (k) {
      if (k.indexOf("basic:") === 0) {
        var bp = window.BASIC && BASIC.passages[k.slice(6)], w = bp && basicWhere(k.slice(6)); if (!bp || !w) return;
        out.push({ ns: "hak", k: k, a: "기초학력", a2: basicLab(w.a, w.lv), b: "", t: bp.title, s: favSnip(bp.text), rank: 0 }); return;
      }
      var e = HP.ready() && HP.exam(k.split("||")[0]); if (!e || !HP.has(k)) return;
      var p = HP.passage(k), ks = HP.itemsOf(k), i0 = ks.length ? HP.item(ks[0]) : null, ar = k.split("||")[1];
      out.push({ ns: "hak", k: k, a: e.y + "년 " + e.m + "월", a2: "고" + e.g + " 학력평가", b: "[" + p.range + "]", t: favSnip(p.text) || p.head, s: [(i0 && i0.kind) || (ar === "국어" || ar === "공통" ? "" : ar), "문항 " + ks.length + "개"].filter(Boolean).join(" · "), rank: e.y * 100 + e.m });
    });
    KFAV.keys("sn").forEach(function (k) {
      var f = Kichul.ready() ? Kichul.passageInfo(k) : null; if (!f) return;
      out.push({ ns: "sn", k: k, a: f.exam.replace("학년도 ", " ").replace("대학수학능력시험", "수능").replace("모의평가", "모평"), a2: "평가원 기출", b: "[" + f.range + "]", t: f.topic || (f.area + " 지문"), s: [f.area, (f.works || []).join(" / "), "문항 " + f.keys.length + "개"].filter(Boolean).join(" · "), rank: f.rank });
    });
    if (favBy === "exam") out.sort(function (x, y) { return y.rank - x.rank || (x.k < y.k ? -1 : 1); });
    else out.sort(function (x, y) { return KFAV.at(y.ns, y.k) - KFAV.at(x.ns, x.k); });
    return out;
  }
  function favPaint(loading) {
    var rows = favRows(), n = KFAV.count("hak sn");
    var html = '<main class="wrap"><div class="crumbs"><a href="#/">홈</a><i>›</i><a href="#/practice">문제</a><i>›</i>지문 즐겨찾기</div>' +
      '<div class="fav-top"><div><h1 class="title">지문 즐겨찾기</h1><p class="sub">' + (rows.length ? "지문 " + rows.length + "개 · 줄을 누르면 그 지문과 문항만 열립니다." : "자주 볼 지문을 모아 두는 곳입니다.") + "</p></div>" +
      (rows.length > 1 ? '<label class="fav-sort">차례 <select id="favBy"><option value="new"' + (favBy === "new" ? " selected" : "") + '>넣은 순</option><option value="exam"' + (favBy === "exam" ? " selected" : "") + ">최신 시험 순</option></select></label>" : "") + "</div>";
    if (rows.length) html += '<ul class="favl">' + rows.map(function (r) {
      return '<li><a class="favr" href="#/fav/' + r.ns + "/" + encodeURIComponent(r.k) + '" title="이 지문과 문항만 엽니다"><span class="fa"><b>' + esc(r.a) + "</b><small>" + esc(r.a2) + '</small></span><span class="fb">' + esc(r.b) + '</span><span class="fc"><b>' + esc(r.t) + "</b><small>" + esc([r.s, favWhen(r.ns, r.k)].filter(Boolean).join(" · ")) + "</small></span></a>" + KFAV.btn(r.ns, r.k, "", "ico") + "</li>";
    }).join("") + "</ul>";
    else html += loading && n ? '<div class="kq-empty">불러오는 중…</div>' :
      '<div class="fav-empty"><b>아직 즐겨찾기한 지문이 없습니다.</b>학력평가 시험지나 주제 학습·기초학력 문제의 지문 머리에 있는 ‘☆ 즐겨찾기’를 누르면 여기에 모입니다.</div>';
    html += '<p class="kfav-note">' + esc(KFAV.note("hak sn")) + "</p></main>";
    h(shell("fav", html));
    var sel = document.getElementById("favBy"); if (sel) sel.onchange = function () { favBy = sel.value; favPaint(); };
  }
  function viewFav(ns, key) {
    if (!window.KFAV) return notFound();
    if (ns && key) return viewFavOne(ns, key);
    document.title = "지문 즐겨찾기 · 국어의 모든 것";
    var hk = KFAV.keys("hak"), need = [], q = function (p) { return p.then(null, function () { return null; }); };
    need.push(q(HP.load().then(function () { return HP.loadFor(hk.filter(function (k) { return k.indexOf("basic:") !== 0 && HP.has(k); })); })));
    if (hk.some(function (k) { return k.indexOf("basic:") === 0; })) need.push(q(loadBasic()));
    if (KFAV.keys("sn").length) need.push(q(Kichul.load()));
    favPaint(true);
    Promise.all(need).then(function () { if (/^#\/fav\/?$/.test(location.hash)) favPaint(); });
  }
  /* 그 지문과 문항만 */
  function viewFavOne(ns, key) {
    var head = function (name, sub) {
      return '<main class="wrap"><div class="crumbs"><a href="#/">홈</a><i>›</i><a href="#/practice">문제</a><i>›</i><a href="#/fav">지문 즐겨찾기</a><i>›</i>' + esc(name) + '</div><h1 class="title">' + esc(name) + '</h1>' +
        '<div class="fav-one"><a class="btn sm line" href="#/fav">← 즐겨찾기로</a>' + (sub || "") + "</div>";
    };
    var done = function (active, html) {
      h(shell(active, html + "</main>")); bindPfig($app);
      $app.querySelectorAll(".kq").forEach(function (d) { d.addEventListener("toggle", function () { if (d.open) openKq(d); }); openKq(d); });
    };
    h(shell("fav", '<main class="wrap"><div class="loading">불러오는 중…</div></main>'));
    if (ns === "hak" && key.indexOf("basic:") === 0) return loadBasic().then(function () {
      var B = window.BASIC, pid = key.slice(6), p = B.passages[pid], w = p && basicWhere(pid); if (!p || !w) return notFound();
      document.title = p.title + " · 지문 즐겨찾기";
      var its = (w.a.sets[String(w.lv)] || []).map(basicItem).filter(function (it) { return it && it.pid === pid; });
      done("fav", head(p.title, '<a class="btn sm line" href="#/basic/' + w.a.id + "/" + w.lv + '">' + esc(w.a.name) + " " + w.lv + "단계 전체 보기</a>") +
        '<section class="hp-set"><div class="hp-p"><div class="hp-ph fav"><span>' + esc(p.title) + "</span>" + fav("hak", key) + '</div><div class="ptext' + (p.poem ? " poem" : "") + '">' + bank(p.text) + '</div></div><div class="hp-items">' + its.map(basicSummary).join("") + "</div></section>");
    }).catch(function (e) { toast(e.message); });
    if (ns === "hak") return HP.load().then(function () { return HP.has(key) ? HP.loadText(key.split("||")[0]) : null; }).then(function () {
      if (!HP.has(key)) return notFound();
      var e = HP.exam(key.split("||")[0]), p = HP.passage(key), ar = key.split("||")[1], name = HP.name(e) + " [" + p.range + "]";
      document.title = name + " · 지문 즐겨찾기";
      done("fav", head(name, '<a class="btn sm line" href="#/hp/' + e.g + "/" + e.id + (e.g === 3 && (ar === "언어와 매체" || ar === "화법과 작문") ? "?s=" + (ar === "언어와 매체" ? "언매" : "화작") : "") + '">이 회차 전체 보기</a>') +
        '<section class="hp-set"><div class="hp-p pfig-wrap">' + hpHead(p) + hpPassageHtml(p, p.range + "번 지문") + '</div><div class="hp-items">' + hpItemsHtml(HP.itemsOf(key).map(HP.item)) + "</div></section>");
    }).catch(function (er) { toast(er.message); });
    if (ns === "sn") return Kichul.load().then(function () {
      var f = Kichul.passageInfo(key); if (!f) return notFound();
      var name = f.exam.replace("대학수학능력시험", "수능") + " [" + f.range + "]", it0 = Kichul.item(f.keys[0]), P = it0.passage, ptxt = bankBr(P.text, P.brackets);
      document.title = name + " · 지문 즐겨찾기";
      var left = P.fig ? '<div class="pfig-bar"><span>원본 문제지 그림</span>' + (P.text ? '<button type="button" class="btn sm line" data-pfig>글자로 보기</button>' : "") + "</div>" +
        '<div class="ptext pfig">' + figImgs(P.fig, f.range + "번 지문") + "</div>" + (P.text ? '<div class="ptext hidden" data-ptext>' + ptxt + "</div>" : "") : '<div class="ptext">' + ptxt + "</div>";
      done("fav", head(name, '<a class="btn sm line" href="/suneung-korean/suneung.html">수능 화면으로</a>') +
        '<section class="hp-set"><div class="hp-p pfig-wrap"><div class="hp-ph fav"><span>[' + esc(f.range) + "] " + esc(f.topic || "지문") + "</span>" + fav("sn", key) + "</div>" + left + '</div><div class="hp-items">' +
        f.keys.map(function (k) { return kqSummary(Kichul.item(k)).replace('<details class="kq"', '<details class="kq hp-exam no-p" open'); }).join("") + "</div></section>");
    }).catch(function (e) { toast(e.message); });
    return notFound();
  }

  /* ───────── v132: 담아서 모아 풀기 ─────────
     문항 아래 '＋ 담기'로 여러 회차·주제의 문항을 모은다(이 기기에, 아이디마다 따로). 아래 띠의 '모아 풀기'를 누르면 한 화면에서 풀고,
     답을 모두 고른 뒤 맨 아래 '채점하기'를 눌러야 채점된다(다른 단계의 모아 풀기와 같다). 같은 지문의 문항은 지문 옆에 모은다 */
  /* v135: 아이디에 저장 — KFAV(fav.js) 틀로 users/{uid}.fav.mkbk(차례 = 담은 차례). 이 기기에 담아 둔 것은 처음 열 때 아이디로 옮긴다 */
  var BKNS = "mkbk";
  function bkOnId() { return !!(window.KFAV && KFAV.user() && KFAV.put); }
  function bkKey() { return "kme.bk:" + ((window.KFAV && KFAV.user()) || "_"); }
  function bkLoad() {
    var a; try { a = JSON.parse(localStorage.getItem(bkKey()) || "[]"); a = Array.isArray(a) ? a : []; } catch (e) { a = []; }
    if (!bkOnId()) return a;
    KFAV.use(BKNS);
    if (a.length) { KFAV.order(BKNS, KFAV.list(BKNS).concat(a.filter(function (k) { return !KFAV.has(BKNS, k); }))); try { localStorage.removeItem(bkKey()); } catch (e) {} }
    return KFAV.list(BKNS);
  }
  var BK = bkLoad(), bkUser = bkKey(), bkBar = null, bkArm = 0;
  function bkSave() { if (bkOnId()) { KFAV.order(BKNS, BK); return; } try { localStorage.setItem(bkKey(), JSON.stringify(BK)); } catch (e) {} }
  document.addEventListener("kfav:change", function (e) {
    var ns = (e.detail && e.detail.ns) || ""; if (!bkOnId() || (ns && ns !== BKNS)) return;
    var nb = KFAV.list(BKNS); if (nb.join("|") === BK.join("|")) return;
    BK = nb; bkPaint(); if (/^#\/set/.test(location.hash)) route();
  });
  function bkBtn(key) { var on = BK.indexOf(key) >= 0; return '<button type="button" class="btn sm line bk1' + (on ? " on" : "") + '" data-bk="' + esc(key) + '" title="담아 두면 여러 문항을 한 화면에서 모아 풉니다">' + (on ? "✓ 담음" : "＋ 담기") + "</button>"; }
  function bkPaint() {
    if (bkKey() !== bkUser) { bkUser = bkKey(); BK = bkLoad(); }   /* 아이디가 바뀌면 그 아이디의 것 */
    document.querySelectorAll("[data-bk]").forEach(function (b) { var on = BK.indexOf(b.getAttribute("data-bk")) >= 0, t = on ? "✓ 담음" : "＋ 담기"; if (b.textContent !== t) b.textContent = t; b.classList.toggle("on", on); });
    if (!bkBar) {
      bkBar = document.createElement("div"); bkBar.className = "bk1-bar"; bkBar.setAttribute("role", "region"); bkBar.setAttribute("aria-label", "담은 문항");
      bkBar.innerHTML = '<span>담은 문항 <b id="bk1N">0</b>개</span><a href="#/set">모아 풀기</a><button type="button" id="bk1X">비우기</button>';
      document.body.appendChild(bkBar);
      bkBar.querySelector("#bk1X").onclick = function () { var x = this; if (bkArm && Date.now() - bkArm < 3000) { BK = []; bkSave(); bkArm = 0; x.textContent = "비우기"; bkPaint(); return; } bkArm = Date.now(); x.textContent = "한 번 더 누르면 비웁니다"; setTimeout(function () { if (bkArm) { bkArm = 0; x.textContent = "비우기"; } }, 3000); };
    }
    bkBar.querySelector("#bk1N").textContent = BK.length;
    bkBar.classList.toggle("show", BK.length > 0 && !/^#\/set/.test(location.hash));
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-bk]"); if (!b) return;
    var k = b.getAttribute("data-bk"), i = BK.indexOf(k); if (i >= 0) BK.splice(i, 1); else BK.push(k);
    bkSave(); bkPaint();
  });
  window.addEventListener("hashchange", function () { setTimeout(bkPaint, 0); });
  window.addEventListener("load", function () { setTimeout(bkPaint, 600); });
  (function () {
    var c = document.createElement("style"); c.id = "v132-set";
    c.textContent =
      ".btn.bk1.on{color:var(--brand,#2F4F7F);border-color:var(--brand,#2F4F7F);background:var(--brand-soft,#ECEEF1);font-weight:700}" +
      ".bk1-bar{position:fixed;left:50%;bottom:20px;transform:translate(-50%,160%);z-index:60;display:flex;align-items:center;gap:12px;padding:9px 10px 9px 20px;border-radius:999px;background:rgba(38,38,37,.94);color:#fff;box-shadow:0 14px 34px rgba(0,0,0,.22);transition:transform .4s cubic-bezier(.2,.7,.2,1);font-size:14.5px;font-weight:600;white-space:nowrap}" +
      ".bk1-bar.show{transform:translate(-50%,0)}.bk1-bar b{font-variant-numeric:tabular-nums}" +
      ".bk1-bar a,.bk1-bar button{border:0;border-radius:999px;padding:8px 16px;background:#fff;color:#1d1d1f;font:inherit;font-weight:700;font-size:14px;cursor:pointer;text-decoration:none}" +
      ".bk1-bar button{background:transparent;color:#fff;border:1px solid rgba(255,255,255,.45);font-weight:500}" +
      "@media (max-width:760px){.bk1-bar{bottom:84px;gap:8px;padding:8px 8px 8px 16px;font-size:13.5px}.bk1-bar a,.bk1-bar button{padding:7px 12px;font-size:13px}}" +
      ".set-run .kq [data-grade]{display:none}" +
      ".set-foot{position:sticky;bottom:0;z-index:5;display:flex;justify-content:center;align-items:center;gap:12px;flex-wrap:wrap;margin-top:22px;padding:12px 0;background:var(--bg,#FEFEFD);border-top:1px solid var(--line,#E7E7E4);font-size:14.5px;color:var(--text-sub,#62625E)}" +
      ".set-foot b{color:var(--text,#262625)}" +
      "@media print{.bk1-bar,.set-foot{display:none!important}}";
    document.head.appendChild(c);
  })();
  function viewSet() {
    document.title = "모아 풀기 · 국어의 모든 것";
    bkPaint();
    var keys = BK.slice(), q = function (pr) { return pr.then(null, function () { return null; }); }, need = [];
    var head = function (sub) { return '<main class="wrap set-run"><div class="crumbs"><a href="#/">홈</a><i>›</i><a href="#/practice">문제</a><i>›</i>모아 풀기</div><h1 class="title">모아 풀기</h1><p class="sub">' + sub + "</p>"; };
    if (!keys.length) return h(shell("set", head("여러 문항을 모아 한 화면에서 푸는 곳입니다.") + '<div class="fav-empty"><b>담은 문항이 없습니다.</b>문항 아래의 ‘＋ 담기’를 누르면 여기에 모입니다.</div></main>'));
    h(shell("set", head(keys.length + "문항") + '<div class="kq-empty">불러오는 중…</div></main>'));
    var hk = keys.filter(isHpKey);
    if (keys.some(isBasicKey)) need.push(q(loadBasic()));
    if (hk.length) need.push(q(HP.load().then(function () { return HP.loadFor(hk); })));
    if (keys.some(function (k) { return !isBasicKey(k) && !isHpKey(k); })) need.push(q(Kichul.load()));
    Promise.all(need).then(function () {
      if (!/^#\/set/.test(location.hash)) return;
      /* 같은 지문의 문항을 한 묶음으로(처음 나온 자리에 모은다) */
      var segs = [], byP = {};
      keys.forEach(function (k) {
        var it = null, pk = null, kind = "";
        try { if (isBasicKey(k)) { it = window.BASIC ? basicItem(k) : null; kind = "b"; if (it && it.pid) pk = "b|" + it.pid; }
          else if (isHpKey(k)) { it = HP.ready() ? HP.item(k) : null; kind = "h"; if (it && it.passage && !it.passage.isNote) pk = "h|" + it.passage.key; }
          else { it = Kichul.ready() ? Kichul.item(k) : null; kind = "k"; if (it && it.passage && it.passage.key) pk = "k|" + it.passage.key; } } catch (e) { it = null; }
        if (!it) return;
        if (pk && byP[pk]) { byP[pk].items.push(it); return; }
        var g = { pk: pk, kind: kind, items: [it] }; segs.push(g); if (pk) byP[pk] = g;
      });
      var n = segs.reduce(function (x, g) { return x + g.items.length; }, 0);
      if (!n) return h(shell("set", head("담은 문항") + '<div class="kq-empty">문항 자료를 불러오지 못했습니다.</div></main>'));
      var html = head(n + "문항 · 답을 모두 고른 뒤 맨 아래 ‘채점하기’를 누르세요. 다 풀어야 채점됩니다.");
      if (asgCan()) html += '<div class="asg-bar"><button type="button" class="btn line" data-asg>이것만 과제로 내기</button>' + trBtn("bk", "담은 문항") + "</div>";
      segs.forEach(function (g) {
        var qs = g.items.map(function (it) {
          if (it.basic) return basicSummary(it);
          return kqSummary(it).replace('<details class="kq"', '<details class="kq ' + (g.pk ? (g.kind === "k" ? "hp-exam no-p" : "hp-exam") : "") + '" open');
        }).join("");
        if (!g.pk) { html += '<section class="hp-solo">' + qs + "</section>"; return; }
        var left = "", it0 = g.items[0];
        if (g.kind === "h") left = hpHead(it0.passage) + hpPassageHtml(it0.passage, it0.passage.range + "번 지문");
        else if (g.kind === "b") { var bp = window.BASIC.passages[it0.pid]; left = '<div class="hp-ph fav"><span>' + esc(bp.title) + "</span>" + fav("hak", "basic:" + it0.pid) + '</div><div class="ptext' + (bp.poem ? " poem" : "") + '">' + bank(bp.text) + "</div>"; }
        else { var P = it0.passage, ptxt = bankBr(P.text, P.brackets);
          left = '<div class="hp-ph fav"><span>[' + esc(it0.range) + "] " + esc(P.inst || "지문") + "</span>" + fav("sn", P.key) + "</div>" + (P.fig ? '<div class="pfig-bar"><span>원본 문제지 그림</span>' + (P.text ? '<button type="button" class="btn sm line" data-pfig>글자로 보기</button>' : "") + "</div>" +
            '<div class="ptext pfig">' + figImgs(P.fig, it0.range + "번 지문") + "</div>" + (P.text ? '<div class="ptext hidden" data-ptext>' + ptxt + "</div>" : "") : '<div class="ptext">' + ptxt + "</div>"); }
        html += '<section class="hp-set"><div class="hp-p pfig-wrap">' + left + '</div><div class="hp-items">' + qs + "</div></section>";
      });
      html += '<div class="set-foot"><span id="setNote"></span><button type="button" class="btn dark" id="setGo">채점하기</button></div></main>';
      h(shell("set", html)); bindPfig($app); bkPaint();
      var ab = $app.querySelector("[data-asg]"); if (ab) ab.onclick = function () { asgGo(asgFromKeys(keys), "담은 문항"); };
      var ds = [].slice.call($app.querySelectorAll(".set-run .kq")), done = false, note = document.getElementById("setNote"), go = document.getElementById("setGo");
      ds.forEach(function (d) { d.addEventListener("toggle", function () { if (d.open) openKq(d); }); d.open = true; openKq(d); });
      var picked = function () { return ds.filter(function (d) { return d._sel; }).length; };
      var say = function (t) { note.innerHTML = t || ("<b>" + picked() + "</b> / " + ds.length + " 골랐어요"); };
      say();
      $app.querySelector(".set-run").addEventListener("click", function (e) { if (!done && e.target.closest && e.target.closest(".choices button")) setTimeout(function () { say(); }, 0); });
      go.onclick = function () {
        if (done) { viewSet(); window.scrollTo(0, 0); return; }
        var miss = ds.filter(function (d) { return !d._sel; });
        if (miss.length) { say("아직 안 고른 문항 <b>" + miss.length + "</b>개 — 모두 골라야 채점돼요"); miss[0].scrollIntoView({ behavior: "smooth", block: "center" }); return; }
        ds.forEach(function (d) { if (d._grade) d._grade(); });
        var ok = ds.filter(function (d) { var v = d.querySelector(".verdict"); return v && v.classList.contains("o"); }).length, gr = ds.filter(function (d) { var v = d.querySelector(".verdict"); return v && (v.classList.contains("o") || v.classList.contains("x")); }).length;
        if (!gr) { say("선생님이 정답을 공개하면 채점됩니다."); return; }
        done = true; say("맞힌 문항 <b>" + ok + "</b> / " + ds.length); go.textContent = "다시 풀기"; go.className = "btn line";
        var sub = $app.querySelector(".set-run .sub"); if (sub) sub.textContent = ds.length + "문항 · 맞힌 문항 " + ok + "개. 틀린 문항은 ‘해설 보기’로 확인하세요.";
        window.scrollTo({ top: 0, behavior: "smooth" });
      };
    });
  }

  /* ───────── v131: 오답 노트 ─────────
     채점해서 틀린 문항(progress.solved 의 ok=false)을 최근 것부터. 줄을 펼쳐 다시 풀어 맞히면 다음에 열 때 빠진다 */
  /* v135: 오답 노트를 아이디에 — users/{uid}.fav.mkwr { 문항 열쇠: 틀린 시각(+) / 맞힌 시각(−) }.
     1단계의 풀이 기록(progress)은 아이디가 아니라 이 기기에 하나라서, 로그인해 있으면 오답 노트는 아이디의 목록에서 읽는다.
     이 기기에 있던 예전 기록은 이 기기에서 처음 연 아이디로 한 번만 옮긴다(다른 학생에게 섞이지 않게) */
  var WRNS = "mkwr", WRMIG = "kme.wrmig";
  function wrOnId() { return !!(window.KFAV && KFAV.user() && KFAV.put); }
  function wrSync() {
    if (!wrOnId()) return;
    KFAV.use(WRNS);
    var S = progress.solved || {}, done = null; try { done = localStorage.getItem(WRMIG); } catch (e) {}
    if (!done) {
      KFAV.putMany(WRNS, Object.keys(S).filter(function (k) { return S[k] && S[k].t; }).map(function (k) { return [k, !S[k].ok, S[k].t]; }));
      try { localStorage.setItem(WRMIG, KFAV.user()); } catch (e) {}
    }
  }
  document.addEventListener("kfav:change", function (e) {
    var ns = (e.detail && e.detail.ns) || ""; if (ns && ns !== WRNS) return;
    if (/^#\/wrong/.test(location.hash) && dataReady) route();
  });
  function wrongKeys() { if (wrOnId()) return KFAV.keys(WRNS).sort(function (a, b) { return KFAV.at(WRNS, b) - KFAV.at(WRNS, a); });
    var S = progress.solved || {}; return Object.keys(S).filter(function (k) { return S[k] && !S[k].ok; }).sort(function (a, b) { return (S[b].t || 0) - (S[a].t || 0); }); }
  function viewWrong() {
    document.title = "오답 노트 · 국어의 모든 것";
    var keys = wrongKeys(), MAX = 60, q = function (pr) { return pr.then(null, function () { return null; }); }, need = [];
    var head = '<main class="wrap"><div class="crumbs"><a href="#/">홈</a><i>›</i><a href="#/my">내 학습</a><i>›</i>오답 노트</div><h1 class="title">오답 노트</h1><p class="sub">' +
      (keys.length ? "틀린 문항 " + keys.length + "개 · 줄을 눌러 다시 풀어 보세요. 맞히면 빠집니다." : "틀린 문항이 모이는 곳입니다.") + "</p>";
    if (!keys.length) return h(shell("my", head + '<div class="fav-empty"><b>틀린 문항이 없습니다.</b>문제를 풀다 틀리면 여기에 모입니다.</div></main>'));
    h(shell("my", head + '<div class="kq-empty">불러오는 중…</div></main>'));
    var show = keys.slice(0, MAX), hk = show.filter(isHpKey);
    if (show.some(isBasicKey)) need.push(q(loadBasic()));
    if (hk.length) need.push(q(HP.load().then(function () { return HP.loadFor(hk); })));
    if (show.some(function (k) { return !isBasicKey(k) && !isHpKey(k); })) need.push(q(Kichul.load()));
    Promise.all(need).then(function () {
      if (!/^#\/wrong/.test(location.hash)) return;
      var list = show.map(function (k) {
        var it = null;
        try { it = isBasicKey(k) ? (window.BASIC ? basicItem(k) : null) : isHpKey(k) ? (HP.ready() ? HP.item(k) : null) : (Kichul.ready() ? Kichul.item(k) : null); } catch (e) { it = null; }
        if (!it) return "";
        return it.basic ? basicSummary(it).replace('class="kq hp-exam" open', 'class="kq with-p"') : kqSummary(it);
      }).join("");
      h(shell("my", head + '<div class="kq-list">' + (list || '<div class="kq-empty">문항 자료를 불러오지 못했습니다.</div>') + "</div>" +
        (keys.length > MAX ? '<p class="muted small" style="margin-top:10px">최근에 틀린 ' + MAX + "개만 보입니다. 맞히면 다음 문항이 올라옵니다.</p>" : "") + "</main>"));
      $app.querySelectorAll(".kq").forEach(function (d) { d.addEventListener("toggle", function () { if (d.open) openKq(d); }); });
    });
  }

  /* ───────── 검색 ───────── */
  function viewSearch(q) {
    q = (q || "").trim(); document.title = "찾기: " + q;
    var ql = q.toLowerCase().replace(/[\[\]\s]/g, "");
    var res = !ql ? [] : K.all().filter(function (r) {
      var st = r.std, hay = [st.title, (st.keywords || []).join(" "), (st.concepts || []).map(function (c) { return c.term; }).join(" "), r.area.name];
      if (T()) hay.push(st.code, st.text);
      return hay.join(" ").toLowerCase().replace(/[\[\]\s]/g, "").indexOf(ql) >= 0;
    });
    var html = '<main class="wrap narrow"><div class="crumbs"><a href="#/">홈</a><i>›</i>찾기</div><h1 class="title">“' + esc(q) + '”</h1><p class="sub">' + res.length + "개의 학습 주제</p>" +
      (res.length ? '<ul class="topics">' + res.map(function (r) {
        return '<li><a class="topic" href="' + link(r.std.code) + '"><span><div class="t">' + esc(r.std.title) + '</div><div class="kw">' + esc(r.subject.name + " · " + r.area.name + " — " + kw(r.std)) + "</div>" +
          (T() ? '<div class="std"><b>' + esc(r.std.code) + "</b>" + esc(r.std.text) + "</div>" : "") + "</span>" + (T() ? "" : pips(r.std.code)) + "</a></li>";
      }).join("") + "</ul>" : '<div class="empty">찾는 내용이 없습니다. 다른 낱말로 찾아보세요.</div>') + "</main>";
    h(shell("", html));
  }

  /* ───────── 학생: 내 학습 ───────── */
  function viewMy() {
    document.title = "내 학습";
    var lv = { b: 0, a: 0, e: 0 }, full = 0, ok = 0, tried = 0;
    K.all().forEach(function (r) { var d = doneOf(r.std.code); if (d.b) lv.b++; if (d.a) lv.a++; if (d.e) lv.e++; if (d.b && d.a && d.e) full++; });
    Object.keys(progress.solved || {}).forEach(function (k) { tried++; if (progress.solved[k].ok) ok++; });
    var html = '<main class="wrap"><h1 class="title">내 학습</h1><div class="grid g4">' +
      '<div class="stat"><div class="v">' + full + '</div><div class="l">세 단계 모두 마친 주제</div></div>' +
      '<div class="stat"><div class="v" style="color:var(--basic)">' + lv.b + " · " + '<span style="color:var(--adv)">' + lv.a + "</span> · " + '<span style="color:var(--ext)">' + lv.e + '</span></div><div class="l">기본 · 심화 · 발전 완료</div></div>' +
      '<div class="stat"><div class="v">' + tried + '</div><div class="l">풀어 본 기출</div></div>' +
      '<div class="stat"><div class="v">' + (tried ? Math.round(ok / tried * 100) : 0) + '%</div><div class="l">기출 정답률</div></div></div>' +
      '<p style="margin:16px 0 0"><a class="btn line" href="#/wrong">오답 노트 · 틀린 문항 ' + wrongKeys().length + '개</a> <a class="btn line" href="#/basic/me">기초학력 진단</a> <a class="btn line" href="#/fav">즐겨찾기</a></p>' +
      '<h2 class="h2">과목별 진도</h2><div class="scroll"><table class="tbl"><thead><tr><th>과목</th><th>구분</th><th class="n">주제</th><th style="width:40%">진도</th></tr></thead><tbody>' +
      K.SUBJECTS.filter(function (s) { return s.count; }).map(function (s) {
        var p = subjPct(s);
        return '<tr><td><a href="#/subject/' + s.id + '"><b>' + esc(s.name) + "</b></a></td><td>" + esc(s.kind) + '</td><td class="n">' + s.count + '</td><td><div style="display:flex;gap:10px;align-items:center"><div class="bar" style="flex:1;margin:0"><i style="width:' + p + '%"></i></div><span class="small">' + p + "%</span></div></td></tr>";
      }).join("") + "</tbody></table></div></main>";
    h(shell("my", html));
  }

  /* ───────── 학급·과제 공통 ───────── */
  function classCode() { var c = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", s = ""; for (var i = 0; i < 6; i++) s += c[Math.floor(Math.random() * c.length)]; return s; }
  function classCard(c) {
    return '<a class="cls-card" href="#/class/' + c.id + '"><div class="top board"><h3>' + esc(c.name) + '</h3><div class="m">' + esc(c.year || "") + " · 참여 코드 " + esc(c.code) + '</div></div><div class="bot"><span>' + esc(c.note || "") + "</span><span>열기 →</span></div></a>";
  }
  /* 과제 항목: { code, level: "basic"|"advanced"|"extension" } 또는 공유 활동 { code, level: "res:<id>", res, title } */
  function isResItem(it) { return /^res:/.test(it.level || ""); }
  function itemHref(it) { return isResItem(it) ? "#/res/" + it.res : link(it.code, it.level); }
  function itemLabel(it) {
    var r = K.find(it.code), l = LVBY[it.level];
    if (isResItem(it)) return '<span class="chip">활동</span> ' + esc(it.title || "공유 활동") + (r ? ' <span class="muted small">' + esc(r.std.title) + "</span>" : "");
    return '<span class="chip ' + (l ? l.cls : "") + '">' + (l ? l.name : "") + "</span> " + (r ? esc(r.std.title) : esc(it.code)) + (r ? ' <span class="muted small">' + esc(r.subject.name) + "</span>" : "");
  }
  function subProgress(a, sub) {
    var items = a.items || [], n = 0;
    items.forEach(function (it) { if (sub && sub.done && sub.done[it.code + "|" + it.level]) n++; });
    return { n: n, total: items.length };
  }
  function statusHtml(a, sub) {
    if (sub && sub.status === "submitted") return '<span class="st-ok">제출함' + (sub.checked ? " · 확인됨" : "") + "</span>";
    var p = subProgress(a, sub);
    return p.n ? '<span class="st-mid">진행 중 ' + p.n + "/" + p.total + "</span>" : '<span class="st-no">시작 전</span>';
  }

  /* 학생: 내가 속한 학급의 과제 */
  function loadMyAssign() {
    var u = user(); if (!u || T()) { myAssign = []; return Promise.resolve(); }
    return DB.where("members", "uid", u.uid).then(function (ms) {
      return Promise.all(ms.map(function (m) {
        return Promise.all([DB.get("classes", m.classId), DB.where("assignments", "classId", m.classId)]).then(function (x) {
          return Promise.all(x[1].map(function (a) { return DB.get("submissions", a.id + "_" + u.uid).then(function (sub) { return { a: a, cls: x[0], sub: sub }; }); }));
        });
      }));
    }).then(function (arr) {
      myAssign = [].concat.apply([], arr).filter(function (x) { return x.cls; });
      myAssign.sort(function (p, q) { return (p.a.due || "9999") < (q.a.due || "9999") ? -1 : 1; });
    }).catch(function (e) { console.error(e); myAssign = []; });
  }
  function syncAssign(code, lvS, on) {
    var u = user(), lvKey = /^res:/.test(lvS) ? lvS : LVBY[lvS].key;
    myAssign.forEach(function (x) {
      if (!(x.a.items || []).some(function (it) { return it.code === code && it.level === lvKey; })) return;
      if (x.sub && x.sub.status === "submitted") return;
      var sub = x.sub || { assignmentId: x.a.id, classId: x.a.classId, teacherUid: x.a.teacherUid, uid: u.uid, name: u.name, done: {}, answers: {}, status: "doing" };
      sub.done = sub.done || {}; sub.done[code + "|" + lvKey] = on ? 1 : 0; sub.updatedAt = Date.now();
      x.sub = sub;
      DB.set("submissions", x.a.id + "_" + u.uid, stripId(sub));
    });
  }
  function stripId(o) { var c = {}; Object.keys(o).forEach(function (k) { if (k !== "id") c[k] = o[k]; }); return c; }
  function assignTable(list) {
    return '<div class="scroll"><table class="tbl"><thead><tr><th>과제</th><th>학급</th><th>마감</th><th>상태</th></tr></thead><tbody>' + list.map(function (x) {
      return '<tr><td><a href="#/assignment/' + x.a.id + '"><b>' + esc(x.a.title) + "</b></a></td><td>" + esc(x.cls.name) + "</td><td>" + esc(dueText(x.a.due)) + "</td><td>" + statusHtml(x.a, x.sub) + "</td></tr>";
    }).join("") + "</tbody></table></div>";
  }

  function viewMyClass() {
    document.title = "내 학급";
    h(shell("myclass", '<main class="wrap"><h1 class="title">내 학급</h1><p class="sub">선생님께 받은 참여 코드로 학급에 들어가면 과제를 받을 수 있습니다.</p>' +
      '<form class="box pad" id="join" style="max-width:480px;display:flex;gap:8px;align-items:flex-end"><label class="field" style="flex:1;margin:0"><span>참여 코드</span><input class="input" name="code" maxlength="6" placeholder="예: K7M2QP" style="text-transform:uppercase;letter-spacing:3px"></label><button class="btn dark">들어가기</button></form><div class="msg" id="jmsg"></div>' +
      '<div id="mc"><div class="loading">불러오는 중…</div></div></main>'));
    var f = document.getElementById("join"), msg = document.getElementById("jmsg");
    f.onsubmit = function (ev) {
      ev.preventDefault(); var code = String(new FormData(f).get("code") || "").trim().toUpperCase();
      if (code.length !== 6) { msg.className = "msg err"; msg.textContent = "참여 코드 6자리를 입력하세요."; return; }
      DB.where("classes", "code", code).then(function (cs) {
        if (!cs.length) throw new Error("코드에 맞는 학급이 없습니다.");
        var c = cs[0], u = user();
        return DB.set("members", c.id + "_" + u.uid, { classId: c.id, uid: u.uid, name: u.name, email: u.email, joinedAt: Date.now() }).then(function () { return c; });
      }).then(function (c) { toast(c.name + "에 들어갔습니다."); return loadMyAssign(); }).then(viewMyClass)
        .catch(function (e) { msg.className = "msg err"; msg.textContent = e.message; });
    };
    var u = user();
    Promise.all([DB.where("members", "uid", u.uid), loadMyAssign()]).then(function (x) {
      return Promise.all(x[0].map(function (m) { return DB.get("classes", m.classId); }));
    }).then(function (cls) {
      cls = cls.filter(Boolean);
      var box = document.getElementById("mc"); if (!box) return;
      if (!cls.length) { box.innerHTML = '<div class="empty" style="margin-top:20px">아직 들어간 학급이 없습니다.</div>'; return; }
      Promise.all(cls.map(function (c) { return DB.where("notices", "classId", c.id); })).then(function (ns) {
        box.innerHTML = cls.map(function (c, i) {
          var notes = ns[i].sort(function (a, b) { return b.createdAt - a.createdAt; }).slice(0, 3);
          var as = myAssign.filter(function (x) { return x.a.classId === c.id; });
          return '<h2 class="h2">' + esc(c.name) + " <small>" + esc(c.teacherName || "") + " 선생님</small></h2>" +
            (notes.length ? '<div class="box pad" style="margin-bottom:12px"><b class="small">알림</b>' + notes.map(function (n) { return '<p style="margin:6px 0 0">' + rich(n.text) + ' <span class="muted small">' + fmtDate(n.createdAt) + "</span></p>"; }).join("") + "</div>" : "") +
            (as.length ? assignTable(as) : '<div class="empty">받은 과제가 없습니다.</div>');
        }).join("");
      });
    });
  }

  /* 과제 상세 (학생·교사) */
  function viewAssignment(id) {
    document.title = "과제";
    h(shell(T() ? "classes" : "myclass", '<main class="wrap narrow"><div class="loading">불러오는 중…</div></main>'));
    DB.get("assignments", id).then(function (a) {
      if (!a) return notFound();
      return DB.get("classes", a.classId).then(function (c) { return T() ? teacherAssignment(a, c) : studentAssignment(a, c); });
    });
  }
  function studentAssignment(a, c) {
    var u = user();
    DB.get("submissions", a.id + "_" + u.uid).then(function (sub) {
      var submitted = sub && sub.status === "submitted";
      var html = '<main class="wrap narrow"><div class="crumbs"><a href="#/myclass">내 학급</a><i>›</i>' + esc(c ? c.name : "") + '</div><h1 class="title">' + esc(a.title) + "</h1>" +
        '<p class="sub">마감 ' + esc(dueText(a.due)) + " · " + statusHtml(a, sub) + "</p>" + (a.desc ? '<div class="box pad" style="margin-bottom:18px">' + rich(a.desc) + "</div>" : "") +
        '<h2 class="h2" style="margin-top:20px">할 일</h2><ul class="topics">' + (a.items || []).map(function (it) {
          var dn = sub && sub.done && sub.done[it.code + "|" + it.level];
          return '<li><a class="topic" href="' + itemHref(it) + '"><span>' + itemLabel(it) + "</span><span>" + (dn ? '<span class="st-ok">완료</span>' : '<span class="st-no">하러 가기 →</span>') + "</span></a></li>";
        }).join("") + "</ul>";
      if (sub && sub.scores) {
        var sk = Object.keys(sub.scores).filter(function (k) { return Object.keys(sub.scores[k] || {}).length; });
        if (sk.length) html += '<div class="tnote"><h4>서·논술형 점수</h4>' + sk.map(function (k) {
          var it = (a.items || []).filter(function (x) { return x.res === k; })[0] || {}, m = sub.scores[k], t = 0;
          Object.keys(m).forEach(function (i) { t += Number(m[i]); });
          return "<div><b>" + esc(it.title || "서·논술형") + "</b> — " + t + '점 <a class="small" href="#/res/' + esc(k) + '">채점 기준·예시 답안 보기</a></div>';
        }).join("") + "</div>";
      }
      if (sub && sub.feedback) html += '<div class="tnote"><h4>선생님 피드백</h4>' + rich(sub.feedback) + "</div>";
      html += '<div class="done-row"><span class="small muted">각 주제에서 단계를 마치고 \'완료\'를 누르면 여기에 표시됩니다. 적어 둔 생각·활동 결과도 함께 제출됩니다.</span>' +
        (submitted ? '<button class="btn line" data-unsubmit>제출 취소</button>' : '<button class="btn dark" data-submit>과제 제출</button>') + "</div></main>";
      h(shell("myclass", html));
      var sb = $app.querySelector("[data-submit]");
      if (sb) sb.onclick = function () {
        var answers = {}, done = {};
        (a.items || []).forEach(function (it) {
          if (isResItem(it)) {
            if (progress.done[it.level]) done[it.code + "|" + it.level] = 1;
            for (var j = 0; j < 30; j++) { var rk = "res|" + it.res + "|" + j, rv = getDraft(rk); if (rv.trim()) answers[rk.replace(/[.\/\[\]|]/g, "_")] = { k: rk, v: rv, q: (it.title || "공유 활동") + " — 질문 " + (j + 1) }; }
            return;
          }
          var d = doneOf(it.code), l = LVBY[it.level]; if (l && d[l.s]) done[it.code + "|" + it.level] = 1;
          for (var i = 0; i < 30; i++) { var k = it.code + "|" + it.level + "|" + i, v = getDraft(k); if (v.trim()) answers[k.replace(/[.\/\[\]]/g, "_")] = { k: k, v: v }; }
        });
        var p = subProgress(a, { done: done });
        if (p.n < p.total && !confirm("아직 완료하지 않은 단계가 있습니다(" + p.n + "/" + p.total + "). 그래도 제출할까요?")) return;
        var data = Object.assign(sub ? stripId(sub) : {}, { assignmentId: a.id, classId: a.classId, teacherUid: a.teacherUid, uid: u.uid, name: u.name, done: done, answers: answers, status: "submitted", submittedAt: Date.now() });
        DB.set("submissions", a.id + "_" + u.uid, data).then(function () { toast("제출했습니다."); return loadMyAssign(); }).then(function () { studentAssignment(a, c); });
      };
      var ub = $app.querySelector("[data-unsubmit]");
      if (ub) ub.onclick = function () { DB.update("submissions", a.id + "_" + u.uid, { status: "doing" }).then(function () { return loadMyAssign(); }).then(function () { studentAssignment(a, c); }); };
    });
  }
  function answerQuestion(k) {
    var p = k.split("|"), r = K.find(p[0]); if (!r) return k;
    var lv = (r.std.levels || {})[p[1]] || {}, i = Number(p[2]);
    var b = (lv.blocks || [])[i] || ((lv.items || []).filter(function (x) { return x.kind === "task"; })[i]) || {};
    return r.std.title + " · " + (LVBY[p[1]] || {}).name + " — " + (b.title || b.q || "");
  }
  function teacherAssignment(a, c) {
    Promise.all([DB.where("members", "classId", a.classId), DB.where("submissions", "assignmentId", a.id, "teacherUid", user().uid)]).then(function (x) {
      var subs = {}; x[1].forEach(function (s) { subs[s.uid] = s; });
      var members = x[0].sort(function (p, q) { return (p.number || 999) - (q.number || 999) || (p.name < q.name ? -1 : 1); });
      var nSub = members.filter(function (m) { return subs[m.uid] && subs[m.uid].status === "submitted"; }).length;
      var html = '<main class="wrap"><div class="crumbs"><a href="#/classes">학급 관리</a><i>›</i><a href="#/class/' + c.id + '">' + esc(c.name) + "</a><i>›</i>과제</div>" +
        '<h1 class="title">' + esc(a.title) + '</h1><p class="sub">마감 ' + esc(dueText(a.due)) + " · 제출 " + nSub + "/" + members.length + "명</p>" +
        (a.desc ? '<div class="box pad" style="margin-bottom:14px">' + rich(a.desc) + "</div>" : "") +
        '<div class="chips" style="margin-bottom:8px">' + (a.items || []).map(function (it) {
          if (isResItem(it)) return '<a class="chip" href="' + itemHref(it) + '">활동 · ' + esc(it.title || "") + "</a>";
          return '<a class="chip ' + LVBY[it.level].cls + '" href="' + link(it.code, it.level) + '">' + LVBY[it.level].name + " · " + esc((K.find(it.code) || { std: { title: it.code } }).std.title) + "</a>"; }).join("") + "</div>" +
        '<h2 class="h2">학생별 현황</h2><div class="scroll"><table class="tbl"><thead><tr><th class="n">번호</th><th>이름</th><th>상태</th>' +
        (a.items || []).map(function (it, i) { return '<th class="c" title="' + esc((K.find(it.code) || { std: { title: "" } }).std.title) + '">' + (i + 1) + "</th>"; }).join("") + "<th>제출일</th><th></th></tr></thead><tbody>" +
        members.map(function (m) {
          var s = subs[m.uid];
          return '<tr><td class="n">' + esc(m.number || "") + "</td><td>" + esc(m.name) + "</td><td>" + statusHtml(a, s) + "</td>" +
            (a.items || []).map(function (it) { var dn = s && s.done && s.done[it.code + "|" + it.level]; return '<td class="c">' + (dn ? '<span class="st-ok">●</span>' : '<span class="st-no">·</span>') + "</td>"; }).join("") +
            "<td>" + (s && s.submittedAt && s.status === "submitted" ? fmtDate(s.submittedAt) : "") + "</td><td>" + (s ? '<button class="btn sm line" data-open="' + esc(m.uid) + '">보기</button>' : "") + "</td></tr>";
        }).join("") + "</tbody></table></div>" + (members.length ? "" : '<div class="empty">학급에 학생이 없습니다.</div>') +
        '<div id="subview"></div><div class="done-row"><button class="btn danger sm" data-del>과제 삭제</button><span></span></div></main>';
      h(shell("classes", html));
      $app.querySelectorAll("[data-open]").forEach(function (b) {
        b.onclick = function () {
          var s = subs[b.dataset.open], box = document.getElementById("subview");
          var ans = Object.keys(s.answers || {}).map(function (k) { return s.answers[k]; });
          /* 서·논술형 문항은 채점 기준표로 채점 */
          var essayIds = (a.items || []).filter(isResItem).map(function (it) { return it.res; });
          Promise.all(essayIds.map(function (eid) { return DB.get("resources", eid); })).then(function (rs) {
            var essays = {}; rs.forEach(function (r) { if (r && r.kind === "essay") essays[r.id] = r; });
            var scores = s.scores || {};
            box.innerHTML = '<h2 class="h2">' + esc(s.name) + " 학생의 기록</h2>" +
              (ans.length ? ans.map(function (x) {
                var eid = (/^res\|([^|]+)\|/.exec(x.k) || [])[1], e = eid && essays[eid];
                if (!e) return '<div class="task"><div class="small muted">' + esc(x.q || answerQuestion(x.k)) + "</div><div>" + rich(x.v) + "</div></div>";
                var sc = scores[eid] || {}, cnt = charCount(x.v);
                return '<div class="task essay-grade" data-eid="' + esc(eid) + '"><div class="small muted">서·논술형 — ' + esc(e.title) + "</div>" +
                  '<div class="essay-ans">' + rich(x.v) + '</div><div class="small muted">공백 포함 ' + cnt.all + "자 · 공백 제외 " + cnt.nosp + "자" + lenNote(e, cnt) + "</div>" +
                  '<table class="tbl rubric" style="margin-top:8px"><thead><tr><th>채점 항목</th><th>채점 내용</th><th class="n">점수</th></tr></thead><tbody>' +
                  (e.rubric || []).map(function (rb, i) {
                    var opts = ""; for (var v = rb.max; v >= 0; v--) opts += '<option value="' + v + '"' + (Number(sc[i]) === v ? " selected" : "") + ">" + v + "</option>";
                    return "<tr><td><b>" + esc(rb.name) + "</b></td><td>" + rich(rb.desc) + '</td><td class="n"><select class="input" style="width:70px;padding:3px" data-ri="' + i + '"><option value="">-</option>' + opts + "</select> / " + rb.max + "</td></tr>";
                  }).join("") + '<tr><td colspan="2"><b>합계</b></td><td class="n"><b data-total>-</b> / ' + rubricMax(e) + "</td></tr></tbody></table></div>";
              }).join("") : '<div class="empty">적어 낸 글이 없습니다.</div>') +
              '<label class="field" style="margin-top:14px"><span>피드백</span><textarea class="input" id="fb">' + esc(s.feedback || "") + "</textarea></label>" +
              '<div style="display:flex;gap:8px"><button class="btn dark" id="fbsave">' + (Object.keys(essays).length ? "점수·피드백 저장" : "피드백 저장 · 확인 표시") + "</button>" + (s.status === "submitted" ? '<button class="btn line" id="fbreturn">다시 하도록 돌려주기</button>' : "") + "</div>";
            box.scrollIntoView({ behavior: "smooth" });
            function totals() {
              box.querySelectorAll(".essay-grade").forEach(function (g) {
                var t = 0, any = false; g.querySelectorAll("[data-ri]").forEach(function (sel) { if (sel.value !== "") { any = true; t += Number(sel.value); } });
                g.querySelector("[data-total]").textContent = any ? t : "-";
              });
            }
            box.querySelectorAll("[data-ri]").forEach(function (sel) { sel.onchange = totals; }); totals();
            document.getElementById("fbsave").onclick = function () {
              var part = { feedback: document.getElementById("fb").value, checked: true };
              var grades = box.querySelectorAll(".essay-grade");
              if (grades.length) {
                var sc2 = JSON.parse(JSON.stringify(scores));
                grades.forEach(function (g) { var m = {}; g.querySelectorAll("[data-ri]").forEach(function (sel) { if (sel.value !== "") m[sel.dataset.ri] = Number(sel.value); }); sc2[g.dataset.eid] = m; });
                part.scores = sc2;
              }
              DB.update("submissions", s.id, part).then(function () { toast("저장했습니다."); teacherAssignment(a, c); });
            };
            var rt = document.getElementById("fbreturn");
            if (rt) rt.onclick = function () { DB.update("submissions", s.id, { feedback: document.getElementById("fb").value, status: "doing", checked: false }).then(function () { toast("학생에게 돌려주었습니다."); teacherAssignment(a, c); }); };
          });
        };
      });
      $app.querySelector("[data-del]").onclick = function () {
        if (!confirm("이 과제를 삭제할까요? 학생 제출 기록도 함께 지워집니다.")) return;
        Promise.all(x[1].map(function (s) { return DB.remove("submissions", s.id); })).then(function () { return DB.remove("assignments", a.id); })
          .then(function () { toast("삭제했습니다."); location.hash = "#/class/" + c.id; });
      };
    });
  }

  /* 교사: 학급 목록 */
  function viewClasses() {
    if (!T()) return notFound();
    document.title = "학급 관리";
    h(shell("classes", '<main class="wrap"><h1 class="title">학급 관리</h1><p class="sub">학급을 만들고 참여 코드를 학생에게 알려 주세요. 학생이 코드로 들어오면 명단이 채워집니다.</p>' +
      '<div id="cls"><div class="loading">불러오는 중…</div></div>' +
      '<h2 class="h2">새 학급 만들기</h2><form class="box pad" id="newc" style="max-width:560px"><div class="grid g2"><label class="field"><span>학급 이름</span><input class="input" name="name" placeholder="예: 2학년 3반 국어" required></label>' +
      '<label class="field"><span>학년도</span><input class="input" name="year" value="' + new Date().getFullYear() + '학년도"></label></div>' +
      '<label class="field"><span>메모 (선택)</span><input class="input" name="note" placeholder="예: 화·목 3교시"></label><button class="btn dark">만들기</button></form></main>'));
    var u = user();
    DB.where("classes", "teacherUid", u.uid).then(function (cls) {
      var box = document.getElementById("cls");
      box.innerHTML = cls.length ? '<div class="grid g3">' + cls.sort(function (a, b) { return b.createdAt - a.createdAt; }).map(classCard).join("") + "</div>" : '<div class="empty">아직 만든 학급이 없습니다.</div>';
    });
    var f = document.getElementById("newc");
    f.onsubmit = function (ev) {
      ev.preventDefault(); var fd = new FormData(f), id = "c" + uid();
      DB.set("classes", id, { name: String(fd.get("name")).trim(), year: fd.get("year"), note: fd.get("note"), code: classCode(), teacherUid: u.uid, teacherName: u.name, createdAt: Date.now() })
        .then(function () { toast("학급을 만들었습니다."); location.hash = "#/class/" + id; });
    };
  }

  /* 교사: 학급 상세 */
  function viewClass(id, tab) {
    if (!T()) return notFound();
    tab = tab || "assign";
    Promise.all([DB.get("classes", id), DB.where("members", "classId", id), DB.where("assignments", "classId", id), DB.where("notices", "classId", id)]).then(function (x) {
      var c = x[0]; if (!c || c.teacherUid !== user().uid) return notFound();
      var members = x[1].sort(function (p, q) { return (Number(p.number) || 999) - (Number(q.number) || 999) || (p.name < q.name ? -1 : 1); });
      var asg = x[2].sort(function (p, q) { return q.createdAt - p.createdAt; }), notes = x[3].sort(function (p, q) { return q.createdAt - p.createdAt; });
      document.title = c.name;
      var tabs = [["assign", "과제 " + asg.length], ["members", "학생 명단 " + members.length], ["status", "학습 현황"], ["notice", "알림장"], ["settings", "설정"]];
      var html = '<main class="wrap"><div class="crumbs"><a href="#/classes">학급 관리</a><i>›</i>' + esc(c.name) + "</div>" +
        '<section class="today board" style="margin-bottom:0"><div class="today-top"><div><h1>' + esc(c.name) + '</h1><div class="date" style="text-align:left">' + esc(c.year || "") + (c.note ? " · " + esc(c.note) : "") + "</div></div>" +
        '<div style="text-align:right"><div class="date">참여 코드</div><div class="code-big">' + esc(c.code) + "</div></div></div></section>" +
        '<nav class="steps" style="margin-top:22px">' + tabs.map(function (t) { return '<a class="step' + (tab === t[0] ? " on" : "") + '" href="#/class/' + id + "/" + t[0] + '">' + t[1] + "</a>"; }).join("") + '</nav><div class="pane">';

      if (tab === "assign") {
        html += '<div style="margin-bottom:14px"><a class="btn dark" href="#/classes/new-assignment/?class=' + id + '">+ 새 과제 내기</a></div>';
        html += asg.length ? '<div class="scroll"><table class="tbl"><thead><tr><th>과제</th><th>주제 수</th><th>마감</th><th>낸 날</th></tr></thead><tbody>' + asg.map(function (a) {
          return '<tr><td><a href="#/assignment/' + a.id + '"><b>' + esc(a.title) + '</b></a></td><td class="n">' + (a.items || []).length + "</td><td>" + esc(dueText(a.due)) + "</td><td>" + fmtDate(a.createdAt) + "</td></tr>";
        }).join("") + "</tbody></table></div>" : '<div class="empty">아직 낸 과제가 없습니다.</div>';
      } else if (tab === "members") {
        html += members.length ? '<div class="scroll"><table class="tbl"><thead><tr><th class="n">번호</th><th>이름</th><th>이메일</th><th>들어온 날</th><th></th></tr></thead><tbody>' + members.map(function (m) {
          return '<tr><td class="n"><input class="input" style="width:64px;padding:3px 6px" data-num="' + esc(m.id) + '" value="' + esc(m.number || "") + '"></td><td>' + esc(m.name) + '</td><td class="muted">' + esc(m.email || "") + "</td><td>" + fmtDate(m.joinedAt) + '</td><td><button class="btn sm danger" data-kick="' + esc(m.id) + '">내보내기</button></td></tr>';
        }).join("") + "</tbody></table></div><p class=\"small muted\">번호 칸을 고치면 바로 저장됩니다.</p>" : '<div class="empty">아직 들어온 학생이 없습니다. 학생에게 참여 코드 <b>' + esc(c.code) + "</b>를 알려 주세요. 학생은 '내 학급' 메뉴에서 코드를 입력합니다.</div>";
      } else if (tab === "status") {
        html += '<div id="statusbox"><div class="loading">현황을 모으는 중…</div></div>';
      } else if (tab === "notice") {
        html += '<form class="box pad" id="nform" style="margin-bottom:16px"><label class="field"><span>새 알림</span><textarea class="input" name="text" required placeholder="학생들의 \'내 학급\' 화면에 보입니다."></textarea></label><button class="btn dark">올리기</button></form>' +
          (notes.length ? notes.map(function (n) { return '<div class="task"><div>' + rich(n.text) + '</div><div class="small muted" style="margin-top:6px">' + fmtDate(n.createdAt) + ' · <button class="btn text sm" data-delnote="' + esc(n.id) + '">지우기</button></div></div>'; }).join("") : '<div class="empty">올린 알림이 없습니다.</div>');
      } else {
        html += '<form class="box pad" id="sform" style="max-width:560px"><label class="field"><span>학급 이름</span><input class="input" name="name" value="' + esc(c.name) + '" required></label>' +
          '<label class="field"><span>메모</span><input class="input" name="note" value="' + esc(c.note || "") + '"></label>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn dark">저장</button><button type="button" class="btn line" data-newcode>참여 코드 새로 만들기</button><button type="button" class="btn danger" data-delclass>학급 삭제</button></div></form>';
      }
      h(shell("classes", html + "</div></main>"));
      bindClass(c, members, asg, tab);
    });
  }
  function bindClass(c, members, asg, tab) {
    $app.querySelectorAll("[data-num]").forEach(function (inp) { inp.onchange = function () { DB.update("members", inp.dataset.num, { number: inp.value.trim() }).then(function () { toast("저장했습니다."); }); }; });
    $app.querySelectorAll("[data-kick]").forEach(function (b) { b.onclick = function () { if (confirm("이 학생을 학급에서 내보낼까요?")) DB.remove("members", b.dataset.kick).then(function () { viewClass(c.id, "members"); }); }; });
    var nf = document.getElementById("nform");
    if (nf) nf.onsubmit = function (ev) { ev.preventDefault(); DB.set("notices", "n" + uid(), { classId: c.id, teacherUid: c.teacherUid, text: new FormData(nf).get("text"), createdAt: Date.now() }).then(function () { viewClass(c.id, "notice"); }); };
    $app.querySelectorAll("[data-delnote]").forEach(function (b) { b.onclick = function () { DB.remove("notices", b.dataset.delnote).then(function () { viewClass(c.id, "notice"); }); }; });
    var sf = document.getElementById("sform");
    if (sf) {
      sf.onsubmit = function (ev) { ev.preventDefault(); var fd = new FormData(sf); DB.update("classes", c.id, { name: fd.get("name"), note: fd.get("note") }).then(function () { toast("저장했습니다."); viewClass(c.id, "settings"); }); };
      $app.querySelector("[data-newcode]").onclick = function () { if (confirm("새 코드를 만들면 이전 코드로는 들어올 수 없습니다.")) DB.update("classes", c.id, { code: classCode() }).then(function () { viewClass(c.id, "settings"); }); };
      $app.querySelector("[data-delclass]").onclick = function () {
        if (!confirm("학급 '" + c.name + "'을(를) 삭제할까요? 명단·과제·알림이 모두 지워집니다.")) return;
        Promise.all([DB.where("members", "classId", c.id), DB.where("assignments", "classId", c.id), DB.where("notices", "classId", c.id), DB.where("submissions", "classId", c.id, "teacherUid", user().uid)]).then(function (x) {
          return Promise.all([].concat(x[0].map(function (d) { return DB.remove("members", d.id); }), x[1].map(function (d) { return DB.remove("assignments", d.id); }), x[2].map(function (d) { return DB.remove("notices", d.id); }), x[3].map(function (d) { return DB.remove("submissions", d.id); })));
        }).then(function () { return DB.remove("classes", c.id); }).then(function () { toast("삭제했습니다."); location.hash = "#/classes"; });
      };
    }
    if (tab === "status") {
      DB.where("submissions", "classId", c.id, "teacherUid", user().uid).then(function (subs) {
        var by = {}; subs.forEach(function (s) { by[s.assignmentId + "_" + s.uid] = s; });
        var box = document.getElementById("statusbox");
        if (!members.length || !asg.length) { box.innerHTML = '<div class="empty">학생과 과제가 있어야 현황이 보입니다.</div>'; return; }
        var A = asg.slice().reverse();
        box.innerHTML = '<p class="small muted">과제별 단계 완료율과 제출 여부입니다. 칸을 누르면 그 과제로 갑니다.</p><div class="scroll"><table class="tbl"><thead><tr><th class="n">번호</th><th>이름</th>' +
          A.map(function (a, i) { return '<th class="c" title="' + esc(a.title) + '"><a href="#/assignment/' + a.id + '">과제' + (i + 1) + "</a></th>"; }).join("") + '<th class="n">제출</th></tr></thead><tbody>' +
          members.map(function (m) {
            var nS = 0;
            return '<tr><td class="n">' + esc(m.number || "") + "</td><td>" + esc(m.name) + "</td>" + A.map(function (a) {
              var s = by[a.id + "_" + m.uid], p = subProgress(a, s); if (s && s.status === "submitted") nS++;
              var pct = p.total ? Math.round(p.n / p.total * 100) : 0;
              return '<td class="c">' + (s && s.status === "submitted" ? '<span class="st-ok">제출</span>' : pct ? '<span class="st-mid">' + pct + "%</span>" : '<span class="st-no">-</span>') + "</td>";
            }).join("") + '<td class="n">' + nS + "/" + A.length + "</td></tr>";
          }).join("") + "</tbody></table></div>" +
          '<p class="small muted" style="margin-top:10px">' + A.map(function (a, i) { return "과제" + (i + 1) + ": " + esc(a.title); }).join(" · ") + "</p>";
      });
    }
  }

  /* 교사: 과제 만들기 */
  function viewNewAssignment(pre, q) {
    if (!T()) return notFound();
    document.title = "새 과제";
    var classId = (/class=([\w-]+)/.exec(q || "") || [])[1], resId = (/res=([\w-]+)/.exec(q || "") || [])[1];
    Promise.all([DB.where("classes", "teacherUid", user().uid), resId ? DB.get("resources", resId) : Promise.resolve(null)]).then(function (x) {
      var cls = x[0], res = x[1];
      if (res && !pre) pre = res.code;
      if (!cls.length) { h(shell("classes", '<main class="wrap narrow"><div class="empty">먼저 학급을 만들어 주세요. <a class="btn sm" href="#/classes">학급 만들기</a></div></main>')); return; }
      var preR = pre ? K.find(pre) : null;
      var html = '<main class="wrap narrow"><div class="crumbs"><a href="#/classes">학급 관리</a><i>›</i>새 과제</div><h1 class="title">새 과제 내기</h1>' +
        '<p class="sub">학습 주제와 단계(기본·심화·발전)를 고르면, 학생은 해당 단계를 공부하고 완료 표시·활동 기록을 제출합니다.</p><form id="af">' +
        '<div class="grid g2"><label class="field"><span>학급 (여러 개 고르면 각 학급에 같은 과제가 나갑니다)</span><select class="input" name="cls" multiple size="' + Math.min(4, cls.length) + '" required>' +
        cls.map(function (c) { return '<option value="' + c.id + '"' + (c.id === classId || cls.length === 1 ? " selected" : "") + ">" + esc(c.name) + "</option>"; }).join("") + "</select></label>" +
        '<label class="field"><span>마감일</span><input class="input" type="date" name="due"></label></div>' +
        '<label class="field"><span>과제 이름</span><input class="input" name="title" required value="' + (res ? esc(res.title) : preR ? esc(preR.std.title + " 공부하기") : "") + '"></label>' +
        (res ? '<div class="field"><span>공유 활동</span><label class="box pad" style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="itr" value="' + esc(res.id) + '" checked> ' + esc(res.title) + ' <span class="muted small">' + esc(res.authorName || "") + " 선생님</span></label>" +
          (res.forStudents ? "" : '<p class="small" style="color:var(--adv)">※ 이 활동은 \'학생 화면에도 보이기\'가 꺼져 있어 학생이 열 수 없습니다. 자료 고치기에서 켜 주세요.</p>') + "</div>" : "") +
        '<label class="field"><span>안내 (선택)</span><textarea class="input" name="desc" placeholder="예: 기본 단계의 생각 열기 질문에 모두 답을 적어 오세요."></textarea></label>' +
        '<div class="field"><span>학습 주제 고르기 — 선택한 것 <b id="pcount">0</b>개</span><input class="input" id="pfilter" placeholder="주제 이름·개념어로 좁히기" style="margin-bottom:6px"><div class="picker">' +
        K.SUBJECTS.filter(function (s) { return s.count; }).map(function (s) {
          return "<details" + (preR && preR.subject === s ? " open" : "") + "><summary>" + esc(s.name) + ' <span class="muted small" style="font-weight:400">' + esc(s.kind) + "</span></summary>" +
            s.areas.map(function (a) {
              return '<div class="small muted plabel" style="padding:4px 12px 0 18px">' + esc(a.name) + "</div>" + a.standards.map(function (st) {
                return '<div class="row" data-txt="' + esc((st.title + " " + (st.keywords || []).join(" ") + " " + st.code).toLowerCase()) + '"><span>' + esc(st.title) + ' <span class="muted small">' + esc(st.code) + '</span></span><span class="lv">' +
                  LV.map(function (l) { return '<label><input type="checkbox" name="it" value="' + esc(st.code + "|" + l.key) + '"' + (preR && preR.std === st && l.key === "basic" && !res ? " checked" : "") + "> " + l.name + "</label>"; }).join("") + "</span></div>";
              }).join("");
            }).join("") + "</details>";
        }).join("") + '</div></div><div class="msg"></div><button class="btn dark">과제 내기</button></form></main>';
      h(shell("classes", html));
      var f = document.getElementById("af"), cnt = document.getElementById("pcount");
      function count() { cnt.textContent = f.querySelectorAll("[name=it]:checked").length; }
      f.querySelectorAll("[name=it]").forEach(function (x) { x.onchange = count; }); count();
      document.getElementById("pfilter").oninput = function () {
        var v = this.value.trim().toLowerCase();
        f.querySelectorAll(".picker .row").forEach(function (r) { r.style.display = !v || r.dataset.txt.indexOf(v) >= 0 ? "" : "none"; });
        f.querySelectorAll(".picker .plabel").forEach(function (lb) {
          var any = false, n = lb.nextElementSibling;
          while (n && n.classList.contains("row")) { if (n.style.display !== "none") any = true; n = n.nextElementSibling; }
          lb.style.display = any ? "" : "none";
        });
        f.querySelectorAll(".picker details").forEach(function (d) { var vis = !v || d.querySelector('.row:not([style*="none"])'); d.style.display = vis ? "" : "none"; if (v) d.open = true; });
      };
      f.onsubmit = function (ev) {
        ev.preventDefault();
        var fd = new FormData(f), items = fd.getAll("it").map(function (v) { var p = v.split("|"); return { code: p[0], level: p[1] }; });
        if (res && fd.get("itr")) items.unshift({ code: res.code, level: "res:" + res.id, res: res.id, title: res.title });
        var msg = f.querySelector(".msg"), sel = Array.prototype.map.call(f.querySelector("[name=cls]").selectedOptions, function (o) { return o.value; });
        if (!sel.length) { msg.className = "msg err"; msg.textContent = "학급을 고르세요."; return; }
        if (!items.length) { msg.className = "msg err"; msg.textContent = "학습 주제를 하나 이상 고르세요."; return; }
        var ids = [];
        Promise.all(sel.map(function (cid) {
          var id = "a" + uid(); ids.push(id);
          return DB.set("assignments", id, { classId: cid, teacherUid: user().uid, title: String(fd.get("title")).trim(), desc: fd.get("desc"), due: fd.get("due") || "", items: items, createdAt: Date.now() });
        })).then(function () { toast("과제를 냈습니다."); location.hash = sel.length === 1 ? "#/assignment/" + ids[0] : "#/classes"; });
      };
    });
  }

  /* ───────── 교사 자료실 ───────── */
  function viewTeacher() {
    if (!T()) return notFound();
    document.title = "교사 자료실";
    var u = user(), tot = 0, unv = [];
    var rows = K.SUBJECTS.map(function (s) {
      var n = 0, v = 0, media = 0, tasks = 0;
      s.areas.forEach(function (a) { a.standards.forEach(function (st) {
        n++; tot++; if (st.verified !== false) v++; else unv.push(st.code);
        LV.forEach(function (l) { var lv = (st.levels || {})[l.key] || {}; (lv.blocks || []).forEach(function (b) { if (b.kind === "video" || b.kind === "image" || b.kind === "svg" || b.media) media++; }); tasks += (lv.items || []).filter(function (x) { return x.kind === "task"; }).length; });
      }); });
      return '<tr><td><a href="#/subject/' + s.id + '"><b>' + esc(s.name) + "</b></a></td><td>" + esc(s.kind) + '</td><td class="n">' + s.areas.length + '</td><td class="n">' + n + '</td><td class="n">' + (s.school === "middle" ? media : "기출 자동") + '</td><td class="n">' + (n ? v + "/" + n : "-") + "</td></tr>";
    }).join("");
    var html = '<main class="wrap"><h1 class="title">교사 자료</h1>' +
      '<div class="grid g4 t-go">' + [["#/standards", "성취기준"], ["#/compare/middle", "2015 ↔ 2022 대조"], ["#/mapping", "기출 매핑"], ["#/share", "내 활동 자료"]].map(function (x) { return '<a class="subj" href="' + x[0] + '"><span class="in"><h3>' + x[1] + "</h3></span></a>"; }).join("") + "</div>" +
      '<div class="grid g4"><div class="stat"><div class="v">' + tot + '</div><div class="l">성취기준(학습 주제)</div></div><div class="stat"><div class="v">' + K.SUBJECTS.filter(function (s) { return s.count; }).length + '/12</div><div class="l">자료가 있는 과목</div></div>' +
      '<div class="stat"><div class="v">' + unv.length + '</div><div class="l">원문 대조 필요</div></div><div class="stat"><div class="v"><a href="#/mapping">→</a></div><div class="l">2015↔2022 매핑 표</div></div></div>' +
      '<h2 class="h2">성취기준 전체 보기 <small>과목·영역별 성취기준 일람</small></h2><div class="box pad" style="max-height:420px;overflow:auto">' +
      K.SUBJECTS.filter(function (s) { return s.count; }).map(function (s) {
        return "<details><summary><b>" + esc(s.name) + '</b> <span class="muted small">' + s.count + "개</span></summary>" + s.areas.map(function (a) {
          return '<div class="small" style="margin:8px 0 2px"><b>' + esc(a.name) + "</b></div>" + a.standards.map(function (st) { return '<div class="small" style="padding-left:12px"><a href="' + link(st.code) + '"><b style="color:var(--board)">' + esc(st.code) + "</b> " + esc(st.text) + "</a></div>"; }).join("");
        }).join("") + "</details>";
      }).join("") + "</div>" +
      '<h2 class="h2">자료 현황</h2><div class="scroll"><table class="tbl"><thead><tr><th>과목</th><th>구분</th><th class="n">영역</th><th class="n">성취기준</th><th class="n">그림·영상 / 기출</th><th class="n">원문 확인</th></tr></thead><tbody>' + rows + "</tbody></table></div>";
    if (false) html += '<h2 class="h2">교사 가입 승인 <small>' + (Auth.mode === "local" ? "체험 모드" : "관리자") + '</small></h2><div id="users"><div class="loading">불러오는 중…</div></div>';
    h(shell("teacher", html + "</main>"));
    var box = document.getElementById("users");
    if (box) Auth.listUsers().then(function (list) {
      list.sort(function (a, b) { return (a.role === "teacher" && !a.approved ? 0 : 1) - (b.role === "teacher" && !b.approved ? 0 : 1); });
      box.innerHTML = '<div class="scroll"><table class="tbl"><thead><tr><th>이름</th><th>이메일</th><th>구분</th><th>상태</th><th></th></tr></thead><tbody>' + list.map(function (x) {
        var t = x.role === "teacher";
        return "<tr><td>" + esc(x.name) + "</td><td>" + esc(x.email) + "</td><td>" + (t ? "교사" : "학생") + "</td><td>" + (t ? (x.approved ? "승인됨" : "<b>승인 대기</b>") : "-") + "</td><td>" +
          (t && !x.isAdmin && x.uid !== u.uid ? '<button class="btn sm line" data-ap="' + esc(x.uid) + '" data-v="' + (x.approved ? 0 : 1) + '">' + (x.approved ? "승인 취소" : "승인") + "</button>" : "") + "</td></tr>";
      }).join("") + "</tbody></table></div>";
      box.querySelectorAll("[data-ap]").forEach(function (b) { b.onclick = function () { Auth.setApproved(b.dataset.ap, b.dataset.v === "1").then(function () { toast("바꾸었습니다."); viewTeacher(); }); }; });
    }).catch(function (e) { box.innerHTML = '<div class="empty">회원 목록을 불러오지 못했습니다: ' + esc(e.message) + "</div>"; });
  }

  /* ───────── 교사: 2015 ↔ 2022 성취기준 매핑 표 ───────── */
  function viewMapping() {
    if (!T()) return notFound();
    document.title = "2015↔2022 성취기준 매핑";
    h(shell("teacher", '<main class="wrap"><div class="crumbs"><a href="#/teacher">교사 자료실</a><i>›</i>성취기준 매핑</div><h1 class="title">2015 ↔ 2022 성취기준 매핑</h1>' +
      '<p class="sub">평가원 기출은 2015 개정 교육과정 기반입니다. 2015 성취기준마다 해당 기출을 고르고, 매핑된 2022 성취기준에만 연결합니다(여러 2022 성취기준에 겹칠 수 있음). 매핑이 없는 기출은 연결하지 않습니다.</p>' +
      '<div id="mapbox"><div class="loading">문제은행을 불러오는 중…</div></div></main>'));
    Kichul.load().then(function () {
      var M = window.MAP2015 || [], subj = [], by = {};
      M.forEach(function (s) { if (!by[s.subject]) { by[s.subject] = []; subj.push(s.subject); } by[s.subject].push(s); });
      var used = {}; M.forEach(function (s) { (s.to || []).forEach(function (c) { used[c] = 1; }); });
      var orphan = K.all().filter(function (r) { return r.subject.school !== "middle" && !used[r.std.code]; });
      var html = '<div class="grid g4" style="margin-bottom:10px"><div class="stat"><div class="v">' + M.length + '</div><div class="l">2015 성취기준</div></div>' +
        '<div class="stat"><div class="v">' + M.filter(function (s) { return (s.to || []).length; }).length + '</div><div class="l">2022와 대응</div></div>' +
        '<div class="stat"><div class="v">' + M.filter(function (s) { return !s.match; }).length + '</div><div class="l">수능 문항 대상 아님</div></div>' +
        '<div class="stat"><div class="v">' + orphan.length + '</div><div class="l">2015 대응이 없는 2022(고등)</div></div></div>' +
        '<p class="small muted">원본 표: <code>2015-2022_성취기준_매핑.md</code> · 데이터: <code>data/mapping-2015.js</code> (to: 대응 2022 코드, match: 기출 고르는 조건). 특정 문항을 2022 성취기준에 더하려면 그 성취기준의 <code>kichul.items</code>, 빼려면 <code>kichul.exclude</code>에 문항 키를 적습니다.</p>';
      subj.forEach(function (sj) {
        html += '<h2 class="h2">' + esc(sj) + " <small>" + by[sj].length + '개</small></h2><div class="scroll"><table class="tbl"><thead><tr><th style="width:40%">2015 성취기준</th><th>대응 2022 성취기준</th><th class="n">기출</th></tr></thead><tbody>' +
          by[sj].map(function (s) {
            return "<tr><td><b>" + esc(s.code) + "</b> " + esc(s.text) + (s.why ? '<div class="small muted">' + esc(s.why) + "</div>" : "") + "</td><td>" +
              ((s.to || []).length ? s.to.map(function (c) { var r = K.find(c); return '<div><a href="' + link(c) + '">' + esc(c) + "</a> " + (r ? esc(r.std.title) : "") + "</div>"; }).join("") : '<span class="muted">대응 없음</span>') +
              '</td><td class="n">' + (s.match ? Kichul.count2015(s.code) : '<span class="muted">-</span>') + "</td></tr>";
          }).join("") + "</tbody></table></div>";
      });
      html += '<h2 class="h2">2015 대응이 없는 2022 성취기준 <small>기출 연결 없음</small></h2><ul class="topics">' + orphan.map(function (r) {
        return '<li><a class="topic" href="' + link(r.std.code) + '"><span><div class="t">' + esc(r.std.title) + '</div><div class="std"><b>' + esc(r.std.code) + "</b>" + esc(r.std.text) + "</div></span></a></li>";
      }).join("") + "</ul>";
      document.getElementById("mapbox").innerHTML = html;
    });
  }

  /* ───────── 교사 공유 자료: 활동 만들기 · 학습지 파일 · 링크 ─────────
     resources/{id}: { code, level, kind: activity|file|link, title, desc, steps[], questions[], sample,
                       file:{url,name,type,size}, url, forStudents, authorUid, authorName, school, createdAt, likes:{uid:1} } */
  var KIND = { activity: "활동", essay: "서·논술형", file: "학습지 파일", link: "링크" };
  /* 서·논술형: { etype: 서술형|논술형, passage, prompt, conditions[], minLen, maxLen, rubric:[{name,max,desc}], sample, origin } */
  function charCount(s) { s = String(s || ""); return { all: s.replace(/\n/g, "").length, nosp: s.replace(/\s/g, "").length }; }
  function lenNote(e, c) {
    if (!e.minLen && !e.maxLen) return "";
    var bad = (e.minLen && c.all < e.minLen) || (e.maxLen && c.all > e.maxLen);
    return ' <span style="color:' + (bad ? "var(--red)" : "var(--ok)") + '">(' + (e.minLen || 0) + "~" + (e.maxLen || "") + "자 " + (bad ? "벗어남" : "맞음") + ")</span>";
  }
  function rubricMax(e) { return (e.rubric || []).reduce(function (t, r) { return t + (Number(r.max) || 0); }, 0); }
  function parseRubric(txt) {
    return String(txt || "").split("\n").map(function (l) { return l.trim(); }).filter(Boolean).map(function (l) {
      var p = l.split("|").map(function (x) { return x.trim(); });
      return { name: p[0] || "", max: Math.max(0, Math.min(100, parseInt(p[1], 10) || 0)), desc: p.slice(2).join(" | ") };
    }).filter(function (r) { return r.name && r.max; });
  }
  function rubricTable(e) {
    return '<table class="tbl rubric"><thead><tr><th>채점 항목</th><th>채점 내용</th><th class="n">배점</th></tr></thead><tbody>' +
      (e.rubric || []).map(function (r) { return "<tr><td><b>" + esc(r.name) + "</b></td><td>" + rich(r.desc) + '</td><td class="n">' + r.max + "</td></tr>"; }).join("") +
      '<tr><td colspan="2"><b>합계</b></td><td class="n"><b>' + rubricMax(e) + "</b></td></tr></tbody></table>";
  }
  function loadResources(code) {
    return (T() ? DB.where("resources", "code", code) : DB.where("resources", "code", code, "forStudents", true))
      .then(function (l) { return l.sort(function (a, b) { return likeN(b) - likeN(a) || b.createdAt - a.createdAt; }); })
      .catch(function (e) { console.error(e); return []; });
  }
  function likeN(r) { return Object.keys(r.likes || {}).length; }
  function resCard(r, showStd) {
    var std = K.find(r.code);
    return '<a class="res-card" href="#/res/' + r.id + '"><span class="res-k k-' + r.kind + '">' + KIND[r.kind] + "</span>" +
      '<span class="res-t">' + esc(r.title) + "</span>" +
      '<span class="res-m">' + (showStd && std ? esc(std.subject.name + " · " + std.std.title) + " · " : "") + (r.level && LVBY[r.level] ? LVBY[r.level].name + " · " : "") +
      esc(r.authorName || "") + " 선생님 · " + fmtDate(r.createdAt) + (likeN(r) ? " · ♥ " + likeN(r) : "") + (r.forStudents ? "" : " · 교사만") + "</span></a>";
  }
  function fillResources(code) {
    var box = document.getElementById("res-box"); if (!box) return;
    loadResources(code).then(function (list) {
      if (!document.getElementById("res-box")) return;
      if (!list.length && !T()) { box.innerHTML = ""; return; }
      box.innerHTML = '<h2 class="h2">' + (T() ? "내가 만든 활동·학습지" : "선생님이 만든 활동") + " <small>" + list.length + "개</small></h2>" +
        (T() ? '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px"><a class="btn sm dark" href="#/res-new/' + encodeURIComponent(code) + '?kind=activity">+ 활동 만들기</a><a class="btn sm dark" href="#/res-new/' + encodeURIComponent(code) + '?kind=essay">+ 서·논술형 문항</a><a class="btn sm line" href="#/res-new/' + encodeURIComponent(code) + '?kind=file">+ 학습지 파일 올리기</a><a class="btn sm line" href="#/res-new/' + encodeURIComponent(code) + '?kind=link">+ 링크</a><a class="btn sm text" href="#/share">공유 자료실 전체 보기</a></div>' : "") +
        (list.length ? '<div class="res-list">' + list.map(function (r) { return resCard(r); }).join("") + "</div>" : '<div class="empty">아직 공유된 자료가 없습니다. 이 주제로 만든 활동이나 학습지를 처음으로 나눠 주세요.</div>');
    });
  }

  /* 자료 만들기·고치기 */
  function viewResEdit(code, q, editId) {
    if (!T()) return notFound();
    var kind = (/kind=(\w+)/.exec(q || "") || [])[1] || "activity";
    var load = editId ? DB.get("resources", editId) : Promise.resolve(null);
    load.then(function (r) {
      if (editId && (!r || (r.authorUid !== user().uid && !user().isAdmin))) return notFound();
      if (r) { kind = r.kind; code = r.code; }
      r = r || {};
      var st = K.find(code);
      document.title = (editId ? "자료 고치기" : "활동 만들기");
      var stdOpts = K.SUBJECTS.filter(function (s) { return s.count; }).map(function (s) {
        return '<optgroup label="' + esc(s.name) + '">' + s.areas.map(function (a) { return a.standards.map(function (x) {
          return '<option value="' + esc(x.code) + '"' + (x.code === code ? " selected" : "") + ">" + esc(x.title) + " (" + esc(x.code) + ")</option>"; }).join(""); }).join("") + "</optgroup>";
      }).join("");
      var html = '<main class="wrap narrow"><div class="crumbs"><a href="#/share">내 활동 자료</a><i>›</i>' + (editId ? "고치기" : "새 자료") + "</div>" +
        '<h1 class="title">' + (editId ? "자료 고치기" : "활동·학습지 만들기") + '</h1><p class="sub">지금은 이 브라우저에 저장됩니다. 수업 코드로 수업 중에 이 화면을 열면 학생 화면에도 그대로 보입니다. (선생님끼리 공유는 사이트 전체 로그인 단계에서 엽니다.)</p>' +
        '<form id="rf" class="box pad">' +
        '<div class="field"><span>종류</span><div class="seg">' + ["activity", "essay", "file", "link"].map(function (k) { return '<label><input type="radio" name="kind" value="' + k + '"' + (k === kind ? " checked" : "") + (editId ? " disabled" : "") + ">" + KIND[k] + "</label>"; }).join("") + "</div></div>" +
        '<div class="grid g2"><label class="field"><span>학습 주제</span><select class="input" name="code">' + stdOpts + "</select></label>" +
        '<label class="field"><span>단계</span><select class="input" name="level"><option value="">단계 구분 없음</option>' + LV.map(function (l) { return '<option value="' + l.key + '"' + (r.level === l.key ? " selected" : "") + ">" + l.name + "</option>"; }).join("") + "</select></label></div>" +
        '<label class="field"><span>제목</span><input class="input" name="title" required value="' + esc(r.title || "") + '" placeholder="예: 광고 속 설득 전략 찾기 모둠 활동"></label>' +
        '<label class="field"><span>안내 (활동 목표, 준비물, 진행 방법 등)</span><textarea class="input" name="desc">' + esc(r.desc || "") + "</textarea></label>" +
        '<div data-k="activity"><label class="field"><span>활동 순서 (한 줄에 한 단계)</span><textarea class="input" name="steps" placeholder="1. 모둠별로 광고 3편을 고른다&#10;2. ...">' + esc((r.steps || []).join("\n")) + "</textarea></label>" +
        '<label class="field"><span>학생 질문 (한 줄에 한 문항 — 학생이 답을 적고 과제로 제출할 수 있습니다)</span><textarea class="input" name="questions">' + esc((r.questions || []).join("\n")) + "</textarea></label>" +
        '<label class="field"><span>참고 예시 답안 (선택, 교사·학생 모두 \'참고 예시\'로 표시)</span><textarea class="input" name="sample">' + esc(r.sample || "") + "</textarea></label></div>" +
        '<div data-k="file"><label class="field"><span>학습지 파일 (PDF, 한글, 워드, 파워포인트, 그림 · 최대 ' + Math.round(FileStore.limit / 1048576) + "MB" + (Auth.mode === "local" ? ", 체험 모드는 이 브라우저에만 저장" : "") + ')</span><input class="input" type="file" name="file" accept=".pdf,.hwp,.hwpx,.doc,.docx,.ppt,.pptx,.png,.jpg,.jpeg"></label>' +
        (r.file ? '<p class="small muted">현재 파일: ' + esc(r.file.name) + " (새 파일을 고르면 바뀝니다)</p>" : "") + "</div>" +
        '<div data-k="essay"><div class="grid g2"><label class="field"><span>유형</span><select class="input" name="etype">' + ["서술형", "논술형"].map(function (x) { return "<option" + (r.etype === x ? " selected" : "") + ">" + x + "</option>"; }).join("") + "</select></label>" +
        '<label class="field"><span>분량 (공백 포함 글자 수, 선택)</span><span style="display:flex;gap:6px;align-items:center"><input class="input" name="minLen" type="number" min="0" value="' + esc(r.minLen || "") + '" placeholder="최소">~<input class="input" name="maxLen" type="number" min="0" value="' + esc(r.maxLen || "") + '" placeholder="최대"></span></label></div>' +
        '<label class="field"><span>제시문 (선택 — 저작권이 있는 글은 출처를 밝히고 필요한 부분만)</span><textarea class="input" name="passage">' + esc(r.passage || "") + "</textarea></label>" +
        '<label class="field"><span>발문 (문제)</span><textarea class="input" name="prompt" style="min-height:70px" placeholder="예: 제시문 (가)와 (나)의 관점을 비교하고, 자신의 견해를 밝히시오.">' + esc(r.prompt || "") + "</textarea></label>" +
        '<label class="field"><span>조건 (한 줄에 하나)</span><textarea class="input" name="conditions" style="min-height:70px" placeholder="(가)의 핵심 개념을 활용할 것&#10;두 문단으로 쓸 것">' + esc((r.conditions || []).join("\n")) + "</textarea></label>" +
        '<label class="field"><span>채점 기준 (한 줄에 한 항목: 항목 | 배점 | 채점 내용)</span><textarea class="input" name="rubric" placeholder="내용 이해 | 4 | 상(4) (가)의 관점을 정확히 요약 / 중(2) 일부만 요약 / 하(0) 요약 없음&#10;논증 | 4 | …&#10;표현·조건 | 2 | …">' + esc((r.rubric || []).map(function (x) { return x.name + " | " + x.max + " | " + x.desc; }).join("\n")) + "</textarea></label>" +
        '<label class="field"><span>예시 답안 (학생은 제출한 뒤에 볼 수 있음)</span><textarea class="input" name="esample">' + esc(r.kind === "essay" ? r.sample || "" : "") + "</textarea></label>" +
        '<label class="field"><span>출처 (자체 제작 / 대학 논술 문항카드·교육청 자료 등 — 기출을 옮길 때는 출처를 꼭 적어 주세요)</span><input class="input" name="origin" value="' + esc(r.origin || "") + '" placeholder="예: 자체 제작, 또는 2026학년도 ○○대 논술 문항카드"></label></div>' +
        '<div data-k="link"><label class="field"><span>링크 주소</span><input class="input" name="url" type="url" value="' + esc(r.url || "") + '" placeholder="https://"></label></div>' +
        '<label class="field" style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="forStudents"' + (r.forStudents ? " checked" : "") + "> <span style=\"margin:0\">학생 화면에도 보이기 (해당 주제의 학습 화면 아래에 나옵니다)</span></label>" +
        '<p class="small muted">출처가 있는 자료(교과서, 기관 자료 등)는 안내에 출처를 적어 주세요. 저작권이 있는 자료는 공유하지 않습니다.</p>' +
        '<div class="msg"></div><button class="btn dark">' + (editId ? "저장" : "저장하기") + "</button></form></main>";
      h(shell("teacher", html));
      var f = document.getElementById("rf");
      function sync() { var k = (f.querySelector("[name=kind]:checked") || {}).value || kind; f.querySelectorAll("[data-k]").forEach(function (d) { d.style.display = d.dataset.k === k ? "" : "none"; }); }
      f.querySelectorAll("[name=kind]").forEach(function (x) { x.onchange = sync; }); sync();
      f.onsubmit = function (ev) {
        ev.preventDefault();
        var fd = new FormData(f), msg = f.querySelector(".msg"), btn = f.querySelector("button");
        var k = editId ? kind : fd.get("kind");
        var data = { code: fd.get("code"), level: fd.get("level") || "", kind: k, title: String(fd.get("title")).trim(), desc: fd.get("desc") || "",
          forStudents: !!fd.get("forStudents"), updatedAt: Date.now() };
        if (k === "activity") {
          data.steps = String(fd.get("steps") || "").split("\n").map(function (x) { return x.trim(); }).filter(Boolean);
          data.questions = String(fd.get("questions") || "").split("\n").map(function (x) { return x.trim(); }).filter(Boolean);
          data.sample = fd.get("sample") || "";
          if (!data.steps.length && !data.questions.length && !data.desc.trim()) { msg.className = "msg err"; msg.textContent = "안내·활동 순서·질문 중 하나는 적어 주세요."; return; }
        }
        if (k === "essay") {
          data.etype = fd.get("etype"); data.passage = fd.get("passage") || ""; data.prompt = String(fd.get("prompt") || "").trim();
          data.conditions = String(fd.get("conditions") || "").split("\n").map(function (x) { return x.trim(); }).filter(Boolean);
          data.minLen = parseInt(fd.get("minLen"), 10) || 0; data.maxLen = parseInt(fd.get("maxLen"), 10) || 0;
          data.rubric = parseRubric(fd.get("rubric")); data.sample = fd.get("esample") || ""; data.origin = String(fd.get("origin") || "").trim();
          if (!data.prompt) { msg.className = "msg err"; msg.textContent = "발문을 적어 주세요."; return; }
          if (!data.rubric.length) { msg.className = "msg err"; msg.textContent = "채점 기준을 한 항목 이상 '항목 | 배점 | 내용' 형식으로 적어 주세요."; return; }
        }
        if (k === "link") { data.url = String(fd.get("url") || "").trim(); if (!/^https?:\/\//.test(data.url)) { msg.className = "msg err"; msg.textContent = "링크 주소를 확인해 주세요."; return; } }
        var file = fd.get("file");
        btn.disabled = true; msg.className = "msg"; msg.textContent = "저장 중…";
        var up = (k === "file" && file && file.size) ? FileStore.put(file) : Promise.resolve(null);
        up.then(function (fi) {
          if (k === "file" && !fi && !r.file) throw new Error("파일을 골라 주세요.");
          if (fi) data.file = fi;
          if (editId) return DB.update("resources", editId, data).then(function () { return editId; });
          var id = "r" + uid(), u = user();
          data.authorUid = u.uid; data.authorName = u.name; data.school = u.school || ""; data.createdAt = Date.now(); data.likes = {};
          return DB.set("resources", id, data).then(function () { return id; });
        }).then(function (id) { toast("저장했습니다."); location.hash = "#/res/" + id; })
          .catch(function (e) { btn.disabled = false; msg.className = "msg err"; msg.textContent = e.message || "저장하지 못했습니다(체험 모드는 브라우저 저장 공간이 작아 큰 파일을 담지 못할 수 있습니다)."; });
      };
    });
  }

  /* 자료 보기: 학생은 질문에 답을 적고(과제면 제출에 포함), 교사는 인쇄·과제 내기·좋아요 */
  function viewRes(id) {
    DB.get("resources", id).then(function (r) {
      if (!r || (!T() && !r.forStudents)) return notFound();
      var st = K.find(r.code), u = user(), mine = r.authorUid === u.uid || u.isAdmin, liked = (r.likes || {})[u.uid];
      document.title = r.title;
      var html = '<main class="wrap narrow"><div class="crumbs"><a href="#/">홈</a><i>›</i>' + (st ? '<a href="' + link(r.code) + '">' + esc(st.std.title) + "</a><i>›</i>" : "") + "공유 자료</div>" +
        '<div class="small muted">' + KIND[r.kind] + (r.level && LVBY[r.level] ? " · " + LVBY[r.level].name + " 단계" : "") + " · " + esc(r.authorName || "") + " 선생님 · " + fmtDate(r.createdAt) + "</div>" +
        '<h1 class="title">' + esc(r.title) + "</h1>" + (r.desc ? '<div class="prose"><p>' + rich(r.desc) + "</p></div>" : "");
      if (r.kind === "essay") {
        /* 학생이 제출했거나 교사이면 예시 답안 공개. 과제가 아닌 연습이면 글을 쓴 뒤 '비교하기'로 공개 */
        var asgs = myAssign.filter(function (x2) { return (x2.a.items || []).some(function (it) { return it.res === id; }); });
        var submitted = asgs.some(function (x2) { return x2.sub && x2.sub.status === "submitted"; });
        var graded = asgs.map(function (x2) { return x2.sub && x2.sub.scores && x2.sub.scores[id]; }).filter(function (m) { return m && Object.keys(m).length; })[0];
        html += '<div class="essay-meta"><span class="chip">' + esc(r.etype || "서·논술형") + "</span>" + (r.minLen || r.maxLen ? " 분량: 공백 포함 " + (r.minLen || 0) + "~" + (r.maxLen || "") + "자" : "") + " · 배점 " + rubricMax(r) + "점" + (r.origin ? ' · 출처: ' + esc(r.origin) : "") + "</div>";
        if (r.passage) html += '<div class="passage">' + rich(r.passage) + "</div>";
        html += '<div class="essay-prompt">' + rich(r.prompt) + "</div>";
        if ((r.conditions || []).length) html += '<div class="essay-cond"><b>조건</b><ul>' + r.conditions.map(function (c2) { return "<li>" + rich(c2) + "</li>"; }).join("") + "</ul></div>";
        if (!T()) html += '<textarea class="input essay-write" data-draft="res|' + esc(id) + '|0" placeholder="여기에 답안을 쓰세요. 쓴 내용은 이 브라우저에 저장되고, 과제로 받은 문항이면 과제 제출 때 함께 제출됩니다."' + (submitted ? " readonly" : "") + '></textarea><div class="small muted" data-count></div>';
        html += '<h3 style="font-size:17px;margin:18px 0 6px">채점 기준</h3>' + rubricTable(r);
        if (!T()) html += '<div class="think" style="margin-top:12px"><div class="lb">제출 전 스스로 점검</div>' + (r.rubric || []).map(function (rb, i) { return '<label class="small" style="display:block"><input type="checkbox" data-self="' + i + '"> ' + esc(rb.name) + " — " + esc(String(rb.desc).split("/")[0]) + "</label>"; }).join("") +
          (r.conditions || []).map(function (c2) { return '<label class="small" style="display:block"><input type="checkbox"> 조건: ' + esc(c2) + "</label>"; }).join("") + "</div>";
        if (graded) { var gt = 0; Object.keys(graded).forEach(function (i) { gt += Number(graded[i]); });
          html += '<div class="tnote"><h4>선생님 채점</h4>' + (r.rubric || []).map(function (rb, i) { return esc(rb.name) + " " + (graded[i] != null ? graded[i] : "-") + "/" + rb.max; }).join(" · ") + " → <b>" + gt + "/" + rubricMax(r) + "</b></div>"; }
        if (r.sample) {
          if (T() || submitted) html += '<h3 style="font-size:17px;margin:18px 0 6px">예시 답안</h3><div class="answer"><span class="muted small">(정답이 아니라 채점 기준을 만족하는 한 가지 예입니다)</span><br>' + rich(r.sample) + "</div>";
          else if (!asgs.length) html += '<button class="btn sm line" style="margin-top:12px" data-cmp>예시 답안과 비교하기</button><div class="answer hidden" data-cmpbox><span class="muted small">(정답이 아니라 채점 기준을 만족하는 한 가지 예입니다)</span><br>' + rich(r.sample) + "</div>";
          else html += '<p class="small muted" style="margin-top:12px">예시 답안은 과제를 제출한 뒤에 볼 수 있습니다.</p>';
        }
      } else if (r.kind === "activity") {
        if ((r.steps || []).length) html += '<h3 style="font-size:18px;margin:18px 0 6px">활동 순서</h3><ol class="act-steps">' + r.steps.map(function (s) { return "<li>" + rich(s.replace(/^\d+[.)]\s*/, "")) + "</li>"; }).join("") + "</ol>";
        (r.questions || []).forEach(function (qq, i) {
          html += '<div class="task"><div class="q">' + (i + 1) + ". " + rich(qq) + '</div><textarea class="input" data-draft="res|' + esc(id) + "|" + i + '" placeholder="답을 적어 보세요."></textarea></div>';
        });
        if (r.sample) html += '<button class="btn sm line" data-reveal>참고 예시 보기</button><div class="answer hidden"><b>참고 예시</b> <span class="muted small">(정답이 아니라 한 가지 예입니다)</span><br>' + rich(r.sample) + "</div>";
      } else if (r.kind === "file" && r.file) {
        var img = /^image\//.test(r.file.type || "");
        html += (img ? '<figure class="media" style="margin:0 0 10px"><img src="' + esc(r.file.url) + '" alt="' + esc(r.file.name) + '"></figure>' : "") +
          '<p><a class="btn dark" href="' + esc(r.file.url) + '" download="' + esc(r.file.name) + '" target="_blank" rel="noopener">파일 내려받기 — ' + esc(r.file.name) + "</a> <span class=\"muted small\">" + Math.max(1, Math.round((r.file.size || 0) / 1024)) + "KB</span></p>";
      } else if (r.kind === "link") {
        html += '<p><a class="btn dark" href="' + esc(r.url) + '" target="_blank" rel="noopener">링크 열기 ↗</a> <span class="muted small">' + esc(r.url) + "</span></p>";
      }
      if (!T() && (r.kind === "activity" || r.kind === "essay")) html += '<div class="done-row"><span class="small muted">적은 답은 이 브라우저에 저장되고, 과제로 받은 ' + (r.kind === "essay" ? "문항" : "활동") + "이면 과제 제출 때 함께 제출됩니다.</span><button class=\"btn dark\" data-resdone>" + (progress.done["res:" + id] ? "✓ 완료함 (취소)" : (r.kind === "essay" ? "답안 작성 완료" : "활동 완료")) + "</button></div>";
      if (T()) html += '<div class="done-row"><span style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn sm line" data-like>' + (liked ? "♥ 좋아요 취소" : "♡ 좋아요") + " " + likeN(r) + "</button>" +
        (r.kind === "activity" || r.kind === "essay" ? '<a class="btn sm line" href="#/print/' + encodeURIComponent(r.code) + "?res=" + id + '">학습지로 인쇄</a><a class="btn sm line" href="#/classes/new-assignment/?res=' + id + '">이 ' + (r.kind === "essay" ? "문항" : "활동") + "으로 과제 내기</a>" : "") + "</span>" +
        (mine ? '<span style="display:flex;gap:6px"><a class="btn sm line" href="#/res-edit/' + id + '">고치기</a><button class="btn sm danger" data-del>삭제</button></span>' : "<span></span>") + "</div>";
      h(shell(T() ? "teacher" : "", html + "</main>"));
      $app.querySelectorAll("[data-draft]").forEach(function (ta) { ta.value = getDraft(ta.dataset.draft); ta.oninput = function () { setDraft(ta.dataset.draft, ta.value); }; });
      $app.querySelectorAll("[data-reveal]").forEach(function (b) { b.onclick = function () { b.nextElementSibling.classList.toggle("hidden"); }; });
      var wr = $app.querySelector(".essay-write"), cntBox = $app.querySelector("[data-count]");
      function upd() { if (!wr) return; var c3 = charCount(wr.value); cntBox.innerHTML = "공백 포함 " + c3.all + "자 · 공백 제외 " + c3.nosp + "자" + lenNote(r, c3); }
      if (wr) { wr.addEventListener("input", upd); upd(); }
      var cmp = $app.querySelector("[data-cmp]");
      if (cmp) cmp.onclick = function () {
        if (wr && charCount(wr.value).nosp < 50) { toast("먼저 답안을 써 본 뒤에 비교해 보세요(공백 제외 50자 이상)."); return; }
        $app.querySelector("[data-cmpbox]").classList.toggle("hidden");
      };
      var dn = $app.querySelector("[data-resdone]");
      if (dn) dn.onclick = function () {
        var on = !progress.done["res:" + id]; progress.done["res:" + id] = on ? 1 : 0; saveProgress();
        syncAssign(r.code, "res:" + id, on); toast(on ? "완료로 표시했습니다." : "완료 표시를 취소했습니다."); viewRes(id);
      };
      var lk = $app.querySelector("[data-like]");
      if (lk) lk.onclick = function () { var L = r.likes || {}; if (L[u.uid]) delete L[u.uid]; else L[u.uid] = 1; DB.update("resources", id, { likes: L }).then(function () { viewRes(id); }); };
      var del = $app.querySelector("[data-del]");
      if (del) del.onclick = function () { if (confirm("이 자료를 삭제할까요?")) DB.remove("resources", id).then(function () { toast("삭제했습니다."); location.hash = st ? link(r.code) : "#/share"; }); };
    });
  }

  /* 공유 자료실: 모든 교사가 올린 자료 */
  function viewShare() {
    if (!T()) return notFound();
    document.title = "내 활동 자료";
    h(shell("teacher", '<main class="wrap"><h1 class="title">내 활동 자료</h1><p class="sub">이 브라우저에서 만든 활동·학습지·링크입니다. 학습 주제 화면에서도 바로 만들 수 있고, 수업 코드로 수업 중에 열면 학생 화면에도 보입니다.</p>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px"><input class="input" id="sq" placeholder="제목·주제로 찾기" style="max-width:280px"><select class="input" id="ss" style="max-width:220px"><option value="">모든 과목</option>' +
      K.SUBJECTS.filter(function (s) { return s.count; }).map(function (s) { return '<option value="' + s.id + '">' + esc(s.name) + "</option>"; }).join("") + '</select><select class="input" id="sk" style="max-width:160px"><option value="">모든 종류</option>' +
      Object.keys(KIND).map(function (k) { return '<option value="' + k + '">' + KIND[k] + "</option>"; }).join("") + '</select><label class="small" style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="sm"> 내 자료만</label></div>' +
      '<div id="slist"><div class="loading">불러오는 중…</div></div></main>'));
    DB.list("resources").then(function (all) {
      all.sort(function (a, b) { return b.createdAt - a.createdAt; });
      function draw() {
        var q = document.getElementById("sq").value.trim().toLowerCase(), s = document.getElementById("ss").value, k = document.getElementById("sk").value, m = document.getElementById("sm").checked;
        var list = all.filter(function (r) {
          var st = K.find(r.code);
          if (s && (!st || st.subject.id !== s)) return false;
          if (k && r.kind !== k) return false;
          if (m && r.authorUid !== user().uid) return false;
          return !q || (r.title + " " + (st ? st.std.title + " " + st.std.code : "") + " " + (r.authorName || "")).toLowerCase().indexOf(q) >= 0;
        });
        document.getElementById("slist").innerHTML = list.length ? '<div class="res-list">' + list.map(function (r) { return resCard(r, true); }).join("") + "</div>" : '<div class="empty">조건에 맞는 자료가 없습니다.</div>';
      }
      ["sq", "ss", "sk", "sm"].forEach(function (x) { document.getElementById(x).oninput = draw; document.getElementById(x).onchange = draw; });
      draw();
    });
  }

  /* ───────── 학습지 미리보기·인쇄 ───────── */
  function viewPrint(code, q) {
    if (!T()) return notFound();
    var r = K.find(code); if (!r) return notFound();
    var st = r.std, s = r.subject, mid = isMiddle(s);
    var qp = {}; String(q || "").split("&").forEach(function (p) { var kv = p.split("="); if (kv[0]) qp[kv[0]] = decodeURIComponent(kv[1] || ""); });
    document.title = "학습지 미리보기 — " + st.title;
    var html = '<main class="wrap print-wrap"><div class="crumbs no-print"><a href="' + link(code) + '">' + esc(st.title) + '</a><i>›</i>학습지 미리보기</div>' +
      '<div class="print-layout"><aside class="print-opts no-print box pad"><h3 style="font-size:17px;margin-bottom:10px">인쇄할 내용</h3>' +
      '<label><input type="checkbox" name="sec" value="concept" checked> 개념 정리</label>' +
      LV.map(function (l) { return '<label><input type="checkbox" name="sec" value="' + l.key + '"' + (qp.res ? "" : " checked") + "> " + l.name + " 단계</label>"; }).join("") +
      (mid ? "" : '<label><input type="checkbox" name="kq" checked> 기출 문항 포함</label>') +
      '<label><input type="checkbox" name="src" checked> 근거 자료 표시</label>' +
      '<label><input type="checkbox" name="ans"' + (qp.ans === "1" ? " checked" : "") + "> 정답·참고 예시 포함(교사용)</label>" +
      '<label><input type="checkbox" name="lines" checked> 답 쓰는 줄 넣기</label>' +
      '<label><input type="checkbox" name="big"> 글자 크게</label>' +
      '<div id="po-res" class="small" style="margin-top:8px"></div>' +
      '<label class="field" style="margin-top:10px"><span>학습지 머리말(선택)</span><input class="input" name="head" placeholder="예: 2학년 국어 3단원"></label>' +
      '<button class="btn dark block" data-print style="margin-top:6px">인쇄하기</button><p class="small muted" style="margin-top:8px">인쇄 창에서 \'PDF로 저장\'을 고르면 파일로도 받을 수 있습니다.</p>' +
      (asgCan() ? '<button class="btn line block" data-asg style="margin-top:10px">이 활동지를 과제로 내기</button><p class="small muted" style="margin-top:6px">고른 단계의 질문·활동은 글로 답하는 문항으로, 기출은 고르는 문항으로 냅니다. 학생은 위쪽 \'과제\' 탭에서 풀어 제출합니다.</p>' : "") + '</aside>' +
      '<div class="paper-stack"><div class="loading">학습지를 만드는 중…</div></div></div></main>';
    h(shell(s.school, html));
    var opts = $app.querySelector(".print-opts"), resList = [];
    var need = mid ? Promise.resolve() : Kichul.load();
    Promise.all([need, loadResources(code)]).then(function (x) {
      resList = (x[1] || []).filter(function (rr) { return rr.kind === "activity" || rr.kind === "essay"; });
      document.getElementById("po-res").innerHTML = resList.length ? "<b>공유 활동·서·논술형 넣기</b>" + resList.map(function (rr) {
        return '<label><input type="checkbox" name="res" value="' + rr.id + '"' + (qp.res === rr.id ? " checked" : "") + "> " + (rr.kind === "essay" ? "[서·논술형] " : "") + esc(rr.title) + "</label>"; }).join("") +
        (resList.some(function (rr) { return rr.kind === "essay"; }) ? '<label><input type="checkbox" name="rub" checked> 서·논술형 채점 기준 함께 인쇄</label>' : "") : "";
      opts.querySelectorAll("input").forEach(function (i) { i.onchange = draw; i.oninput = draw; });
      draw();
    });
    /* v164: 그림(지문·보기)이 다 뜬 뒤에 인쇄 — 덜 뜬 채 인쇄하면 지문 자리가 빈 상자로 나온다 */
    $app.querySelector("[data-print]").onclick = function () { var bt = this, st0 = $app.querySelector(".paper-stack"); bt.disabled = true; bt.textContent = "그림을 불러오는 중…";
      var go = function () { bt.disabled = false; bt.textContent = "인쇄하기"; window.print(); };
      Promise.race([paperImages(st0), new Promise(function (r) { setTimeout(r, 8000); })]).then(go, go); };
    var ab = $app.querySelector("[data-asg]");
    if (ab) ab.onclick = function () {
      var on = {}, rs = {}; opts.querySelectorAll("[name=sec]:checked").forEach(function (i) { on[i.value] = 1; });
      opts.querySelectorAll("[name=res]:checked").forEach(function (i) { rs[i.value] = 1; });
      var o = { kq: !mid && opts.querySelector("[name=kq]").checked };
      asgGo(asgWorksheet(r, on, o, rs, resList), "이 활동지", { title: st.title + " 활동지", msg: (on.concept ? "개념 정리와 " : "") + "그림·영상 자료는 ‘불휘 기픈 남ᄀᆞᆫ’의 ‘" + st.title + "’ 화면에서 함께 볼 수 있어요." });
    };
    function draw() {
      var on = {}; opts.querySelectorAll("[name=sec]:checked").forEach(function (i) { on[i.value] = 1; });
      var o = { ans: opts.querySelector("[name=ans]").checked, lines: opts.querySelector("[name=lines]").checked, kq: !mid && opts.querySelector("[name=kq]").checked, src: opts.querySelector("[name=src]").checked };
      var rs = {}; opts.querySelectorAll("[name=res]:checked").forEach(function (i) { rs[i.value] = 1; });
      var head = opts.querySelector("[name=head]").value;
      var p = '<article class="paper' + (opts.querySelector("[name=big]").checked ? " big" : "") + '">' +
        '<header class="paper-head"><div><div class="ph-sub">' + esc(head || (s.name + " · " + r.area.name)) + '</div><div class="ph-title">' + esc(st.title) + "</div>" +
        '<div class="ph-kw">' + esc((st.keywords || []).join(" · ")) + "</div></div>" +
        '<table class="ph-name"><tr><th>학년</th><td></td><th>반</th><td></td><th>번호</th><td></td></tr><tr><th>이름</th><td colspan="5"></td></tr></table></header>';
      if (on.concept) {
        p += '<section class="ps"><h2>개념 정리</h2>' + ((st.concepts || []).length ? '<table class="pc">' + st.concepts.map(function (c) { return "<tr><th>" + esc(c.term) + "</th><td>" + rich(c.desc) + (o.src && (st.sources || [])[c.src] ? ' <sup>[' + (c.src + 1) + "]</sup>" : "") + "</td></tr>"; }).join("") + "</table>" : "") +
          (st.explain || []).map(function (x) { return "<p>" + rich(x) + "</p>"; }).join("") + "</section>";
      }
      LV.forEach(function (l) {
        if (!on[l.key]) return;
        var lv = (st.levels || {})[l.key] || {}, n = 0, p0 = p, len0;
        p += '<section class="ps"><h2>' + l.name + " 단계 <small>" + esc(lv.goal || "") + "</small></h2>"; len0 = p.length;
        if (mid) {
          (lv.blocks || []).forEach(function (b) {
            p += '<div class="pb"><h3>' + esc(b.title || "") + "</h3>";
            var m = b.media || ((b.kind === "image" || b.kind === "svg" || b.kind === "video") ? b : null);
            if (m) { var tp = m.type || m.kind;
              if (tp === "image") p += '<img class="pimg" src="' + esc(m.src || m.url) + '" alt=""><div class="pcap">' + esc((m.caption || "") + (m.source ? " — " + m.source : "") + (m.license ? " (" + m.license + ")" : "")) + "</div>";
              else if (tp === "svg") p += '<div class="psvg">' + cleanSvg(m.svg) + "</div>";
              else if (tp === "video") p += '<div class="pcap">▶ 영상: ' + esc(m.title || "") + " — " + esc(m.url || "") + "</div>"; }
            if (b.text) p += '<div class="pscene">' + rich(b.text) + "</div>";
            (b.think || []).forEach(function (t2) { n++; p += '<div class="pq">' + n + ". " + rich(t2) + "</div>" + (o.lines ? '<div class="plines l3"></div>' : ""); });
            if (b.kind === "activity") { if ((b.steps || []).length) p += "<ol>" + b.steps.map(function (x) { return "<li>" + rich(x) + "</li>"; }).join("") + "</ol>"; if (o.lines) p += '<div class="plines l5"></div>'; if (o.ans && b.sample) p += '<div class="pans"><b>참고 예시</b> ' + rich(b.sample) + "</div>"; }
            p += "</div>";
          });
        } else {
          (lv.items || []).filter(function (it) { return it.kind === "task"; }).forEach(function (it) {
            n++; p += '<div class="pb">' + (it.passage ? '<div class="pscene">' + rich(it.passage) + "</div>" : "") + '<div class="pq">' + n + ". " + rich(it.q) + "</div>" +
              ((it.guide || []).length ? '<div class="pguide">평가 기준: ' + it.guide.map(esc).join(" / ") + "</div>" : "") + (o.lines ? '<div class="plines l6"></div>' : "") +
              (o.ans && it.sample ? '<div class="pans"><b>참고 예시 답안</b> ' + rich(it.sample) + "</div>" : "") + "</div>";
          });
          if (o.kq) {
            var sel = Kichul.select(st, s, r.area)[l.key] || [];
            /* v175: 지문과 그 지문에 딸린 문항을 한 묶음(.pset)으로 싸서 한 쪽에 함께 싣는다 — 쪽에 넘치면 조금 줄이고(fitSets), 그래도 넘치면 새 쪽 첫머리부터 싣는다 */
            var lastP = null, open = false;
            sel.forEach(function (k) { var it = Kichul.item(k), pk = it && it.passage ? it.passage.key : null, same = !!pk && pk === lastP;
              if (!it) return;
              if (!same) { if (open) p += "</div>"; p += '<div class="pset">'; open = true; }
              p += printKq(it, o.ans, same); lastP = pk; });
            if (open) p += "</div>";
          }
        }
        if (p.length === len0) { p = p0; return; }   /* v164: 실을 것이 없는 단계는 제목만 덩그러니 싣지 않는다 */
        p += "</section>";
      });
      var rub = opts.querySelector("[name=rub]") && opts.querySelector("[name=rub]").checked;
      resList.filter(function (rr) { return rs[rr.id] && rr.kind === "essay"; }).forEach(function (e) {
        var rows = Math.max(6, Math.min(30, Math.ceil((e.maxLen || 600) / 38)));
        p += '<section class="ps"><h2>' + esc(e.etype || "서·논술형") + " — " + esc(e.title) + " <small>배점 " + rubricMax(e) + "점" + (e.minLen || e.maxLen ? " · 공백 포함 " + (e.minLen || 0) + "~" + (e.maxLen || "") + "자" : "") + "</small></h2>" +
          (e.passage ? '<div class="pscene">' + rich(e.passage) + "</div>" : "") + '<div class="pq">' + rich(e.prompt) + "</div>" +
          ((e.conditions || []).length ? '<div class="pguide">조건: ' + e.conditions.map(esc).join(" / ") + "</div>" : "") +
          '<div class="plines" style="height:' + rows * 8 + 'mm"></div>' +
          (rub ? '<table class="pc"><tr><th>채점 항목</th><td><b>채점 내용</b> (배점)</td></tr>' + (e.rubric || []).map(function (rb) { return "<tr><th>" + esc(rb.name) + "</th><td>" + rich(rb.desc) + " (" + rb.max + ")</td></tr>"; }).join("") + "</table>" : "") +
          (o.ans && e.sample ? '<div class="pans"><b>예시 답안</b> ' + rich(e.sample) + "</div>" : "") +
          (e.origin ? '<div class="pcap" style="text-align:left">출처: ' + esc(e.origin) + "</div>" : "") + "</section>";
      });
      resList.filter(function (rr) { return rs[rr.id] && rr.kind !== "essay"; }).forEach(function (rr) {
        p += '<section class="ps"><h2>활동 — ' + esc(rr.title) + ' <small>' + esc(rr.authorName || "") + " 선생님</small></h2>" + (rr.desc ? "<p>" + rich(rr.desc) + "</p>" : "") +
          ((rr.steps || []).length ? "<ol>" + rr.steps.map(function (x) { return "<li>" + rich(x.replace(/^\d+[.)]\s*/, "")) + "</li>"; }).join("") + "</ol>" : "") +
          (rr.questions || []).map(function (x, i) { return '<div class="pq">' + (i + 1) + ". " + rich(x) + "</div>" + (o.lines ? '<div class="plines l4"></div>' : ""); }).join("") +
          (o.ans && rr.sample ? '<div class="pans"><b>참고 예시</b> ' + rich(rr.sample) + "</div>" : "") + "</section>";
      });
      if (o.src && (st.sources || []).length) p += '<footer class="psrc"><b>근거 자료</b> ' + st.sources.map(function (x, i) { return "[" + (i + 1) + "] " + esc(x.t); }).join(" · ") + "</footer>";
      p += '<footer class="pfoot">국어의 모든 것 · 2022 개정 교육과정' + (o.kq ? " · 기출 문항 저작권: 한국교육과정평가원" : "") + "</footer></article>";
      $app.querySelector(".paper-stack").innerHTML = p;
      paperImages($app.querySelector(".paper-stack"));
    }
  }
  /* v164: 지문은 쪽을 넘겨 이어 싣고(.ppass), 문항(발문+보기+선지, .pkq-q)은 쪼개지 않는다. 선지가 상자 안에 있으면 선지를 되풀이하지 않는다 */
  function printKq(it, ans, noPass) {
    if (!it) return "";
    var ex = it.exam.replace("학년도 ", " ").replace("대학수학능력시험", "수능").replace("모의평가", "모평");
    var o = '<div class="pkq' + (it.passage && !noPass ? "" : " solo") + '">';
    /* v165: 지문 위에 원본의 지문 안내문(큰 발문)을 단다 — 문항과 다음 지문이 뚜렷이 갈린다. 바로 앞 문항과 같은 지문이면 지문을 되풀이하지 않는다 */
    if (it.passage && !noPass) o += '<div class="pinst">[' + esc(it.range) + "] " + esc(it.passage.inst || "") + "</div>";
    if (it.passage && !noPass) o += it.passage.fig ? '<div class="ppass pfigs">' + figImgs(it.passage.fig, "지문", 1) + "</div>" : '<div class="ppass">' + bankBr(it.passage.text, it.passage.brackets) + "</div>";
    o += '<div class="pkq-q"><div class="pq">' + bank(it.stem) + ' <span class="pex">(' + esc(ex) + " " + it.no + "번)</span></div>";
    if (it.fig && it.fig.m === "bogi") o += figImgs(it.fig.f, "보기", 1, it.fig.w || 872);
    else if (it.bogi && !(it.fig && it.fig.m === "ch")) { var m = /^<\s*([^<>]{1,12}?)\s*>\s*/.exec(plain(it.bogi)); o += '<div class="bogi">' + (m ? '<span class="bl">&lt; ' + esc(m[1]) + " &gt;</span>" + bankBr(it.bogi.slice(it.bogi.indexOf(">") + 1).replace(/^\s+/, ""), it.bogiBrackets) : bankBr(it.bogi, it.bogiBrackets)) + "</div>"; }
    if (it.fig && it.fig.m === "ch") o += figImgs(it.fig.f, "선택지", 1, it.fig.w || 872);
    if (!chInBox(it)) o += '<ol class="pch">' + [1, 2, 3, 4, 5].map(function (n) { return '<li><span class="cn">' + CIRC[n] + "</span><span>" + bank(it.choices[n - 1] || "") + "</span></li>"; }).join("") + "</ol>";
    if (ans) o += '<div class="pans">정답 ' + CIRC[it.answer] + "</div>";
    return o + "</div></div>";
  }
  /* v164: 그림 지문을 줄 사이 흰 곳에서 잘게 나눠(.pstrip) 글 지문처럼 쪽·단을 넘겨 이어 싣는다 — 그림 한 장이 통째로 다음 쪽으로 밀려 빈 쪽이 생기지 않게 */
  var STRIP_CUTS = {};
  function stripCuts(img) {
    var W = img.naturalWidth, H = img.naturalHeight; if (!W || !H) return null;
    var sc = Math.min(1, 600 / W), w = Math.round(W * sc), hh = Math.round(H * sc), d;
    try { var c = document.createElement("canvas"); c.width = w; c.height = hh; var x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, w, hh); x.drawImage(img, 0, 0, w, hh); d = x.getImageData(0, 0, w, hh).data; } catch (e) { return null; }
    var lim = Math.max(6, Math.round(w * 0.014)), cuts = [0], y, i, n, run = 0, o;   /* 상자 옆선쯤은 빈 줄로 본다 */
    for (y = 0; y <= hh; y++) {
      n = lim + 1;
      if (y < hh) { n = 0; o = y * w * 4; for (i = 0; i < w && n <= lim; i++, o += 4) if (d[o] + d[o + 1] + d[o + 2] < 480) n++; }
      if (n <= lim) run++;
      else { if (run >= 4 && y - run > 0) cuts.push((y - run / 2) / hh); run = 0; }
    }
    cuts.push(1);
    var min = 26 * sc * 1.4 / hh, out = [], a = 0;                 /* 너무 낮은 조각은 다음 조각과 합친다 */
    for (i = 1; i < cuts.length; i++) if (cuts[i] - a >= min || i === cuts.length - 1) { out.push([a, cuts[i]]); a = cuts[i]; }
    if (out.length > 1 && out[out.length - 1][1] - out[out.length - 1][0] < min) { o = out.pop(); out[out.length - 1][1] = o[1]; }
    return { r: H / W, s: out };
  }
  /* 지문 그림(여러 장일 수 있음)을 조각으로 나눈 뒤 시험지처럼 두 단으로 놓는다. 한 띠(.pband)는 반 쪽 높이를 넘지 않게 하고 띠는 쪼개지 않는다
     — 읽는 차례: 띠의 왼쪽 단 → 오른쪽 단 → 다음 띠. (CSS 다단은 쪽을 넘길 때 빈 쪽이 생겨 쓰지 않는다) */
  function stripBands(box) {
    var imgs = [].slice.call(box.children).filter(function (x) { return x.tagName === "IMG"; }); if (!imgs.length) return;
    var strips = [], ok = true, T = 0;
    imgs.forEach(function (img) {
      var src = img.getAttribute("src"), k = STRIP_CUTS[src] || (STRIP_CUTS[src] = stripCuts(img)); if (!k) { ok = false; return; }
      k.s.forEach(function (z) { var hgt = z[1] - z[0]; strips.push({ h: hgt * k.r, html: '<div class="pstrip" style="padding-top:' + (hgt * k.r * 100).toFixed(4) + '%"><img src="' + esc(src) + '" alt="" style="top:' + (-z[0] / hgt * 100).toFixed(4) + '%"></div>' }); T += hgt * k.r; });
    });
    if (!ok || strips.length < 2) return;
    var MAXC = 1.45, nb = Math.max(1, Math.ceil(T / (2 * MAXC))), per = T / nb, html = "", i = 0, j;   /* 단 너비의 1.45배(약 125mm)까지 */
    function cut(from, to) { var o = ""; for (var q = from; q < to; q++) o += strips[q].html; return o; }
    for (var bn = 0; bn < nb && i < strips.length; bn++) {
      var end = i, acc = 0;
      while (end < strips.length && (bn === nb - 1 || end === i || acc + strips[end].h / 2 <= per)) { acc += strips[end].h; end++; }
      var mid = i, c = 0; while (mid < end && c < acc / 2) { c += strips[mid].h; mid++; }
      if (end - i > 1 && mid === end) mid = end - 1;
      html += '<div class="pband"><div class="pcol">' + cut(i, mid) + '</div><div class="pcol">' + cut(mid, end) + "</div></div>";
      i = end;
    }
    box.innerHTML = html;
  }
  /* 학습지 안 그림이 모두 뜬 뒤에 지문 그림을 나눈다(인쇄 직전에도 부른다) */
  function paperImages(root) {
    return Promise.all([].map.call(root.querySelectorAll("img"), function (im) {
      return im.complete ? 0 : new Promise(function (res) { im.addEventListener("load", res); im.addEventListener("error", res); });
    })).then(function () { [].forEach.call(root.querySelectorAll(".ppass.pfigs"), stripBands); fitSets(root); });
  }
  /* v175: 지문+문항 묶음이 인쇄 한 쪽(A4, 위아래 여백 14mm → 269mm)을 넘으면 85%까지 줄여 한 쪽에 맞춘다.
     85%로도 넘치는 긴 묶음은 줄이지 않고 새 쪽 첫머리부터 싣는다(.long — 지문은 쪽을 넘겨 잇고 문항만 쪼개지 않는다) */
  var PAGE_MM = 269, FIT_MIN = 0.85;
  function fitSets(root) {
    var sets = root.querySelectorAll(".pset"); if (!sets.length) return;
    var probe = document.createElement("div"); probe.style.cssText = "position:absolute;visibility:hidden;height:" + PAGE_MM + "mm"; document.body.appendChild(probe);
    var pageH = probe.getBoundingClientRect().height * 0.985; probe.remove();   /* 줄 높이 어긋남을 생각해 조금 덜 잡는다 */
    [].forEach.call(sets, function (el) {
      el.classList.remove("long"); el.style.zoom = "";
      /* 단계 첫 묶음은 단계 제목(h2)과 같은 쪽에 붙어 다니므로 그 높이만큼 덜 잡는다 */
      var pv = el.previousElementSibling, lim = pageH;
      if (pv && /^H[23]$/.test(pv.tagName)) { var cs = getComputedStyle(pv); lim -= pv.getBoundingClientRect().height + parseFloat(cs.marginTop || 0) + parseFloat(cs.marginBottom || 0); }
      var hh = el.getBoundingClientRect().height; if (hh <= lim) return;
      var z = Math.floor(lim / hh * 100) / 100;
      if (z >= FIT_MIN) { el.style.zoom = z; if (el.getBoundingClientRect().height > lim) el.style.zoom = Math.max(FIT_MIN, z - 0.02); }
      else el.classList.add("long");
    });
  }

  /* ───────── v184: 최소 성취수준 보장지도 (#/mas) — data/mas.js ─────────
     고교학점제 이수 기준(출석 2/3 이상, 학업성취율 40% 이상)에 못 미칠 학생을 위한 예방지도(학기 중)·보충지도(학기 말).
     단위: 비상(박영민) 공통국어1·2 소단원. 문항마다 개념 코드를 붙여, 학생이 어느 개념에서 막히는지 본다.
     열쇠: 교과서 개념 문항 basic:mas:<Q코드>, 기초 개념 = '공통국어 따라잡기' 문항(basic:cuNN:1:n), 기초 진단 = 기초학력 8영역 1단계.
     v186 주소: #/mas/<책>(소단원 목록) · #/mas/u/<책>/<소단원>[/q 문제|/base 기초 다지기][#c-개념] · #/mas/u/<책>/<대단원>-0(단원 점검) · #/mas/diag(학생: 내 결과, 선생님: 학생별 현황) */
  var MASX = null;
  function masLoad() {
    return loadBasic().then(function () { masInit(); if (!MASX) throw new Error("보장지도 자료를 불러오지 못했습니다."); });
  }
  function masInit() {
    var M = window.MAS, B = window.BASIC; if (!M || !B || MASX) return;
    var X = { C: {}, K: {}, order: [] };
    function addC(o) { o.keys = []; X.C[o.c] = o; X.order.push(o.c); }
    function tag(k, c) { var a = X.K[k] || (X.K[k] = []); if (a.indexOf(c) < 0) a.push(c); if (X.C[c].keys.indexOf(k) < 0) X.C[c].keys.push(k); }
    (M.diag || []).forEach(function (aid) { var a = basicArea(aid); if (!a || a.unit) return; addC({ c: "D-" + aid, kind: "d", name: a.name, area: aid }); (a.sets["1"] || []).forEach(function (k) { if (B.items[k]) tag(k, "D-" + aid); }); });
    (M.base || []).forEach(function (b) { var u = basicArea(b.cu); if (!u) return; addC({ c: b.c, kind: "b", name: b.name, cu: b.cu, cuNo: u.no, cuName: u.name, stds: u.stds || [] }); (b.n || []).forEach(function (n) { var k = "basic:" + b.cu + ":1:" + n; if (B.items[k]) tag(k, b.c); }); });
    (M.concepts || []).forEach(function (c) { addC({ c: c.c, kind: "t", name: c.name, std: c.std || "", book: +c.book, u: String(c.u), desc: c.desc || "" }); });
    Object.keys(M.passages || {}).forEach(function (pid) { B.passages["mas-" + pid] = M.passages[pid]; });
    (M.items || []).forEach(function (x) {
      var k = "basic:mas:" + x.q;
      B.items[k] = { st: x.st, ch: x.ch, a: x.a, ex: x.ex, p: x.pid ? "mas-" + x.pid : null, bogi: x.bogi || "", mas: x };
      (x.c || []).forEach(function (c) { if (X.C[c]) tag(k, c); });
    });
    MASX = X;
  }
  function masBook(b) { var id = window.MAS.books[b]; return (window.TEXTBOOKS || []).filter(function (t) { return t.id === id; })[0] || { name: "공통국어" + b, units: [] }; }
  function masUnit(b, u) { return masBook(b).units.filter(function (x) { return x.u === u; })[0]; }
  function masBig(t) { var i = String(t || "").indexOf(" — "); return i < 0 ? ["", t] : [t.slice(0, i), t.slice(i + 3)]; }
  /* v196: 교과서 단원명 대신 성취기준으로 보인다(다른 교과서를 쓰는 선생님도 쓰도록). 소단원 번호(1-1 등)는 주소·문항 코드에만 남는다.
     같은 성취기준을 여러 묶음이 나눠 맡으면 다루는 갈래·제재를 덧붙인다 */
  var MAS_FOCUS = { "1|1-1": "서정 갈래", "1|1-2": "서사 갈래", "1|1-3": "극 갈래", "1|1-4": "교술 갈래", "2|4-1": "사랑을 다룬 작품", "2|4-2": "자연을 다룬 작품", "2|4-3": "웃음을 다룬 작품" };
  function masStd(c) { var r = K.find(c); return r ? r.std : null; }
  function masSC(c) { return String(c || "").replace(/^\[10공국\d-|\]$/g, ""); }   /* [10공국1-05-02] → 05-02 */
  function masCodes(b, u) { return (masUnit(b, u) || {}).std || []; }
  function masUL(b, u) {   /* 묶음 이름 = 성취기준 이름 */
    if (/-0$/.test(u)) return "여러 성취기준 종합 점검";
    var cs = masCodes(b, u), f = MAS_FOCUS[b + "|" + u], t = cs.map(function (c) { var x = masStd(c); return x ? x.title : c; });
    return !t.length ? u : f ? t[0] + " (" + f + ")" : t.join(" · ");
  }
  function masUN(b, u) {   /* 짧은 번호: 05-02·05-03 (종합 점검은 그 안의 성취기준) */
    if (/-0$/.test(u)) { var no = String(u).split("-")[0], g = masBigs(b).filter(function (x) { return x.no === no; })[0]; return "종합 점검" + (g ? " " + masBigCodes(b, g).map(masSC).join("·") : ""); }
    return masCodes(b, u).map(masSC).join("·") || u;
  }
  function masUT(b, u) { var cs = masCodes(b, u); return (cs.length ? cs[0] + (cs.length > 1 ? "·" + cs.slice(1).map(masSC).join("·") : "") : "공통국어" + b + " " + u) + " " + masUL(b, u); }   /* 과제 제목 */
  function masBigCodes(b, g) { var o = []; g.us.forEach(function (u) { (u.std || []).forEach(function (c) { if (o.indexOf(c) < 0) o.push(c); }); }); return o.sort(); }
  /* 영역(듣기·말하기 … 매체) → 묶음. 첫 성취기준의 영역에 둔다 */
  function masAreas(b) {
    var out = [], by = {};
    masBook(b).units.slice().sort(function (x, y) { var a = (x.std || [""])[0], c = (y.std || [""])[0]; return a < c ? -1 : a > c ? 1 : x.u < y.u ? -1 : 1; }).forEach(function (u) {
      var r = K.find((u.std || [])[0]), ac = r ? r.area.code : "99";
      if (!by[ac]) { by[ac] = { code: ac, name: r ? r.area.name : "그 밖", us: [] }; out.push(by[ac]); }
      by[ac].us.push(u);
    });
    return out.sort(function (x, y) { return x.code < y.code ? -1 : 1; });
  }
  function masSeq(b) { var o = []; masAreas(b).forEach(function (a) { o = o.concat(a.us); }); return o; }
  function masStdBox(b, u) {
    return '<div class="std-box small mas-std">' + masCodes(b, u).map(function (c) { var x = masStd(c); return '<p><span class="lb">' + esc(c) + "</span>" + esc(x ? x.text : "") + "</p>"; }).join("") + "</div>";
  }
  function masItemsOf(b, u, rem) { return (window.MAS.items || []).filter(function (x) { return +x.book === +b && String(x.u) === u && (x.lv === "보충") === !!rem; }).map(function (x) { return "basic:mas:" + x.q; }); }
  /* v194: 보충지도(학기 말) — 소단원마다 '다시 짚기' 글(mats phase remedy)과 보충 문항(lv "보충", 번호 11~). 예방지도 과제·문제 목록에는 섞지 않는다 */
  function masRemOf(b, u) { return masItemsOf(b, u, true); }
  function masIsRem(k) { var x = window.BASIC.items[k]; return !!(x && x.mas && x.mas.lv === "보충"); }
  function masMats(b, u, ph) { return (window.MAS.mats || []).filter(function (m) { return +m.book === +b && String(m.u) === u && (!ph || m.phase === ph); }); }
  function masTC(b, u) { return MASX.order.map(function (c) { return MASX.C[c]; }).filter(function (c) { return c.kind === "t" && c.book === +b && c.u === u; }); }
  /* 소단원 ↔ 따라잡기 단원: 성취기준이 겹치면 잇는다 */
  function masBaseFor(b, u) {
    var st = (masUnit(b, u) || {}).std || [];
    return MASX.order.map(function (c) { return MASX.C[c]; }).filter(function (c) { return c.kind === "b" && c.stds.some(function (s) { return st.indexOf(s) >= 0; }); });
  }
  function masIsBig(k) { var x = window.BASIC.items[k]; return !!(x && x.mas && /-0$/.test(String(x.mas.u))); }   /* 대단원 종합 점검 문항(소단원 화면에는 싣지 않음) */
  function masAllKeys() { return Object.keys(MASX.K); }
  /* 상태: 푼 것이 없으면 none, 정답률 80% 이상 good, 50% 이상 mid, 그 아래 weak */
  function masSt(n, ok) { return !n ? "none" : ok / n >= 0.8 ? "good" : ok / n >= 0.5 ? "mid" : "weak"; }
  var MAS_LAB = { none: "아직 안 풂", good: "탄탄", mid: "조금 더", weak: "어려움" };
  function masMine(keys) { var S = progress.solved || {}, n = 0, ok = 0, cells = []; keys.forEach(function (k) { var s = S[k]; if (s) { n++; if (s.ok) ok++; } cells.push(s ? (s.ok ? "o" : "x") : ""); }); return { n: n, ok: ok, all: keys.length, cells: cells, st: masSt(n, ok) }; }
  function masChip(st, txt) { return '<span class="dg-chip ' + (st === "none" ? "" : st) + '">' + esc(txt || MAS_LAB[st]) + "</span>"; }
  function masIsT() { return !!(window.KMA && KMA.fbApp && (T() || (KMA.role && KMA.role()))); }
  function masTabs(on) {
    var t = [["1", "#/mas/1", "공통국어1"], ["2", "#/mas/2", "공통국어2"]].concat(masIsT() ? [["prevent", "#/mas/prevent/1", "예방지도"], ["remedy", "#/mas/remedy/1", "보충지도"]] : [], [["diag", "#/mas/diag", masIsT() ? "학생별 현황" : "내 결과"]]);
    return '<nav class="area-tabs mas-tabs">' + t.map(function (x) { return '<a href="' + x[1] + '"' + (x[0] === on ? ' class="on"' : "") + ">" + x[2] + "</a>"; }).join("") + "</nav>";
  }
  function masCrumbs(last) { return '<div class="crumbs"><a href="#/">홈</a><i>›</i>' + (last ? '<a href="#/mas">최소 성취수준</a><i>›</i>' + last : "최소 성취수준") + "</div>"; }
  function masAsgBtn(id, label) { return asgCan() ? '<button type="button" class="btn sm line" data-masasg="' + esc(id) + '">' + esc(label || "과제로 내기") + "</button>" : ""; }
  function masNone(t) { return '<div class="mas-empty">' + t + "</div>"; }
  /* 자료 글: bank()가 이미 특수 문자를 바꾸므로 esc를 또 하지 않는다(v186 — 작은따옴표가 &#39;로 보이던 문제). 개념 코드는 빼고 보인다 */
  function masMatHtml(list, open) {
    return list.map(function (m) {
      return '<details class="more"' + (open ? " open" : "") + '><summary>' + (open ? esc(m.t || "정리해 읽기") : "정리해 읽기") + '</summary><div class="prose">' + String(m.body || "").replace(/\[C\d-\d+[a-z]\]\s*/g, "").split(/\n\s*\n/).filter(Boolean).map(function (p) { return "<p>" + bank(p).replace(/\n/g, "<br>") + "</p>"; }).join("") +
        (m.url ? '<a class="btn sm line" href="' + esc(m.url) + '" target="_blank" rel="noopener">자료 받기</a>' : "") + "</div></details>";
    }).join("");
  }
  /* 문항 묶음(같은 지문은 함께) — 따라잡기 단원 화면과 같은 꼴 */
  function masItemsHtml(keys) {
    var B = window.BASIC, segs = [], cur = null, html = "";
    keys.forEach(function (k) {
      var it = basicItem(k); if (!it) return;
      if (it.pid && B.passages[it.pid]) { if (cur && cur.pid === it.pid) cur.items.push(it); else { cur = { pid: it.pid, items: [it] }; segs.push(cur); } }
      else { cur = null; segs.push({ pid: null, items: [it] }); }
    });
    segs.forEach(function (sg) {
      var q = sg.items.map(basicSummary).join("");
      if (sg.pid) { var p = B.passages[sg.pid]; html += '<section class="hp-set"><div class="hp-p"><div class="hp-ph"><span>' + esc(p.title || "") + '</span></div><div class="ptext' + (p.poem ? " poem" : "") + '">' + bank(speakers(p.text)) + '</div></div><div class="hp-items">' + q + "</div></section>"; }
      else html += '<section class="hp-solo">' + q + "</section>";
    });
    return html;
  }
  /* 바로 과제로 내기(학생별 현황 화면): data-masasg = 무엇을 낼지 */
  var MAS_ASG = {};
  function masBindAsg() {
    $app.querySelectorAll("[data-masasg]").forEach(function (b) {
      b.onclick = function () { var o = MAS_ASG[b.dataset.masasg]; if (!o) return; var ks = typeof o.keys === "function" ? o.keys() : o.keys; asgGo(asgFromKeys(ks), o.what, { title: o.title, msg: o.msg }); };
    });
  }
  function masReg(id, keys, title, msg) { MAS_ASG[id] = { keys: keys, what: title, title: title, msg: msg || "‘불휘 기픈 남ᄀᆞᆫ › 최소 성취수준’에서 개념을 먼저 보고 풀어 보세요." }; return id; }
  function masOpenKq() { $app.querySelectorAll(".kq").forEach(function (d) { openKq(d); d.addEventListener("toggle", function () { if (d.open) openKq(d); }); }); }

  /* v186: 첫 화면 = 소단원 목록. 예전 주소(/prevent/1, /remedy/1)도 같은 목록으로 연다 */
  function viewMas(sub, a1, a2, a3, anchor) {
    document.title = "최소 성취수준 · 국어의 모든 것";
    h(shell("mas", '<main class="wrap"><div class="loading">불러오는 중…</div></main>'));
    masLoad().then(function () {
      MAS_ASG = {};
      var two = function (x) { return Number(x) === 2 ? 2 : 1; };
      if (sub === "prevent" || sub === "remedy") return masIsT() ? gdView(sub, two(a1)) : masHome(two(a1));   /* v187: 선생님은 지도 화면, 학생은 소단원 목록 */
      if (sub === "u") return /-0$/.test(a2 || "") ? masBigView(two(a1), String(a2).split("-")[0]) : masUnitView(two(a1), String(a2 || ""), a3, anchor);
      if (sub === "diag") return masIsT() ? masStatus() : masMe();
      return masHome(two(sub));
    }).catch(function (e) { console.error(e); h(shell("mas", '<main class="wrap">' + masCrumbs() + '<div class="empty">' + esc(e.message || "불러오지 못했습니다.") + "</div></main>")); });
  }
  function masBigs(b) {   /* 대단원 → 소단원 */
    var out = [], last = null;
    masBook(b).units.forEach(function (u) { var no = u.u.split("-")[0]; if (!last || last.no !== no) { last = { no: no, t: masBig(u.t)[0], us: [] }; out.push(last); } last.us.push(u); });
    return out;
  }
  function masCard(href, no, t, keys, cls) {
    var my = masMine(keys);
    return '<a class="subj c-basic mas-card' + (cls ? " " + cls : "") + '" href="' + href + '"><span class="in"><span class="cu-no">' + esc(no) + "</span><h3>" + esc(t) + "</h3>" + (!T() && my.n ? cellsHtml(my.cells) : "") + "</span></a>";
  }
  function masHome(b) {
    var html = '<main class="wrap">' + masCrumbs() + '<h1 class="title">최소 성취수준</h1>' + masTabs(String(b)) + '<div id="gdMy"></div>';
    html += '<p class="muted small mas-how">성취기준별로 묶었습니다. 어느 교과서로 배우든 같은 성취기준이면 그대로 쓸 수 있어요.</p>';
    masAreas(b).forEach(function (a) {
      html += '<section class="mas-row-b"><h2>' + esc(a.name) + '</h2><div class="grid g4">' + a.us.map(function (u) { return masCard("#/mas/u/" + b + "/" + u.u, masUN(b, u.u), masUL(b, u.u), masItemsOf(b, u.u)); }).join("") + "</div></section>";
    });
    html += '<section class="mas-row-b"><h2>종합 점검 <small class="muted">' + (T() ? "학기 말 보충지도" : "마무리") + '</small></h2><div class="grid g4">' + masBigs(b).map(function (g) {
      return masCard("#/mas/u/" + b + "/" + g.no + "-0", "종합 점검 " + g.no, masBigCodes(b, g).map(function (c) { var x = masStd(c); return x ? x.title : c; }).join(" · "), masItemsOf(b, g.no + "-0"), "chk"); }).join("") + "</div></section>";
    h(shell("mas", html + "</main>")); gdMine();
  }
  function masOwn(b, uu) {   /* 소단원의 문항: 소단원에 실린 것 + 그 개념의 것(대단원 점검 제외) */
    var ks = masItemsOf(b, uu); masTC(b, uu).forEach(function (c) { c.keys.forEach(function (k) { if (!masIsBig(k) && !masIsRem(k) && ks.indexOf(k) < 0) ks.push(k); }); }); return ks;
  }
  function masConceptBlock(c, b, uu) {
    var ks = c.keys.filter(function (k) { return !masIsBig(k); }), my = masMine(ks);
    return '<section class="mas-c" id="c-' + esc(c.c) + '"><div class="mas-c-h"><h3>' + esc(c.name) + "</h3>" + (!T() && my.n ? masChip(my.st) : "") + "</div>" +
      (T() ? '<p class="muted small">' + esc(c.c + " · " + c.std) + "</p>" : "") + vizFig(c.c) +
      (c.desc ? '<details class="more"' + (vz(c.c) ? "" : " open") + "><summary>자세히</summary><p>" + esc(c.desc) + "</p></details>" : "") + "</section>";
  }
  function masUnitView(b, uu, tab, anchor) {
    var u = masUnit(b, uu); if (!u) return h(shell("mas", '<main class="wrap">' + masCrumbs() + '<div class="empty"><p>찾는 학습 묶음이 없습니다.</p><a class="btn" href="#/mas/' + b + '">목록</a></div></main>'));
    var bk = masBook(b), tc = masTC(b, uu), base = masBaseFor(b, uu), own = masOwn(b, uu);
    var sq = masSeq(b), i = sq.indexOf(u), pv = sq[i - 1], nx = sq[i + 1], root = "#/mas/u/" + b + "/" + uu, un = masUN(b, uu), ut = masUT(b, uu);
    var rk = masRemOf(b, uu), rm = masMats(b, uu, "remedy");
    tab = tab === "q" || (tab === "base" && base.length) || (tab === "r" && (rk.length || rm.length)) ? tab : "c";
    var html = '<main class="wrap">' + masCrumbs('<a href="#/mas/' + b + '">' + esc(bk.name) + "</a><i>›</i>" + esc(un)) +
      '<h1 class="title"><span class="cu-no big">' + esc(un) + "</span> " + esc(masUL(b, uu)) + "</h1>" + masStdBox(b, uu) +
      '<nav class="sp-tabs"><a href="' + root + '"' + (tab === "c" ? ' class="on"' : "") + '>개념</a><a href="' + root + '/q"' + (tab === "q" ? ' class="on"' : "") + ">문제 <small>" + own.length + "</small></a>" + (base.length ? '<a href="' + root + '/base"' + (tab === "base" ? ' class="on"' : "") + ">기초 다지기</a>" : "") +
      (rk.length || rm.length ? '<a href="' + root + '/r"' + (tab === "r" ? ' class="on"' : "") + ">다시 짚기 <small>" + rk.length + "</small></a>" : "") +
      '<span class="sp"></span>' + (tab === "base" ? "" : tab === "r" ? trBtn("u1|" + b + "|" + uu + "|r", ut + " 다시 짚기") : trBtn("u1|" + b + "|" + uu + "|a", ut)) + "</nav>";
    if (tab === "c") html += '<div class="mas-cs">' + tc.map(function (c) { return masConceptBlock(c, b, uu); }).join("") + "</div>" + '<div class="sp-go"><a class="btn dark" href="' + root + '/q">문제 풀기</a></div>';
    else if (tab === "q") html += masItemsHtml(own);
    else if (tab === "r") html += masMatHtml(rm, true) + (rk.length ? '<h2 class="cu-h2">보충 문제</h2>' + masItemsHtml(rk) : "");
    else { var cuSeen = {}; html += base.map(function (c) {
      return '<section class="mas-c"><div class="mas-c-h"><h3>' + esc(c.name) + "</h3>" + (!T() ? masChip(masMine(c.keys).st) : "") + '<a class="btn sm line" href="#/basic/' + c.cu + '">개념 보기</a><span class="sp"></span>' + (cuSeen[c.cu] ? "" : (cuSeen[c.cu] = 1, trBtn("cx|" + c.cu + "|a", "따라잡기 " + cuNo(basicArea(c.cu)), "＋ 따라잡기 " + cuNo(basicArea(c.cu)) + " 담기"))) + "</div>" + masItemsHtml(c.keys) + "</section>";
    }).join(""); }
    html += '<div class="basic-next">' + (pv ? '<a class="btn line" href="#/mas/u/' + b + "/" + pv.u + '">← ' + esc(masUN(b, pv.u)) + "</a>" : '<a class="btn line" href="#/mas/' + b + '">목록</a>') + (nx ? '<a class="btn line" href="#/mas/u/' + b + "/" + nx.u + '">' + esc(masUN(b, nx.u) + " " + masUL(b, nx.u)) + " →</a>" : '<a class="btn line" href="#/mas/' + b + '">목록</a>') + "</div></main>";
    h(shell("mas", html));
    masOpenKq();
    var at = anchor && document.getElementById(anchor); if (at) { at.scrollIntoView({ block: "start" }); at.classList.add("hit"); }
  }
  /* 대단원 점검: 개념 다시 보기 + 종합 문항 */
  function masBigView(b, no) {
    var g = masBigs(b).filter(function (x) { return x.no === no; })[0]; if (!g) return masUnitView(b, "");
    var ck = masItemsOf(b, no + "-0"), cs = []; g.us.forEach(function (u) { cs = cs.concat(masTC(b, u.u)); });
    h(shell("mas", '<main class="wrap">' + masCrumbs('<a href="#/mas/' + b + '">' + esc(masBook(b).name) + "</a><i>›</i>종합 점검 " + no) + '<h1 class="title">종합 점검 ' + esc(no) + ' <small class="muted">' + esc(masBigCodes(b, g).map(masSC).join("·")) + "</small></h1>" +
      '<div class="std-box small mas-std">' + masBigCodes(b, g).map(function (c) { var x = masStd(c); return '<p><span class="lb">' + esc(c) + "</span>" + esc(x ? x.title : "") + "</p>"; }).join("") + "</div>" +
      '<div class="mas-chips">' + cs.map(function (c) { return masCchip(c); }).join("") + "</div>" + masMatHtml(masMats(b, no + "-0", "remedy")) +
      '<div class="sp-h"><h2 class="cu-h2">종합 점검 문제</h2>' + trBtn("big|" + b + "|" + no, masBook(b).name + " 종합 점검 " + masBigCodes(b, g).map(masSC).join("·")) + "</div>" + masItemsHtml(ck) +
      '<div class="basic-next"><a class="btn line" href="#/mas/' + b + '">목록</a></div></main>'));
    masOpenKq();
  }
  function masCchip(c) { var my = masMine(c.keys); return '<a class="mas-cchip ' + (T() ? "" : my.st) + '" href="' + masWhere(c) + '">' + esc(c.name) + (T() || !my.n ? "" : " <small>" + my.ok + "/" + my.n + "</small>") + "</a>"; }
  /* 개념을 묶음으로: 기초 진단 · 공통국어1 · 공통국어2 · 기초 개념(따라잡기) */
  function masGroups() {
    var G = [{ id: "d", t: "기초 영역", cs: [] }, { id: "t1", t: "공통국어1", cs: [] }, { id: "t2", t: "공통국어2", cs: [] }, { id: "b", t: "기초 다지기", cs: [] }];
    MASX.order.forEach(function (k) { var c = MASX.C[k]; if (!c.keys.length) return; var g = c.kind === "d" ? G[0] : c.kind === "t" ? G[c.book === 2 ? 2 : 1] : G[3]; g.cs.push(c); });
    return G.filter(function (g) { return g.cs.length; });
  }
  function masWhere(c) {
    if (c.kind === "d") return "#/basic/" + c.area + "/1";
    if (c.kind === "t") return "#/mas/u/" + c.book + "/" + c.u + "#c-" + c.c;
    return "#/basic/" + c.cu;
  }
  function masSub(c) { return c.kind === "t" ? "공통국어" + c.book + " " + masUN(c.book, c.u) : c.kind === "b" ? "따라잡기 " + c.cuNo + "단원" : "기초 영역"; }
  function masMe() {
    var G = masGroups(), weak = [];
    G.forEach(function (g) { g.cs.forEach(function (c) { var m = masMine(c.keys); if (m.st === "weak") weak.push({ c: c, m: m }); }); });
    weak.sort(function (x, y) { return x.m.ok / x.m.n - y.m.ok / y.m.n; });
    var html = '<main class="wrap">' + masCrumbs("내 결과") + '<h1 class="title">내 결과</h1>' + masTabs("diag") +
      (weak.length ? '<section class="dg-next"><h2>다시 볼 개념</h2><div class="cu-go">' + weak.slice(0, 4).map(function (w, i) { return '<a class="btn ' + (i ? "line" : "dark") + '" href="' + masWhere(w.c) + '">' + esc(w.c.name) + "</a>"; }).join("") + "</div></section>" : "") +
      '<p class="vz-key"><span class="mas-cchip good">탄탄</span><span class="mas-cchip mid">조금 더</span><span class="mas-cchip weak">어려움</span><span class="mas-cchip">아직</span></p>';
    G.forEach(function (g) { html += '<h2 class="cu-h2">' + esc(g.t) + '</h2><div class="mas-chips">' + g.cs.map(masCchip).join("") + "</div>"; });
    h(shell("mas", html + "</main>"));
  }

  /* ───────── v187: 예방지도·보충지도(선생님) — #/mas/prevent/<책> · #/mas/remedy/<책> ─────────
     대상 학생 = 이 선생님의 지도 묶음(학급)에 든 학생. 묶음은 공용 틀의 학급 기능(classSave·setClass)으로 만들어 따로 저장하는 자료가 없다.
       묶음 이름은 그 학생의 내 정보에도 보이므로 '예방·보충'이라는 말을 쓰지 않는다: 예방 = 국어1 다지기·<선생님 아이디>, 보충 = 국어1 되짚기·<선생님 아이디>(20자까지)
     지도 과제 = 그 묶음에 낸 과제(asg.cls). 진도율 = 낸 과제의 전체 문항 가운데 제출한 문항. */
  var GD = { prevent: ["예방지도", "다지기"], remedy: ["보충지도", "되짚기"] }, GDRE = /^국어[12] (?:다지기|되짚기)·/;
  var GDT = "", GDF = {}, GDC = "", GDOPEN = {};
  try { GDT = sessionStorage.getItem("kme.masto") || ""; } catch (e) {}
  function gdSet(v) { GDT = v; GDF = {}; try { sessionStorage.setItem("kme.masto", v); } catch (e) {} }
  function gdName(ph, b) { return "국어" + b + " " + GD[ph][1] + "·" + ((MAS_T && MAS_T.me && MAS_T.me.id) || ""); }
  function gdLab(ph, b) { return "공통국어" + b + " " + GD[ph][0]; }
  function gdRows(ph, b) { var n = gdName(ph, b); return MAS_T.rows.filter(function (r) { return masClsOf(r.sum && r.sum.cls).indexOf(n) >= 0; }).sort(function (a, c) { return String(a.name || a.id).localeCompare(String(c.name || c.id), "ko"); }); }
  function gdAsg(ph, b) { var n = gdName(ph, b); return (MAS_T.asg || []).filter(function (a) { return a.cls === n; }); }
  function gdLate(a, d) { return !!(d && a.due && dayOf(d.at) > a.due); }
  function gdMin(a) { return a.mode === "exam" && a.min > 0 ? a.min : 0; }
  function gdDay(t) { var d = new Date(t || 0); return d.getMonth() + 1 + "." + d.getDate() + "."; }
  function gdBar(p) { return p == null ? '<span class="muted">–</span>' : '<span class="mas-bar"><i style="width:' + p + '%"></i></span> ' + p + "%"; }
  function gdStu(r, asg) {   /* 학생 한 명: 제출 과제 수, 진도율(문항), 점수 */
    var s = masStudent(r, asg), tot = 0, dn = 0, sc = 0, n = 0;
    asg.forEach(function (a) { var x = r.sub && r.sub[a.id], k = (a.items || []).length; tot += k; if (x) { dn += k; sc += x.sc || 0; n += x.n || 0; } });
    s.prog = tot ? Math.round(dn / tot * 100) : null; s.acc = n ? Math.round(sc / n * 100) : null; return s;
  }
  function gdView(ph, b) {
    document.title = GD[ph][0] + " · 국어의 모든 것";
    h(shell("mas", '<main class="wrap">' + masCrumbs(GD[ph][0]) + '<h1 class="title">' + GD[ph][0] + "</h1>" + masTabs(ph) +
      '<nav class="sp-tabs">' + [1, 2].map(function (x) { return '<a href="#/mas/' + ph + "/" + x + '"' + (x === b ? ' class="on"' : "") + ">공통국어" + x + "</a>"; }).join("") + '</nav><div id="gdBox"><div class="loading">불러오는 중…</div></div></main>'));
    gdLoad(ph, b);
  }
  function gdErr(e) { var x = document.getElementById("gdBox"); if (x) x.innerHTML = '<div class="empty">' + esc((e && e.message) || "불러오지 못했습니다.") + "</div>"; }
  function gdLoad(ph, b, force) {
    return masTLoad(force).then(function () { return masEvLoad(gdRows(ph, b)); }).then(function () { gdPaint(ph, b); }).catch(gdErr);
  }
  function gdPaint(ph, b) {
    var box = document.getElementById("gdBox"); if (!box || location.hash.indexOf("#/mas/" + ph) !== 0) return;
    var asg = gdAsg(ph, b), S = gdRows(ph, b).map(function (r) { return gdStu(r, asg); }), now = dayOf();
    var ps = S.filter(function (s) { return s.prog != null; }), avg = ps.length ? Math.round(ps.reduce(function (x, s) { return x + s.prog; }, 0) / ps.length) : null;
    var weak = {}; S.forEach(function (s) { Object.keys(s.cs).forEach(function (c) { var C = MASX.C[c]; if (C.kind === "t" && C.book === b && masSt(s.cs[c][0], s.cs[c][1]) === "weak") weak[c] = (weak[c] || 0) + 1; }); });
    var wl = Object.keys(weak).sort(function (x, y) { return weak[y] - weak[x]; }).slice(0, 6);
    var x = '<div class="gd-top"><dl><div><dt>대상 학생</dt><dd>' + S.length + '<small>명</small></dd></div><div><dt>낸 과제</dt><dd>' + asg.length + '<small>개</small></dd></div><div><dt>평균 진도율</dt><dd>' + (avg == null ? "–" : avg + "<small>%</small>") + '</dd></div></dl><div class="gd-act"><button type="button" class="btn line" id="gdPick">대상 학생 정하기</button><button type="button" class="btn dark" id="gdMake">과제 만들기</button></div></div><div id="gdSel"></div>';
    if (!S.length) x += '<div class="empty">아직 대상 학생이 없습니다.</div>';
    else {
      x += '<div class="scroll"><table class="tbl dg-t mas-st gd-t"><thead><tr><th>학생</th><th>진도율</th><th>과제</th><th class="n">과제 정답률</th><th>어려운 개념</th></tr></thead><tbody>' + S.map(function (s) {
        var id = s.r.id, wk = Object.keys(s.cs).filter(function (c) { return masSt(s.cs[c][0], s.cs[c][1]) === "weak"; }), op = !!GDOPEN[id];
        return '<tr class="mas-row' + (op ? " on" : "") + '" data-gd="' + esc(id) + '"><td><button type="button" class="gd-nm" aria-expanded="' + op + '">' + esc(s.r.name || id) + '</button> <span class="muted small">' + esc(id) + "</span></td><td>" + gdBar(s.prog) + "</td><td>" +
          (asg.length ? '<span class="gd-dots">' + asg.map(function (a, i) { var d = s.r.sub && s.r.sub[a.id], late = !d && a.due && a.due < now; return '<i class="' + (d ? "o" : late ? "x" : "") + '" title="' + esc((a.title || "") + (d ? (gdLate(a, d) ? " · 늦게 냄" : " · 냄") : late ? " · 기한 지남" : " · 아직")) + '">' + (i + 1) + "</i>"; }).join("") + "</span> " + s.done.length + " / " + asg.length : '<span class="muted">–</span>') +
          '</td><td class="n">' + (s.acc == null ? "–" : s.acc + "%") + '</td><td class="small' + (wk.length ? "" : " gd-0") + '">' + (wk.length ? wk.slice(0, 3).map(function (c) { return esc(MASX.C[c].name); }).join(", ") + (wk.length > 3 ? " 외 " + (wk.length - 3) + "개" : "") : "–") + "</td></tr>" +
          '<tr class="mas-det" data-gdd="' + esc(id) + '"' + (op ? "" : " hidden") + '><td colspan="5">' + gdDetail(s, asg, now) + "</td></tr>";
      }).join("") + "</tbody></table></div>";
    }
    x += '<div class="sp-h"><h2 class="cu-h2">낸 과제</h2><span class="sp"></span>' + (asg.length ? '<a class="btn sm line" href="/suneung-korean/teacher.html#asg">과제 관리</a>' : "") + "</div>" + (asg.length ? '<div class="scroll"><table class="tbl dg-t"><thead><tr><th class="n">번호</th><th>과제</th><th class="n">문항</th><th>낸 날</th><th>기한</th><th class="n">제한 시간</th><th class="n">제출</th><th class="n">정답률</th></tr></thead><tbody>' +
      asg.map(function (a, i) {
        var sb = S.map(function (s) { return s.r.sub && s.r.sub[a.id]; }).filter(Boolean), sc = 0, n = 0; sb.forEach(function (y) { sc += y.sc || 0; n += y.n || 0; });
        return '<tr><td class="n">' + (i + 1) + "</td><td><b>" + esc(a.title || "") + '</b></td><td class="n">' + (a.items || []).length + "</td><td>" + gdDay(a.created) + "</td><td>" + (a.due ? gdDay(a.due) : "–") + '</td><td class="n">' + (gdMin(a) ? gdMin(a) + "분" : "–") + '</td><td class="n">' + sb.length + " / " + S.length + '</td><td class="n">' + (n ? Math.round(sc / n * 100) + "%" : "–") + "</td></tr>";
      }).join("") + "</tbody></table></div>" : masNone("아직 낸 과제가 없습니다.")) +
      '<div class="basic-next"><button type="button" class="btn line" id="gdRe">새로 불러오기</button>' + (S.length ? '<button type="button" class="btn line" id="gdCsv">지도 기록 받기(CSV)</button>' : "") + "</div>";
    box.innerHTML = x;
    box.querySelectorAll("[data-gd]").forEach(function (tr) { tr.onclick = function () { var id = tr.dataset.gd, d = box.querySelector('[data-gdd="' + CSS.escape(id) + '"]'); GDOPEN[id] = d.hidden; d.hidden = !d.hidden; tr.classList.toggle("on", !d.hidden); tr.querySelector(".gd-nm").setAttribute("aria-expanded", !d.hidden); }; });
    document.getElementById("gdPick").onclick = function () { var q = document.getElementById("gdSel"); if (q.innerHTML) q.innerHTML = ""; else gdPick(ph, b); };
    document.getElementById("gdMake").onclick = function () { gdSet(ph + "|" + b); if (ph === "remedy") TRM = "r"; location.hash = "#/assign/mas/" + b; };   /* v194: 보충지도는 '다시 짚기'를 담는다 */
    document.getElementById("gdRe").onclick = function () { box.innerHTML = '<div class="loading">불러오는 중…</div>'; gdLoad(ph, b, true); };
    var cv = document.getElementById("gdCsv"); if (cv) cv.onclick = function () { gdCsv(ph, b, S, asg); };
    if (wl.length) {
      var w = document.createElement("div"); w.className = "gd-weak"; w.innerHTML = "<b>대상 학생이 어려워하는 개념</b>" + wl.map(function (c) { return '<span class="mas-cchip weak">' + esc(MASX.C[c].name) + " <small>" + weak[c] + "명</small></span>"; }).join("") + '<button type="button" class="btn sm line">이 성취기준으로 과제 만들기</button>';
      w.querySelector("button").onclick = function () { wl.forEach(function (c) { var u = MASX.C[c].u; trAdd("u1|" + b + "|" + u + "|" + (ph === "remedy" ? "r" : "a"), masUT(b, u) + (ph === "remedy" ? " 다시 짚기" : "")); }); trSave(); gdSet(ph + "|" + b); if (ph === "remedy") TRM = "r"; location.hash = "#/assign/mas/" + b; };
      box.querySelector(".sp-h").insertAdjacentElement("beforebegin", w);
    }
  }
  function gdItem(x) { var t = x.txt || {}; return x.title || t.ask || ""; }
  function gdDetail(s, asg, now) {
    var r = s.r, cs = MASX.order.filter(function (c) { return s.cs[c]; });
    return (asg.length ? '<ul class="gd-al">' + asg.map(function (a, i) {
      var d = r.sub && r.sub[a.id], late = !d && a.due && a.due < now, an = (d && d.ans) || {}, key = a.key || {};
      var bad = d ? (a.items || []).filter(function (x) { return x.nc && key[x.k] && +an[x.k] !== key[x.k]; }) : [], wr = d ? (a.items || []).filter(function (x) { return !x.nc; }) : [];
      return "<li><p><b>" + (i + 1) + ". " + esc(a.title || "") + "</b> " + (d ? '<span class="dg-chip ' + (gdLate(a, d) ? "mid\">늦게 냄" : "good\">냄") + "</span> " + gdDay(d.at) + (gdMin(a) && d.dur ? " · " + Math.max(1, Math.round(d.dur / 60000)) + "분 걸림" : "") + (d.n ? " · " + d.n + "문항 중 " + d.sc + "개 맞힘" : "") : '<span class="dg-chip ' + (late ? "weak" : "") + '">' + (late ? "기한 지남" : "아직") + "</span>") + "</p>" +
        (bad.length ? '<p class="small">틀린 문항: ' + bad.map(function (x) { return esc(gdItem(x)) + (an[x.k] ? " (고른 답 " + (CIRC[+an[x.k]] || "") + ")" : " (답 없음)"); }).join(", ") + "</p>" : "") +
        (wr.length ? '<div class="gd-wr">' + wr.map(function (x) { return "<p><small>" + esc(gdItem(x)) + "</small>" + (String(an[x.k] || "").trim() ? esc(an[x.k]) : '<span class="muted">쓰지 않음</span>') + "</p>"; }).join("") + "</div>" : "") + "</li>";
    }).join("") + "</ul>" : "") + (cs.length ? '<div class="mas-chips">' + cs.map(function (c) { var x = s.cs[c]; return '<span class="mas-cchip ' + masSt(x[0], x[1]) + '">' + esc(MASX.C[c].name) + " <small>" + x[1] + "/" + x[0] + "</small></span>"; }).join("") + "</div>" : asg.length ? "" : '<span class="muted small">아직 푼 문항이 없습니다.</span>');
  }
  /* 대상 학생 정하기: 학급을 고르고 이름에 표시 → 저장 */
  function gdPick(ph, b) {
    var q = document.getElementById("gdSel"), cl = masClsList(MAS_T), me = MAS_T.me || {}, nm = gdName(ph, b); if (me.admin) cl.push("(모든 학생)");
    if (!cl.length) { q.innerHTML = '<div class="empty">먼저 학급을 만들고 학생을 넣어 주세요. <a class="btn sm line" href="/suneung-korean/teacher.html">선생님 화면</a></div>'; return; }
    if (cl.indexOf(GDC) < 0) GDC = cl[0];
    var rows = MAS_T.rows.filter(function (r) { return !r.tch && (GDC === "(모든 학생)" || masClsOf(r.sum && r.sum.cls).indexOf(GDC) >= 0); }).sort(function (a, c) { return String(a.name || a.id).localeCompare(String(c.name || c.id), "ko"); });
    q.innerHTML = '<section class="gd-pick"><div class="mas-tbar"><label>학급 <select class="input" id="gdCls">' + cl.map(function (c) { return "<option" + (c === GDC ? " selected" : "") + ">" + esc(c) + "</option>"; }).join("") + "</select></label></div>" +
      (rows.length ? '<div class="gd-ns">' + rows.map(function (r) { return '<label><input type="checkbox" value="' + esc(r.uid) + '"' + (masClsOf(r.sum && r.sum.cls).indexOf(nm) >= 0 ? " checked" : "") + "><span>" + esc(r.name || r.id) + " <small>" + esc(r.id) + '</small></span><small data-u="' + esc(r.uid) + '"></small></label>'; }).join("") + "</div>" : masNone("이 학급에 학생이 없습니다.")) +
      '<div class="gd-sv"><button type="button" class="btn dark" id="gdOk"' + (rows.length ? "" : " disabled") + '>저장</button><button type="button" class="btn line" id="gdNo">닫기</button><span class="small muted" id="gdMsg" role="status"></span></div></section>';
    document.getElementById("gdCls").onchange = function () { GDC = this.value; gdPick(ph, b); };
    document.getElementById("gdNo").onclick = function () { q.innerHTML = ""; };
    document.getElementById("gdOk").onclick = function () {
      var want = {}, btn = this, msg = document.getElementById("gdMsg"); q.querySelectorAll("input[type=checkbox]").forEach(function (i) { want[i.value] = i.checked; });
      btn.disabled = true; msg.textContent = "저장하는 중…"; gdSave(ph, b, want).then(function () { toast("대상 학생을 저장했습니다."); return gdLoad(ph, b); }).catch(function (e) { btn.disabled = false; msg.textContent = e.message || "저장하지 못했습니다."; });
    };
    if (rows.length <= 200) masEvLoad(rows).then(function () { rows.forEach(function (r) { var s = masStudent(r, []), c = q.querySelector('[data-u="' + CSS.escape(r.uid) + '"]'); if (c && s.n) c.textContent = "정답률 " + masPct(s.n, s.ok) + "%"; }); }).catch(function () {});
  }
  function gdCall(fn, args) { return KMA.call(fn, [KMA.teacher() || "fb"].concat(args)).then(function (r) { if (!r || !r.ok) throw new Error((r && r.msg) || "저장하지 못했습니다."); return r; }); }
  function gdSave(ph, b, want) {
    /* 다른 화면에서 바꾼 학급을 덮어쓰지 않도록 새로 읽고 나서 바꾼다 */
    return masTLoad(true).then(function () {
      var nm = gdName(ph, b), have = Object.keys(MAS_T.cls || {}).some(function (k) { return MAS_T.cls[k].name === nm; });
      var ch = MAS_T.rows.filter(function (r) { return want[r.uid] != null && want[r.uid] !== (masClsOf(r.sum && r.sum.cls).indexOf(nm) >= 0); });
      ch.forEach(function (r) { if (want[r.uid] && masClsOf(r.sum.cls).length >= 8) throw new Error((r.name || r.id) + " 학생은 이미 학급이 여덟 개라 더 넣을 수 없습니다."); });
      var p = have || !ch.some(function (r) { return want[r.uid]; }) ? Promise.resolve() : gdCall("classSave", [nm]).then(function (r) { MAS_T.cls = r.cls; });
      ch.forEach(function (r) { p = p.then(function () { var l = masClsOf(r.sum.cls).filter(function (n) { return n !== nm; }); if (want[r.uid]) l.push(nm); return gdCall("setClass", [r.id, l]).then(function (z) { r.sum.cls = z.cls; }); }); });
      return p;
    });
  }
  function gdCsv(ph, b, S, asg) {
    var L = [["학생", "아이디", "지도", "과제", "낸 날", "기한", "제한 시간(분)", "제출일", "늦게 냄", "걸린 시간(분)", "문항", "맞힌 문항", "채점 문항", "진도율(%)"]];
    S.forEach(function (s) { (asg.length ? asg : [null]).forEach(function (a) { var d = a && s.r.sub && s.r.sub[a.id]; L.push([s.r.name || "", s.r.id, gdLab(ph, b), a ? a.title || "" : "", a ? dayOf(a.created) : "", a ? a.due || "" : "", a ? gdMin(a) || "" : "", d ? dayOf(d.at) : "", d && gdLate(a, d) ? "늦음" : "", d && gdMin(a) && d.dur ? Math.max(1, Math.round(d.dur / 60000)) : "", a ? (a.items || []).length : "", d ? d.sc : "", d ? d.n : "", s.prog == null ? "" : s.prog]); }); });
    masCsvSave(L, gdLab(ph, b) + "_" + dayOf());
  }
  function masCsvSave(L, name) {
    var csv = "﻿" + L.map(function (l) { return l.map(function (v) { v = String(v); if (/^[=+\-@]/.test(v)) v = "'" + v; return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(","); }).join("\r\n");
    var a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" })); a.download = name.replace(/[\\/:*?"<>|()]/g, "") + ".csv"; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  /* 과제 만들기 화면: 받는 사람이 지도 대상 학생일 때 — 제목·마감을 그 자리에서 적고 바로 낸다 */
  function gdTo() { return null; }   /* v197: 보장지도 지도 과제 없앰 */
  /* v189: 내는 칸 — 받는 학생·제목·기한·제한 시간. 수능·공무원 과제와 같은 자리(asg.due, mode:"exam"+min)에 적는다.
     제한 시간: 학생이 시작을 누른 때부터 흐르고, 끝나면 그때까지의 답이 저절로 제출된다. 기한: 지나도 낼 수 있고 선생님 화면에 ‘늦게 냄’으로 보인다 */
  var GDCL = null;
  function gdDirect() { return !!(window.KMA && KMA.call && masIsT()); }
  function gdSendHtml() {
    var g = gdTo(); if (!g && (!tray().length || !gdDirect())) return "";
    return '<div class="gd-to">' + '<label>테마' + (window.KMA && KMA.thSel ? KMA.thSel("gdTh", GDF.th == null ? (g ? "최소 성취수준 보장지도" : "") : GDF.th, "input") : '<input class="input" id="gdTh" maxlength="20" value="' + esc(GDF.th || "") + '">') + "</label>" + (g ? '<p><b>' + gdLab(g.ph, g.b) + '</b> <span id="gdWho">대상 학생을 불러오는 중…</span><button type="button" id="gdOff" aria-label="지도 과제 취소">✕</button></p>' :
      '<label>학급<select class="input" id="gdCl"><option value="">불러오는 중…</option></select></label>') +
      '<label>제목 <small class="muted">고쳐 쓸 수 있어요</small><input class="input" id="gdTi" maxlength="60" value="' + esc(GDF.t == null ? trTitle() || "국어 과제 " + gdDay(Date.now()) : GDF.t) + '"></label>' +
      '<label>기한<input class="input" type="date" id="gdDu" min="' + dayOf() + '" value="' + esc(GDF.d || "") + '"></label>' +
      '<label>제한 시간<input class="input gd-min" type="number" inputmode="numeric" id="gdMn" min="1" max="300" step="1" placeholder="없음" value="' + esc(GDF.m || "") + '">분</label>' +
      '<label>안내 말<input class="input" id="gdMs" maxlength="400" placeholder="없음" value="' + esc(GDF.g || "") + '"></label></div>';
  }
  function gdSendBind(go) {
    var g = gdTo(), el = function (x) { return document.getElementById(x); }; if (!el("gdTi")) return;
    if (window.KMA && KMA.thBind) KMA.thBind("gdTh");   /* v195: 내 테마 목록에서 고르거나 새로 만든다 */
    var thE = el("gdTh"); if (thE) thE.addEventListener("change", function () { if (thE.value !== "__new") GDF.th = thE.value; });
    [["gdTi", "t"], ["gdDu", "d"], ["gdMn", "m"], ["gdMs", "g"]].forEach(function (x) { el(x[0]).oninput = function () { GDF[x[1]] = this.value; }; });
    if (!g) {
      GDCL = GDCL || KMA.call("teacherPing", []).then(function (r) { if (!r || !r.ok) throw new Error((r && r.msg) || "선생님 아이디로 들어가야 합니다."); return KMA.call("teacherClasses", [KMA.teacher() || "fb"]); }).then(function (r) { if (!r || !r.ok) throw new Error("학급을 불러오지 못했습니다."); return r; });
      GDCL.then(function (r) {
        var c = el("gdCl"), l = (r.list || []).filter(function (n) { return !GDRE.test(n); }); if (!c) return;
        c.innerHTML = (r.admin ? '<option value="">모든 학생</option>' : l.length ? "" : '<option value="">학급이 없습니다</option>') + l.map(function (n) { return "<option" + (n === GDF.c ? " selected" : "") + ">" + esc(n) + "</option>"; }).join("");
        if (!r.admin && !l.length) { go.disabled = true; go.dataset.no = "1"; var m0 = el("trM"); if (m0) { m0.innerHTML = '학급이 없어 낼 곳이 없어요. <a href="/suneung-korean/teacher.html#st">학생 현황</a>에서 학급을 먼저 만들어 주세요.'; m0.classList.add("over"); } }
        GDF.c = c.value; c.onchange = function () { GDF.c = c.value; };
      }).catch(function (e) { GDCL = null; var c = el("gdCl"); if (c) c.innerHTML = '<option value="">' + esc(e.message) + "</option>"; (go.disabled = true, go.dataset.no = "1", el("trM") && (el("trM").textContent = e.message || "선생님 정보를 불러오지 못했어요. 새로 고쳐 주세요.")); });
      return;
    }
    el("gdOff").onclick = function () { gdSet(""); trBox(); };
    masTLoad().then(function () { var R = gdRows(g.ph, g.b), w = el("gdWho"); if (w) w.textContent = R.length ? R.length + "명 · " + R.slice(0, 5).map(function (r) { return r.name || r.id; }).join(", ") + (R.length > 5 ? " 외" : "") : "대상 학생이 없습니다."; if (R.length) go.textContent = R.length + "명에게 과제 내기"; else gdNoOne(g, go); }).catch(function (e) { var w = el("gdWho"); if (w) w.textContent = e.message; (go.disabled = true, go.dataset.no = "1", el("trM") && (el("trM").textContent = e.message || "선생님 정보를 불러오지 못했어요. 새로 고쳐 주세요.")); });
  }
  /* v196: 지도 대상 학생이 없을 때 — 단추만 잠기던 것을, 학생을 정하러 가거나 보통 학급 과제로 바꿔 낼 수 있게 */
  function gdNoOne(g, go) {
    var w = document.getElementById("gdWho"); go.disabled = true; go.dataset.no = "1";
    if (w) w.innerHTML = '대상 학생이 아직 없어요. <a href="#/mas/' + g.ph + "/" + g.b + '">대상 학생 정하기</a> · <button type="button" class="btn sm line" id="gdCls2">학급에 그냥 내기</button>';
    var m = document.getElementById("trM"); if (m) { m.textContent = GD[g.ph][0] + " 과제는 대상 학생을 먼저 정해야 낼 수 있어요. 학급 전체에 내려면 ‘학급에 그냥 내기’를 누르세요."; m.classList.add("over"); }
    var c = document.getElementById("gdCls2"); if (c) c.onclick = function () { gdSet(""); trBox(); };
  }
  function gdSend(items, btn) {
    var g = gdTo(), key = {}, m = document.getElementById("trM"), say = function (t) { btn.disabled = false; m.textContent = t; m.classList.add("over"); };
    /* v196: 대상 학생을 아직 불러오는 중이면 말없이 끝나던 것 — 기다렸다가 이어서 낸다 */
    if (g && !MAS_T) { btn.disabled = true; m.classList.remove("over"); m.textContent = "대상 학생을 불러오는 중…"; return masTLoad().then(function () { btn.disabled = false; gdSend(items, btn); }).catch(function (e) { say(e.message || "대상 학생을 불러오지 못했습니다."); }); }
    if (g && !gdRows(g.ph, g.b).length) return say("대상 학생이 없습니다. " + GD[g.ph][0] + " 화면의 ‘대상 학생 정하기’에서 먼저 학생을 정해 주세요.");
    if (!g && GDF.c == null) return say("학급을 불러오는 중입니다. 잠시 뒤 다시 눌러 주세요.");
    var mn = String(GDF.m || "").trim(), du = GDF.d || "";
    if (document.getElementById("gdMn").validity.badInput || (mn && !(/^\d+$/.test(mn) && +mn >= 1 && +mn <= 300))) return say("제한 시간은 1분부터 300분까지 적어 주세요.");
    if (document.getElementById("gdDu").validity.badInput || (du && du < dayOf())) return say("기한은 오늘이나 그 뒤로 정해 주세요.");
    items.forEach(function (x) { if (x.ans) key[x.k] = x.ans; }); btn.disabled = true; m.classList.remove("over"); m.textContent = "과제를 내는 중…";
    gdCall("saveSiteAssign", [{ theme: String(GDF.th == null ? (document.getElementById("gdTh") || {}).value || "" : GDF.th).trim(), title: String(GDF.t == null ? document.getElementById("gdTi").value : GDF.t).trim(), msg: GDF.g || "", due: du, cls: g ? gdName(g.ph, g.b) : GDF.c, items: items, key: key, mode: mn ? "exam" : "", min: mn ? +mn : 0 }]).then(function () {
      TR = []; gdSet(""); MAS_T = null; toast("과제를 냈습니다."); trSave();
      if (g) location.hash = "#/mas/" + g.ph + "/" + g.b;
      else { var b = document.getElementById("trM"); if (b) b.innerHTML = '과제를 냈습니다. <a href="/suneung-korean/teacher.html#asg">제출 현황 보기</a>'; }
    }).catch(function (e) { say(e.message); });
  }
  /* 학생: 선생님이 지도 과제로 낸 것만 모아 보인다(예방·보충이라는 말은 쓰지 않는다) */
  function gdMine() {
    var el = document.getElementById("gdMy"); if (!el || !window.KMA || !KMA.user || !KMA.user() || masIsT()) return;
    KMA.call("siteAssignments", []).then(function (r) {
      var L = ((r && r.ok && r.list) || []).filter(function (a) { return GDRE.test(a.cls || ""); }); if (!L.length || !el.isConnected) return;
      var tot = 0, dn = 0; L.forEach(function (a) { var n = (a.items || []).length; tot += n; if (a.done) dn += n; });
      el.innerHTML = '<section class="gd-my"><h2>선생님이 낸 과제</h2>' + gdBar(tot ? Math.round(dn / tot * 100) : 0) + "<ul>" + L.map(function (a) { return "<li><span>" + esc(a.title || "") + "</span><small>" + (a.done ? "냄" + (a.done.n ? " · " + a.done.sc + "/" + a.done.n : "") : [a.due ? gdDay(a.due) + "까지" : "", gdMin(a) ? gdMin(a) + "분" : ""].filter(Boolean).join(" · ")) + '</small><button type="button" class="btn sm ' + (a.done ? "line" : "dark") + '">' + (a.done ? "다시 보기" : gdMin(a) ? (a.st ? "이어 풀기" : "시작") : "풀기") + "</button></li>"; }).join("") + "</ul></section>";
      el.querySelectorAll("button").forEach(function (b) { b.onclick = function () { KMA.open(); }; });
    }).catch(function () {});
  }

  /* ── 선생님: 학생별 현황 ──
     teacherSite(학생·과제·제출) + 학생마다 users/{uid}/ev/hak 한 번 읽기(그 학급만, 이 화면에서 한 번 받으면 다시 받지 않음).
     개념 결과 = 그 문항을 처음 풀었을 때의 결과(과제 제출도 기록에 함께 쌓인다). */
  var MAS_T = null, MAS_EV = {}, MAS_CLS = "";
  try { MAS_CLS = sessionStorage.getItem("kme.mascls") || ""; } catch (e) {}
  function masTLoad(force) {
    if (MAS_T && !force) return Promise.resolve(MAS_T);
    if (force) MAS_EV = {};
    return KMA.call("teacherPing", []).then(function (pg) {
      if (!pg || !pg.ok) throw new Error((pg && pg.msg) || "선생님 아이디로 들어가야 볼 수 있습니다.");
      return KMA.call("teacherSite", [KMA.teacher() || "fb"]);
    }).then(function (r) { if (!r || !r.ok) throw new Error((r && r.msg) || "학생 기록을 불러오지 못했습니다."); MAS_T = r; return r; });
  }
  function masClsList(r) {
    var me = r.me || {}, out = [];
    Object.keys(r.cls || {}).forEach(function (k) { var c = r.cls[k]; if ((me.admin || c.own === me.uid) && !GDRE.test(c.name)) out.push(c.name);   /* 지도 묶음은 예방·보충지도 화면에서만 */ });
    return out.sort();
  }
  function masClsOf(v) { return String(v || "").split("\n").map(function (x) { return x.trim(); }).filter(Boolean); }
  function masEvLoad(rows) {
    var need = rows.filter(function (r) { return !MAS_EV[r.uid]; });
    if (!need.length) return Promise.resolve();
    return KMA.fbApp().then(function (app) {
      var db = app.firestore();
      return Promise.all(need.map(function (r) { return db.collection("users").doc(r.uid).collection("ev").doc("hak").get().then(function (d) { MAS_EV[r.uid] = (d.data() || {}).m || {}; }).catch(function () { MAS_EV[r.uid] = {}; }); }));
    });
  }
  function masFor(a, r) { return !a.cls || masClsOf(r.sum && r.sum.cls).indexOf(a.cls) >= 0 || !!(r.sub && r.sub[a.id]); }   /* 그 학생이 받은 과제인가 */
  function masStudent(r, asg) {
    var ev = MAS_EV[r.uid] || {}, res = {}, n = 0, ok = 0;
    masAllKeys().forEach(function (k) { var e = ev["hak:" + k]; if (e) { res[k] = e[0] ? 1 : 0; n++; if (e[0]) ok++; } });
    var cs = {}; MASX.order.forEach(function (c) { var C = MASX.C[c], cn = 0, co = 0; C.keys.forEach(function (k) { if (res[k] != null) { cn++; co += res[k]; } }); if (cn) cs[c] = [cn, co]; });
    asg = asg.filter(function (a) { return masFor(a, r); });
    var done = asg.filter(function (a) { return r.sub && r.sub[a.id]; });
    return { mine: asg, r: r, res: res, n: n, ok: ok, cs: cs, done: done, todo: asg.filter(function (a) { return !(r.sub && r.sub[a.id]); }) };
  }
  function masStatus() {
    var html = '<main class="wrap">' + masCrumbs("학생별 현황") + '<h1 class="title">학생별 현황</h1>' + masTabs("diag") + '<div id="masT"><div class="loading">학생 기록을 불러오는 중…</div></div></main>';
    h(shell("mas", html));
    masTLoad().then(masStatusPaint).catch(function (e) { var b = document.getElementById("masT"); if (b) b.innerHTML = '<div class="empty">' + esc(e.message || "불러오지 못했습니다.") + "</div>"; });
  }
  function masStatusPaint() {
    var box = document.getElementById("masT"); if (!box) return;
    var r = MAS_T, cls = masClsList(r), me = r.me || {};
    if (me.admin) cls.push("(모든 학생)");
    if (!cls.length) { box.innerHTML = '<div class="empty">아직 만든 학급이 없습니다. 첫 화면 위쪽 ‘선생님’ 화면에서 학급을 만들고 학생을 넣어 주세요.</div>'; return; }
    if (cls.indexOf(MAS_CLS) < 0) MAS_CLS = cls[0];
    var allC = MAS_CLS === "(모든 학생)", rows = r.rows.filter(function (x) { return allC || masClsOf(x.sum && x.sum.cls).indexOf(MAS_CLS) >= 0; });
    var KS = {}; masAllKeys().forEach(function (k) { KS["hak:" + k] = 1; });
    var mineCls = {}; masClsList(r).forEach(function (n) { mineCls[n] = 1; });
    var asg = (r.asg || []).filter(function (a) {
      if (!(a.items || []).some(function (it) { return KS[it.k]; })) return false;
      if (!me.admin && !(a.by === me.uid || (a.cls && mineCls[a.cls]))) return false;
      return allC || !a.cls || a.cls === MAS_CLS || (GDRE.test(a.cls) && rows.some(function (x) { return masFor(a, x); }));
    });
    box.innerHTML = '<div class="mas-tbar"><label>학급 <select class="input" id="masCls">' + cls.map(function (c) { return "<option" + (c === MAS_CLS ? " selected" : "") + ">" + esc(c) + "</option>"; }).join("") + "</select></label>" +
      '<button type="button" class="btn sm line" id="masRe">새로 불러오기</button><span class="muted small">' + new Date(r.at || Date.now()).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" }) + " 기준</span></div>" +
      '<div class="loading">학생 ' + rows.length + "명의 풀이 기록을 읽는 중…</div>";
    var sel = document.getElementById("masCls"); sel.onchange = function () { MAS_CLS = sel.value; try { sessionStorage.setItem("kme.mascls", MAS_CLS); } catch (e) {} masStatusPaint(); };
    document.getElementById("masRe").onclick = function () { box.innerHTML = '<div class="loading">다시 불러오는 중…</div>'; masTLoad(true).then(masStatusPaint).catch(function (e) { box.innerHTML = '<div class="empty">' + esc(e.message || "") + "</div>"; }); };
    masEvLoad(rows.slice(0, 200)).then(function () { masStatusTable(box, rows.slice(0, 200), asg); }).catch(function (e) { box.querySelector(".loading").outerHTML = '<div class="empty">풀이 기록을 읽지 못했습니다. ' + esc(e.message || "") + "</div>"; });
  }
  function masPct(n, ok) { return n ? Math.round(ok / n * 100) : null; }
  function masStatusTable(box, rows, asg) {
    var S = rows.map(function (r) { return masStudent(r, asg); }), G = masGroups();
    /* 개념별: 학급 전체 */
    var CR = [];
    G.forEach(function (g) { g.cs.forEach(function (c) {
      var n = 0, ok = 0, who = 0, weak = [];
      S.forEach(function (s) { var x = s.cs[c.c]; if (!x) return; who++; n += x[0]; ok += x[1]; if (masSt(x[0], x[1]) === "weak") weak.push(s); });
      CR.push({ c: c, g: g, n: n, ok: ok, who: who, weak: weak });
    }); });
    var tried = CR.filter(function (x) { return x.n; }).sort(function (a, b) { return a.ok / a.n - b.ok / b.n || b.who - a.who; });
    var low = tried.filter(function (x) { return x.ok / x.n < 0.6; }).slice(0, 5), lowKeys = [];
    low.forEach(function (x) { x.c.keys.forEach(function (k) { if (lowKeys.indexOf(k) < 0 && lowKeys.length < 30) lowKeys.push(k); }); });
    masReg("low", lowKeys, MAS_CLS + " 보충 과제 — 어려운 개념 다시 풀기", "우리 반이 많이 틀린 개념의 문항입니다. 개념 설명을 다시 읽고 풀어 보세요.");
    tried.forEach(function (x) { masReg("c:" + x.c.c, x.c.keys, "개념 확인 — " + x.c.name); });
    var subN = 0, gotN = 0; S.forEach(function (s) { subN += s.done.length; gotN += s.mine.length; });
    var risk = S.filter(function (s) { return s.n >= 5 && s.ok / s.n < 0.4; });
    var noW = S.filter(function (s) { return !s.n; });
    var h2 = '<div class="grid g4 dg-stats"><div class="stat"><div class="v">' + S.length + '</div><div class="l">학생</div></div>' +
      '<div class="stat"><div class="v">' + asg.length + '</div><div class="l">보장지도 과제</div></div>' +
      '<div class="stat"><div class="v">' + (gotN ? Math.round(subN / gotN * 100) : 0) + ' <small>%</small></div><div class="l">과제 제출률</div></div>' +
      '<div class="stat"><div class="v">' + risk.length + '</div><div class="l">정답률 40% 아래 학생</div></div></div>';
    /* 과제 수행 */
    h2 += '<h2 class="h2">과제 수행</h2>' + (asg.length ? '<div class="scroll"><table class="tbl dg-t"><thead><tr><th>과제</th><th>낸 날</th><th>마감</th><th class="n">제출</th><th class="n">평균 점수</th></tr></thead><tbody>' +
      asg.slice().reverse().map(function (a) {
        var sub = S.filter(function (s) { return s.r.sub && s.r.sub[a.id]; }), sc = 0, tot = 0;
        sub.forEach(function (s) { var x = s.r.sub[a.id]; sc += x.sc || 0; tot += x.n || 0; });
        return "<tr><td><b>" + esc(a.title || "") + "</b>" + (a.cls ? ' <span class="muted small">' + esc(GDRE.test(a.cls) ? (a.cls.indexOf("되짚기") > 0 ? "보충지도" : "예방지도") : a.cls) + "</span>" : "") + "</td><td>" + new Date(a.created || 0).toLocaleDateString("ko-KR") + "</td><td>" + esc(a.due || "–") + '</td><td class="n">' + sub.length + " / " + S.filter(function (s) { return masFor(a, s.r); }).length + '</td><td class="n">' + (tot ? Math.round(sc / tot * 100) + "%" : "–") + "</td></tr>";
      }).join("") + "</tbody></table></div>" : masNone("이 학급에 낸 보장지도 과제가 아직 없습니다. ‘과제 만들기’에서 낼 수 있습니다."));
    /* 어려운 개념 */
    h2 += '<h2 class="h2">학급이 어려워하는 개념</h2>' + (tried.length ?
      '<div class="asg-bar">' + (lowKeys.length ? masAsgBtn("low", "정답률이 낮은 개념 " + low.length + "개로 보충 과제 내기 (" + lowKeys.length + "문항)") : "") + '<span class="small muted">정답률이 낮은 개념부터 · 학생마다 그 개념 문항을 처음 풀었을 때의 결과</span></div>' +
      '<div class="scroll"><table class="tbl dg-t mas-ct"><thead><tr><th>개념</th><th>자리</th><th>정답률</th><th class="n">푼 학생</th><th>어려움 학생</th><th></th></tr></thead><tbody>' +
      tried.map(function (x) {
        var p = masPct(x.n, x.ok), st = masSt(x.n, x.ok);
        return "<tr><td><b>" + esc(x.c.name) + '</b></td><td class="small muted">' + esc(masSub(x.c)) + '</td><td><span class="mas-bar ' + st + '"><i style="width:' + p + '%"></i></span> ' + p + '%</td><td class="n">' + x.who + "</td><td class=\"small\">" + (x.weak.length ? x.weak.slice(0, 6).map(function (s) { return esc(s.r.name || s.r.id); }).join(", ") + (x.weak.length > 6 ? " 외 " + (x.weak.length - 6) + "명" : "") : "–") + "</td><td>" + masAsgBtn("c:" + x.c.c, "과제로") + "</td></tr>";
      }).join("") + "</tbody></table></div>" : masNone("아직 이 학급 학생이 푼 보장지도 문항이 없습니다."));
    /* 학생별 */
    h2 += '<h2 class="h2">학생별</h2><p class="muted small">정답률은 이 사이트 문항만의 값입니다. 학교의 학업성취율과는 다릅니다.</p>' +
      '<div class="scroll"><table class="tbl dg-t mas-st"><thead><tr><th>학생</th><th class="n">과제 제출</th><th class="n">푼 문항</th><th class="n">정답률</th><th>상태</th><th>어려운 개념</th></tr></thead><tbody>' +
      S.slice().sort(function (a, b) { var pa = a.n ? a.ok / a.n : 2, pb = b.n ? b.ok / b.n : 2; return pa - pb; }).map(function (s, i) {
        var p = masPct(s.n, s.ok), wk = Object.keys(s.cs).filter(function (c) { return masSt(s.cs[c][0], s.cs[c][1]) === "weak"; }).sort(function (a, b) { return s.cs[a][1] / s.cs[a][0] - s.cs[b][1] / s.cs[b][0]; });
        var stt = !s.n ? '<span class="dg-chip">기록 없음</span>' : s.n >= 5 && p < 40 ? '<span class="dg-chip weak">정답률 40% 아래</span>' : masChip(masSt(s.n, s.ok));
        var det = '<tr class="mas-det" data-det="' + i + '" hidden><td colspan="6"><div class="mas-chips">' + (Object.keys(s.cs).length ? MASX.order.filter(function (c) { return s.cs[c]; }).map(function (c) { var x = s.cs[c]; return '<span class="mas-cchip ' + masSt(x[0], x[1]) + '">' + esc(MASX.C[c].name) + " <small>" + x[1] + "/" + x[0] + "</small></span>"; }).join("") : '<span class="muted small">푼 보장지도 문항이 없습니다.</span>') + "</div>" +
          (s.todo.length ? '<p class="small muted">아직 안 낸 과제: ' + s.todo.map(function (a) { return esc(a.title || ""); }).join(", ") + "</p>" : "") + "</td></tr>";
        return '<tr class="mas-row" data-row="' + i + '"><td><b>' + esc(s.r.name || "") + '</b> <span class="muted small">' + esc(s.r.id) + '</span></td><td class="n">' + (s.mine.length ? s.done.length + " / " + s.mine.length : "–") + '</td><td class="n">' + s.n + '</td><td class="n">' + (p == null ? "–" : p + "%") + "</td><td>" + stt + '</td><td class="small">' + (wk.length ? wk.slice(0, 3).map(function (c) { return esc(MASX.C[c].name); }).join(", ") + (wk.length > 3 ? " 외 " + (wk.length - 3) + "개" : "") : "–") + "</td></tr>" + det;
      }).join("") + "</tbody></table></div>" +
      (noW.length ? '<p class="muted small">아직 보장지도 문항을 하나도 풀지 않은 학생 ' + noW.length + "명</p>" : "") +
      '<div class="basic-next"><button type="button" class="btn line" id="masCsv">표를 엑셀(CSV)로 받기</button></div>';
    box.querySelector(".loading").outerHTML = h2;
    box.querySelectorAll(".mas-row").forEach(function (tr) { tr.onclick = function () { var d = box.querySelector('[data-det="' + tr.dataset.row + '"]'); if (d) d.hidden = !d.hidden; tr.classList.toggle("on", d && !d.hidden); }; });
    masBindAsg();
    document.getElementById("masCsv").onclick = function () {
      var used = MASX.order.filter(function (c) { return S.some(function (s) { return s.cs[c]; }); });
      var head = ["학생", "아이디", "과제 제출", "과제 수", "푼 문항", "맞힌 문항", "정답률(%)"].concat(used.map(function (c) { return MASX.C[c].name + "(" + masSub(MASX.C[c]) + ")"; }));
      var lines = [head].concat(S.map(function (s) { return [s.r.name || "", s.r.id, s.done.length, s.mine.length, s.n, s.ok, s.n ? Math.round(s.ok / s.n * 100) : ""].concat(used.map(function (c) { var x = s.cs[c]; return x ? x[1] + "/" + x[0] : ""; })); }));
      var csv = "﻿" + lines.map(function (l) { return l.map(function (v) { v = String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(","); }).join("\r\n");
      var a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" })); a.download = "보장지도_" + MAS_CLS.replace(/[\\/:*?"<>|()]/g, "") + "_" + dayOf() + ".csv"; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    };
  }

  /* ───────── v175: 과제로 내기(선생님) ─────────
     공용 과제 틀(/suneung-korean/js/account.js 의 KMA.assign)로 문항을 넘긴다. 학생은 로그인하면 위쪽 '과제' 탭에서 풀어 제출하고,
     선생님은 첫 화면 위쪽 '과제'에서 제출 현황·선택지별 응답을 본다(다른 갈래의 과제와 같은 자리).
     문항 열쇠: 학력평가 hak:<회차||영역||번호> · 기초학력 hak:basic:… (혼자 풀 때 쌓는 기록과 같은 열쇠),
                평가원 기출 sn:<시험||영역||번호>(수능 화면과 같은 열쇠 — 응답이 함께 쌓인다), 활동지 hak:ws|<성취기준>|<단계>|<차례> */
  var ASG_MAX = 60;
  /* v177: 선생님 화면 '과제 › 개념 학습에서 과제 만들기'에서 넘어온 주소(…?asg=1) — 화면이 다 그려지면 과제 단추를 한 번 눌러 과제 창을 띄운다(주소의 asg=1 은 지워 새로 고쳐도 다시 뜨지 않게) */
  var asgAutoT = 0;
  function asgAuto() {
    clearTimeout(asgAutoT); var n = 0, hs = location.hash;
    (function tick() {
      if (location.hash !== hs) return;
      var b = $app.querySelector("[data-asg]");
      if (b && asgCan()) {
        try { history.replaceState(null, "", location.pathname + location.search + hs.replace(/([?&])asg=1(&|$)/, function (m, a, c) { return c ? a : ""; })); } catch (e) {}
        b.click(); return;
      }
      if (++n < 60) asgAutoT = setTimeout(tick, 250);
    })();
  }
  function asgCan() { return !!(window.KMA && typeof KMA.assign === "function") && (T() || !!(KMA.role && KMA.role())); }   /* 선생님 아이디면 '교사용 보기'를 꺼 두어도 보인다 */
  function asgPics(list) { return (list || []).map(function (c) { return { s: "/middle-korean/" + String(c.src).replace(/^\/?(middle-korean\/)?/, ""), w: c.W, h: c.H, c: [c.x0, c.y0, c.x1, c.y1] }; }); }
  function asgShort(ex) { return String(ex || "").replace("학년도 ", " ").replace("대학수학능력시험", "수능").replace("모의평가", "모평").replace(" 학력평가", " 학평"); }
  function asgTxt(s) { return noStd(s).replace(/ /g, " "); }
  function asgHp(it, seen) {
    var P = it.passage, first = !!P && !seen[P.key], q = [], body = "", pics = null;
    if (P) seen[P.key] = 1;
    var o = { k: "hak:" + it.key, a: it.area || "학력평가", title: asgShort(it.exam) + " " + it.no + "번", topic: "", src: "출처: " + it.exam + " 국어 " + it.no + "번 · 시·도 교육청", nc: 5, q: q, p: null, ans: it.answer || 0 };
    if (P && P.figCrops && P.figCrops.length) pics = asgPics(P.figCrops);   /* 그림·표가 있는 지문은 원본 그림(같은 지문의 문항이면 같은 그림 — 한 번만 보인다) */
    if (pics) o.p = { lab: "", imgs: pics };
    if (it.stemCrops) q.push.apply(q, asgPics(it.stemCrops));
    if (it.note) { body += "※ " + asgTxt(it.note.head) + (it.note.text ? "\n" + asgTxt(it.note.text) : ""); if (it.note.figCrops) q.push.apply(q, asgPics(it.note.figCrops)); }
    if (it.bogiCrops) q.push.apply(q, asgPics(it.bogiCrops));
    else if (it.bogi || it.bogiLabel) body += (body ? "\n" : "") + (it.bogiLabel ? "<" + it.bogiLabel + "> " : "") + asgTxt(it.bogi);
    var ch = [];
    if (it.choiceCrops) q.push.apply(q, asgPics(it.choiceCrops));
    else if (!chInBox(it) && (it.choices || []).length === 5) ch = it.choices.map(asgTxt);
    o.txt = { pk: P ? P.key : "", pas: first && !pics ? asgTxt(P.text) : "", ask: it.stemCrops ? "" : asgTxt(it.stem), body: body, ch: ch, brs: P && first && P.brackets ? P.brackets.map(function (b) { return b.join("|"); }) : [] };
    if (o.txt.pas === "" && first && P && !pics && P.isNote) o.txt.pas = "※ " + asgTxt(P.head);
    return o;
  }
  function asgKichul(it, seen) {   /* 수능 화면(snAssignItems)과 같은 꼴 — 밑줄·꺾쇠는 과제 화면이 자리 파일에서 다시 붙인다 */
    var P = it.passage, first = !!P && !seen[P.key]; if (P) seen[P.key] = 1;
    return { k: "sn:" + it.key, a: it.area, title: it.exam + " " + it.area + " " + it.no + "번", topic: "", src: "출처: " + it.exam + " 국어 " + it.no + "번 · 한국교육과정평가원",
      nc: 5, q: [], p: null, txt: { pk: P ? P.key : "", pas: first ? plain(asgTxt(P.text)) : "", ask: plain(asgTxt(it.stem)).replace(/^\d+\.\s*/, ""), body: plain(asgTxt(it.bogi)),
      ch: (it.choices || []).length === 5 ? it.choices.map(function (c) { return plain(asgTxt(c)); }) : [] }, ans: it.answer || 0 };
  }
  function asgBasic(it, seen) {
    var B = window.BASIC, bp = it.pid && B && B.passages[it.pid], pk = bp ? "basic:" + it.pid : "", first = !!pk && !seen[pk]; if (pk) seen[pk] = 1;
    var n = Math.min(5, (it.choices || []).length);
    return { k: "hak:" + it.key, a: "기초학력", title: it.exam + " " + it.no + "번", topic: "", src: it.orig ? "원문항: 기초학력 진단-보정 시스템 보정 자료(진단+A형) · 풀이: 국어의 모든 것" : "국어의 모든 것 기초학력 문항", nc: n, q: [], p: null,
      txt: { pk: pk, pas: first ? asgTxt(bp.text) : "", ask: asgTxt(it.stem), body: asgTxt(it.bogi), ch: (it.choices || []).slice(0, n).map(asgTxt) }, ans: it.answer || 0 };
  }
  /* 문항 열쇠 여러 개 → 과제 문항(같은 지문의 문항은 붙여 둔다 — 지문은 처음 한 번만 싣는다) */
  function asgFromKeys(keys) {
    var seen = {}, out = [], byP = {}, order = [];
    keys.forEach(function (k) {
      var it = null;
      try { it = isHpKey(k) ? (HP.ready() ? HP.item(k) : null) : isBasicKey(k) ? (window.BASIC ? basicItem(k) : null) : (Kichul.ready() ? Kichul.item(k) : null); } catch (e) { it = null; }
      if (!it) return;
      var pk = isBasicKey(k) ? (it.pid ? "b|" + it.pid : "") : (it.passage && it.passage.key ? (isHpKey(k) ? "h|" : "k|") + it.passage.key : "");
      if (pk && byP[pk]) { byP[pk].push(it); return; }
      var g = [it]; order.push(g); if (pk) byP[pk] = g;
    });
    order.forEach(function (g) { g.forEach(function (it) { out.push(it.hp ? asgHp(it, seen) : it.basic ? asgBasic(it, seen) : asgKichul(it, seen)); }); });
    return out;
  }
  /* v198: 선생님 화면(/suneung-korean/teacher.html)의 '한 화면 과제 만들기'가 이 사이트 자료를 가져다 쓰는 문 — 숨은 틀(iframe) 안에서 불린다.
     돌려주는 것은 과제 문항(asgFromKeys 꼴) 목록. 같은 지문의 문항은 첫 문항에만 지문이 실려 있다(txt.pk 로 묶임) */
  window.KME = {
    ready: function () { return dataReady; },
    hpExams: function () { return HP.load().then(function () { return HP.exams().map(function (e) { return { id: e.id, y: e.y, m: e.m, g: e.g, nf: !!e.nf }; }); }); },
    hpItems: function (eid, sel) { return HP.load().then(function () { return HP.loadText(eid); }).then(function () { return asgFromKeys(hpKeys(HP.exam(eid), sel || "")); }); },
    basicGroups: function () {
      return loadBasic().then(function () {
        var B = window.BASIC, out = [];
        CU_GS.forEach(function (g) { cuGrp(g[1]).forEach(function (u) { out.push({ id: "cu|" + u.id, g: g[2], name: cuNo(u) + " " + u.name }); }); });
        (B.areas || []).forEach(function (a) { [1, 2, 3].forEach(function (l) { if ((a.sets[l] || []).length) out.push({ id: "ar|" + a.id + "|" + l, g: "영역별", name: a.name + " " + l + "단계" }); }); });
        return out;
      });
    },
    basicItems: function (gid) {
      var p = String(gid).split("|");
      return loadBasic().then(function () { var a = basicArea(p[1]), l = (a && a.sets[p[0] === "cu" ? "1" : p[2]]) || []; return l.some(isHpKey) ? HP.load().then(function () { return HP.loadFor(l.filter(isHpKey)); }).then(function () { return l; }) : l; }).then(function (l) { return asgFromKeys(l); });
    },
    subjects: function () { return Promise.resolve(K.SUBJECTS.filter(function (x) { return x.count; }).map(function (x) { return { id: x.id, name: x.name, areas: x.areas.map(function (a) { return { name: a.name, stds: a.standards.map(function (d) { return { code: d.code, title: d.title }; }) }; }) }; })); },
    wsItems: function (code) { return trAll(LV.map(function (l) { return "sw|" + code + "|" + l.key; })); }
  };
  function asgGo(items, what, pre) {
    if (!items.length) { toast("과제로 낼 문항이 없습니다."); return; }
    if (items.length > ASG_MAX && !confirm(what + "이 " + items.length + "문항입니다. 과제 하나에는 " + ASG_MAX + "문항까지 실을 수 있어 앞의 " + ASG_MAX + "문항만 냅니다. 계속할까요?")) return;
    KMA.assign(items.slice(0, ASG_MAX), pre || {});   /* pre: 제목·안내 말 미리 채우기(공용 틀 v175부터) */
  }
  /* 활동지(학습지) → 과제: 생각 열기·탐구 질문·활동은 글로 답하는 문항, 기출은 고르는 문항. 개념 정리는 학습 화면에서 보도록 안내 */
  function asgWorksheet(r, on, o, rs, resList) {
    var st = r.std, mid = isMiddle(r.subject), out = [], seen = {}, n = 0;
    function plainRich(x) { return asgTxt(x).replace(/\*\*(.+?)\*\*/g, "$1"); }
    function key(l, i) { return "hak:ws|" + st.code + "|" + l + "|" + i; }
    LV.forEach(function (l) {
      if (!on[l.key]) return;
      var lv = (st.levels || {})[l.key] || {}, tl = st.title + " · " + l.name;
      if (mid) {
        (lv.blocks || []).forEach(function (b, bi) {
          /* 그림·영상은 과제 화면에 실을 수 없어 이름만 적고 학습 화면에서 보게 한다 */
          var m = b.media || ((b.kind === "image" || b.kind === "svg" || b.kind === "video") ? b : null), mt = m ? (m.type || m.kind) : "";
          var btxt = [b.text ? plainRich(b.text) : "", m ? "[" + (mt === "video" ? "영상" : "그림") + "] " + asgTxt(m.title || m.caption || "") + " — 학습 화면에서 볼 수 있어요." : ""].filter(Boolean).join("\n");
          var pk = btxt ? "ws|" + st.code + "|" + l.key + "|" + bi : "", first = true;
          (b.think || []).forEach(function (t2, ti) {
            out.push({ k: key(l.key, bi + "." + ti), a: "활동지", title: tl + (b.title ? " — " + b.title : ""), topic: "", src: "", nc: 0, q: [], p: null,
              txt: { pk: pk, pas: first ? btxt : "", ask: plainRich(t2), body: "", ch: [] } });
            first = false;
          });
          if (b.kind === "activity") out.push({ k: key(l.key, bi + ".a"), a: "활동지", title: tl + " — 활동" + (b.title ? ": " + b.title : ""), topic: "", src: "", nc: 0, q: [], p: null,
            txt: { pk: pk, pas: first ? btxt : "", ask: plainRich(b.title || "활동"), body: (b.steps || []).map(function (x, i) { return (i + 1) + ". " + plainRich(x); }).join("\n"), ch: [] } });
        });
      } else {
        (lv.items || []).filter(function (it) { return it.kind === "task"; }).forEach(function (it, ti) {
          out.push({ k: key(l.key, "t" + ti), a: "활동지", title: tl + " — 탐구 과제", topic: "", src: "", nc: 0, q: [], p: null,
            txt: { pk: "", pas: it.passage ? plainRich(it.passage) : "", ask: plainRich(it.q), body: (it.guide || []).length ? "평가 기준: " + it.guide.map(plainRich).join(" / ") : "", ch: [] } });
        });
        if (o.kq) (Kichul.select(st, r.subject, r.area)[l.key] || []).forEach(function (k) { var it = Kichul.item(k); if (it) out.push(asgKichul(it, seen)); });
      }
    });
    (resList || []).filter(function (rr) { return rs[rr.id]; }).forEach(function (rr) {
      if (rr.kind === "essay") out.push({ k: "hak:ws|" + st.code + "|res|" + rr.id, a: "서·논술형", title: (rr.etype || "서·논술형") + " — " + rr.title, topic: "", src: rr.origin ? "출처: " + rr.origin : "", nc: 0, q: [], p: null,
        txt: { pk: "", pas: rr.passage ? plainRich(rr.passage) : "", ask: plainRich(rr.prompt), body: (rr.conditions || []).length ? "조건: " + rr.conditions.map(plainRich).join(" / ") : "", ch: [] } });
      else (rr.questions || []).forEach(function (x, i) {
        out.push({ k: "hak:ws|" + st.code + "|res|" + rr.id + "|" + i, a: "활동지", title: "활동 — " + rr.title, topic: "", src: "", nc: 0, q: [], p: null,
          txt: { pk: "res|" + rr.id, pas: i === 0 ? [rr.desc ? plainRich(rr.desc) : ""].concat((rr.steps || []).map(function (s2, j) { return (j + 1) + ". " + plainRich(s2.replace(/^\d+[.)]\s*/, "")); })).filter(Boolean).join("\n") : "", ask: plainRich(x), body: "", ch: [] } });
      });
    });
    out.forEach(function (x) { if (x.k.length > 90) x.k = x.k.slice(0, 90); });
    return out;
  }

  /* ───────── 내 정보 ───────── */
  function viewAccount() {
    var u = user(); document.title = "내 정보";
    h(shell("", '<main class="wrap narrow"><h1 class="title">내 정보</h1><p class="sub">' + esc(u.email) + " · " + (u.isTeacher ? "교사" : u.role === "teacher" ? "교사(승인 대기)" : "학생") + (u.isAdmin ? " · 관리자" : "") + "</p>" +
      '<form class="box pad" style="max-width:460px"><label class="field"><span>이름</span><input class="input" name="name" value="' + esc(u.name) + '" required></label>' +
      '<label class="field"><span>학교급</span><select class="input" name="school">' + [["middle", "중학교"], ["high", "고등학교"], ["etc", "기타"]].map(function (o) { return '<option value="' + o[0] + '"' + (u.school === o[0] ? " selected" : "") + ">" + o[1] + "</option>"; }).join("") +
      '</select></label><button class="btn dark">저장</button></form></main>'));
    var f = $app.querySelector("form");
    f.onsubmit = function (ev) { ev.preventDefault(); var fd = new FormData(f); Auth.updateProfile({ name: String(fd.get("name")).trim(), school: fd.get("school") }).then(function () { toast("저장했습니다."); viewAccount(); }); };
  }
  function notFound() { h(shell("", '<main class="wrap narrow"><div class="empty"><h2 style="margin-bottom:10px">페이지를 찾을 수 없습니다</h2><a class="btn" href="#/">홈으로</a></div></main>')); }

  /* ───────── 라우터 ───────── */
  function route() {
    if (!/^#\/assign/.test(location.hash)) document.body.classList.remove("asg-mode");
    var raw = location.hash.replace(/^#\/?/, ""), ai = raw.indexOf("#"), anchor = ai >= 0 ? decodeURIComponent(raw.slice(ai + 1)) : "";   /* v186: 주소 끝의 #c-C1-11a(화면 안의 자리)를 떼어 낸다 — 그대로 두면 소단원 이름에 섞여 '없는 소단원'이 됐다 */
    if (ai >= 0) raw = raw.slice(0, ai);
    var qi = raw.indexOf("?"), q = qi >= 0 ? raw.slice(qi + 1) : "";
    if (qi >= 0) raw = raw.slice(0, qi);
    var p = raw.split("/").map(function (x) { try { return decodeURIComponent(x); } catch (e) { return x; } });
    /* 다른 갈래(문제은행의 '개념' 링크 등)에서 바로 들어온 주소는 로그인 뒤에 그대로 연다 */
    if (!user() && p[0] && ["login", "signup", "reset"].indexOf(p[0]) < 0) { try { sessionStorage.setItem("kme.next", location.hash); } catch (e) {} }
    /* 로그인 없음 (사이트 전체 로그인은 마지막 단계에서) */
    if (!dataReady) return h('<div class="loading">학습 자료를 펼치는 중…</div>');
    if (/(?:^|&)asg=1(?:&|$)/.test(q)) asgAuto();
    switch (p[0]) {
      case "": case "login": case "signup": case "reset": return viewHome();
      case "school": return V89 ? viewConcept() : viewSchool(p[1]);
      case "subject": return viewSubject(p[1], p[2]);
      case "learn": case "std": return viewLearn(p[1], p[2]);
      case "search": return viewSearch(p.slice(1).join("/"));
      case "my": return viewMy();
      case "teacher": return viewTeacher();
      case "print": return viewPrint(p[1], q);
      case "share": return viewShare();
      case "res": return viewRes(p[1]);
      case "res-new": return viewResEdit(p[1], q);
      case "res-edit": return viewResEdit(null, q, p[1]);
      case "mapping": return viewMapping();
      case "standards": return T() ? viewStandards(p[1]) : viewConcept();   /* v186: 성취기준은 교사용 보기에서만 */
      case "compare": return T() ? viewCompare(p[1]) : viewConcept();
      case "concept": return viewConcept();
      case "practice": return viewPractice(p[1]);
      case "assign": return viewAssign(p[1], p[2]);
      case "hp": return p[2] ? viewHpExam(p[2]) : viewHpList(Number(p[1]) || 1);
      case "basic": return viewBasic(p[1], p[2]);
      case "mas": location.replace("#/"); return;   /* v197: 보장지도 탭 없앰 — 예전 주소는 첫 화면으로 */
      case "fav": return viewFav(p[1], p.slice(2).join("/"));
      case "wrong": return viewWrong();
      case "set": return viewSet();
      case "account": return viewHome();
      default: return notFound();
    }
  }
  document.addEventListener("change", function (e) { if (e.target.matches('[data-act="tv"]')) { Auth.setTeacherView(e.target.checked); toast(e.target.checked ? "교사용 보기를 켰습니다." : "교사용 보기를 껐습니다."); } });
  document.addEventListener("submit", function (e) { var f = e.target.closest("[data-search]"); if (f) { e.preventDefault(); location.hash = "#/search/" + encodeURIComponent(new FormData(f).get("q")); } });
  window.addEventListener("hashchange", route);

  /* ───────── 시작 ───────── */
  function loadData() {
    return Promise.all((window.KOREAN_FILES || []).map(function (f) {
      return new Promise(function (res) { var s = document.createElement("script"); s.src = "data/subjects/" + f; s.onload = res; s.onerror = function () { dataErrors.push(f); res(); }; document.body.appendChild(s); });
    })).then(function () { K.finalize(); dataReady = true; });
  }
  window.addEventListener("error", function (e) { if (e.filename && e.filename.indexOf("/data/subjects/") >= 0) dataErrors.push(e.filename.split("/").pop() + " (" + e.message + ")"); });
  function loadUser() {
    return Auth.loadProgress().then(function (p) {
      p = p || {};
      progress = { done: p.done || {}, recent: p.recent || [], solved: p.solved || {}, today: p.today || {} };   /* v182: today = 오늘의 5문항(고른 문항·마친 날) */
      wrSync();
    });
  }
  Auth.onChange(function () { route(); });
  Promise.all([Auth.init(), loadData()]).then(loadUser).then(route).catch(function (e) {
    console.error(e); h('<div class="loading">사이트를 시작하지 못했습니다: ' + esc(e.message) + "</div>");
  });
})();
