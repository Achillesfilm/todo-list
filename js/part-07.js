// TO DO LIST app code, part 7 of 10. Not a standalone file: js/load.js joins all parts in order.
  // chat history is kept per person and planner on this device only
  const aiKey = () => `${AI_LS}:${(W.user && W.user.id) || "local"}:${(W.ws && W.ws.id) || ""}`;
  function aiSave() { try { localStorage.setItem(aiKey(), JSON.stringify(AI.history.slice(-30).map(m => { const c = { ...m }; delete c.confirm; return c; }))); } catch (e) {} }
  function aiLoad() { AI.history = []; try { const h = JSON.parse(localStorage.getItem(aiKey()) || "[]"); if (Array.isArray(h)) AI.history = h.filter(m => m && (m.role === "user" || m.role === "assistant") && typeof m.text === "string"); } catch (e) {} }
  function aiRender(scroll) {
    const log = $("ai-log");
    log.innerHTML = AI.history.map(m => {
      if (m.role === "user") return `<div class="msg user"><div class="bubble">${esc(m.text)}</div></div>`;
      const acts = (m.acts || []).map(a => `<div class="act ${a.kind === "−" ? "del" : ""}"><b>${esc(a.kind)}</b><span>${esc(a.text)}</span>${a.undo && AI.undo[a.id] ? `<button type="button" class="btn ghost" data-act="aiUndo" data-id="${a.id}">되돌리기</button>` : ""}</div>`).join("");
      const cf = m.confirm ? `<div class="ai-confirm"><div class="ai-cq">${esc(m.confirm.q)}</div>${m.confirm.lines.map(l => `<div class="act"><b>·</b><span>${esc(l)}</span></div>`).join("")}<div class="ai-cbtns"><button type="button" class="btn primary" data-act="aiOk" data-id="${m.confirm.id}">적용</button><button type="button" class="btn" data-act="aiNo" data-id="${m.confirm.id}">취소</button></div></div>` : "";
      const cls = m.pending && !m.text ? "thinking" : m.err ? "err" : "";
      const bubble = m.text || (m.pending && !m.confirm) ? `<div class="bubble ${cls}">${esc(m.text || "생각 중…")}</div>` : "";
      return `<div class="msg ai">${bubble}${acts ? `<div class="acts">${acts}</div>` : ""}${cf}</div>`;
    }).join("");
    $("ai-sugs").hidden = AI.history.length > 0 || AI.busy;
    if (scroll) log.scrollTop = log.scrollHeight;
  }
  function aiSetBusy(b) { AI.busy = b; $("ai-send").hidden = b; $("ai-stop").hidden = !b; $("ai-input").disabled = b; }

  async function aiSend(text) {
    text = text.trim(); if (!text || AI.busy || !AI.sample) return;
    if (S.mode === "loading") { toast("아직 데이터를 불러오는 중입니다"); return; }
    const turns = AI.history.filter(m => !m.err && m.text).slice(-12).map(m => ({ role: m.role, content: m.role === "assistant" && m.acts && m.acts.length ? m.text + "\n[실행한 작업] " + m.acts.map(a => a.text).join("; ") : m.text }));
    while (turns.length && turns[0].role !== "user") turns.shift();
    const all = turns.concat({ role: "user", content: `=== 플래너 데이터 ===\n${buildContext()}\n=== 데이터 끝 ===\n\n사용자 요청: ${text}` });
    const input = []; // merge same-role neighbours so turns alternate
    for (const m of all) { const last = input[input.length - 1]; if (last && last.role === m.role) last.content += "\n\n" + m.content; else input.push({ ...m }); }
    AI.history.push({ role: "user", text });
    const reply = { role: "assistant", text: "", acts: [], pending: true };
    AI.history.push(reply); aiSetBusy(true); aiRender(true);
    const ctl = new AbortController(); AI.ctl = ctl;
    const opts = { signal: ctl.signal, onText: t => { reply.text = t; aiRender(true); } };
    opts.tools = makeTools(reply).map(t => ({ ...t, execute: async inp => { const r = await t.execute(inp); aiRender(true); return r; } }));
    try {
      const res = await AI.sample(input, opts);
      reply.text = res.text + (res.truncated ? "\n(답변이 길어 중간에 끊겼습니다)" : "");
    } catch (e) {
      const c = e && e.code;
      if (c === "cancelled") reply.text = (reply.text ? reply.text + "\n" : "") + "(중지함)";
      else if (c === "refused") { reply.text = "이 요청은 처리할 수 없습니다. 다르게 표현해 주세요."; reply.err = true; }
      else if (c === "prompt_too_large") { reply.text = "대화가 너무 길어졌습니다. '지우기'로 대화를 비운 뒤 다시 보내 주세요."; reply.err = true; }
      else if (c === "too_many_steps") { reply.text = "한 번에 처리할 단계가 너무 많습니다. 요청을 나눠 보내 주세요."; reply.err = true; }
      else { reply.text = (e && e.message) || "연결이 끊겼습니다. 다시 보내 주세요."; reply.err = true; }
      if (reply.acts.length && reply.err) reply.err = false;
    } finally {
      reply.pending = false; AI.ctl = null; aiSetBusy(false); aiDropConfirm(reply);
      if (!reply.text && reply.acts.length) reply.text = "반영했습니다.";
      aiSave(); aiRender(true); render(); $("ai-input").focus();
    }
  }

  $("ai-form").addEventListener("submit", e => { e.preventDefault(); const v = $("ai-input").value; $("ai-input").value = ""; aiGrow(); aiSend(v); });
  $("ai-input").addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); $("ai-form").requestSubmit(); } });
  const aiGrow = () => { const t = $("ai-input"); t.style.height = "auto"; t.style.height = Math.min(t.scrollHeight, 160) + "px"; };
  $("ai-input").addEventListener("input", aiGrow);
  $("ai-stop").addEventListener("click", () => { if (AI.ctl) AI.ctl.abort(); });
  $("ai-clear").addEventListener("click", () => { if (AI.busy) return; AI.history = []; AI.undo = {}; aiSave(); aiRender(); });

  // date rollover while page stays open
  let lastToday = today();
