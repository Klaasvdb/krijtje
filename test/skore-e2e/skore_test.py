"""Vakcommentaar in Skore: vanzelf bewaren, en niet overschrijven wat intussen veranderde.

    python test/skore-e2e/skore_test.py [--zichtbaar]

Tegen de nepserver (test/skore-e2e/nepserver.py), met verzonnen leerlingen.
Wat je typt, wordt na een korte pauze of bij het verlaten van het vak vanzelf
bewaard, zonder klik, en nooit twee keer tegelijk voor dezelfde rij. Een
"collega" verandert het commentaar van een leerling in de nepserver terwijl het
venster open staat: bewaren vraagt dan eerst; zeg je nee, dan blijft het
commentaar van de collega staan, jouw tekst in het vak, en wordt het niet bij
elke pauze opnieuw gevraagd. Een leeg vak wist pas na een klik op Wissen.
"""
from __future__ import annotations

import http.server
import sys
import threading
import time
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parent))
import nepserver  # noqa: E402


def main() -> None:
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), nepserver.H)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{srv.server_port}/SkoreGradebook"
    lln = list(nepserver.leerlingen())
    eerste, tweede, derde = lln[0][1], lln[1][1], lln[2][1]

    with sync_playwright() as p:
        browser = p.chromium.launch(channel="chrome", headless="--zichtbaar" not in sys.argv)
        pg = browser.new_page(viewport={"width": 1400, "height": 900})
        vragen: list[str] = []
        antwoord = {"ja": False}
        bewaringen: list[str] = []

        def dialoog(d):
            vragen.append(d.message)
            d.accept() if antwoord["ja"] else d.dismiss()
        pg.on("dialog", dialoog)
        pg.on("request", lambda r: "rpc_method=saveComment" in (r.post_data or "") and bewaringen.append(r.post_data))

        pg.goto(url)
        pg.locator(".kr-sk-knop").click()
        velden = pg.locator(".kr-sk__veld")
        meldingen = pg.locator(".kr-sk__melding")
        knoppen = pg.locator(".kr-sk__bewaar")
        veld, melding = velden.nth(0), meldingen.nth(0)
        expect(veld).to_be_visible(timeout=10000)
        expect(pg.locator(".kr-sk__alles")).to_be_hidden()
        expect(knoppen.nth(0)).to_be_hidden()

        # 1. Typen en even niets doen: vanzelf bewaard, zonder klik.
        veld.click()
        veld.press("Control+a")
        veld.press_sequentially("Mijn eerste versie.", delay=20)
        expect(melding).to_have_text("Bewaard", timeout=5000)
        assert not vragen and nepserver.BEWAARD[eerste] == "Mijn eerste versie."
        assert len(bewaringen) == 1, len(bewaringen)
        print("ok  typen: na een pauze vanzelf bewaard, één keer")

        # 2. Al bewaard commentaar aanpassen: meteen in het vak; het vak verlaten bewaart.
        veld3 = velden.nth(2)
        expect(veld3).to_have_value(nepserver.COMMENTAAR[2])
        expect(veld3).to_be_editable()
        pg.locator("td.kr-sk__comm").nth(2).click(position={"x": 3, "y": 1})  # naast het vak: cursor achteraan
        pg.keyboard.type(" Goed bezig!")
        velden.nth(3).click()  # vak verlaten
        expect(meldingen.nth(2)).to_have_text("Bewaard", timeout=1200)
        assert nepserver.BEWAARD[derde] == nepserver.COMMENTAAR[2] + " Goed bezig!", nepserver.BEWAARD.get(derde)
        print("ok  bewaard commentaar aanpassen: in het vak, bewaard bij het verlaten")

        # 3. Geen dubbele bewaringen: veel typen, verlaten en Ctrl+Enter vlak na elkaar.
        n = len(bewaringen)
        veld2 = velden.nth(1)
        veld2.click()
        veld2.press_sequentially("Snel getypt", delay=5)
        veld2.press("Control+Enter")
        velden.nth(3).click()
        expect(meldingen.nth(1)).to_have_text("Bewaard", timeout=5000)
        time.sleep(2.5)  # een pauze die nog zou lopen, mag niets meer doen
        assert nepserver.BEWAARD[tweede] == "Snel getypt"
        assert len(bewaringen) - n == 1, len(bewaringen) - n
        print("ok  nooit twee bewaringen voor hetzelfde")

        # 4. Een collega past het aan; jij typt: eerst de vraag. Nee: niets overschreven,
        #    en niet bij elke pauze opnieuw gevraagd.
        nepserver.BEWAARD[eerste] = "Tekst van een collega."
        veld.fill("Mijn tweede versie.")
        expect(melding).to_contain_text("Niet bewaard: intussen veranderd", timeout=5000)
        assert len(vragen) == 1 and "Tekst van een collega." in vragen[0], vragen
        assert nepserver.BEWAARD[eerste] == "Tekst van een collega."
        expect(veld).to_have_value("Mijn tweede versie.")
        expect(knoppen.nth(0)).to_be_visible()
        expect(pg.locator(".kr-sk__alles")).to_be_visible()
        veld.press_sequentially(" Nog wat.", delay=10)
        veld.blur()
        time.sleep(2.5)
        expect(melding).to_contain_text("Niet bewaard: intussen veranderd")
        assert len(vragen) == 1, vragen
        assert nepserver.BEWAARD[eerste] == "Tekst van een collega."
        print("ok  intussen veranderd: één keer vragen, nee laat het staan")

        # 5. Bewaren klikken en nu ja: dan wel vervangen.
        antwoord["ja"] = True
        knoppen.nth(0).click()
        expect(melding).to_have_text("Bewaard", timeout=5000)
        assert len(vragen) == 2 and nepserver.BEWAARD[eerste] == "Mijn tweede versie. Nog wat."
        expect(pg.locator(".kr-sk__alles")).to_be_hidden()
        print("ok  klik op Bewaren: opnieuw vragen, ja vervangt")

        # 6. Leegmaken wist pas na een klik op Wissen.
        veld3.fill("")
        veld3.blur()
        expect(meldingen.nth(2)).to_contain_text("Leeg", timeout=5000)
        assert nepserver.BEWAARD[derde].endswith("Goed bezig!")
        expect(knoppen.nth(2)).to_have_text("Wissen")
        knoppen.nth(2).click()
        expect(meldingen.nth(2)).to_have_text("Gewist", timeout=5000)
        assert nepserver.BEWAARD[derde] == ""
        print("ok  leeg vak: pas gewist na een klik op Wissen")

        # 7. Voorbeelden beheren: filteren op tag, tag aan/uit, tekst aanpassen, nieuw.
        pg.locator(".kr-sk__beheerknop").click()
        beheer = pg.locator(".kr-sk__beheer")
        expect(beheer).to_be_visible()
        expect(pg.locator(".kr-sk__lijf")).to_be_hidden()
        kaarten = beheer.locator(".kr-sk__bhitem:not(.kr-sk__bhnieuw)")
        expect(kaarten).to_have_count(len(nepserver.ARCHIEF))
        beheer.locator(".kr-sk__bhfilter .kr-sk__tagknop", has_text="dw").click()
        expect(kaarten).to_have_count(2)  # voorbeelden 1 en 3 hebben dw
        beheer.locator(".kr-sk__bhfilter .kr-sk__tagknop", has_text="dw").click()
        kaart = beheer.locator('.kr-sk__bhitem[data-id="2"]')
        kaart.locator(".kr-sk__tagknop", has_text="sem1").click()
        expect(kaart.locator(".kr-sk__melding")).to_have_text("Bewaard", timeout=5000)
        assert nepserver.GEWIJZIGD[-1] == (2, nepserver.ARCHIEF[1][1], "goed sem1"), nepserver.GEWIJZIGD
        expect(kaart.locator(".kr-sk__tagknop--aan", has_text="sem1")).to_have_count(1)
        n = len(nepserver.GEWIJZIGD)
        tekst = kaart.locator("textarea")
        tekst.click()
        tekst.press("End")
        tekst.press_sequentially(" Top!", delay=20)
        expect(kaart.locator(".kr-sk__melding")).to_have_text("Bewaard", timeout=5000)
        assert nepserver.GEWIJZIGD[-1][1].endswith("Top!") and nepserver.GEWIJZIGD[-1][2] == "goed sem1"
        assert len(nepserver.GEWIJZIGD) == n + 1, nepserver.GEWIJZIGD[n:]
        nieuw = beheer.locator(".kr-sk__bhnieuw")
        nieuw.locator("textarea").fill("$voornaam$ werkt mee in de les.")
        nieuw.get_by_role("button", name="t", exact=True).click()
        nieuw.get_by_role("button", name="voldoende", exact=True).click()
        nieuw.locator(".kr-sk__vbbewaar").click()
        expect(kaarten).to_have_count(len(nepserver.ARCHIEF), timeout=5000)
        assert nepserver.ARCHIEF[-1][1] == "$voornaam$ werkt mee in de les."
        assert nepserver.GEWIJZIGD[-1][2] == "t voldoende", nepserver.GEWIJZIGD[-1]
        # Verwijderen: eerst vragen; nee laat het staan, ja verwijdert; ongedaan maken zet het terug.
        weg = beheer.locator('.kr-sk__bhitem[data-id="4"]')
        weg_tekst = weg.locator("textarea").input_value()
        antwoord["ja"] = False
        weg.locator(".kr-sk__bhweg").click()
        assert any(m[0] == 4 for m in nepserver.ARCHIEF) and "verwijderen" in vragen[-1]
        antwoord["ja"] = True
        weg.locator(".kr-sk__bhweg").click()
        expect(weg).to_have_count(0, timeout=5000)
        assert not any(m[0] == 4 for m in nepserver.ARCHIEF)
        beheer.locator(".kr-sk__bhterug").click()
        expect(beheer.locator(".kr-sk__bhitem textarea").nth(1)).to_have_value(weg_tekst, timeout=5000)
        assert nepserver.ARCHIEF[-1][1:] == (weg_tekst, "krap"), nepserver.ARCHIEF[-1]
        pg.locator(".kr-sk__beheerknop").click()
        expect(pg.locator(".kr-sk__lijf")).to_be_visible()
        print("ok  voorbeelden beheren: filteren, tags, tekst, nieuw, verwijderen en terugzetten")

        # 8. Sluiten vlak na het typen: eerst bewaren, niets vragen.
        n = len(vragen)
        velden.nth(4).fill("Vlak voor het sluiten.")
        pg.locator(".kr-sk__sluit").click()
        expect(pg.locator(".kr-sk")).to_have_count(0, timeout=5000)
        assert nepserver.BEWAARD[lln[4][1]] == "Vlak voor het sluiten." and len(vragen) == n
        print("ok  sluiten bewaart wat nog wachtte")

        # 9. Een zelf gekozen rapport blijft staan in een ander boek, ook met een
        #    andere id, en na sluiten (dat herlaadt de pagina).
        pg.locator(".kr-sk-knop").click()
        status, rapport, boek = pg.locator(".kr-sk__status"), pg.locator(".kr-sk__rapport"), pg.locator(".kr-sk__boek")
        expect(status).to_contain_text("leerlingen", timeout=10000)
        expect(rapport).to_have_value("994")  # niets gekozen: het eerste open rapport
        rapport.select_option("1010")
        expect(status).to_contain_text("leerlingen", timeout=10000)
        boek.select_option("1")
        expect(rapport).to_have_value("1120", timeout=10000)
        expect(status).to_contain_text("leerlingen", timeout=10000)
        pg.locator(".kr-sk__sluit").click()
        expect(pg.locator(".kr-sk")).to_have_count(0, timeout=5000)
        pg.wait_for_load_state()
        pg.locator(".kr-sk-knop").click()
        expect(rapport).to_have_value("1120", timeout=10000)
        expect(status).to_contain_text("leerlingen", timeout=10000)
        print("ok  gekozen rapport blijft staan in een ander boek")
        browser.close()
    srv.shutdown()
    print("skore e2e: alles in orde")


if __name__ == "__main__":
    main()
