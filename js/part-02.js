// TO DO LIST app code, part 2 of 10. Not a standalone file: js/load.js joins all parts in order.
  // ---------- login / planner gate ----------
  function showGate(step, msg) {
    $("gate").hidden = !step;
    ["setup", "login", "ws"].forEach(s => { $("gate-" + s).hidden = s !== step; });
    $("gate-err").textContent = step === "login" ? (msg || "") : "";
    $("ws-err").textContent = step === "ws" ? (msg || "") : "";
    if (step === "login") setTimeout(() => $("auth-email").focus(), 0);
  }
  const AUTH_MSG = m => {
    const s = String(m || "");
    if (/invalid login credentials/i.test(s)) return "이메일 또는 비밀번호가 맞지 않습니다.";
    if (/email not confirmed/i.test(s)) return "이메일 인증이 아직 안 됐습니다. 받은 메일의 링크를 누른 뒤 다시 로그인하세요.";
    if (/already registered|already exists/i.test(s)) return "이미 가입된 이메일입니다. 로그인하세요.";
    if (/password should be at least|weak/i.test(s)) return "비밀번호는 6자 이상이어야 합니다.";
    if (/rate limit|too many/i.test(s)) return "요청이 너무 많습니다. 잠시 뒤 다시 시도하세요.";
    if (/fetch|network/i.test(s)) return "서버에 연결하지 못했습니다. 인터넷 연결을 확인하세요.";
    return s || "알 수 없는 오류가 났습니다.";
  };
  async function afterLogin(user) {
    W.user = user;
    $("gate-busy").hidden = false;
    const { data, error } = await sb.from("members").select("workspace_id, workspaces(id,name,invite_code,created_by)").eq("user_id", user.id);
    $("gate-busy").hidden = true;
    if (error) {
      // offline start: reopen the last planner from this device's copy
      try { const c = JSON.parse(lsGet("todolist.wsobj") || "null"); if (c && c.user === user.id) { delete c.user; return startWorkspace(c); } } catch (e) {}
      return showGate("login", "플래너를 불러오지 못했습니다. " + AUTH_MSG(error.message));
    }
    const list = (data || []).map(r => r.workspaces).filter(Boolean);
    if (!list.length) return showGate("ws");
    const want = lsGet("todolist.ws");
    startWorkspace(list.find(w => w.id === want) || list[0]);
  }
  async function boot() {
    render();
    if (!SB_READY) return showGate("setup");
    sb.auth.onAuthStateChange(ev => { if (ev === "SIGNED_OUT") location.reload(); });
    const { data } = await sb.auth.getSession();
    const session = data && data.session;
    if (!session) return showGate("login");
    afterLogin(session.user);
  }

  $("gate-login").addEventListener("submit", async e => {
    e.preventDefault();
    const email = $("auth-email").value.trim(), password = $("auth-pass").value;
    if (!email || !password) return showGate("login", "이메일과 비밀번호를 입력하세요.");
    const mode = e.submitter && e.submitter.dataset.mode === "signup" ? "signup" : "login";
    $("gate-err").textContent = mode === "signup" ? "가입 중…" : "로그인 중…";
    if (mode === "signup") {
      const { data, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: location.origin } });
      if (error) return showGate("login", AUTH_MSG(error.message));
      if (data.session) return afterLogin(data.user);
      return showGate("login", "인증 메일을 보냈습니다. 메일의 링크를 누른 뒤 여기서 로그인하세요.");
    }
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error) return showGate("login", AUTH_MSG(error.message));
    afterLogin(data.user);
  });
  $("ws-create").addEventListener("submit", async e => {
    e.preventDefault();
    const name = $("ws-name-new").value.trim() || "TO DO LIST";
    const { data, error } = await sb.rpc("create_workspace", { p_name: name });
    if (error) return showGate("ws", "만들지 못했습니다. " + AUTH_MSG(error.message));
    startWorkspace(Array.isArray(data) ? data[0] : data);
  });
  $("ws-join").addEventListener("submit", async e => {
    e.preventDefault();
    const code = $("ws-code").value.trim().toUpperCase().replace(/\s+/g, "");
    if (!code) return showGate("ws", "초대 코드를 입력하세요.");
    const { data, error } = await sb.rpc("join_workspace", { p_code: code });
    if (error) {
      const m = /invalid_code/.test(error.message) ? "없는 코드입니다. 대소문자 상관없이 8자리를 다시 확인하세요."
        : /workspace_full/.test(error.message) ? "이 플래너는 인원이 가득 찼습니다." : AUTH_MSG(error.message);
      return showGate("ws", m);
    }
    startWorkspace(Array.isArray(data) ? data[0] : data);
  });
  $("gate-local").addEventListener("click", () => { showGate(null); goLocal(); });
  $("gate-local2").addEventListener("click", () => { showGate(null); goLocal(); });
  $("gate-logout2").addEventListener("click", () => sb && sb.auth.signOut());
  $("btn-logout").addEventListener("click", async () => {
    if (pendingCount() && !$("btn-logout").dataset.confirm) {
      $("btn-logout").dataset.confirm = "1"; $("btn-logout").textContent = "아직 안 보낸 변경이 있습니다. 그래도 로그아웃";
      setTimeout(() => { delete $("btn-logout").dataset.confirm; $("btn-logout").textContent = "로그아웃"; }, 4000);
      return;
    }
    await sb.auth.signOut();
  });

  // ---------- share panel ----------
  async function openShare() {
    const p = $("sharepanel"); p.hidden = !p.hidden; if (p.hidden || !W.ws) return;
    $("invite-code").textContent = W.ws.invite_code || "…";
    $("members-line").textContent = "";
    const [{ data: ws }, { count }] = await Promise.all([
      sb.from("workspaces").select("id,name,invite_code,created_by").eq("id", W.ws.id).single(),
      sb.from("members").select("user_id", { count: "exact", head: true }).eq("workspace_id", W.ws.id),
    ]);
    if (ws) { W.ws = { ...W.ws, ...ws }; $("invite-code").textContent = ws.invite_code; lsSet("todolist.wsobj", JSON.stringify({ ...W.ws, user: W.user.id })); }
    $("my-name").value = (S.profiles[meId()] && S.profiles[meId()].name) || "";
    if (typeof count === "number") $("members-line").textContent = `지금 ${count}명이 이 플래너를 함께 쓰고 있습니다.`;
    $("rotate-code").hidden = !(ws && W.user && ws.created_by === W.user.id);
  }
  $("btn-share").addEventListener("click", openShare);
  $("save-name").addEventListener("click", () => {
    const name = $("my-name").value.trim().slice(0, 20); if (!name || !W.ws) return;
    S.profiles = { ...S.profiles, [meId()]: { name } }; api.setProfile(meId(), { name });
    toast("이름을 저장했습니다"); render();
  });
  $("my-name").addEventListener("keydown", e => { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); $("save-name").click(); } });
  $("share-close").addEventListener("click", () => { $("sharepanel").hidden = true; });
  $("copy-code").addEventListener("click", () => {
    const code = $("invite-code").textContent;
    const done = () => toast("초대 코드를 복사했습니다");
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(code).then(done, () => selectCode());
    else selectCode();
  });
  function selectCode() { const r = document.createRange(); r.selectNodeContents($("invite-code")); const s = getSelection(); s.removeAllRanges(); s.addRange(r); toast("코드를 선택했습니다. 복사해서 보내세요"); }
  $("rotate-code").addEventListener("click", async () => {
    const b = $("rotate-code");
    if (!b.dataset.confirm) { b.dataset.confirm = "1"; b.textContent = "정말 바꿀까요? 이전 코드는 더 이상 안 됩니다"; setTimeout(() => { delete b.dataset.confirm; b.textContent = "코드 새로 만들기"; }, 4000); return; }
    delete b.dataset.confirm; b.textContent = "코드 새로 만들기";
    const { data, error } = await sb.rpc("rotate_invite", { p_ws: W.ws.id });
    if (error) return toast("코드를 바꾸지 못했습니다");
    const code = Array.isArray(data) ? data[0] : data;
    W.ws.invite_code = typeof code === "string" ? code : (code && code.invite_code) || W.ws.invite_code;
    $("invite-code").textContent = W.ws.invite_code; toast("새 초대 코드를 만들었습니다");
  });

  window.addEventListener("online", () => { if (W.ws) refresh(); });
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && W.ws) refresh(); });

  const allLoaded = () => Object.values(S.loaded).every(Boolean);
  function goLocal() { S.mode = "local"; localLoad(); api = localApi; tryMigrate(); render(); }
  function ready() { if (!api) { toast("아직 불러오는 중입니다."); return false; } return true; }

  // ---------- derived ----------
  // ---------- people: 나 / 함께 / 상대 ----------
  // events and tasks carry data.owner = a user id or "shared"; items without owner are treated as shared
  const SHARED = "shared";
  S.profiles = {};
  S.lanePick = { ev: "me", task: "me" };
  const meId = () => (W.user && W.user.id) || "local";
  const ownerOf = it => (it && it.owner) || SHARED;
  const laneOf = it => { const o = ownerOf(it); return o === SHARED ? "shared" : o === meId() ? "me" : "other:" + o; };
  const canEdit = it => { const o = ownerOf(it); return o === SHARED || o === meId(); };
  const personName = u => u === meId() ? "나" : (S.profiles[u] && S.profiles[u].name) || "상대";
  function otherIds() {
    const s = new Set(Object.keys(S.profiles).filter(u => u !== meId()));
    for (const it of Object.values(S.events).concat(Object.values(S.tasks))) {
      const o = ownerOf(it); if (o !== SHARED && o !== meId()) s.add(o);
    }
    return [...s];
  }
  function lanes() {
    const L = [{ key: "me", label: "나", cls: "me" }, { key: "shared", label: "함께", cls: "shared" }];
    otherIds().forEach((u, i) => L.push({ key: "other:" + u, label: personName(u), cls: i ? "other2" : "other" }));
    return L;
  }
  const laneCls = key => (lanes().find(l => l.key === key) || { cls: "shared" }).cls;
  const laneLabel = key => (lanes().find(l => l.key === key) || { label: "함께" }).label;
  const ownerForPick = pick => pick === "shared" ? SHARED : meId();
  function viewOnly(it) { toast(`${laneLabel(laneOf(it))}의 항목은 볼 수만 있습니다`); }
  function legendHTML() {
    return `<div class="legend">${lanes().map(l => `<span class="lg lane-${l.cls}"><i></i>${esc(l.label)}</span>`).join("")}</div>`;
  }
  function ownerPickHTML(form) {
    if (!W.ws) return "";
    const cur = S.lanePick[form];
    return [["me", "나"], ["shared", "함께"]].map(([k, label]) =>
      `<button type="button" class="opick lane-${k}" data-act="pickOwner" data-form="${form}" data-o="${k}" aria-pressed="${cur === k}"><i></i>${label}</button>`).join("");
  }

  function routinesFor(d) {
    return Object.entries(S.routines)
      .filter(([, r]) => r.from <= d && (!r.until || d < r.until))
      .sort((a, b) => (a[1].order || 0) - (b[1].order || 0));
  }
  function tasksFor(d) {
    return Object.entries(S.tasks).filter(([, t]) => t.date === d).sort((a, b) => {
      const x = a[1], y = b[1];
      if (!!x.done !== !!y.done) return x.done ? 1 : -1;
      const xt = x.time || "99:99", yt = y.time || "99:99";
      if (xt !== yt) return xt < yt ? -1 : 1;
      return (x.createdAt || 0) - (y.createdAt || 0);
    });
  }
  function eventsFor(d) {
    return Object.entries(S.events).filter(([, e]) => e.date === d).sort((a, b) => {
      const xt = a[1].time || "", yt = b[1].time || "";
      if (xt !== yt) return xt < yt ? -1 : 1;
      return (a[1].createdAt || 0) - (b[1].createdAt || 0);
    });
  }
  const dayRoutineMap = d => (S.days[d] && S.days[d].routine) || {};
  function dayStat(d, withRoutines = true) {
    const rs = withRoutines ? routinesFor(d) : [];
    const rm = dayRoutineMap(d);
    const rDone = rs.filter(([id]) => rm[id]).length;
    const ts = tasksFor(d).filter(([, t]) => canEdit(t)); const tDone = ts.filter(([, t]) => t.done).length;
    return { rs, ts, rDone, tDone, total: rs.length + ts.length, done: rDone + tDone };
  }
  function streak(rid, r) {
    const t = today(); let d = t, n = 0;
    if (!dayRoutineMap(t)[rid]) d = addDays(t, -1);
    while (d >= r.from && (!r.until || d < r.until) && dayRoutineMap(d)[rid]) { n++; d = addDays(d, -1); }
    return n;
  }
  function bestStreak(rid, r) {
    let best = 0, cur = 0; let d = r.from; const end = r.until ? addDays(r.until, -1) : today();
    let guard = 0;
    while (d <= end && guard++ < 2000) { if (dayRoutineMap(d)[rid]) { cur++; if (cur > best) best = cur; } else cur = 0; d = addDays(d, 1); }
    return best;
  }
  function rangeStat(from, to) {
    let done = 0, total = 0; let d = from;
    while (d <= to) { const s = dayStat(d); done += s.done; total += s.total; d = addDays(d, 1); }
    return { done, total };
  }
  const pct = (a, b) => b ? Math.round(a / b * 100) : 0;

  // ---------- render ----------
  function render() {
    // editing is tied to the selected day; moving to another day drops the edit
    if (S.editId && (!S.tasks[S.editId] || S.tasks[S.editId].date !== S.sel)) {
      S.editId = null; $("t-title").value = ""; $("t-time").value = "";
    }
    if (S.evEditId && (!S.events[S.evEditId] || S.events[S.evEditId].date !== S.sel)) resetEvForm();
    document.querySelector(".grid").classList.toggle("wide", S.view === "week");
    setStatus();
    renderLeft();
    renderDay();
    renderForm();
    renderCats();
    renderNotesTabs();
    gWatch(); renderG();
  }

