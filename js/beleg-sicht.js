/** HTML-Darstellung der Unterrichtsbelege im Kontor-Stil. */
import { formatEur, formatPct } from "./format.js";

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));
}

function euro(n) {
  return formatEur(n, { minDecimals: 2, maxDecimals: 2 });
}

function markePassend(marks, pred) {
  return (marks || []).find(pred) || null;
}

export function zugKnopf(marke, text, extra = "") {
  if (!marke) return esc(text);
  const nein = marke.art === "ust" || marke.art === "brutto" || marke.art === "skonto-prozent" || marke.art === "hinweis";
  const cls = ["zug", nein ? "zug-nein" : "", extra].filter(Boolean).join(" ");
  let aria = marke.label || text;
  if (marke.art === "ust") aria = `${marke.label || "Umsatzsteuer"} – gehört nicht in die Kette`;
  else if (marke.art === "brutto") aria = `${marke.label || "Bruttobetrag"} – enthält USt, nicht in die Kette`;
  else if (marke.art === "skonto-prozent") aria = `${marke.label} – den Euro-Betrag selbst rechnen oder auf = tippen`;
  else aria = `${marke.label || "Betrag"} ${text} in die Kette setzen`;
  return `<button type="button" class="${cls}"
      data-zug-art="${esc(marke.art)}"
      data-zug-feld="${esc(marke.feld || "")}"
      data-zug-wert="${esc(marke.wert ?? "")}"
      data-zug-label="${esc(marke.label || "")}"
      data-zug-rolle="${esc(marke.rolle || "")}"
      data-zug-hinweis="${esc(marke.hinweis || "")}"
      aria-label="${esc(aria)}">${text}</button>`;
}

function kopfFirma(p, rolle) {
  if (!p) return "";
  return `<div class="rg-partei">
    <div class="rg-rolle">${esc(rolle)}</div>
    <strong>${esc(p.name)}</strong><br>
    ${esc(p.adresse)}<br>${esc(p.plzort)}
    ${p.uid ? `<br>UID ${esc(p.uid)}` : ""}
  </div>`;
}

function positionenTabelle(doc) {
  const allein = (doc.positionen || []).length === 1;
  const listenM = allein ? markePassend(doc.marks, (x) => x.feld === "listeneinkaufspreis") : null;
  const rows = (doc.positionen || []).map((p) => {
    const menge = p.menge === 1 && (p.einheit === "Monat" || p.einheit === "Auftrag" || p.einheit === "Fahrt" || p.einheit === "Lieferung")
      ? (p.einheit === "Fahrt" || p.einheit === "Auftrag" ? "1 " + p.einheit : p.einheit)
      : `${formatEur(p.menge, { minDecimals: 0, maxDecimals: 2 })} ${esc(p.einheit)}`;
    const betragZelle = listenM ? zugKnopf(listenM, euro(p.betrag)) : euro(p.betrag);
    return `<tr>
      <td>${esc(p.bezeichnung)}</td>
      <td class="r">${menge}</td>
      <td class="r">${euro(p.einzel)}</td>
      <td class="r">${betragZelle}</td>
    </tr>`;
  }).join("");
  return `<table class="rg-pos">
    <thead><tr><th>Bezeichnung</th><th class="r">Menge</th><th class="r">Einzel €</th><th class="r">Betrag €</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>`;
}

function summenBlock(doc) {
  const m = doc.marks || [];
  const listenM = markePassend(m, (x) => x.feld === "listeneinkaufspreis");
  const rabattM = markePassend(m, (x) => x.feld === "rabatt");
  const nachM = markePassend(m, (x) => x.feld === "rabattierter_preis");
  const frachtM = markePassend(m, (x) => x.feld === "fakturenspesen" || x.feld === "eigene_bezugsspesen");
  const nettoM = markePassend(m, (x) => x.feld === "zielpreis" || (x.feld && x.label && /netto/i.test(x.label)) || (x.art === "betrag" && x.feld && ["energie","miete","hilfsstoffe","werbung","fuhrpark_betrieb"].includes(x.feld)));
  const bruttoM = markePassend(m, (x) => x.art === "brutto");

  const zeilen = [];
  if (doc.typ === "lieferantenrechnung") {
    const listen = (doc.positionen || []).reduce((s, p) => s + Number(p.betrag), 0);
    zeilen.push(["Summe der Positionen", zugKnopf(listenM, euro(listen))]);
    if (doc.rabatt) zeilen.push([esc(doc.rabatt.label), "− " + zugKnopf(rabattM, euro(doc.rabatt.betrag))]);
    if (doc.rabatt) zeilen.push(["Zwischensumme", zugKnopf(nachM, euro(doc.nachRabatt))]);
    if (doc.fracht) zeilen.push([esc(doc.fracht.label) + (doc.fracht.ustSatz ? ` (USt ${formatPct(doc.fracht.ustSatz)})` : ""), "+ " + zugKnopf(frachtM, euro(doc.fracht.betrag))]);
  } else if (doc.typ === "speditionsrechnung") {
    zeilen.push(["Leistung netto", zugKnopf(frachtM, euro(doc.netto))]);
  } else if (doc.positionen) {
    const nettoMarke = nettoM || markePassend(m, (x) => x.art === "betrag" && x.wert === doc.netto);
    zeilen.push(["Nettobetrag", zugKnopf(nettoMarke, euro(doc.netto))]);
  }

  if (!doc.ohneUst && (doc.ustZeilen || []).length) {
    for (const z of doc.ustZeilen) {
      const um = markePassend(m, (x) => x.art === "ust" && Number(x.satz || z.satz) === z.satz && Number(x.wert) === Number(z.betrag))
        || markePassend(m, (x) => x.art === "ust" && Number(x.wert) === Number(z.betrag))
        || markePassend(m, (x) => x.art === "ust");
      const umarke = um && { ...um, satz: z.satz };
      zeilen.push([`USt ${formatPct(z.satz)} auf ${euro(z.basis)}`, "+ " + zugKnopf(umarke, euro(z.betrag))]);
    }
  }

  if (doc.brutto != null && !doc.ohneUst && doc.typ !== "intern") {
    zeilen.push(["Rechnungsbetrag brutto", zugKnopf(bruttoM, euro(doc.brutto))]);
  } else if (doc.typ === "lieferantenrechnung" || doc.typ === "speditionsrechnung" || doc.positionen) {
    if (doc.brutto != null && !doc.ohneUst) zeilen.push(["Rechnungsbetrag brutto", zugKnopf(bruttoM, euro(doc.brutto))]);
  }

  return `<table class="rg-sum"><tbody>${zeilen.map(([l, v]) => `<tr><td>${l}</td><td class="r">${v}</td></tr>`).join("")}</tbody></table>`;
}

function zahlungBlock(doc) {
  if (!doc.zahlung || !doc.zahlung.text) return "";
  const sm = markePassend(doc.marks, (x) => x.art === "skonto-prozent");
  let text = esc(doc.zahlung.text);
  if (sm && doc.zahlung.skontoProzent) {
    const pct = formatPct(doc.zahlung.skontoProzent);
    const knopf = zugKnopf(sm, pct);
    text = text.replace(esc(pct), knopf);
    if (text === esc(doc.zahlung.text)) {
      text += " " + knopf;
    }
  }
  return `<p class="rg-zahlung"><span class="rg-k">Zahlungsbedingungen.</span> ${text}</p>`;
}

export function renderRechnung(doc, opts = {}) {
  const kompakt = opts.kompakt ? " kompakt" : "";
  const sped = doc.typ === "speditionsrechnung" ? " sped" : "";
  const intern = doc.typ === "intern" ? " intern" : "";
  const titel = doc.titel || "Beleg";
  const nr = doc.nr ? `Nr. ${esc(doc.nr)}` : "";
  const datum = doc.datum ? esc(doc.datum) : "";

  if (doc.typ === "intern") {
    return renderIntern(doc, kompakt);
  }

  const iban = doc.lieferant?.iban ? `<div class="rg-iban">IBAN ${esc(doc.lieferant.iban)}</div>` : "";
  if (doc.typ === "speditionsrechnung") {
    const pos = (doc.positionen || [])[0];
    const nettoM = markePassend(doc.marks, (x) => x.feld === "eigene_bezugsspesen");
    const ustM = markePassend(doc.marks, (x) => x.art === "ust");
    const bruM = markePassend(doc.marks, (x) => x.art === "brutto");
    return `<article class="rechnung sped" data-beleg-doc="${esc(doc.id)}">
      <header class="rg-kopf">
        ${kopfFirma(doc.lieferant, "Spediteur")}
        <div class="rg-meta">
          <div class="rg-titel">Speditionsrechnung</div>
          <div>${nr}</div>
          <div>Datum ${datum}</div>
        </div>
      </header>
      <p class="rg-leistung">${esc(pos ? pos.bezeichnung : "")}</p>
      <table class="rg-sum"><tbody>
        <tr><td>Netto (eigene Bezugsspesen)</td><td class="r">${zugKnopf(nettoM, euro(doc.netto))}</td></tr>
        ${(doc.ustZeilen || []).map((z) => `<tr><td>USt ${formatPct(z.satz)}</td><td class="r">${zugKnopf(ustM, euro(z.betrag))}</td></tr>`).join("")}
        <tr><td>Brutto</td><td class="r">${zugKnopf(bruM, euro(doc.brutto))}</td></tr>
      </tbody></table>
      <p class="rg-fuss">Von der Bäckerei selbst beauftragt. Muster für den Unterricht. Alle Namen sind erfunden.</p>
    </article>`;
  }
  if (doc.typ === "lieferantenrechnung" || doc.typ === "sammeluebersicht") {
    return renderLieferantenRechnung(doc);
  }
  return `<article class="rechnung${kompakt}${intern}" data-beleg-doc="${esc(doc.id)}">
    <header class="rg-kopf rg-kopf-3">
      ${kopfFirma(doc.lieferant, "Lieferant")}
      ${kopfFirma(doc.empfaenger, "Rechnungsempfänger")}
      <div class="rg-meta">
        <div class="rg-titel">${esc(titel)}</div>
        <div>${nr}</div>
        <div>Datum ${datum}</div>
        ${doc.lieferdatum ? `<div>Lieferung ${esc(doc.lieferdatum)}</div>` : ""}
      </div>
    </header>
    ${positionenTabelle(doc)}
    ${summenBlock(doc)}
    ${zahlungBlock(doc)}
    ${iban}
    <p class="rg-fuss">Muster für den Unterricht. Alle Namen sind erfunden.</p>
  </article>`;
}

function einstandKasten(doc) {
  const marke = markePassend(doc.marks, (x) => x.feld === "einstandspreis");
  if (!marke) return "";
  return `<div class="rg-einstand">
    <span class="rg-einstand-k">Einstandspreis ohne USt, für die Kostenrechnung</span>
    ${zugKnopf(marke, euro(marke.wert), "zug-einstand")}
  </div>`;
}

function mengenTabelle(doc) {
  const rows = (doc.positionen || []).map((p) => {
    const menge = `${formatEur(p.menge, { minDecimals: 0, maxDecimals: 2 })} ${esc(p.einheit)}`;
    return `<tr><td>${esc(p.bezeichnung)}</td><td class="r">${menge}</td></tr>`;
  }).join("");
  return `<table class="rg-pos">
    <thead><tr><th>Bezeichnung</th><th class="r">Menge</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>`;
}

function empf(doc) {
  const e = doc.empfaenger;
  if (!e) return "";
  const rolle = doc.typ === "sammeluebersicht" ? "Empfänger" : "Rechnungsempfänger";
  return `<div class="rg-partei">
    <div class="rg-rolle">${rolle}</div>
    <strong>${esc(e.name)}</strong><br>
    ${esc(e.adresse)}<br>${esc(e.plzort)}
    ${e.uid ? `<br>UID ${esc(e.uid)}` : ""}
  </div>`;
}

function metaZeilen(doc) {
  return `<div>Nr. ${esc(doc.nr || "")}</div>
    <div>Datum ${esc(doc.datum || "")}</div>
    ${doc.lieferdatum ? `<div>Lieferung ${esc(doc.lieferdatum)}</div>` : ""}`;
}

function rumpf(doc) {
  if (doc.typ === "sammeluebersicht") {
    return `${mengenTabelle(doc)}
    ${einstandKasten(doc)}
    ${doc.fuss ? `<p class="rg-zahlung">${esc(doc.fuss)}</p>` : ""}
    <p class="rg-fuss">Muster für den Unterricht. Alle Namen sind erfunden.</p>`;
  }
  const iban = doc.lieferant?.iban ? `<div class="rg-iban">IBAN ${esc(doc.lieferant.iban)}</div>` : "";
  const badge = doc.lieferhinweis ? `<div class="rg-badge">${esc(doc.lieferhinweis)}</div>` : "";
  return `${badge}
    ${positionenTabelle(doc)}
    ${summenBlock(doc)}
    ${zahlungBlock(doc)}
    ${iban}
    ${einstandKasten(doc)}
    <p class="rg-fuss">Muster für den Unterricht. Alle Namen sind erfunden.</p>`;
}

function renderLieferantenRechnung(doc) {
  const stil = doc.stil || "muehle";
  const L = doc.lieferant || {};
  const uid = L.uid ? `UID ${esc(L.uid)}` : "";
  let kopf = "";
  if (stil === "muehle") {
    kopf = `<header class="rg-kopf-stil">
      <div class="rg-logo-muehle">
        <svg class="rg-marke" viewBox="0 0 48 48" width="38" height="38" aria-hidden="true">
          <circle cx="24" cy="24" r="22" fill="none" stroke="currentColor" stroke-width="1.5"/>
          <path d="M24 8v16M24 24 12 32M24 24l12 8" stroke="currentColor" stroke-width="1.6" fill="none"/>
          <path d="M10 38c6-8 22-8 28 0" fill="none" stroke="currentColor" stroke-width="1.4"/>
        </svg>
        <div>
          <div class="rg-wort">Mühlenhof</div>
          <div class="rg-wort2">Traisen e. U.</div>
          <div class="rg-adr">${esc(L.adresse)} · ${esc(L.plzort)}<br>${uid}</div>
        </div>
      </div>
      <div class="rg-meta">
        <div class="rg-titel">${esc(doc.titel || "Rechnung")}</div>
        ${metaZeilen(doc)}
      </div>
    </header>
    ${empf(doc)}`;
  } else if (stil === "sennerei") {
    kopf = `<header class="rg-band">
      <div class="rg-logo-sennerei">
        <svg class="rg-marke" viewBox="0 0 40 40" width="32" height="32" aria-hidden="true">
          <ellipse cx="20" cy="22" rx="12" ry="10" fill="none" stroke="currentColor" stroke-width="1.8"/>
          <path d="M14 16c2-8 10-8 12 0" fill="none" stroke="currentColor" stroke-width="1.8"/>
        </svg>
        <div class="rg-wort">Sennerei<br>Hochkogel</div>
      </div>
      <div class="rg-meta-light">
        <div class="rg-titel">${esc(doc.titel || "Rechnung")}</div>
        ${metaZeilen(doc)}
      </div>
    </header>
    <div class="rg-zwei">
      ${empf(doc)}
      <div class="rg-partei">
        <div class="rg-rolle">Lieferant</div>
        <strong>${esc(L.name)}</strong><br>
        ${esc(L.adresse)}<br>${esc(L.plzort)}
        ${uid ? `<br>${uid}` : ""}
      </div>
    </div>`;
  } else if (stil === "korn") {
    kopf = `<header class="rg-briefkopf">
      <div class="rg-logo-korn">
        <svg class="rg-marke" viewBox="0 0 48 48" width="34" height="34" aria-hidden="true">
          <path d="M24 42V10M24 16c-8 2-12 8-12 14M24 16c8 2 12 8 12 14M24 24c-7 1-10 6-10 10M24 24c7 1 10 6 10 10" fill="none" stroke="currentColor" stroke-width="1.5"/>
        </svg>
        <div class="rg-wort">Kornkammer Pielach</div>
      </div>
      <div class="rg-ort">${esc(L.adresse)} · ${esc(L.plzort)} · ${uid}</div>
    </header>
    <div class="rg-zwei">
      ${empf(doc)}
      <div class="rg-meta">${metaZeilen(doc)}</div>
    </div>`;
  } else {
    kopf = `<header class="rg-kopf-atelier">
      <div class="rg-logo-atelier">
        <div class="rg-wort">Quelltal</div>
        <div class="rg-wort2">Backzutaten GmbH</div>
        <div class="rg-adr">${esc(L.adresse)} · ${esc(L.plzort)}<br>${uid}</div>
      </div>
      <div class="rg-meta">
        <div class="rg-titel">${esc(doc.titel || "Rechnung")}</div>
        ${metaZeilen(doc)}
      </div>
    </header>
    ${empf(doc)}`;
  }
  return `<article class="rechnung stil-${esc(stil)}" data-beleg-doc="${esc(doc.id)}" data-stil="${esc(stil)}">
    ${kopf}
    ${rumpf(doc)}
  </article>`;
}

function renderIntern(doc, kompakt) {
  const m = doc.marks || [];
  let body = "";
  if (doc.id === "beleg-afa") {
    body = `<table class="rg-pos">
      <thead><tr><th>Anlage (Anteil November)</th><th class="r">FiBu €</th><th class="r">kalk. €</th></tr></thead>
      <tbody>
        ${doc.zeilen.map((z) => `<tr><td>${esc(z.label)}</td><td class="r">${euro(z.fibu)}</td><td class="r">${euro(z.kalk)}</td></tr>`).join("")}
        <tr class="sum"><td>Summe</td>
          <td class="r">${zugKnopf(markePassend(m, (x) => x.rolle === "aufwand"), euro(doc.zeilen.reduce((s, z) => s + z.fibu, 0)))}</td>
          <td class="r">${zugKnopf(markePassend(m, (x) => x.rolle === "kosten"), euro(doc.zeilen.reduce((s, z) => s + z.kalk, 0)))}</td>
        </tr>
      </tbody>
    </table>`;
  } else if (doc.id === "beleg-zinsen") {
    body = `<table class="rg-pos">
      <thead><tr><th>Position</th><th class="r">Betrag €</th></tr></thead>
      <tbody>
        ${doc.zeilen.map((z) => {
          const wert = z.fibu != null ? z.fibu : z.kalk;
          const mk = markePassend(m, (x) => Number(x.wert) === Number(wert));
          return `<tr><td>${esc(z.label)}</td><td class="r">${zugKnopf(mk, euro(wert))}</td></tr>`;
        }).join("")}
      </tbody>
    </table>`;
  } else {
    body = `<table class="rg-pos">
      <thead><tr><th>Position</th><th class="r">Betrag €</th></tr></thead>
      <tbody>
        ${doc.zeilen.map((z) => {
          const mk = markePassend(m, (x) => x.feld === z.feld && (z.betrag == null || Number(x.wert) === Number(z.betrag)) && x.rolle !== "kosten")
            || markePassend(m, (x) => x.feld === z.feld);
          const knopf = zugKnopf(mk, euro(z.betrag), z.feld ? "" : "");
          const data = z.feld ? ` data-beleg="${esc(z.feld)}"` : "";
          return `<tr><td>${esc(z.label)}</td><td class="r"${data}>${knopf}</td></tr>`;
        }).join("")}
        ${doc.zeilen.length > 1 ? `<tr class="sum"><td>Summe</td><td class="r">${euro(doc.zeilen.reduce((s, z) => s + Number(z.betrag || 0), 0))}</td></tr>` : ""}
      </tbody>
    </table>`;
    if (doc.id === "beleg-spende") {
      const nullM = markePassend(m, (x) => x.rolle === "kosten");
      body += `<p class="rg-zahlung">In die Kostenspalte gehört ${zugKnopf(nullM, euro(0))}.</p>`;
    }
  }
  return `<article class="rechnung intern${kompakt}" data-beleg-doc="${esc(doc.id)}">
    <header class="rg-kopf">
      ${kopfFirma(doc.lieferant, doc.id === "beleg-spende" ? "Empfänger der Spende" : "Betrieb")}
      <div class="rg-meta">
        <div class="rg-titel">${esc(doc.titel)}</div>
        ${doc.kopf?.nr ? `<div>Nr. ${esc(doc.kopf.nr)}</div>` : ""}
        <div>${esc(doc.datum || "November 2026")}</div>
        ${doc.kopf?.stelle ? `<div>${esc(doc.kopf.stelle)}</div>` : ""}
      </div>
    </header>
    ${body}
    ${doc.fuss ? `<p class="rg-zahlung">${esc(doc.fuss)}</p>` : ""}
    <p class="rg-fuss">Muster für den Unterricht. Alle Namen sind erfunden.</p>
  </article>`;
}

export function renderBelegStapel(docs, { klappTitel, offen = true } = {}) {
  const innen = docs.map((d, i) => renderRechnung(d, { kompakt: docs.length > 1 && i > 0 })).join("");
  const titel = klappTitel || (docs[0] ? `${docs[0].titel} ${docs[0].lieferant?.name || ""}` : "Beleg");
  const extra = docs.length > 1 ? ` und ${docs.length - 1 === 1 ? "Speditionsrechnung" : docs.length - 1 + " weitere Belege"}` : "";
  return `<details class="beleg-klapp"${offen ? " open" : ""}>
    <summary>${esc(titel)}${esc(extra)}</summary>
    <div class="beleg-stapel">${innen}</div>
  </details>`;
}

export function renderArtenKarte(doc, selected) {
  const betraege = (doc.marks || []).filter((m) => m.art === "betrag" && (m.rolle === "kosten" || !m.rolle || (doc.id !== "beleg-afa" && doc.id !== "beleg-zinsen" && doc.id !== "beleg-spende") || m.rolle === "aufwand"));
  // show primary amounts for the card subtitle
  const sichtbar = (doc.marks || []).filter((m) => m.art === "betrag" && m.rolle !== "aufwand" || (m.art === "betrag" && doc.id === "beleg-spende" && m.rolle === "aufwand"));
  const kurz = (sichtbar.length ? sichtbar : (doc.marks || []).filter((m) => m.art === "betrag")).map((m) => formatEur(m.wert, { withEuro: true })).join(" · ");
  const ids = "";
  // visible handles per kostenart so klick tests can click them
  const griffe = (doc.kostenartIds || []).map((id) =>
    `<button type="button" class="beleg-griff" data-beleg="${esc(id)}" aria-label="${esc(doc.titel)}: ${esc(id)} setzen">${esc(kurzName(id))}</button>`
  ).join("");
  return `<div class="arten-karte${selected ? " wahl" : ""}" data-beleg-doc="${esc(doc.id)}" draggable="true">
    ${ids}
    <div class="arten-karte-k">${esc(doc.lieferant?.name || "Bäckerei Sonnberg")}</div>
    <strong>${esc(doc.titel)}</strong>
    <div class="muted">${esc(kurz)}</div>
    <div class="arten-griffe">${griffe}</div>
  </div>`;
}

function kurzName(id) {
  return {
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
  }[id] || id;
}

export function belegTitelKurz(doc) {
  const map = {
    "beleg-fertigungsmaterial": "Materialverbrauch",
    "beleg-hilfsstoffe": "Hilfsstoffe",
    "beleg-lohn": "Lohnübersicht",
    "beleg-energie": "Energie",
    "beleg-miete": "Miete",
    "beleg-afa": "Anlagenkartei",
    "beleg-zinsen": "Zinsblatt",
    "beleg-unternehmerlohn": "Unternehmerlohn",
    "beleg-werbung": "Werbung",
    "beleg-fuhrpark": "Fuhrpark",
    "beleg-spende": "Spende",
  };
  return map[doc.id] || doc.titel;
}

