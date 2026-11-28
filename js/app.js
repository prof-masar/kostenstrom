import { FALL } from "./daten.js";
import { formatEur, formatPct, parseBetrag, fromCents, cents, gleicheCents, formatEinstandJeZeile } from "./format.js";
import { ustAufNvp, preisAmpel, UST_PROZENT, verteileProzent, prozenteSumme } from "./kalkulation.js";
import { belegeBezug, belegeArten, belegArtenFuer, bewerteZug, pruefeBelegsummen } from "./belege.js";
import { renderRechnung, renderBelegStapel, belegTitelKurz } from "./beleg-sicht.js";
import { bindeZug, formatZugWert } from "./zug.js";
import {
  STATIONEN, STATION_TITEL, HAUPTSTELLEN, STELLEN_ALLE, HILFSSTELLEN,
  laden, speichern, loeschen,
  istFreigegeben, sperrGrund, hinweisStationOffen, offeneMaterialien,
  bezugAbschliessen, loesungBezug, pruefeBezug, naechstesOffenesMaterial,
  istBezugKurz, ketteZeilenFuer,
  artenAbschliessen, loesungArten, ART_SOLL,
  buebSollVon, pruefeBuebZeile, buebZeileHinweis, buebSpaltenSumme,
  stellenAbschliessen, loesungStellen, pruefeStellen,
  loesungPreise, monatsErgebnis, traegerAbschliessen, produktKalkulation,
  sollKette,
} from "./stand.js";
import {
  istGleichFeld, pruefeGleichFeld, sollKetteMaterial, gleichBuebErgebnis,
  formatZaehlSchritt,
} from "./gleich.js";

const STELLEN_NAME = {
  energie: "Energie",
  fuhrpark: "Fuhrpark",
  einkauf_lager: "Einkauf / Lager",
  backstube: "Backstube",
  verwaltung: "Verwaltung",
  verkauf: "Verkauf",
};
const STELLEN_FARBE = {
  energie: "var(--energie)",
  fuhrpark: "var(--fuhr)",
  einkauf_lager: "var(--lager)",
  backstube: "var(--back)",
  verwaltung: "var(--verw)",
  verkauf: "var(--verk)",
};
const KETTE_ZEILEN = [
  ["listeneinkaufspreis", "Listeneinkaufspreis"],
  ["rabatt", "− Lieferantenrabatt"],
  ["rabattierter_preis", "= rabattierter Preis"],
  ["fakturenspesen", "+ Fakturenspesen"],
  ["zielpreis", "= Zielpreis (exkl. USt)"],
  ["skonto", "− Skonto"],
  ["kassapreis", "= Kassapreis"],
  ["eigene_bezugsspesen", "+ eigene Bezugsspesen"],
  ["einstandspreis", "= Einstandspreis"],
];
let stand = laden();
let ui = {
  ansicht: "schueler", // or lehrer
  materialId: stand.bezugMaterial && stand.bezug[stand.bezugMaterial] ? stand.bezugMaterial : FALL.materialien[0].id,
  stellenZeile: FALL.bab.primaer[0].kostenart_id,
  stellenPhase: "primaer", // primaer | umlage | saetze
  artenPhase: "bueb",
  aktivesBuebSpalte: "kosten",
  zeileBelegOffen: null,
  umlageId: FALL.bab.umlagen[0].von,
  belegWahl: null,
  meldung: null,
  animSkip: false,
  aktivesFeld: null,
  zugHinweis: null,
  artenBeleg: "beleg-lohn",
  reducedMotion: false,
};

const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

function save() { speichern(stand); }
function $(sel, el = document) { return el.querySelector(sel); }

function sterneHtml(n) {
  const v = Number(n) || 0;
  let s = "";
  for (let i = 1; i <= 3; i++) {
    if (v >= i) s += "★";
    else if (v >= i - 0.5) s += "½";
    else s += "☆";
  }
  return `<span class="sterne" title="Sterne dieser Station">${s}</span>`;
}

function hinten(msg, typ = "info") {
  ui.meldung = { text: msg, typ };
}

function kopf(station) {
  const kurz = { start: "Überblick", bezug: "Bezug", arten: "Arten", stellen: "Stellen", traeger: "Träger", ende: "Ergebnis" };
  const pills = STATIONEN.map((id) => {
    const on = stand.station === id && ui.ansicht === "schueler";
    const done = stand.stationFertig[id];
    const locked = !istFreigegeben(stand, id);
    const cls = ["pill", on ? "on" : "", done && !on ? "done" : "", locked ? "locked" : ""].filter(Boolean).join(" ");
    return `<button type="button" class="${cls}" data-go="${id}" title="${STATION_TITEL[id]}">${kurz[id]}</button>`;
  }).join("");
  return `<header class="top">
    <div class="brand"><h1>Kostenstrom</h1><span class="sub">Sonnberg · November</span></div>
    <nav class="pills" aria-label="Stationen">${pills}</nav>
    <div class="top-actions">
      ${sterneHtml(stand.sterne[station] ?? 3)}
      <span class="xp">${stand.xp} XP</span>
      <span class="entwurf">v1</span>
      <button type="button" class="ghost" id="btnLese" aria-pressed="${document.body.classList.contains("lese")}">Lesemodus</button>
      ${ui.ansicht === "lehrer" ? `<button type="button" class="ghost" id="btnSchueler">Zur Schüleransicht</button>` : `<button type="button" class="ghost" id="btnLehrer">Lehrkraft</button>`}
    </div>
  </header>`;
}

function fuss() {
  return `<p class="fuss-klein">Kein Tracking. Der Stand bleibt nur in diesem Browser. Erfundener Beispielbetrieb.</p>`;
}

function actions(html) {
  return `<div class="actions">${html}</div>`;
}

function aktionsleisteHoehe() {
  const leiste = document.querySelector("main.inhalt > .actions");
  return leiste ? Math.ceil(leiste.getBoundingClientRect().height) : 0;
}

function reserviereAktionsleiste() {
  const layout = document.querySelector(".arten-bueb-layout");
  const leiste = document.querySelector("main.inhalt > .actions");
  if (!layout || !leiste) {
    document.documentElement.style.removeProperty("scroll-padding-bottom");
    return 0;
  }
  const h = aktionsleisteHoehe();
  layout.style.paddingBottom = `${h}px`;
  document.documentElement.style.scrollPaddingBottom = `${h}px`;
  return h;
}

function scrolleFreiVonLeiste(el) {
  if (!el) return;
  const leisteH = reserviereAktionsleiste();
  const r = el.getBoundingClientRect();
  const sichtUnten = window.innerHeight - leisteH;
  let sichtOben = 0;
  if (window.matchMedia("(max-width: 900px)").matches) {
    const kopf = document.querySelector(".arten-bueb-layout .arbeitskopf");
    const msg = document.querySelector(".arten-bueb-layout .meldung");
    if (kopf) sichtOben = Math.max(sichtOben, kopf.getBoundingClientRect().bottom);
    if (msg) sichtOben = Math.max(sichtOben, msg.getBoundingClientRect().bottom);
    sichtOben = Math.max(0, sichtOben);
  }
  const sichtH = Math.max(0, sichtUnten - sichtOben);
  let dy = 0;
  if (r.height <= sichtH) {
    if (r.bottom > sichtUnten) dy = r.bottom - sichtUnten;
    if (r.top - dy < sichtOben) dy = r.top - sichtOben;
  } else {
    dy = r.top - sichtOben;
  }
  if (Math.abs(dy) >= 1) window.scrollBy({ top: dy, left: 0, behavior: "instant" });
}

const STATION_KURZ = { start: "Überblick", bezug: "Bezug", arten: "Arten", stellen: "Stellen", traeger: "Träger", ende: "Ergebnis" };

function fluss() {
  const erledigt = STATIONEN.filter((id) => stand.stationFertig[id]).length;
  const aktuell = STATION_KURZ[stand.station] || "";
  const items = STATIONEN.map((id) => {
    const on = stand.station === id;
    const done = !!stand.stationFertig[id];
    const cls = ["seg", on ? "on" : "", done ? "done" : ""].filter(Boolean).join(" ");
    return `<li class="${cls}"><button type="button" data-go="${id}" aria-current="${on ? "step" : "false"}">${STATION_KURZ[id]}</button></li>`;
  }).join("");
  return `<nav class="station-fortschritt" aria-label="Fortschritt: ${aktuell}, ${erledigt} von ${STATIONEN.length} erledigt">
    <ol>${items}</ol>
  </nav>`;
}

function render() {
  brichGleichLauf();
  const root = document.getElementById("app");
  document.body.classList.toggle("lehrer", ui.ansicht === "lehrer");
  document.body.classList.toggle("beamer", !!stand.beamer);
  document.body.classList.toggle("reduced", !!(reduced || ui.reducedMotion));
  if (ui.ansicht === "lehrer") {
    root.innerHTML = kopf(stand.station) + fluss() + renderLehrer() + fuss();
  } else {
    const view = {
      start: renderStart,
      bezug: renderBezug,
      arten: renderArten,
      stellen: renderStellen,
      traeger: renderTraeger,
      ende: renderEnde,
    }[stand.station] || renderStart;
    const mitFuss = stand.station === "start" || stand.station === "ende";
    root.innerHTML = kopf(stand.station) + fluss() + view() + (mitFuss ? fuss() : "");
  }
  bind();
}

function renderStart() {
  return `
  <section class="szene-app">
    <img src="assets/baeckerei_aquarell_weit.jpg" alt="Aquarell der Backstube, Brot und eine angeschnittene Sachertorte.">
    <div class="overlay">
      <p class="kicker">Ein Monat Kostenrechnung</p>
      <h2>Vom Mehlsack bis zum Gewinn</h2>
      <p>${FALL.ui_texte.start}</p>
    </div>
  </section>
  <main class="inhalt">
    <div class="stationen-grid">
      ${[
        ["1", "Bezugskalkulation", "Was kostet das Mehl, wenn es in der Backstube steht?", formatEur(FALL.summen.fertigungsmaterial, { withEuro: true })],
        ["2", "Kostenarten", "Welche Beträge sind Kosten? Die Spende bleibt außen.", formatEur(FALL.summen.selbstkosten, { withEuro: true })],
        ["3", "Kostenstellen", "Schieb die Anteile. Dann die Hilfsstellen umlegen.", "20 · 50 · 20 · 10 %"],
        ["4", "Träger und Preis", "Tippe einen Nettopreis. Grün ist Gewinn, rot ist Verlust.", "Plan " + formatEur(FALL.summen.plan_betriebsergebnis, { withEuro: true })],
      ].map(([nr, t, p, a]) => `<div class="st-card" style="cursor:default"><div class="nr">${nr}</div><h3>${t}</h3><p>${p}</p><div class="amt">${a}</div></div>`).join("")}
    </div>
    ${actions(`<button type="button" class="btn" id="btnStart">Fall starten</button>`)}
  </main>`;
}

function zugHinweisHtml() {
  if (!ui.zugHinweis) return "";
  const cls = ui.zugHinweis.grund === "ust" || ui.zugHinweis.grund === "brutto" || ui.zugHinweis.grund === "nein" ? " nein" : "";
  return `<div class="zug-hinweis${cls}" role="status">${ui.zugHinweis.text}</div>`;
}

function erstesLeeresFeld(sel) {
  const els = [...document.querySelectorAll(sel)];
  const leer = els.find((el) => String(el.value || "").trim() === "");
  return (leer && (leer.dataset.feld || leer.dataset.bueb)) || (els[0] && (els[0].dataset.feld || els[0].dataset.bueb)) || null;
}

function markiereAktivesFeld() {
  document.querySelectorAll("tr.feld-aktiv").forEach((tr) => tr.classList.remove("feld-aktiv"));
  if (!ui.aktivesFeld) return;
  const inp = document.querySelector(`[data-feld="${ui.aktivesFeld}"]`) || document.querySelector(`input[data-bueb-id="${ui.aktivesFeld}"][data-bueb-spalte="${ui.aktivesBuebSpalte || "kosten"}"]`) || document.querySelector(`[data-bueb="${ui.aktivesFeld}"]`);
  if (inp) {
    const tr = inp.closest("tr");
    if (tr) tr.classList.add("feld-aktiv");
  }
}

function renderBezug() {
  const m = FALL.materialien.find((x) => x.id === ui.materialId);
  const st = stand.bezug[m.id];
  const werte = { ...(st.werte || {}) };
  const tabs = FALL.materialien.map((x) =>
    `<button type="button" class="pill${x.id === m.id ? " on" : ""}${stand.bezug[x.id].fertig ? " done" : ""}" data-mat="${x.id}">${x.name}</button>`
  ).join("");
  const zeilenDef = ketteZeilenFuer(m);
  const kurz = istBezugKurz(m);
  const test = pruefeBezug(stand, m.id, werte);
  if (!ui.aktivesFeld || !zeilenDef.some(([k]) => k === ui.aktivesFeld)) {
    const leer = zeilenDef.find(([k]) => werte[k] == null || werte[k] === "");
    ui.aktivesFeld = leer ? leer[0] : zeilenDef[0][0];
  }
  const zeilen = zeilenDef.map(([k, lab]) => {
    const val = werte[k] ?? "";
    const show = formatEingabe(val);
    const cls = test.ok.includes(k) ? "ok" : test.falsch.includes(k) ? "bad" : "";
    const haken = test.ok.includes(k) ? `<span class="haken" aria-hidden="true">✓</span>` : "";
    const istGleich = !!istGleichFeld(k, m);
    const aktiv = ui.aktivesFeld === k ? " feld-aktiv" : "";
    const klassen = [aktiv.trim(), istGleich ? "gleich-zeile" : ""].filter(Boolean).join(" ");
    const labHtml = (lab.startsWith("=") || lab.startsWith("−") || lab.startsWith("+"))
      ? `<span class="${lab.startsWith("=") ? "gleich-label" : "rechenzeichen"}">${lab}</span>`
      : lab;
    const gleichBtn = istGleich
      ? `<button type="button" class="btn-gleich" data-gleich-btn="${k}" aria-label="${lab} rechnen">=</button>`
      : "";
    return `<tr class="${klassen}" data-kette-zeile="${k}"><td>${labHtml}</td><td class="r"><span class="feld-wrap"><input inputmode="decimal" class="${cls}" data-feld="${k}" value="${show}" aria-label="${lab}">${gleichBtn}${haken}</span></td></tr>`;
  }).join("");
  const meldung = ui.meldung && String(ui.meldung.text || "").trim() ? `<div class="meldung ${ui.meldung.typ}">${ui.meldung.text}</div>` : "";
  const fertigAlle = FALL.materialien.every((x) => stand.bezug[x.id].fertig);
  const naechste = naechstesOffenesMaterial(stand, m.id);
  const weiterBtn = fertigAlle
    ? `<button type="button" class="btn" data-go="arten" id="btnBezugWeiter">Weiter zu den Kostenarten</button>`
    : (st.fertig && naechste
      ? `<button type="button" class="btn" id="btnBezugWeiterMaterial">Weiter zu ${naechste.name}</button>`
      : `<button type="button" class="btn ghost" id="btnBezugWeiterHint">Weiter zu den Kostenarten</button>`);
  const aktion = actions(`
      <button type="button" class="btn" id="btnPruefeBezug">Kette prüfen</button>
      ${weiterBtn}
    `);
  const stempel = st.fertig ? `<div class="stempel-stimmt${ui.spieleOk ? " anim" : " ruhe"}" aria-hidden="true">Stimmt</div>` : "";
  const pack = belegeBezug(m.id);
  const klappTitel = pack.docs[0] ? `${pack.docs[0].titel} ${pack.docs[0].lieferant.name}` : "Rechnung";
  const belegeHtml = renderBelegStapel(pack.docs, { klappTitel, offen: true });
  return `<main class="inhalt">
    <h2 style="font-family:'Playfair Local',Georgia,serif;margin:8px 0 2px">Bezugskalkulation</h2>
    <p class="muted bezug-intro">${kurz
      ? "Bei dieser Lieferung steht der Einstandspreis schon gold auf dem Beleg. Tippe ihn an oder zieh ihn in die Kette."
      : "Goldene Beträge auf der Rechnung tippen oder in das aktive Feld ziehen. Eintippen geht auch. Rechne selbst oder tippe auf =. Endzeile: <strong>Einstandspreis</strong>."}</p>
    <div class="pills" style="margin:6px 0">${tabs}</div>
    <div class="bezug-layout">
      <div class="beleg-spalte">
        ${belegeHtml}
        ${zugHinweisHtml()}
      </div>
      <div class="card kette bezug-kette${ui.spieleOk ? " just-ok" : ""}">
        ${stempel}
        <h3>${m.name}${m.menge && m.einheit !== "Lieferung" ? `, ${formatEur(m.menge, { minDecimals: 0, maxDecimals: 0 })} ${m.einheit}` : ""}</h3>
        <p class="muted" style="font-size:12.5px;margin:0 0 4px">${kurz
      ? "Nur der Einstandspreis fehlt noch. USt bleibt draußen."
      : (m.lieferbedingung === "frei Haus"
        ? "Mengenrabatt, Zustellung frei Haus, kein Skonto. USt nicht in die Kette."
        : "Aktives Feld ist gold unterlegt. USt nicht in die Kette. Rabatt und Skonto vom Hundert. Fakturenspesen vor dem Skonto, eigene Bezugsspesen nach dem Kassapreis.")}</p>
        <table class="kette-tbl kette-kompakt"><thead><tr><th>Zeile</th><th class="r">€</th></tr></thead><tbody>${zeilen}</tbody></table>
        ${meldung}
        ${st.fertig ? `<div class="meldung ok">Einstandspreis ${formatEur(m.kette.einstandspreis, { withEuro: true })}${formatEinstandJe(m) ? `<br>${formatEinstandJe(m)}` : ""}</div>` : ""}
        ${fertigAlle ? `<div class="meldung ok">Alle Lieferungen sitzen. Fertigungsmaterial insgesamt ${formatEur(FALL.summen.fertigungsmaterial, { withEuro: true })}.</div>` : ""}
      </div>
      ${aktion}
    </div>
  </main>`;
}

function buebKartenWert(mapName, id) {
  return formatEingabe((stand.arten[mapName] || {})[id]);
}

const BUEB_ART_KURZ = {
  fertigungsmaterial: "Fertigungsmaterial",
  hilfsstoffe: "Hilfsstoffe",
  fertigungslohn: "Fertigungslöhne",
  hilfsloehne: "Hilfslöhne",
  gehaelter: "Gehälter",
  energie: "Energie",
  miete: "Miete",
  kalk_afa: "Abschreibung",
  kalk_zinsen: "Zinsen",
  kalk_unternehmerlohn: "Unternehmerlohn",
  werbung: "Werbung",
  fuhrpark_betrieb: "Fuhrpark",
  spende: "Spende",
};

function formatBuebSumme(centsWert, hatWert) {
  return hatWert ? formatEur(fromCents(centsWert)) : "";
}

function buebSummeHtml(paket) {
  const s = buebSpaltenSumme(paket);
  const aufwand = formatEur(fromCents(s.aufwand));
  return `<tr class="sum bueb-summe">
      <td class="col-konto"></td>
      <td>Summe</td>
      <td class="r" data-bueb-summe="aufwand">${aufwand}</td>
      <td class="r col-unv" data-bueb-summe="unveraendert">${formatBuebSumme(s.sum.unveraendert, s.hat.unveraendert)}</td>
      <td class="r col-pm" data-bueb-summe="minus">${formatBuebSumme(s.sum.minus, s.hat.minus)}</td>
      <td class="r col-pm" data-bueb-summe="plus">${formatBuebSumme(s.sum.plus, s.hat.plus)}</td>
      <td class="r" data-bueb-summe="kosten">${formatBuebSumme(s.sum.kosten, s.hat.kosten)}</td>
      <td class="col-pruefe"></td>
      <td class="col-zeile-beleg"></td>
    </tr>`;
}

function aktualisiereBuebSumme() {
  const paket = sammelnBueb();
  Object.assign(stand.arten, paket);
  const s = buebSpaltenSumme(paket);
  const set = (spalte, text) => {
    const el = document.querySelector(`[data-bueb-summe="${spalte}"]`);
    if (el) el.textContent = text;
  };
  set("aufwand", formatEur(fromCents(s.aufwand)));
  set("unveraendert", formatBuebSumme(s.sum.unveraendert, s.hat.unveraendert));
  set("minus", formatBuebSumme(s.sum.minus, s.hat.minus));
  set("plus", formatBuebSumme(s.sum.plus, s.hat.plus));
  set("kosten", formatBuebSumme(s.sum.kosten, s.hat.kosten));
}

function buebEingabeAusDom(kostenartId) {
  const val = (spalte) => {
    const el = document.querySelector(`input[data-bueb-id="${kostenartId}"][data-bueb-spalte="${spalte}"]`);
    if (el) return el.value;
    const maps = { unveraendert: "buebUnveraendert", minus: "buebMinus", plus: "buebPlus", kosten: "buebKosten" };
    return (stand.arten[maps[spalte]] || {})[kostenartId];
  };
  return { unveraendert: val("unveraendert"), minus: val("minus"), plus: val("plus"), kosten: val("kosten") };
}

function renderArten() {
  const docs = belegeArten();
  if (!docs.some((d) => d.id === ui.artenBeleg)) ui.artenBeleg = "beleg-lohn";
  const aktivDoc = docs.find((d) => d.id === ui.artenBeleg) || docs[0];
  const zeileStand = stand.arten.zeileStand || {};
  const buebRows = FALL.kostenartenrechnung.bueb.map((r) => {
    const doc = belegArtenFuer(r.kostenart_id);
    const standZ = zeileStand[r.kostenart_id];
    const maps = { unveraendert: "buebUnveraendert", minus: "buebMinus", plus: "buebPlus", kosten: "buebKosten" };
    const eingabe = {
      unveraendert: (stand.arten.buebUnveraendert || {})[r.kostenart_id],
      minus: (stand.arten.buebMinus || {})[r.kostenart_id],
      plus: (stand.arten.buebPlus || {})[r.kostenart_id],
      kosten: (stand.arten.buebKosten || {})[r.kostenart_id],
    };
    const testZ = standZ ? pruefeBuebZeile(r, eingabe) : null;
    const istOk = standZ === "ok";
    const quelle = doc && doc.id === ui.artenBeleg ? " zeile-quelle" : "";
    const aktiv = ui.aktivesFeld === r.kostenart_id ? " feld-aktiv" : "";
    const titelKurz = doc ? belegTitelKurz(doc) : "Beleg";
    const clsFuer = (spalte, show) => {
      if (!standZ || !testZ) return "";
      if (standZ === "ok") return (spalte === "kosten" || String(show || "").trim()) ? "ok" : "";
      if (testZ.falsch.includes(spalte) || testZ.fehlt.includes(spalte)) return "bad";
      return "";
    };
    const feld = (spalte, label) => {
      const show = buebKartenWert(maps[spalte], r.kostenart_id);
      const cls = clsFuer(spalte, show);
      const buebAttr = spalte === "kosten" ? ` data-bueb="${r.kostenart_id}" data-gleich="bueb"` : "";
      return `<input inputmode="decimal" class="${cls}" data-bueb-id="${r.kostenart_id}" data-bueb-spalte="${spalte}"${buebAttr} value="${show}" aria-label="${label} ${r.bezeichnung}">`;
    };
    const belegOffen = ui.zeileBelegOffen === r.kostenart_id;
    const artKurz = BUEB_ART_KURZ[r.kostenart_id] || r.bezeichnung;
    return `<tr class="bueb-daten${aktiv}${quelle}" data-bueb-zeile="${r.kostenart_id}" data-bueb-beleg="${doc ? doc.id : ""}">
      <td class="col-konto">${r.konto}</td>
      <td title="${r.bezeichnung}">
        ${artKurz}
        <button type="button" class="beleg-zeile-btn" data-zeige-beleg="${doc ? doc.id : ""}" data-zeige-zeile="${r.kostenart_id}" aria-expanded="${belegOffen ? "true" : "false"}">Beleg: ${titelKurz}</button>
      </td>
      <td class="r" data-gleich-zelle="aufwand" data-label="Aufwand">${formatEur(r.aufwand)}</td>
      <td class="r col-unv" data-label="unverändert">${feld("unveraendert", "Unverändert")}</td>
      <td class="r col-pm" data-gleich-zelle="minus" data-label="−">${feld("minus", "Abgrenzung minus")}</td>
      <td class="r col-pm" data-gleich-zelle="plus" data-label="+">${feld("plus", "Abgrenzung plus")}</td>
      <td class="r" data-label="Kosten"><span class="feld-wrap">${feld("kosten", "Kosten")}<button type="button" class="btn-gleich" data-gleich-bueb-btn="${r.kostenart_id}" aria-label="Kosten ${r.bezeichnung} rechnen">=</button></span></td>
      <td class="col-pruefe"><button type="button" class="btn${istOk ? "" : " ghost"} btn-zeile-pruefe${istOk ? " ok" : ""}" data-pruefe-zeile="${r.kostenart_id}" aria-label="Zeile ${r.bezeichnung} prüfen"><span class="pruefe-haken" aria-hidden="true">✓</span><span class="pruefe-label">${istOk ? "✓" : "prüfen"}</span></button></td>
      <td class="col-zeile-beleg">${doc ? `<div class="zeile-beleg-fach${belegOffen ? " offen" : ""}"><div class="beleg-stapel">${renderRechnung(doc)}</div></div>` : ""}</td>
    </tr>`;
  }).join("");
  const meldung = ui.meldung && String(ui.meldung.text || "").trim() ? `<div class="meldung ${ui.meldung.typ}">${ui.meldung.text}</div>` : "";
  const artenAktion = actions(`
      <button type="button" class="btn" id="btnPruefeArten">BÜB prüfen</button>
      ${stand.arten.fertig ? `<button type="button" class="btn" data-go="stellen">Weiter zu den Kostenstellen</button>` : `<button type="button" class="btn ghost" id="btnArtenHint">Weiter zu den Kostenstellen</button>`}
    `);
  const buebStempel = stand.arten.fertig ? `<div class="stempel-stimmt${ui.spieleOk ? " anim" : " ruhe"}" aria-hidden="true">Stimmt</div>` : "";
  const tabs = docs.map((d) =>
    `<button type="button" class="beleg-tab${d.id === aktivDoc.id ? " on" : ""}" data-arten-beleg="${d.id}">${belegTitelKurz(d)}</button>`
  ).join("");
  const buebCard = `<div class="arten-bueb-layout">
    <div class="beleg-spalte">
      <div class="beleg-tabs" role="tablist" aria-label="Belege">${tabs}</div>
      <details class="beleg-klapp" open>
        <summary>${belegTitelKurz(aktivDoc)}</summary>
        <div class="beleg-stapel beleg-hervor">${renderRechnung(aktivDoc)}</div>
      </details>
      ${zugHinweisHtml()}
    </div>
    <div class="card kette${ui.spieleOk ? " just-ok" : ""}">
      ${buebStempel}
      <div class="arbeitskopf">
        <div>
          <h3>Betriebsüberleitungsbogen</h3>
          <p class="muted bueb-intro" style="font-size:12.5px;margin:0">Klick den Beleg zur Zeile. Unverändert oder Abgrenzung (− raus, + hinein), dann Zeile oder Bogen prüfen.</p>
        </div>
      </div>
      ${meldung}
      <div class="bueb-tbl-wrap">
      <table class="kette-tbl kette-kompakt bueb-tbl">
        <thead><tr><th class="col-konto">Konto</th><th>Art</th><th class="r">Aufwand</th><th class="r col-unv" title="unverändert">unver.</th><th class="r col-pm">−</th><th class="r col-pm">+</th><th class="r">Kosten</th><th class="col-pruefe"><span class="sr-only">Zeile prüfen</span></th><th class="col-zeile-beleg"><span class="sr-only">Beleg</span></th></tr></thead>
        <tbody>${buebRows}
          ${buebSummeHtml(stand.arten)}
        </tbody>
      </table>
      </div>
    </div>
  </div>`;
  return `<main class="inhalt">
    <div class="zeile-kopf">
      <div>
        <h2 style="font-family:'Playfair Local',Georgia,serif;margin:4px 0">Kostenartenrechnung</h2>
        <p class="muted" style="margin:0">Welche Beträge sind Kosten? Unverändert übernehmen, oder abgrenzen: neutral raus, kalkulatorisch hinein.</p>
      </div>
    </div>
    ${buebCard}
    ${artenAktion}
  </main>`;
}

function pctEingabe(rowId, stellenMap, betrag) {
  // stellenMap is {modus, stellen} or we derive pct from euros
}

function renderStellen() {
  const ph = ui.stellenPhase;
  const loes = loesungStellen();
  const primaer = stand.stellen.primaer || {};
  const kurzName = {
    kalk_afa: "Abschreibung",
    kalk_zinsen: "Zinsen",
    kalk_unternehmerlohn: "Unternehmerlohn",
    fuhrpark_betrieb: "Fuhrpark",
    hilfsstoffe: "Hilfsstoffe",
    hilfsloehne: "Hilfslöhne",
    gehaelter: "Gehälter",
    energie: "Energie",
    miete: "Miete",
    werbung: "Werbung",
  };
  const list = FALL.bab.primaer.map((row) => {
    const done = primaer[row.kostenart_id];
    return `<button type="button" class="liste-zeile${ui.stellenZeile===row.kostenart_id&&ph==="primaer"?" on":""}" data-zeile="${row.kostenart_id}">
      <strong>${kurzName[row.kostenart_id] || row.bezeichnung}</strong>
      <span class="muted">${formatEur(row.betrag)}${done ? " ✓" : ""}</span>
    </button>`;
  }).join("");
  let mitte = "";
  if (ph === "primaer") {
    const row = FALL.bab.primaer.find((r) => r.kostenart_id === ui.stellenZeile);
    const got = primaer[row.kostenart_id];
    const ziele = STELLEN_ALLE.filter((id) => Number(row.stellen[id]) !== 0 || (got?.stellen && Number(got.stellen[id])));
    const zieleShow = ziele.length ? ziele : STELLEN_ALLE;
    // default pct from current or from zeros
    let pct = {};
    if (got?.modus === "prozent") pct = { ...got.stellen };
    else if (got?.modus === "euro") {
      const b = cents(row.betrag);
      for (const id of STELLEN_ALLE) pct[id] = b ? Math.round((cents(got.stellen[id] || 0) / b) * 10000) / 100 : 0;
    } else {
      for (const id of STELLEN_ALLE) pct[id] = 0;
    }
    const sum = prozenteSumme(Object.fromEntries(zieleShow.map((id) => [id, pct[id] || 0])));
    const euros = Math.abs(sum - 100) < 0.05 ? verteileProzent(cents(row.betrag), Object.fromEntries(zieleShow.map((id) => [id, pct[id] || 0]))) : null;
    const sliders = zieleShow.map((id) => `
      <div class="slider-row">
        <label><span class="dot" style="background:${STELLEN_FARBE[id]};width:8px;height:8px;border-radius:50%;display:inline-block;margin-right:4px"></span>${STELLEN_NAME[id]}</label>
        <input type="range" min="0" max="100" step="1" value="${Math.round(pct[id] || 0)}" data-pct="${id}">
        <span class="pct">${Math.round(pct[id] || 0)}&nbsp;%</span>
        <span class="eur">${euros ? formatEur(fromCents(euros[id] || 0)) : "—"}</span>
      </div>`).join("");
    mitte = `<div class="card stelle-mitte">
      <h3>${row.bezeichnung} verteilen</h3>
      <p class="muted">${row.schluessel}</p>
      <p>Betrag: <strong>${formatEur(row.betrag, { withEuro: true })}</strong></p>
      ${sliders}
      <p style="font-weight:700;color:${Math.abs(sum-100)<0.05 ? "var(--ok)" : "var(--bad)"}">Summe ${formatEur(sum, { minDecimals: 0, maxDecimals: 1 }).replace(",0","")} %</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">
        <button type="button" class="btn ghost" id="btnVorschlag">Vorschlag laut Schlüssel</button>
        <button type="button" class="btn" id="btnZeileOk">Zeile übernehmen</button>
      </div>
    </div>`;
  } else if (ph === "umlage") {
    const u = FALL.bab.umlagen.find((x) => x.von === ui.umlageId);
    const got = (stand.stellen.umlagen || {})[u.von];
    let pct = {};
    if (got?.modus === "prozent") pct = { ...got.stellen };
    else if (got?.modus === "euro") {
      const b = cents(u.betrag);
      for (const id of HAUPTSTELLEN) pct[id] = b ? Math.round((cents(got.stellen[id] || 0) / b) * 10000) / 100 : 0;
    } else for (const id of HAUPTSTELLEN) pct[id] = 0;
    const sum = prozenteSumme(pct);
    const euros = Math.abs(sum - 100) < 0.05 ? verteileProzent(cents(u.betrag), pct) : null;
    const sliders = HAUPTSTELLEN.map((id) => `
      <div class="slider-row">
        <label>${STELLEN_NAME[id]}</label>
        <input type="range" min="0" max="100" step="1" value="${Math.round(pct[id] || 0)}" data-upct="${id}">
        <span class="pct">${Math.round(pct[id] || 0)}&nbsp;%</span>
        <span class="eur">${euros ? formatEur(fromCents(euros[id] || 0)) : "—"}</span>
      </div>`).join("");
    mitte = `<div class="card stelle-mitte">
      <h3>Umlage ${STELLEN_NAME[u.von]} · ${formatEur(u.betrag, { withEuro: true })}</h3>
      <p class="muted">${u.schluessel}</p>
      <div class="pills" style="margin-bottom:8px">${FALL.bab.umlagen.map((x)=>`<button type="button" class="pill${x.von===u.von?" on":""}" data-umlage="${x.von}">${STELLEN_NAME[x.von]}</button>`).join("")}</div>
      ${sliders}
      <p style="font-weight:700;color:${Math.abs(sum-100)<0.05 ? "var(--ok)" : "var(--bad)"}">Summe ${Math.round(sum)} %</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">
        <button type="button" class="btn ghost" id="btnUmlageVorschlag">Vorschlag laut Schlüssel</button>
        <button type="button" class="btn" id="btnUmlageOk">Umlage übernehmen</button>
      </div>
    </div>`;
  } else {
    const s = stand.stellen.saetze || {};
    mitte = `<div class="card stelle-mitte kette${ui.spieleOk ? " just-ok" : ""}">
      <h3>Zuschlagssätze rechnen</h3>
      <p class="muted">MGK durch Fertigungsmaterial, FGK durch Fertigungslohn, VwGK und VtGK durch die Herstellkosten.</p>
      <p>FM ${formatEur(FALL.summen.fertigungsmaterial, { withEuro: true })} · FL ${formatEur(FALL.summen.fertigungslohn, { withEuro: true })} · HK erhältst du, sobald die Umlage steht.</p>
      ${[["mgk","MGK %","Lager-GK / FM",20],["fgk","FGK %","Backstuben-GK / FL",50],["vwgk","VwGK %","Verwaltungs-GK / HK",20],["vtgk","VtGK %","Verkaufs-GK / HK",10]].map(([k,l,h,soll])=>{
        const raw = s[k]??"";
        const got = parseBetrag(raw);
        const istOk = got != null && gleicheCents(got, cents(soll));
        return `<p><label>${l} <span class="feld-wrap"><input inputmode="decimal" class="${istOk?"ok":""}" data-satz="${k}" value="${raw}" style="width:5rem;margin-left:8px" aria-label="${l}">${istOk?`<span class="haken" aria-hidden="true">✓</span>`:""}</span> <span class="muted">${h}</span></label></p>`;
      }).join("")}
      ${stand.stellen.fertig ? `<div class="stempel-stimmt${ui.spieleOk ? " anim" : " ruhe"}" aria-hidden="true">Stimmt</div>` : ""}
    </div>`;
  }
  const meldung = ui.meldung && String(ui.meldung.text || "").trim() ? `<div class="meldung ${ui.meldung.typ}">${ui.meldung.text}</div>` : "";
  return `<main class="inhalt">
    <h2 style="font-family:'Playfair Local',Georgia,serif;margin:8px 0 4px">Kostenstellenrechnung</h2>
    <p class="muted">${FALL.ui_texte.stellen}</p>
    <div class="pills" style="margin:8px 0">
      <button type="button" class="pill${ph==="primaer"?" on":""}" data-phase="primaer">1. Verteilen</button>
      <button type="button" class="pill${ph==="umlage"?" on":""}" data-phase="umlage">2. Hilfsstellen umlegen</button>
      <button type="button" class="pill${ph==="saetze"?" on":""}" data-phase="saetze">3. Zuschlagssätze</button>
    </div>
    <div class="grid-3 stellen-layout">
      <div class="card gk-karte"><h3>Gemeinkosten ${formatEur(FALL.summen.gemeinkosten, { withEuro: true })}</h3><div class="gk-scroll">${list}</div></div>
      ${mitte}
      <div class="card ziel-karte">
        <h3>Ziel nach der Umlage</h3>
        <ul class="ziel-liste">
          <li>Lager (MGK) ${formatEur(FALL.bab.nach_umlage.einkauf_lager)}</li>
          <li>Backstube (FGK) ${formatEur(FALL.bab.nach_umlage.backstube)}</li>
          <li>Verwaltung ${formatEur(FALL.bab.nach_umlage.verwaltung)}</li>
          <li>Verkauf ${formatEur(FALL.bab.nach_umlage.verkauf)}</li>
        </ul>
        ${meldung}
      </div>
    </div>
    ${actions(`
      <button type="button" class="btn" id="btnPruefeStellen">Kostenstellen prüfen</button>
      ${stand.stellen.fertig ? `<button type="button" class="btn" data-go="traeger">Weiter zu Träger und Preis</button>` : `<button type="button" class="btn ghost" id="btnStellenHint">Weiter zu Träger und Preis</button>`}
    `)}
  </main>`;
}

function renderTraeger() {
  const preise = {};
  for (const p of FALL.produkte) {
    const v = stand.traeger[p.id]?.nvp;
    preise[p.id] = v === "" || v == null ? "" : v;
  }
  const zahlen = {};
  for (const p of FALL.produkte) {
    const n = typeof preise[p.id] === "number" ? preise[p.id] : fromCents(parseBetrag(preise[p.id]) ?? NaN);
    if (Number.isFinite(n)) zahlen[p.id] = n;
  }
  const erg = monatsErgebnis(zahlen);
  const karten = FALL.produkte.map((p) => {
    const kal = produktKalkulation(p);
    const nvp = zahlen[p.id];
    const offen = nvp == null;
    const ampel = offen ? "" : preisAmpel(nvp, kal.selbstkosten_je);
    const ust = offen ? null : ustAufNvp(nvp, UST_PROZENT);
    const cls = "card prod " + (ampel === "verlust" ? "bad-card" : ampel === "gewinn" || ampel === "gedeckt" ? "ok-card" : "");
    const show = preise[p.id] === "" || preise[p.id] == null ? "" : (typeof preise[p.id] === "number" ? formatEur(preise[p.id]) : preise[p.id]);
    const jeHinweis = p.id === "kaisersemmel"
      ? `÷ ${formatEur(p.menge, { minDecimals: 0, maxDecimals: 0 })} Stück = <strong>${formatEur(0.2, { withEuro: true })}</strong> je Stück`
      : `je ${p.einheit}: ${formatEur(kal.selbstkosten_je, { withEuro: true })}`;
    let ampHtml = "";
    if (ampel === "gewinn") ampHtml = `<span class="tag ok">Gewinn ${formatEur(fromCents((cents(nvp) * p.menge) - kal.selbstkosten), { withEuro: true })}</span>`;
    if (ampel === "verlust") ampHtml = `<span class="tag bad">Verlust ${formatEur(fromCents(kal.selbstkosten - cents(nvp) * p.menge), { withEuro: true })}</span>`;
    if (ampel === "gedeckt") ampHtml = `<span class="tag ok">Gerade gedeckt, kein Gewinn</span>`;
    return `<article class="${cls}">
      <h3>${p.name}</h3>
      <p class="menge muted">${formatEur(p.menge, { minDecimals: 0, maxDecimals: 0 })} ${p.einheit}</p>
      <table class="kette-tbl">
        <tr><td>Fertigungsmaterial</td><td class="r">${formatEur(p.fertigungsmaterial)}</td></tr>
        <tr><td>+ MGK 20 %</td><td class="r">${formatEur(fromCents(kal.mgk))}</td></tr>
        <tr><td>+ Fertigungslohn</td><td class="r">${formatEur(p.fertigungslohn)}</td></tr>
        <tr><td>+ FGK 50 %</td><td class="r">${formatEur(fromCents(kal.fgk))}</td></tr>
        <tr><td>= Herstellkosten</td><td class="r">${formatEur(fromCents(kal.herstellkosten))}</td></tr>
        <tr><td>+ VwGK 20 % / VtGK 10 %</td><td class="r">${formatEur(fromCents(kal.vwgk + kal.vtgk))}</td></tr>
        <tr class="sum"><td>Selbstkosten</td><td class="r">${formatEur(fromCents(kal.selbstkosten))}</td></tr>
      </table>
      <p class="muted" style="font-size:13px">${jeHinweis}</p>
      <p style="margin:8px 0 4px"><label>Nettoverkaufspreis je ${p.einheit}<br>
        <input class="preis-in" inputmode="decimal" data-nvp="${p.id}" value="${show}"> €</label></p>
      ${ust ? `<p>USt 10 %: ${formatEur(fromCents(ust.ust), { withEuro: true })} · Bruttoverkaufspreis <strong>${formatEur(fromCents(ust.bvp), { withEuro: true })}</strong></p>` : `<p class="muted">10 % USt kommen auf den Nettopreis und ergeben den Bruttopreis.</p>`}
      ${ampHtml}
    </article>`;
  }).join("");
  const be = erg.komplett ? `<div class="meldung ${erg.betriebsergebnis >= 0 ? "ok" : "bad"}">Betriebsergebnis (netto): ${formatEur(fromCents(erg.betriebsergebnis), { withEuro: true })} · Deckungsbeitrag ${formatEur(fromCents(erg.deckungsbeitrag), { withEuro: true })} · minus fixe Gemeinkosten ${formatEur(fromCents(erg.fixeGemeinkosten), { withEuro: true })}.</div>` : `<p class="muted">Tippe für jedes Gebäck einen Nettopreis. Grün und rot beziehen sich auf den Nettopreis, nicht auf den Bruttopreis.</p>`;
  return `<main class="inhalt">
    <h2 style="font-family:'Playfair Local',Georgia,serif;margin:8px 0 4px">Kostenträger und Verkaufspreis</h2>
    <p class="muted">${FALL.ui_texte.traeger}</p>
    <div class="prod-grid">${karten}</div>
    <div class="card" style="margin-top:12px">
      <h3>Monat November</h3>
      ${be}
    </div>
    ${actions(`
      ${erg.komplett ? `<button type="button" class="btn" id="btnZumEnde">Zum Betriebsergebnis</button>` : `<button type="button" class="btn ghost" id="btnPreisHint">Zum Betriebsergebnis</button>`}
    `)}
  </main>`;
}

function renderEnde() {
  const preise = {};
  for (const p of FALL.produkte) {
    const v = stand.traeger[p.id]?.nvp;
    if (v !== "" && v != null) preise[p.id] = typeof v === "number" ? v : fromCents(parseBetrag(v) ?? 0);
  }
  const erg = monatsErgebnis(preise);
  const zeilen = erg.zeilen.map((z) => {
    const p = FALL.produkte.find((x) => x.id === z.id);
    if (z.offen) return `<tr><td>${p.name}</td><td colspan="3" class="muted">noch kein Preis</td></tr>`;
    return `<tr><td>${p.name}</td><td class="r">${formatEur(fromCents(z.nvp))}</td><td class="r">${formatEur(fromCents(z.erloes))}</td><td class="r">${z.ampel === "verlust" ? "Verlust" : z.ampel === "gedeckt" ? "gedeckt" : "Gewinn"} ${formatEur(fromCents(z.gewinn))}</td></tr>`;
  }).join("");
  return `<main class="inhalt">
    <section class="szene-app" style="height:140px;margin:0 -22px">
      <img src="assets/baeckerei_aquarell_weit.jpg" alt="">
      <div class="overlay"><h2>Der Monat ist gerechnet</h2></div>
    </section>
    <div class="card" style="margin-top:12px">
      <h3>Betriebsergebnis, netto</h3>
      <table class="kette-tbl">
        <thead><tr><th>Produkt</th><th class="r">NVP</th><th class="r">Erlös</th><th class="r">gegenüber SK</th></tr></thead>
        <tbody>${zeilen}
          <tr class="sum"><td>Erlös</td><td></td><td class="r">${formatEur(fromCents(erg.erloes))}</td><td></td></tr>
          <tr><td>Selbstkosten</td><td></td><td class="r">${formatEur(fromCents(erg.selbstkosten))}</td><td></td></tr>
          <tr class="sum"><td>Betriebsergebnis</td><td></td><td class="r">${formatEur(fromCents(erg.betriebsergebnis), { withEuro: true })}</td><td></td></tr>
          <tr><td>Deckungsbeitrag (Preis − FM − FL)</td><td></td><td class="r">${formatEur(fromCents(erg.deckungsbeitrag))}</td><td></td></tr>
          <tr><td>− fixe Gemeinkosten</td><td></td><td class="r">${formatEur(fromCents(erg.fixeGemeinkosten))}</td><td></td></tr>
        </tbody>
      </table>
      <p class="muted">Die 10 % USt stehen nicht in dieser Rechnung. Der Bruttopreis ist das, was die Kundin zahlt.</p>
      <p>Sterne in dieser Stunde: ${sterneHtml(stand.sterne.bezug)} Bezug · ${sterneHtml(stand.sterne.arten)} Arten · ${sterneHtml(stand.sterne.stellen)} Stellen · ${sterneHtml(stand.sterne.traeger)} Träger · ${stand.xp} XP</p>
    </div>
    ${actions(`
      <button type="button" class="btn" data-go="traeger">Andere Preise ausprobieren</button>
      <button type="button" class="btn ghost" data-go="start">Zur Übersicht</button>
    `)}
  </main>`;
}

function renderLehrer() {
  const loesHinweis = "Der Live-Überblick für die Klasse kommt in einer späteren Version. In v1 bleiben Beamer, Freischalten und Lösungen auf diesem Gerät.";
  return `<main class="inhalt">
    <h2 style="font-family:'Playfair Local',Georgia,serif">Lehreransicht</h2>
    <div class="lehrer-grid">
      <div class="card">
        <h3>Stationen</h3>
        <div class="toggle"><span>Alle Stationen freischalten</span><button type="button" class="switch${stand.freiAlle?" on":""}" id="swFrei" role="switch" aria-checked="${!!stand.freiAlle}"><i></i></button></div>
        <p class="muted" style="font-size:13px;margin-top:8px">Voreinstellung: der Reihe nach. Ohne Freischalten kommt die Klasse erst weiter, wenn eine Station geschafft ist.</p>
        <div class="toggle"><span>Beamer-Modus</span><button type="button" class="switch${stand.beamer?" on":""}" id="swBeamer" role="switch" aria-checked="${!!stand.beamer}"><i></i></button></div>
        <p style="margin-top:14px"><button type="button" class="btn" id="btnLoesung">Lösung dieser Station zeigen</button></p>
        <p><button type="button" class="btn ghost" id="btnReset">Stand auf diesem Gerät löschen</button></p>
      </div>
      <div class="card">
        <h3>Beamer und Muster</h3>
        <p>Im Beamer-Modus werden die Zahlen größer, die Leiste schlichter. Von hinten im Saal lesbar.</p>
        <p>„Lösung zeigen“ füllt die aktuelle Station auf diesem Gerät. Die Schülergeräte bleiben unberührt – jedes Gerät hat seinen eigenen Stand.</p>
        <p class="muted">${loesHinweis}</p>
      </div>
      <div class="card">
        <h3>Planwerte, zum Nachschlagen</h3>
        <p>Selbstkosten: ${FALL.produkte.map((p)=>`${p.name.replace("Kaisersemmel","Semmel").replace("Schwarzbrot","Brot").replace("Sachertorte","Torte")} ${formatEur(p.kalkulation.selbstkosten_je_stueck)}`).join(" · ")} je Stück.</p>
        <p>Plan-NVP: ${FALL.produkte.map((p)=>`${p.name} ${formatEur(p.plan_nettoverkaufspreis)} (brutto ${formatEur(p.plan_bruttoverkaufspreis)})`).join(" · ")}.</p>
        <p>Betriebsergebnis zum Plan: ${formatEur(FALL.summen.plan_betriebsergebnis, { withEuro: true })}.</p>
      </div>
    </div>
  </main>`;
}



function formatEinstandJe(m) {
  return formatEinstandJeZeile({
    einstand: m.kette?.einstandspreis,
    menge: m.menge,
    einheit: m.einheit,
    einstandJe: m.einstand_je,
  });
}

function formatEingabe(val) {
  if (val === "" || val == null) return "";
  if (typeof val === "number" && Number.isFinite(val)) return formatEur(val);
  const c = parseBetrag(val);
  return c == null ? String(val) : formatEur(fromCents(c));
}


function motionReduziert() {
  return document.body.classList.contains("reduced") || matchMedia("(prefers-reduced-motion: reduce)").matches;
}

let gleichLauf = null;

function brichGleichLauf() {
  if (!gleichLauf) return;
  (gleichLauf.timers || []).forEach((t) => clearTimeout(t));
  if (gleichLauf.raf) cancelAnimationFrame(gleichLauf.raf);
  document.querySelectorAll(".gold-leuchten,.quelle-fehl").forEach((el) => {
    el.classList.remove("gold-leuchten", "quelle-fehl");
  });
  gleichLauf = null;
}

function leuchte(el) {
  if (!el) return;
  el.classList.remove("gold-leuchten");
  void el.offsetWidth;
  el.classList.add("gold-leuchten");
}

function leuchteSchritt(schritt) {
  if (schritt.art === "feld") {
    const inp = document.querySelector(`[data-feld="${schritt.id}"]`);
    if (inp) {
      leuchte(inp);
      const tr = inp.closest("tr");
      if (tr) leuchte(tr);
    }
  } else if (schritt.art === "zeichen") {
    const el = document.querySelector(`tr[data-kette-zeile="${schritt.id}"] .rechenzeichen`);
    if (el) leuchte(el);
  } else if (schritt.art === "zelle") {
    schritt.row?.querySelectorAll(`[data-gleich-zelle="${schritt.id}"]`).forEach(leuchte);
  }
}

/** Ein Durchlauf: erstes Feld, Pause, Zeichen plus zweiter Wert, Pause, dann vom ersten Wert zum Ergebnis. Etwa 3,6 s. */
const GLEICH_ANIM = {
  ersteMs: 1000,
  pauseMs: 250,
  zweiteMs: 1000,
  pauseDanachMs: 200,
  zaehlMs: 1200,
};

function schreibeErgebnis(inp, vonCents, nachCents, dann) {
  const fertig = () => {
    inp.value = formatEur(fromCents(nachCents));
    if (dann) dann();
  };
  if (motionReduziert()) {
    fertig();
    return;
  }
  const von = Number(vonCents) || 0;
  const nach = Number(nachCents);
  const dauer = GLEICH_ANIM.zaehlMs;
  inp.value = formatZaehlSchritt(von, nach, false);
  const start = performance.now();
  const tick = (t) => {
    if (!gleichLauf) { fertig(); return; }
    const p = Math.min(1, (t - start) / dauer);
    const eased = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
    if (p >= 1) { fertig(); return; }
    const jetzt = Math.round(von + (nach - von) * eased);
    inp.value = formatZaehlSchritt(jetzt, nach, false);
    gleichLauf.raf = requestAnimationFrame(tick);
  };
  gleichLauf.raf = requestAnimationFrame(tick);
}

function setzeGleichHaken(inp, ok) {
  if (!ok) return;
  inp.classList.add("ok");
  inp.classList.remove("bad");
  const wrap = inp.parentElement;
  if (wrap && !wrap.querySelector(".haken")) {
    wrap.insertAdjacentHTML("beforeend", `<span class="haken an" aria-hidden="true">✓</span>`);
  }
}

function nachGleichSpeichern(inp) {
  if (inp.dataset.feld) {
    merkeBezugFelder();
    const test = pruefeBezug(stand, ui.materialId, sammelnBezug());
    setzeGleichHaken(inp, test.ok.includes(inp.dataset.feld));
  }
  if (inp.dataset.bueb || inp.dataset.buebId) {
    Object.assign(stand.arten, sammelnBueb());
    save();
    aktualisiereBuebSumme();
  }
}

function starteGleichFuellen(inp, ergebnis, schritte, startCents) {
  const fertig = () => {
    schreibeErgebnis(inp, startCents ?? 0, ergebnis, () => {
      nachGleichSpeichern(inp);
      document.querySelectorAll(".gold-leuchten").forEach((el) => el.classList.remove("gold-leuchten"));
      gleichLauf = null;
    });
  };
  gleichLauf = { timers: [], raf: 0 };
  if (motionReduziert()) {
    fertig();
    return;
  }
  const a = GLEICH_ANIM;
  const erste = schritte[0] ? [schritte[0]] : [];
  const zweite = schritte.slice(1);
  erste.forEach((s) => leuchteSchritt(s));
  const tZweite = a.ersteMs + a.pauseMs;
  gleichLauf.timers.push(setTimeout(() => zweite.forEach(leuchteSchritt), tZweite));
  const tZaehl = tZweite + a.zweiteMs + a.pauseDanachMs;
  gleichLauf.timers.push(setTimeout(fertig, tZaehl));
}

function starteGleichKette(feld) {
  if (gleichLauf) return;
  const werte = { ...(stand.bezug[ui.materialId]?.werte || {}), ...sammelnBezug() };
  const mat = FALL.materialien.find((x) => x.id === ui.materialId);
  const r = pruefeGleichFeld(werte, feld, sollKetteMaterial(ui.materialId), mat);

  ui.aktivesFeld = feld;
  markiereAktivesFeld();
  if (!r.ok) {
    hinten(r.hinweis, "info");
    render();
    requestAnimationFrame(() => {
      const tr = document.querySelector(`tr[data-kette-zeile="${r.problem}"]`);
      if (tr) {
        tr.classList.add("quelle-fehl");
        setTimeout(() => tr.classList.remove("quelle-fehl"), 900);
      }
    });
    return;
  }
  const inp = document.querySelector(`input[data-feld="${feld}"]`);
  if (!inp) return;
  ui.meldung = null;
  const alt = document.querySelector(".bezug-kette .meldung.info, .bezug-kette .meldung.bad");
  if (alt) alt.remove();
  starteGleichFuellen(inp, r.ergebnis, r.schritte, r.startCents);
}

function starteGleichBueb(kostenartId) {
  if (gleichLauf) return;
  const zeile = FALL.kostenartenrechnung.bueb.find((z) => z.kostenart_id === kostenartId);
  const r = gleichBuebErgebnis(zeile, buebEingabeAusDom(kostenartId));
  ui.aktivesFeld = kostenartId;
  markiereAktivesFeld();
  if (!r.ok) return;
  const inp = document.querySelector(`input[data-bueb="${kostenartId}"]`);
  if (!inp) return;
  const row = inp.closest("tr");
  starteGleichFuellen(inp, r.ergebnis, r.schritte.map((s) => ({ ...s, row })), r.startCents);
}

function bindeGleichFelder() {
  document.querySelectorAll("[data-gleich-btn]").forEach((btn) => {
    btn.addEventListener("click", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      starteGleichKette(btn.dataset.gleichBtn);
    });
  });
  document.querySelectorAll("[data-gleich-bueb-btn]").forEach((btn) => {
    btn.addEventListener("click", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      starteGleichBueb(btn.dataset.gleichBuebBtn);
    });
  });
  document.querySelectorAll("input[data-feld]").forEach((inp) => {
    if (!istGleichFeld(inp.dataset.feld, FALL.materialien.find((x) => x.id === ui.materialId))) return;
    inp.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") {
        ev.preventDefault();
        starteGleichKette(inp.dataset.feld);
      }
    });
  });
  document.querySelectorAll("input[data-gleich='bueb']").forEach((inp) => {
    inp.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") {
        ev.preventDefault();
        starteGleichBueb(inp.dataset.bueb);
      }
    });
  });
}

function merkeBezugFelder() {
  const werte = sammelnBezug();
  if (!Object.keys(werte).length) return;
  const id = ui.materialId;
  const alt = stand.bezug[id] || { werte: {}, fertig: false };
  let fertig = alt.fertig;
  if (fertig) {
    const t = pruefeBezug(stand, id, werte);
    fertig = t.fertig;
    if (!fertig) stand = { ...stand, stationFertig: { ...stand.stationFertig, bezug: false } };
  }
  stand = {
    ...stand,
    bezug: { ...stand.bezug, [id]: { ...alt, werte, fertig } },
    bezugMaterial: id,
  };
  save();
}

function spieleOkAnimation(wurzel) {
  const root = wurzel || document.querySelector(".card.kette");
  if (!root) return;
  const liste = [...root.querySelectorAll("input.ok")];
  const reduced = document.body.classList.contains("reduced") || matchMedia("(prefers-reduced-motion: reduce)").matches;
  const stempel = root.querySelector(".stempel-stimmt");
  const schritt = reduced ? 0 : Math.min(70, Math.floor(900 / Math.max(liste.length, 1)));
  liste.forEach((el, i) => {
    setTimeout(() => {
      el.classList.add("feld-aufleuchten");
      const h = el.parentElement.querySelector(".haken");
      if (h) h.classList.add("an");
    }, i * schritt);
  });
  setTimeout(() => {
    if (stempel) stempel.classList.add("sichtbar");
    const letzte = liste[liste.length - 1];
    if (letzte) letzte.classList.add("goldglanz");
  }, reduced ? 0 : Math.min(1100, liste.length * schritt + 60));
}

function sammelnBezug() {
  const werte = {};
  document.querySelectorAll("[data-feld]").forEach((inp) => {
    werte[inp.dataset.feld] = inp.value;
  });
  return werte;
}

function sammelnBueb() {
  const paket = {
    buebKosten: { ...(stand.arten.buebKosten || {}) },
    buebUnveraendert: { ...(stand.arten.buebUnveraendert || {}) },
    buebMinus: { ...(stand.arten.buebMinus || {}) },
    buebPlus: { ...(stand.arten.buebPlus || {}) },
  };
  document.querySelectorAll("input[data-bueb-id][data-bueb-spalte]").forEach((inp) => {
    const id = inp.dataset.buebId;
    const sp = inp.dataset.buebSpalte;
    if (sp === "kosten") paket.buebKosten[id] = inp.value;
    else if (sp === "unveraendert") paket.buebUnveraendert[id] = inp.value;
    else if (sp === "minus") paket.buebMinus[id] = inp.value;
    else if (sp === "plus") paket.buebPlus[id] = inp.value;
  });
  // ältere Felder ohne Spalte: nur Kostenspalte
  document.querySelectorAll("input[data-bueb]:not([data-bueb-spalte])").forEach((inp) => {
    paket.buebKosten[inp.dataset.bueb] = inp.value;
  });
  return paket;
}

function sammelnSaetze() {
  const o = { ...(stand.stellen.saetze || {}) };
  document.querySelectorAll("[data-satz]").forEach((inp) => { o[inp.dataset.satz] = inp.value; });
  return o;
}

function sammelnPreise() {
  const o = {};
  for (const p of FALL.produkte) {
    const inp = document.querySelector(`[data-nvp="${p.id}"]`);
    if (inp) o[p.id] = inp.value;
    else o[p.id] = stand.traeger[p.id]?.nvp ?? "";
  }
  return o;
}

function gehen(id) {
  if (ui.ansicht === "lehrer") {
    stand.station = id;
    ui.ansicht = "schueler";
    save();
    ui.meldung = null;
    render();
    return;
  }
  if (!istFreigegeben(stand, id)) {
    hinten(sperrGrund(stand, id), "info");
    render();
    return;
  }
  stand.station = id;
  if (id === "start") stand.stationFertig.start = true;
  save();
  ui.meldung = null;
  render();
}


function sucheZugFeld(name) {
  if (!name) return null;
  const kette = document.querySelector(`[data-feld="${name}"]`);
  if (kette) return kette;
  const spalte = ui.aktivesBuebSpalte || "kosten";
  const gezielt = document.querySelector(`input[data-bueb-id="${name}"][data-bueb-spalte="${spalte}"]`);
  if (gezielt) return gezielt;
  return document.querySelector(`[data-bueb="${name}"]`);
}

function setzeZugWert(feld, wert, inp) {
  const el = inp || sucheZugFeld(feld);
  if (!el || wert == null || wert === "") return;
  el.value = formatZugWert(wert);
  ui.aktivesFeld = feld;
  ui.zugHinweis = null;
  if (el.dataset.feld) merkeBezugFelder();
  if (el.dataset.bueb || el.dataset.buebId) {
    Object.assign(stand.arten, sammelnBueb());
    aktualisiereBuebSumme();
    const id = el.dataset.buebId || el.dataset.bueb;
    if (id && stand.arten.zeileStand?.[id]) {
      const zs = { ...stand.arten.zeileStand };
      delete zs[id];
      stand.arten.zeileStand = zs;
    }
    save();
  }
  el.classList.add("feld-aufleuchten");
  const sel = el.dataset.feld ? "[data-feld]" : "input[data-bueb-id], input[data-bueb]";
  const next = [...document.querySelectorAll(sel)].find((i) => i !== el && !String(i.value || "").trim());
  if (next) {
    ui.aktivesFeld = next.dataset.feld || next.dataset.buebId || next.dataset.bueb;
    if (next.dataset.buebSpalte) ui.aktivesBuebSpalte = next.dataset.buebSpalte;
  }
  markiereAktivesFeld();
}

function zeigeZugHinweis(text, grund) {
  ui.zugHinweis = { text, grund: grund || "info" };
  const spalte = document.querySelector(".beleg-spalte");
  if (spalte) {
    const alt = spalte.querySelector(".zug-hinweis");
    if (alt) alt.remove();
    spalte.insertAdjacentHTML("beforeend", zugHinweisHtml());
  }
}

function bind() {
  document.querySelectorAll("[data-go]").forEach((b) => b.addEventListener("click", () => gehen(b.dataset.go)));
  const lese = $("#btnLese");
  if (lese) lese.onclick = () => { document.body.classList.toggle("lese"); render(); };
  const lehr = $("#btnLehrer");
  if (lehr) lehr.onclick = () => { ui.ansicht = "lehrer"; render(); };
  const sch = $("#btnSchueler");
  if (sch) sch.onclick = () => { ui.ansicht = "schueler"; render(); };

  const start = $("#btnStart");
  if (start) start.onclick = () => {
    stand.stationFertig.start = true;
    stand.station = "bezug";
    save();
    ui.animSkip = true;
    gehen("bezug");
  };
  document.querySelectorAll("[data-mat]").forEach((b) => b.onclick = () => {
    merkeBezugFelder();
    ui.materialId = b.dataset.mat;
    stand.bezugMaterial = ui.materialId;
    ui.meldung = null;
    ui.zugHinweis = null;
    ui.aktivesFeld = null;
    save();
    render();
  });
  document.querySelectorAll("[data-feld]").forEach((inp) => {
    inp.addEventListener("change", merkeBezugFelder);
    inp.addEventListener("focus", () => { ui.aktivesFeld = inp.dataset.feld; markiereAktivesFeld(); });
  });
  document.querySelectorAll("input[data-bueb-id], input[data-bueb]").forEach((inp) => {
    inp.addEventListener("change", () => { Object.assign(stand.arten, sammelnBueb()); save(); aktualisiereBuebSumme(); });
    inp.addEventListener("input", () => {
      aktualisiereBuebSumme();
      const id = inp.dataset.buebId || inp.dataset.bueb;
      if (!id) return;
      if (stand.arten.zeileStand?.[id] || stand.arten.fertig) {
        const zs = { ...(stand.arten.zeileStand || {}) };
        delete zs[id];
        stand.arten.zeileStand = zs;
        if (stand.arten.fertig) {
          stand.arten.fertig = false;
          stand.stationFertig = { ...stand.stationFertig, arten: false };
        }
        save();
        const tr = inp.closest("tr");
        tr?.querySelectorAll("input").forEach((el) => { el.classList.remove("ok", "bad"); });
        tr?.querySelector(".haken")?.remove();
      }
    });
    inp.addEventListener("focus", () => {
      ui.aktivesFeld = inp.dataset.buebId || inp.dataset.bueb;
      ui.aktivesBuebSpalte = inp.dataset.buebSpalte || "kosten";
      const tr = inp.closest("[data-bueb-beleg]");
      const belegId = tr?.dataset.buebBeleg;
      if (belegId) highlightArtenBeleg(belegId);
      markiereAktivesFeld();
    });
  });
  document.querySelectorAll("input[data-feld], input[data-bueb-id], input[data-bueb]").forEach((inp) => {
    const tr = inp.closest("tr");
    if (tr) tr.addEventListener("click", () => {
      ui.aktivesFeld = inp.dataset.feld || inp.dataset.buebId || inp.dataset.bueb;
      if (inp.dataset.buebSpalte) ui.aktivesBuebSpalte = inp.dataset.buebSpalte;
      markiereAktivesFeld();
    });
  });
  bindeGleichFelder();
  bindeZug({
    sucheFeld: sucheZugFeld,
    aktivesFeld: () => ui.aktivesFeld,
    onSetzen: setzeZugWert,
    onHinweis: zeigeZugHinweis,
    onAktiv: (name) => { if (name) { ui.aktivesFeld = name; markiereAktivesFeld(); } },
  });
  const pb = $("#btnPruefeBezug");
  if (pb) pb.onclick = () => {
    const werte = sammelnBezug();
    const r = bezugAbschliessen(stand, ui.materialId, werte);
    stand = r.stand;
    stand.bezugMaterial = ui.materialId;
    save();
    let geradeRichtig = false;
    if (r.test.fertig) {
      const m = FALL.materialien.find((x) => x.id === ui.materialId);
      hinten("Stimmt. Einstandspreis " + formatEur(m.kette.einstandspreis, { withEuro: true }) + ".", "ok");
      ui.spieleOk = true;
      geradeRichtig = true;
    } else if (r.test.fehlt.length) hinten("Es fehlen noch Zeilen. Füll die Kette vollständig.", "info");
    else hinten("Da steckt ein Fehler. Prüfe besonders Skonto (vom Zielpreis, nicht vom Listenpreis) und wo die Spesen stehen.", "bad");
    render();
    if (geradeRichtig) {
      spieleOkAnimation(document.querySelector(".card.kette"));
      ui.spieleOk = false;
    }
  };
  const bm = $("#btnBezugWeiterMaterial");
  if (bm) bm.onclick = () => {
    merkeBezugFelder();
    const n = naechstesOffenesMaterial(stand, ui.materialId);
    if (!n) return;
    ui.materialId = n.id;
    stand.bezugMaterial = n.id;
    ui.meldung = null;
    save();
    render();
  };
  const bh = $("#btnBezugWeiterHint");
  if (bh) bh.onclick = () => { hinten(hinweisStationOffen(stand, "bezug"), "info"); render(); };

  // Arten: Beleg zur Zeile hervorheben, Zeile oder ganzen Bogen prüfen
  function highlightArtenBeleg(docId) {
    ui.artenBeleg = docId;
    document.querySelectorAll(".beleg-tab").forEach((tab) => {
      tab.classList.toggle("on", tab.dataset.artenBeleg === docId);
    });
    document.querySelectorAll(".bueb-daten").forEach((tr) => {
      tr.classList.toggle("zeile-quelle", tr.dataset.buebBeleg === docId);
    });
    const stapel = document.querySelector(".arten-bueb-layout .beleg-spalte .beleg-stapel");
    const sum = document.querySelector(".arten-bueb-layout .beleg-spalte .beleg-klapp > summary");
    const doc = belegeArten().find((d) => d.id === docId);
    if (stapel && doc) {
      stapel.classList.add("beleg-hervor");
      stapel.innerHTML = renderRechnung(doc);
      if (sum) sum.textContent = belegTitelKurz(doc);
    }
  }

  document.querySelectorAll("[data-arten-beleg]").forEach((b) => b.onclick = () => {
    Object.assign(stand.arten, sammelnBueb());
    ui.artenBeleg = b.dataset.artenBeleg;
    ui.zugHinweis = null;
    save();
    render();
  });
  document.querySelectorAll("[data-zeige-beleg]").forEach((b) => b.onclick = (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    Object.assign(stand.arten, sammelnBueb());
    const zeile = b.dataset.zeigeZeile;
    const schonOffen = Boolean(zeile && ui.zeileBelegOffen === zeile);
    ui.artenBeleg = b.dataset.zeigeBeleg;
    ui.zeileBelegOffen = schonOffen ? null : (zeile || ui.zeileBelegOffen);
    ui.aktivesFeld = zeile || ui.aktivesFeld;
    ui.zugHinweis = null;
    save();
    render();
    const fach = ui.zeileBelegOffen
      ? document.querySelector(`.bueb-daten[data-bueb-zeile="${ui.zeileBelegOffen}"] .zeile-beleg-fach.offen`)
      : null;
    if (fach && window.matchMedia("(max-width: 900px)").matches) {
      scrolleFreiVonLeiste(fach);
    } else {
      const ziel = document.querySelector(`.bueb-daten[data-bueb-zeile="${ui.aktivesFeld}"]`);
      if (ziel) ziel.scrollIntoView({ block: "nearest", behavior: "instant" });
    }
  });
  document.querySelectorAll("[data-pruefe-zeile]").forEach((b) => b.onclick = () => {
    Object.assign(stand.arten, sammelnBueb());
    const id = b.dataset.pruefeZeile;
    const z = FALL.kostenartenrechnung.bueb.find((r) => r.kostenart_id === id);
    const test = pruefeBuebZeile(z, buebEingabeAusDom(id));
    stand.arten.zeileStand = { ...(stand.arten.zeileStand || {}), [id]: test.fertig ? "ok" : "bad" };
    save();
    hinten(buebZeileHinweis(z, test), test.fertig ? "ok" : "bad");
    ui.aktivesFeld = id;
    render();
    document.querySelector(`.bueb-daten[data-bueb-zeile="${id}"]`)?.scrollIntoView({ block: "nearest" });
  });
  const pa = $("#btnPruefeArten");
  if (pa) pa.onclick = () => {
    const r = artenAbschliessen(stand, sammelnBueb());
    stand = r.stand; save();
    let geradeRichtig = false;
    if (r.bueb.fertig) {
      hinten("Der BÜB geht auf: 12 490 − 610 + 1 380 = 13 260.", "ok");
      ui.spieleOk = true;
      geradeRichtig = true;
    } else if (r.bueb.fehlt.length && !r.bueb.falsch.length) {
      hinten("Es fehlen noch Beträge. Trag unverändert oder die Abgrenzung ein und prüfe die Zeile.", "info");
    } else {
      const erste = r.bueb.falsch[0] || r.bueb.fehlt[0];
      const z = FALL.kostenartenrechnung.bueb.find((x) => x.kostenart_id === erste);
      hinten(buebZeileHinweis(z, r.bueb.zeilen?.[erste]) + " Prüfe die markierten Zeilen.", "bad");
    }
    render();
    if (geradeRichtig) {
      spieleOkAnimation(document.querySelector(".card.kette"));
      ui.spieleOk = false;
    }
  };
  const ah = $("#btnArtenHint");
  if (ah) ah.onclick = () => { hinten(hinweisStationOffen(stand, "arten"), "info"); render(); };

  // Stellen
  document.querySelectorAll("[data-phase]").forEach((b) => b.onclick = () => { ui.stellenPhase = b.dataset.phase; ui.meldung = null; render(); });
  document.querySelectorAll("button[data-zeile]").forEach((b) => b.onclick = () => { ui.stellenZeile = b.dataset.zeile; ui.stellenPhase = "primaer"; render(); });
  const aktivZeile = document.querySelector(".liste-zeile.on");
  if (aktivZeile) aktivZeile.scrollIntoView({ block: "nearest" });
  document.querySelectorAll("[data-umlage]").forEach((b) => b.onclick = () => { ui.umlageId = b.dataset.umlage; render(); });
  document.querySelectorAll("[data-pct]").forEach((inp) => {
    inp.addEventListener("input", () => {
      const row = FALL.bab.primaer.find((r) => r.kostenart_id === ui.stellenZeile);
      const stellen = {};
      document.querySelectorAll("[data-pct]").forEach((el) => { stellen[el.dataset.pct] = Number(el.value); });
      stand.stellen.primaer = { ...stand.stellen.primaer, [row.kostenart_id]: { modus: "prozent", stellen } };
      save();
      // live update labels without full rerender of focus loss
      const sum = prozenteSumme(stellen);
      const euros = Math.abs(sum - 100) < 0.05 ? verteileProzent(cents(row.betrag), stellen) : null;
      inp.parentElement.querySelector(".pct").innerHTML = Math.round(Number(inp.value)) + "&nbsp;%";
      document.querySelectorAll("[data-pct]").forEach((el) => {
        const e = el.parentElement.querySelector(".eur");
        if (e) e.textContent = euros ? formatEur(fromCents(euros[el.dataset.pct] || 0)) : "—";
      });
      const sumEl = inp.closest(".card").querySelector("p[style*='font-weight:700']");
      if (sumEl) {
        sumEl.style.color = Math.abs(sum - 100) < 0.05 ? "var(--ok)" : "var(--bad)";
        sumEl.textContent = "Summe " + Math.round(sum) + " %";
      }
    });
  });
  document.querySelectorAll("[data-upct]").forEach((inp) => {
    inp.addEventListener("input", () => {
      const u = FALL.bab.umlagen.find((x) => x.von === ui.umlageId);
      const stellen = {};
      document.querySelectorAll("[data-upct]").forEach((el) => { stellen[el.dataset.upct] = Number(el.value); });
      stand.stellen.umlagen = { ...stand.stellen.umlagen, [u.von]: { modus: "prozent", stellen } };
      save();
      const sum = prozenteSumme(stellen);
      const euros = Math.abs(sum - 100) < 0.05 ? verteileProzent(cents(u.betrag), stellen) : null;
      inp.parentElement.querySelector(".pct").innerHTML = Math.round(Number(inp.value)) + "&nbsp;%";
      document.querySelectorAll("[data-upct]").forEach((el) => {
        const e = el.parentElement.querySelector(".eur");
        if (e) e.textContent = euros ? formatEur(fromCents(euros[el.dataset.upct] || 0)) : "—";
      });
    });
  });
  const vs = $("#btnVorschlag");
  if (vs) vs.onclick = () => {
    const loes = loesungStellen();
    stand.stellen.primaer = { ...stand.stellen.primaer, [ui.stellenZeile]: loes.primaer[ui.stellenZeile] };
    save(); render();
  };
  const zo = $("#btnZeileOk");
  if (zo) zo.onclick = () => {
    const row = FALL.bab.primaer.find((r) => r.kostenart_id === ui.stellenZeile);
    const got = stand.stellen.primaer[row.kostenart_id];
    if (!got) { hinten("Schieb die Anteile so, dass sie zusammen 100 Prozent ergeben – oder nimm den Vorschlag laut Schlüssel.", "info"); render(); return; }
    if (got.modus === "prozent" && Math.abs(prozenteSumme(got.stellen) - 100) > 0.05) {
      hinten("Die Prozente müssen zusammen 100 ergeben. Dann kann die Zeile übernommen werden.", "info"); render(); return;
    }
    hinten(row.bezeichnung + " ist übernommen.", "ok");
    const i = FALL.bab.primaer.findIndex((r) => r.kostenart_id === row.kostenart_id);
    if (i + 1 < FALL.bab.primaer.length) ui.stellenZeile = FALL.bab.primaer[i + 1].kostenart_id;
    render();
  };
  const uv = $("#btnUmlageVorschlag");
  if (uv) uv.onclick = () => {
    const loes = loesungStellen();
    stand.stellen.umlagen = { ...stand.stellen.umlagen, [ui.umlageId]: loes.umlagen[ui.umlageId] };
    save(); render();
  };
  const uo = $("#btnUmlageOk");
  if (uo) uo.onclick = () => {
    const got = (stand.stellen.umlagen || {})[ui.umlageId];
    if (!got || (got.modus === "prozent" && Math.abs(prozenteSumme(got.stellen) - 100) > 0.05)) {
      hinten("Die Umlage muss zusammen 100 Prozent ergeben.", "info"); render(); return;
    }
    hinten("Umlage übernommen.", "ok");
    const i = FALL.bab.umlagen.findIndex((x) => x.von === ui.umlageId);
    if (i + 1 < FALL.bab.umlagen.length) ui.umlageId = FALL.bab.umlagen[i + 1].von;
    else ui.stellenPhase = "saetze";
    render();
  };
  const ps = $("#btnPruefeStellen");
  if (ps) ps.onclick = () => {
    stand.stellen.saetze = sammelnSaetze();
    const r = stellenAbschliessen(stand, stand.stellen);
    stand = r.stand; save();
    let geradeRichtig = false;
    if (r.test.fertig) {
      hinten("Die Zuschlagssätze sind 20 %, 50 %, 20 % und 10 %. Weiter zu den Kostenträgern.", "ok");
      ui.stellenPhase = "saetze";
      ui.spieleOk = true;
      geradeRichtig = true;
    } else if (r.test.saetzeFalsch.length) hinten("Verteilung oder Umlage kann stimmen – prüfe noch die Zuschlagssätze: MGK / FM, FGK / FL, VwGK und VtGK / HK.", "bad");
    else hinten("Die Verteilung trifft den Schlüssel noch nicht. Du kannst den Vorschlag laut Schlüssel nehmen und ihn anschauen.", "bad");
    render();
    if (geradeRichtig) {
      spieleOkAnimation(document.querySelector(".card.kette"));
      ui.spieleOk = false;
    }
  };
  const sh = $("#btnStellenHint");
  if (sh) sh.onclick = () => { hinten(hinweisStationOffen(stand, "stellen"), "info"); render(); };

  document.querySelectorAll("[data-nvp]").forEach((inp) => {
    inp.addEventListener("input", () => {
      const id = inp.dataset.nvp;
      stand.traeger[id] = { nvp: inp.value, fertig: parseBetrag(inp.value) != null };
      save();
      // rerender to update ampel live – keep focus
      const pos = inp.selectionStart;
      render();
      const neu = document.querySelector(`[data-nvp="${id}"]`);
      if (neu) { neu.focus(); try { neu.setSelectionRange(pos, pos); } catch {} }
    });
  });
  const pe = $("#btnZumEnde");
  if (pe) pe.onclick = () => {
    const r = traegerAbschliessen(stand, sammelnPreise());
    stand = r.stand; save();
    stand.station = "ende";
    save(); render();
  };
  const ph = $("#btnPreisHint");
  if (ph) ph.onclick = () => { hinten(hinweisStationOffen(stand, "traeger"), "info"); render(); };

  // Lehrer
  const swf = $("#swFrei");
  if (swf) swf.onclick = () => { stand.freiAlle = !stand.freiAlle; save(); render(); };
  const swb = $("#swBeamer");
  if (swb) swb.onclick = () => { stand.beamer = !stand.beamer; save(); render(); };
  const bl = $("#btnLoesung");
  if (bl) bl.onclick = () => { fuelleLoesung(); };
  const br = $("#btnReset");
  if (br) br.onclick = () => {
    if (confirm("Stand auf diesem Gerät wirklich löschen?")) {
      stand = loeschen();
      ui = { ...ui, meldung: null, belegWahl: null, zugHinweis: null, aktivesFeld: null };
      render();
    }
  };

  reserviereAktionsleiste();
}

if (!window.__kostenstromLeisteReserve) {
  window.__kostenstromLeisteReserve = true;
  window.addEventListener("resize", reserviereAktionsleiste);
}

function fuelleLoesung() {
  const st = stand.station;
  if (st === "bezug") {
    FALL.materialien.forEach((m) => {
      const r = bezugAbschliessen(stand, m.id, loesungBezug(m.id));
      stand = r.stand;
    });
    hinten("Musterlösung der Bezugskalkulation steht.", "ok");
  } else if (st === "arten") {
    const r = artenAbschliessen(stand, loesungArten());
    stand = r.stand;
    hinten("Musterlösung des BÜB steht.", "ok");
  } else if (st === "stellen") {
    const r = stellenAbschliessen(stand, { ...stand.stellen, ...loesungStellen() });
    stand = r.stand;
    hinten("Musterverteilung und Zuschlagssätze stehen.", "ok");
  } else if (st === "traeger" || st === "ende") {
    const r = traegerAbschliessen(stand, loesungPreise());
    stand = r.stand;
    hinten("Planpreise sind eingetragen.", "ok");
  } else {
    stand.stationFertig.start = true;
    hinten("Übersicht ist frei. Wechsle in die gewünschte Station und zeige dort die Lösung.", "info");
  }
  save();
  render();
}

export function vorbereiten(opts = {}) {
  const { station = "start", loesung = false, lehrer = false, beamer = false, freiAlle = false, preise = null, reducedMotion = false } = opts;
  if (opts.reset !== false) stand = loeschen();
  stand.freiAlle = !!freiAlle || !!loesung;
  stand.beamer = !!beamer;
  ui.reducedMotion = !!reducedMotion;
  if (reduced || ui.reducedMotion) document.body.classList.add("reduced");
  stand.stationFertig.start = true;
  if (loesung) {
    FALL.materialien.forEach((m) => { stand = bezugAbschliessen(stand, m.id, loesungBezug(m.id)).stand; });
    stand = artenAbschliessen(stand, loesungArten()).stand;
    stand = stellenAbschliessen(stand, loesungStellen()).stand;
    stand = traegerAbschliessen(stand, preise || loesungPreise()).stand;
  } else if (preise) {
    stand.freiAlle = true;
    stand = traegerAbschliessen(stand, preise).stand;
  }
  stand.station = station;
  ui.ansicht = lehrer ? "lehrer" : "schueler";
  ui.animSkip = true;
  ui.meldung = null;
  ui.zugHinweis = null;
  ui.aktivesFeld = null;
  if (station === "stellen") ui.stellenPhase = opts.phase || "primaer";
  if (station === "arten") ui.artenPhase = "bueb";
  if (opts.stellenZeile) ui.stellenZeile = opts.stellenZeile;
  if (opts.materialId) ui.materialId = opts.materialId;
  save();
  render();
  return stand;
}

window.__kostenstrom = { vorbereiten, render, get stand() { return stand; }, FALL, loesungBezug, loesungArten, loesungStellen, loesungPreise, ART_SOLL, buebSollVon, pruefeBuebZeile, buebSpaltenSumme, naechstesOffenesMaterial, bewerteZug, belegeBezug, belegeArten, pruefeBelegsummen, sperrGrund, hinweisStationOffen, offeneMaterialien, pruefeGleichFeld, istGleichFeld, sollKetteMaterial, starteGleichKette, starteGleichBueb, setReducedMotion: (an) => { ui.reducedMotion = !!an; document.body.classList.toggle('reduced', !!(reduced || ui.reducedMotion)); } };
if (reduced) document.body.classList.add("reduced");
if (!stand.station) stand.station = "start";
render();
