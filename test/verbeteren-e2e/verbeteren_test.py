"""Verbeteren, van punt tot punt, in Chrome, tegen de nepserver van Samenvoegen.

    python test/verbeteren-e2e/verbeteren_test.py [--zichtbaar] [--prent docs/verbeteren.png]

Nodig: zoals test/samenvoegen-e2e/samenvoegen_test.py. Er bereikt niets het
echte Smartschool; een "opgeladen" verbetering belandt in
nepserver.U["verbeteringen"].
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
        start = pg.locator('#toolbarButtons [title="Verbeteringen uploaden"]')
        venster = pg.locator(".kv-venster")
        stand = venster.locator(".kb-stand")
        ga = venster.locator(".btn--primary")
        rijen = venster.locator(".kb-rij")
        rij = lambda t: rijen.filter(has_text=t)  # noqa: E731

        # Een map met verbeterde pdf's, zoals een leerkracht ze bewaart.
        map_ = werk / "verbeterd"
        (map_ / "Adams Noor").mkdir(parents=True)
        for pad, tekst in [("taak lotte_verbeterd.pdf", "Lotte verbeterd"),    # de oorspronkelijke naam
                           ("Adams Noor/scan.pdf", "Noor verbeterd"),          # de naam in de map
                           ("CLAES Sam.pdf", "Sam verbeterd"),                 # de naam, twee bestanden ingediend
                           ("groepstaak.pdf", "Groep verbeterd"),              # groepswerk
                           ("onbekend.pdf", "Tibo verbeterd")]:                # niet te vinden
            (map_ / pad).write_bytes(nepserver.pdf(tekst))
        (map_ / "notities.txt").write_text("geen pdf")

        # 1. Het symbool staat in de middenbalk, achter Herinnering, en pas
        #    als er een uploadmap gekozen is.
        pg.goto(f"{HOST}/?module=Uploadzone&file=index&function=main&courseID={C}&ssID={SS}")
        expect(pg.locator("#kz-schakel")).to_be_visible()
        expect(start).to_be_hidden()
        pg.locator("#uploadmap_500 > a").click()
        expect(start).to_be_visible()
        symbolen = pg.locator("#toolbarButtons [data-krijtje]")
        expect(symbolen).to_have_count(4)
        assert [symbolen.nth(i).get_attribute("data-krijtje") for i in range(4)] == ["pdf", "druk", "herinnering", "verbeteren"]
        print("ok  symbool in de middenbalk")

        # 2. De map kiezen: Krijtje koppelt wat het kan, de rest kies je zelf.
        start.click()
        expect(stand).to_have_text("11 leerlingen dienden iets in.")
        venster.locator("input[type=file]").set_input_files(str(map_))
        expect(stand).to_have_text("4 van 5 pdf's gekoppeld aan een leerling. Kies bij de andere zelf een leerling.")
        expect(venster.locator(".kb-wie")).to_contain_text("1 bestand overgeslagen: geen pdf.")
        expect(rijen.first).to_contain_text("onbekend.pdf")  # wat niet gevonden is, eerst
        expect(rij("onbekend.pdf")).to_contain_text("niet gevonden")
        expect(rij("onbekend.pdf").locator("input[type=checkbox]")).to_be_disabled()
        kies = lambda t: rij(t).locator("select")  # noqa: E731
        sel = lambda t: kies(t).evaluate("s => s.selectedOptions[0].text")  # noqa: E731
        assert sel("taak lotte_verbeterd.pdf") == "WOUTERS Lotte", sel("taak lotte_verbeterd.pdf")
        assert sel("scan.pdf") == "ADAMS Noor"
        assert sel("CLAES Sam.pdf") == "CLAES Sam: IMG_0012.jpg"
        expect(rij("CLAES Sam.pdf")).to_contain_text("kijk na: meer bestanden")
        assert sel("groepstaak.pdf") in ("GOOSSENS Amy", "HERMANS Bas")
        expect(ga).to_have_text("4 verbeteringen opladen")
        print("ok  gekoppeld: bestandsnaam, mapnaam, naam; de rest zelf kiezen")

        # 3. Zelf kiezen en uitvinken, commentaar erbij.
        kies("onbekend.pdf").select_option(label="NYS Tibo")
        expect(rij("onbekend.pdf").locator("input[type=checkbox]")).to_be_checked()
        expect(ga).to_have_text("5 verbeteringen opladen")
        rij("CLAES Sam.pdf").locator("input[type=checkbox]").uncheck()
        expect(ga).to_have_text("4 verbeteringen opladen")
        venster.get_by_label("Commentaar").fill("Goed gewerkt!\nKijk oefening 3 nog eens na.")
        if prent:
            pg.screenshot(path=prent)
            print("prent:", prent)
        assert not U["verbeteringen"] and not U["mappen"], (U["verbeteringen"], U["mappen"])
        print("ok  kiezen, uitvinken, commentaar; nog niets opgeladen")

        # 4. Opladen. Loopt het mis bij iemand, dan stopt Krijtje daar.
        U["weiger_verbetering"].add(19)  # Nys Tibo
        ga.click()
        expect(stand).to_contain_text("Bij NYS Tibo liep het mis, daarna is Krijtje gestopt.")
        expect(venster.locator(".kb-fouten")).to_contain_text("bevestigde de verbetering niet")
        eerst = len(U["verbeteringen"])
        expect(rijen.filter(has_text="opgeladen")).to_have_count(eerst)
        U["weiger_verbetering"].clear()
        ga.click()
        expect(stand).to_have_text(f"{4 - eerst} verbetering{'' if 4 - eerst == 1 else 'en'} opgeladen. De leerlingen zien ze in de Uploadzone.")
        expect(ga).to_be_disabled()
        assert sorted(v["fileID"] for v in U["verbeteringen"]) == [11, 14, 19, 30], U["verbeteringen"]
        for v in U["verbeteringen"]:
            assert len(v["pdfs"]) == 1 and v["inhoud"][0].startswith(b"%PDF"), v
            assert v["commentaar"] == "<p>Goed gewerkt!<br>Kijk oefening 3 nog eens na.</p>", v
            assert v["current"] == "keep", v
        bij = {v["fileID"]: v["pdfs"][0] for v in U["verbeteringen"]}
        assert bij == {14: "taak lotte_verbeterd.pdf", 11: "scan.pdf", 30: "groepstaak.pdf", 19: "onbekend.pdf"}, bij
        venster.get_by_role("button", name="Sluiten").last.click()
        expect(venster).to_have_count(0)
        print("ok  opgeladen: een verbetering per bestand, gestopt bij een fout")

        # 5. Schakelaar in het menu: Verbeteren uit, dan geen symbool meer.
        ext_id = next(iter(re.findall(r"chrome-extension://([a-z]+)", " ".join(w.url for w in ctx.service_workers))))
        inst = ctx.new_page()
        inst.goto(f"chrome-extension://{ext_id}/instellingen/instellingen.html")
        inst.locator('[data-sleutel="verbeteren"]').uncheck()
        pg.reload()
        pg.locator("#uploadmap_500 > a").click()
        expect(pg.locator('#toolbarButtons [data-krijtje="herinnering"]')).to_be_visible()
        expect(start).to_have_count(0)
        print("ok  schakelaar")

        assert not fouten, fouten
        assert not elders, elders
        ctx.close()
    shutil.rmtree(ext, ignore_errors=True)
    print("alles geslaagd")


if __name__ == "__main__":
    main()
