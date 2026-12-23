/* Booking by email on computers: many have no mail app set up, so a mailto link does nothing.
   A click opens a small window: Gmail, copy the address, or the mail app.
   Phones keep the plain mailto link, and so does the page without JavaScript. */
(function () {
  if (!window.HTMLDialogElement || !matchMedia("(hover: hover) and (pointer: fine)").matches) return;
  var en = document.documentElement.lang === "en";
  var L = en
    ? { title: "Write to us by email", gmail: "Open in Gmail", copy: "Copy the address", copied: "Address copied", app: "Open my mail app", close: "Close" }
    : { title: "Escríbanos por correo", gmail: "Abrir en Gmail", copy: "Copiar la dirección", copied: "Dirección copiada", app: "Abrir mi aplicación de correo", close: "Cerrar" };
  var d, addr, gmail, copy, app, status;

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
  }

  function selectAddress() {
    var r = document.createRange(), s = getSelection();
    r.selectNodeContents(addr); s.removeAllRanges(); s.addRange(r);
  }

  function build() {
    d = el("dialog", "correo");
    var h = el("h2", "correo__titulo", L.title);
    h.id = "correo-titulo";
    d.setAttribute("aria-labelledby", h.id);
    addr = el("p", "correo__dir");
    gmail = el("a", "btn", L.gmail);
    gmail.target = "_blank"; gmail.rel = "noopener";
    copy = el("button", "btn btn--ghost", L.copy);
    copy.type = "button";
    app = el("a", "btn btn--ghost", L.app);
    app.setAttribute("data-correo-directo", "");
    status = el("p", "correo__estado");
    status.setAttribute("role", "status");
    var x = el("button", "correo__cerrar", L.close);
    x.type = "button";
    [h, addr, gmail, copy, app, status, x].forEach(function (n) { d.appendChild(n); });
    document.body.appendChild(d);
    x.addEventListener("click", function () { d.close(); });
    d.addEventListener("click", function (e) { if (e.target === d) d.close(); });
    copy.addEventListener("click", function () {
      var done = function () { status.textContent = L.copied; };
      if (navigator.clipboard) navigator.clipboard.writeText(addr.textContent).then(done, selectAddress);
      else selectAddress();
    });
  }

  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest('a[href^="mailto:"]');
    if (!a || a.hasAttribute("data-correo-directo") || e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;
    e.preventDefault();
    if (!d) build();
    var u = new URL(a.href), q = u.searchParams, to = decodeURIComponent(u.pathname);
    addr.textContent = to;
    gmail.href = "https://mail.google.com/mail/?view=cm&fs=1&to=" + encodeURIComponent(to) +
      "&su=" + encodeURIComponent(q.get("subject") || "") + "&body=" + encodeURIComponent(q.get("body") || "");
    app.href = a.href;
    status.textContent = "";
    d.showModal();
  });
})();
