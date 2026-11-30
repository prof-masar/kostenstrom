import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  leererStand,
  istFreigegeben,
  sperrGrund,
  hinweisStationOffen,
  offeneMaterialien,
  ersteBlockierendeStation,
  bezugAbschliessen,
  loesungBezug,
  loesungArten,
  artenAbschliessen,
  pruefeBuebZeile,
  buebSollVon,
  buebSpaltenSumme,
  loesungStellen,
  stellenAbschliessen,
  pruefeStellen,
  loesungPreise,
  traegerAbschliessen,
  monatsErgebnis,
  sterneAbziehen,
  FALL,
  speichern,
  laden,
  loeschen,
  naechstesOffenesMaterial,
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

  it("nimmt bei einer Kurzlieferung nur den Einstandspreis ab", () => {
    const r = bezugAbschliessen(leererStand(), "uebrige_rohstoffe", { einstandspreis: 997 });
    assert.equal(r.test.fertig, true);
    const leer = bezugAbschliessen(leererStand(), "uebrige_rohstoffe", {});
    assert.equal(leer.test.fertig, false);
    assert.ok(leer.test.fehlt.includes("einstandspreis"));
  });

  it("nimmt bei Roggenmehl die volle Kette mit 3 % Skonto ab", () => {
    const r = bezugAbschliessen(leererStand(), "roggenmehl", loesungBezug("roggenmehl"));
    assert.equal(r.test.fertig, true);
    assert.equal(r.stand.bezug.roggenmehl.werte.skonto, 13.5);
    assert.equal(r.stand.bezug.roggenmehl.werte.einstandspreis, 450);
    const nurEinstand = bezugAbschliessen(leererStand(), "roggenmehl", { einstandspreis: 450 });
    assert.equal(nurEinstand.test.fertig, false);
  });
});

describe("Arten, Stellen, Träger", () => {
  it("nimmt den richtigen BÜB an, ohne vorherige Zuordnung", () => {
    const r = artenAbschliessen(leererStand(), loesungArten());
    assert.equal(r.bueb.fertig, true);
    assert.equal(r.stand.stationFertig.arten, true);
    assert.equal(r.stand.arten.buebKosten.fertigungsmaterial, 4000);
    assert.equal(r.stand.arten.buebUnveraendert.fertigungsmaterial, 4000);
    assert.equal(r.stand.arten.buebMinus.kalk_afa, 400);
    assert.equal(r.stand.arten.buebPlus.kalk_afa, 480);
  });

  it("lehnt die Spende als unveränderte Kosten ab", () => {
    const loes = loesungArten();
    loes.buebUnveraendert.spende = 150;
    loes.buebMinus.spende = "";
    loes.buebPlus.spende = "";
    loes.buebKosten.spende = 150;
    const r = artenAbschliessen(leererStand(), loes);
    assert.equal(r.bueb.fertig, false);
    assert.ok(r.bueb.falsch.includes("spende"));
  });

  it("unterscheidet unveränderte Zeilen von Abgrenzung", () => {
    const miete = FALL.kostenartenrechnung.bueb.find((z) => z.kostenart_id === "miete");
    const afa = FALL.kostenartenrechnung.bueb.find((z) => z.kostenart_id === "kalk_afa");
    assert.equal(buebSollVon(miete).hatAbgrenzung, false);
    assert.equal(pruefeBuebZeile(miete, { unveraendert: 500, minus: "", plus: "", kosten: 500 }).fertig, true);
    assert.equal(pruefeBuebZeile(miete, { unveraendert: "", minus: "", plus: "", kosten: 500 }).fertig, false);
    assert.equal(buebSollVon(afa).hatAbgrenzung, true);
    assert.equal(pruefeBuebZeile(afa, { unveraendert: "", minus: 400, plus: 480, kosten: 480 }).fertig, true);
    assert.equal(pruefeBuebZeile(afa, { unveraendert: 400, minus: "", plus: "", kosten: 480 }).fertig, false);
  });

  it("summiert nur eingegebene BÜB-Beträge und lässt leere Spalten leer", () => {
    const leer = buebSpaltenSumme({});
    assert.equal(leer.hat.minus, false);
    assert.equal(leer.hat.plus, false);
    assert.equal(leer.hat.kosten, false);
    assert.equal(fromCents(leer.aufwand), 12490);
    const teil = buebSpaltenSumme({
      buebUnveraendert: { miete: 500 },
      buebMinus: { kalk_afa: 400 },
      buebPlus: { kalk_afa: 480 },
      buebKosten: { kalk_afa: 480 },
    });
    assert.equal(fromCents(teil.sum.unveraendert), 500);
    assert.equal(fromCents(teil.sum.minus), 400);
    assert.equal(fromCents(teil.sum.plus), 480);
    assert.equal(fromCents(teil.sum.kosten), 480);
    assert.equal(teil.hat.kosten, true);
    const voll = buebSpaltenSumme(loesungArten());
    assert.equal(fromCents(voll.sum.kosten), 13260);
    assert.equal(fromCents(voll.sum.minus), 610);
    assert.equal(fromCents(voll.sum.plus), 1380);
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


function speicherAttrappe() {
  const data = {};
  return {
    getItem(k) { return Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null; },
    setItem(k, v) { data[k] = String(v); },
    removeItem(k) { delete data[k]; },
  };
}

describe("Werte bleiben nach dem Prüfen stehen", () => {
  it("behält die Weizenmehl-Kette nach einer richtigen Prüfung", () => {
    const werte = loesungBezug("weizenmehl");
    const r = bezugAbschliessen(leererStand(), "weizenmehl", werte);
    assert.equal(r.test.fertig, true);
    assert.equal(r.stand.bezug.weizenmehl.fertig, true);
    assert.equal(r.stand.bezug.weizenmehl.werte.einstandspreis, werte.einstandspreis);
    assert.equal(r.stand.bezug.weizenmehl.werte.listeneinkaufspreis, werte.listeneinkaufspreis);
    assert.deepEqual(r.stand.bezug.roggenmehl.werte, {});
    assert.equal(r.stand.bezug.roggenmehl.fertig, false);
    assert.equal(r.stand.stationFertig.bezug, false);
  });

  it("lädt dieselben Zahlen nach einem Reload wieder", () => {
    const mem = speicherAttrappe();
    const werte = loesungBezug("weizenmehl");
    const r = bezugAbschliessen(leererStand(), "weizenmehl", werte);
    r.stand.bezugMaterial = "weizenmehl";
    speichern(r.stand, mem);
    const geladen = laden(mem);
    assert.equal(geladen.bezug.weizenmehl.fertig, true);
    assert.equal(geladen.bezug.weizenmehl.werte.einstandspreis, werte.einstandspreis);
    assert.equal(geladen.bezugMaterial, "weizenmehl");
    assert.equal(istFreigegeben(geladen, "arten"), false);
  });

  it("gibt Weiter zur nächsten Station erst frei, wenn alle Lieferungen sitzen", () => {
    let s = leererStand();
    s.stationFertig.start = true;
    s = bezugAbschliessen(s, "weizenmehl", loesungBezug("weizenmehl")).stand;
    assert.equal(naechstesOffenesMaterial(s, "weizenmehl").id, "roggenmehl");
    assert.equal(istFreigegeben(s, "arten"), false);
    for (const m of FALL.materialien) {
      if (!s.bezug[m.id].fertig) s = bezugAbschliessen(s, m.id, loesungBezug(m.id)).stand;
    }
    assert.equal(naechstesOffenesMaterial(s, "weizenmehl"), null);
    assert.equal(s.stationFertig.bezug, true);
    assert.equal(istFreigegeben(s, "arten"), true);
    const mem = speicherAttrappe();
    speichern(s, mem);
    const geladen = laden(mem);
    assert.equal(geladen.stationFertig.bezug, true);
    assert.equal(istFreigegeben(geladen, "arten"), true);
    assert.ok(Object.keys(geladen.bezug.weizenmehl.werte).length >= 8);
  });

  it("behält BÜB- und Preis-Eingaben nach dem Prüfen", () => {
    const arten = artenAbschliessen(leererStand(), loesungArten());
    assert.equal(arten.stand.arten.fertig, true);
    assert.equal(arten.stand.arten.buebKosten.fertigungsmaterial, 4000);
    const mem = speicherAttrappe();
    speichern(arten.stand, mem);
    assert.equal(laden(mem).arten.buebKosten.spende, 0);
    const preise = loesungPreise();
    const tr = traegerAbschliessen(leererStand(), preise);
    speichern(tr.stand, mem);
    const g = laden(mem);
    assert.equal(g.traeger.kaisersemmel.nvp, preise.kaisersemmel);
    assert.equal(g.stationFertig.traeger, true);
  });
});

describe("Sperrhinweise bleiben bei der aktuellen Arbeit", () => {
  it("nennt offene Lieferungen, nicht eine spätere Station", () => {
    let s = leererStand();
    s.stationFertig.start = true;
    s.station = "bezug";
    assert.equal(ersteBlockierendeStation(s, "arten"), "bezug");
    assert.equal(ersteBlockierendeStation(s, "stellen"), "bezug");
    const text = sperrGrund(s, "stellen");
    assert.ok(text.includes("Noch offen"));
    assert.ok(text.includes("Weizenmehl"));
    assert.equal(text.includes("Kostenarten"), false);
    assert.equal(text.includes("Lehrkraft"), false);
    assert.equal(hinweisStationOffen(s, "bezug"), text);
  });

  it("streicht erledigte Lieferungen aus dem Hinweis", () => {
    let s = leererStand();
    s.stationFertig.start = true;
    s = bezugAbschliessen(s, "weizenmehl", loesungBezug("weizenmehl")).stand;
    const text = hinweisStationOffen(s, "bezug");
    assert.ok(text.startsWith("Noch offen:"));
    assert.equal(text.includes("Weizenmehl"), false);
    assert.ok(text.includes("Roggenmehl"));
    assert.ok(text.includes("Butter"));
    const namen = offeneMaterialien(s).map((m) => m.name);
    assert.equal(namen.includes("Weizenmehl Type 700"), false);
    assert.ok(namen.length === 3);
  });

  it("spricht von den Kostenarten erst, wenn die Bezugskalkulation fertig ist", () => {
    let s = leererStand();
    s.stationFertig.start = true;
    for (const m of FALL.materialien) s = bezugAbschliessen(s, m.id, loesungBezug(m.id)).stand;
    assert.equal(istFreigegeben(s, "arten"), true);
    assert.equal(sperrGrund(s, "arten"), null);
    const text = sperrGrund(s, "stellen");
    assert.ok(text.includes("BÜB") || text.includes("Belege"));
    assert.equal(text.includes("Noch offen"), false);
    assert.equal(ersteBlockierendeStation(s, "stellen"), "arten");
    assert.equal(ersteBlockierendeStation(s, "traeger"), "arten");
  });
});

