/** "="-Felder der Kette: Quelle prüfen und Ergebnis rechnen. Kein Tracking. */
import { parseBetrag, gleicheCents, cents, fromCents, formatEur } from "./format.js";
import { bezugskette } from "./kalkulation.js";
import { FALL } from "./daten.js";

export const GLEICH_FELDER = ["rabattierter_preis", "zielpreis", "skonto", "kassapreis", "einstandspreis"];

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
  skonto: {
    quellen: ["zielpreis"],
    art: "prozent",
    rechnen: (a, prozent) => cents((fromCents(a) * Number(prozent)) / 100),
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

/** Quellen je Ergebnisfeld, abhängig von den sichtbaren Zeilen der Lieferung. */
export function gleichKetteFuer(material) {
  if (!material || material.bezug_modus === "einstand") return {};
  const k = material.kette || {};
  const weiterePosten = cents(k.fakturenspesen) > 0 || cents(k.skonto) > 0 || cents(k.eigene_bezugsspesen) > 0;
  const def = {};
  if (cents(k.rabatt) > 0 && weiterePosten) {
    if (cents(k.fakturenspesen) > 0) def.rabattierter_preis = GLEICH_KETTE.rabattierter_preis;
    else {
      def.zielpreis = {
        quellen: ["listeneinkaufspreis", "rabatt"],
        zeichenFeld: "rabatt",
        rechnen: (a, b) => a - b,
      };
    }
  }
  if (cents(k.fakturenspesen) > 0) def.zielpreis = GLEICH_KETTE.zielpreis;
  if (cents(k.skonto) > 0) {
    const von = (cents(k.fakturenspesen) > 0 || def.zielpreis) ? "zielpreis" : "rabattierter_preis";
    def.skonto = {
      quellen: [von],
      art: "prozent",
      prozent: material.skonto_prozent,
      rechnen: (a) => cents((fromCents(a) * Number(material.skonto_prozent)) / 100),
    };
    def.kassapreis = { quellen: [von, "skonto"], zeichenFeld: "skonto", rechnen: (a, b) => a - b };
  }
  if (!weiterePosten && cents(k.rabatt) > 0) {
    def.einstandspreis = {
      quellen: ["listeneinkaufspreis", "rabatt"],
      zeichenFeld: "rabatt",
      rechnen: (a, b) => a - b,
    };
    return def;
  }
  let von = "listeneinkaufspreis";
  if (cents(k.skonto) > 0) von = "kassapreis";
  else if (cents(k.fakturenspesen) > 0) von = "zielpreis";
  else if (cents(k.rabatt) > 0) von = "rabattierter_preis";
  if (cents(k.eigene_bezugsspesen) > 0) {
    def.einstandspreis = {
      quellen: [von, "eigene_bezugsspesen"],
      zeichenFeld: "eigene_bezugsspesen",
      rechnen: (a, b) => a + b,
    };
  } else {
    def.einstandspreis = { quellen: [von], rechnen: (a) => a };
  }
  return def;
}

function defFuer(feld, material) {
  if (material) return gleichKetteFuer(material)[feld] || null;
  return GLEICH_KETTE[feld] || null;
}

export function istGleichFeld(name, material) {
  if (material) return !!defFuer(name, material);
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

export function gleichSchritte(feld, material) {
  const def = defFuer(feld, material);
  if (!def) return [];
  if (def.art === "prozent") {
    return [
      { art: "feld", id: def.quellen[0] },
      { art: "prozent", id: "skonto-prozent" },
    ];
  }
  if (def.quellen.length === 1) return [{ art: "feld", id: def.quellen[0] }];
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
export function pruefeGleichFeld(werte, feld, soll, material) {
  const def = defFuer(feld, material);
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
      schritte: gleichSchritte(feld, material),
      problem,
    };
  }
  const basisCents = wertCents(werte, def.quellen[0]);
  const startCents = def.art === "prozent" ? 0 : basisCents;
  let ergebnis;
  if (def.art === "prozent") {
    const pct = def.prozent;
    ergebnis = pct != null ? def.rechnen(basisCents, pct) : soll.skonto;
  } else if (def.quellen.length === 1) {
    ergebnis = def.rechnen(basisCents);
  } else {
    ergebnis = def.rechnen(basisCents, wertCents(werte, def.quellen[1]));
  }
  return { ok: true, fehlt, falsch, hinweis: null, ergebnis, startCents, schritte: gleichSchritte(feld, material), problem: null };
}

/** Kostenspalte im BÜB: Aufwand − eingegebene Abgrenzung + eingegebene Abgrenzung.
 * Ohne eingabe (z. B. in den Tests mit Fallzeilen) gelten die Soll-Abgrenzungen. */
export function gleichBuebErgebnis(zeile, eingabe) {
  if (!zeile) return { ok: false, ergebnis: null, schritte: [] };
  const startCents = cents(zeile.aufwand);
  const minus = eingabe
    ? (parseBetrag(eingabe.minus) ?? 0)
    : cents(zeile.abgrenzung_minus || 0);
  const plus = eingabe
    ? (parseBetrag(eingabe.plus) ?? 0)
    : cents(zeile.abgrenzung_plus || 0);
  const ergebnis = startCents - minus + plus;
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
