// TO DO LIST app code, part 3 of 10. Not a standalone file: js/load.js joins all parts in order.
  // ---------- memos: several per day (title + content), organised in folders ----------
  const NT_LS = "todolist.noteTab";
  try { S.noteTab = localStorage.getItem(NT_LS) || "daily"; } catch (e) { S.noteTab = "daily"; }
  if (!["daily", "all"].includes(S.noteTab)) S.noteTab = "daily";
  S.memoOpen = null; S.folderSel = "all"; S.folderAdding = false;
  let mePending = null, meT = null;
  const hhmm = ms => { const d = new Date(ms); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };

  const memoTitle = m => (m.title || "").trim() || ((m.text || "").split("\n").find(l => l.trim()) || "").trim().slice(0, 40) || "제목 없음";
  const folderName = id => (S.folders[id] && S.folders[id].name) || "";
  const folderList = () => Object.entries(S.folders).sort((a, b) => (a[1].createdAt || 0) - (b[1].createdAt || 0));
  function memosFor(d) {
    return Object.entries(S.memos).filter(([, m]) => m.date === d).sort((a, b) => (a[1].createdAt || 0) - (b[1].createdAt || 0));
  }
  function setMemo(id, body) { S.memos = { ...S.memos, [id]: body }; api.setMemo(id, body); }
  function setNoteTab(t) { if (t !== S.noteTab) flushMemo(); S.noteTab = t; try { localStorage.setItem(NT_LS, t); } catch (e) {} renderNotesTabs(); }

  // one-time move: old day memos and topic notebooks become memos / folders
  let memoMigrated = false;
  function tryMigrate() {
    if (memoMigrated || !api) return;
    if (S.mode === "cloud" && !["days", "memos", "folders", "notebooks", "notepad"].every(k => S.loaded[k])) return;
    if (S.mode === "loading") return;
    memoMigrated = true;
    let n = 0; const now = Date.now();
    for (const [d, day] of Object.entries(S.days)) {
      if (!day || !day.memo || !day.memo.trim()) continue;
      const id = uid(); const body = { date: d, title: "하루 메모", text: day.memo, folder: "", createdAt: now + n, updatedAt: now };
      n++;
      setMemo(id, body);
      Promise.resolve(api.setMemo(id, body)).then(() => { const cur = S.days[d] || {}; S.days = { ...S.days, [d]: { routine: { ...(cur.routine || {}) }, memo: "" } }; api.setDay(d, S.days[d]); });
    }
    for (const [nbId, nb] of Object.entries(S.notebooks || {})) {
      const fid = uid(); const f = { name: (nb.name || "메모").slice(0, 30), createdAt: nb.createdAt || now };
      S.folders = { ...S.folders, [fid]: f }; api.setFolder(fid, f);
      if ((nb.text || "").trim()) {
        const id = uid(); const d = ds(new Date(nb.updatedAt || nb.createdAt || now));
        setMemo(id, { date: d, title: nb.name || "메모", text: nb.text, folder: fid, createdAt: nb.createdAt || now, updatedAt: nb.updatedAt || now });
        n++;
      }
      Promise.resolve(api.setFolder(fid, f)).then(() => { const x = { ...S.notebooks }; delete x[nbId]; S.notebooks = x; api.delNotebook(nbId); });
    }
    if (!Object.keys(S.notebooks || {}).length && S.notepad && (S.notepad.text || "").trim()) {
      const id = uid(); setMemo(id, { date: today(), title: "메모", text: S.notepad.text, folder: "", createdAt: now, updatedAt: now });
      n++;
      S.notepad = { text: "", updatedAt: now }; api.setNotepad(S.notepad);
    }
    if (n) toast(`기존 메모 ${n}개를 새 메모장으로 옮겼습니다`);
  }

  function flushMemo() {
    if (!mePending) return;
    clearTimeout(meT);
    const id = mePending; mePending = null;
    const m = S.memos[id]; if (!m) return;
    const body = { ...m, title: $("me-title").value.trim(), text: $("me-text").value, updatedAt: Date.now() };
    setMemo(id, body);
    $("me-state").textContent = `저장됨 · ${hhmm(body.updatedAt)}`;
  }
  function closeMemo() {
    flushMemo();
    const id = S.memoOpen; S.memoOpen = null;
    const m = id && S.memos[id];
    if (m && !(m.title || "").trim() && !(m.text || "").trim()) { const x = { ...S.memos }; delete x[id]; S.memos = x; api.delMemo(id); }
    $("me-text").dataset.id = "";
  }
  function openMemo(id) {
    const m = S.memos[id]; if (!m) return;
    if (S.memoOpen && S.memoOpen !== id) closeMemo(); else flushMemo();
    S.memoOpen = id; S.sel = m.date; S.month = m.date.slice(0, 7);
    S.noteTab = "daily"; try { localStorage.setItem(NT_LS, "daily"); } catch (e) {}
    render();
    if (!(m.title || "").trim()) $("me-title").focus(); else $("me-text").focus();
  }
  function newMemo(folder) {
    if (!ready()) return;
    const id = uid(); const now = Date.now();
    setMemo(id, { date: S.sel, title: "", text: "", folder: folder || "", createdAt: now, updatedAt: now });
    openMemo(id);
  }
  function delMemo() {
    const id = S.memoOpen; if (!id || !ready()) return;
    if (S.confirm !== "me:" + id) { S.confirm = "me:" + id; renderMemoEditor(); return; }
    S.confirm = null; mePending = null; clearTimeout(meT);
    const x = { ...S.memos }; delete x[id]; S.memos = x; api.delMemo(id);
    S.memoOpen = null; $("me-text").dataset.id = ""; toast("메모를 삭제했습니다"); render();
  }

  function renderNotesTabs() {
    // an open memo belongs to one day; moving to another day closes it
    if (S.memoOpen && (!S.memos[S.memoOpen] || S.memos[S.memoOpen].date !== S.sel)) closeMemo();
    document.querySelectorAll("[data-ntab]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.ntab === S.noteTab)));
    $("tab-daily").hidden = S.noteTab !== "daily"; $("tab-all").hidden = S.noteTab !== "all";
    const D = pd(S.sel);
    $("dm-slate").textContent = S.sel === today() ? "TODAY" : `DAY ${pad(dayOfYear(S.sel))} / ${D.getFullYear()}`;
    $("dm-date").textContent = `${D.getMonth() + 1}.${pad(D.getDate())} ${DOW[D.getDay()]}요일`;
    $("dm-list-view").hidden = !!S.memoOpen; $("dm-edit-view").hidden = !S.memoOpen;
    if (S.memoOpen) renderMemoEditor(); else renderDayMemos();
    if (S.noteTab === "all") renderAllMemos();
  }
  function renderDayMemos() {
    const list = memosFor(S.sel);
    $("dm-list").innerHTML = list.length ? list.map(([id, m]) => {
      const first = (m.text || "").split("\n").filter(l => l.trim()).slice(0, 2).join(" · ");
      const f = folderName(m.folder);
      return `<li><button type="button" class="nbitem" data-act="memoOpen" data-id="${id}"><b>${esc(memoTitle(m))}</b><time>${f ? esc(f) : ""}</time><span>${esc(first)}</span></button></li>`;
    }).join("") : `<li class="empty-note">이 날 메모가 없습니다. 새 메모를 만들면 제목과 내용으로 따로 남습니다.</li>`;
  }
  function renderMemoEditor() {
    const id = S.memoOpen; const m = S.memos[id]; if (!m) return;
    const sel = $("me-folder");
    sel.innerHTML = `<option value="">폴더 없음</option>` + folderList().map(([fid, f]) => `<option value="${esc(fid)}">${esc(f.name)}</option>`).join("");
    sel.value = S.folders[m.folder] ? m.folder : "";
    const ti = $("me-title"), tx = $("me-text");
    if (tx.dataset.id !== id) {
      ti.value = m.title || ""; tx.value = m.text || ""; tx.dataset.id = id;
      $("me-state").textContent = m.updatedAt && (m.title || m.text) ? `저장됨 · ${hhmm(m.updatedAt)}` : "";
    } else if (mePending !== id) {
      if (document.activeElement !== ti && ti.value !== (m.title || "")) ti.value = m.title || "";
      if (document.activeElement !== tx && tx.value !== (m.text || "")) tx.value = m.text || "";
    }
    $("me-count").textContent = tx.value.length ? `${tx.value.length}자` : "";
    const conf = S.confirm === "me:" + id;
    $("me-del").textContent = conf ? "삭제 확인" : "삭제"; $("me-del").classList.toggle("danger", conf);
  }

  function memoPreview(text, q) {
    if (!q) return esc(text.split("\n").filter(l => l.trim()).slice(0, 2).join("\n"));
    const i = text.toLowerCase().indexOf(q); if (i < 0) return esc(text.split("\n").filter(l => l.trim()).slice(0, 2).join("\n"));
    const s = Math.max(0, i - 40), e = Math.min(text.length, i + q.length + 100);
    return (s ? "…" : "") + esc(text.slice(s, i)) + "<mark>" + esc(text.slice(i, i + q.length)) + "</mark>" + esc(text.slice(i + q.length, e)) + (e < text.length ? "…" : "");
  }
  function renderAllMemos() {
    if (S.folderSel !== "all" && S.folderSel !== "none" && !S.folders[S.folderSel]) S.folderSel = "all";
    const all = Object.entries(S.memos);
    const inFolder = k => k === "all" ? all : k === "none" ? all.filter(([, m]) => !S.folders[m.folder]) : all.filter(([, m]) => m.folder === k);
    // folder bar
    const chip = (k, name, n, extra = "") => `<button type="button" class="chip ${extra}" data-act="folderPick" data-id="${esc(k)}" aria-pressed="${S.folderSel === k}">${esc(name)}<small>${n}</small></button>`;
    $("folderbar").innerHTML = chip("all", "전체", all.length, "new") + chip("none", "폴더 없음", inFolder("none").length, "new")
      + folderList().map(([fid, f]) => chip(fid, f.name, inFolder(fid).length, "folder")).join("")
      + `<button type="button" class="chip new edit" data-act="folderAdd">+ 폴더</button>`;
    $("folderform").hidden = !S.folderAdding;
    const real = !!S.folders[S.folderSel];
    $("foldertools").hidden = !real;
    if (real && document.activeElement !== $("folder-name")) $("folder-name").value = S.folders[S.folderSel].name;
    const fconf = S.confirm === "fd:" + S.folderSel;
    $("folder-del").textContent = fconf ? "삭제 확인 (메모는 남음)" : "폴더 삭제"; $("folder-del").classList.toggle("danger", fconf);
    // list
    const q = $("dm-search").value.trim().toLowerCase();
    let list = inFolder(S.folderSel);
    if (q) list = list.filter(([, m]) => (m.title || "").toLowerCase().includes(q) || (m.text || "").toLowerCase().includes(q));
    list.sort((a, b) => a[1].date !== b[1].date ? (a[1].date < b[1].date ? 1 : -1) : (b[1].updatedAt || 0) - (a[1].updatedAt || 0));
    const where = S.folderSel === "all" ? "전체" : S.folderSel === "none" ? "폴더 없음" : folderName(S.folderSel);
    $("dm-total").textContent = `${where} · ${q ? "검색 " : ""}${list.length}개`;
    if (!list.length) { $("dm-all").innerHTML = `<p class="hint">${q ? "일치하는 메모가 없습니다." : "이 폴더에 메모가 없습니다. 메모를 열어 폴더를 고르거나, 목록의 폴더 칸에서 옮길 수 있습니다."}</p>`; return; }
    const opts = `<option value="">폴더 없음</option>` + folderList().map(([fid, f]) => `<option value="${esc(fid)}">${esc(f.name)}</option>`).join("");
    const groups = {};
    list.forEach(e => { const k = e[1].date.slice(0, 7); (groups[k] = groups[k] || []).push(e); });
    $("dm-all").innerHTML = Object.entries(groups).map(([mo, items]) => `<section class="dmmonth"><h4>${mo.replace("-", ".")}</h4>${items.map(([id, m]) => {
      const D = pd(m.date);
      const titleHtml = q ? memoPreview(memoTitle(m), q) : esc(memoTitle(m));
      return `<div class="dmitem">
        <button type="button" class="open" data-act="memoOpen" data-id="${id}"><b>${titleHtml}</b><small class="mdate">${D.getMonth() + 1}.${pad(D.getDate())} ${DOW[D.getDay()]}${m.date === today() ? " · 오늘" : ""}</small><span>${memoPreview(m.text || "", q)}</span></button>
        <div class="side"><select class="field xs" data-move="${id}" aria-label="폴더 옮기기">${opts.replace(`value="${esc(S.folders[m.folder] ? m.folder : "")}"`, `value="${esc(S.folders[m.folder] ? m.folder : "")}" selected`)}</select><small>${(m.text || "").length}자</small></div>
      </div>`;
    }).join("")}</section>`).join("");
  }

  document.querySelector(".notetabs").addEventListener("click", e => {
    const b = e.target.closest("[data-ntab]"); if (!b) return;
    if (b.dataset.ntab === "all" && S.memoOpen) closeMemo();
    setNoteTab(b.dataset.ntab); render();
  });
  $("dm-search").addEventListener("input", renderAllMemos);
  const meInput = () => {
    if (!api || !S.memoOpen) return;
    mePending = S.memoOpen; $("me-state").textContent = "입력 중…";
    $("me-count").textContent = $("me-text").value.length ? `${$("me-text").value.length}자` : "";
    clearTimeout(meT); meT = setTimeout(() => { flushMemo(); renderLeft(); }, 700);
  };
  $("me-title").addEventListener("input", meInput);
  $("me-text").addEventListener("input", meInput);
  $("me-title").addEventListener("keydown", e => { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); $("me-text").focus(); } });
  $("me-folder").addEventListener("change", e => {
    const id = S.memoOpen; if (!id || !S.memos[id] || !ready()) return;
    flushMemo(); setMemo(id, { ...S.memos[id], folder: e.target.value, updatedAt: Date.now() });
    toast(e.target.value ? `'${folderName(e.target.value)}' 폴더로 옮겼습니다` : "폴더에서 뺐습니다");
  });
  $("dm-all").addEventListener("change", e => {
    const s = e.target.closest("[data-move]"); if (!s || !ready()) return;
    const id = s.dataset.move; if (!S.memos[id]) return;
    setMemo(id, { ...S.memos[id], folder: s.value }); renderAllMemos();
  });
  $("folderform").addEventListener("submit", e => {
    e.preventDefault(); if (!ready()) return;
    const v = $("folder-new").value.trim(); if (!v) return;
    const fid = uid(); const f = { name: v.slice(0, 30), createdAt: Date.now() };
    S.folders = { ...S.folders, [fid]: f }; api.setFolder(fid, f);
    $("folder-new").value = ""; S.folderAdding = false; S.folderSel = fid; renderAllMemos();
  });
  $("folder-cancel").addEventListener("click", () => { S.folderAdding = false; renderAllMemos(); });
  $("folder-name").addEventListener("change", e => {
    const fid = S.folderSel; const v = e.target.value.trim(); if (!S.folders[fid] || !ready()) return;
    if (!v) { e.target.value = S.folders[fid].name; return; }
    const f = { ...S.folders[fid], name: v.slice(0, 30) }; S.folders = { ...S.folders, [fid]: f }; api.setFolder(fid, f); renderAllMemos();
  });
  $("folder-name").addEventListener("keydown", e => { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); e.target.blur(); } });
  function folderDel() {
    const fid = S.folderSel; if (!S.folders[fid] || !ready()) return;
    if (S.confirm !== "fd:" + fid) { S.confirm = "fd:" + fid; renderAllMemos(); return; }
    S.confirm = null;
    for (const [id, m] of Object.entries(S.memos)) if (m.folder === fid) setMemo(id, { ...m, folder: "" });
    const x = { ...S.folders }; delete x[fid]; S.folders = x; api.delFolder(fid);
    S.folderSel = "all"; toast("폴더를 삭제했습니다. 안의 메모는 '폴더 없음'으로 남았습니다"); render();
  }
  window.addEventListener("pagehide", flushMemo);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flushMemo(); });

