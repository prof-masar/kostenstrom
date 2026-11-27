import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  leererStand,
  istFreigegeben,
  sperrGrund,
  bezugAbschliessen,
  loesungBezug,
  loesungArten,
  artenAbschliessen,
  loesungStellen,
  stellenAbschliessen,
  pruefeStellen,
  loesungPreise,
  traegerAbschliessen,
  monatsErgebnis,
  sterneAbziehen,
  FALL,
} from "../js/stand.js";
import { fromCents } from "../js/format.js";

describe("Stationenfolge", () => {
  it("gibt zuerst nur den Überblick frei", () => {
    const s = leererStand();
    assert.equal(istFreigegeben(s, "start"), true);
    assert.equal(istFreigegeben(s, "bezug"), false);
    assert.ok(sperrGrund(s, "bezug").includes("Überblick"));
    assert.equal(istFreigegeben({ ...s, freiAlle: true }, "traeger"), true);
  });

  it("öffnet die nächste Station erst nach dem Abschluss", () => {
    let s = leererStand();
    s.stationFertig.start = true;
    assert.equal(istFreigegeben(s, "bezug"), true);
    assert.equal(istFreigegeben(s, "arten"), false);
    for (const m of FALL.materialien) {
      const { stand } = bezugAbschliessen(s, m.id, loesungBezug(m.id));
      s = stand;
    }
    assert.equal(s.stationFertig.bezug, true);
    assert.equal(istFreigegeben(s, "arten"), true);
  });
});

describe("Bezug und typischer Fehler", () => {
  it("zieht für denselben Fehler nur einmal einen halben Stern ab", () => {
    let s = leererStand();
    const werte = loesungBezug("weizenmehl");
    werte.skonto = 28.8; // 2 % vom Listenpreis 1440
    const a = bezugAbschliessen(s, "weizenmehl", werte);
    assert.equal(a.test.fertig, false);
    assert.equal(a.stand.sterne.bezug, 2.5);
    const b = bezugAbschliessen(a.stand, "weizenmehl", werte);
    assert.equal(b.stand.sterne.bezug, 2.5);
  });

  it("nimmt die Musterlösung aller Lieferungen an", () => {
    let s = leererStand();
    for (const m of FALL.materialien) {
      const r = bezugAbschliessen(s, m.id, loesungBezug(m.id));
      assert.equal(r.test.fertig, true, m.id + " " + JSON.stringify(r.test));
      s = r.stand;
    }
    assert.equal(s.stationFertig.bezug, true);
    assert.ok(s.xp >= 100);
  });
});

describe("Arten, Stellen, Träger", () => {
  it("nimmt die richtige Zuordnung und den BÜB an", () => {
    const { zuordnung, buebKosten } = loesungArten();
    const r = artenAbschliessen(leererStand(), { zuordnung, buebKosten });
    assert.equal(r.zuordnung.fertig, true);
    assert.equal(r.bueb.fertig, true);
    assert.equal(r.stand.stationFertig.arten, true);
  });

  it("lehnt die Spende als Kosten ab", () => {
    const { zuordnung, buebKosten } = loesungArten();
    zuordnung.spende = "kosten";
    const r = artenAbschliessen(leererStand(), { zuordnung, buebKosten });
    assert.equal(r.zuordnung.fertig, false);
    assert.ok(r.zuordnung.falsch.includes("spende"));
  });

  it("nimmt die Muster-Verteilung und die Zuschlagssätze an", () => {
    const loes = loesungStellen();
    const test = pruefeStellen(loes);
    assert.equal(test.fertig, true, JSON.stringify(test));
    const r = stellenAbschliessen(leererStand(), loes);
    assert.equal(r.test.fertig, true);
    assert.equal(r.stand.stationFertig.stellen, true);
  });

  it("rechnet das Monatsergebnis zu den Planpreisen", () => {
    const preise = loesungPreise();
    const erg = monatsErgebnis(preise);
    assert.equal(erg.komplett, true);
    assert.equal(erg.erloes, 1755000);
    assert.equal(erg.betriebsergebnis, 429000);
    assert.equal(erg.deckungsbeitrag, 995000);
    assert.equal(erg.kontrollBe, erg.betriebsergebnis);
    assert.equal(erg.zeilen.find((z) => z.id === "kaisersemmel").ampel, "gewinn");
  });

  it("schließt die Trägerstation, wenn alle Preise stehen", () => {
    const r = traegerAbschliessen(leererStand(), loesungPreise());
    assert.equal(r.stand.stationFertig.traeger, true);
    assert.equal(r.erg.betriebsergebnis, 429000);
  });
});
