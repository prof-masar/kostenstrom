/** Spiel- und Unterrichtsstand, nur lokal. Kein Tracking. */
import { parseBetrag, gleicheCents, cents, fromCents } from "./format.js";
import {
  bezugskette,
  pruefeKette,
  buebKontrolle,
  prozenteSumme,
  verteileProzent,
  zuschlagssatz,
  kalkulationTraeger,
  preisAmpel,
  UST_PROZENT,
} from "./kalkulation.js";
import { FALL } from "./daten.js";

export const STORAGE_KEY = "kostenstrom_v1";
export const STATIONEN = ["start", "bezug", "arten", "stellen", "traeger", "ende"];
export const STATION_TITEL = {
  start: "Überblick",
  bezug: "Bezugskalkulation",
  arten: "Kostenarten",
  stellen: "Kostenstellen",
  traeger: "Träger und Preis",
  ende: "Betriebsergebnis",
};
const KETTE_FELDER = [
  "listeneinkaufspreis", "rabatt", "rabattierter_preis", "fakturenspesen",
  "zielpreis", "skonto", "kassapreis", "eigene_bezugsspesen", "einstandspreis",
];

export function istBezugKurz(material) {
  return material?.bezug_modus === "einstand";
}

export function ketteZeilenFuer(material) {
  if (istBezugKurz(material)) {
    return [["einstandspreis", "Einstandspreis"]];
  }
  const k = material?.kette || {};
  const rabattName = material?.rabatt_text || "Lieferantenrabatt";
  const zeilen = [["listeneinkaufspreis", "Listeneinkaufspreis"]];
  const weiterePosten = cents(k.fakturenspesen) > 0 || cents(k.skonto) > 0 || cents(k.eigene_bezugsspesen) > 0;
  if (cents(k.rabatt) > 0) {
    zeilen.push(["rabatt", `− ${rabattName}`]);
    if (weiterePosten && cents(k.fakturenspesen) > 0) {
      zeilen.push(["rabattierter_preis", "= rabattierter Preis"]);
    }
  }
  if (cents(k.fakturenspesen) > 0) {
    zeilen.push(["fakturenspesen", "+ Fakturenspesen"]);
    zeilen.push(["zielpreis", "= Zielpreis (exkl. USt)"]);
  }
  if (cents(k.skonto) > 0) {
    if (!zeilen.some(([id]) => id === "zielpreis")) {
      zeilen.push(["zielpreis", "= Zielpreis (exkl. USt)"]);
    }
    zeilen.push(["skonto", "− Skonto"]);
    zeilen.push(["kassapreis", "= Kassapreis"]);
  }
  if (cents(k.eigene_bezugsspesen) > 0) {
    zeilen.push(["eigene_bezugsspesen", "+ eigene Bezugsspesen"]);
  }
  zeilen.push(["einstandspreis", "= Einstandspreis"]);
  return zeilen;
}

export function ketteFelderVon(material) {
  return ketteZeilenFuer(material).map(([k]) => k);
}

export const HAUPTSTELLEN = ["einkauf_lager", "backstube", "verwaltung", "verkauf"];
export const HILFSSTELLEN = ["energie", "fuhrpark"];
export const STELLEN_ALLE = [...HILFSSTELLEN, ...HAUPTSTELLEN];

export function leererStand() {
  return {
    version: 1,
    station: "start",
    freiAlle: false,
    beamer: false,
    bezug: Object.fromEntries(FALL.materialien.map((m) => [m.id, { werte: {}, fertig: false }])),
    arten: { zuordnung: {}, buebKosten: {}, buebUnveraendert: {}, buebMinus: {}, buebPlus: {}, zeileStand: {}, fertig: false },
    stellen: {
      primaer: {},
      umlagen: {},
      saetze: { mgk: "", fgk: "", vwgk: "", vtgk: "" },
      fertig: false,
    },
    fehlerwerte: {},
    traeger: Object.fromEntries(FALL.produkte.map((p) => [p.id, { nvp: "", fertig: false }])),
    sterne: { start: 3, bezug: 3, arten: 3, stellen: 3, traeger: 3, ende: 3 },
    xp: 0,
    stationFertig: { start: false, bezug: false, arten: false, stellen: false, traeger: false, ende: false },
    bezugMaterial: FALL.materialien[0].id,
  };
}

export function laden(speicher = globalThis.localStorage) {
  try {
    const raw = speicher?.getItem(STORAGE_KEY);
    if (!raw) return leererStand();
    const s = JSON.parse(raw);
    if (!s || s.version !== 1) return leererStand();
    return { ...leererStand(), ...s };
  } catch {
    return leererStand();
  }
}

export function speichern(stand, speicher = globalThis.localStorage) {
  try {
    speicher?.setItem(STORAGE_KEY, JSON.stringify(stand));
  } catch {
    /* private mode oder voll */
  }
  return stand;
}

export function loeschen(speicher = globalThis.localStorage) {
  try { speicher?.removeItem(STORAGE_KEY); } catch { /* ignore */ }
  return leererStand();
}

export function stationIndex(id) {
  return STATIONEN.indexOf(id);
}

export function istFreigegeben(stand, id) {
  if (stand.freiAlle || id === "start") return true;
  const i = stationIndex(id);
  if (i <= 0) return true;
  const vorher = STATIONEN[i - 1];
  return !!stand.stationFertig[vorher];
}

/** Erste Station vor dem Ziel, die noch nicht abgeschlossen ist. */
export function ersteBlockierendeStation(stand, zielId) {
  if (istFreigegeben(stand, zielId)) return null;
  const i = stationIndex(zielId);
  for (let k = 0; k < i; k++) {
    const id = STATIONEN[k];
    if (!stand.stationFertig[id]) return id;
  }
  return STATIONEN[Math.max(0, i - 1)] || null;
}

export function offeneMaterialien(stand) {
  return FALL.materialien.filter((m) => !stand.bezug[m.id]?.fertig);
}

/** Hinweis zur Arbeit, die jetzt noch offen ist – nie zu einer späteren Station. */
export function hinweisStationOffen(stand, station) {
  if (station === "start") return "Zuerst den Überblick ansehen. Dann startet die Bezugskalkulation.";
  if (station === "bezug") {
    const offen = offeneMaterialien(stand).map((m) => m.name);
    if (offen.length) return `Noch offen: ${offen.join(", ")}. Prüfe zuerst alle vier Lieferungen.`;
    return "Prüfe zuerst alle vier Lieferungen der Bezugskalkulation.";
  }
  if (station === "arten") return "Zuerst den Betriebsüberleitungsbogen (BÜB) prüfen.";
  if (station === "stellen") return "Zuerst verteilen, umlegen und die vier Zuschlagssätze prüfen.";
  if (station === "traeger") return "Zuerst für jedes der drei Gebäcke einen Nettoverkaufspreis eintragen.";
  return `Zuerst ${STATION_TITEL[station] || station} abschließen.`;
}

export function sperrGrund(stand, id) {
  if (istFreigegeben(stand, id)) return null;
  return hinweisStationOffen(stand, ersteBlockierendeStation(stand, id));
}

export function sterneAbziehen(stand, station, schritt, falscherSchluessel) {
  const key = station + ":" + schritt;
  const already = stand.fehlerwerte?.[key];
  if (already && already === String(falscherSchluessel)) return stand;
  const ziel = { ...stand, sterne: { ...stand.sterne }, fehlerwerte: { ...(stand.fehlerwerte || {}) } };
  ziel.fehlerwerte[key] = String(falscherSchluessel);
  const vorher = ziel.sterne[station] ?? 3;
  ziel.sterne[station] = Math.max(0, Math.round((vorher - 0.5) * 2) / 2);
  return ziel;
}

export function xpFuerStation(sterne) {
  if (sterne >= 3) return 100;
  if (sterne >= 2.5) return 90;
  if (sterne >= 2) return 80;
  if (sterne >= 1.5) return 65;
  if (sterne >= 1) return 50;
  if (sterne >= 0.5) return 30;
  return 10;
}

export function sollKette(material) {
  return bezugskette({
    lep: material.listeneinkaufspreis,
    rabattProzent: material.rabatt_prozent,
    faktura: material.fakturenspesen,
    skontoProzent: material.skonto_prozent,
    eigene: material.eigene_bezugsspesen,
  });
}


/** Nächste Lieferung, die noch nicht stimmt; nach nachId weiterzählen, sonst von vorn. */
export function naechstesOffenesMaterial(stand, nachId = null) {
  const list = FALL.materialien;
  const start = nachId ? list.findIndex((m) => m.id === nachId) + 1 : 0;
  for (let i = 0; i < list.length; i++) {
    const m = list[(start + i) % list.length];
    if (m && !stand.bezug[m.id]?.fertig) return m;
  }
  return null;
}

export function pruefeBezug(stand, materialId, werte) {
  const material = FALL.materialien.find((m) => m.id === materialId);
  const soll = sollKette(material);
  return { ...pruefeKette(werte, soll, ketteFelderVon(material)), soll };
}

export function bezugAbschliessen(stand, materialId, werte) {
  const test = pruefeBezug(stand, materialId, werte);
  let next = {
    ...stand,
    bezug: {
      ...stand.bezug,
      [materialId]: { werte, fertig: test.fertig, fehlerwerte: stand.bezug[materialId].fehlerwerte },
    },
  };
  if (!test.fertig) {
    const mark = (test.falsch[0] || test.fehlt[0] || "offen") + ":" + JSON.stringify(werte);
    next = sterneAbziehen(next, "bezug", materialId, mark);
    return { stand: next, test };
  }
  const alle = FALL.materialien.every((m) => (m.id === materialId ? true : next.bezug[m.id].fertig));
  if (alle) {
    next = {
      ...next,
      stationFertig: { ...next.stationFertig, bezug: true },
      xp: xpNeu(stand, "bezug", next.sterne.bezug),
    };
  }
  return { stand: next, test };
}

function xpNeu(alt, station, sterne) {
  const schon = alt.stationFertig[station];
  if (schon) return alt.xp;
  return alt.xp + xpFuerStation(sterne);
}

export const ART_SOLL = Object.fromEntries(
  FALL.kostenartenrechnung.bueb.map((z) => {
    if (z.art === "kein") return [z.kostenart_id, "aufwand"];
    if (Number(z.abgrenzung_minus) || Number(z.abgrenzung_plus)) return [z.kostenart_id, "bueb"];
    return [z.kostenart_id, "kosten"];
  }),
);

export function pruefeZuordnung(zuordnung) {
  const falsch = [];
  const fehlt = [];
  for (const [id, soll] of Object.entries(ART_SOLL)) {
    const got = zuordnung[id];
    if (!got) fehlt.push(id);
    else if (got !== soll) falsch.push(id);
  }
  return { fehlt, falsch, fertig: fehlt.length === 0 && falsch.length === 0 };
}

/** Sollwerte einer BÜB-Zeile: unverändert oder Abgrenzung (− / +) plus Kosten. */
export function buebSollVon(z) {
  const minus = cents(z.abgrenzung_minus || 0);
  const plus = cents(z.abgrenzung_plus || 0);
  const aufwand = cents(z.aufwand);
  const kosten = cents(z.kosten);
  const hatAbgrenzung = minus !== 0 || plus !== 0;
  return {
    unveraendert: hatAbgrenzung ? 0 : aufwand,
    minus,
    plus,
    kosten,
    hatAbgrenzung,
  };
}

/** Summe der eingegebenen BÜB-Spalten in Cents. Leere Spalten: hat=false. */
export function buebSpaltenSumme(paket = {}) {
  const maps = { unveraendert: "buebUnveraendert", minus: "buebMinus", plus: "buebPlus", kosten: "buebKosten" };
  const sum = { unveraendert: 0, minus: 0, plus: 0, kosten: 0 };
  const hat = { unveraendert: false, minus: false, plus: false, kosten: false };
  for (const z of FALL.kostenartenrechnung.bueb) {
    for (const [spalte, key] of Object.entries(maps)) {
      const got = parseBetrag((paket[key] || {})[z.kostenart_id]);
      if (got != null) {
        sum[spalte] += got;
        hat[spalte] = true;
      }
    }
  }
  const aufwand = FALL.kostenartenrechnung.bueb.reduce((s, z) => s + (cents(z.aufwand) || 0), 0);
  return { sum, hat, aufwand };
}

function betragOderLeerAlsNull(raw) {
  return parseBetrag(raw);
}

/** Leere unverändert/−/+ gelten als 0. Die Kostenspalte muss gesetzt sein, auch bei 0. */
export function pruefeBuebZeile(z, eingabe = {}) {
  const soll = buebSollVon(z);
  const fehlt = [];
  const falsch = [];
  const spalten = ["unveraendert", "minus", "plus", "kosten"];
  for (const spalte of spalten) {
    const got = betragOderLeerAlsNull(eingabe[spalte]);
    const sollC = soll[spalte];
    if (spalte === "kosten") {
      if (got === null) fehlt.push(spalte);
      else if (!gleicheCents(got, sollC)) falsch.push(spalte);
      continue;
    }
    if (got === null) {
      if (sollC !== 0) fehlt.push(spalte);
    } else if (!gleicheCents(got, sollC)) {
      falsch.push(spalte);
    }
  }
  return { fehlt, falsch, fertig: fehlt.length === 0 && falsch.length === 0, soll };
}

export function buebZeileHinweis(z, test) {
  if (!z) return "Schau in die Zeile.";
  if (test?.fertig) return "Die Zeile stimmt.";
  const id = z.kostenart_id;
  if (id === "spende") return "Die Spende ist betriebsfremd: Aufwand raus, Kosten 0.";
  if (id === "kalk_afa") return "Buchhalterische AfA raus, kalkulatorische AfA hinein.";
  if (id === "kalk_zinsen") return "Bankzinsen raus, kalkulatorische Zinsen hinein.";
  if (id === "kalk_unternehmerlohn") return "Kein Aufwand in der Buchhaltung, der Unternehmerlohn kommt hinzu.";
  if (test?.falsch?.includes("unveraendert") || test?.fehlt?.includes("minus") || test?.falsch?.includes("minus") || test?.falsch?.includes("plus")) {
    if (!buebSollVon(z).hatAbgrenzung) return "Kein Abgrenzungsposten – der Betrag bleibt unverändert.";
  }
  if (!buebSollVon(z).hatAbgrenzung) return "Dieser Betrag bleibt unverändert: Aufwand gleich Kosten.";
  return "Hier wird abgegrenzt, nicht unverändert übernommen.";
}

function buebEingabeVon(z, paket) {
  const id = z.kostenart_id;
  return {
    unveraendert: paket.buebUnveraendert?.[id],
    minus: paket.buebMinus?.[id],
    plus: paket.buebPlus?.[id],
    kosten: paket.buebKosten?.[id],
  };
}

export function pruefeBuebEingabe(paket) {
  const buebKosten = paket?.buebKosten || paket || {};
  const norm = {
    buebKosten,
    buebUnveraendert: paket?.buebUnveraendert || {},
    buebMinus: paket?.buebMinus || {},
    buebPlus: paket?.buebPlus || {},
  };
  const fehlt = [];
  const falsch = [];
  const zeilen = {};
  for (const z of FALL.kostenartenrechnung.bueb) {
    const t = pruefeBuebZeile(z, buebEingabeVon(z, norm));
    zeilen[z.kostenart_id] = t;
    if (!t.fertig) {
      if (t.fehlt.length) fehlt.push(z.kostenart_id);
      if (t.falsch.length) falsch.push(z.kostenart_id);
      if (!t.fehlt.length && !t.falsch.length) fehlt.push(z.kostenart_id);
    }
  }
  const kontrolle = buebKontrolle(
    FALL.kostenartenrechnung.bueb.map((z) => ({
      ...z,
      kosten: fromCents(parseBetrag(norm.buebKosten[z.kostenart_id]) ?? 0),
    })),
  );
  return { fehlt, falsch, fertig: fehlt.length === 0 && falsch.length === 0, kontrolle, zeilen };
}

export function artenAbschliessen(stand, paket = {}) {
  const buebKosten = paket.buebKosten || {};
  const buebUnveraendert = paket.buebUnveraendert || {};
  const buebMinus = paket.buebMinus || {};
  const buebPlus = paket.buebPlus || {};
  const b = pruefeBuebEingabe({ buebKosten, buebUnveraendert, buebMinus, buebPlus });
  const zeileStand = { ...(stand.arten.zeileStand || {}) };
  for (const z of FALL.kostenartenrechnung.bueb) {
    zeileStand[z.kostenart_id] = b.zeilen[z.kostenart_id]?.fertig ? "ok" : "bad";
  }
  let next = {
    ...stand,
    arten: {
      ...stand.arten,
      buebKosten,
      buebUnveraendert,
      buebMinus,
      buebPlus,
      zeileStand,
    },
  };
  if (!b.fertig) {
    const mark = JSON.stringify({ b: b.falsch, g: b.fehlt });
    next = sterneAbziehen(next, "arten", "pruefen", mark);
    next.arten = { ...next.arten, fertig: false, zeileStand, fehlerwerte: next.arten.fehlerwerte };
    return { stand: next, bueb: b };
  }
  next = {
    ...next,
    arten: { ...next.arten, fertig: true, zeileStand },
    stationFertig: { ...next.stationFertig, arten: true },
    xp: xpNeu(stand, "arten", next.sterne.arten),
  };
  return { stand: next, bueb: b };
}

export function sollPrimaerProzent(row) {
  const betrag = cents(row.betrag);
  const pct = {};
  for (const [id, v] of Object.entries(row.stellen)) {
    pct[id] = betrag ? Math.round((cents(v) / betrag) * 10000) / 100 : 0;
  }
  return pct;
}

/** got kann {modus:'euro', stellen:{id: euro}} oder {modus:'prozent', stellen:{id: pct}} sein. */
export function stellenBetragCents(betragEuro, got) {
  if (!got || !got.stellen) return null;
  if (got.modus === "euro") {
    const out = {};
    for (const [id, v] of Object.entries(got.stellen)) out[id] = cents(v);
    return out;
  }
  if (Math.abs(prozenteSumme(got.stellen) - 100) > 0.05) return null;
  return verteileProzent(cents(betragEuro), got.stellen);
}

export function pruefeStellen(standStellen) {
  const primaerOk = [];
  const primaerFalsch = [];
  for (const row of FALL.bab.primaer) {
    const got = standStellen.primaer[row.kostenart_id];
    const verteilt = stellenBetragCents(row.betrag, got);
    if (!verteilt) {
      primaerFalsch.push(row.kostenart_id);
      continue;
    }
    const sum = Object.values(verteilt).reduce((a, b) => a + b, 0);
    if (sum !== cents(row.betrag)) {
      primaerFalsch.push(row.kostenart_id);
      continue;
    }
    let ok = true;
    for (const [id, soll] of Object.entries(row.stellen)) {
      if (!gleicheCents(verteilt[id] ?? 0, cents(soll), 1)) ok = false;
    }
    (ok ? primaerOk : primaerFalsch).push(row.kostenart_id);
  }
  const umlageFalsch = [];
  for (const u of FALL.bab.umlagen) {
    const got = standStellen.umlagen[u.von];
    const verteilt = stellenBetragCents(u.betrag, got);
    if (!verteilt) {
      umlageFalsch.push(u.von);
      continue;
    }
    let ok = Object.values(verteilt).reduce((a, b) => a + b, 0) === cents(u.betrag);
    for (const id of HAUPTSTELLEN) {
      if (!gleicheCents(verteilt[id] ?? 0, cents(u.auf[id] ?? 0), 1)) ok = false;
    }
    if (!ok) umlageFalsch.push(u.von);
  }
  const saetzeSoll = FALL.zuschlagssaetze;
  const s = standStellen.saetze || {};
  const saetzeFalsch = [];
  const vergleich = [
    ["mgk", saetzeSoll.mgk_prozent],
    ["fgk", saetzeSoll.fgk_prozent],
    ["vwgk", saetzeSoll.vwgk_prozent],
    ["vtgk", saetzeSoll.vtgk_prozent],
  ];
  for (const [k, soll] of vergleich) {
    const got = Number(String(s[k]).replace(",", "."));
    if (!Number.isFinite(got) || Math.abs(got - soll) > 0.15) saetzeFalsch.push(k);
  }
  const fertig = primaerFalsch.length === 0 && umlageFalsch.length === 0 && saetzeFalsch.length === 0;
  return { primaerOk, primaerFalsch, umlageFalsch, saetzeFalsch, fertig };
}

export function stellenAbschliessen(stand, stellenTeil) {
  const test = pruefeStellen(stellenTeil);
  let next = { ...stand, stellen: { ...stand.stellen, ...stellenTeil } };
  if (!test.fertig) {
    next = sterneAbziehen(next, "stellen", "pruefen", JSON.stringify(test));
    next.stellen = { ...next.stellen, fertig: false };
    return { stand: next, test };
  }
  next = {
    ...next,
    stellen: { ...next.stellen, fertig: true },
    stationFertig: { ...next.stationFertig, stellen: true },
    xp: xpNeu(stand, "stellen", next.sterne.stellen),
  };
  return { stand: next, test };
}

export function produktKalkulation(produkt) {
  const s = FALL.zuschlagssaetze;
  return kalkulationTraeger({
    fm: produkt.fertigungsmaterial,
    fl: produkt.fertigungslohn,
    menge: produkt.menge,
    mgkPct: s.mgk_prozent,
    fgkPct: s.fgk_prozent,
    vwgkPct: s.vwgk_prozent,
    vtgkPct: s.vtgk_prozent,
  });
}

export function monatsErgebnis(preise /* {id: nvp number} */) {
  let erloes = 0;
  let db = 0;
  const zeilen = [];
  for (const p of FALL.produkte) {
    const nvp = preise[p.id];
    if (nvp === null || nvp === undefined || nvp === "") {
      zeilen.push({ id: p.id, offen: true });
      continue;
    }
    const nvpC = cents(nvp);
    const kal = produktKalkulation(p);
    const erl = nvpC * p.menge;
    const dbP = erl - cents(p.fertigungsmaterial) - cents(p.fertigungslohn);
    const ampel = preisAmpel(nvp, kal.selbstkosten_je);
    erloes += erl;
    db += dbP;
    zeilen.push({
      id: p.id,
      offen: false,
      nvp: nvpC,
      erloes: erl,
      db: dbP,
      selbstkosten: kal.selbstkosten,
      gewinn: erl - kal.selbstkosten,
      ampel,
    });
  }
  const sk = cents(FALL.summen.selbstkosten);
  const gk = cents(FALL.summen.gemeinkosten);
  return {
    erloes,
    selbstkosten: sk,
    betriebsergebnis: erloes - sk,
    deckungsbeitrag: db,
    fixeGemeinkosten: gk,
    kontrollBe: db - gk,
    zeilen,
    komplett: zeilen.every((z) => !z.offen),
  };
}

export function traegerAbschliessen(stand, preise) {
  const erg = monatsErgebnis(preise);
  let next = {
    ...stand,
    traeger: Object.fromEntries(
      FALL.produkte.map((p) => [p.id, { nvp: preise[p.id] ?? "", fertig: preise[p.id] !== "" && preise[p.id] != null }]),
    ),
  };
  if (!erg.komplett) {
    next = sterneAbziehen(next, "traeger", "preise", "offen");
    return { stand: next, erg };
  }
  next = {
    ...next,
    stationFertig: { ...next.stationFertig, traeger: true, ende: true, start: true },
    xp: xpNeu(stand, "traeger", next.sterne.traeger),
  };
  next.traeger = Object.fromEntries(
    FALL.produkte.map((p) => [p.id, { nvp: preise[p.id], fertig: true }]),
  );
  return { stand: next, erg };
}

export function loesungBezug(materialId) {
  const m = FALL.materialien.find((x) => x.id === materialId);
  const soll = sollKette(m);
  const werte = {};
  for (const k of ketteFelderVon(m)) werte[k] = fromCents(soll[k]);
  return werte;
}

export function loesungArten() {
  const buebKosten = {};
  const buebUnveraendert = {};
  const buebMinus = {};
  const buebPlus = {};
  for (const z of FALL.kostenartenrechnung.bueb) {
    const s = buebSollVon(z);
    buebKosten[z.kostenart_id] = fromCents(s.kosten);
    buebUnveraendert[z.kostenart_id] = s.hatAbgrenzung ? "" : fromCents(s.unveraendert);
    buebMinus[z.kostenart_id] = s.minus ? fromCents(s.minus) : "";
    buebPlus[z.kostenart_id] = s.plus ? fromCents(s.plus) : "";
  }
  return { buebKosten, buebUnveraendert, buebMinus, buebPlus };
}

export function loesungStellen() {
  const primaer = {};
  for (const row of FALL.bab.primaer) {
    primaer[row.kostenart_id] = { modus: "euro", stellen: { ...row.stellen } };
  }
  const umlagen = {};
  for (const u of FALL.bab.umlagen) {
    const stellen = {};
    for (const id of HAUPTSTELLEN) stellen[id] = u.auf[id] ?? 0;
    umlagen[u.von] = { modus: "euro", stellen };
  }
  const saetze = {
    mgk: String(FALL.zuschlagssaetze.mgk_prozent),
    fgk: String(FALL.zuschlagssaetze.fgk_prozent),
    vwgk: String(FALL.zuschlagssaetze.vwgk_prozent),
    vtgk: String(FALL.zuschlagssaetze.vtgk_prozent),
  };
  return { primaer, umlagen, saetze };
}

export function loesungPreise() {
  return Object.fromEntries(FALL.produkte.map((p) => [p.id, p.plan_nettoverkaufspreis]));
}

export function zuschlagssaetzeAusUmlage() {
  const n = FALL.bab.nach_umlage;
  return {
    mgk: zuschlagssatz(cents(n.einkauf_lager), cents(FALL.summen.fertigungsmaterial)),
    fgk: zuschlagssatz(cents(n.backstube), cents(FALL.summen.fertigungslohn)),
    vwgk: zuschlagssatz(cents(n.verwaltung), cents(FALL.summen.herstellkosten)),
    vtgk: zuschlagssatz(cents(n.verkauf), cents(FALL.summen.herstellkosten)),
  };
}

export { FALL, KETTE_FELDER, UST_PROZENT, fromCents, cents };
