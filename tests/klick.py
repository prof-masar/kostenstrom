#!/usr/bin/env python3
"""Headless-Klicktest: Werte eingeben, prüfen, Werte bleiben, Weiter führt weiter."""
from __future__ import annotations

import os
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright, expect

BASE = os.environ.get("KOSTENSTROM_URL", "http://127.0.0.1:8765/index.html")
SHOTS = Path("/workspace/kore_baeckerei/app_screens/fix_2711")
VIDEO_DIR = SHOTS / "video_raw"
CHROME = "/usr/bin/google-chrome"


def fmt(n):
    return f"{float(n):.2f}".replace(".", ",")


def wert_von(page, attr, key):
    return page.locator(f"input[{attr}='{key}']").input_value()


def alle_ausgefuellt(page, attr):
    return page.evaluate(
        """(attr) => {
          const els = [...document.querySelectorAll(`input[${attr}]`)];
          return els.length > 0 && els.every((el) => String(el.value || "").trim() !== "");
        }""",
        attr,
    )





GLEICH_FELDER = ("rabattierter_preis", "zielpreis", "skonto", "kassapreis", "einstandspreis")


def norm(s):
    return (s or "").replace("\u202f", " ").replace("\xa0", " ").replace(" ", "")


def setze_reduced(page, an=True):
    page.evaluate("(an) => window.__kostenstrom.setReducedMotion(!!an)", an)


def fuelle_kette(page, werte, reduced=True):
    """Quellfelder eintippen, =-Felder per Tipp rechnen lassen."""
    if reduced:
        setze_reduced(page, True)
    for k, v in werte.items():
        inp = page.locator(f"input[data-feld='{k}']")
        if inp.count() == 0:
            continue
        btn = page.locator(f"button[data-gleich-btn='{k}']")
        if btn.count():
            continue
        inp.fill(fmt(v))
    for k in GLEICH_FELDER:
        btn = page.locator(f"button[data-gleich-btn='{k}']")
        if btn.count() == 0:
            continue
        btn.click()
        page.wait_for_timeout(40 if reduced else 1500)
    if reduced:
        setze_reduced(page, False)


def fuelle_bueb(page, reduced=True):
    if reduced:
        setze_reduced(page, True)
    loes = page.evaluate("() => window.__kostenstrom.loesungArten()")
    ids = page.evaluate("() => [...document.querySelectorAll('input[data-bueb]')].map((el) => el.dataset.bueb)")
    def _fmt(val):
        if val in ("", None):
            return ""
        return fmt(val)
    for kid in ids:
        unv = page.locator(f"input[data-bueb-id='{kid}'][data-bueb-spalte='unveraendert']")
        minus = page.locator(f"input[data-bueb-id='{kid}'][data-bueb-spalte='minus']")
        plus = page.locator(f"input[data-bueb-id='{kid}'][data-bueb-spalte='plus']")
        if unv.count():
            unv.fill(_fmt(loes.get("buebUnveraendert", {}).get(kid)))
        if minus.count():
            minus.fill(_fmt(loes.get("buebMinus", {}).get(kid)))
        if plus.count():
            plus.fill(_fmt(loes.get("buebPlus", {}).get(kid)))
        page.locator(f"button[data-gleich-bueb-btn='{kid}']").click()
        page.wait_for_timeout(40 if reduced else 1500)
    if reduced:
        setze_reduced(page, False)


def pruefe_gleich(page, label):
    """=-Knopf rechnet nur bei richtigen Quellen; das Feld selbst bleibt eintippbar."""
    page.evaluate("() => window.__kostenstrom.vorbereiten({ station: 'bezug', reset: true, materialId: 'weizenmehl', reducedMotion: true })")
    page.wait_for_timeout(150)
    ziel = page.locator("input[data-feld='zielpreis']")
    assert ziel.get_attribute("readonly") is None, f"{label}: Zielpreis sollte eintippbar sein"
    assert page.locator("button[data-gleich-btn='zielpreis']").count() == 1, f"{label}: =-Knopf am Zielpreis fehlt"
    # Klick ins Feld rechnet nicht
    ziel.click()
    page.wait_for_timeout(120)
    assert ziel.input_value().strip() == "", f"{label}: Feldklick hat den Zielpreis gefüllt"
    # Ohne Quellen: Hinweis, Feld bleibt leer
    page.locator("button[data-gleich-btn='zielpreis']").click()
    page.wait_for_timeout(200)
    assert ziel.input_value().strip() == "", f"{label}: Zielpreis füllte sich ohne Quellen"
    text = " ".join(page.locator(".meldung").all_inner_texts())
    assert "Zuerst" in text, f"{label}: kein Quellen-Hinweis: {text!r}"
    # Quellen bis Fakturenspesen, rabattierter Preis zuerst rechnen
    werte = page.evaluate("() => window.__kostenstrom.loesungBezug('weizenmehl')")
    for k in ("listeneinkaufspreis", "rabatt", "fakturenspesen"):
        page.locator(f"input[data-feld='{k}']").fill(fmt(werte[k]))
    page.locator("button[data-gleich-btn='rabattierter_preis']").click()
    page.wait_for_timeout(80)
    assert "1296" in norm(page.locator("input[data-feld='rabattierter_preis']").input_value()), f"{label}: rabattierter Preis nicht gerechnet"
    page.locator("button[data-gleich-btn='zielpreis']").click()
    page.wait_for_timeout(80)
    assert "1350" in norm(page.locator("input[data-feld='zielpreis']").input_value()), f"{label}: Zielpreis nicht gerechnet"
    gespeichert = page.evaluate("() => window.__kostenstrom.stand.bezug.weizenmehl.werte.zielpreis")
    assert gespeichert not in (None, ""), f"{label}: Zielpreis nicht gespeichert"
    # Skonto-Feld bleibt eintippbar, =-Knopf rechnet 2 % vom Zielpreis
    skonto = page.locator("input[data-feld='skonto']")
    assert skonto.get_attribute("readonly") is None, f"{label}: Skonto sollte eintippbar sein"
    assert page.locator("button[data-gleich-btn='skonto']").count() == 1, f"{label}: =-Knopf am Skonto fehlt"
    page.locator("button[data-gleich-btn='skonto']").click()
    page.wait_for_timeout(80)
    assert "27,00" in norm(page.locator("input[data-feld='skonto']").input_value()) or "27" in norm(page.locator("input[data-feld='skonto']").input_value()), f"{label}: Skonto nicht gerechnet: {page.locator('input[data-feld=skonto]').input_value()!r}"
    # Enter füllt den Kassapreis
    page.locator("input[data-feld='kassapreis']").focus()
    page.locator("input[data-feld='kassapreis']").press("Enter")
    page.wait_for_timeout(80)
    assert "1323" in norm(page.locator("input[data-feld='kassapreis']").input_value()), f"{label}: Kassapreis per Enter nicht gerechnet"
    # BÜB: =-Knopf füllt die Kostenspalte, Klick ins Feld nicht
    page.evaluate("() => window.__kostenstrom.vorbereiten({ station: 'arten', reset: false, phase: 'bueb', reducedMotion: true, freiAlle: true })")
    page.wait_for_timeout(150)
    first = page.locator("input[data-bueb]").first
    first.click()
    page.wait_for_timeout(80)
    assert first.input_value().strip() == "", f"{label}: BÜB-Feldklick hat schon gerechnet"
    page.locator("button[data-gleich-bueb-btn]").first.click()
    page.wait_for_timeout(80)
    assert first.input_value().strip() != "", f"{label}: BÜB-Kostenspalte blieb leer"
    print(f"  {label}: =-Knopf rechnet, Felder bleiben eintippbar")


def pruefe_sperrhinweis(page, label):
    """Gesperrte Pillen und voreiliges Weiter zeigen nur den Hinweis der aktuellen Station."""
    page.evaluate("() => window.__kostenstrom.vorbereiten({ station: 'bezug', reset: true, materialId: 'weizenmehl' })")
    page.wait_for_timeout(200)
    # Stellen-Pille in der Kopfzeile, obwohl Bezug noch offen ist
    page.locator("header .pills [data-go='stellen']").click()
    page.wait_for_timeout(150)
    assert page.locator("h2").first.inner_text().startswith("Bezug"), f"{label}: Station nach Klick auf Stellen verlassen"
    mel = page.locator(".meldung").all_inner_texts()
    text = " ".join(mel)
    assert "Noch offen" in text, f"{label}: fehlender Liefer-Hinweis nach Stellen-Pille: {text!r}"
    assert "Kostenarten" not in text, f"{label}: fremder Sperrtext nach Stellen-Pille: {text!r}"
    assert "Lehrkraft" not in text, f"{label}: Lehrkraft-Hinweis in der Bezugskette: {text!r}"
    # Fortschrittsleiste Arten
    page.locator(".station-fortschritt [data-go='arten']").click()
    page.wait_for_timeout(150)
    text = " ".join(page.locator(".meldung").all_inner_texts())
    assert "Noch offen" in text and "Kostenstellen" not in text
    # Kein gesperrter Weiter-Knopf, solange die Kette nicht stimmt
    assert page.locator("#btnBezugWeiterHint").count() == 0, f"{label}: gesperrter Weiter-Knopf ist noch da"
    assert page.locator("#btnBezugWeiter").count() == 0, f"{label}: Weiter zu den Kostenarten zu früh sichtbar"
    assert page.get_by_role("button", name="Weiter zu den Kostenarten").count() == 0
    # leere Kästen
    leer = page.evaluate("""() => [...document.querySelectorAll('.meldung, .card.seite')].filter((el) => !el.textContent.trim()).length""")
    assert leer == 0, f"{label}: {leer} leere Kästen"
    print(f"  {label}: Sperrhinweis bleibt bei der Bezugskalkulation")


def pruefe_belege(page, label):
    """Rechnung sichtbar, Betrag fliegt in das aktive Feld, USt nicht ziehbar."""
    page.evaluate("() => window.__kostenstrom.vorbereiten({ station: 'bezug', reset: true, materialId: 'weizenmehl' })")
    page.wait_for_timeout(200)
    n_rec = page.locator(".rechnung").count()
    assert n_rec >= 2, f"{label}: erwartete Lieferanten- und Speditionsrechnung, gefunden {n_rec}"
    assert page.locator("[data-zug-art='ust']").count() >= 1, f"{label}: keine USt-Marke"
    assert page.locator("[data-zug-feld='listeneinkaufspreis']").count() >= 1, f"{label}: Listeneinkaufspreis nicht markiert"
    # Standard: erstes leeres Feld ist aktiv (Listeneinkaufspreis). Antippen füllt es.
    page.locator("[data-zug-feld='listeneinkaufspreis']").first.click()
    page.wait_for_timeout(700)
    val = page.locator("input[data-feld='listeneinkaufspreis']").input_value()
    assert "440" in val.replace("\u202f", " ").replace("\xa0", " ").replace(" ", ""), f"{label}: Listenpreis nicht gesetzt: {val!r}"
    # Auch die Tastatur: Rabatt-Feld aktivieren, Enter auf der Marke
    page.locator("input[data-feld='rabatt']").click()
    page.wait_for_timeout(80)
    page.locator("[data-zug-feld='rabatt']").first.focus()
    page.locator("[data-zug-feld='rabatt']").first.press("Enter")
    page.wait_for_timeout(700)
    rab = page.locator("input[data-feld='rabatt']").input_value()
    assert "144" in rab.replace(" ", ""), f"{label}: Rabatt per Tastatur nicht gesetzt: {rab!r}"
    # USt darf das aktive Feld nicht füllen
    page.locator("input[data-feld='zielpreis']").click()
    page.wait_for_timeout(80)
    page.locator("[data-zug-art='ust']").first.click()
    page.wait_for_timeout(650)
    ziel = page.locator("input[data-feld='zielpreis']").input_value().strip()
    assert ziel == "", f"{label}: USt landete im Zielpreis: {ziel!r}"
    assert page.locator(".zug-hinweis").count() > 0, f"{label}: kein Hinweis nach USt"
    hint = page.locator(".zug-hinweis").inner_text()
    assert "nicht" in hint.lower() and ("ust" in hint.lower() or "umsatzsteuer" in hint.lower()), f"{label}: Hinweis unpassend: {hint}"
    print(f"  {label}: Belege ok, USt nicht ziehbar, Beträge fliegen ins aktive Feld")


def pruefe_bezug_kurz(page, label):
    """Zwei volle Ketten, zwei fertige Einstandspreise, vier verschiedene Rechnungsstile."""
    # Butter: Mengenrabatt, frei Haus, keine Spedition
    page.evaluate("() => window.__kostenstrom.vorbereiten({ station: 'bezug', reset: true, materialId: 'butter' })")
    page.wait_for_timeout(200)
    rec = page.locator(".rechnung")
    assert rec.count() == 1, f"{label}: Butter soll nur eine Rechnung haben, gefunden {rec.count()}"
    assert rec.first.get_attribute("data-stil") == "sennerei", f"{label}: Butter-Stil falsch"
    txt = rec.inner_text()
    assert "frei Haus" in txt, f"{label}: frei Haus fehlt auf der Butter-Rechnung"
    assert "Mengenrabatt" in txt, f"{label}: Mengenrabatt fehlt"
    assert "Skonto" not in txt, f"{label}: Butter sollte kein Skonto zeigen"
    felder = page.evaluate("() => [...document.querySelectorAll('input[data-feld]')].map((el) => el.dataset.feld)")
    assert felder == ["listeneinkaufspreis", "rabatt", "einstandspreis"], f"{label}: Butter-Kette falsch: {felder}"
    assert page.locator("button[data-gleich-btn='einstandspreis']").count() == 1, f"{label}: =-Knopf am Butter-Einstand fehlt"
    assert page.locator("input[data-feld='fakturenspesen']").count() == 0
    assert page.locator("input[data-feld='rabattierter_preis']").count() == 0
    werte = page.evaluate("() => window.__kostenstrom.loesungBezug('butter')")
    page.locator("input[data-feld='listeneinkaufspreis']").fill(fmt(werte["listeneinkaufspreis"]))
    page.locator("input[data-feld='rabatt']").fill(fmt(werte["rabatt"]))
    setze_reduced(page, True)
    page.locator("button[data-gleich-btn='einstandspreis']").click()
    page.wait_for_timeout(80)
    setze_reduced(page, False)
    assert "1200" in norm(page.locator("input[data-feld='einstandspreis']").input_value()), f"{label}: Butter-Einstand nicht gerechnet"
    # Roggenmehl: volle Kette mit 3 % Skonto und =-Knopf, Einstand nicht vorgegeben
    page.evaluate("() => window.__kostenstrom.vorbereiten({ station: 'bezug', reset: false, materialId: 'roggenmehl' })")
    page.wait_for_timeout(150)
    felder = page.evaluate("() => [...document.querySelectorAll('input[data-feld]')].map((el) => el.dataset.feld)")
    assert felder == [
        "listeneinkaufspreis", "rabatt", "zielpreis", "skonto", "kassapreis",
        "eigene_bezugsspesen", "einstandspreis",
    ], f"{label}: Roggenmehl-Kette falsch: {felder}"
    assert page.locator("[data-zug-feld='einstandspreis']").count() == 0, f"{label}: Einstand darf nicht gold auf dem Beleg stehen"
    assert page.locator("button[data-gleich-btn='skonto']").count() == 1, f"{label}: =-Knopf am Roggen-Skonto fehlt"
    assert page.locator(".rechnung").first.get_attribute("data-stil") == "korn"
    assert page.locator(".rechnung").count() >= 2, f"{label}: Speditionsrechnung fehlt bei Roggenmehl"
    roggen = page.locator(".rechnung").first.inner_text()
    assert "3" in roggen and "Skonto" in roggen, f"{label}: 3 % Skonto fehlt auf der Rechnung: {roggen!r}"
    assert "USt" in roggen, f"{label}: Roggenmehl-Rechnung ohne USt"
    assert page.locator("#btnBezugWeiterHint").count() == 0
    werte_r = page.evaluate("() => window.__kostenstrom.loesungBezug('roggenmehl')")
    fuelle_kette(page, werte_r, reduced=True)
    assert "12,00" in norm(page.locator("input[data-feld='skonto']").input_value()), f"{label}: Roggen-Skonto nicht gerechnet"
    assert "450,00" in norm(page.locator("input[data-feld='einstandspreis']").input_value()) or "450" in norm(page.locator("input[data-feld='einstandspreis']").input_value()), f"{label}: Roggen-Einstand nicht gerechnet"
    # Übrige: Sammelübersicht nur mit Einstand, ohne USt/Rabatt/Skonto
    page.evaluate("() => window.__kostenstrom.vorbereiten({ station: 'bezug', materialId: 'uebrige_rohstoffe' })")
    page.wait_for_timeout(150)
    txt = page.locator(".rechnung").inner_text()
    assert "sammelübersicht" in txt.lower(), f"{label}: Sammelübersicht-Titel fehlt: {txt!r}"
    assert "997,00" in txt.replace(" ", " ").replace(" ", " "), f"{label}: 997,00 fehlt: {txt!r}"
    assert "Skonto" not in txt, f"{label}: Skonto auf der Sammelübersicht"
    assert "USt 10" not in txt and "USt 20" not in txt and "Umsatzsteuer" not in txt, f"{label}: USt-Zeile auf der Sammelübersicht"
    assert "Rabatt" not in txt, f"{label}: Rabatt auf der Sammelübersicht"
    assert page.locator("[data-zug-feld='einstandspreis']").count() >= 1
    assert page.locator(".rechnung").first.get_attribute("data-stil") == "atelier"
    # Vier verschiedene Stile
    stile = []
    for mid in ("weizenmehl", "roggenmehl", "butter", "uebrige_rohstoffe"):
        page.evaluate("(id) => window.__kostenstrom.vorbereiten({ station: 'bezug', materialId: id })", mid)
        page.wait_for_timeout(80)
        stile.append(page.locator(".rechnung").first.get_attribute("data-stil"))
    assert len(set(stile)) == 4, f"{label}: Rechnungsstile nicht eindeutig: {stile}"
    print(f"  {label}: Roggen-Kette, Kurzbezug übrige und eigene Rechnungsstile ok")


def durchlauf(page, label, shots=False):
    page.evaluate("() => window.__kostenstrom.vorbereiten({ station: 'bezug', reset: true })")
    page.wait_for_timeout(200)

    materialien = page.evaluate("() => window.__kostenstrom.FALL.materialien.map((m) => m.id)")
    for mid in materialien:
        werte = page.evaluate("(id) => window.__kostenstrom.loesungBezug(id)", mid)
        aktuell = page.locator("[data-mat].on").get_attribute("data-mat")
        if aktuell != mid:
            page.locator(f"[data-mat='{mid}']").click()
            page.wait_for_timeout(80)
        fuelle_kette(page, werte, reduced=True)
        page.locator("#btnPruefeBezug").click()
        page.wait_for_timeout(1300 if shots and mid == "weizenmehl" else 400)
        # Darf nicht auf die nächste, leere Lieferung springen
        nach = page.locator("[data-mat].on").get_attribute("data-mat")
        assert nach == mid, f"{label} Bezug sprang von {mid} auf {nach}"
        assert alle_ausgefuellt(page, "data-feld"), f"{label} Bezug {mid}: Felder leer nach Prüfen"
        for k, v in werte.items():
            val = wert_von(page, "data-feld", k)
            assert val.strip() != "", f"{label} {mid}.{k} leer"
        assert page.locator("input[data-feld='einstandspreis']").get_attribute("class") or ""
        ok_cls = page.locator("input[data-feld='einstandspreis']").evaluate("el => el.className")
        assert "ok" in ok_cls, f"{label} {mid} Einstand nicht grün: {ok_cls}"
        assert page.get_by_text("Stimmt").count() > 0, f"{label} {mid}: kein Stimmt"
        if mid == "weizenmehl":
            txt = " ".join(page.locator(".meldung.ok").all_inner_texts())
            flat = txt.replace(" ", " ").replace(" ", " ")
            assert "1 353,00 € ÷ 1 800 kg = 0,7517 €" in flat, f"{label}: Rechenweg je kg fehlt oder falsch: {txt!r}"
        if mid == "roggenmehl":
            txt = " ".join(page.locator(".meldung.ok").all_inner_texts())
            flat = txt.replace(" ", " ").replace(" ", " ")
            assert "450,00 € ÷ 500 kg = 0,90 €" in flat, f"{label}: Rechenweg Roggenmehl fehlt: {txt!r}"
        if shots and mid == "weizenmehl":
            page.screenshot(path=str(SHOTS / "bezug_weizenmehl_1280.png"), full_page=False)
        # Weiter: nächste Lieferung oder nächste Station
        if mid != materialien[-1]:
            page.locator("#btnBezugWeiterMaterial").click()
            page.wait_for_timeout(120)
            jetzt = page.locator("[data-mat].on").get_attribute("data-mat")
            assert jetzt != mid, f"{label} Weiter blieb auf {mid}"
        else:
            page.locator("#btnBezugWeiter").click()
            page.wait_for_timeout(200)
            assert page.get_by_role("heading", name="Kostenartenrechnung").count() or page.locator("h2").inner_text().startswith("Kostenarten")

    # --- Arten: BÜB ausfüllen und prüfen, ohne eigenen Zuordnungsschritt ---
    assert page.locator("[data-arten-phase='zuordnung']").count() == 0, f"{label}: Zuordnungsschritt ist noch da"
    assert page.locator("#btnPruefeArten").inner_text().strip() == "BÜB prüfen", f"{label}: Prüfknopf heißt nicht BÜB prüfen"
    sum_leer = " ".join(page.locator("tr.bueb-summe").all_inner_texts())
    flat_leer = sum_leer.replace("\u202f", " ").replace("\xa0", " ")
    assert "13 260" not in flat_leer and "13260" not in flat_leer.replace(" ", ""), f"{label}: Summenzeile zeigt schon die Soll-Kosten: {sum_leer!r}"
    assert "1 380" not in flat_leer and "1380" not in flat_leer.replace(" ", ""), f"{label}: Summenzeile zeigt schon die Soll-Abgrenzung: {sum_leer!r}"
    if "1280" in label:
        spende = page.locator(".bueb-daten[data-bueb-zeile='spende']")
        fuhr = page.locator(".bueb-daten[data-bueb-zeile='fuhrpark_betrieb']")
        karte = page.locator(".arten-bueb-layout .card.kette")
        assert spende.count() and fuhr.count(), f"{label}: Fuhrpark oder Spende fehlt"
        sbox, fbox, cbox = spende.bounding_box(), fuhr.bounding_box(), karte.bounding_box()
        assert cbox and sbox and fbox, f"{label}: Karte oder Endzeilen nicht messbar"
        unten = cbox["y"] + cbox["height"]
        assert sbox["y"] + sbox["height"] <= unten + 2, f"{label}: Spende liegt unter dem Kartenrand"
        assert fbox["y"] + fbox["height"] <= unten + 2, f"{label}: Fuhrpark liegt unter dem Kartenrand"
        assert sbox["y"] + sbox["height"] <= 800 + 1, f"{label}: Spende ist unterhalb von 1280×800"
        overflow = karte.evaluate("el => getComputedStyle(el).overflow + ' ' + getComputedStyle(el.querySelector('.bueb-tbl-wrap')||el).overflowY")
        assert "auto" not in overflow and "scroll" not in overflow, f"{label}: Karte scrollt noch ({overflow})"
        n = page.locator("[data-pruefe-zeile]").count()
        assert n >= 13, f"{label}: zu wenige Prüfen-Knöpfe ({n})"
        for i in range(n):
            box = page.locator("[data-pruefe-zeile]").nth(i).bounding_box()
            assert box and cbox, f"{label}: Prüfen-Knopf {i} nicht messbar"
            assert box["x"] + box["width"] <= cbox["x"] + cbox["width"] + 1, f"{label}: Prüfen-Knopf {i} ragt über den rechten Kartenrand"
            assert box["x"] >= cbox["x"] - 1, f"{label}: Prüfen-Knopf {i} liegt links außerhalb der Karte"
            assert box["y"] + box["height"] <= cbox["y"] + cbox["height"] + 2, f"{label}: Prüfen-Knopf {i} ragt unter den Kartenrand"
        tbl = page.locator(".arten-bueb-layout .bueb-tbl")
        tbox = tbl.bounding_box()
        assert tbox and tbox["x"] + tbox["width"] <= cbox["x"] + cbox["width"] + 1, f"{label}: Tabelle ist breiter als die Karte"
        unv = page.locator(".bueb-tbl thead th.col-unv").bounding_box()
        minus = page.locator(".bueb-tbl thead th.col-pm").first.bounding_box()
        assert unv and minus, f"{label}: Spaltenüberschriften unverändert/− nicht messbar"
        assert unv["x"] + unv["width"] <= minus["x"] + 1, f"{label}: Überschrift unverändert überlappt mit −"
    # Beleg zur Zeile ist anklickbar und hebt den Beleg hervor
    btn_miete = page.locator("[data-zeige-beleg='beleg-miete']").first
    assert btn_miete.count(), f"{label}: Beleg-Knopf an der Zeile fehlt"
    btn_miete.click()
    page.wait_for_timeout(80)
    assert page.locator(".bueb-daten[data-bueb-zeile='miete'].zeile-quelle").count(), f"{label}: Miete-Zeile nach Belegklick nicht hervorgehoben"
    if "390" in label:
        miete = page.locator(".bueb-daten[data-bueb-zeile='miete']")
        assert miete.locator(".zeile-beleg-fach.offen .beleg-stapel").count(), f"{label}: Beleg klappt nicht in der Miete-Karte auf"
        assert page.locator("tr.bueb-beleg-zeile, details.zeile-beleg").count() == 0, f"{label}: loser Beleg-Knopf schwebt noch zwischen den Zeilenkarten"
        assert page.get_by_text("Beleg zur Zeile:").count() == 0, f"{label}: Text „Beleg zur Zeile“ steht noch außerhalb der Karte"
        mbox = miete.bounding_box()
        bbox = miete.locator(".zeile-beleg-fach.offen").bounding_box()
        assert mbox and bbox, f"{label}: geöffneter Beleg nicht messbar"
        assert bbox["y"] >= mbox["y"] - 1 and bbox["y"] + bbox["height"] <= mbox["y"] + mbox["height"] + 2, f"{label}: Beleg liegt nicht in der Miete-Karte"
        pos = miete.locator(".zeile-beleg-fach.offen .rg-pos tbody tr").first
        assert pos.count(), f"{label}: Positionstabelle im Miete-Beleg fehlt"
        zellen = [pos.locator("td").nth(i).bounding_box() for i in range(pos.locator("td").count())]
        assert len(zellen) >= 3 and all(zellen), f"{label}: Positionszellen nicht messbar"
        assert zellen[0]["width"] >= 200, f"{label}: Positionsbezeichnung ist zu schmal ({zellen[0]['width']:.0f}px)"
        betraege = zellen[1:]
        for i, z in enumerate(betraege[1:], start=1):
            assert z["x"] >= betraege[i - 1]["x"] + betraege[i - 1]["width"] - 1, f"{label}: Betragsspalte {i} steht nicht in einer Zeile rechts daneben"
            assert abs(z["y"] - betraege[0]["y"]) <= 8, f"{label}: Betragsspalte {i} liegt nicht auf einer Linie mit den anderen Beträgen"
        for i in range(miete.locator(".zeile-beleg-fach.offen .rg-sum tr").count()):
            tr = miete.locator(".zeile-beleg-fach.offen .rg-sum tr").nth(i)
            assert tr.locator("td").count() >= 2, f"{label}: Summenzeile {i} hat keine zwei Spalten"
            lb, rb = tr.locator("td").nth(0).bounding_box(), tr.locator("td").nth(1).bounding_box()
            assert lb and rb, f"{label}: Summenzeile {i} nicht messbar"
            assert rb["x"] >= lb["x"] + lb["width"] - 1, f"{label}: Summe {i} steht nicht rechtsbündig neben der Bezeichnung"
        leiste = page.locator("main.inhalt > .actions")
        fbox = leiste.bounding_box()
        bbox = miete.locator(".zeile-beleg-fach.offen").bounding_box()
        assert fbox and bbox, f"{label}: Aktionsleiste oder Beleg nicht messbar"
        if bbox["y"] + bbox["height"] > fbox["y"] + 2:
            page.evaluate("""() => {
              const fach = document.querySelector(".zeile-beleg-fach.offen");
              const leiste = document.querySelector("main.inhalt > .actions");
              if (!fach || !leiste) return;
              const dy = fach.getBoundingClientRect().bottom - leiste.getBoundingClientRect().top;
              if (dy > 0) window.scrollBy({ top: dy, left: 0, behavior: "instant" });
            }""")
            bbox = miete.locator(".zeile-beleg-fach.offen").bounding_box()
            fbox = leiste.bounding_box()
        assert bbox["y"] + bbox["height"] <= fbox["y"] + 2, f"{label}: Beleg ragt unter die Aktionsleiste"
        reserve = page.evaluate("""() => {
          const layout = document.querySelector(".arten-bueb-layout");
          const leiste = document.querySelector("main.inhalt > .actions");
          return { pad: parseFloat(getComputedStyle(layout).paddingBottom), h: leiste.getBoundingClientRect().height };
        }""")
        assert reserve["pad"] + 0.5 >= reserve["h"], f"{label}: padding-bottom ({reserve['pad']}) ist kleiner als die Leiste ({reserve['h']})"
    fuelle_bueb(page, reduced=True)
    # Zeile prüfen gibt Rückmeldung, ohne den ganzen Bogen zu verlangen
    page.locator("[data-pruefe-zeile='miete']").click()
    page.wait_for_timeout(80)
    assert "ok" in (page.locator("input[data-bueb='miete']").evaluate("el => el.className")), f"{label}: Zeile prüfen markiert Miete nicht"
    miete_zeile = page.locator(".bueb-daten[data-bueb-zeile='miete']")
    assert miete_zeile.locator(".haken").count() == 0, f"{label}: nach dem Prüfen steht noch ein zweiter Haken neben dem Prüfen-Knopf"
    assert "ok" in (miete_zeile.locator("[data-pruefe-zeile]").evaluate("el => el.className")), f"{label}: Prüfen-Knopf wird nach richtigem Prüfen nicht grün"
    page.locator("#btnPruefeArten").click()
    page.wait_for_timeout(1300 if shots else 400)
    sum_fertig = " ".join(page.locator("tr.bueb-summe").all_inner_texts()).replace("\u202f", " ").replace("\xa0", " ")
    assert "13 260" in sum_fertig or "13260" in sum_fertig.replace(" ", ""), f"{label}: nach dem Prüfen fehlt die Kostensumme: {sum_fertig!r}"
    assert alle_ausgefuellt(page, "data-bueb"), f"{label} BÜB-Felder leer nach Prüfen"
    assert "ok" in (page.locator("input[data-bueb='fertigungsmaterial']").evaluate("el => el.className"))
    if shots:
        page.screenshot(path=str(SHOTS / "arten_bueb_1280.png"), full_page=False)
    page.locator("button.btn[data-go='stellen']").click()
    page.wait_for_timeout(200)

    # --- Stellen ---
    if page.locator("[data-phase='primaer']").count():
        page.locator("[data-phase='primaer']").click()
        page.wait_for_timeout(80)
    n_primaer = page.evaluate("() => window.__kostenstrom.FALL.bab.primaer.length")
    for _ in range(n_primaer):
        page.locator("#btnVorschlag").click()
        page.wait_for_timeout(50)
        page.locator("#btnZeileOk").click()
        page.wait_for_timeout(80)
    if page.locator("[data-phase='umlage']").count():
        page.locator("[data-phase='umlage']").click()
        page.wait_for_timeout(80)
    n_umlage = page.evaluate("() => window.__kostenstrom.FALL.bab.umlagen.length")
    for _ in range(n_umlage):
        page.locator("#btnUmlageVorschlag").click()
        page.wait_for_timeout(50)
        page.locator("#btnUmlageOk").click()
        page.wait_for_timeout(80)
    if page.locator("[data-phase='saetze']").count():
        page.locator("[data-phase='saetze']").click()
        page.wait_for_timeout(80)
    for k, v in {"mgk": 20, "fgk": 50, "vwgk": 20, "vtgk": 10}.items():
        page.locator(f"input[data-satz='{k}']").fill(str(v).replace(".", ","))
    page.locator("#btnPruefeStellen").click()
    page.wait_for_timeout(1300 if shots else 400)
    assert alle_ausgefuellt(page, "data-satz"), f"{label} Zuschlagssätze leer nach Prüfen"
    assert wert_von(page, "data-satz", "mgk").strip() != ""
    if shots:
        page.screenshot(path=str(SHOTS / "stellen_saetze_1280.png"), full_page=False)
    page.locator("button.btn[data-go='traeger']").click()
    page.wait_for_timeout(200)

    # --- Träger ---
    preise = page.evaluate("() => window.__kostenstrom.loesungPreise()")
    for pid, v in preise.items():
        page.locator(f"input[data-nvp='{pid}']").fill(fmt(v))
        page.wait_for_timeout(60)
    for pid, v in preise.items():
        assert wert_von(page, "data-nvp", pid).strip() != "", f"{label} Preis {pid} leer"
    if shots:
        page.screenshot(path=str(SHOTS / "traeger_preise_1280.png"), full_page=False)
    # Zum Betriebsergebnis
    btn = page.locator("#btnZumEnde")
    if btn.count():
        btn.click()
    else:
        page.get_by_role("button", name="Zum Betriebsergebnis").click()
    page.wait_for_timeout(200)
    h2 = page.locator("h2").first.inner_text()
    assert "gerechnet" in h2.lower() or "betriebsergebnis" in h2.lower() or page.get_by_text("Betriebsergebnis").count()
    if shots:
        page.screenshot(path=str(SHOTS / "ende_1280.png"), full_page=False)

    # Reload: Bezugswerte und Weiter müssen noch da sein
    page.reload(wait_until="networkidle")
    page.wait_for_timeout(200)
    page.evaluate("""() => {
      const s = window.__kostenstrom.stand;
      if (s.station !== 'bezug') {
        /* bleiben auf ende; prüfe Speicher direkt */
      }
    }""")
    stand = page.evaluate("() => JSON.parse(JSON.stringify({ fertig: window.__kostenstrom.stand.stationFertig, werte: window.__kostenstrom.stand.bezug.weizenmehl.werte, einstand: window.__kostenstrom.stand.bezug.weizenmehl.werte.einstandspreis }))")
    assert stand["fertig"]["bezug"] is True, f"{label} bezug nach Reload nicht fertig: {stand}"
    assert stand["einstand"] not in (None, "", {}), f"{label} Weizenmehl-Werte nach Reload weg: {stand}"
    print(f"  {label}: OK durch alle Stationen, Reload behält Werte")


def video_animation(browser):
    VIDEO_DIR.mkdir(parents=True, exist_ok=True)
    context = browser.new_context(
        viewport={"width": 1280, "height": 800},
        device_scale_factor=1,
        record_video_dir=str(VIDEO_DIR),
        record_video_size={"width": 1280, "height": 800},
    )
    page = context.new_page()
    page.goto(BASE, wait_until="networkidle")
    page.evaluate("() => document.fonts.ready")
    page.evaluate("() => window.__kostenstrom.vorbereiten({ station: 'bezug', reset: true, materialId: 'weizenmehl' })")
    page.wait_for_timeout(300)
    werte = page.evaluate("() => window.__kostenstrom.loesungBezug('weizenmehl')")
    fuelle_kette(page, werte, reduced=True)
    page.wait_for_timeout(200)
    page.locator("#btnPruefeBezug").click()
    page.wait_for_timeout(1500)
    page.screenshot(path=str(SHOTS / "bezug_weizenmehl_nach_pruefen_1280.png"), full_page=False)
    page.close()
    context.close()
    videos = list(VIDEO_DIR.glob("*.webm"))
    return videos[0] if videos else None


def main():
    SHOTS.mkdir(parents=True, exist_ok=True)
    errors = []
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=CHROME, args=["--no-sandbox"])
        try:
            print("Video der Stimmt-Animation …")
            vid = video_animation(browser)
            print("  video:", vid)

            for label, vp, shots in (
                ("1280", {"width": 1280, "height": 800}, True),
                ("390", {"width": 390, "height": 844}, False),
            ):
                print(f"Klicktest {label} …")
                page = browser.new_page(viewport=vp, device_scale_factor=1)
                page.goto(BASE, wait_until="networkidle")
                page.evaluate("() => document.fonts.ready")
                page.wait_for_timeout(150)
                try:
                    pruefe_sperrhinweis(page, "sperr-"+label)
                    pruefe_gleich(page, "gleich-"+label)
                    pruefe_belege(page, "beleg-"+label)
                    pruefe_bezug_kurz(page, "kurz-"+label)
                    durchlauf(page, label, shots=shots)
                except Exception as e:
                    dest = SHOTS / f"FEHLER_{label}.png"
                    try:
                        page.screenshot(path=str(dest), full_page=False)
                    except Exception:
                        pass
                    errors.append(f"{label}: {e}")
                    print("FAIL", label, e)
                page.close()
        finally:
            browser.close()
    if errors:
        print("FEHLER:", *errors, sep="\n- ")
        return 1
    print("ALLE KLICKTESTS GRÜN")
    return 0


if __name__ == "__main__":
    sys.exit(main())
