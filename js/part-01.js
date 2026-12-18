// TO DO LIST app code, part 1 of 10. Not a standalone file: js/load.js joins all parts in order.
(() => {
  // ---------- date utils ----------
  const pad = n => String(n).padStart(2, "0");
  const ds = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const pd = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
  const addDays = (s, n) => { const d = pd(s); d.setDate(d.getDate() + n); return ds(d); };
  const today = () => ds(new Date());
  const DOW = ["일", "월", "화", "수", "목", "금", "토"];
  const mondayOf = s => { const d = pd(s); const k = (d.getDay() + 6) % 7; d.setDate(d.getDate() - k); return ds(d); };
  const dayOfYear = s => { const d = pd(s); return Math.round((d - new Date(d.getFullYear(), 0, 1)) / 864e5) + 1; };
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  const DEFAULT_CATS = [
    { id: "goding", name: "고딩 시리즈", color: 1 },
    { id: "youtube", name: "유튜브", color: 2 },
    { id: "location", name: "로케이션", color: 3 },
    { id: "personal", name: "개인", color: 4 },
  ];

  // ---------- state ----------
  const S = {
    mode: "loading", tasks: {}, routines: {}, days: {}, events: {}, notepad: { text: "", updatedAt: 0 }, notebooks: {}, memos: {}, folders: {}, cats: DEFAULT_CATS.slice(),
    sel: today(), view: "month", month: today().slice(0, 7), editId: null, evEditId: null,
    confirm: null, loaded: { tasks: false, routines: false, days: false, events: false, base: false, notepad: false, notebooks: false, memos: false, folders: false }, stale: false,
  };
  let api = null;

  const $ = id => document.getElementById(id);
  const catOf = id => S.cats.find(c => c.id === id);
  const catColor = id => { const c = catOf(id); return c ? `var(--c${c.color})` : "var(--faint)"; };
  const catName = id => (catOf(id) || {}).name || "미분류";

  // ---------- toast ----------
  let toastT;
  function toast(msg) { const t = $("toast"); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, 2600); }

  // ---------- storage: local fallback ----------
  const LS = "todolist.v1";
  function localLoad() {
    try { const raw = localStorage.getItem(LS); if (raw) { const o = JSON.parse(raw); S.tasks = o.tasks || {}; S.routines = o.routines || {}; S.days = o.days || {}; S.events = o.events || {}; if (o.notepad) S.notepad = o.notepad; S.notebooks = o.notebooks || {}; S.memos = o.memos || {}; S.folders = o.folders || {}; if (o.cats && o.cats.length) S.cats = o.cats; } } catch (e) {}
  }
  function localSave() { try { localStorage.setItem(LS, JSON.stringify({ tasks: S.tasks, routines: S.routines, days: S.days, events: S.events, notepad: S.notepad, notebooks: S.notebooks, memos: S.memos, folders: S.folders, cats: S.cats })); } catch (e) {} }
  const localApi = {
    setTask: () => localSave(), delTask: () => localSave(), setRoutine: () => localSave(),
    setDay: () => localSave(), setCats: () => localSave(),
    setEvent: () => localSave(), delEvent: () => localSave(), setNotepad: () => localSave(),
    setNotebook: () => localSave(), delNotebook: () => localSave(),
    setMemo: () => localSave(), delMemo: () => localSave(), setFolder: () => localSave(), delFolder: () => localSave(),
    setProfile: () => {},
  };

  // ---------- storage: cloud (db) ----------
  const chains = {};
  function serial(key, fn) {
    const p = (chains[key] || Promise.resolve()).then(fn).catch(e => {
      const code = e && e.code;
      if (code === "quota_exceeded") toast("저장 공간이 가득 찼습니다. 오래된 할일을 지워 주세요.");
      else toast("저장하지 못했습니다. 연결을 확인해 주세요.");
    });
    chains[key] = p; return p;
  }
  function cloudApi(base, npRef) {
    const col = { tasks: base.collection("tasks"), routines: base.collection("routines"), days: base.collection("days"), events: base.collection("events"), notebooks: base.collection("notebooks"), memos: base.collection("memos"), folders: base.collection("folders") };
    return {
      setTask: (id, d) => serial("t/" + id, () => col.tasks.doc(id).set(d)),
      delTask: id => serial("t/" + id, () => col.tasks.doc(id).delete()),
      setRoutine: (id, d) => serial("r/" + id, () => col.routines.doc(id).set(d)),
      setDay: (k, d) => serial("d/" + k, () => col.days.doc(k).set(d)),
      setCats: c => serial("base", () => base.set({ cats: c })),
      setEvent: (id, d) => serial("e/" + id, () => col.events.doc(id).set(d)),
      delEvent: id => serial("e/" + id, () => col.events.doc(id).delete()),
      setNotepad: d => serial("np", () => npRef.set(d)),
      setNotebook: (id, d) => serial("nb/" + id, () => col.notebooks.doc(id).set(d)),
      delNotebook: id => serial("nb/" + id, () => col.notebooks.doc(id).delete()),
      setMemo: (id, d) => serial("me/" + id, () => col.memos.doc(id).set(d)),
      delMemo: id => serial("me/" + id, () => col.memos.doc(id).delete()),
      setFolder: (id, d) => serial("fd/" + id, () => col.folders.doc(id).set(d)),
      delFolder: id => serial("fd/" + id, () => col.folders.doc(id).delete()),
      col,
    };
  }

  function setStatus() {
    const el = $("status"); let s = S.mode, txt;
    if (S.mode === "loading") txt = "불러오는 중…";
    else if (S.mode === "cloud") { const n = typeof pendingCount === "function" && W.ws ? pendingCount() : 0; txt = S.stale ? (n ? `오프라인 · 변경 ${n}건 대기 중` : "서버 응답 대기 중 · 내용이 최신이 아닐 수 있음") : n ? "저장 중…" : "클라우드 저장 · 함께 동기화"; if (S.stale) s = "warn"; }
    else txt = "이 브라우저에만 저장됨";
    el.dataset.s = s; el.querySelector("span").textContent = txt;
  }

  // ---------- Supabase backend (Vercel build) ----------
  // Data lives in one table, items(workspace_id, kind, id, data). A workspace is the shared planner.
  const CFG = window.TODO_CONFIG || {};
  const SB_READY = !!(CFG.supabaseUrl && CFG.supabaseAnonKey && window.supabase && window.supabase.createClient);
  const sb = SB_READY ? window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  }) : null;
  const KIND = { tasks: "task", routines: "routine", days: "day", events: "event", memos: "memo", folders: "folder", notebooks: "notebook", profiles: "profile" };
  const KEY_OF = Object.fromEntries(Object.entries(KIND).map(([k, v]) => [v, k]));
  const W = { ws: null, user: null, channel: null, outbox: {}, flushing: false, subscribedOnce: false };
  const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
  const outKey = () => "todolist.outbox." + W.ws.id;
  const cacheKey = () => "todolist.cache." + W.ws.id;
  const pendingCount = () => Object.keys(W.outbox).length;

  function outboxSave() { lsSet(outKey(), JSON.stringify(W.outbox)); }
  function cacheSave() {
    clearTimeout(cacheSave.t);
    cacheSave.t = setTimeout(() => lsSet(cacheKey(), JSON.stringify({
      tasks: S.tasks, routines: S.routines, days: S.days, events: S.events, memos: S.memos, folders: S.folders, profiles: S.profiles, cats: S.cats,
    })), 400);
  }
  // every change goes through the outbox, so edits made offline are sent once the connection is back
  function queue(kind, id, data) {
    W.outbox[kind + "/" + id] = { kind, id, data, at: Date.now() + Math.random() };
    outboxSave(); cacheSave(); setStatus(); flushOutbox();
  }
  async function flushOutbox() {
    if (W.flushing || !W.ws || !pendingCount()) return;
    W.flushing = true; let failed = false;
    try {
      const entries = Object.entries(W.outbox);
      const ups = entries.filter(([, o]) => o.data !== null);
      const dels = entries.filter(([, o]) => o.data === null);
      if (ups.length) {
        const now = new Date().toISOString();
        const rows = ups.map(([, o]) => ({ workspace_id: W.ws.id, kind: o.kind, id: o.id, data: o.data, updated_at: now, updated_by: W.user.id }));
        const { error } = await sb.from("items").upsert(rows, { onConflict: "workspace_id,kind,id" });
        if (error && isRls(error)) await sendOneByOne(ups);
        else {
          if (error) throw error;
          ups.forEach(([k, o]) => { if (W.outbox[k] && W.outbox[k].at === o.at) delete W.outbox[k]; });
        }
      }
      for (const [k, o] of dels) {
        const { error } = await sb.from("items").delete().match({ workspace_id: W.ws.id, kind: o.kind, id: o.id });
        if (error && !isRls(error)) throw error;
        if (W.outbox[k] && W.outbox[k].at === o.at) delete W.outbox[k];
      }
      outboxSave(); S.stale = false;
    } catch (e) {
      failed = true; S.stale = true;
      clearTimeout(flushOutbox.t); flushOutbox.t = setTimeout(flushOutbox, 15000);
    } finally {
      W.flushing = false; setStatus();
      if (!failed && pendingCount()) flushOutbox();
    }
  }
  // a change the server refuses for permission reasons is dropped instead of retried forever
  const isRls = e => !!e && (e.code === "42501" || /row-level security|permission denied/i.test(e.message || ""));
  async function sendOneByOne(list) {
    let forbidden = 0; const now = new Date().toISOString();
    for (const [k, o] of list) {
      const { error } = await sb.from("items").upsert([{ workspace_id: W.ws.id, kind: o.kind, id: o.id, data: o.data, updated_at: now, updated_by: W.user.id }], { onConflict: "workspace_id,kind,id" });
      if (error && !isRls(error)) throw error;
      if (error) forbidden++;
      if (W.outbox[k] && W.outbox[k].at === o.at) delete W.outbox[k];
    }
    if (forbidden) { toast(`권한이 없는 변경 ${forbidden}건은 취소했습니다`); setTimeout(refresh, 0); }
  }
  function ensureProfile() {
    const me = meId(); if (!W.user || S.profiles[me]) return;
    const name = ((W.user.email || "").split("@")[0] || "나").slice(0, 20);
    S.profiles = { ...S.profiles, [me]: { name } }; api.setProfile(me, { name });
  }
  function sbApi() {
    const put = kind => (id, d) => queue(kind, id, d);
    const del = kind => id => queue(kind, id, null);
    return {
      setTask: put("task"), delTask: del("task"), setRoutine: put("routine"), setDay: put("day"),
      setCats: c => queue("base", "settings", { cats: c }),
      setEvent: put("event"), delEvent: del("event"),
      setNotepad: d => queue("notepad", "main", d),
      setNotebook: put("notebook"), delNotebook: del("notebook"),
      setMemo: put("memo"), delMemo: del("memo"), setFolder: put("folder"), delFolder: del("folder"),
      setProfile: put("profile"),
    };
  }
  function applyRow(r) {
    if (!r || !r.kind) return;
    if (W.outbox[r.kind + "/" + r.id]) return; // a newer local edit is still on its way
    if (r.kind === "base") { if (r.data && Array.isArray(r.data.cats) && r.data.cats.length) S.cats = r.data.cats.map(x => ({ ...x })); return; }
    if (r.kind === "notepad") { S.notepad = { text: (r.data && r.data.text) || "", updatedAt: (r.data && r.data.updatedAt) || 0 }; return; }
    const key = KEY_OF[r.kind]; if (!key) return;
    S[key] = { ...S[key], [r.id]: r.data };
  }
  function removeRow(r) {
    const key = KEY_OF[r.kind]; if (!key || W.outbox[r.kind + "/" + r.id]) return;
    const x = { ...S[key] }; delete x[r.id]; S[key] = x;
  }
  async function loadAll() {
    const rows = []; const size = 1000;
    for (let from = 0; ; from += size) {
      const { data, error } = await sb.from("items").select("kind,id,data").eq("workspace_id", W.ws.id).range(from, from + size - 1);
      if (error) throw error;
      rows.push(...data);
      if (data.length < size) break;
    }
    const fresh = { tasks: {}, routines: {}, days: {}, events: {}, memos: {}, folders: {}, notebooks: {}, profiles: {} };
    let cats = null, notepad = null;
    for (const r of rows) {
      if (r.kind === "base") { if (r.data && Array.isArray(r.data.cats) && r.data.cats.length) cats = r.data.cats; }
      else if (r.kind === "notepad") notepad = r.data;
      else if (KEY_OF[r.kind]) fresh[KEY_OF[r.kind]][r.id] = r.data;
    }
    for (const o of Object.values(W.outbox)) { // queued local edits win over the server copy
      if (o.kind === "base") { if (o.data && o.data.cats) cats = o.data.cats; continue; }
      if (o.kind === "notepad") { notepad = o.data; continue; }
      const key = KEY_OF[o.kind]; if (!key) continue;
      if (o.data === null) delete fresh[key][o.id]; else fresh[key][o.id] = o.data;
    }
    Object.assign(S, fresh);
    if (cats) S.cats = cats.map(x => ({ ...x }));
    if (notepad) S.notepad = { text: notepad.text || "", updatedAt: notepad.updatedAt || 0 };
  }
  function subscribe() {
    if (W.channel) sb.removeChannel(W.channel);
    const wsId = W.ws.id;
    W.channel = sb.channel("ws-" + wsId)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "items", filter: "workspace_id=eq." + wsId }, p => { applyRow(p.new); cacheSave(); render(); })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "items", filter: "workspace_id=eq." + wsId }, p => { applyRow(p.new); cacheSave(); render(); })
      // delete events cannot be filtered server-side, so check the workspace here
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "items" }, p => {
        const o = p.old || {}; if (o.workspace_id !== wsId || !o.kind) return;
        removeRow(o); cacheSave(); render();
      })
      .subscribe(status => {
        if (status === "SUBSCRIBED") {
          if (W.subscribedOnce) refresh(); // catch up on anything missed while disconnected
          W.subscribedOnce = true;
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") { S.stale = true; setStatus(); }
      });
  }
  async function refresh() {
    if (!W.ws) return;
    try { await loadAll(); S.stale = pendingCount() > 0 && S.stale; cacheSave(); render(); } catch (e) { S.stale = true; setStatus(); }
    flushOutbox();
  }
  async function startWorkspace(ws) {
    W.ws = ws;
    lsSet("todolist.ws", ws.id); lsSet("todolist.wsobj", JSON.stringify({ ...ws, user: W.user && W.user.id }));
    try { W.outbox = JSON.parse(lsGet(outKey()) || "{}") || {}; } catch (e) { W.outbox = {}; }
    try {
      const c = JSON.parse(lsGet(cacheKey()) || "null");
      if (c) { ["tasks", "routines", "days", "events", "memos", "folders", "profiles"].forEach(k => { if (c[k]) S[k] = c[k]; }); if (c.cats && c.cats.length) S.cats = c.cats; }
    } catch (e) {}
    api = sbApi(); S.mode = "cloud"; Object.keys(S.loaded).forEach(k => { S.loaded[k] = true; });
    showGate(null); $("wsbar").hidden = false; $("ws-name").textContent = ws.name || "TO DO LIST";
    render();
    try { await loadAll(); S.stale = false; ensureProfile(); } catch (e) { S.stale = true; }
    tryMigrate(); cacheSave(); render(); subscribe(); flushOutbox(); aiStart();
  }

