// TO DO LIST app code, part 4 of 10. Not a standalone file: js/load.js joins all parts in order.
  function renderLeft() {
    document.querySelectorAll("[data-view]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.view === S.view)));
    const L = $("left"); const t = today();
    $("leftnav").hidden = S.view === "stats";
    if (S.view === "month") {
      const [y, m] = S.month.split("-").map(Number);
      $("navlabel").textContent = `${y}. ${pad(m)}`;
      const first = `${y}-${pad(m)}-01`; let d = mondayOf(first);
      let html = (W.ws ? legendHTML() : "") + `<div class="dow">${["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"].map(x => `<span>${x}</span>`).join("")}</div><div class="month">`;
      for (let i = 0; i < 42; i++) {
        const out = d.slice(0, 7) !== S.month;
        if (i === 35 && out) break;
        const s = dayStat(d, d <= t);
        const evs = allEventsFor(d);
        const dots = tasksFor(d).slice(0, 6).map(([, tk]) => `<b class="${tk.done ? "done" : ""}" style="--c:var(--lane-${laneCls(laneOf(tk))})"></b>`).join("");
        const memo = memosFor(d).length;
        const cls = ["cell", out ? "out" : "", d === t ? "today" : "", d === S.sel ? "sel" : ""].join(" ");
        const evNames = evs.map(e => `${e.time ? e.time + " " : ""}${e.title}`).join(", ");
        const label = `${pd(d).getMonth() + 1}월 ${pd(d).getDate()}일${evs.length ? ", 일정: " + evNames : ""}, 할일·루틴 ${s.done}/${s.total} 완료`;
        const evHtml = evs.slice(0, 2).map(e => `<span class="ev ${e.own ? "laneev lane-" + laneCls(laneOf(e)) : "g"}">${e.time ? `<time>${esc(e.time)}</time>` : ""}<b>${esc(e.title)}</b></span>`).join("")
          + (evs.length > 2 ? `<span class="ev more">+${evs.length - 2}건</span>` : "");
        html += `<button type="button" class="${cls}" data-act="pick" data-d="${d}" aria-label="${esc(label)}" title="${esc(evNames)}">
          <span class="num">${pd(d).getDate()}</span>
          ${evs.length ? `<span class="evs">${evHtml}</span>` : ""}
          <span class="dots">${dots}</span>
          ${memo ? `<span class="memo-mark">memo ${memo}</span>` : ""}
          ${s.total ? `<span class="ratio">${s.done}/${s.total}</span><span class="bar"><i style="width:${pct(s.done, s.total)}%"></i></span>` : ""}
        </button>`;
        d = addDays(d, 1);
      }
      L.innerHTML = html + "</div>";
    } else if (S.view === "week") {
      const mon = mondayOf(S.sel); const sun = addDays(mon, 6);
      $("navlabel").textContent = `${mon.slice(5).replace("-", ".")} – ${sun.slice(5).replace("-", ".")}`;
      const days = Array.from({ length: 7 }, (_, i) => addDays(mon, i));
      const LS = W.ws ? lanes() : [{ key: "me", label: "일정·할일", cls: "me" }, { key: "shared", label: "", cls: "shared" }];
      const keyOfEv = e => (e.own ? laneOf(e) : "me");
      const evItem = e => `<li class="wev laneev lane-${laneCls(keyOfEv(e))}"><time>${timeLabel(e)}</time><span>${esc(e.title)}</span></li>`;
      const tkItem = ([id, tk]) => {
        const ro = !canEdit(tk);
        return `<li class="${tk.done ? "done" : ""}"><button type="button" class="chk sm ${ro ? "ro" : ""}" role="checkbox" aria-checked="${!!tk.done}" ${ro ? 'aria-disabled="true"' : ""} data-act="toggleTask" data-id="${id}" aria-label="${esc(tk.title)} 완료"></button><span>${tk.time ? `<time>${esc(tk.time)}</time> ` : ""}${esc(tk.title)}</span></li>`;
      };
      const rtItem = d => ([id, r]) => {
        const on = !!dayRoutineMap(d)[id];
        return `<li class="${on ? "done" : ""}"><button type="button" class="chk sm" role="checkbox" aria-checked="${on}" data-act="toggleRoutine" data-id="${id}" data-d="${d}" aria-label="${esc(r.title)} 완료"></button><span>${esc(r.title)}</span></li>`;
      };
      const cellItems = (d, key) => allEventsFor(d).filter(e => keyOfEv(e) === key).map(evItem).join("")
        + tasksFor(d).filter(([, tk]) => laneOf(tk) === key).map(tkItem).join("");
      const narrow = window.matchMedia("(max-width: 760px)").matches;
      let html = W.ws ? legendHTML() : "";
      if (!narrow) {
        html += `<div class="wgrid" style="grid-template-columns:72px repeat(7,minmax(0,1fr))"><div></div>`;
        html += days.map(d => { const st = dayStat(d, d <= t); return `<button type="button" class="whead ${d === S.sel ? "sel" : ""} ${d === t ? "today" : ""}" data-act="pick" data-d="${d}"><b>${pd(d).getDate()}</b><span>${DOW[pd(d).getDay()]} · ${st.done}/${st.total}</span></button>`; }).join("");
        for (const ln of LS) {
          html += `<div class="wlab lane-${ln.cls}"><i></i>${esc(ln.label)}</div>`
            + days.map(d => { const items = cellItems(d, ln.key); return `<div class="wcell lane-${ln.cls} ${d === S.sel ? "sel" : ""}">${items ? `<ul>${items}</ul>` : ""}</div>`; }).join("");
        }
        html += `<div class="wlab lane-routine"><i></i>루틴</div>`
          + days.map(d => { const rs = routinesFor(d); return `<div class="wcell ${d === S.sel ? "sel" : ""}">${rs.length ? `<ul>${rs.map(rtItem(d)).join("")}</ul>` : ""}</div>`; }).join("");
        html += `</div>`;
      } else {
        html += `<div class="week">` + days.map(d => {
          const st = dayStat(d, d <= t);
          const groups = LS.map(ln => { const items = cellItems(d, ln.key); return items ? `<div class="wsec laneSec lane-${ln.cls}"><h4><i></i>${esc(ln.label)}</h4><ul>${items}</ul></div>` : ""; }).join("");
          const rs = routinesFor(d);
          return `<div class="wcol ${d === S.sel ? "sel" : ""} ${d === t ? "today" : ""}">
            <button type="button" class="wh" data-act="pick" data-d="${d}"><b>${pd(d).getDate()}</b><span>${DOW[pd(d).getDay()]} · ${st.done}/${st.total}</span></button>
            ${groups || `<span class="empty">일정·할일 없음</span>`}
            ${rs.length ? `<div class="wsec"><h4>루틴</h4><ul>${rs.map(rtItem(d)).join("")}</ul></div>` : ""}
          </div>`;
        }).join("") + `</div>`;
      }
      L.innerHTML = html;
    } else {
      L.innerHTML = statsHTML();
    }
  }

  function statsHTML() {
    const t = today();
    const td = dayStat(t); const mon = mondayOf(t);
    const wk = rangeStat(mon, t); const mo = rangeStat(t.slice(0, 8) + "01", t);
    let h = `<div class="kpis">
      <div class="kpi"><span>오늘</span><b>${pct(td.done, td.total)}%</b><small>${td.done}/${td.total}</small></div>
      <div class="kpi"><span>이번 주</span><b>${pct(wk.done, wk.total)}%</b><small>${wk.done}/${wk.total}</small></div>
      <div class="kpi"><span>이번 달</span><b>${pct(mo.done, mo.total)}%</b><small>${mo.done}/${mo.total}</small></div>
    </div>`;
    // 14-day chart
    let bars = "", xs = "";
    for (let i = 13; i >= 0; i--) {
      const d = addDays(t, -i); const s = dayStat(d); const p = pct(s.done, s.total);
      bars += `<div class="c ${s.total ? "" : "none"} ${i === 0 ? "today" : ""}" title="${d} · ${s.done}/${s.total}"><i style="height:${s.total ? Math.max(p, 2) : 2}%"></i></div>`;
      xs += `<span>${pd(d).getDate()}</span>`;
    }
    h += `<section class="block"><div class="bh"><h3>최근 14일 달성률</h3><span>막대 = 그날 완료 비율</span></div><div class="chart">${bars}</div><div class="chartx">${xs}</div></section>`;
    // routines
    const rs = Object.entries(S.routines).filter(([, r]) => !r.until).sort((a, b) => (a[1].order || 0) - (b[1].order || 0));
    let rh = "";
    for (const [id, r] of rs) {
      let strip = "";
      for (let i = 20; i >= 0; i--) {
        const d = addDays(t, -i);
        const na = d < r.from; const on = dayRoutineMap(d)[id];
        strip += `<i class="${na ? "na" : on ? "on" : ""}" title="${d}"></i>`;
      }
      rh += `<div class="rstat"><span class="nm">${esc(r.title)}</span><span class="nums"><b>${streak(id, r)}일</b> 연속 · 최고 ${bestStreak(id, r)}일</span><div class="strip">${strip}</div></div>`;
    }
    h += `<section class="block"><div class="bh"><h3>루틴 연속 기록</h3><span>최근 21일</span></div>${rh ? `<div class="rstats">${rh}</div>` : `<p class="hint">루틴을 추가하면 연속 기록이 여기 쌓입니다.</p>`}</section>`;
    // categories this month
    const mStart = t.slice(0, 8) + "01"; const mEnd = addDays(ds(new Date(pd(t).getFullYear(), pd(t).getMonth() + 1, 1)), -1);
    const agg = {};
    Object.values(S.tasks).forEach(tk => { if (canEdit(tk) && tk.date >= mStart && tk.date <= mEnd) { const k = catOf(tk.cat) ? tk.cat : "_none"; agg[k] = agg[k] || { d: 0, n: 0 }; agg[k].n++; if (tk.done) agg[k].d++; } });
    const keys = S.cats.map(c => c.id).filter(k => agg[k]).concat(agg._none ? ["_none"] : []);
    const ch = keys.map(k => `<div class="catbar" style="--c:${k === "_none" ? "var(--faint)" : catColor(k)}"><span class="nm">${esc(k === "_none" ? "미분류" : catName(k))}</span><span class="t"><i style="width:${pct(agg[k].d, agg[k].n)}%"></i></span><span class="n">${agg[k].d}/${agg[k].n}</span></div>`).join("");
    h += `<section class="block"><div class="bh"><h3>이번 달 카테고리별 할일</h3><span>완료/전체</span></div>${ch ? `<div class="catbars">${ch}</div>` : `<p class="hint">이번 달 할일이 아직 없습니다.</p>`}</section>`;
    return h;
  }

  // groups day-panel rows under 나 / 함께 / 상대 headers (no headers when used alone without login)
  function laneList(items, keyOf, row) {
    if (!W.ws) return items.map(row).join("");
    return lanes().map(ln => {
      const its = items.filter(x => keyOf(x) === ln.key);
      return `<li class="lanehead lane-${ln.cls}"><i></i>${esc(ln.label)}<small>${its.length || ""}</small></li>`
        + (its.length ? its.map(row).join("") : `<li class="lanenone">없음</li>`);
    }).join("");
  }
  function renderDay() {
    const d = S.sel; const t = today(); const D = pd(d);
    $("btn-today").hidden = d === t && S.month === t.slice(0, 7);
    $("slate").textContent =`DAY ${pad(dayOfYear(d))} / ${D.getFullYear()}${d === t ? " · TODAY" : ""}`;
    $("daytitle").innerHTML = `${D.getMonth() + 1}.${pad(D.getDate())}<small>${DOW[D.getDay()]}요일</small>`;
    const s = dayStat(d);
    $("prog").style.width = pct(s.done, s.total) + "%";
    $("progtext").textContent = `${s.done} / ${s.total} 완료`;
    $("rcount").textContent = s.rs.length ? `${s.rDone}/${s.rs.length}` : "";
    const evs = allEventsFor(d);
    $("ecount").textContent = evs.length ? `${evs.length}건` : "";
    const evRow = e => {
      if (!e.own) return `<li class="gev"><time class="evtime">${timeLabel(e)}</time><div class="item-body"><span class="item-title">${esc(e.title)}</span></div></li>`;
      const id = e.id; const conf = S.confirm === "e:" + id; const ro = !canEdit(e);
      return `<li class="laneitem lane-${laneCls(laneOf(e))} ${S.evEditId === id ? "editing" : ""}">
        <time class="evtime">${timeLabel(e)}</time>
        <div class="item-body"><span class="item-title">${esc(e.title)}</span></div>
        ${ro ? `<span class="rotag">보기 전용</span>` : `<div class="row-actions">
          <button type="button" class="btn ghost" data-act="editEvent" data-id="${id}">편집</button>
          <button type="button" class="btn ghost ${conf ? "danger" : ""}" data-act="delEvent" data-id="${id}">${conf ? "확인" : "삭제"}</button>
        </div>`}
      </li>`;
    };
    $("events").innerHTML = evs.length ? laneList(evs, e => (e.own ? laneOf(e) : "me"), evRow)
      : `<li class="empty-note" style="border:0">등록된 일정이 없습니다. 시간과 내용을 넣으면 달력에도 표시됩니다.</li>`;
    $("tcount").textContent = s.ts.length ? `${s.tDone}/${s.ts.length}` : "";

    const rm = dayRoutineMap(d);
    $("routines").innerHTML = s.rs.length ? s.rs.map(([id, r]) => {
      const st = streak(id, r); const on = !!rm[id];
      const conf = S.confirm === "r:" + id;
      return `<li class="${on ? "done" : ""}">
        <button type="button" class="chk" role="checkbox" aria-checked="${on}" data-act="toggleRoutine" data-id="${id}" aria-label="${esc(r.title)} 완료"></button>
        <div class="item-body"><span class="item-title">${esc(r.title)}</span>${st > 1 ? `<span class="streak">${st}일 연속</span>` : ""}</div>
        <div class="row-actions"><button type="button" class="btn ghost ${conf ? "danger" : ""}" data-act="delRoutine" data-id="${id}">${conf ? "오늘부터 삭제" : "삭제"}</button></div>
      </li>`;
    }).join("") : `<li class="empty-note" style="border:0">매일 체크할 습관을 추가하세요. 달력과 통계에 연속 기록이 쌓입니다.
        <button type="button" class="btn" data-act="sampleRoutines">예시 루틴 넣기 · 러닝 / 글쓰기 1시간 / 독서 30분</button></li>`;

    const allTs = tasksFor(d);
    const tkRow = ([id, tk]) => {
      const conf = S.confirm === "t:" + id; const ro = !canEdit(tk);
      return `<li class="laneitem lane-${laneCls(laneOf(tk))} ${tk.done ? "done" : ""}">
        <button type="button" class="chk ${ro ? "ro" : ""}" role="checkbox" aria-checked="${!!tk.done}" ${ro ? 'aria-disabled="true"' : ""} data-act="toggleTask" data-id="${id}" aria-label="${esc(tk.title)} 완료"></button>
        <div class="item-body"><span class="item-title">${esc(tk.title)}</span>
          <span class="meta">${tk.time ? `<time>${esc(tk.time)}</time>` : ""}<span class="tag" style="--c:${catColor(tk.cat)}">${esc(catName(tk.cat))}</span></span></div>
        ${ro ? `<span class="rotag">보기 전용</span>` : `<div class="row-actions">
          <button type="button" class="btn ghost" data-act="editTask" data-id="${id}">편집</button>
          <button type="button" class="btn ghost ${conf ? "danger" : ""}" data-act="delTask" data-id="${id}">${conf ? "확인" : "삭제"}</button>
        </div>`}
      </li>`;
    };
    $("tasks").innerHTML = allTs.length ? laneList(allTs, ([, tk]) => laneOf(tk), tkRow)
      : `<li class="empty-note" style="border:0">${d === t ? "오늘" : "이 날"} 할일이 없습니다. 아래에서 추가하세요.</li>`;
  }

  function renderForm() {
    $("t-cat-list").innerHTML = S.cats.map(c => `<option value="${esc(c.name)}"></option>`).join("");
    const cur = $("t-cat").value.trim();
    $("t-chips").innerHTML = S.cats.map(c => `<button type="button" class="chip" style="--c:var(--c${c.color})" data-act="pickCat" data-name="${esc(c.name)}" aria-pressed="${c.name === cur}">${esc(c.name)}</button>`).join("")
      + `<button type="button" class="chip edit" data-act="openCats" aria-pressed="${!$("catpanel").hidden}">카테고리 편집</button>`;
    $("t-owner").innerHTML = ownerPickHTML("task"); $("t-owner").hidden = !W.ws;
    $("e-owner").innerHTML = ownerPickHTML("ev"); $("e-owner").hidden = !W.ws;
    $("taskform").classList.toggle("editing", !!S.editId);
    $("editbar").hidden = !S.editId;
    $("t-submit").textContent = S.editId ? "저장" : "추가";
  }

  function renderCats() {
    if ($("catpanel").hidden) return;
    const list = $("catlist");
    if (list.contains(document.activeElement) && document.activeElement.tagName === "INPUT") return;
    list.innerHTML = S.cats.map(c => {
      const conf = S.confirm === "c:" + c.id;
      return `<div class="catrow">
        <button type="button" class="swatch" style="--c:var(--c${c.color})" data-act="catColor" data-id="${esc(c.id)}" aria-label="색 바꾸기"></button>
        <input class="field" id="cat-${esc(c.id)}" value="${esc(c.name)}" data-cat="${esc(c.id)}" maxlength="20" aria-label="카테고리 이름">
        <button type="button" class="btn ghost ${conf ? "danger" : ""}" data-act="catDel" data-id="${esc(c.id)}">${conf ? "확인" : "삭제"}</button>
      </div>`;
    }).join("");
  }

  // ---------- mutations ----------
  function saveDay(d) {
    const cur = S.days[d] || {};
    const body = { routine: { ...(cur.routine || {}) }, memo: cur.memo || "" };
    S.days = { ...S.days, [d]: body };
    api.setDay(d, body);
  }
