/** "="-Felder der Kette: Quelle prüfen und Ergebnis rechnen. Kein Tracking. */
import { parseBetrag, gleicheCents, cents, fromCents, formatEur } from "./format.js";
import { bezugskette } from "./kalkulation.js";
import { FALL } from "./daten.js";

export const GLEICH_FELDER = ["rabattierter_preis", "zielpreis", "kassapreis", "einstandspreis"];

const FELD_TEXT = {
  listeneinkaufspreis: "den Listeneinkaufspreis",
  rabatt: "den Lieferantenrabatt",
  rabattierter_preis: "den rabattierten Preis",
  fakturenspesen: "Fakturenspesen",
  zielpreis: "den Zielpreis",
  skonto: "das Skonto",
  kassapreis: "den Kassapreis",
  eigene_bezugsspesen: "die eigenen Bezugsspesen",
  einstandspreis: "den Einstandspreis",
};

/** Quellen und Rechenzeichen je Ergebnisfeld, in der Reihenfolge der Animation. */
export const GLEICH_KETTE = {
  rabattierter_preis: {
    quellen: ["listeneinkaufspreis", "rabatt"],
    zeichenFeld: "rabatt",
    rechnen: (a, b) => a - b,
  },
  zielpreis: {
    quellen: ["rabattierter_preis", "fakturenspesen"],
    zeichenFeld: "fakturenspesen",
    rechnen: (a, b) => a + b,
  },
  kassapreis: {
    quellen: ["zielpreis", "skonto"],
    zeichenFeld: "skonto",
    rechnen: (a, b) => a - b,
  },
  einstandspreis: {
    quellen: ["kassapreis", "eigene_bezugsspesen"],
    zeichenFeld: "eigene_bezugsspesen",
    rechnen: (a, b) => a + b,
  },
};

export function istGleichFeld(name) {
  return GLEICH_FELDER.includes(name);
}

export function wertCents(werte, feld) {
  const raw = werte?.[feld];
  if (raw === "" || raw == null) return null;
  if (typeof raw === "number" && Number.isFinite(raw)) return cents(raw);
  return parseBetrag(raw);
}

export function sollKetteMaterial(materialId) {
  const m = FALL.materialien.find((x) => x.id === materialId);
  if (!m) return null;
  return bezugskette({
    lep: m.listeneinkaufspreis,
    rabattProzent: m.rabatt_prozent,
    faktura: m.fakturenspesen,
    skontoProzent: m.skonto_prozent,
    eigene: m.eigene_bezugsspesen,
  });
}

export function gleichSchritte(feld) {
  const def = GLEICH_KETTE[feld];
  if (!def) return [];
  const [links, rechts] = def.quellen;
  return [
    { art: "feld", id: links },
    { art: "zeichen", id: def.zeichenFeld },
    { art: "feld", id: rechts },
  ];
}

export function hinweisQuelle(feld, fehlt) {
  if (feld === "fakturenspesen") return "Zuerst Fakturenspesen richtig eintragen.";
  const w = FELD_TEXT[feld] || feld;
  return fehlt ? `Zuerst ${w} eintragen.` : `Zuerst ${w} richtig eintragen.`;
}

/**
 * Prüft die Quellfelder gegen die Sollwerte und liefert das Ergebnis in Cents.
 * Das Feld füllt sich nur, wenn jede Quelle ausgefüllt und richtig ist.
 */
export function pruefeGleichFeld(werte, feld, soll) {
  const def = GLEICH_KETTE[feld];
  if (!def || !soll) {
    return { ok: false, fehlt: [], falsch: [], hinweis: "Dieses Feld rechnet nicht selbst.", ergebnis: null, startCents: null, schritte: [], problem: null };
  }
  const fehlt = [];
  const falsch = [];
  for (const q of def.quellen) {
    const got = wertCents(werte, q);
    if (got == null) fehlt.push(q);
    else if (!gleicheCents(got, soll[q])) falsch.push(q);
  }
  const problem = fehlt[0] || falsch[0] || null;
  if (problem) {
    return {
      ok: false,
      fehlt,
      falsch,
      hinweis: hinweisQuelle(problem, fehlt.includes(problem)),
      ergebnis: null,
      startCents: null,
      schritte: gleichSchritte(feld),
      problem,
    };
  }
  const startCents = wertCents(werte, def.quellen[0]);
  const ergebnis = def.rechnen(startCents, wertCents(werte, def.quellen[1]));
  return { ok: true, fehlt, falsch, hinweis: null, ergebnis, startCents, schritte: gleichSchritte(feld), problem: null };
}

/** Kostenspalte im BÜB: Aufwand − Abgrenzung + Abgrenzung. */
export function gleichBuebErgebnis(zeile) {
  if (!zeile) return { ok: false, ergebnis: null, schritte: [] };
  const startCents = cents(zeile.aufwand);
  const ergebnis = startCents - cents(zeile.abgrenzung_minus || 0) + cents(zeile.abgrenzung_plus || 0);
  return {
    ok: true,
    ergebnis,
    startCents,
    schritte: [
      { art: "zelle", id: "aufwand" },
      { art: "zelle", id: "minus" },
      { art: "zelle", id: "plus" },
    ],
  };
}


/** Während des Zählens nur ganze Euro, Cent erst mit dem Endwert. */
export function formatZaehlSchritt(aktuellCents, endeCents, fertig = false) {
  if (fertig) return formatEur(fromCents(endeCents));
  const euro = Math.round(Number(aktuellCents) / 100);
  return formatEur(euro, { minDecimals: 0, maxDecimals: 0 });
}

export { fromCents };
