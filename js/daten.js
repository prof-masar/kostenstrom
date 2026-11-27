// Automatisch aus daten/fall_baeckerei.json – damit die App auch ohne Server (file://) läuft.
export const FALL = {
  "id": "fall_baeckerei_sonnberg_v1",
  "version": "1.0.0-entwurf",
  "titel": "Bäckerei Sonnberg e. U.",
  "untertitel": "Ein Monat Kostenrechnung, von der Mehlbestellung bis zum Betriebsergebnis",
  "hinweis": "Erfundener Beispielbetrieb, kein echter Betrieb, kein offizieller Bezug zu einer Schule oder einem Schulverein. Entwurf, nicht veröffentlicht.",
  "rahmen": {
    "land": "AT",
    "lehrplan": "HLW 3. Jahrgang, Anschluss an Ziel voraus FW 3, Kap. 2.1–2.4",
    "zeitraum": "November, ein Monat",
    "waehrung": "EUR",
    "rundung": "Beträge 2 Dezimalstellen, Prozentsätze in v1 ganzzahlig oder eine Dezimalstelle. Skonto und Rabatt vom Hundert (v.H.), Basis ist die Zeile darüber.",
    "ust": "In der Kette bis zu den Selbstkosten und zum Nettoverkaufspreis ohne USt. Danach eine Zeile: NVP + 10 % USt = Bruttoverkaufspreis. Grün/rot bezieht sich auf den Nettopreis im Vergleich zu den Selbstkosten.",
    "tracking": false,
    "speicher": "nur lokal im Browser, kein Serverzwang für den Einzelmodus",
    "ust_prozent": 10
  },
  "begriffe_bezugskalkulation": {
    "schema": [
      "Listeneinkaufspreis",
      "− Lieferantenrabatt",
      "= rabattierter Preis",
      "+ Fakturenspesen",
      "= Zielpreis (exkl. USt)",
      "− Skonto",
      "= Kassapreis",
      "+ eigene Bezugsspesen",
      "= Einstandspreis"
    ],
    "endzeile": "Einstandspreis",
    "nicht_sagen": "Bezugspreis als Endzeile (im Unterricht von Stefan: „Nicht Bezugspreis sagen.“)",
    "abweichung_auftrag": "Der ursprüngliche Auftrag formulierte „Einstandspreis + Bezugskosten = Bezugspreis“. Das ist fachlich falsch. Richtig und in v1 verwendet wird das österreichische Schulschema, siehe konzept_v1.md.",
    "quellen": [
      "Stefan, Skript 3FWA Kostenrechnung Kap. 2.1 nach Ziel voraus FW 3: Fakturenspesen vor dem Zielpreis, eigene Bezugsspesen nach dem Kassapreis, Endzeile Einstandspreis.",
      "öbv, Wirtschaft gestalten HAK I: Listeneinkaufspreis − Rabatte = Zieleinkaufspreis − Lieferantenskonto = Bareinkaufspreis + Bezugskosten = Einstandspreis (ohne eigene Faktura-Zeile).",
      "zielsicher Angewandte Wirtschaftslehre, Handel (öbv): Einstands- oder Bezugspreis synonym für die Endzeile; Fakturenspesen und Bezugsspesen der Spedition werden unterschieden.",
      "ÖSZ/BMBWF, Sprachsensibler Unterricht Kalkulationen: Listenpreis − Rabatt = Zielpreis − Skonto = Kassapreis + Bezugskosten = Einstandspreis.",
      "ACT, Grundschema der Bezugs- und Absatzkalkulation: Fakturenspesen vor dem Zielpreis, eigene Bezugsspesen nach dem Kassapreis, Endzeile Einstandspreis."
    ]
  },
  "farben": {
    "weizenmehl": {
      "hex": "#C9A227",
      "name": "Weizengold"
    },
    "roggenmehl": {
      "hex": "#8B5A2B",
      "name": "Roggenbraun"
    },
    "butter": {
      "hex": "#E8C547",
      "name": "Buttergelb"
    },
    "uebrige_rohstoffe": {
      "hex": "#8F3D4A",
      "name": "Kakao"
    },
    "fertigungslohn": {
      "hex": "#3D72B0",
      "name": "Lohnblau"
    },
    "hilfsstoffe": {
      "hex": "#6A7F3A",
      "name": "Oliv"
    },
    "hilfsloehne": {
      "hex": "#4A6FA5",
      "name": "Stahlblau"
    },
    "gehaelter": {
      "hex": "#3D4D7C",
      "name": "Tinte"
    },
    "energie": {
      "hex": "#E3902F",
      "name": "Ofenorange"
    },
    "miete": {
      "hex": "#7A6A58",
      "name": "Stein"
    },
    "kalk_afa": {
      "hex": "#5C6B73",
      "name": "Schiefer"
    },
    "kalk_zinsen": {
      "hex": "#9A6B2F",
      "name": "Bronze"
    },
    "kalk_unternehmerlohn": {
      "hex": "#2F6A38",
      "name": "Tannengrün"
    },
    "werbung": {
      "hex": "#A85565",
      "name": "Rosenholz"
    },
    "fuhrpark_betrieb": {
      "hex": "#4A4A4A",
      "name": "Anthrazit"
    },
    "gewinn": {
      "hex": "#2F6A38",
      "name": "Grün"
    },
    "verlust": {
      "hex": "#8F1A1A",
      "name": "Rot"
    }
  },
  "kostenstellen": [
    {
      "id": "energie",
      "name": "Energie",
      "art": "hilfs",
      "rolle": "Strom und Gas, vor allem für die Öfen.",
      "farbe": "#E3902F"
    },
    {
      "id": "fuhrpark",
      "name": "Fuhrpark",
      "art": "hilfs",
      "rolle": "Auto der Bäckerei, Auslieferung.",
      "farbe": "#4A4A4A"
    },
    {
      "id": "einkauf_lager",
      "name": "Einkauf / Lager",
      "art": "haupt",
      "bereich": "Material",
      "zuschlag": "MGK",
      "bezugsbasis": "fertigungsmaterial",
      "farbe": "#C9A227"
    },
    {
      "id": "backstube",
      "name": "Backstube",
      "art": "haupt",
      "bereich": "Fertigung",
      "zuschlag": "FGK",
      "bezugsbasis": "fertigungslohn",
      "farbe": "#B8892C"
    },
    {
      "id": "verwaltung",
      "name": "Verwaltung",
      "art": "haupt",
      "bereich": "Verwaltung",
      "zuschlag": "VwGK",
      "bezugsbasis": "herstellkosten",
      "farbe": "#3D4D7C"
    },
    {
      "id": "verkauf",
      "name": "Verkauf",
      "art": "haupt",
      "bereich": "Vertrieb",
      "zuschlag": "VtGK",
      "bezugsbasis": "herstellkosten",
      "farbe": "#A85565"
    }
  ],
  "materialien": [
    {
      "id": "weizenmehl",
      "name": "Weizenmehl Type 700",
      "farbe": "#C9A227",
      "menge": 1800,
      "einheit": "kg",
      "listenpreis_je": 0.8,
      "listeneinkaufspreis": 1440.0,
      "rabatt_prozent": 10,
      "fakturenspesen": 54.0,
      "fakturenspesen_text": "Fracht auf der Lieferantenrechnung",
      "skonto_prozent": 2,
      "eigene_bezugsspesen": 30.0,
      "eigene_bezugsspesen_text": "Spedition, die die Bäckerei selbst beauftragt",
      "einstand_je": 0.7516666666666667,
      "kette": {
        "listeneinkaufspreis": 1440.0,
        "rabatt": 144.0,
        "rabattierter_preis": 1296.0,
        "fakturenspesen": 54.0,
        "zielpreis": 1350.0,
        "skonto": 27.0,
        "kassapreis": 1323.0,
        "eigene_bezugsspesen": 30.0,
        "einstandspreis": 1353.0
      },
      "verbrauch": {
        "kaisersemmel": 1200,
        "schwarzbrot": 400,
        "sachertorte": 200
      },
      "verbrauch_euro": {
        "kaisersemmel": 902.0,
        "schwarzbrot": 301.0,
        "sachertorte": 150.0
      },
      "bezug_modus": "voll"
    },
    {
      "id": "roggenmehl",
      "name": "Roggenmehl",
      "farbe": "#8B5A2B",
      "menge": 500,
      "einheit": "kg",
      "listenpreis_je": 1.0,
      "listeneinkaufspreis": 500.0,
      "rabatt_prozent": 10,
      "fakturenspesen": 0.0,
      "fakturenspesen_text": "keine",
      "skonto_prozent": 2,
      "eigene_bezugsspesen": 9.0,
      "eigene_bezugsspesen_text": "Anteil Anfuhr zur Bäckerei",
      "einstand_je": 0.9,
      "kette": {
        "listeneinkaufspreis": 500.0,
        "rabatt": 50.0,
        "rabattierter_preis": 450.0,
        "fakturenspesen": 0.0,
        "zielpreis": 450.0,
        "skonto": 9.0,
        "kassapreis": 441.0,
        "eigene_bezugsspesen": 9.0,
        "einstandspreis": 450.0
      },
      "verbrauch": {
        "kaisersemmel": 0,
        "schwarzbrot": 500,
        "sachertorte": 0
      },
      "bezug_modus": "einstand"
    },
    {
      "id": "butter",
      "name": "Butter",
      "farbe": "#E8C547",
      "menge": 200,
      "einheit": "kg",
      "listenpreis_je": 6.25,
      "listeneinkaufspreis": 1250.0,
      "rabatt_prozent": 4,
      "fakturenspesen": 0.0,
      "fakturenspesen_text": "keine, Zustellung frei Haus",
      "skonto_prozent": 0,
      "eigene_bezugsspesen": 0.0,
      "eigene_bezugsspesen_text": "keine",
      "einstand_je": 6.0,
      "kette": {
        "listeneinkaufspreis": 1250.0,
        "rabatt": 50.0,
        "rabattierter_preis": 1200.0,
        "fakturenspesen": 0.0,
        "zielpreis": 1200.0,
        "skonto": 0.0,
        "kassapreis": 1200.0,
        "eigene_bezugsspesen": 0.0,
        "einstandspreis": 1200.0
      },
      "verbrauch": {
        "kaisersemmel": 0,
        "schwarzbrot": 0,
        "sachertorte": 200
      },
      "bezug_modus": "voll",
      "rabatt_text": "Mengenrabatt",
      "lieferbedingung": "frei Haus"
    },
    {
      "id": "uebrige_rohstoffe",
      "name": "Übrige Rohstoffe",
      "beschreibung": "Zucker, Eier, Kakao, Hefe, Salz, Marillemarmelade und Schokolade.",
      "farbe": "#8F3D4A",
      "menge": 1,
      "einheit": "Lieferung",
      "listenpreis_je": 1000.0,
      "listeneinkaufspreis": 1000.0,
      "rabatt_prozent": 10,
      "fakturenspesen": 100.0,
      "fakturenspesen_text": "Verpackung auf der Lieferantenrechnung",
      "skonto_prozent": 2,
      "eigene_bezugsspesen": 17.0,
      "eigene_bezugsspesen_text": "Abholung durch einen beauftragten Dienst",
      "einstand_je": 997.0,
      "kette": {
        "listeneinkaufspreis": 1000.0,
        "rabatt": 100.0,
        "rabattierter_preis": 900.0,
        "fakturenspesen": 100.0,
        "zielpreis": 1000.0,
        "skonto": 20.0,
        "kassapreis": 980.0,
        "eigene_bezugsspesen": 17.0,
        "einstandspreis": 997.0
      },
      "verbrauch_euro": {
        "kaisersemmel": 98.0,
        "schwarzbrot": 49.0,
        "sachertorte": 850.0
      },
      "bezug_modus": "einstand",
      "beleg_form": "sammel"
    }
  ],
  "produkte": [
    {
      "id": "kaisersemmel",
      "name": "Kaisersemmel",
      "menge": 19500,
      "einheit": "Stück",
      "fertigungsmaterial": 1000.0,
      "fertigungslohn": 1200.0,
      "material_detail": {
        "weizenmehl_kg": 1200,
        "weizenmehl_euro": 902.0,
        "uebrige_euro": 98.0
      },
      "plan_nettoverkaufspreis": 0.3,
      "kalkulation": {
        "fertigungsmaterial": 1000.0,
        "mgk": 200.0,
        "materialkosten": 1200.0,
        "fertigungslohn": 1200.0,
        "fgk": 600.0,
        "fertigungskosten": 1800.0,
        "herstellkosten": 3000.0,
        "vwgk": 600.0,
        "vtgk": 300.0,
        "selbstkosten": 3900.0,
        "selbstkosten_je_stueck": 0.2,
        "plan_gewinn_je": 0.1,
        "plan_erloes": 5850.0,
        "plan_gewinn": 1950.0,
        "plan_db_je": 0.18717948717948718,
        "plan_db": 3650.0,
        "je_stueck": {
          "fertigungsmaterial": 0.05128205128205128,
          "mgk": 0.010256410256410256,
          "materialkosten": 0.06153846153846154,
          "fertigungslohn": 0.06153846153846154,
          "fgk": 0.03076923076923077,
          "fertigungskosten": 0.09230769230769231,
          "herstellkosten": 0.15384615384615385,
          "vwgk": 0.03076923076923077,
          "vtgk": 0.015384615384615385,
          "selbstkosten": 0.2
        },
        "plan_bvp": 0.33,
        "plan_ust": 585.0,
        "plan_ust_je": 0.03,
        "plan_erloes_brutto": 6435.0
      },
      "plan_bruttoverkaufspreis": 0.33
    },
    {
      "id": "schwarzbrot",
      "name": "Schwarzbrot",
      "menge": 1000,
      "einheit": "Laib",
      "fertigungsmaterial": 800.0,
      "fertigungslohn": 960.0,
      "material_detail": {
        "weizenmehl_kg": 400,
        "weizenmehl_euro": 301.0,
        "roggenmehl_kg": 500,
        "roggenmehl_euro": 450.0,
        "uebrige_euro": 49.0
      },
      "plan_nettoverkaufspreis": 3.9,
      "kalkulation": {
        "fertigungsmaterial": 800.0,
        "mgk": 160.0,
        "materialkosten": 960.0,
        "fertigungslohn": 960.0,
        "fgk": 480.0,
        "fertigungskosten": 1440.0,
        "herstellkosten": 2400.0,
        "vwgk": 480.0,
        "vtgk": 240.0,
        "selbstkosten": 3120.0,
        "selbstkosten_je_stueck": 3.12,
        "plan_gewinn_je": 0.78,
        "plan_erloes": 3900.0,
        "plan_gewinn": 780.0,
        "plan_db_je": 2.14,
        "plan_db": 2140.0,
        "plan_bvp": 4.29,
        "plan_ust": 390.0,
        "plan_ust_je": 0.39,
        "plan_erloes_brutto": 4290.0
      },
      "plan_bruttoverkaufspreis": 4.29
    },
    {
      "id": "sachertorte",
      "name": "Sachertorte",
      "menge": 200,
      "einheit": "Stück",
      "fertigungsmaterial": 2200.0,
      "fertigungslohn": 1440.0,
      "material_detail": {
        "weizenmehl_kg": 200,
        "weizenmehl_euro": 150.0,
        "butter_kg": 200,
        "butter_euro": 1200.0,
        "uebrige_euro": 850.0
      },
      "plan_nettoverkaufspreis": 39.0,
      "kalkulation": {
        "fertigungsmaterial": 2200.0,
        "mgk": 440.0,
        "materialkosten": 2640.0,
        "fertigungslohn": 1440.0,
        "fgk": 720.0,
        "fertigungskosten": 2160.0,
        "herstellkosten": 4800.0,
        "vwgk": 960.0,
        "vtgk": 480.0,
        "selbstkosten": 6240.0,
        "selbstkosten_je_stueck": 31.2,
        "plan_gewinn_je": 7.8,
        "plan_erloes": 7800.0,
        "plan_gewinn": 1560.0,
        "plan_db_je": 20.8,
        "plan_db": 4160.0,
        "plan_bvp": 42.9,
        "plan_ust": 780.0,
        "plan_ust_je": 3.9,
        "plan_erloes_brutto": 8580.0
      },
      "plan_bruttoverkaufspreis": 42.9
    }
  ],
  "zuschlagssaetze": {
    "mgk_prozent": 20,
    "fgk_prozent": 50,
    "vwgk_prozent": 20,
    "vtgk_prozent": 10,
    "rechnung": {
      "mgk": "800 / 4 000 FM = 20 %",
      "fgk": "1 800 / 3 600 FL = 50 %",
      "vwgk": "2 040 / 10 200 HK = 20 %",
      "vtgk": "1 020 / 10 200 HK = 10 %"
    }
  },
  "kostenartenrechnung": {
    "bueb": [
      {
        "konto": "5010",
        "bezeichnung": "Fertigungsmaterial (Verbrauch zum Einstandspreis)",
        "aufwand": 4000.0,
        "abgrenzung_minus": 0.0,
        "abgrenzung_plus": 0.0,
        "kosten": 4000.0,
        "art": "einzel",
        "kostenart_id": "fertigungsmaterial"
      },
      {
        "konto": "5030",
        "bezeichnung": "Hilfsstoffe (Verpackung, Backpapier, Reiniger)",
        "aufwand": 360.0,
        "abgrenzung_minus": 0.0,
        "abgrenzung_plus": 0.0,
        "kosten": 360.0,
        "art": "gemein",
        "kostenart_id": "hilfsstoffe"
      },
      {
        "konto": "6200",
        "bezeichnung": "Fertigungslöhne Backstube",
        "aufwand": 3600.0,
        "abgrenzung_minus": 0.0,
        "abgrenzung_plus": 0.0,
        "kosten": 3600.0,
        "art": "einzel",
        "kostenart_id": "fertigungslohn"
      },
      {
        "konto": "6210",
        "bezeichnung": "Hilfslöhne (Lager, Reinigung, Fahrer)",
        "aufwand": 540.0,
        "abgrenzung_minus": 0.0,
        "abgrenzung_plus": 0.0,
        "kosten": 540.0,
        "art": "gemein",
        "kostenart_id": "hilfsloehne"
      },
      {
        "konto": "6400",
        "bezeichnung": "Gehälter",
        "aufwand": 1800.0,
        "abgrenzung_minus": 0.0,
        "abgrenzung_plus": 0.0,
        "kosten": 1800.0,
        "art": "gemein",
        "kostenart_id": "gehaelter"
      },
      {
        "konto": "7100",
        "bezeichnung": "Energie (Strom und Gas)",
        "aufwand": 720.0,
        "abgrenzung_minus": 0.0,
        "abgrenzung_plus": 0.0,
        "kosten": 720.0,
        "art": "gemein",
        "kostenart_id": "energie"
      },
      {
        "konto": "7400",
        "bezeichnung": "Miete",
        "aufwand": 500.0,
        "abgrenzung_minus": 0.0,
        "abgrenzung_plus": 0.0,
        "kosten": 500.0,
        "art": "gemein",
        "kostenart_id": "miete"
      },
      {
        "konto": "7010",
        "bezeichnung": "Abschreibung (AfA FiBu / kalkulatorische AfA)",
        "aufwand": 400.0,
        "abgrenzung_minus": 400.0,
        "abgrenzung_plus": 480.0,
        "kosten": 480.0,
        "art": "gemein",
        "kostenart_id": "kalk_afa"
      },
      {
        "konto": "8100",
        "bezeichnung": "Zinsen (Bankzinsen / kalkulatorische Zinsen)",
        "aufwand": 60.0,
        "abgrenzung_minus": 60.0,
        "abgrenzung_plus": 100.0,
        "kosten": 100.0,
        "art": "gemein",
        "kostenart_id": "kalk_zinsen"
      },
      {
        "konto": "—",
        "bezeichnung": "kalkulatorischer Unternehmerlohn",
        "aufwand": 0.0,
        "abgrenzung_minus": 0.0,
        "abgrenzung_plus": 800.0,
        "kosten": 800.0,
        "art": "gemein",
        "kostenart_id": "kalk_unternehmerlohn"
      },
      {
        "konto": "7650",
        "bezeichnung": "Werbung und sonstige Vertriebskosten",
        "aufwand": 160.0,
        "abgrenzung_minus": 0.0,
        "abgrenzung_plus": 0.0,
        "kosten": 160.0,
        "art": "gemein",
        "kostenart_id": "werbung"
      },
      {
        "konto": "7320",
        "bezeichnung": "Fuhrpark (Treibstoff, Service, Versicherung)",
        "aufwand": 200.0,
        "abgrenzung_minus": 0.0,
        "abgrenzung_plus": 0.0,
        "kosten": 200.0,
        "art": "gemein",
        "kostenart_id": "fuhrpark_betrieb"
      },
      {
        "konto": "7780",
        "bezeichnung": "Spende an den Musikverein (betriebsfremd)",
        "aufwand": 150.0,
        "abgrenzung_minus": 150.0,
        "abgrenzung_plus": 0.0,
        "kosten": 0.0,
        "art": "kein",
        "kostenart_id": "spende"
      }
    ],
    "kontrolle": "12 490 − 610 + 1 380 = 13 260"
  },
  "bab": {
    "verfahren_umlage": "Anbauverfahren",
    "verfahren_hinweis": "Die zwei Hilfskostenstellen belasten einander nicht. Energie und Fuhrpark werden nur auf die vier Hauptkostenstellen umgelegt.",
    "primaer": [
      {
        "kostenart_id": "hilfsstoffe",
        "bezeichnung": "Hilfsstoffe",
        "betrag": 360.0,
        "schluessel": "gegeben, in der App per Schieberegler (Summe 100 %)",
        "stellen": {
          "energie": 0,
          "fuhrpark": 0,
          "einkauf_lager": 200,
          "backstube": 80,
          "verwaltung": 20,
          "verkauf": 60
        }
      },
      {
        "kostenart_id": "hilfsloehne",
        "bezeichnung": "Hilfslöhne",
        "betrag": 540.0,
        "schluessel": "nach Stellen (Fahrer in den Fuhrpark)",
        "stellen": {
          "energie": 0,
          "fuhrpark": 100,
          "einkauf_lager": 180,
          "backstube": 160,
          "verwaltung": 40,
          "verkauf": 60
        }
      },
      {
        "kostenart_id": "gehaelter",
        "bezeichnung": "Gehälter",
        "betrag": 1800.0,
        "schluessel": "nach Stellen",
        "stellen": {
          "energie": 0,
          "fuhrpark": 0,
          "einkauf_lager": 180,
          "backstube": 500,
          "verwaltung": 960,
          "verkauf": 160
        }
      },
      {
        "kostenart_id": "energie",
        "bezeichnung": "Energie",
        "betrag": 720.0,
        "schluessel": "zuerst vollständig auf die Hilfskostenstelle Energie",
        "stellen": {
          "energie": 720,
          "fuhrpark": 0,
          "einkauf_lager": 0,
          "backstube": 0,
          "verwaltung": 0,
          "verkauf": 0
        }
      },
      {
        "kostenart_id": "miete",
        "bezeichnung": "Miete",
        "betrag": 500.0,
        "schluessel": "2 €/m² bei 250 m²: Lager 40, Backstube 120, Verwaltung 40, Verkauf 50",
        "stellen": {
          "energie": 0,
          "fuhrpark": 0,
          "einkauf_lager": 80,
          "backstube": 240,
          "verwaltung": 80,
          "verkauf": 100
        }
      },
      {
        "kostenart_id": "kalk_afa",
        "bezeichnung": "kalkulatorische Abschreibung",
        "betrag": 480.0,
        "schluessel": "nach Anlagen (Öfen, Auto, Theke, Regale)",
        "stellen": {
          "energie": 0,
          "fuhrpark": 80,
          "einkauf_lager": 40,
          "backstube": 280,
          "verwaltung": 40,
          "verkauf": 40
        }
      },
      {
        "kostenart_id": "kalk_zinsen",
        "bezeichnung": "kalkulatorische Zinsen",
        "betrag": 100.0,
        "schluessel": "nach Anlagen",
        "stellen": {
          "energie": 0,
          "fuhrpark": 20,
          "einkauf_lager": 8,
          "backstube": 36,
          "verwaltung": 28,
          "verkauf": 8
        }
      },
      {
        "kostenart_id": "kalk_unternehmerlohn",
        "bezeichnung": "kalkulatorischer Unternehmerlohn",
        "betrag": 800.0,
        "schluessel": "vollständig Verwaltung (Inhaberin leitet den Betrieb)",
        "stellen": {
          "energie": 0,
          "fuhrpark": 0,
          "einkauf_lager": 0,
          "backstube": 0,
          "verwaltung": 800,
          "verkauf": 0
        }
      },
      {
        "kostenart_id": "werbung",
        "bezeichnung": "Werbung",
        "betrag": 160.0,
        "schluessel": "vollständig Verkauf",
        "stellen": {
          "energie": 0,
          "fuhrpark": 0,
          "einkauf_lager": 0,
          "backstube": 0,
          "verwaltung": 0,
          "verkauf": 160
        }
      },
      {
        "kostenart_id": "fuhrpark_betrieb",
        "bezeichnung": "Fuhrpark (Betrieb)",
        "betrag": 200.0,
        "schluessel": "zuerst vollständig auf die Hilfskostenstelle Fuhrpark",
        "stellen": {
          "energie": 0,
          "fuhrpark": 200,
          "einkauf_lager": 0,
          "backstube": 0,
          "verwaltung": 0,
          "verkauf": 0
        }
      }
    ],
    "primaer_summe": {
      "energie": 720,
      "fuhrpark": 400,
      "einkauf_lager": 688,
      "backstube": 1296,
      "verwaltung": 1968,
      "verkauf": 588,
      "gesamt": 5660
    },
    "umlagen": [
      {
        "von": "energie",
        "betrag": 720.0,
        "schluessel": "kWh, in v1 als Prozent: Lager 10 %, Backstube 70 %, Verwaltung 10 %, Verkauf 10 %",
        "auf": {
          "einkauf_lager": 72,
          "backstube": 504,
          "verwaltung": 72,
          "verkauf": 72
        }
      },
      {
        "von": "fuhrpark",
        "betrag": 400.0,
        "schluessel": "Kilometer der Auslieferung: Lager 10 %, Backstube 0 %, Verwaltung 0 %, Verkauf 90 %",
        "auf": {
          "einkauf_lager": 40,
          "backstube": 0,
          "verwaltung": 0,
          "verkauf": 360
        }
      }
    ],
    "nach_umlage": {
      "energie": 0,
      "fuhrpark": 0,
      "einkauf_lager": 800,
      "backstube": 1800,
      "verwaltung": 2040,
      "verkauf": 1020,
      "gesamt": 5660
    }
  },
  "deckungsbeitrag_v1": {
    "regel": "In v1 gelten alle Gemeinkosten als fix. Deckungsbeitrag = Nettoverkaufspreis − Fertigungsmaterial − Fertigungslohn (je Stück bzw. gesamt). Variable Gemeinkosten kommen später als Zusatzstation.",
    "variable_kosten": "FM + FL = 7 600,00",
    "fixe_kosten": "Gemeinkosten 5 660,00"
  },
  "summen": {
    "fertigungsmaterial": 4000.0,
    "fertigungslohn": 3600.0,
    "gemeinkosten": 5660.0,
    "mgk": 800.0,
    "fgk": 1800.0,
    "herstellkosten": 10200.0,
    "vwgk": 2040.0,
    "vtgk": 1020.0,
    "selbstkosten": 13260.0,
    "plan_erloes": 17550.0,
    "plan_deckungsbeitrag": 9950.0,
    "plan_betriebsergebnis": 4290.0,
    "bueb_aufwand": 12490.0,
    "bueb_minus": 610.0,
    "bueb_plus": 1380.0,
    "ust_prozent": 10,
    "plan_ust": 1755.0,
    "plan_erloes_brutto": 19305.0
  },
  "ui_texte": {
    "anrede": "du",
    "start": "Du übernimmst im November die Kostenrechnung der Bäckerei Sonnberg. Vom Mehl auf der Rechnung bis zum Gewinn oder Verlust am Monatsende bleibt jeder Euro sichtbar und behält seine Farbe.",
    "bezug": "Zwei Lieferungen rechnest du ganz durch: Weizenmehl und Butter. Bei Roggenmehl und den übrigen Rohstoffen steht der Einstandspreis schon auf dem Beleg. Am Ende steht der Einstandspreis, und das Fertigungsmaterial bleibt 4 000 Euro.",
    "arten": "Welche Beträge sind Kosten? Ordne die Zeilen zu. Spenden gehören nicht in die Kostenrechnung. Der Unternehmerlohn schon, auch wenn er in der Buchhaltung nicht steht.",
    "stellen": "Wo entstehen die Kosten? Schieb die Anteile so, dass sie zusammen 100 Prozent ergeben. Die Hilfsstellen Energie und Fuhrpark verteilst du danach auf Lager, Backstube, Verwaltung und Verkauf.",
    "traeger": "Jedes Gebäck trägt seine Kosten. Rechne die Zuschläge bis zu den Selbstkosten. Tippe dann einen Nettoverkaufspreis ein: Grün heißt Gewinn, rot heißt Verlust. 10 % USt kommen oben drauf und ergeben den Bruttoverkaufspreis.",
    "guv": "Am Monatsende siehst du Erlös, Selbstkosten und das Betriebsergebnis (alles netto). Der Preis, den die Kundin zahlt, ist der Bruttopreis mit 10 % USt."
  }
};
