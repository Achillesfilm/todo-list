// TO DO LIST app code, part 8 of 10. Not a standalone file: js/load.js joins all parts in order.
  // AI tools. They run in this browser with the user's own login, so the same
  // permission rules as the buttons apply: other people's events and tasks are view-only.
  // Deletes, and changes to 2+ events/tasks, wait for the user's 적용 in the chat.
  const pickOwner = v => v === "shared" ? SHARED : meId();
  const blocked = it => `${laneLabel(laneOf(it))}의 항목이라 바꿀 수 없음`;
  function makeTools(reply) {
    const acts = reply.acts;
    return [
      {
        name: "get_days",
        execute(i) {
          const from = normDate(i.from); let to = normDate(i.to); if (to < from) throw new Error("to가 from보다 이릅니다");
          if (to > addDays(from, 30)) to = addDays(from, 30);
          const out = []; for (let d = from; d <= to; d = addDays(d, 1)) out.push(dayDigest(d));
          return out.join("\n");
        },
      },
      {
        name: "add_items",
        execute(i) {
          need(); const made = [];
          for (const e of (Array.isArray(i.events) ? i.events : [])) {
            const date = normDate(e.date), time = normTime(e.time), title = String(e.title || "").trim().slice(0, 80);
            if (!title) continue;
            const end = time ? (normTime(e.end) || plus1h(time)) : "";
            const owner = pickOwner(e.owner);
            const id = uid(); setEv(id, { date, time, end, title, owner, createdAt: Date.now() });
            made.push("event:" + id);
            logAct(acts, "+", `일정 ${md(date)} ${time ? time + "–" + end : "종일"} ${title}${owner === SHARED ? " (함께)" : ""}`, () => removeEvent(id));
          }
          for (const t of (Array.isArray(i.tasks) ? i.tasks : [])) {
            const date = normDate(t.date), time = normTime(t.time), title = String(t.title || "").trim().slice(0, 120);
            if (!title) continue;
            const cat = resolveCat(String(t.category || ""));
            const owner = pickOwner(t.owner);
            const id = uid(); const body = { title, date, time, cat, owner, done: false, createdAt: Date.now() };
            S.tasks = { ...S.tasks, [id]: body }; api.setTask(id, body);
            made.push("task:" + id);
            logAct(acts, "+", `할일 ${md(date)} ${title}${cat ? " #" + catName(cat) : ""}${owner === SHARED ? " (함께)" : ""}`, () => { const n = { ...S.tasks }; delete n[id]; S.tasks = n; api.delTask(id); });
          }
          for (const r of (Array.isArray(i.routines) ? i.routines : [])) {
            const title = String(r.title || "").trim().slice(0, 60); if (!title) continue;
            const id = uid(); const body = { title, from: today(), order: Object.keys(S.routines).length, createdAt: Date.now() };
            S.routines = { ...S.routines, [id]: body }; api.setRoutine(id, body);
            made.push("routine:" + id);
            logAct(acts, "+", `루틴 ${title}`, () => { const b = { ...S.routines[id], until: today() <= body.from ? addDays(body.from, 0) : today() }; S.routines = { ...S.routines, [id]: b }; api.setRoutine(id, b); });
          }
          render();
          return made.length ? "추가됨: " + made.join(", ") : "추가된 항목 없음";
        },
      },
      {
        name: "update_items",
        async execute(i) {
          need();
          const evs = [], tks = [], rcs = [];
          for (const e of (Array.isArray(i.events) ? i.events : [])) {
            const id = String(e.id || ""); const cur = S.events[id]; if (!cur) throw new Error("없는 일정 id: " + id);
            if (!canEdit(cur)) throw new Error(`일정 "${cur.title}": ${blocked(cur)}`);
            const next = { ...cur };
            if (e.date !== undefined) next.date = normDate(e.date);
            if (e.time !== undefined) next.time = normTime(e.time);
            if (e.end !== undefined) next.end = normTime(e.end);
            if (e.title !== undefined && String(e.title).trim()) next.title = String(e.title).trim().slice(0, 80);
            if (e.owner !== undefined) next.owner = pickOwner(e.owner);
            if (!next.time) next.end = ""; else if (!next.end) next.end = plus1h(next.time);
            evs.push({ id, cur, next, text: `일정 ${md(next.date)} ${next.time || "종일"} ${next.title}${next.owner === SHARED ? " (함께)" : ""}` });
          }
          for (const t of (Array.isArray(i.tasks) ? i.tasks : [])) {
            const id = String(t.id || ""); const cur = S.tasks[id]; if (!cur) throw new Error("없는 할일 id: " + id);
            if (!canEdit(cur)) throw new Error(`할일 "${cur.title}": ${blocked(cur)}`);
            const next = { ...cur };
            if (t.date !== undefined) next.date = normDate(t.date);
            if (t.time !== undefined) next.time = normTime(t.time);
            if (t.title !== undefined && String(t.title).trim()) next.title = String(t.title).trim().slice(0, 120);
            if (t.category !== undefined) next.cat = resolveCat(String(t.category || ""));
            if (t.owner !== undefined) next.owner = pickOwner(t.owner);
            if (t.done !== undefined) { next.done = !!t.done; next.doneAt = next.done ? Date.now() : null; }
            const what = t.done === true ? "완료" : t.done === false ? "미완료로" : next.date !== cur.date ? `${md(next.date)}로 이동` : "수정";
            tks.push({ id, cur, next, done: t.done, text: `할일 ${what} · ${next.title}` });
          }
          for (const r of (Array.isArray(i.routine_checks) ? i.routine_checks : [])) {
            const id = String(r.id || ""); const rt = S.routines[id]; if (!rt) throw new Error("없는 루틴 id: " + id);
            rcs.push({ id, rt, d: normDate(r.date), done: !!r.done });
          }
          if (evs.length + tks.length >= 2 && !(await aiConfirm(reply, "이렇게 바꿀까요?", evs.concat(tks).map(x => x.text)))) return "사용자가 취소함. 아무것도 바꾸지 않았음";
          const done = [];
          for (const { id, cur, next, text } of evs) {
            setEv(id, next); done.push(id);
            logAct(acts, "~", text, () => { if (S.events[id]) setEv(id, { ...cur }); });
          }
          for (const { id, cur, next, done: dn, text } of tks) {
            S.tasks = { ...S.tasks, [id]: next }; api.setTask(id, next); done.push(id);
            logAct(acts, dn === true ? "✓" : "~", text, () => { if (S.tasks[id]) { S.tasks = { ...S.tasks, [id]: cur }; api.setTask(id, cur); } });
          }
          for (const { id, rt, d, done: dn } of rcs) {
            const day = S.days[d] || {}; const map = { ...(day.routine || {}) };
            const prev = !!map[id]; if (dn) map[id] = true; else delete map[id];
            S.days = { ...S.days, [d]: { routine: map, memo: day.memo || "" } }; api.setDay(d, S.days[d]); done.push(id);
            logAct(acts, dn ? "✓" : "~", `루틴 ${md(d)} ${rt.title} ${dn ? "완료" : "해제"}`, () => { const dd = S.days[d] || {}; const m = { ...(dd.routine || {}) }; if (prev) m[id] = true; else delete m[id]; S.days = { ...S.days, [d]: { routine: m, memo: dd.memo || "" } }; api.setDay(d, S.days[d]); });
          }
          render();
          return done.length ? "변경됨: " + done.join(", ") : "변경 없음";
        },
      },
      {
        name: "delete_items",
        async execute(i) {
          need(); const evs = [], tks = [], missing = [];
          for (const raw of (Array.isArray(i.event_ids) ? i.event_ids : [])) {
            const id = String(raw); const cur = S.events[id]; if (!cur) { missing.push(id); continue; }
            if (!canEdit(cur)) throw new Error(`일정 "${cur.title}": ${blocked(cur)}`);
            evs.push({ id, cur });
          }
          for (const raw of (Array.isArray(i.task_ids) ? i.task_ids : [])) {
            const id = String(raw); const cur = S.tasks[id]; if (!cur) { missing.push(id); continue; }
            if (!canEdit(cur)) throw new Error(`할일 "${cur.title}": ${blocked(cur)}`);
            tks.push({ id, cur });
          }
          if (!evs.length && !tks.length) return "삭제할 항목을 찾지 못함";
          const lines = evs.map(({ cur }) => `일정 삭제 · ${md(cur.date)} ${cur.title}`).concat(tks.map(({ cur }) => `할일 삭제 · ${md(cur.date)} ${cur.title}`));
          if (!(await aiConfirm(reply, "이 항목을 지울까요?", lines))) return "사용자가 취소함. 아무것도 지우지 않았음";
          const gone = [];
          evs.forEach(({ id, cur }, k) => {
            if (!S.events[id]) return;
            removeEvent(id); gone.push(id);
            logAct(acts, "−", lines[k], () => { const b = { ...cur }; delete b.gid; delete b.syncedAt; setEv(id, b); });
          });
          tks.forEach(({ id, cur }, k) => {
            if (!S.tasks[id]) return;
            const n = { ...S.tasks }; delete n[id]; S.tasks = n; api.delTask(id); gone.push(id);
            logAct(acts, "−", lines[evs.length + k], () => { S.tasks = { ...S.tasks, [id]: cur }; api.setTask(id, cur); });
          });
          render();
          return (gone.length ? "삭제됨: " + gone.join(", ") : "삭제된 항목 없음") + (missing.length ? " / 없는 id: " + missing.join(", ") : "");
        },
      },
      {
        name: "add_memo",
        execute(i) {
          need(); const d = normDate(i.date);
          const title = String(i.title || "").trim().slice(0, 80), text = String(i.text || "").slice(0, 20000);
          if (!title && !text.trim()) throw new Error("제목과 내용이 모두 비었습니다");
          let folder = ""; const fname = String(i.folder || "").trim().slice(0, 30);
          if (fname) {
            const hit = folderList().find(([, f]) => f.name.toLowerCase() === fname.toLowerCase());
            if (hit) folder = hit[0]; else { folder = uid(); const f = { name: fname, createdAt: Date.now() }; S.folders = { ...S.folders, [folder]: f }; api.setFolder(folder, f); }
          }
          const id = uid(); const now = Date.now();
          setMemo(id, { date: d, title, text, folder, createdAt: now, updatedAt: now });
          logAct(acts, "+", `메모 ${md(d)} · ${title || text.slice(0, 30)}${fname ? " [" + fname + "]" : ""}`, () => { if (S.memoOpen === id) { S.memoOpen = null; $("me-text").dataset.id = ""; } const x = { ...S.memos }; delete x[id]; S.memos = x; api.delMemo(id); });
          render(); return "메모 생성: " + id;
        },
      },
      {
        name: "append_memo",
        execute(i) {
          need(); const id = String(i.memo_id || ""); const cur = S.memos[id]; if (!cur) throw new Error("없는 메모 id: " + id);
          const text = String(i.text || "").trim().slice(0, 4000); if (!text) throw new Error("빈 내용");
          if (S.memoOpen === id) flushMemo();
          const base = S.memos[id]; const body = { ...base, text: base.text ? base.text + "\n" + text : text, updatedAt: Date.now() };
          setMemo(id, body); if (S.memoOpen === id) $("me-text").dataset.id = "";
          logAct(acts, "+", `메모 추가 · ${memoTitle(base)}`, () => { if (S.memos[id]) { setMemo(id, base); if (S.memoOpen === id) $("me-text").dataset.id = ""; } });
          render(); return "덧붙임 완료";
        },
      },
    ];
  }

