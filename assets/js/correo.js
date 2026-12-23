/* Booking by email on computers: many have no mail app set up, so a mailto link does nothing.
   A click opens a small window: Gmail, copy the address or the whole message, or the mail app.
   Phones keep the plain mailto link, and so does the page without JavaScript. */
(function () {
  if (!window.HTMLDialogElement || !matchMedia("(hover: hover) and (pointer: fine)").matches) return;
  var en = document.documentElement.lang === "en";
  var L = en
    ? { title: "Write to us by email", gmail: "Open in Gmail", copy: "Copy the address", copied: "Address copied", msg: "Copy the message", msgCopied: "Message copied", manual: "Copying is blocked here. The text is selected: press Ctrl+C or Cmd+C.", para: "To: ", asunto: "Subject: ", app: "Open my mail app", close: "Close" }
    : { title: "Escríbanos por correo", gmail: "Abrir en Gmail", copy: "Copiar la dirección", copied: "Dirección copiada", msg: "Copiar el mensaje", msgCopied: "Mensaje copiado", manual: "Aquí no se puede copiar solo. El texto quedó seleccionado: pulse Ctrl+C o Cmd+C.", para: "Para: ", asunto: "Asunto: ", app: "Abrir mi aplicación de correo", close: "Cerrar" };
  var d, addr, gmail, copy, msg, box, app, status, message = "";

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
  }

  /* Clipboard API first; if it is missing or refused, the older copy command; if that fails too,
     leave the text selected and say so. The text box lives inside the dialog (the rest is inert). */
  function copyText(text, done) {
    function old() {
      box.value = text; box.hidden = false; box.focus(); box.select();
      var ok = false;
      try { ok = document.execCommand("copy"); } catch (e) {}
      if (ok) { box.hidden = true; status.textContent = done; }
      else status.textContent = L.manual;
    }
    box.hidden = true;
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(function () { status.textContent = done; }, old);
    else old();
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
    msg = el("button", "btn btn--ghost", L.msg);
    msg.type = "button";
    box = el("textarea", "correo__texto");
    box.readOnly = true; box.rows = 8; box.hidden = true;
    box.setAttribute("aria-label", L.msg);
    app = el("a", "btn btn--ghost", L.app);
    app.setAttribute("data-correo-directo", "");
    status = el("p", "correo__estado");
    status.setAttribute("role", "status");
    var x = el("button", "correo__cerrar", L.close);
    x.type = "button";
    [h, addr, gmail, copy, msg, app, status, box, x].forEach(function (n) { d.appendChild(n); });
    document.body.appendChild(d);
    x.addEventListener("click", function () { d.close(); });
    d.addEventListener("click", function (e) { if (e.target === d) d.close(); });
    copy.addEventListener("click", function () { copyText(addr.textContent, L.copied); });
    msg.addEventListener("click", function () { copyText(message, L.msgCopied); });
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
    var su = q.get("subject") || "", body = q.get("body") || "";
    msg.hidden = !su && !body; // a bare address link has no message to copy
    message = L.para + to + "\n" + L.asunto + su + "\n\n" + body.replace(/\r\n/g, "\n");
    status.textContent = ""; box.hidden = true;
    d.showModal();
  });
})();
