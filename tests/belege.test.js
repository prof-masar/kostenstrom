import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { FALL } from "../js/daten.js";
import { cents, fromCents } from "../js/format.js";
import {
  belegeBezug,
  belegeArten,
  bewerteZug,
  pruefeBelegsummen,
  ustCents,
} from "../js/belege.js";

describe("Belegsummen entsprechen den Falldaten", () => {
  it("liefert keine Abweichung zu Kette, BÜB und USt-Rechnung", () => {
    const fehler = pruefeBelegsummen();
    assert.deepEqual(fehler, [], fehler.join("\n"));
  });

  it("hält den Weizenmehl-Einstand bei 1 353,00 € und den Rechnungsnetto gleich dem Zielpreis", () => {
    const m = FALL.materialien.find((x) => x.id === "weizenmehl");
    const { docs } = belegeBezug("weizenmehl");
    const lief = docs.find((d) => d.typ === "lieferantenrechnung");
    const sped = docs.find((d) => d.typ === "speditionsrechnung");
    assert.equal(cents(m.kette.einstandspreis), 135300);
    assert.equal(cents(lief.netto), cents(m.kette.zielpreis));
    assert.equal(cents(lief.netto), 135000);
    assert.equal(cents(lief.rabatt.betrag), 14400);
    assert.equal(cents(lief.fracht.betrag), 5400);
    assert.ok(sped);
    assert.equal(cents(sped.netto), 3000);
    assert.equal(cents(sped.ust), 600);
    assert.equal(cents(sped.brutto), 3600);
  });

  it("setzt 10 % USt auf Lebensmittel und 20 % auf Fracht bzw. Spedition", () => {
    const { docs } = belegeBezug("weizenmehl");
    const lief = docs[0];
    const zehn = lief.ustZeilen.find((z) => z.satz === 10);
    const zwanzig = lief.ustZeilen.find((z) => z.satz === 20);
    assert.equal(cents(zehn.basis), 129600);
    assert.equal(cents(zehn.betrag), ustCents(129600, 10));
    assert.equal(cents(zwanzig.basis), 5400);
    assert.equal(cents(zwanzig.betrag), ustCents(5400, 20));
    assert.equal(cents(lief.brutto), cents(lief.netto) + cents(lief.ust));
    const sped = docs[1];
    assert.equal(sped.ustZeilen[0].satz, 20);
  });

  it("legt für übrige Rohstoffe Positionen aus, die genau den Listenpreis ergeben", () => {
    const { docs } = belegeBezug("uebrige_rohstoffe");
    const sum = docs[0].positionen.reduce((s, p) => s + cents(p.betrag), 0);
    assert.equal(sum, cents(FALL.materialien.find((x) => x.id === "uebrige_rohstoffe").listeneinkaufspreis));
    assert.ok(docs[0].positionen.length >= 5);
  });

  it("stellt zu jeder BÜB-Zeile genau einen Beleg bereit, dessen markierte Beträge zu den Falldaten passen", () => {
    const docs = belegeArten();
    for (const row of FALL.kostenartenrechnung.bueb) {
      const doc = docs.find((d) => (d.kostenartIds || []).includes(row.kostenart_id));
      assert.ok(doc, "Beleg fehlt für " + row.kostenart_id);
      const marken = (doc.marks || []).filter((m) => m.art === "betrag" && m.feld === row.kostenart_id);
      const werte = marken.map((m) => cents(m.wert));
      assert.ok(
        werte.includes(cents(row.kosten)) || werte.includes(cents(row.aufwand)),
        row.kostenart_id + " ohne passenden Betrag: " + werte
      );
    }
  });
});

describe("USt ist nicht in die Kette ziehbar", () => {
  it("weist jede USt-Marke ab und erklärt, dass sie nicht dazugehört", () => {
    for (const m of FALL.materialien) {
      const { docs } = belegeBezug(m.id);
      for (const d of docs) {
        const usten = (d.marks || []).filter((x) => x.art === "ust");
        assert.ok(usten.length, m.id + " " + d.typ + " ohne USt-Marke");
        for (const marke of usten) {
          const r = bewerteZug(marke, "zielpreis");
          assert.equal(r.ok, false);
          assert.equal(r.grund, "ust");
          assert.match(r.hinweis, /Umsatzsteuer/i);
          assert.match(r.hinweis, /nicht/i);
        }
        for (const marke of (d.marks || []).filter((x) => x.art === "brutto")) {
          assert.equal(bewerteZug(marke).ok, false);
        }
      }
    }
  });

  it("lässt Nettobeträge in das vorgesehene Feld setzen", () => {
    const { docs } = belegeBezug("weizenmehl");
    const marke = docs[0].marks.find((m) => m.feld === "listeneinkaufspreis");
    const r = bewerteZug(marke, "listeneinkaufspreis");
    assert.equal(r.ok, true);
    assert.equal(cents(r.wert), 144000);
    assert.equal(r.feld, "listeneinkaufspreis");
  });

  it("lässt den Skonto-Prozentsatz nicht als Euro-Betrag in die Kette fallen", () => {
    const marke = belegeBezug("weizenmehl").docs[0].marks.find((m) => m.art === "skonto-prozent");
    const r = bewerteZug(marke, "skonto");
    assert.equal(r.ok, false);
    assert.equal(r.grund, "skonto-prozent");
    assert.match(r.hinweis, /Zielpreis/);
  });
});
