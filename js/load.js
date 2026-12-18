// Loads the app code parts in order and runs them as one script.
// The app is one closure split into files under 20 KB so each part can be edited and uploaded on its own.
(function () {
  var PARTS = ["/js/part-01.js", "/js/part-02.js", "/js/part-03.js", "/js/part-04.js", "/js/part-05.js", "/js/part-06.js", "/js/part-07.js", "/js/part-08.js", "/js/part-09.js", "/js/part-10.js"];
  Promise.all(PARTS.map(function (p) {
    return fetch(p, { cache: "no-cache" }).then(function (r) { if (!r.ok) throw new Error(p + " " + r.status); return r.text(); });
  })).then(function (texts) {
    var code = texts.map(function (t) { return t.replace(/^\/\/ TO DO LIST app code, part[^\n]*\n/, ""); }).join("") + "\n//# sourceURL=todo-app.js";
    var s = document.createElement("script");
    s.src = URL.createObjectURL(new Blob([code], { type: "text/javascript" }));
    document.body.appendChild(s);
  }).catch(function (e) {
    console.error(e);
    var d = document.createElement("p");
    d.style.cssText = "margin:0;padding:24px 16px;font:14px system-ui,sans-serif;color:#e3e6e9;background:#0e1013";
    d.textContent = "앱 파일을 불러오지 못했습니다. 인터넷 연결을 확인하고 앱을 다시 열어 주세요.";
    document.body.prepend(d);
  });
})();
