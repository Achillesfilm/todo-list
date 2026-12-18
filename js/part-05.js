// TO DO LIST app code, part 5 of 10. Not a standalone file: js/load.js joins all parts in order.
  // ---------- events ----------
  function resetEvForm() {
    S.evEditId = null; $("e-title").value = ""; $("e-time").value = ""; $("e-end").value = "";
    $("e-submit").textContent = "추가"; $("e-cancel").hidden = true; $("evform").classList.remove("editing");
  }
  const plus1h = t => { const [h, m] = t.split(":").map(Number); return `${pad((h + 1) % 24)}:${pad(m)}`; };
  function setEv(id, body) { S.events = { ...S.events, [id]: body }; api.setEvent(id, body); }
  function submitEvent() {
    if (!ready()) return;
    const title = $("e-title").value.trim();
    if (!title) { $("e-title").focus(); return; }
    const time = $("e-time").value || "";
    const end = time ? ($("e-end").value || plus1h(time)) : "";
    let id;
    if (S.evEditId) {
      id = S.evEditId; setEv(id, { ...S.events[id], title, time, end, owner: ownerForPick(S.lanePick.ev) }); toast("일정을 수정했습니다");
    } else {
      id = uid(); setEv(id, { date: S.sel, time, end, title, owner: ownerForPick(S.lanePick.ev), createdAt: Date.now() });
    }
    resetEvForm(); render();
    if (gReady()) gPush(id);
  }
  function editEvent(id) {
    const e = S.events[id]; if (!e) return;
    if (!canEdit(e)) return viewOnly(e);
    S.lanePick.ev = laneOf(e) === "shared" ? "shared" : "me";
    S.evEditId = id; $("e-title").value = e.title; $("e-time").value = e.time || ""; $("e-end").value = e.end || "";
    $("e-submit").textContent = "저장"; $("e-cancel").hidden = false; $("evform").classList.add("editing");
    render(); $("e-title").focus();
  }
  function delEvent(id) {
    if (!ready()) return;
    if (S.events[id] && !canEdit(S.events[id])) return viewOnly(S.events[id]);
    if (S.confirm !== "e:" + id) { S.confirm = "e:" + id; render(); return; }
    S.confirm = null;
    removeEvent(id);
    render();
  }
  function removeEvent(id) {
    const ev = S.events[id]; if (!ev) return;
    const n = { ...S.events }; delete n[id]; S.events = n; api.delEvent(id);
    if (S.evEditId === id) resetEvForm();
    if (ev && ev.gid && G.mcp) {
      G.mcp.callTool(GC, "delete_event", { eventId: ev.gid, notificationLevel: "NONE" })
        .then(() => gInvalidate())
        .catch(e => { if (!(e && e.code === "tool_error" && /not ?found|410|404/i.test(e.message || ""))) toast("구글 캘린더에서는 지우지 못했습니다. 구글에서 직접 지워 주세요."); });
    }
    render();
  }

  // ---------- Google Calendar sync (primary calendar) ----------
  const GC = "Google Calendar";
  const G = { mcp: null, state: "off", msg: "", byDate: {}, fetchedAt: 0, complete: false, unwatch: null, rangeKey: "", input: null,
    pending: new Set(), queued: new Set(), failed: new Set(), bootSynced: false };
  const gReady = () => !!G.mcp && G.state === "ready";
  const gInvalidate = () => { try { G.mcp.invalidate(GC, "list_events").catch(() => {}); } catch (e) {} };
  function gRange() {
    const anchor = S.view === "month" ? S.month : S.sel.slice(0, 7);
    const from = mondayOf(anchor + "-01"); return { from, to: addDays(from, 42) };
  }
  async function initG() {
    const c = window.claude; if (!c || typeof c.use !== "function") return;
    let m = null; try { m = await c.use("mcp"); } catch (e) {}
    if (!m) { G.state = "off"; renderG(); return; }
    G.mcp = m; G.state = "loading"; gWatch(); renderG();
    // one up-front consent dialog instead of a hidden button; refetch once allowed
    try {
      const perm = await c.use("permissions");
      if (perm) {
        const st = await perm.request(["mcp:" + GC]).catch(() => ({}));
        if (st["mcp:" + GC] === "granted") gInvalidate();
      }
    } catch (e) {}
  }
  // send every page event that is not on Google yet (twins are linked first, so no duplicates)
  function gQueue(ids) {
    const todo = ids.filter(id => !G.pending.has(id) && !G.queued.has(id) && !G.failed.has(id));
    todo.forEach(id => G.queued.add(id));
    return todo.reduce((p, id) => p.then(() => gPush(id, true)), Promise.resolve());
  }
  function gAutoPush(r) {
    if (!gReady() || S.mode === "loading" || (S.mode === "cloud" && !S.loaded.events)) return;
    gQueue(Object.entries(S.events).filter(([, e]) => !e.gid && e.date >= r.from && e.date < r.to).map(([id]) => id));
    if (!G.bootSynced) { G.bootSynced = true; gSyncOutside(r); }
  }
  async function gSyncOutside(r) {
    const outside = Object.entries(S.events).filter(([, e]) => !e.gid && (e.date < r.from || e.date >= r.to));
    if (!outside.length) return;
    const dates = outside.map(([, e]) => e.date).sort();
    const found = {}; let token = null, pages = 0;
    try {
      do {
        const input = { startTime: dates[0] + "T00:00:00", endTime: addDays(dates[dates.length - 1], 1) + "T00:00:00", pageSize: 250, orderBy: "startTime" };
        if (token) input.pageToken = token;
        const res = await G.mcp.callTool(GC, "list_events", input);
        const p = (res && res.payload) || {};
        (p.events || p.items || []).forEach(e => {
          const s = (e && e.start) || {}; const d = s.date || (s.dateTime || "").slice(0, 10);
          if (e && e.id && d) (found[d] = found[d] || []).push({ id: e.id, title: e.summary || "", time: s.dateTime ? s.dateTime.slice(11, 16) : "" });
        });
        token = p.nextPageToken || null;
      } while (token && ++pages < 5);
    } catch (e) { return; }
    if (token) return; // too many to check safely; leave for the month views
    const linked = new Set(Object.values(S.events).map(e => e.gid).filter(Boolean));
    const send = [];
    for (const [id, ev] of outside) {
      const cur = S.events[id]; if (!cur || cur.gid) continue;
      const twin = (found[cur.date] || []).filter(g => !linked.has(g.id) && g.title === cur.title && g.time === (cur.time || ""));
      if (twin.length === 1) { linked.add(twin[0].id); setEv(id, { ...cur, gid: twin[0].id, syncedAt: Date.now() }); }
      else if (!twin.length) send.push(id);
    }
    render(); gQueue(send);
  }
  function gWatch() {
    if (!G.mcp) return;
    const r = gRange(); if (r.from === G.rangeKey) return;
    G.rangeKey = r.from; if (G.unwatch) G.unwatch();
    const input = { startTime: r.from + "T00:00:00", endTime: r.to + "T00:00:00", pageSize: 250, orderBy: "startTime" };
    G.input = input;
    G.unwatch = G.mcp.watchTool(GC, "list_events", input, ev => {
      if (G.input !== input) return;
      if (ev.type === "data") onGList(ev.result, r); else onGError(ev.error);
    }, { refetchInterval: 300000, cache: { staleTime: 60000, gcTime: 600000 } });
  }
  function onGList(result, r) {
    const p = (result && result.payload) || {};
    const list = Array.isArray(p.events) ? p.events : Array.isArray(p.items) ? p.items : [];
    const by = {};
    const push = (d, o) => { (by[d] = by[d] || []).push(o); };
    for (const e of list) {
      if (!e || !e.id || e.status === "cancelled") continue;
      const s = e.start || {}, en = e.end || {}; const title = e.summary || "(제목 없음)";
      if (s.date) {
        let d = s.date; const stop = en.date || addDays(d, 1); let n = 0;
        while (d < stop && n++ < 62) { push(d, { id: e.id, date: s.date, title, time: "", end: "", link: e.htmlLink || "" }); d = addDays(d, 1); }
      } else if (s.dateTime) {
        push(s.dateTime.slice(0, 10), { id: e.id, date: s.dateTime.slice(0, 10), title, time: s.dateTime.slice(11, 16), end: (en.dateTime || "").slice(11, 16), link: e.htmlLink || "" });
      }
    }
    G.byDate = by; G.complete = !p.nextPageToken;
    G.fetchedAt = (result.cache && result.cache.storedAt) || Date.now();
    G.state = "ready"; G.msg = "";
    gReconcile(r); render(); gAutoPush(r);
  }
  function gFind(gid) { for (const k in G.byDate) { const g = G.byDate[k].find(x => x.id === gid); if (g) return g; } return null; }
  // Google is the newer side for linked events changed there; unlinked twins get linked; vanished ones stay local
  function gReconcile(r) {
    if (S.mode === "loading" || (S.mode === "cloud" && !S.loaded.events) || G.state !== "ready") return;
    const linked = new Set(Object.values(S.events).map(e => e.gid).filter(Boolean));
    let gone = 0;
    for (const [id, ev] of Object.entries(S.events)) {
      if (ev.date < r.from || ev.date >= r.to || G.pending.has(id)) continue;
      if (ev.gid) {
        if ((ev.syncedAt || 0) >= G.fetchedAt) continue;
        const g = gFind(ev.gid);
        if (!g) { if (G.complete) { const b = { ...ev }; delete b.gid; delete b.syncedAt; setEv(id, b); gone++; } continue; }
        if (g.title !== ev.title || g.time !== (ev.time || "") || g.date !== ev.date || (g.end || "") !== (ev.end || ""))
          setEv(id, { ...ev, title: g.title, time: g.time, end: g.end, date: g.date, syncedAt: G.fetchedAt });
      } else {
        const twins = (G.byDate[ev.date] || []).filter(g => !linked.has(g.id) && g.title === ev.title && g.time === (ev.time || ""));
        if (twins.length === 1) { linked.add(twins[0].id); setEv(id, { ...ev, gid: twins[0].id, syncedAt: G.fetchedAt }); }
      }
    }
    if (gone) toast(`구글에서 지워진 일정 ${gone}건은 페이지에만 남겨 두었습니다`);
  }
  function onGError(err) {
    const c = err && err.code;
    const M = {
      needs_reauth: "구글 캘린더 재연결 필요 · claude.ai 설정 → 커넥터",
      server_not_connected: "구글 캘린더 미연결 · claude.ai 설정 → 커넥터에서 추가",
      selection_required: "구글 캘린더 계정 선택 필요",
      not_in_manifest: "이 페이지의 구글 캘린더 접근이 꺼져 있음",
      blocked_by_policy: "조직 정책으로 구글 캘린더 차단됨",
      approval_required: "구글 캘린더 접근을 허용해 주세요",
    };
    if (c in M || ["not_granted", "capability_disabled", "capability_removed"].includes(c)) {
      G.byDate = {}; G.state = c === "approval_required" ? "approve" : "blocked";
      G.msg = M[c] || "이 화면에서는 구글 캘린더를 쓸 수 없음";
    } else if (G.state !== "ready") { G.state = "error"; G.msg = "구글 캘린더 응답 없음 · 잠시 후 다시 불러옵니다"; }
    render();
  }
  function gPayload(ev) {
    if (!ev.time) return { summary: ev.title, allDay: true, startTime: ev.date + "T00:00:00", endTime: addDays(ev.date, 1) + "T00:00:00" };
    const end = ev.end || plus1h(ev.time);
    const endDate = end <= ev.time ? addDays(ev.date, 1) : ev.date;
    return { summary: ev.title, startTime: `${ev.date}T${ev.time}:00`, endTime: `${endDate}T${end}:00` };
  }
  const pickId = p => (p && (p.id || (p.event && p.event.id) || p.eventId)) || null;
  async function gPush(id, auto) {
    G.queued.delete(id);
    const ev = S.events[id]; if (!ev || !G.mcp || G.pending.has(id)) return;
    if (auto && (ev.gid || !gReady())) return;
    if (!auto) G.failed.delete(id);
    G.pending.add(id); render();
    try {
      if (ev.gid) {
        await G.mcp.callTool(GC, "update_event", { eventId: ev.gid, ...gPayload(ev), allDay: !ev.time, notificationLevel: "NONE" });
        if (S.events[id]) setEv(id, { ...S.events[id], syncedAt: Date.now() });
      } else {
        const res = await G.mcp.callTool(GC, "create_event", { ...gPayload(ev), notificationLevel: "NONE" });
        const g = pickId(res && res.payload);
        if (g && S.events[id]) setEv(id, { ...S.events[id], gid: g, syncedAt: Date.now() });
      }
      gInvalidate();
    } catch (e) {
      const c = e && e.code;
      G.failed.add(id); // no unattended retry this load; the row keeps a manual button
      if (["needs_reauth", "server_not_connected", "selection_required", "not_in_manifest", "blocked_by_policy", "approval_required"].includes(c)) onGError(e);
      else if (c === "server_unavailable" || c === "upstream_error") { toast("구글 캘린더 응답이 불확실합니다. 잠시 뒤 목록을 확인해 주세요."); gInvalidate(); }
      else toast("구글 캘린더로 보내지 못했습니다");
    } finally { G.pending.delete(id); render(); }
  }
  function googleFor(d) {
    const linked = new Set(Object.values(S.events).map(e => e.gid).filter(Boolean));
    return (G.byDate[d] || []).filter(g => !linked.has(g.id));
  }
  // own + google events for a day, time-ordered (all-day first)
  function allEventsFor(d) {
    const own = eventsFor(d).map(([id, e]) => ({ own: true, id, ...e }));
    const gs = googleFor(d).map(g => ({ own: false, ...g, gid: g.id }));
    return own.concat(gs).sort((a, b) => (a.time || "") < (b.time || "") ? -1 : (a.time || "") > (b.time || "") ? 1 : 0);
  }
  function timeLabel(e) {
    if (!e.time) return "종일";
    if (!e.end) return esc(e.time);
    return `${esc(e.time)}–${esc(e.end)}${e.end <= e.time ? "<sup>+1</sup>" : ""}`;
  }
  function renderG() {
    const el = $("gstatus");
    el.hidden = G.state === "off"; el.dataset.s = G.state;
    $("gstatus-text").textContent = G.state === "loading" ? "구글 캘린더 불러오는 중…" : G.state === "ready" ? "구글 캘린더 연동" : G.msg;
    $("g-approve").hidden = G.state !== "approve";
    $("g-refresh").hidden = G.state !== "ready" && G.state !== "error";
  }
  $("g-approve").addEventListener("click", () => {
    if (!G.mcp || !G.input) return;
    const input = G.input; const r = gRange();
    G.mcp.callTool(GC, "list_events", input).then(res => { if (G.input === input) onGList(res, r); gInvalidate(); }).catch(onGError);
  });
  $("g-refresh").addEventListener("click", () => { if (G.mcp) gInvalidate(); });

  function toggleRoutine(id, day) {
    if (!ready()) return;
    const d = day || S.sel; const cur = S.days[d] || {};
    const r = { ...(cur.routine || {}) };
    if (r[id]) delete r[id]; else r[id] = true;
    S.days = { ...S.days, [d]: { routine: r, memo: cur.memo || "" } };
    api.setDay(d, S.days[d]); render();
  }
  function addRoutine(title) {
    if (!ready()) return;
    const id = uid(); const order = Object.keys(S.routines).length;
    const r = { title, from: S.sel < today() ? S.sel : today(), order, createdAt: Date.now() };
    S.routines = { ...S.routines, [id]: r }; api.setRoutine(id, r); render();
  }
  function delRoutine(id) {
    if (!ready()) return;
    if (S.confirm !== "r:" + id) { S.confirm = "r:" + id; render(); return; }
    S.confirm = null;
    // keep history: the routine stops appearing from today on
    const r = { ...S.routines[id], until: today() };
    S.routines = { ...S.routines, [id]: r }; api.setRoutine(id, r); render();
  }
  function toggleTask(id) {
    if (!ready()) return;
    if (S.tasks[id] && !canEdit(S.tasks[id])) return viewOnly(S.tasks[id]);
    const t = { ...S.tasks[id], done: !S.tasks[id].done, doneAt: S.tasks[id].done ? null : Date.now() };
    S.tasks = { ...S.tasks, [id]: t }; api.setTask(id, t); render();
  }
  function delTask(id) {
    if (!ready()) return;
    if (S.tasks[id] && !canEdit(S.tasks[id])) return viewOnly(S.tasks[id]);
    if (S.confirm !== "t:" + id) { S.confirm = "t:" + id; render(); return; }
    S.confirm = null;
    const n = { ...S.tasks }; delete n[id]; S.tasks = n; api.delTask(id);
    if (S.editId === id) cancelEdit();
    render();
  }
  function editTask(id) {
    const t = S.tasks[id]; if (!t) return;
    if (!canEdit(t)) return viewOnly(t);
    S.lanePick.task = laneOf(t) === "shared" ? "shared" : "me";
    S.editId = id;
    $("t-title").value = t.title; $("t-time").value = t.time || "";
    $("t-cat").value = catOf(t.cat) ? catName(t.cat) : "";
    renderForm(); $("t-title").focus();
  }
  function cancelEdit() {
    S.editId = null; $("t-title").value = ""; $("t-time").value = ""; renderForm();
  }
  // category text -> id; a new name creates a new category
  function resolveCat(name) {
    const v = name.trim(); if (!v) return "";
    const hit = S.cats.find(c => c.name.trim().toLowerCase() === v.toLowerCase());
    if (hit) return hit.id;
    const used = S.cats.map(c => c.color);
    const color = [1, 2, 3, 4, 5, 6].find(n => !used.includes(n)) || (S.cats.length % 6) + 1;
    const c = { id: uid(), name: v, color };
    S.cats = S.cats.concat(c); saveCats();
    toast(`새 카테고리 '${v}' 추가`);
    return c.id;
  }
  function submitTask() {
    if (!ready()) return;
    const title = $("t-title").value.trim();
    if (!title) { $("t-title").focus(); return; }
    const cat = resolveCat($("t-cat").value);
    const body = { title, time: $("t-time").value || "", cat, owner: ownerForPick(S.lanePick.task) };
    if (S.editId) {
      const id = S.editId; const t = { ...S.tasks[id], ...body };
      S.tasks = { ...S.tasks, [id]: t }; api.setTask(id, t);
      toast("수정했습니다"); cancelEdit();
    } else {
      const id = uid(); const t = { ...body, date: S.sel, done: false, createdAt: Date.now() };
      S.tasks = { ...S.tasks, [id]: t }; api.setTask(id, t);
      $("t-title").value = ""; $("t-time").value = "";
    }
    render(); $("t-title").focus();
  }
  function saveCats() { api.setCats(S.cats.map(c => ({ id: c.id, name: c.name, color: c.color }))); }

