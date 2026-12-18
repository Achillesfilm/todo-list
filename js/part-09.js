// TO DO LIST app code, part 9 of 10. Not a standalone file: js/load.js joins all parts in order.
  // ---------- AI: talk to Gemini through this app's own server (/api/chat) ----------
  // The Gemini key lives only on the server. Each request carries this person's login,
  // and the server checks planner membership and the daily limit before calling Gemini.
  const AI_MAX_STEPS = 8;
  const aiErr = (code, message) => Object.assign(new Error(message), { code });

  // ask 적용/취소 inside the chat; resolves true/false. 중지 also cancels.
  function aiConfirm(reply, q, lines) {
    return new Promise(resolve => {
      const id = uid();
      AI.wait[id] = ok => { delete AI.wait[id]; if (reply.confirm && reply.confirm.id === id) reply.confirm = null; aiRender(true); resolve(ok); };
      reply.confirm = { id, q, lines };
      aiRender(true);
    });
  }
  function aiAnswer(id, ok) { const fn = AI.wait[id]; if (fn) fn(ok); }
  function aiDropConfirm(reply) { if (reply.confirm) aiAnswer(reply.confirm.id, false); reply.confirm = null; }

  async function aiPost(messages, signal) {
    const { data } = await sb.auth.getSession();
    const token = data && data.session && data.session.access_token;
    if (!token) throw aiErr("not_signed_in", "로그인이 끊겼습니다. 앱을 다시 열어 로그인해 주세요.");
    let r;
    try {
      r = await fetch("/api/chat", { method: "POST", signal, headers: { "Content-Type": "application/json", Authorization: "Bearer " + token }, body: JSON.stringify({ ws: W.ws.id, messages }) });
    } catch (e) {
      if (signal.aborted) throw aiErr("cancelled", "");
      throw aiErr("network", "서버에 연결하지 못했습니다. 인터넷 연결을 확인해 주세요.");
    }
    let body = null; try { body = await r.json(); } catch (e) {}
    if (!r.ok) throw aiErr((body && body.error) || "server", (body && body.message) || (r.status === 404 ? "AI 서버 함수가 아직 배포되지 않았습니다." : "AI 서버에 문제가 있습니다. 잠시 뒤 다시 보내 주세요."));
    return body;
  }

  // runs the AI tool loop: send, run requested tools here, send results back, repeat
  async function backendSample(input, opts) {
    const messages = input.map(m => ({ role: m.role, content: m.content }));
    const tools = Object.fromEntries((opts.tools || []).map(t => [t.name, t]));
    let lastText = "";
    for (let step = 0; step < AI_MAX_STEPS; step++) {
      if (opts.signal.aborted) throw aiErr("cancelled", lastText);
      const res = await aiPost(messages, opts.signal);
      const content = Array.isArray(res.content) ? res.content : [];
      const text = content.filter(b => b.type === "text").map(b => b.text).join("\n").trim();
      if (text) { lastText = text; opts.onText(text); }
      if (res.stop_reason === "refusal") throw aiErr("refused", "");
      if (res.stop_reason !== "tool_use") return { text: lastText, truncated: res.stop_reason === "max_tokens" };
      messages.push({ role: "assistant", content }); // passed back unchanged (keeps Gemini thought signatures)
      const results = [];
      for (const b of content) {
        if (b.type !== "tool_use") continue;
        const t = tools[b.name];
        let out, isErr = false;
        if (opts.signal.aborted) { out = "사용자가 중지함"; isErr = true; }
        else if (!t) { out = "없는 도구: " + b.name; isErr = true; }
        else { try { out = String(await t.execute(b.input || {})); } catch (e) { out = "오류: " + ((e && e.message) || e); isErr = true; } }
        results.push({ type: "tool_result", tool_use_id: b.id, content: out.slice(0, 20000), ...(isErr ? { is_error: true } : {}) });
      }
      if (opts.signal.aborted) throw aiErr("cancelled", lastText);
      messages.push({ role: "user", content: results });
    }
    throw aiErr("too_many_steps", "");
  }

  // shown only in the shared (cloud) planner: the server needs a login to check who is asking
  function aiStart() {
    if (S.mode !== "cloud" || !W.ws || !W.user) return;
    AI.sample = backendSample; AI.tools = true; AI.undo = {};
    aiLoad(); $("ai").hidden = false; aiRender(true);
  }
  $("ai-stop").addEventListener("click", () => { AI.history.forEach(m => { if (m.confirm) aiAnswer(m.confirm.id, false); }); });
