"""Alles als één PDF, van punt tot punt, in Chrome, tegen de nepserver.

    python test/samenvoegen-e2e/samenvoegen_test.py [--zichtbaar] [--prent docs/samenvoegen.png]

Nodig: playwright, cryptography, pypdf, PyMuPDF (fitz) en Pillow. Er bereikt
niets het echte Smartschool (zie verkenner_test.py).
"""
from __future__ import annotations

import importlib.util
import re
import shutil
import sys
import tempfile
from pathlib import Path

import fitz
from playwright.sync_api import expect, sync_playwright

HIER = Path(__file__).resolve().parent
sys.path.insert(0, str(HIER))
import nepserver  # noqa: E402

# kopie_extensie en tls komen van de test van de verkenner. Die importeert zijn
# eigen `nepserver`; dat is hier dezelfde die wij als basis gebruiken.
sys.modules["nepserver"] = nepserver.nepdoc
_spec = importlib.util.spec_from_file_location("verkenner_test", HIER.parent / "documenten-e2e" / "verkenner_test.py")
vt = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(vt)
sys.modules["nepserver"] = nepserver

HOST, C, SS, U = vt.HOST, nepserver.C, nepserver.SS, nepserver.U


def teksten(pad_of_bytes) -> list[str]:
    d = fitz.open(pad_of_bytes) if not isinstance(pad_of_bytes, bytes) else fitz.open("pdf", pad_of_bytes)
    return [p.get_text().strip().replace("\n", " ") for p in d]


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
            ignore_https_errors=True, viewport={"width": 1280, "height": 800}, accept_downloads=True)
        ctx.browser.new_browser_cdp_session().send("Extensions.loadUnpacked", {"path": ext})
        ctx.route(re.compile(r"^https://(?!voorbeeldschool\.)[^/]*smartschool\.be/"), lambda r: r.abort())
        ctx.route(re.compile(r"^https://[^/]*smart-school\.net/"), lambda r: r.abort())
        # Vangt elke aanroep naar een andere plek dan de nepserver.
        elders = []
        ctx.on("request", lambda r: elders.append(r.url) if not re.match(r"(https://voorbeeldschool\.smartschool\.be/|blob:|data:|chrome)", r.url) else None)

        pg = ctx.new_page()
        fouten = []
        pg.on("pageerror", lambda e: fouten.append(str(e)))
        pg.on("console", lambda m: fouten.append(m.text) if m.type == "error" and "404" not in m.text else None)
        start_pdf = pg.locator(".kv-knoppen").get_by_role("button", name="Download alles als één PDF bestand")
        start_druk = pg.locator(".kv-knoppen").get_by_role("button", name="Verstuur naar afdrukdienst")
        venster = pg.locator(".kv-venster:not(.kd-venster)")
        hoofdknop = venster.locator(".btn--primary")
        stand = venster.locator(".kp-stand")
        mis = venster.locator(".kp-mis li")
        namen = lambda: venster.locator(".kv-rij__naam").all_inner_texts()  # noqa: E731

        def haal_pdf() -> tuple[str, list[str], Path]:
            with pg.expect_download() as d:
                hoofdknop.click()
            doel = werk / "uit.pdf"
            d.value.save_as(doel)
            return d.value.suggested_filename, teksten(doel), doel

        # 1. Uploadzone: de symbolen staan in de middenbalk, achter Downloaden, en
        #    pas als er een uploadmap gekozen is. Linksboven alleen de schakelaar Krijtje.
        pg.goto(f"{HOST}/?module=Uploadzone&file=index&function=main&courseID={C}&ssID={SS}")
        balk_pdf = pg.locator('#toolbarButtons [title="Download alles als één PDF bestand"]')
        balk_druk = pg.locator('#toolbarButtons [title="Verstuur naar afdrukdienst"]')
        schakel = pg.locator("#kz-schakel")
        expect(schakel).to_be_visible()
        doos = schakel.bounding_box()
        assert doos["x"] < 60 and doos["y"] < 120, doos  # linksboven
        expect(balk_pdf).to_be_hidden()
        expect(start_pdf).to_have_count(0)
        pg.locator("#uploadmap_500 > a").click()
        expect(balk_pdf).to_be_visible()
        expect(balk_druk).to_be_visible()
        assert pg.evaluate("document.querySelector('#toolbarDownload').nextElementSibling.dataset.krijtje") == "pdf"
        # De schakelaar zet de symbolen uit en weer aan, en onthoudt het.
        schakel.locator("label").click()
        expect(balk_pdf).to_be_hidden()
        pg.reload()
        pg.locator("#uploadmap_500 > a").click()
        expect(schakel.locator("input")).not_to_be_checked()
        expect(balk_pdf).to_be_hidden()
        schakel.locator("label").click()
        expect(balk_pdf).to_be_visible()
        print("ok  uploadzone: symbolen in de middenbalk, schakelaar Krijtje linksboven")

        # 2. Wat niet mee kan, staat met naam en reden in beeld (geopend via de middenbalk).
        balk_pdf.click()
        expect(hoofdknop).to_have_text("Download PDF zonder die 5")
        redenen = "\n".join(mis.all_inner_texts())
        for stuk in ("MAES Finn: taak finn.docx", "Word-document", "SMETS Lina: taak lina.pdf", "beveiligde pdf",
                     "JACOBS Mats: taak mats.pdf", "kapotte pdf", "ROELS Ella: taak ella.pdf", "geen toegang",
                     "NYS Tibo", "Smartschool telt 2 bestanden, Krijtje vond er 1"):
            assert stuk in redenen, (stuk, redenen)
        expect(venster.locator(".kp-leeg")).to_contain_text("1 leerling zonder ingediend bestand")
        # Op naam van de leerling; groepswerk één keer, met beide namen.
        assert [n.split("  ")[0] for n in namen()] == [
            "ADAMS Noor taak noor.pdf", "CLAES Sam IMG_0012.jpg", "CLAES Sam IMG_0013.png", "DE SMET Ilse invulblad.pdf",
            "GOOSSENS Amy, HERMANS Bas groepstaak.pdf", "NYS Tibo taak tibo.pdf", "WOUTERS Lotte taak lotte.pdf"], namen()
        # Noor 1, Sam 2 (twee foto's op één blad), Ilse 1, groep 1, Tibo 1, Lotte 2: 8 + 4 blanco
        expect(stand).to_have_text("7 bestanden in de pdf, samen 12 bladzijden.")
        print("ok  uploadzone: overgeslagen bestanden met naam, volgorde, groepswerk")

        # 3. Opnieuw proberen.
        U["geen_toegang"].clear()
        venster.get_by_role("button", name="Opnieuw proberen").click()
        expect(hoofdknop).to_have_text("Download PDF zonder die 4")
        expect(stand).to_have_text("8 bestanden in de pdf, samen 14 bladzijden.")
        if prent:
            pg.screenshot(path=prent)
            print("prent:", prent)

        # 4. De pdf zelf: volgorde, blanco bladzijden, ingevuld veld, foto rechtop.
        naam, t, pad = haal_pdf()
        assert naam == "Taak functies 4B.pdf", naam
        assert len(t) == 14, t
        assert t[0] == "Noor blz 1" and t[1] == "", t
        assert "tweeenveertig" in t[4], t
        assert [x for x in t if "Groep" in x] == ["Groep blz 1"], t
        assert t[-2:] == ["Lotte blz 1", "Lotte blz 2"], t
        assert all(t[i] == "" for i in (1, 2, 3, 5, 7, 9, 11)), t
        blad = fitz.open(pad)[2]
        assert blad.rect.height > blad.rect.width, blad.rect
        pix = blad.get_pixmap(dpi=40)
        boven, onder = (pix.pixel(pix.width // 2, int(pix.height * f)) for f in (0.3, 0.7))
        assert boven[0] > 200 and boven[2] < 60 and onder[2] > 200 and onder[0] < 60, (boven, onder)
        png = fitz.open(pad)[3].get_pixmap(dpi=40)
        assert min(png.pixel(png.width // 2, png.height // 2)) > 240  # doorzichtig is wit
        expect(stand).to_have_text("Gedownload: Taak functies 4B.pdf")
        print("ok  uploadzone: de pdf klopt")

        # 5. Vinkjes en volgorde.
        venster.get_by_text("Elke leerling begint op een nieuw blad").click()
        expect(stand).to_have_text("8 bestanden in de pdf, samen 9 bladzijden.")
        venster.locator(".kv-rij", has_text="ROELS Ella").click()
        expect(stand).to_have_text("7 bestanden in de pdf, samen 8 bladzijden. 1 uitgevinkt.")
        venster.locator("select").select_option("map")
        assert namen()[0].startswith("WOUTERS Lotte")
        _, t, _ = haal_pdf()
        assert len(t) == 8 and t[0] == "Lotte blz 1" and not any("Ella" in x for x in t), t
        venster.locator("select").select_option("naam")
        venster.get_by_text("Elke leerling begint op een nieuw blad").click()
        pg.keyboard.press("Escape")
        expect(venster).to_have_count(0)
        print("ok  vinkjes, uitvinken, volgorde")

        # 6. Naar de afdrukdienst: het venster van het afdrukcentrum op één
        #    scherm, met de pdf al gekozen, en pas besteld na de klik.
        balk_druk.click()
        hoofdknop.click()
        sa = pg.locator(".kd-venster")
        expect(sa.locator(".kd-bestand__naam")).to_have_text("Taak functies 4B.pdf")
        expect(sa.locator(".kd-bestand__info")).to_contain_text("geüpload")
        expect(venster).to_have_count(0)
        expect(sa.locator(".kd-rij", has_text="Wiskunde 4B").locator(".kd-aantal")).to_have_value("14")
        assert not U["besteld"] and len(teksten(U["geupload"])) == 14
        sa.locator(".kd-rij", has_text="Wiskunde 4B").locator("input[type=checkbox]").check()
        sa.get_by_role("button", name="Bestellen (15 ex.)").click()
        expect(sa).to_contain_text("15 exemplaren van Taak functies 4B.pdf (1 voor jou, 14 voor Wiskunde 4B).")
        assert len(U["besteld"]) == 1
        assert U["besteld"][0]["persons"]["recipients"] == [
            {"type": "user", "identifier": "77_1_0", "numberOfCopies": 1},
            {"type": "group", "identifier": "77_610", "numberOfCopies": 14}], U["besteld"][0]
        sa.locator(".kv-voet .btn--primary").click()
        print("ok  afdrukdienst: pas besteld na de klik, met de samengevoegde pdf")

        # 7. Documenten, gewone weergave.
        pg.goto(f"{HOST}/Documents/Index/Index/courseID/{C}/parentID/101/ssID/{SS}")
        start_pdf.click()
        expect(hoofdknop).to_have_text("Download PDF zonder dat bestand")
        assert "Oefeningen" in mis.inner_text() and "Word-document" in mis.inner_text()
        expect(venster).to_contain_text("Ook de submappen (Oplossingen): die zitten er nu niet in")
        expect(stand).to_have_text("2 bestanden in de pdf, samen 5 bladzijden.")
        naam, t, _ = haal_pdf()
        assert naam == "Hoofdstuk 1 Functies.pdf" and len(t) == 5, (naam, t)
        # Met de submap erbij.
        venster.get_by_text("Ook de submappen").click()
        expect(stand).to_have_text("3 bestanden in de pdf, samen 8 bladzijden.")
        _, t, _ = haal_pdf()
        assert any("Reeks" in x for x in t), t
        pg.keyboard.press("Escape")
        print("ok  documenten, gewone weergave, met submap")

        # 8. Beheer, en de verkenner: de map waar je staat, ook na doorklikken.
        pg.goto(f"{HOST}/Documents/Admin/Index/courseID/{C}/parentID/0/ssID/{SS}")
        expect(pg.locator("#dv-schakel .kv-knoppen")).to_be_visible()
        start_pdf.click()
        expect(stand).to_have_text("0 bestanden in de pdf, samen 0 bladzijden.")
        expect(hoofdknop).to_be_disabled()
        expect(mis).to_have_count(2)
        pg.keyboard.press("Escape")
        pg.locator(".dv-schakel__label").click()
        pg.locator(".dv-rij", has_text="Hoofdstuk 1 Functies").dblclick()
        expect(pg.locator(".dv-kruimel")).to_contain_text("Hoofdstuk 1 Functies")
        start_pdf.click()
        expect(stand).to_have_text("2 bestanden in de pdf, samen 5 bladzijden.")
        expect(venster.locator(".kp-map")).to_have_text("Hoofdstuk 1 Functies")
        # De sneltoetsen van de verkenner zwijgen achter het venster.
        pg.keyboard.press("Delete")
        expect(pg.locator(".dv-rij")).to_have_count(4)
        pg.keyboard.press("Escape")
        print("ok  beheer en verkenner")

        # 9. Uitgezet in het menu: geen knoppen. Afdrukken uit: alleen de eerste.
        ext_id = next(iter(re.findall(r"chrome-extension://([a-z]+)", " ".join(w.url for w in ctx.service_workers))))
        inst = ctx.new_page()
        inst.goto(f"chrome-extension://{ext_id}/instellingen/instellingen.html")
        inst.locator('[data-sleutel="afdrukken"]').uncheck()
        pg.reload()
        expect(start_pdf).to_be_visible()
        expect(start_druk).to_have_count(0)
        inst.locator('[data-sleutel="samenvoegen"]').uncheck()
        pg.reload()
        expect(pg.locator("#dv-schakel")).to_be_visible()
        expect(start_pdf).to_have_count(0)
        print("ok  schakelaars")

        assert not fouten, fouten
        assert not elders, elders
        ctx.close()
    shutil.rmtree(ext, ignore_errors=True)
    print("alles geslaagd")


if __name__ == "__main__":
    main()
