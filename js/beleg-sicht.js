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
  else if (marke.art === "skonto-prozent") aria = `${marke.label} – den Euro-Betrag selbst rechnen`;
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

function renderIntern(doc, kompakt) {
  const m = doc.marks || [];
  let body = "";
  if (doc.id === "beleg-afa") {
    body = `<table class="rg-pos">
      <thead><tr><th>Anlage (Anteil November)</th><th class="r">AfA Buchhaltung €</th><th class="r">kalk. AfA €</th></tr></thead>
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

