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
  EMPFAENGER,
} from "../js/belege.js";
import { ketteZeilenFuer } from "../js/stand.js";
import { gleichKetteFuer, pruefeGleichFeld, sollKetteMaterial } from "../js/gleich.js";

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

  it("legt für übrige Rohstoffe eine Sammelübersicht mit den Positionen und dem Einstand an", () => {
    const m = FALL.materialien.find((x) => x.id === "uebrige_rohstoffe");
    const { docs } = belegeBezug("uebrige_rohstoffe");
    assert.equal(docs.length, 1);
    assert.equal(docs[0].typ, "sammeluebersicht");
    assert.equal(docs[0].stil, "atelier");
    assert.ok(docs[0].positionen.length >= 5);
    assert.equal(docs[0].positionen.every((p) => p.betrag == null && p.ustSatz == null), true);
    const marke = docs[0].marks.find((x) => x.feld === "einstandspreis");
    assert.equal(cents(marke.wert), cents(m.kette.einstandspreis));
    assert.equal(cents(marke.wert), 99700);
    assert.equal((docs[0].marks || []).some((x) => x.art === "ust" || x.art === "brutto"), false);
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
        if (d.typ === "sammeluebersicht") {
          assert.equal(usten.length, 0, m.id + " Sammelübersicht soll keine USt zeigen");
          continue;
        }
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

describe("Verkürzte Bezugskalkulation", () => {
  it("rechnet Butter mit Mengenrabatt, frei Haus und ohne Skonto auf 1 200,00 € Einstand", () => {
    const m = FALL.materialien.find((x) => x.id === "butter");
    assert.equal(m.rabatt_text, "Mengenrabatt");
    assert.equal(m.lieferbedingung, "frei Haus");
    assert.equal(m.skonto_prozent, 0);
    assert.equal(cents(m.kette.einstandspreis), 120000);
    const { docs } = belegeBezug("butter");
    assert.equal(docs.length, 1);
    const lief = docs[0];
    assert.equal(lief.stil, "sennerei");
    assert.match(lief.rabatt.label, /Mengenrabatt/);
    assert.equal(cents(lief.rabatt.betrag), 5000);
    assert.equal(lief.fracht, null);
    assert.equal(lief.zahlung.skontoProzent, 0);
    assert.match(lief.zahlung.text, /frei Haus/);
    assert.equal(docs.find((d) => d.typ === "speditionsrechnung"), undefined);
  });

  it("lässt bei Butter die Null-Zeilen weg und setzt den Einstand gleich dem rabattierten Preis", () => {
    const m = FALL.materialien.find((x) => x.id === "butter");
    assert.deepEqual(ketteZeilenFuer(m).map(([k]) => k), [
      "listeneinkaufspreis", "rabatt", "einstandspreis",
    ]);
    const def = gleichKetteFuer(m);
    assert.equal("zielpreis" in def, false);
    assert.equal("rabattierter_preis" in def, false);
    assert.deepEqual(def.einstandspreis.quellen, ["listeneinkaufspreis", "rabatt"]);
    const r = pruefeGleichFeld(
      { listeneinkaufspreis: 1250, rabatt: 50 },
      "einstandspreis",
      sollKetteMaterial("butter"),
      m,
    );
    assert.equal(r.ok, true);
    assert.equal(r.ergebnis, 120000);
  });

  it("zeigt bei übrigen Rohstoffen den fertigen Einstand gold und ziehbar", () => {
    const m = FALL.materialien.find((x) => x.id === "uebrige_rohstoffe");
    assert.equal(m.bezug_modus, "einstand");
    const { docs } = belegeBezug("uebrige_rohstoffe");
    assert.equal(docs.length, 1);
    assert.equal(docs[0].typ, "sammeluebersicht");
    const marke = docs[0].marks.find((x) => x.feld === "einstandspreis");
    assert.ok(marke, "ohne Einstands-Marke");
    assert.equal(cents(marke.wert), cents(m.kette.einstandspreis));
    const r = bewerteZug(marke, "einstandspreis");
    assert.equal(r.ok, true);
    assert.equal(docs[0].marks.some((x) => x.feld === "listeneinkaufspreis"), false);
  });

  it("lässt Roggenmehl mit 3 % Skonto durchrechnen, Einstand bleibt 450,00 €", () => {
    const m = FALL.materialien.find((x) => x.id === "roggenmehl");
    assert.equal(m.bezug_modus, "voll");
    assert.equal(m.skonto_prozent, 3);
    assert.equal(cents(m.kette.einstandspreis), 45000);
    assert.equal(cents(m.kette.skonto), 1200);
    assert.equal(cents(m.kette.kassapreis), 38800);
    assert.equal(cents(m.eigene_bezugsspesen), 6200);
    assert.equal(m.rabatt_prozent, 20);
    assert.equal(cents(m.kette.rabatt), 10000);
    const { docs } = belegeBezug("roggenmehl");
    const lief = docs.find((d) => d.typ === "lieferantenrechnung");
    const sped = docs.find((d) => d.typ === "speditionsrechnung");
    assert.ok(lief);
    assert.ok(sped);
    assert.equal(lief.stil, "korn");
    assert.equal(lief.zahlung.skontoProzent, 3);
    assert.equal(cents(lief.netto), cents(m.kette.zielpreis));
    assert.equal(cents(sped.netto), 6200);
    assert.equal(lief.marks.some((x) => x.feld === "einstandspreis"), false);
    assert.ok(lief.marks.some((x) => x.feld === "listeneinkaufspreis"));
    const pct = lief.marks.find((x) => x.art === "skonto-prozent");
    assert.equal(pct.wert, 3);
    assert.equal(bewerteZug(pct, "skonto").ok, false);
    assert.deepEqual(ketteZeilenFuer(m).map(([k]) => k), [
      "listeneinkaufspreis", "rabatt", "zielpreis", "skonto", "kassapreis",
      "eigene_bezugsspesen", "einstandspreis",
    ]);
    const def = gleichKetteFuer(m);
    assert.ok(def.skonto);
    assert.deepEqual(def.skonto.quellen, ["zielpreis"]);
    assert.deepEqual(def.zielpreis.quellen, ["listeneinkaufspreis", "rabatt"]);
    const r = pruefeGleichFeld(
      { listeneinkaufspreis: 500, rabatt: 100, zielpreis: 400 },
      "skonto",
      sollKetteMaterial("roggenmehl"),
      m,
    );
    assert.equal(r.ok, true);
    assert.equal(r.ergebnis, 1200);
  });

  it("gibt jeder Lieferung einen eigenen Belegstil", () => {
    const stile = FALL.materialien.map((m) => belegeBezug(m.id).docs[0].stil);
    assert.deepEqual(new Set(stile).size, 4, String(stile));
  });

  it("lässt die Summe der Fertigungsmaterialien bei 4 000,00 €", () => {
    const sum = FALL.materialien.reduce((s, m) => s + cents(m.kette.einstandspreis), 0);
    assert.equal(sum, 400000);
  });
});

describe("Muster-UID und Muster-IBAN sind eindeutig ungültig", () => {
  function alleBelege() {
    const docs = [...belegeArten()];
    for (const m of FALL.materialien) docs.push(...belegeBezug(m.id).docs);
    return docs;
  }

  it("verwendet nur Musternummern der Form ATU000000xx und AT00 0000 …", () => {
    const uids = new Set();
    const ibans = new Set();
    function sammeln(wert) {
      if (!wert || typeof wert !== "object") return;
      if (typeof wert.uid === "string") uids.add(wert.uid);
      if (typeof wert.iban === "string") ibans.add(wert.iban);
      for (const v of Object.values(wert)) sammeln(v);
    }
    sammeln(EMPFAENGER);
    for (const d of alleBelege()) sammeln(d);
    assert.ok(uids.size >= 2, "zu wenige UIDs: " + [...uids]);
    assert.ok(ibans.size >= 2, "zu wenige IBANs: " + [...ibans]);
    for (const u of uids) {
      assert.match(u, /^ATU000000\d\d$/, "keine Muster-UID: " + u);
    }
    for (const i of ibans) {
      assert.match(i, /^AT00 0000 0000 0000 00\d\d$/, "keine Muster-IBAN: " + i);
    }
  });

  it("enthält keine echte wirkende UID, IBAN oder Firmenbuchnummer", () => {
    const roh = JSON.stringify(alleBelege()) + JSON.stringify(EMPFAENGER);
    assert.equal(/ATU(?!000000)\d{8}/.test(roh), false);
    assert.equal(/AT(?!00 )\d{2} \d{4}/.test(roh), false);
    assert.equal(/\bFN\s*\d/.test(roh), false);
  });
});
