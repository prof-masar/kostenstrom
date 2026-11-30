import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { fromCents } from "../js/format.js";
import {
  GLEICH_FELDER,
  istGleichFeld,
  pruefeGleichFeld,
  sollKetteMaterial,
  gleichBuebErgebnis,
  gleichSchritte,
  formatZaehlSchritt,
} from "../js/gleich.js";
import { pruefeBezug, loesungBezug, bezugAbschliessen, leererStand, FALL } from "../js/stand.js";

function nurQuellen(werte, feld) {
  const alle = { ...werte };
  // leere Ergebnisfelder ab diesem Schritt
  const idx = GLEICH_FELDER.indexOf(feld);
  for (const k of GLEICH_FELDER.slice(idx)) alle[k] = "";
  return alle;
}

describe("=-Felder der Bezugskette", () => {
  const soll = sollKetteMaterial("weizenmehl");
  const voll = loesungBezug("weizenmehl");

  it("kennt die Ergebnisfelder einschließlich Skonto", () => {
    assert.deepEqual(GLEICH_FELDER, ["rabattierter_preis", "zielpreis", "skonto", "kassapreis", "einstandspreis"]);
    assert.equal(istGleichFeld("zielpreis"), true);
    assert.equal(istGleichFeld("skonto"), true);
  });

  it("rechnet den Zielpreis aus rabattiertem Preis plus Fakturenspesen", () => {
    const werte = nurQuellen(voll, "zielpreis");
    werte.rabattierter_preis = voll.rabattierter_preis;
    werte.fakturenspesen = voll.fakturenspesen;
    const r = pruefeGleichFeld(werte, "zielpreis", soll);
    assert.equal(r.ok, true);
    assert.equal(fromCents(r.ergebnis), 1350);
    assert.deepEqual(r.schritte.map((s) => s.id), ["rabattierter_preis", "fakturenspesen", "fakturenspesen"]);
  });

  it("füllt den rabattierten Preis, den Kassapreis und den Einstand", () => {
    const r1 = pruefeGleichFeld(voll, "rabattierter_preis", soll);
    const r2 = pruefeGleichFeld(voll, "kassapreis", soll);
    const r3 = pruefeGleichFeld(voll, "einstandspreis", soll);
    assert.equal(fromCents(r1.ergebnis), 1296);
    assert.equal(fromCents(r2.ergebnis), 1323);
    assert.equal(fromCents(r3.ergebnis), 1353);
  });

  it("lehnt den Zielpreis ab, wenn Fakturenspesen fehlen", () => {
    const werte = { ...voll, fakturenspesen: "", zielpreis: "", kassapreis: "", einstandspreis: "" };
    const r = pruefeGleichFeld(werte, "zielpreis", soll);
    assert.equal(r.ok, false);
    assert.equal(r.problem, "fakturenspesen");
    assert.equal(r.hinweis, "Zuerst Fakturenspesen richtig eintragen.");
    assert.equal(r.ergebnis, null);
  });

  it("markiert ein falsches Skonto und rechnet den Kassapreis nicht", () => {
    const werte = { ...voll, skonto: 28.8, kassapreis: "", einstandspreis: "" };
    const r = pruefeGleichFeld(werte, "kassapreis", soll);
    assert.equal(r.ok, false);
    assert.equal(r.problem, "skonto");
    assert.ok(r.hinweis.includes("Skonto"));
    assert.ok(r.hinweis.includes("richtig"));
  });

  it("verlangt zuerst den rabattierten Preis, bevor der Zielpreis rechnet", () => {
    const werte = { listeneinkaufspreis: 1440, rabatt: 144, fakturenspesen: 54 };
    const r = pruefeGleichFeld(werte, "zielpreis", soll);
    assert.equal(r.ok, false);
    assert.equal(r.problem, "rabattierter_preis");
    assert.ok(r.hinweis.includes("rabattierten Preis"));
  });

  it("speichert das Ergebnis so, dass Kette prüfen es anerkennt", () => {
    const werte = { ...voll };
    werte.zielpreis = "";
    const r = pruefeGleichFeld(werte, "zielpreis", soll);
    werte.zielpreis = fromCents(r.ergebnis);
    const test = pruefeBezug(leererStand(), "weizenmehl", werte);
    assert.equal(test.fertig, true);
    assert.ok(test.ok.includes("zielpreis"));
  });

  it("bleibt nach dem Eintrag in localStorage-Stand prüfbar", () => {
    const werte = { ...voll, einstandspreis: "" };
    const r = pruefeGleichFeld(werte, "einstandspreis", soll);
    werte.einstandspreis = fromCents(r.ergebnis);
    const done = bezugAbschliessen(leererStand(), "weizenmehl", werte);
    assert.equal(done.test.fertig, true);
    assert.equal(done.stand.bezug.weizenmehl.werte.einstandspreis, 1353);
  });


  it("zählt vom ersten Quellwert aus, bei Minus abwärts", () => {
    const plus = pruefeGleichFeld(voll, "zielpreis", soll);
    assert.equal(fromCents(plus.startCents), 1296);
    assert.equal(fromCents(plus.ergebnis), 1350);
    const minus = pruefeGleichFeld(voll, "kassapreis", soll);
    assert.equal(fromCents(minus.startCents), 1350);
    assert.equal(fromCents(minus.ergebnis), 1323);
    assert.ok(minus.ergebnis < minus.startCents);
    const rabatt = pruefeGleichFeld(voll, "rabattierter_preis", soll);
    assert.equal(fromCents(rabatt.startCents), 1440);
    assert.equal(fromCents(rabatt.ergebnis), 1296);
  });


  it("zeigt beim Zählen nur ganze Euro, Cent erst am Endwert", () => {
    const mittePlus = formatZaehlSchritt(132114, 135000, false);
    assert.equal(mittePlus.includes(","), false);
    assert.ok(mittePlus.includes("321"));
    assert.equal(formatZaehlSchritt(135000, 135000, true), "1\u202f350,00");
    const mitteMinus = formatZaehlSchritt(132814, 132300, false);
    assert.equal(mitteMinus.includes(","), false);
    assert.ok(mitteMinus.includes("328"));
    assert.equal(formatZaehlSchritt(132300, 132300, true), "1\u202f323,00");
    const start = formatZaehlSchritt(129600, 135000, false);
    assert.equal(start.includes(","), false);
    assert.ok(start.includes("296"));
  });

  it("legt die Aufleuchtschritte vom Betrag über das Rechenzeichen zum zweiten Betrag", () => {
    const s = gleichSchritte("zielpreis");
    assert.equal(s[0].art, "feld");
    assert.equal(s[0].id, "rabattierter_preis");
    assert.equal(s[1].art, "zeichen");
    assert.equal(s[1].id, "fakturenspesen");
    assert.equal(s[2].art, "feld");
    assert.equal(s[2].id, "fakturenspesen");
  });

  it("rechnet das Skonto vom richtigen Zielpreis, auch ohne Eintippen", () => {
    const weizen = FALL.materialien.find((x) => x.id === "weizenmehl");
    const werte = { ...voll, skonto: "", kassapreis: "", einstandspreis: "" };
    const r = pruefeGleichFeld(werte, "skonto", soll, weizen);
    assert.equal(r.ok, true);
    assert.equal(fromCents(r.ergebnis), 27);
    assert.equal(r.startCents, 0);
    assert.deepEqual(r.schritte.map((s) => s.art + ":" + s.id), ["feld:zielpreis", "prozent:skonto-prozent"]);
  });

  it("rechnet bei Roggenmehl 3 % Skonto vom Zielpreis und lässt den Einstand bei 450,00", () => {
    const m = FALL.materialien.find((x) => x.id === "roggenmehl");
    const sollR = sollKetteMaterial("roggenmehl");
    assert.equal(m.skonto_prozent, 3);
    assert.equal(m.bezug_modus, "voll");
    assert.equal(fromCents(sollR.einstandspreis), 450);
    assert.equal(fromCents(sollR.skonto), 13.5);
    const r = pruefeGleichFeld(
      { listeneinkaufspreis: 500, rabatt: 50, zielpreis: 450 },
      "skonto",
      sollR,
      m,
    );
    assert.equal(r.ok, true);
    assert.equal(fromCents(r.ergebnis), 13.5);
    const ohneZiel = pruefeGleichFeld({ listeneinkaufspreis: 500, rabatt: 50 }, "skonto", sollR, m);
    assert.equal(ohneZiel.ok, false);
    assert.equal(ohneZiel.problem, "zielpreis");
  });
});

describe("=-Rechnung in der Kostenspalte des BÜB", () => {
  it("rechnet Aufwand minus und plus Abgrenzung", () => {
    const z = FALL.kostenartenrechnung.bueb.find((r) => r.kostenart_id === "abschreibung")
      || FALL.kostenartenrechnung.bueb[0];
    const r = gleichBuebErgebnis(z);
    assert.equal(r.ok, true);
    assert.equal(fromCents(r.ergebnis), Number(z.kosten));
  });

  it("trifft bei jeder BÜB-Zeile den hinterlegten Kostenbetrag", () => {
    for (const z of FALL.kostenartenrechnung.bueb) {
      const r = gleichBuebErgebnis(z);
      assert.equal(fromCents(r.ergebnis), Number(z.kosten), z.kostenart_id);
    }
  });

  it("nimmt die eingegebene Abgrenzung, nicht still die Sollwerte", () => {
    const z = FALL.kostenartenrechnung.bueb.find((r) => r.kostenart_id === "kalk_afa");
    const leer = gleichBuebErgebnis(z, { minus: "", plus: "" });
    assert.equal(fromCents(leer.ergebnis), Number(z.aufwand));
    const voll = gleichBuebErgebnis(z, { minus: 400, plus: 480 });
    assert.equal(fromCents(voll.ergebnis), Number(z.kosten));
  });
});
