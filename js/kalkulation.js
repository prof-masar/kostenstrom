/** Rechenkern Kostenstrom v1. Alle Geldbeträge intern in Cents. */
import { cents, fromCents, parseBetrag, gleicheCents } from "./format.js";

export const UST_PROZENT = 10;
export const TOLERANZ_CENTS = 1;

export function bezugskette({ lep, rabattProzent, faktura, skontoProzent, eigene }) {
  const lepC = cents(lep);
  const faktC = cents(faktura);
  const eigC = cents(eigene);
  const rabatt = cents((fromCents(lepC) * Number(rabattProzent)) / 100);
  const rabattierter = lepC - rabatt;
  const ziel = rabattierter + faktC;
  const skonto = cents((fromCents(ziel) * Number(skontoProzent)) / 100);
  const kassa = ziel - skonto;
  const einstand = kassa + eigC;
  return {
    listeneinkaufspreis: lepC,
    rabatt,
    rabattierter_preis: rabattierter,
    fakturenspesen: faktC,
    zielpreis: ziel,
    skonto,
    kassapreis: kassa,
    eigene_bezugsspesen: eigC,
    einstandspreis: einstand,
  };
}

export function einstandJe(einstandCents, menge) {
  if (!menge) return null;
  return einstandCents / Number(menge);
}

/** Letzte Stelle bekommt den Rest, damit die Summe exakt den Betrag trifft. */
export function verteileCents(betragCents, anteile) {
  const keys = Object.keys(anteile);
  const sumAnt = keys.reduce((s, k) => s + Number(anteile[k] || 0), 0);
  const out = {};
  if (sumAnt === 0) {
    keys.forEach((k) => { out[k] = 0; });
    return out;
  }
  let verteilt = 0;
  keys.forEach((k, i) => {
    if (i === keys.length - 1) {
      out[k] = betragCents - verteilt;
    } else {
      const c = Math.round((betragCents * Number(anteile[k])) / sumAnt);
      out[k] = c;
      verteilt += c;
    }
  });
  return out;
}

export function verteileProzent(betragCents, prozente) {
  const sum = Object.values(prozente).reduce((s, v) => s + Number(v || 0), 0);
  const keys = Object.keys(prozente);
  const out = {};
  if (Math.abs(sum - 100) > 1e-9 && Math.abs(sum) > 1e-9) {
    // trotzdem anteilig, Aufrufer prüft 100 %
  }
  const basis = Math.abs(sum) < 1e-9 ? 100 : sum;
  let verteilt = 0;
  keys.forEach((k, i) => {
    if (i === keys.length - 1) out[k] = betragCents - verteilt;
    else {
      const c = Math.round((betragCents * Number(prozente[k] || 0)) / basis);
      out[k] = c;
      verteilt += c;
    }
  });
  return out;
}

export function prozenteSumme(prozente) {
  return Object.values(prozente).reduce((s, v) => s + Number(v || 0), 0);
}

export function buebKontrolle(zeilen) {
  const aufwand = zeilen.reduce((s, z) => s + cents(z.aufwand), 0);
  const minus = zeilen.reduce((s, z) => s + cents(z.abgrenzung_minus), 0);
  const plus = zeilen.reduce((s, z) => s + cents(z.abgrenzung_plus), 0);
  const kosten = zeilen.reduce((s, z) => s + cents(z.kosten), 0);
  const ausFormel = aufwand - minus + plus;
  return { aufwand, minus, plus, kosten, ausFormel, ok: ausFormel === kosten };
}

export function zuschlagssatz(gkCents, basisCents) {
  if (!basisCents) return null;
  return (gkCents / basisCents) * 100;
}

export function kalkulationTraeger({ fm, fl, menge, mgkPct, fgkPct, vwgkPct, vtgkPct }) {
  const fmC = cents(fm);
  const flC = cents(fl);
  const mgk = cents(fromCents(fmC) * (Number(mgkPct) / 100));
  const mk = fmC + mgk;
  const fgk = cents(fromCents(flC) * (Number(fgkPct) / 100));
  const fk = flC + fgk;
  const hk = mk + fk;
  const vwgk = cents(fromCents(hk) * (Number(vwgkPct) / 100));
  const vtgk = cents(fromCents(hk) * (Number(vtgkPct) / 100));
  const sk = hk + vwgk + vtgk;
  const q = Number(menge);
  return {
    fertigungsmaterial: fmC,
    mgk,
    materialkosten: mk,
    fertigungslohn: flC,
    fgk,
    fertigungskosten: fk,
    herstellkosten: hk,
    vwgk,
    vtgk,
    selbstkosten: sk,
    selbstkosten_je_cents: q ? sk / q : null,
    selbstkosten_je: q ? (sk / q) / 100 : null,
  };
}

export function ustAufNvp(nvp, satz = UST_PROZENT) {
  const n = cents(nvp);
  const ust = cents(fromCents(n) * (Number(satz) / 100));
  return { nvp: n, ust, bvp: n + ust };
}

export function deckungsbeitrag({ nvp, fm, fl, menge }) {
  const q = Number(menge);
  const nvpC = cents(nvp);
  const fmC = cents(fm);
  const flC = cents(fl);
  const erloes = nvpC * q;
  const db = erloes - fmC - flC;
  return { erloes, db, dbJe: q ? db / q : null, varEinzel: fmC + flC };
}

export function betriebsergebnis({ erloes, selbstkosten }) {
  return cents(erloes) - cents(selbstkosten);
}

/** Grün/rot bezieht sich auf den Nettopreis gegen die Selbstkosten. */
export function preisAmpel(nvp, selbstkostenJe) {
  const n = cents(nvp);
  const sk = cents(selbstkostenJe);
  if (n === null || sk === null) return "offen";
  if (n > sk) return "gewinn";
  if (n < sk) return "verlust";
  return "gedeckt";
}

export function pruefeKette(eingabe, soll, schluessel) {
  const fehlt = [];
  const falsch = [];
  const ok = [];
  for (const k of schluessel) {
    const raw = eingabe[k];
    const got = typeof raw === "number" && Number.isFinite(raw)
      ? cents(raw)
      : parseBetrag(raw);
    if (got === null) fehlt.push(k);
    else if (!gleicheCents(got, soll[k], TOLERANZ_CENTS)) falsch.push(k);
    else ok.push(k);
  }
  return { fehlt, falsch, ok, fertig: fehlt.length === 0 && falsch.length === 0 };
}

export function materialVerbrauchEuro(fall) {
  const pro = { kaisersemmel: 0, schwarzbrot: 0, sachertorte: 0 };
  for (const m of fall.materialien) {
    if (m.verbrauch_euro) {
      for (const [k, v] of Object.entries(m.verbrauch_euro)) pro[k] += cents(v);
    } else if (m.verbrauch && m.einstand_je != null) {
      for (const [k, kg] of Object.entries(m.verbrauch)) {
        pro[k] += cents(Number(kg) * Number(m.einstand_je));
      }
    }
  }
  return pro;
}

export function fallPruefung(fall) {
  const fehler = [];
  let einstSum = 0;
  for (const m of fall.materialien) {
    const k = bezugskette({
      lep: m.listeneinkaufspreis,
      rabattProzent: m.rabatt_prozent,
      faktura: m.fakturenspesen,
      skontoProzent: m.skonto_prozent,
      eigene: m.eigene_bezugsspesen,
    });
    for (const key of Object.keys(k)) {
      if (k[key] !== cents(m.kette[key])) {
        fehler.push(`${m.id}.${key}: ${k[key]} != ${cents(m.kette[key])}`);
      }
    }
    einstSum += k.einstandspreis;
  }
  if (einstSum !== cents(fall.summen.fertigungsmaterial)) {
    fehler.push("FM-Summe der Einstände weicht ab");
  }

  const saetze = fall.zuschlagssaetze;
  let skSum = 0, hkSum = 0, mgkSum = 0, fgkSum = 0, vwSum = 0, vtSum = 0, fmSum = 0, flSum = 0;
  for (const p of fall.produkte) {
    const kal = kalkulationTraeger({
      fm: p.fertigungsmaterial,
      fl: p.fertigungslohn,
      menge: p.menge,
      mgkPct: saetze.mgk_prozent,
      fgkPct: saetze.fgk_prozent,
      vwgkPct: saetze.vwgk_prozent,
      vtgkPct: saetze.vtgk_prozent,
    });
    skSum += kal.selbstkosten;
    hkSum += kal.herstellkosten;
    mgkSum += kal.mgk;
    fgkSum += kal.fgk;
    vwSum += kal.vwgk;
    vtSum += kal.vtgk;
    fmSum += kal.fertigungsmaterial;
    flSum += kal.fertigungslohn;
    if (p.id === "kaisersemmel") {
      const je = kal.selbstkosten_je;
      if (Math.abs(je - 0.2) > 1e-12) fehler.push(`Semmel SK je Stück ${je} != 0,20`);
      if (kal.selbstkosten !== cents(p.kalkulation.selbstkosten)) {
        fehler.push("Semmel SK-Summe weicht ab");
      }
    } else if (kal.selbstkosten !== cents(p.kalkulation.selbstkosten)) {
      fehler.push(`${p.id} SK ${kal.selbstkosten} != ${cents(p.kalkulation.selbstkosten)}`);
    }
  }
  const s = fall.summen;
  const soll = {
    fertigungsmaterial: fmSum,
    fertigungslohn: flSum,
    mgk: mgkSum,
    fgk: fgkSum,
    herstellkosten: hkSum,
    vwgk: vwSum,
    vtgk: vtSum,
    selbstkosten: skSum,
    gemeinkosten: mgkSum + fgkSum + vwSum + vtSum,
  };
  for (const [k, v] of Object.entries(soll)) {
    if (v !== cents(s[k])) fehler.push(`Summe ${k}: ${v} != ${cents(s[k])}`);
  }
  if (fmSum + flSum + cents(s.gemeinkosten) !== skSum) {
    fehler.push("SK != FM+FL+GK");
  }

  const bueb = buebKontrolle(fall.kostenartenrechnung.bueb);
  if (!bueb.ok || bueb.kosten !== skSum) fehler.push("BÜB geht nicht auf");

  const prim = {};
  for (const st of fall.kostenstellen) prim[st.id] = 0;
  for (const row of fall.bab.primaer) {
    const sum = Object.values(row.stellen).reduce((a, b) => a + cents(b), 0);
    if (sum !== cents(row.betrag)) fehler.push(`BAB ${row.kostenart_id} Zeilensumme`);
    for (const [id, v] of Object.entries(row.stellen)) prim[id] += cents(v);
  }
  const nach = { ...prim };
  for (const u of fall.bab.umlagen) {
    const von = cents(u.betrag);
    const aufSum = Object.values(u.auf).reduce((a, b) => a + cents(b), 0);
    if (aufSum !== von) fehler.push(`Umlage ${u.von}`);
    nach[u.von] = 0;
    for (const [id, v] of Object.entries(u.auf)) nach[id] += cents(v);
  }
  for (const [id, v] of Object.entries(fall.bab.nach_umlage)) {
    if (id === "gesamt") continue;
    if (nach[id] !== cents(v)) fehler.push(`nach Umlage ${id}`);
  }

  return { ok: fehler.length === 0, fehler, skSum, bueb };
}
