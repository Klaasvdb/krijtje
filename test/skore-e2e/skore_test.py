"""Vakcommentaar in Skore: niet overschrijven wat intussen veranderde.

    python test/skore-e2e/skore_test.py [--zichtbaar]

Tegen de nepserver (test/skore-e2e/nepserver.py), met verzonnen leerlingen.
Een "collega" verandert het commentaar van een leerling in de nepserver terwijl
het venster open staat. Bewaren moet dan eerst vragen; zeg je nee, dan blijft
het commentaar van de collega staan en jouw tekst in het vak.
"""
from __future__ import annotations

import http.server
import sys
import threading
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parent))
import nepserver  # noqa: E402


def main() -> None:
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), nepserver.H)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{srv.server_port}/SkoreGradebook"
    eerste = next(pid for i, pid, k, n in nepserver.leerlingen())

    with sync_playwright() as p:
        browser = p.chromium.launch(channel="chrome", headless="--zichtbaar" not in sys.argv)
        pg = browser.new_page(viewport={"width": 1400, "height": 900})
        vragen: list[str] = []
        antwoord = {"ja": False}

        def dialoog(d):
            vragen.append(d.message)
            d.accept() if antwoord["ja"] else d.dismiss()
        pg.on("dialog", dialoog)

        pg.goto(url)
        pg.locator(".kr-sk-knop").click()
        veld = pg.locator(".kr-sk__veld").first
        expect(veld).to_be_visible(timeout=10000)

        # 1. Niemand veranderde iets: gewoon bewaren, zonder vraag.
        veld.fill("Mijn eerste versie.")
        pg.locator(".kr-sk__bewaar").first.click()
        expect(pg.locator(".kr-sk__melding").first).to_have_text("Bewaard")
        assert not vragen and nepserver.BEWAARD[eerste] == "Mijn eerste versie."
        print("ok  bewaren zonder dat iemand iets veranderde")

        # 2. Een collega past het aan; jij bewaart: eerst de vraag. Nee: niets overschreven.
        nepserver.BEWAARD[eerste] = "Tekst van een collega."
        veld.fill("Mijn tweede versie.")
        pg.locator(".kr-sk__bewaar").first.click()
        expect(pg.locator(".kr-sk__melding").first).to_contain_text("Niet bewaard: intussen veranderd")
        assert len(vragen) == 1 and "Tekst van een collega." in vragen[0], vragen
        assert nepserver.BEWAARD[eerste] == "Tekst van een collega."
        expect(veld).to_have_value("Mijn tweede versie.")
        print("ok  intussen veranderd: eerst vragen, nee laat het staan")

        # 3. Alles bewaren, en nu ja: dan wel vervangen.
        antwoord["ja"] = True
        pg.locator(".kr-sk__alles").click()
        expect(pg.locator(".kr-sk__melding").first).to_have_text("Bewaard")
        assert len(vragen) == 2 and nepserver.BEWAARD[eerste] == "Mijn tweede versie."
        print("ok  ja: vervangen, ook via Alles bewaren")
        browser.close()
    srv.shutdown()
    print("skore e2e: alles in orde")


if __name__ == "__main__":
    main()
