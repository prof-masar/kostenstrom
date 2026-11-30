/** Unterrichtsbelege zur Bäckerei Sonnberg. Alle Namen und Firmen sind erfunden.
 *  UID und IBAN sind eindeutig ungültige Musternummern (ATU00000000, AT00 …), kein Firmenbuch.
 *  Beträge werden aus den Falldaten abgeleitet, damit die Kette unverändert bleibt.
 */
import { FALL } from "./daten.js";
import { cents, fromCents, formatEur, formatPct } from "./format.js";

export const EMPFAENGER = {
  name: "Bäckerei Sonnberg e. U.",
  adresse: "Sonnberggasse 7",
  plzort: "1230 Wien",
  uid: "ATU00000000",
};

export function ustCents(nettoCents, satz) {
  return Math.round(Number(nettoCents) * Number(satz) / 100);
}

function eur(n, opts) {
  return formatEur(n, { minDecimals: 2, maxDecimals: 2, ...opts });
}

function pos(bezeichnung, menge, einheit, einzel, ustSatz = 10) {
  const betrag = fromCents(Math.round(cents(menge) * Number(einzel)));
  // menge may be integer kg; better: menge * einzel in cents
  const betragC = Math.round(Number(menge) * cents(einzel));
  return {
    bezeichnung,
    menge,
    einheit,
    einzel: Number(einzel),
    betrag: fromCents(betragC),
    ustSatz,
  };
}

function summePos(positionen) {
  return fromCents(positionen.reduce((s, p) => s + cents(p.betrag), 0));
}

function ustBloecke(teile) {
  const map = new Map();
  for (const t of teile) {
    if (!t.ustSatz) continue;
    const key = t.ustSatz;
    const cur = map.get(key) || { satz: key, basisC: 0, betragC: 0 };
    cur.basisC += cents(t.basis);
    map.set(key, cur);
  }
  const zeilen = [...map.values()].map((z) => {
    z.betragC = ustCents(z.basisC, z.satz);
    return { satz: z.satz, basis: fromCents(z.basisC), betrag: fromCents(z.betragC), art: "ust" };
  });
  const ustC = zeilen.reduce((s, z) => s + cents(z.betrag), 0);
  return { zeilen, ust: fromCents(ustC) };
}

const LIEFERANTEN = {
  weizenmehl: {
    name: "Mühlenhof Traisen e. U.",
    adresse: "Traisenweg 14",
    plzort: "3100 St. Pölten",
    uid: "ATU00000001",
    iban: "AT00 0000 0000 0000 0001",
    nr: "RE-2026-1108",
    datum: "3. November 2026",
    lieferdatum: "3. November 2026",
  },
  roggenmehl: {
    name: "Kornkammer Pielach e. U.",
    adresse: "Pielachweg 8",
    plzort: "3212 Sitzenberg",
    uid: "ATU00000002",
    iban: "AT00 0000 0000 0000 0002",
    nr: "RE-2026-4412",
    datum: "5. November 2026",
    lieferdatum: "5. November 2026",
  },
  butter: {
    name: "Sennerei Hochkogel e. U.",
    adresse: "Hochkogelstraße 9",
    plzort: "4645 Grünau im Almtal",
    uid: "ATU00000003",
    iban: "AT00 0000 0000 0000 0003",
    nr: "SEN-2026-1107",
    datum: "7. November 2026",
    lieferdatum: "7. November 2026",
  },
  uebrige_rohstoffe: {
    name: "Backzutaten Quelltal GmbH",
    adresse: "Ateliergasse 5",
    plzort: "1070 Wien",
    uid: "ATU00000004",
    iban: "AT00 0000 0000 0000 0004",
    nr: "2026-0871",
    datum: "4. November 2026",
    lieferdatum: "4. November 2026",
  },
};

const BELEG_STIL = {
  weizenmehl: "muehle",
  roggenmehl: "korn",
  butter: "sennerei",
  uebrige_rohstoffe: "atelier",
};

const SPEDITEUR = {
  name: "Fuhrwerk Grabenhorst e. U.",
  adresse: "Lagerstraße 22",
  plzort: "2320 Schwechat",
  uid: "ATU00000005",
  iban: "AT00 0000 0000 0000 0005",
};

const SPED_NR = {
  weizenmehl: { nr: "LS-26-3301", datum: "3. November 2026", leistung: "Anfuhr Weizenmehl Type 700 zur Bäckerei Sonnberg, 1230 Wien" },
  roggenmehl: { nr: "LS-26-3318", datum: "5. November 2026", leistung: "Anteil Anfuhr Roggenmehl zur Bäckerei Sonnberg, 1230 Wien" },
  butter: { nr: "LS-26-3344", datum: "7. November 2026", leistung: "Kühltransport Butter ab Lager des Spediteurs zur Bäckerei Sonnberg" },
  uebrige_rohstoffe: { nr: "LS-26-3320", datum: "4. November 2026", leistung: "Abholung übrige Rohstoffe und Zustellung an die Bäckerei Sonnberg" },
};

const UEBRIGE_POSITIONEN = [
  pos("Kristallzucker", 200, "kg", 1.2, 10),
  pos("Vollei (pasteurisiert)", 40, "kg", 4.0, 10),
  pos("Kakaopulver", 40, "kg", 8.0, 10),
  pos("Backhefe", 20, "kg", 5.0, 10),
  pos("Siedesalz", 50, "kg", 0.4, 10),
  pos("Marillenmarmelade", 20, "kg", 4.0, 10),
  pos("Kuvertüre", 10, "kg", 8.0, 10),
];

function positionenFuer(m) {
  if (m.id === "uebrige_rohstoffe") return UEBRIGE_POSITIONEN;
  return [pos(m.name, m.menge, m.einheit, m.listenpreis_je, 10)];
}

function skontoFrist(datum, tage = 10) {
  // Human-written dates stay as given in LIEFERANTEN; payment text uses fixed November dates.
  const map = {
    weizenmehl: { netto: "3. Dezember 2026", skonto: "13. November 2026" },
    roggenmehl: { netto: "5. Dezember 2026", skonto: "15. November 2026" },
    butter: { netto: "7. Dezember 2026", skonto: "17. November 2026" },
    uebrige_rohstoffe: { netto: "4. Dezember 2026", skonto: "14. November 2026" },
  };
  return map[datum] || { netto: "30 Tage", skonto: `${tage} Tage` };
}

function zahlungFuer(m, frist) {
  if (!m.skonto_prozent) {
    const frei = m.lieferbedingung === "frei Haus" ? " Zustellung frei Haus." : "";
    return { text: `Zahlbar bis ${frist.netto} ohne Abzug.${frei}`, skontoProzent: 0, skontoBis: null };
  }
  return {
    text: `Zahlbar bis ${frist.netto} ohne Abzug. Bei Zahlung bis ${frist.skonto} ${formatPct(m.skonto_prozent)} Skonto.`,
    skontoProzent: m.skonto_prozent,
    skontoBis: frist.skonto,
  };
}

function sammelUebersicht(m) {
  const L = LIEFERANTEN[m.id];
  return {
    id: `${m.id}-sammel`,
    typ: "sammeluebersicht",
    materialId: m.id,
    titel: "Sammelübersicht",
    lieferant: L,
    empfaenger: EMPFAENGER,
    nr: L.nr,
    datum: L.datum,
    lieferdatum: L.lieferdatum,
    positionen: positionenFuer(m).map((p) => ({
      bezeichnung: p.bezeichnung,
      menge: p.menge,
      einheit: p.einheit,
    })),
    rabatt: null,
    nachRabatt: null,
    fracht: null,
    netto: null,
    ustZeilen: [],
    ust: 0,
    brutto: null,
    ohneUst: true,
    stil: BELEG_STIL[m.id] || "atelier",
    bezugKurz: true,
    zahlung: { text: "", skontoProzent: 0 },
    marks: [{
      art: "betrag",
      feld: "einstandspreis",
      wert: m.kette.einstandspreis,
      label: "Einstandspreis (ohne USt)",
    }],
    fuss: "Der Einstandspreis der gesamten Lieferung ist schon ermittelt. Du übernimmst ihn in die Kette.",
  };
}

/** Lieferantenrechnung (und optional Speditionsrechnung) zu einer Lieferung. */
export function belegeBezug(materialId) {
  const m = FALL.materialien.find((x) => x.id === materialId);
  if (!m) return null;
  if (m.beleg_form === "sammel") {
    return { material: m, docs: [sammelUebersicht(m)] };
  }
  const L = LIEFERANTEN[m.id];
  const positionen = positionenFuer(m);
  const listen = summePos(positionen);
  if (cents(listen) !== cents(m.listeneinkaufspreis)) {
    throw new Error(`Listenpreis ${m.id}: Beleg ${listen} ≠ Fall ${m.listeneinkaufspreis}`);
  }
  const rabatt = m.kette.rabatt;
  const nachRabatt = m.kette.rabattierter_preis;
  const fracht = m.kette.fakturenspesen;
  const frachtLabel = (m.fakturenspesen_text && m.fakturenspesen_text !== "keine")
    ? m.fakturenspesen_text
    : "Fracht";
  const netto = m.kette.zielpreis;
  const wareBasis = nachRabatt;
  const bloecke = [];
  bloecke.push({ ustSatz: 10, basis: wareBasis });
  if (cents(fracht) > 0) bloecke.push({ ustSatz: 20, basis: fracht });
  const { zeilen: ustZeilen, ust } = ustBloecke(bloecke);
  const brutto = fromCents(cents(netto) + cents(ust));
  const frist = skontoFrist(m.id);

  const lieferung = {
    id: `${m.id}-lief`,
    typ: "lieferantenrechnung",
    materialId: m.id,
    titel: "Rechnung",
    lieferant: L,
    empfaenger: EMPFAENGER,
    nr: L.nr,
    datum: L.datum,
    lieferdatum: L.lieferdatum,
    positionen,
    rabatt: cents(rabatt) > 0 ? {
      prozent: m.rabatt_prozent,
      betrag: rabatt,
      label: `abzüglich ${formatPct(m.rabatt_prozent)} ${m.rabatt_text || "Rabatt"}`,
    } : null,
    nachRabatt,
    fracht: cents(fracht) > 0 ? { betrag: fracht, ustSatz: 20, label: frachtLabel } : null,
    netto,
    ustZeilen,
    ust,
    brutto,
    stil: BELEG_STIL[m.id] || "muehle",
    bezugKurz: m.bezug_modus === "einstand",
    lieferhinweis: m.lieferbedingung === "frei Haus" ? "Zustellung frei Haus" : "",
    zahlung: zahlungFuer(m, frist),
    marks: buildBezugMarks(m, { listen, rabatt, nachRabatt, fracht, netto, brutto, ustZeilen }),
  };

  const docs = [lieferung];
  if (m.bezug_modus !== "einstand" && cents(m.eigene_bezugsspesen) > 0) {
    docs.push(spedRechnung(m));
  }
  return { material: m, docs };
}

function spedRechnung(m) {
  const S = SPED_NR[m.id];
  const netto = m.eigene_bezugsspesen;
  const ust = fromCents(ustCents(cents(netto), 20));
  const brutto = fromCents(cents(netto) + cents(ust));
  return {
    id: `${m.id}-sped`,
    typ: "speditionsrechnung",
    materialId: m.id,
    titel: "Speditionsrechnung",
    lieferant: SPEDITEUR,
    empfaenger: EMPFAENGER,
    nr: S.nr,
    datum: S.datum,
    lieferdatum: S.datum,
    positionen: [{ bezeichnung: S.leistung, menge: 1, einheit: "Fahrt", einzel: netto, betrag: netto, ustSatz: 20 }],
    rabatt: null,
    nachRabatt: netto,
    fracht: null,
    netto,
    ustZeilen: [{ satz: 20, basis: netto, betrag: ust, art: "ust" }],
    ust,
    brutto,
    zahlung: { text: "Zahlbar innerhalb von 14 Tagen ohne Abzug.", skontoProzent: 0, skontoBis: null },
    marks: [
      { art: "betrag", feld: "eigene_bezugsspesen", wert: netto, label: "Netto (eigene Bezugsspesen)" },
      { art: "ust", feld: null, wert: ust, label: "USt 20 %" },
      { art: "brutto", feld: null, wert: brutto, label: "Brutto" },
    ],
  };
}

function buildBezugMarks(m, z) {
  const marks = [];
  const kurz = m.bezug_modus === "einstand";
  if (!kurz) {
    marks.push({ art: "betrag", feld: "listeneinkaufspreis", wert: z.listen, label: "Listeneinkaufspreis" });
    if (cents(z.rabatt) > 0) {
      const name = m.rabatt_text || "Rabatt";
      marks.push({ art: "betrag", feld: "rabatt", wert: z.rabatt, label: `${name} ${formatPct(m.rabatt_prozent)}` });
      marks.push({ art: "betrag", feld: "rabattierter_preis", wert: z.nachRabatt, label: "nach Rabatt" });
    }
    if (cents(z.fracht) > 0) {
      marks.push({ art: "betrag", feld: "fakturenspesen", wert: z.fracht, label: "Fakturenspesen" });
    }
    marks.push({ art: "betrag", feld: "zielpreis", wert: z.netto, label: "Rechnungsbetrag netto (Zielpreis)" });
  }
  for (const u of z.ustZeilen) {
    marks.push({ art: "ust", feld: null, wert: u.betrag, satz: u.satz, label: `USt ${formatPct(u.satz)}` });
  }
  marks.push({ art: "brutto", feld: null, wert: z.brutto, label: "Rechnungsbetrag brutto" });
  if (!kurz && m.skonto_prozent) {
    marks.push({ art: "skonto-prozent", feld: null, wert: m.skonto_prozent, label: `Skonto ${formatPct(m.skonto_prozent)}` });
  }
  if (kurz) {
    marks.push({
      art: "betrag",
      feld: "einstandspreis",
      wert: m.kette.einstandspreis,
      label: "Einstandspreis (ohne USt)",
    });
  }
  return marks;
}

/** Prüfung, ob ein markierter Betrag in die Kette bzw. den BÜB darf. */
export function bewerteZug(marke, zielFeld) {
  if (!marke) return { ok: false, hinweis: "Kein Betrag gewählt." };
  if (marke.art === "ust") {
    return {
      ok: false,
      grund: "ust",
      hinweis: "Die Umsatzsteuer gehört nicht in die Kette. Du rechnest hier nur mit Nettobeträgen.",
    };
  }
  if (marke.art === "brutto") {
    return {
      ok: false,
      grund: "brutto",
      hinweis: "Der Bruttobetrag enthält die USt. In die Kette kommt der Nettobetrag.",
    };
  }
  if (marke.art === "skonto-prozent") {
    return {
      ok: false,
      grund: "skonto-prozent",
      hinweis: `${formatPct(marke.wert)} Skonto stehen in den Zahlungsbedingungen. Den Euro-Betrag rechnest du vom Zielpreis (vom Hundert) oder tippst auf =, wenn der Zielpreis stimmt.`,
    };
  }
  if (marke.art === "hinweis") {
    return { ok: false, grund: "hinweis", hinweis: marke.hinweis || "Diesen Betrag setzt du selbst ein." };
  }
  if (marke.art !== "betrag" || marke.wert == null) {
    return { ok: false, hinweis: "Dieser Wert lässt sich nicht in die Kette setzen." };
  }
  return { ok: true, feld: zielFeld || marke.feld, wert: marke.wert };
}

/* ---------- Kostenarten-Belege ---------- */

function typRechnung({ id, titel, kostenartIds, lieferant, nr, datum, positionen, ustSaetze, marks, fuss, typ, ohneUst }) {
  const netto = fromCents(positionen.reduce((s, p) => s + cents(p.betrag), 0));
  let ustZeilen = [];
  let ust = 0;
  let brutto = netto;
  if (!ohneUst) {
    const bloecke = [];
    for (const p of positionen) {
      if (p.ustSatz) bloecke.push({ ustSatz: p.ustSatz, basis: p.betrag });
    }
    if (ustSaetze) bloecke.push(...ustSaetze);
    const u = ustBloecke(bloecke);
    ustZeilen = u.zeilen;
    ust = u.ust;
    brutto = fromCents(cents(netto) + cents(ust));
  }
  return {
    id,
    typ: typ || "rechnung",
    titel,
    kostenartIds,
    lieferant,
    empfaenger: EMPFAENGER,
    nr,
    datum,
    lieferdatum: datum,
    positionen,
    rabatt: null,
    nachRabatt: netto,
    fracht: null,
    netto,
    ustZeilen,
    ust,
    brutto,
    ohneUst: !!ohneUst,
    zahlung: ohneUst ? { text: "", skontoProzent: 0 } : { text: "Zahlbar innerhalb von 14 Tagen ohne Abzug.", skontoProzent: 0 },
    marks,
    fuss,
  };
}

function intern({ id, titel, kostenartIds, kopf, zeilen, marks, fuss }) {
  return {
    id,
    typ: "intern",
    titel,
    kostenartIds,
    kopf,
    zeilen,
    marks,
    fuss,
    lieferant: { name: EMPFAENGER.name, adresse: EMPFAENGER.adresse, plzort: EMPFAENGER.plzort, uid: EMPFAENGER.uid },
    empfaenger: EMPFAENGER,
    nr: kopf?.nr || id,
    datum: "November 2026",
  };
}

export function belegeArten() {
  const row = (id) => FALL.kostenartenrechnung.bueb.find((r) => r.kostenart_id === id);

  const material = intern({
    id: "beleg-fertigungsmaterial",
    titel: "Materialverbrauch November",
    kostenartIds: ["fertigungsmaterial"],
    kopf: { nr: "ME-11-2026", stelle: "Lager / Backstube" },
    zeilen: FALL.materialien.map((m) => {
      const einstand = m.kette.einstandspreis;
      const text = m.einheit === "Lieferung"
        ? `${m.name}, gesamte Lieferung`
        : `${m.name}, ${formatEur(m.menge, { minDecimals: 0, maxDecimals: 0 })} ${m.einheit}`;
      return { label: text, betrag: einstand, feld: "fertigungsmaterial" };
    }),
    marks: [{ art: "betrag", feld: "fertigungsmaterial", wert: row("fertigungsmaterial").kosten, label: "Verbrauch zum Einstandspreis" }],
    fuss: "Summe der Einstandspreise aus der Bezugskalkulation. Das ist der Verbrauch im November.",
  });

  const hilfs = typRechnung({
    id: "beleg-hilfsstoffe",
    titel: "Rechnung",
    kostenartIds: ["hilfsstoffe"],
    typ: "rechnung",
    lieferant: { name: "Pack und Pflege Steinfeld e. U.", adresse: "Steinfeldgasse 9", plzort: "2700 Wiener Neustadt", uid: "ATU00000006", iban: "AT00 0000 0000 0000 0006" },
    nr: "RE-26-5521",
    datum: "8. November 2026",
    positionen: [
      pos("Backpapier, 80 Rollen", 80, "Rolle", 1.5, 20),
      pos("Verpackungstüten", 2000, "Stück", 0.06, 20),
      pos("Reiniger für die Backstube", 20, "Kanister", 6.0, 20),
    ],
    marks: [
      { art: "betrag", feld: "hilfsstoffe", wert: 360, label: "Netto Hilfsstoffe" },
      { art: "ust", feld: null, wert: fromCents(ustCents(cents(360), 20)), label: "USt 20 %" },
      { art: "brutto", feld: null, wert: fromCents(cents(360) + ustCents(cents(360), 20)), label: "Brutto" },
    ],
  });

  const lohn = intern({
    id: "beleg-lohn",
    titel: "Lohnübersicht November 2026",
    kostenartIds: ["fertigungslohn", "hilfsloehne", "gehaelter"],
    kopf: { nr: "LO-11-2026", stelle: "Personalverrechnung" },
    zeilen: [
      { label: "Fertigungslöhne Backstube", betrag: 3600, feld: "fertigungslohn", konto: "6200" },
      { label: "Hilfslöhne (Lager, Reinigung, Fahrer)", betrag: 540, feld: "hilfsloehne", konto: "6210" },
      { label: "Gehälter (Büro und Verkauf)", betrag: 1800, feld: "gehaelter", konto: "6400" },
    ],
    marks: [
      { art: "betrag", feld: "fertigungslohn", wert: 3600, label: "Fertigungslöhne" },
      { art: "betrag", feld: "hilfsloehne", wert: 540, label: "Hilfslöhne" },
      { art: "betrag", feld: "gehaelter", wert: 1800, label: "Gehälter" },
    ],
    fuss: "Löhne und Gehälter stehen ohne USt. Die Beträge sind der Aufwand und zugleich die Kosten.",
  });

  const energie = typRechnung({
    id: "beleg-energie",
    titel: "Energieabrechnung",
    kostenartIds: ["energie"],
    lieferant: { name: "Stadtwerke Nebelbach AG", adresse: "Werkplatz 1", plzort: "2340 Mödling", uid: "ATU00000007", iban: "AT00 0000 0000 0000 0007" },
    nr: "EA-2026-11-088",
    datum: "12. November 2026",
    positionen: [
      pos("Strom, Backstube und Laden, November", 1, "Monat", 420, 20),
      pos("Gas für die Öfen, November", 1, "Monat", 300, 20),
    ],
    marks: [
      { art: "betrag", feld: "energie", wert: 720, label: "Netto Energie" },
      { art: "ust", feld: null, wert: fromCents(ustCents(cents(720), 20)), label: "USt 20 %" },
      { art: "brutto", feld: null, wert: fromCents(cents(720) + ustCents(cents(720), 20)), label: "Brutto" },
    ],
  });

  const miete = typRechnung({
    id: "beleg-miete",
    titel: "Mietvorschreibung",
    kostenartIds: ["miete"],
    lieferant: { name: "Hausverwaltung Kahleneck GmbH", adresse: "Kahleneck 4", plzort: "1190 Wien", uid: "ATU00000008", iban: "AT00 0000 0000 0000 0008" },
    nr: "MV-2026-11-17",
    datum: "2. November 2026",
    positionen: [
      pos("Miete Geschäftsraum Sonnberggasse 7, November 2026", 1, "Monat", 500, 20),
    ],
    marks: [
      { art: "betrag", feld: "miete", wert: 500, label: "Netto Miete" },
      { art: "ust", feld: null, wert: fromCents(ustCents(cents(500), 20)), label: "USt 20 %" },
      { art: "brutto", feld: null, wert: fromCents(cents(500) + ustCents(cents(500), 20)), label: "Brutto" },
    ],
  });

  const afa = intern({
    id: "beleg-afa",
    titel: "Abschreibungsblatt, Anlagenkartei",
    kostenartIds: ["kalk_afa"],
    kopf: { nr: "AN-11-2026", stelle: "Anlagenkartei" },
    zeilen: [
      { label: "Etagenofen (AHK 36 000 €, 10 Jahre)", fibu: 300, kalk: 360 },
      { label: "Knetmaschine (AHK 9 600 €, 8 Jahre)", fibu: 100, kalk: 120 },
    ],
    marks: [
      { art: "betrag", feld: "kalk_afa", wert: 400, label: "AfA laut Buchhaltung (Aufwand)", rolle: "aufwand" },
      { art: "betrag", feld: "kalk_afa", wert: 480, label: "kalkulatorische AfA (Kosten)", rolle: "kosten" },
    ],
    fuss: "In der Buchhaltung stehen 400,00 €. In die Kostenspalte kommt die kalkulatorische AfA 480,00 €.",
  });

  const zinsen = intern({
    id: "beleg-zinsen",
    titel: "Zinsblatt November 2026",
    kostenartIds: ["kalk_zinsen"],
    kopf: { nr: "ZI-11-2026", stelle: "Finanzierung" },
    zeilen: [
      { label: "Sollzinsen Regionalbank Hügelland AG, Kontoauszug", fibu: 60, kalk: null, feldHint: "aufwand" },
      { label: "kalkulatorische Zinsen auf das betriebsnotwendige Kapital", fibu: null, kalk: 100, feldHint: "kosten" },
    ],
    marks: [
      { art: "betrag", feld: "kalk_zinsen", wert: 60, label: "Bankzinsen (Aufwand)", rolle: "aufwand" },
      { art: "betrag", feld: "kalk_zinsen", wert: 100, label: "kalkulatorische Zinsen (Kosten)", rolle: "kosten" },
    ],
    fuss: "Die Bankzinsen gehen aus der Kostenspalte heraus. Herein kommen die kalkulatorischen Zinsen.",
  });

  const ulo = intern({
    id: "beleg-unternehmerlohn",
    titel: "Kalkulationsblatt Unternehmerlohn",
    kostenartIds: ["kalk_unternehmerlohn"],
    kopf: { nr: "UL-11-2026", stelle: "Kostenrechnung" },
    zeilen: [
      { label: "Angemessener Unternehmerlohn für November (kein Aufwand in der Buchhaltung)", betrag: 800, feld: "kalk_unternehmerlohn" },
    ],
    marks: [
      { art: "betrag", feld: "kalk_unternehmerlohn", wert: 800, label: "kalkulatorischer Unternehmerlohn" },
    ],
    fuss: "In der Buchhaltung steht 0. In die Kostenspalte kommt 800,00 €.",
  });

  const werbung = typRechnung({
    id: "beleg-werbung",
    titel: "Rechnung",
    kostenartIds: ["werbung"],
    lieferant: { name: "Druckatelier Blattwerk e. U.", adresse: "Blattgasse 3", plzort: "1110 Wien", uid: "ATU00000009", iban: "AT00 0000 0000 0000 0009" },
    nr: "DR-26-1902",
    datum: "10. November 2026",
    positionen: [
      pos("Handzettel November, Druck und Verteilung", 1, "Auftrag", 160, 20),
    ],
    marks: [
      { art: "betrag", feld: "werbung", wert: 160, label: "Netto Werbung" },
      { art: "ust", feld: null, wert: fromCents(ustCents(cents(160), 20)), label: "USt 20 %" },
      { art: "brutto", feld: null, wert: fromCents(cents(160) + ustCents(cents(160), 20)), label: "Brutto" },
    ],
  });

  const fuhr = typRechnung({
    id: "beleg-fuhrpark",
    titel: "Rechnung",
    kostenartIds: ["fuhrpark_betrieb"],
    lieferant: { name: "Werkstatt Auland e. U.", adresse: "Auland 16", plzort: "2351 Wiener Neudorf", uid: "ATU00000010", iban: "AT00 0000 0000 0000 0010" },
    nr: "WA-26-0774",
    datum: "15. November 2026",
    positionen: [
      pos("Treibstoff Lieferwagen, November", 1, "Monat", 120, 20),
      pos("Service Lieferwagen", 1, "Auftrag", 50, 20),
      { bezeichnung: "Anteil Kfz-Versicherung (keine USt, Versicherungssteuer)", menge: 1, einheit: "Monat", einzel: 30, betrag: 30, ustSatz: 0 },
    ],
    marks: [
      { art: "betrag", feld: "fuhrpark_betrieb", wert: 200, label: "Netto Fuhrpark" },
      { art: "ust", feld: null, wert: fromCents(ustCents(cents(170), 20)), label: "USt 20 % auf Treibstoff und Service" },
      { art: "brutto", feld: null, wert: fromCents(cents(200) + ustCents(cents(170), 20)), label: "Brutto" },
    ],
  });

  const spende = intern({
    id: "beleg-spende",
    titel: "Bestätigung über eine Spende",
    kostenartIds: ["spende"],
    kopf: { nr: "SP-11-2026", stelle: "Musikverein Aubach" },
    zeilen: [
      { label: "Freiwillige Spende der Bäckerei Sonnberg e. U. an den Musikverein Aubach", betrag: 150, feld: "spende" },
    ],
    marks: [
      { art: "betrag", feld: "spende", wert: 150, label: "Spende (Aufwand)", rolle: "aufwand" },
      { art: "betrag", feld: "spende", wert: 0, label: "Kosten: 0 (betriebsfremd)", rolle: "kosten" },
    ],
    fuss: "Die Zahlung ist betriebsfremd. In der Kostenspalte steht 0.",
  });

  return [material, hilfs, lohn, energie, miete, afa, zinsen, ulo, werbung, fuhr, spende];
}

export function belegArtenFuer(kostenartId) {
  return belegeArten().find((b) => (b.kostenartIds || []).includes(kostenartId)) || null;
}

/**
 * Prüft: Belegsummen = Falldaten, USt-Zeilen intern stimmig, USt nicht ziehbar.
 * Wirft nicht, sondern liefert eine Liste von Fehlern (leer = ok).
 */
export function pruefeBelegsummen() {
  const fehler = [];
  const eq = (a, b, wo) => {
    if (cents(a) !== cents(b)) fehler.push(`${wo}: ${a} ≠ ${b}`);
  };

  for (const m of FALL.materialien) {
    const pack = belegeBezug(m.id);
    const sammel = pack.docs.find((d) => d.typ === "sammeluebersicht");
    const lief = pack.docs.find((d) => d.typ === "lieferantenrechnung");
    const sped = pack.docs.find((d) => d.typ === "speditionsrechnung");
    if (sammel) {
      if (sped) fehler.push(`${m.id}: Sammelübersicht soll keine Speditionsrechnung zeigen`);
      const einstM = (sammel.marks || []).find((x) => x.feld === "einstandspreis");
      if (!einstM) fehler.push(`${m.id}: Einstandspreis fehlt auf der Sammelübersicht`);
      else eq(einstM.wert, m.kette.einstandspreis, `${m.id} Einstand auf der Sammelübersicht`);
      if ((sammel.marks || []).some((x) => x.art === "ust" || x.art === "brutto")) {
        fehler.push(`${m.id}: Sammelübersicht enthält USt oder Brutto`);
      }
      if (!(sammel.positionen || []).length) fehler.push(`${m.id}: Sammelübersicht ohne Positionen`);
      continue;
    }
    const listen = summePos(lief.positionen);
    eq(listen, m.listeneinkaufspreis, `${m.id} Listenpreis`);
    eq(lief.rabatt ? lief.rabatt.betrag : 0, m.kette.rabatt, `${m.id} Rabatt`);
    eq(lief.nachRabatt, m.kette.rabattierter_preis, `${m.id} nach Rabatt`);
    eq(lief.fracht ? lief.fracht.betrag : 0, m.kette.fakturenspesen, `${m.id} Fakturenspesen`);
    eq(lief.netto, m.kette.zielpreis, `${m.id} Zielpreis / Rechnungsnetto`);
    const ustSumme = lief.ustZeilen.reduce((s, z) => s + cents(z.betrag), 0);
    const ustNeu = lief.ustZeilen.reduce((s, z) => s + ustCents(cents(z.basis), z.satz), 0);
    if (ustSumme !== ustNeu) fehler.push(`${m.id} USt-Zeilen intern ${ustSumme} ≠ ${ustNeu}`);
    eq(lief.brutto, fromCents(cents(lief.netto) + cents(lief.ust)), `${m.id} Brutto`);
    if (m.bezug_modus === "einstand") {
      if (sped) fehler.push(`${m.id}: Kurzlieferung soll keine Speditionsrechnung zeigen`);
      const einstM = (lief.marks || []).find((x) => x.feld === "einstandspreis");
      if (!einstM) fehler.push(`${m.id}: Einstandspreis fehlt auf dem Beleg`);
      else eq(einstM.wert, m.kette.einstandspreis, `${m.id} Einstand auf dem Beleg`);
    } else if (cents(m.eigene_bezugsspesen) > 0) {
      if (!sped) fehler.push(`${m.id}: Speditionsrechnung fehlt`);
      else {
        eq(sped.netto, m.eigene_bezugsspesen, `${m.id} eigene Bezugsspesen`);
        eq(sped.ust, fromCents(ustCents(cents(sped.netto), 20)), `${m.id} Sped-USt`);
      }
    } else if (sped) fehler.push(`${m.id}: unerwartete Speditionsrechnung`);
    eq(m.kette.einstandspreis, fromCents(cents(m.kette.kassapreis) + cents(m.eigene_bezugsspesen)), `${m.id} Einstand intern`);

    for (const marke of [...lief.marks, ...(sped ? sped.marks : [])]) {
      const r = bewerteZug(marke);
      if (marke.art === "ust" && r.ok) fehler.push(`${m.id}: USt wäre ziehbar (${marke.label})`);
      if (marke.art === "ust" && r.grund !== "ust") fehler.push(`${m.id}: USt-Hinweis fehlt`);
      if (marke.art === "brutto" && r.ok) fehler.push(`${m.id}: Brutto wäre ziehbar`);
      if (marke.art === "skonto-prozent" && r.ok) fehler.push(`${m.id}: Skonto-% wäre ziehbar`);
      if (marke.art === "betrag" && !r.ok) fehler.push(`${m.id}: Betrag ${marke.label} nicht ziehbar`);
    }
  }

  const arten = belegeArten();
  const ids = new Set();
  for (const b of arten) {
    for (const id of b.kostenartIds) ids.add(id);
    if (b.positionen) {
      const netto = fromCents(b.positionen.reduce((s, p) => s + cents(p.betrag), 0));
      eq(netto, b.netto, `${b.id} Positionssumme`);
      if (!b.ohneUst && b.ustZeilen) {
        const ustC = b.ustZeilen.reduce((s, z) => s + cents(z.betrag), 0);
        eq(b.ust, fromCents(ustC), `${b.id} USt-Summe`);
        eq(b.brutto, fromCents(cents(b.netto) + ustC), `${b.id} Brutto`);
      }
    }
    if (b.id === "beleg-fertigungsmaterial") {
      const sum = b.zeilen.reduce((s, z) => s + cents(z.betrag), 0);
      eq(fromCents(sum), FALL.summen.fertigungsmaterial, "Materialverbrauch Summe");
    }
    if (b.id === "beleg-lohn") {
      const sum = b.zeilen.reduce((s, z) => s + cents(z.betrag), 0);
      eq(fromCents(sum), 3600 + 540 + 1800, "Lohnübersicht Summe");
    }
    if (b.id === "beleg-afa") {
      const fibu = b.zeilen.reduce((s, z) => s + cents(z.fibu || 0), 0);
      const kalk = b.zeilen.reduce((s, z) => s + cents(z.kalk || 0), 0);
      eq(fromCents(fibu), 400, "AfA FiBu");
      eq(fromCents(kalk), 480, "AfA kalk");
    }
    if (b.id === "beleg-fuhrpark") {
      eq(b.netto, 200, "Fuhrpark netto");
      const wareUst = b.positionen.filter((p) => p.ustSatz === 20);
      const basis = wareUst.reduce((s, p) => s + cents(p.betrag), 0);
      eq(b.ust, fromCents(ustCents(basis, 20)), "Fuhrpark USt nur auf Treibstoff und Service");
    }
    for (const marke of b.marks || []) {
      const r = bewerteZug(marke);
      if (marke.art === "ust" && r.ok) fehler.push(`${b.id}: USt wäre ziehbar`);
      if (marke.art === "ust" && r.grund !== "ust") fehler.push(`${b.id}: USt-Hinweis fehlt`);
      if (marke.art === "brutto" && r.ok) fehler.push(`${b.id}: Brutto wäre ziehbar`);
    }
  }
  for (const r of FALL.kostenartenrechnung.bueb) {
    if (!ids.has(r.kostenart_id)) fehler.push(`Kein Beleg für ${r.kostenart_id}`);
  }

  // Kontrollsummen BÜB unverändert
  const bueb = FALL.kostenartenrechnung.bueb;
  const aufwand = bueb.reduce((s, r) => s + cents(r.aufwand), 0);
  const minus = bueb.reduce((s, r) => s + cents(r.abgrenzung_minus), 0);
  const plus = bueb.reduce((s, r) => s + cents(r.abgrenzung_plus), 0);
  const kosten = bueb.reduce((s, r) => s + cents(r.kosten), 0);
  eq(fromCents(aufwand), FALL.summen.bueb_aufwand, "BÜB Aufwand");
  eq(fromCents(minus), FALL.summen.bueb_minus, "BÜB minus");
  eq(fromCents(plus), FALL.summen.bueb_plus, "BÜB plus");
  eq(fromCents(kosten), FALL.summen.selbstkosten, "BÜB Kosten / Selbstkosten");
  eq(fromCents(aufwand - minus + plus), FALL.summen.selbstkosten, "BÜB Kontrolle 12490-610+1380");

  return fehler;
}

export { eur as formatBelegEur };
