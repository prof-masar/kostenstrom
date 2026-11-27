/** Kurzer Einflug eines Betrags vom Beleg in ein Feld. Kein Tracking. */
import { formatEur } from "./format.js";
import { bewerteZug } from "./belege.js";

const DAUER = 480;

export function bewegungReduziert() {
  return document.body.classList.contains("reduced")
    || (typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches);
}

export function leseMarke(el) {
  if (!el || !el.dataset) return null;
  const art = el.dataset.zugArt;
  if (!art) return null;
  const wertRoh = el.dataset.zugWert;
  const wert = wertRoh === "" || wertRoh == null ? null : Number(wertRoh);
  return {
    art,
    feld: el.dataset.zugFeld || null,
    wert: Number.isFinite(wert) ? wert : wertRoh,
    label: el.dataset.zugLabel || el.textContent.trim(),
    hinweis: el.dataset.zugHinweis || "",
    rolle: el.dataset.zugRolle || "",
  };
}

/**
 * Fliegt den sichtbaren Text von vonEl nach nachEl, dann fertig().
 * Dauer unter 0,6 s. Bei prefers-reduced-motion sofort fertig.
 */
export function fliegen(vonEl, nachEl, text, fertig) {
  const done = () => { if (typeof fertig === "function") fertig(); };
  if (bewegungReduziert() || !vonEl || !nachEl) {
    done();
    return;
  }
  const a = vonEl.getBoundingClientRect();
  const b = nachEl.getBoundingClientRect();
  if (a.width === 0 || b.width === 0) {
    done();
    return;
  }
  const ghost = document.createElement("div");
  ghost.className = "zug-geist";
  ghost.setAttribute("aria-hidden", "true");
  ghost.textContent = text;
  ghost.style.left = `${a.left}px`;
  ghost.style.top = `${a.top}px`;
  ghost.style.minWidth = `${Math.max(a.width, 40)}px`;
  document.body.appendChild(ghost);
  const dx = (b.left + b.width / 2) - (a.left + a.width / 2);
  const dy = (b.top + b.height / 2) - (a.top + a.height / 2);
  let beendet = false;
  const ende = () => {
    if (beendet) return;
    beendet = true;
    ghost.remove();
    done();
  };
  try {
    const anim = ghost.animate(
      [
        { transform: "translate(0,0) scale(1)", opacity: 1 },
        { transform: `translate(${dx}px, ${dy}px) scale(0.86)`, opacity: 1 },
      ],
      { duration: DAUER, easing: "cubic-bezier(.22,.7,.2,1)", fill: "forwards" }
    );
    anim.onfinish = ende;
    setTimeout(ende, DAUER + 80);
  } catch {
    ende();
  }
}

/** Kurzes Zurückfedern, wenn der Wert nicht in die Kette darf. */
export function abweisen(vonEl, nachEl, fertig) {
  const done = () => { if (typeof fertig === "function") fertig(); };
  if (bewegungReduziert() || !vonEl) {
    vonEl && vonEl.classList.add("zug-abgewiesen");
    setTimeout(() => vonEl && vonEl.classList.remove("zug-abgewiesen"), 400);
    done();
    return;
  }
  const a = vonEl.getBoundingClientRect();
  const ghost = document.createElement("div");
  ghost.className = "zug-geist zug-geist-nein";
  ghost.setAttribute("aria-hidden", "true");
  ghost.textContent = vonEl.textContent.trim();
  ghost.style.left = `${a.left}px`;
  ghost.style.top = `${a.top}px`;
  ghost.style.minWidth = `${Math.max(a.width, 40)}px`;
  document.body.appendChild(ghost);
  let dx = 0, dy = -18;
  if (nachEl) {
    const b = nachEl.getBoundingClientRect();
    dx = ((b.left + b.width / 2) - (a.left + a.width / 2)) * 0.28;
    dy = ((b.top + b.height / 2) - (a.top + a.height / 2)) * 0.28;
  }
  let beendet = false;
  const ende = () => {
    if (beendet) return;
    beendet = true;
    ghost.remove();
    done();
  };
  try {
    const anim = ghost.animate(
      [
        { transform: "translate(0,0)", opacity: 1 },
        { transform: `translate(${dx}px, ${dy}px)`, opacity: 1, offset: 0.45 },
        { transform: "translate(0,0)", opacity: 1 },
      ],
      { duration: 420, easing: "ease-in-out" }
    );
    anim.onfinish = ende;
    setTimeout(ende, 500);
  } catch {
    ende();
  }
}

export function formatZugWert(wert) {
  if (typeof wert === "number" && Number.isFinite(wert)) return formatEur(wert);
  return String(wert ?? "");
}

/**
 * Bindet Antippen, Ziehen (Zeiger) und Tastatur an markierte Belegstellen.
 * sucheFeld(name) liefert das Ziel-Input (Bezug: data-feld, BÜB: data-bueb).
 * onSetzen(feld, wert, el) schreibt den Wert.
 * onHinweis(text, grund) zeigt den sanften Hinweis.
 */
export function bindeZug({ sucheFeld, aktivesFeld, onSetzen, onHinweis, onAktiv }) {
  const marks = [...document.querySelectorAll("[data-zug-art]")];
  let drag = null;

  function zielUnter(x, y) {
    const el = document.elementFromPoint(x, y);
    if (!el) return null;
    const inp = el.closest("input[data-feld], input[data-bueb]");
    if (inp) return inp;
    const wrap = el.closest("tr, .feld-wrap");
    return wrap ? wrap.querySelector("input[data-feld], input[data-bueb]") : null;
  }

  function feldName(inp) {
    if (!inp) return null;
    return inp.dataset.feld || inp.dataset.bueb || null;
  }

  function anwenden(markEl, explizitesFeld, pointer) {
    const marke = leseMarke(markEl);
    const geplant = explizitesFeld || marke.feld || aktivesFeld();
    const pr = bewerteZug(marke, geplant);
    const ziel = sucheFeld(pr.ok ? pr.feld : geplant) || sucheFeld(aktivesFeld());
    if (!pr.ok) {
      abweisen(markEl, ziel, () => onHinweis(pr.hinweis, pr.grund || "nein"));
      return;
    }
    const text = formatZugWert(pr.wert);
    const nach = sucheFeld(pr.feld) || ziel;
    if (nach && onAktiv) onAktiv(feldName(nach));
    fliegen(markEl, nach || markEl, text, () => onSetzen(pr.feld, pr.wert, nach));
  }

  marks.forEach((el) => {
    el.setAttribute("tabindex", el.getAttribute("tabindex") || "0");
    if (!el.getAttribute("role")) el.setAttribute("role", "button");

    el.addEventListener("click", (ev) => {
      if (el._zugZog) { el._zugZog = false; ev.preventDefault(); return; }
      ev.preventDefault();
      anwenden(el, aktivesFeld());
    });

    el.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter" || ev.key === " ") {
        ev.preventDefault();
        anwenden(el, aktivesFeld());
      }
    });

    el.addEventListener("pointerdown", (ev) => {
      if (ev.button != null && ev.button !== 0) return;
      drag = {
        el,
        x: ev.clientX,
        y: ev.clientY,
        zog: false,
        ghost: null,
        pid: ev.pointerId,
      };
      try { el.setPointerCapture(ev.pointerId); } catch {}
    });

    el.addEventListener("pointermove", (ev) => {
      if (!drag || drag.el !== el) return;
      const dx = ev.clientX - drag.x;
      const dy = ev.clientY - drag.y;
      if (!drag.zog && (dx * dx + dy * dy) < 36) return;
      if (!drag.zog) {
        drag.zog = true;
        el._zugZog = true;
        const g = document.createElement("div");
        g.className = "zug-geist zug-geist-drag";
        g.textContent = el.textContent.trim();
        g.setAttribute("aria-hidden", "true");
        document.body.appendChild(g);
        drag.ghost = g;
      }
      if (drag.ghost) {
        drag.ghost.style.left = `${ev.clientX + 8}px`;
        drag.ghost.style.top = `${ev.clientY + 8}px`;
      }
    });

    const endeStand = (ev) => {
      if (!drag || drag.el !== el) return;
      const zog = drag.zog;
      const g = drag.ghost;
      if (g) g.remove();
      const x = ev.clientX, y = ev.clientY;
      drag = null;
      try { el.releasePointerCapture(ev.pointerId); } catch {}
      if (!zog) return;
      el._zugZog = true;
      setTimeout(() => { el._zugZog = false; }, 50);
      const inp = zielUnter(x, y);
      anwenden(el, feldName(inp));
    };
    el.addEventListener("pointerup", endeStand);
    el.addEventListener("pointercancel", () => {
      if (drag && drag.el === el) {
        if (drag.ghost) drag.ghost.remove();
        drag = null;
      }
    });
  });

  return { marks };
}

