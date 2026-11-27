import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { FALL } from "../js/daten.js";
import { parseBetrag, formatEur, cents, fromCents, gleicheCents, formatEinstandJeZeile } from "../js/format.js";
import {
  bezugskette,
  buebKontrolle,
  verteileProzent,
  prozenteSumme,
  kalkulationTraeger,
  ustAufNvp,
  deckungsbeitrag,
  betriebsergebnis,
  preisAmpel,
  fallPruefung,
  pruefeKette,
} from "../js/kalkulation.js";

describe("format", () => {
  it("parst österreichische Beträge", () => {
    assert.equal(parseBetrag("1 350,00"), 135000);
    assert.equal(parseBetrag("1350,00"), 135000);
    assert.equal(parseBetrag("1.350,00"), 135000);
    assert.equal(parseBetrag("−12,40"), -1240);
    assert.equal(parseBetrag(""), null);
  });
  it("formatiert mit Schmalabstand", () => {
    assert.equal(formatEur(1350), "1\u202f350,00");
    assert.equal(formatEur(0.2), "0,20");
    assert.equal(formatEur(1800, { minDecimals: 0, maxDecimals: 0 }), "1\u202f800");
    assert.equal(formatEur(4290, { withEuro: true }), "4\u202f290,00\u00a0€");
  });
});

describe("Bezugskalkulation", () => {
  it("rechnet Weizenmehl nach dem österreichischen Schema", () => {
    const k = bezugskette({ lep: 1440, rabattProzent: 10, faktura: 54, skontoProzent: 2, eigene: 30 });
    assert.equal(k.rabatt, 14400);
    assert.equal(k.rabattierter_preis, 129600);
    assert.equal(k.zielpreis, 135000);
    assert.equal(k.skonto, 2700);
    assert.equal(k.kassapreis, 132300);
    assert.equal(k.einstandspreis, 135300);
  });

  it("trifft die hinterlegten Ketten aller vier Lieferungen", () => {
    for (const m of FALL.materialien) {
      const k = bezugskette({
        lep: m.listeneinkaufspreis,
        rabattProzent: m.rabatt_prozent,
        faktura: m.fakturenspesen,
        skontoProzent: m.skonto_prozent,
        eigene: m.eigene_bezugsspesen,
      });
      assert.equal(k.einstandspreis, cents(m.kette.einstandspreis), m.id);
    }
  });

  it("erkennt einen typischen Fehler: Skonto vom Listenpreis", () => {
    const m = FALL.materialien[0];
    const soll = bezugskette({
      lep: m.listeneinkaufspreis,
      rabattProzent: m.rabatt_prozent,
      faktura: m.fakturenspesen,
      skontoProzent: m.skonto_prozent,
      eigene: m.eigene_bezugsspesen,
    });
    const falsch = { ...soll, skonto: cents(m.listeneinkaufspreis * 0.02) };
    const r = pruefeKette(falsch, soll, Object.keys(soll));
    assert.equal(r.fertig, false);
    assert.ok(r.falsch.includes("skonto"));
  });
});

describe("BÜB und BAB", () => {
  it("schließt den Betriebsüberleitungsbogen", () => {
    const k = buebKontrolle(FALL.kostenartenrechnung.bueb);
    assert.equal(k.aufwand, 1249000);
    assert.equal(k.minus, 61000);
    assert.equal(k.plus, 138000);
    assert.equal(k.kosten, 1326000);
    assert.equal(k.ok, true);
  });

  it("verteilt Prozent so, dass die letzte Stelle den Rest bekommt", () => {
    const v = verteileProzent(50000, { a: 16, b: 48, c: 16, d: 20 });
    assert.equal(Object.values(v).reduce((s, x) => s + x, 0), 50000);
    assert.equal(v.a, 8000);
    assert.equal(v.b, 24000);
    assert.equal(v.c, 8000);
    assert.equal(v.d, 10000);
    assert.equal(prozenteSumme({ a: 16, b: 48, c: 16, d: 20 }), 100);
  });
});

describe("Kostenträger, USt, Ampel", () => {
  it("gibt der Kaisersemmel glatt 0,20 € Selbstkosten je Stück", () => {
    const p = FALL.produkte.find((x) => x.id === "kaisersemmel");
    assert.equal(p.menge, 19500);
    const kal = kalkulationTraeger({
      fm: p.fertigungsmaterial,
      fl: p.fertigungslohn,
      menge: p.menge,
      mgkPct: 20,
      fgkPct: 50,
      vwgkPct: 20,
      vtgkPct: 10,
    });
    assert.equal(kal.selbstkosten, 390000);
    assert.equal(kal.selbstkosten_je, 0.2);
    assert.equal(kal.selbstkosten_je_cents, 20);
  });

  it("rechnet 10 % USt zum Bruttoverkaufspreis", () => {
    assert.deepEqual(ustAufNvp(0.3, 10), { nvp: 30, ust: 3, bvp: 33 });
    assert.deepEqual(ustAufNvp(3.9, 10), { nvp: 390, ust: 39, bvp: 429 });
    assert.deepEqual(ustAufNvp(39, 10), { nvp: 3900, ust: 390, bvp: 4290 });
  });

  it("färbt den Preis nach dem Nettopreis gegen die Selbstkosten", () => {
    assert.equal(preisAmpel(0.3, 0.2), "gewinn");
    assert.equal(preisAmpel(0.15, 0.2), "verlust");
    assert.equal(preisAmpel(0.2, 0.2), "gedeckt");
  });

  it("rechnet Deckungsbeitrag als Preis minus FM minus FL, Gemeinkosten fix", () => {
    const d = deckungsbeitrag({ nvp: 0.3, fm: 1000, fl: 1200, menge: 19500 });
    assert.equal(d.erloes, 585000);
    assert.equal(d.db, 365000);
  });

  it("stimmt das Plan-Betriebsergebnis", () => {
    const be = betriebsergebnis({
      erloes: FALL.summen.plan_erloes,
      selbstkosten: FALL.summen.selbstkosten,
    });
    assert.equal(be, cents(FALL.summen.plan_betriebsergebnis));
    assert.equal(be, 429000);
  });
});

describe("durchgehender Fall", () => {
  it("geht über alle vier Stufen exakt auf", () => {
    const r = fallPruefung(FALL);
    assert.equal(r.ok, true, r.fehler.join("; "));
  });
});

describe("Einstand je Einheit", () => {
  it("setzt den Preis je kg ins Ergebnis, bei Weizenmehl mit 4 Nachkommastellen", () => {
    const zeile = (id) => {
      const m = FALL.materialien.find((x) => x.id === id);
      return formatEinstandJeZeile({
        einstand: m.kette.einstandspreis,
        menge: m.menge,
        einheit: m.einheit,
        einstandJe: m.einstand_je,
      });
    };
    const weizen = zeile("weizenmehl");
    assert.ok(weizen.includes("1\u202f353,00\u00a0€"));
    assert.ok(weizen.includes("1\u202f800 kg"));
    assert.ok(weizen.includes("= 0,7517 €/kg"));
    assert.equal(weizen.includes("0,75 €/kg"), false);
    assert.equal(zeile("roggenmehl"), "Je kg: 0,90\u00a0€");
    assert.equal(zeile("butter"), "Je kg: 6,00\u00a0€");
    assert.equal(zeile("uebrige_rohstoffe"), "");
  });
});

