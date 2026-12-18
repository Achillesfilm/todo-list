// TO DO LIST app code, part 10 of 10. Not a standalone file: js/load.js joins all parts in order.
  setInterval(() => { const t = today(); if (t !== lastToday) { if (S.sel === lastToday) S.sel = t; lastToday = t; render(); } }, 60000);

  window.matchMedia("(max-width: 760px)").addEventListener("change", () => { if (S.view === "week") renderLeft(); });
  boot();
})();
