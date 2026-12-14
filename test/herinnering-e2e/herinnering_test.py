"""Herinnering, van punt tot punt, in Chrome, tegen de nepserver van Samenvoegen.

    python test/herinnering-e2e/herinnering_test.py [--zichtbaar] [--prent docs/herinnering.png]

Nodig: zoals test/samenvoegen-e2e/samenvoegen_test.py. Er bereikt niets het
echte Smartschool; een "verstuurd" bericht belandt in nepserver.U["berichten"].
"""
from __future__ import annotations

import importlib.util
import re
import shutil
import sys
import tempfile
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

E2E = Path(__file__).resolve().parent.parent / "samenvoegen-e2e"
sys.path.insert(0, str(E2E))
import nepserver  # noqa: E402

sys.modules["nepserver"] = nepserver.nepdoc
_spec = importlib.util.spec_from_file_location("verkenner_test", E2E.parent / "documenten-e2e" / "verkenner_test.py")
vt = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(vt)
sys.modules["nepserver"] = nepserver

HOST, C, SS, U = vt.HOST, nepserver.C, nepserver.SS, nepserver.U


def main() -> None:
    prent = sys.argv[sys.argv.index("--prent") + 1] if "--prent" in sys.argv else None
    werk = Path(tempfile.mkdtemp(prefix="krijtje-test-"))
    srv = nepserver.start(ssl_context=vt.tls(werk))
    ext = vt.kopie_extensie()

    with sync_playwright() as p:
        ctx = p.chromium.launch_persistent_context(
            str(werk / "profiel"), channel="chrome", headless="--zichtbaar" not in sys.argv,
            ignore_default_args=["--disable-extensions"],
            args=["--enable-unsafe-extension-debugging",
                  f"--host-resolver-rules=MAP voorbeeldschool.smartschool.be 127.0.0.1:{srv.server_port}"],
            ignore_https_errors=True, viewport={"width": 1280, "height": 860})
        ctx.browser.new_browser_cdp_session().send("Extensions.loadUnpacked", {"path": ext})
        ctx.route(re.compile(r"^https://(?!voorbeeldschool\.)[^/]*smartschool\.be/"), lambda r: r.abort())
        ctx.route(re.compile(r"^https://[^/]*smart-school\.net/"), lambda r: r.abort())
        elders = []
        ctx.on("request", lambda r: elders.append(r.url) if not re.match(r"(https://voorbeeldschool\.smartschool\.be/|blob:|data:|chrome)", r.url) else None)

        pg = ctx.new_page()
        fouten = []
        pg.on("pageerror", lambda e: fouten.append(str(e)))
        pg.on("console", lambda m: fouten.append(m.text) if m.type == "error" and "404" not in m.text else None)
        pg.on("dialog", lambda d: d.accept())
        start = pg.locator('#toolbarButtons [title="Herinnering sturen"]')
        venster = pg.locator(".kv-venster")
        stand = venster.locator(".kh-stand")
        ga = venster.locator(".btn--primary")
        wie = lambda: venster.locator(".kh-wie .kv-rij__naam").all_inner_texts()  # noqa: E731
        klas = lambda k: venster.locator(".kh-klassen label", has_text=k).locator("input")  # noqa: E731

        # 1. Het symbool staat in de middenbalk, achter dat van Alles als één PDF,
        #    en pas als er een uploadmap gekozen is. Linksboven de schakelaar Krijtje.
        pg.goto(f"{HOST}/?module=Uploadzone&file=index&function=main&courseID={C}&ssID={SS}")
        expect(pg.locator("#kz-schakel")).to_be_visible()
        expect(start).to_be_hidden()
        pg.locator("#uploadmap_500 > a").click()
        expect(start).to_be_visible()
        symbolen = pg.locator("#toolbarButtons [data-krijtje]")
        expect(symbolen).to_have_count(4)
        assert [symbolen.nth(i).get_attribute("title") for i in range(4)] == [
            "Download alles als één PDF bestand", "Verstuur naar afdrukdienst", "Herinnering sturen", "Verbeteringen uploaden"]
        expect(pg.locator("#kh-start, #kp-balk")).to_have_count(0)
        print("ok  symbool in de middenbalk, schakelaar linksboven")

        # 2. Wie nog niets indiende: de leden van het vak min de boom. 4C diende
        #    nog niets in en staat dus uit; Baert Kobe staat in de boom zonder bestand.
        start.click()
        expect(stand).to_have_text("5 leerlingen van 16 hebben nog niets ingediend.")
        expect(klas("4B")).to_be_checked()
        expect(klas("4C")).not_to_be_checked()
        expect(venster.locator(".kh-klassen")).to_contain_text("4B: 3 van 14 nog niets ingediend")
        assert wie() == ["Baert Kobe", "Dubois Emma", "Peeters Lars"], wie()
        expect(venster.locator(".kh-wie h3")).to_have_text("Ontvangers (3)")
        expect(ga).to_have_text("Verstuur 3 berichten")
        expect(venster.get_by_label("Onderwerp")).to_have_value("Herinnering: Taak functies 4B")
        assert not U["berichten"], U["berichten"]
        print("ok  wie nog niets indiende, per klas")

        # 3. Klassen en ontvangers aan- en uitvinken, tekst aanpassen.
        klas("4C").check()
        assert wie() == ["Baert Kobe", "Dubois Emma", "Peeters Lars", "Lambrechts Zoë", "Vermeulen Jonas"], wie()
        expect(ga).to_have_text("Verstuur 5 berichten")
        klas("4C").uncheck()
        venster.locator(".kv-rij", has_text="Peeters Lars").click()
        expect(ga).to_have_text("Verstuur 2 berichten")
        bericht = venster.get_by_label("Bericht")
        bericht.fill(bericht.input_value().replace("Groeten", "Tot morgen in de les!\n\nGroeten"))
        venster.get_by_label("Onderwerp").fill("")
        expect(ga).to_be_disabled()
        venster.get_by_label("Onderwerp").fill("Herinnering: Taak functies 4B")
        expect(ga).to_be_enabled()
        if prent:
            pg.screenshot(path=prent)
            print("prent:", prent)
        assert not U["berichten"], U["berichten"]
        print("ok  vinkjes en tekst; nog niets verstuurd")

        # 4. Versturen. Loopt het mis bij iemand, dan stopt Krijtje daar.
        U["weiger"].add(31)  # Dubois Emma: het formulier komt terug
        ga.click()
        expect(stand).to_have_text("1 bericht verstuurd. Bij Dubois Emma liep het mis, daarna is Krijtje gestopt.")
        expect(venster.locator(".kh-fouten")).to_contain_text("misschien niet verstuurd")
        assert [b["aan"] for b in U["berichten"]] == [[8]], U["berichten"]
        expect(venster.locator(".kv-rij", has_text="Baert Kobe")).to_contain_text("verstuurd")
        expect(ga).to_have_text("Verstuur 1 bericht")
        U["weiger"].clear()
        ga.click()
        expect(stand).to_have_text("1 bericht verstuurd. Je vindt ze in Verzonden.")
        expect(ga).to_be_disabled()
        assert [b["aan"] for b in U["berichten"]] == [[8], [31]], U["berichten"]
        for b in U["berichten"]:
            assert b["onderwerp"] == "Herinnering: Taak functies 4B", b
            assert "<p>Tot morgen in de les!</p>" in b["tekst"] and b["tekst"].startswith("<p>Dag,</p>"), b
            assert b["lvs"] == "dontCopyToLVS", b
        venster.get_by_role("button", name="Sluiten").last.click()
        expect(venster).to_have_count(0)
        print("ok  verstuurd: een bericht per leerling, gestopt bij een fout")

        # 5. Schakelaars in het menu: Alles als één PDF, Verbeteren en Word als pdf uit, dan blijven
        #    de envelop en de schakelaar; Herinnering ook uit, dan niets meer van Krijtje.
        ext_id = next(iter(re.findall(r"chrome-extension://([a-z]+)", " ".join(w.url for w in ctx.service_workers))))
        inst = ctx.new_page()
        inst.goto(f"chrome-extension://{ext_id}/instellingen/instellingen.html")
        inst.locator('[data-sleutel="samenvoegen"]').uncheck()
        inst.locator('[data-sleutel="verbeteren"]').uncheck()
        inst.locator('[data-sleutel="wordpdf"]').uncheck()
        pg.reload()
        pg.locator("#uploadmap_500 > a").click()
        expect(start).to_be_visible()
        expect(pg.locator("#toolbarButtons [data-krijtje]")).to_have_count(1)
        expect(pg.locator("#kz-schakel")).to_be_visible()
        inst.locator('[data-sleutel="herinnering"]').uncheck()
        pg.reload()
        pg.locator("#uploadmap_500 > a").click()
        expect(pg.locator("#toolbarDownload")).to_be_visible()
        expect(pg.locator("#toolbarButtons [data-krijtje]")).to_have_count(0)
        expect(pg.locator("#kz-schakel")).to_have_count(0)
        print("ok  schakelaars")

        assert not fouten, fouten
        assert not elders, elders
        ctx.close()
    shutil.rmtree(ext, ignore_errors=True)
    print("alles geslaagd")


if __name__ == "__main__":
    main()
