// TO DO LIST app code, part 6 of 10. Not a standalone file: js/load.js joins all parts in order.
  // ---------- events ----------
  document.addEventListener("click", e => {
    const b = e.target.closest("[data-act],[data-view]");
    if (!b) { if (S.confirm) { S.confirm = null; render(); } return; }
    if (b.dataset.view) { S.view = b.dataset.view; if (S.view === "month") S.month = S.sel.slice(0, 7); render(); return; }
    const a = b.dataset.act, id = b.dataset.id;
    if (S.confirm && !["delTask", "delRoutine", "catDel", "delEvent", "memoDel", "folderDel"].includes(a)) S.confirm = null;
    switch (a) {
      case "pick": S.sel = b.dataset.d; if (S.view === "month" && S.sel.slice(0, 7) !== S.month) S.month = S.sel.slice(0, 7); render(); break;
      case "prev": case "next": {
        const k = a === "prev" ? -1 : 1;
        if (S.view === "month") { const [y, m] = S.month.split("-").map(Number); const d = new Date(y, m - 1 + k, 1); S.month = ds(d).slice(0, 7); }
        else S.sel = addDays(S.sel, 7 * k);
        render(); break;
      }
      case "dayprev": case "daynext": S.sel = addDays(S.sel, a === "dayprev" ? -1 : 1); S.month = S.sel.slice(0, 7); render(); break;
      case "toggleRoutine": toggleRoutine(id, b.dataset.d); break;
      case "editEvent": editEvent(id); break;
      case "gpush": gPush(id); break;
      case "pickOwner": S.lanePick[b.dataset.form] = b.dataset.o; renderForm(); break;
      case "memoOpen": openMemo(id); break;
      case "memoBack": closeMemo(); render(); break;
      case "memoNew": newMemo(""); break;
      case "memoNewHere": newMemo(S.folders[S.folderSel] ? S.folderSel : ""); break;
      case "memoDel": delMemo(); break;
      case "folderPick": S.folderSel = id; S.folderAdding = false; renderAllMemos(); break;
      case "folderAdd": S.folderAdding = true; renderAllMemos(); $("folder-new").focus(); break;
      case "folderDel": folderDel(); break;
      case "aiSug": aiSend(b.textContent); break;
      case "aiUndo": {
        const fn = AI.undo[id]; if (!fn || !ready()) break;
        delete AI.undo[id];
        try { fn(); toast("되돌렸습니다"); } catch (e) { toast("되돌리지 못했습니다"); }
        aiRender(); render(); break;
      }
      case "aiOk": case "aiNo": aiAnswer(id, a === "aiOk"); break;
      case "delEvent": delEvent(id); break;
      case "delRoutine": delRoutine(id); break;
      case "toggleTask": toggleTask(id); break;
      case "delTask": delTask(id); break;
      case "editTask": editTask(id); break;
      case "pickCat": {
        const inp = $("t-cat"); inp.value = inp.value.trim() === b.dataset.name ? "" : b.dataset.name;
        renderForm(); break;
      }
      case "openCats": toggleCats(); break;
      case "sampleRoutines": ["러닝", "글쓰기 1시간", "독서 30분"].forEach(addRoutine); break;
      case "catColor": { const c = S.cats.find(x => x.id === id); if (c) { c.color = c.color % 6 + 1; saveCats(); render(); } break; }
      case "catDel": {
        if (S.confirm !== "c:" + id) { S.confirm = "c:" + id; render(); break; }
        S.confirm = null;
        const gone = S.cats.find(c => c.id === id);
        if (gone && $("t-cat").value.trim() === gone.name) $("t-cat").value = "";
        S.cats = S.cats.filter(c => c.id !== id); saveCats(); render(); break;
      }
    }
  });
  $("btn-today").addEventListener("click", () => { S.sel = today(); S.month = S.sel.slice(0, 7); render(); });
  function toggleCats(open) {
    const p = $("catpanel"); p.hidden = open === undefined ? !p.hidden : !open;
    renderCats(); renderForm();
    if (!p.hidden) p.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }
  $("cat-close").addEventListener("click", () => toggleCats(false));
  $("catlist").addEventListener("keydown", e => { if (e.key === "Enter" && e.target.matches("[data-cat]")) { e.preventDefault(); e.target.blur(); } });
  $("catlist").addEventListener("change", e => {
    const inp = e.target.closest("[data-cat]"); if (!inp || !ready()) return;
    const c = S.cats.find(x => x.id === inp.dataset.cat); const v = inp.value.trim();
    if (c && v && v !== c.name) { c.name = v; saveCats(); render(); }
  });
  $("catform").addEventListener("submit", e => {
    e.preventDefault(); if (!ready()) return;
    const v = $("cat-new").value.trim(); if (!v) return;
    const used = S.cats.map(c => c.color); const color = [1, 2, 3, 4, 5, 6].find(n => !used.includes(n)) || (S.cats.length % 6) + 1;
    S.cats = S.cats.concat({ id: uid(), name: v, color }); $("cat-new").value = ""; saveCats(); render();
  });
  $("routineform").addEventListener("submit", e => {
    e.preventDefault(); const v = $("routine-new").value.trim(); if (!v) return;
    addRoutine(v); $("routine-new").value = "";
  });
  $("taskform").addEventListener("submit", e => { e.preventDefault(); submitTask(); });
  $("edit-cancel").addEventListener("click", cancelEdit);
  $("evform").addEventListener("submit", e => { e.preventDefault(); submitEvent(); });
  $("e-cancel").addEventListener("click", () => { resetEvForm(); render(); });
  $("t-cat").addEventListener("input", () => {
    const v = $("t-cat").value.trim();
    $("t-chips").querySelectorAll(".chip").forEach(c => c.setAttribute("aria-pressed", String(c.dataset.name === v)));
  });

  // ---------- AI assistant (Gemini via /api/chat, tools run here with the user's own login) ----------
  const AI = { sample: null, tools: false, busy: false, ctl: null, history: [], undo: {}, wait: {} };
  const AI_LS = "todolist.aiHistory";
  const DATE_RE = /^\d{4}-\d{2}-\d{2}$/, TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
  const normTime = v => { const s = String(v || "").trim(); if (!s) return ""; const m = s.match(/^(\d{1,2}):(\d{2})$/); if (!m) throw new Error("시간은 HH:MM 형식: " + s); const t = `${pad(+m[1])}:${m[2]}`; if (!TIME_RE.test(t)) throw new Error("잘못된 시간: " + s); return t; };
  const normDate = v => { const s = String(v || "").trim(); if (!DATE_RE.test(s) || isNaN(pd(s))) throw new Error("날짜는 YYYY-MM-DD 형식: " + s); return s; };
  const md = d => `${pd(d).getMonth() + 1}/${pd(d).getDate()}(${DOW[pd(d).getDay()]})`;
  const need = () => { if (!api) throw new Error("데이터를 아직 불러오는 중입니다"); };

  // owner marker for the AI: (나) / (함께) / (이름, 보기만)
  const whose = it => { const o = ownerOf(it); return o === SHARED ? "(함께)" : o === meId() ? "(나)" : `(${personName(o)}, 보기만)`; };
  function dayDigest(d) {
    const ev = allEventsFor(d).map(e => `  일정${e.own ? "[" + e.id + "]" + whose(e) : "(구글, 수정불가)"} ${e.time ? e.time + (e.end ? "-" + e.end : "") : "종일"} ${e.title}`);
    const tk = tasksFor(d).map(([id, t]) => `  할일[${id}]${whose(t)} ${t.done ? "완료" : "미완"} ${t.time || ""} ${t.title} #${catName(t.cat)}`);
    const rm = dayRoutineMap(d);
    const rt = routinesFor(d).map(([id, r]) => `  루틴[${id}] ${rm[id] ? "완료" : "미완"} ${r.title}`);
    const memo = memosFor(d).map(([id, m]) => `  메모[${id}] "${memoTitle(m)}"${folderName(m.folder) ? " (폴더 " + folderName(m.folder) + ")" : ""}: ${(m.text || "").slice(0, 160).replace(/\n/g, " / ")}`);
    const lines = ev.concat(tk, rt, memo);
    return `${d} ${DOW[pd(d).getDay()]}요일${d === today() ? " (오늘)" : ""}${lines.length ? "\n" + lines.join("\n") : " : 비어 있음"}`;
  }
  function buildContext() {
    const t = today(); const now = new Date();
    const cal = []; for (let i = -7; i <= 21; i++) { const d = addDays(t, i); cal.push(`${d}=${DOW[pd(d).getDay()]}`); }
    const days = []; for (let i = -1; i <= 6; i++) days.push(dayDigest(addDays(t, i)));
    if (S.sel < addDays(t, -1) || S.sel > addDays(t, 6)) days.push(dayDigest(S.sel));
    return [
      `현재: ${t} ${DOW[now.getDay()]}요일 ${hhmm(now.getTime())} (한국 시간). 화면에서 선택된 날짜: ${S.sel}.`,
      `날짜표: ${cal.join(", ")}`,
      `할일 카테고리: ${S.cats.map(c => c.name).join(", ") || "없음"}`,
      `메모 폴더: ${folderList().map(([, f]) => f.name).join(", ") || "없음"}`,
      `요청한 사람(나): ${(S.profiles[meId()] && S.profiles[meId()].name) || "이름 미설정"}. 함께 쓰는 사람: ${otherIds().map(personName).join(", ") || "없음"}`,
      `--- 어제~6일 뒤 데이터 ---`, days.join("\n"),
    ].join("\n");
  }

  function logAct(acts, kind, text, undoFn) {
    const id = uid(); if (undoFn) AI.undo[id] = undoFn;
    acts.push({ id, kind, text, undo: !!undoFn });
  }
