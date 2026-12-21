/*
 * 학력평가(전국연합학력평가) 문항 (2026-11-09 v95)
 * - data/hakpyeong/index.js: 회차·문항 목록·성취기준 연결
 * - data/hakpyeong/t/<회차(고→g)>.js: 그 회차의 글자 자료(지문·발문·<보기>·선지, 밑줄·글자 상자·꺾쇠) — 필요할 때만
 * - data/hakpyeong/explain.js: 해설(필요할 때만)
 * - data/hakpyeong/img/<회차(고→g)>_<쪽>.png: 원본 쪽 그림 — 그림·표가 있는 부분만 잘라 보여 준다
 * 출처: 각 시·도 교육청 주관 전국연합학력평가 문제지·정답 및 해설(EBSi 제공)
 */
(function () {
  var BASE = "data/hakpyeong/", VER = window.HP_VER || "164";
  var loading = null, expLoading = null, D = null, S22 = null, EX = {}, TEXT = {}, tLoading = {}, tWait = {}, byP = null;
  function script(src) {
    return new Promise(function (res, rej) {
      var s = document.createElement("script"); s.src = src; s.onload = res;
      s.onerror = function () { rej(new Error(src + " 을(를) 불러오지 못했습니다.")); };
      document.body.appendChild(s);
    });
  }
  function load() {
    if (!loading) loading = script(BASE + "index.js?v=" + VER).then(function () {
      D = window.HP_DATA; delete window.HP_DATA;
      D.exams.forEach(function (e) { EX[e.id] = e; });
      /* v203: 2025~2026 고1·고2 학력평가 ↔ 2022 개정 성취기준 연결표 — 못 받아도 예전 연결은 그대로 */
      return script(BASE + "std22.js?v=203").then(function () { S22 = window.HP_STD22; delete window.HP_STD22; }).catch(function () { S22 = null; });
    });
    return loading;
  }
  window.HP_TEXT_LOADED = function (eid, t) { TEXT[eid] = t; if (tWait[eid]) tWait[eid](); };
  function loadText(eid) {
    if (TEXT[eid]) return Promise.resolve();
    if (!tLoading[eid]) tLoading[eid] = new Promise(function (res, rej) {
      tWait[eid] = res;
      script(BASE + "t/" + eid.replace("고", "g") + ".js?v=" + VER).catch(rej);
    });
    return tLoading[eid];
  }
  /* 문항 키 여럿 → 필요한 회차 글자 자료를 모두 불러온다 */
  function loadFor(keys) {
    var es = {}; keys.forEach(function (k) { es[k.split("||")[0]] = 1; });
    return Promise.all(Object.keys(es).map(loadText));
  }
  function loadExplain() {
    /* v137: 옛한글을 고친 해설은 덧붙임(explain_add.js)에서 덮어쓴다 — 못 받아도 예전 해설은 그대로 */
    if (!expLoading) expLoading = script(BASE + "explain.js?v=" + VER).then(function () { return script(BASE + "explain_add.js?v=137").catch(function () { window.HP_EXPLAIN_ADD = null; }); })
      .then(function () { var E = window.HP_EXPLAIN, X = window.HP_EXPLAIN_ADD; if (X) Object.keys(X).forEach(function (k) { E[k] = X[k]; }); delete window.HP_EXPLAIN; delete window.HP_EXPLAIN_ADD; return E; });
    return expLoading;
  }
  function crops(list, e) {
    return (list || []).map(function (c) {
      var pg = e.pages[c[0]] || [595, 842];
      return { src: BASE + "img/" + e.id.replace("고", "g") + "_" + c[0] + ".png", W: pg[0], H: pg[1], x0: c[1], y0: c[2], x1: c[3], y1: c[4] };
    });
  }
  function examName(e) { return e.y + "년 " + e.m + "월 고" + e.g + " 학력평가"; }
  function passage(pkey) {
    var p = D.passages[pkey]; if (!p) return null;
    var e = EX[pkey.split("||")[0]], t = (TEXT[e.id] || { passages: {} }).passages[pkey] || {};
    return { key: pkey, head: t.head || p.head, text: t.pua ? "" : (t.text || ""), brackets: t.brs || null, poem: !!t.poem, figCrops: t.fig ? crops(t.pc, e) : null, range: pkey.split("||")[2] };
  }
  function note(nkey) {
    var e = EX[nkey.split("||")[0]], n = ((TEXT[e.id] || {}).notes || {})[nkey]; if (!n) return null;
    return { key: nkey, isNote: true, head: n.head, text: n.text || "", label: n.bl || "", brackets: null, poem: false, figCrops: n.fig ? crops(n.pc, e) : null, range: nkey.split("||")[2] };
  }
  function item(key) {
    var it = D && D.items[key]; if (!it) return null;
    var e = EX[it.e], t = (TEXT[e.id] || { items: {} }).items[key] || {};
    return {
      key: key, hp: true, exam: examName(e), examId: e.id, no: it.n, area: it.a, range: it.s,
      stem: t.st || it.st, stemCrops: t.stFig ? crops(t.stFig, e) : null, bogi: t.bogi || "", bogiLabel: t.bl || "", bogiBrackets: t.brs || null,
      bogiCrops: t.bogiFig ? crops(t.bogiFig, e) : null, choices: t.ch || [], choiceCrops: t.chFig ? crops(t.chFig, e) : null,
      answer: Number(it.ans) || 0, score: it.pts, group: it.gr, kind: it.k, intent: it.it,
      passage: it.p ? passage(it.p) : (t.nk ? note(t.nk) : null),
      note: it.p && t.nk ? note(t.nk) : null
    };
  }
  window.HP = {
    load: load, loadText: loadText, loadFor: loadFor, loadExplain: loadExplain, item: item, passage: passage, ready: function () { return !!D; },
    exams: function (g) { return D.exams.filter(function (e) { return !g || e.g === g; }); },
    exam: function (id) { return EX[id] || null; },
    /* 성취기준 하나의 학력평가 문항: 단계(advanced·extension)별 키 */
    forStd: function (code, level) { var m = D && D.map[code]; return m ? (m[level] || []) : []; },
    /* v203: 2022 개정 연결(2025~ 고1·고2) — level: advanced·extension */
    forStd22: function (code, level) { var m = S22 && S22.map[code]; return m ? (m[level === "extension" ? "e" : "a"] || []) : []; },
    ev22: function (key) { var x = S22 && S22.ev[key]; return x ? { sure: !!x[0], why: x[1], codes: x[2] } : null; },
    src22: function () { return S22 ? S22.src : ""; },
    count: function (code) { var m = D && D.map[code]; return m ? m.advanced.length + m.extension.length : 0; },
    name: examName,
    /* v130(지문 즐겨찾기): 그 지문이 있는가 · 그 지문에 딸린 문항 키(번호순) */
    has: function (pkey) { return !!(D && D.passages[pkey]); },
    itemsOf: function (pkey) {
      if (!D) return [];
      if (!byP) { byP = {}; Object.keys(D.items).forEach(function (k) { var x = D.items[k].p; if (x) (byP[x] = byP[x] || []).push(k); }); Object.keys(byP).forEach(function (x) { byP[x].sort(function (a, b) { return D.items[a].n - D.items[b].n; }); }); }
      return byP[pkey] || [];
    }
  };
})();
