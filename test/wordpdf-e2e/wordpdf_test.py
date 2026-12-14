"""Word als pdf, van punt tot punt, in Chrome, tegen de nepserver van Samenvoegen.

    python test/wordpdf-e2e/wordpdf_test.py [--zichtbaar] [--prent docs/wordpdf.png]

Nodig: zoals test/samenvoegen-e2e/samenvoegen_test.py. De Word-bestanden zijn
verzonnen en hier gemaakt (nepserver.docx); er bereikt niets het echte
Smartschool.
"""
from __future__ import annotations

import importlib.util

import fitz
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
    # Echte Word-bestanden: Oefeningen in Documenten en de taak van Maes Finn.
    nepserver.nepdoc.S["docs"][202]["inhoud"] = nepserver.docx("Oefeningen hoofdstuk 1", ["Los op: 2x + 3 = 7.", "Schets de grafiek van f(x) = x²."])
    finn = nepserver.docx("Taak functies", ["Finn Maes, 4B", "Het domein is alle reële getallen."])
    U["leerlingen"] = [(k, n, [(15, "taak finn.docx", finn)] if n == "MAES Finn" else f, t) for k, n, f, t in U["leerlingen"]]
    ext = vt.kopie_extensie()

    with sync_playwright() as p:
        ctx = p.chromium.launch_persistent_context(
            str(werk / "profiel"), channel="chrome", headless="--zichtbaar" not in sys.argv,
            ignore_default_args=["--disable-extensions"],
            args=["--enable-unsafe-extension-debugging",
                  f"--host-resolver-rules=MAP voorbeeldschool.smartschool.be 127.0.0.1:{srv.server_port}"],
            ignore_https_errors=True, viewport={"width": 1280, "height": 860}, accept_downloads=True)
        ctx.browser.new_browser_cdp_session().send("Extensions.loadUnpacked", {"path": ext})
        ctx.route(re.compile(r"^https://(?!voorbeeldschool\.)[^/]*smartschool\.be/"), lambda r: r.abort())
        ctx.route(re.compile(r"^https://[^/]*smart-school\.net/"), lambda r: r.abort())
        elders = []
        ctx.on("request", lambda r: elders.append(r.url) if not re.match(r"(https://voorbeeldschool\.smartschool\.be/|blob:|data:|chrome)", r.url) else None)

        pg = ctx.new_page()
        fouten = []
        pg.on("pageerror", lambda e: fouten.append(str(e)))
        pg.on("console", lambda m: fouten.append(m.text) if m.type == "error" and "404" not in m.text else None)

        def tekst_van(klik) -> tuple[str, str]:
            with pg.expect_download() as d:
                klik()
            doel = werk / d.value.suggested_filename
            d.value.save_as(doel)
            return d.value.suggested_filename, " ".join(b.get_text() for b in fitz.open(doel))

        # 1. Documenten, gewone weergave: een pdf-icoon naast de downloadpijl van
        #    het Word-bestand, niet bij de pdf.
        pg.goto(f"{HOST}/Documents/Index/Index/courseID/{C}/parentID/101/ssID/{SS}")
        oef = pg.locator("#docID_202 .kw-pdf")
        expect(oef).to_be_visible()
        expect(pg.locator("#docID_201 .kw-pdf")).to_have_count(0)
        assert pg.evaluate("document.querySelector('#docID_202 .js-download-link').nextElementSibling.className") == "kw-pdf"
        naam, t = tekst_van(oef.click)
        assert naam == "Oefeningen.pdf", naam
        if prent:
            # Boven: de rij in Documenten met het icoon; onder: de pdf die eruit kwam.
            from PIL import Image
            doos = pg.locator("#docID_202").bounding_box()
            pg.screenshot(path=str(werk / "rij.png"), clip={"x": 0, "y": doos["y"] - 8, "width": 640, "height": doos["height"] + 16})
            blad = fitz.open(werk / naam)[0]
            blad.get_pixmap(dpi=96, clip=fitz.Rect(56, 56, 440, 180)).save(str(werk / "blad.png"))
            boven, onder = Image.open(werk / "rij.png"), Image.open(werk / "blad.png")
            samen = Image.new("RGB", (max(boven.width, onder.width) + 32, boven.height + onder.height + 48), "white")
            samen.paste(boven, (16, 16))
            samen.paste(onder, (16, boven.height + 32))
            samen.save(prent)
            print("prent:", prent)
        for w in ("Oefeningen hoofdstuk 1", "Los op: 2x + 3 = 7.", "x²", "Vraag", "42"):
            assert w in t, (w, t)
        print("ok  documenten: icoon bij Word, pdf met de tekst")

        # 2. De verkenner (in beheer): "Download als pdf" in het menu van een Word-bestand.
        pg.goto(f"{HOST}/Documents/Admin/Index/courseID/{C}/parentID/0/ssID/{SS}")
        pg.locator(".dv-schakel__label").click()
        rij = lambda n: pg.locator(".dv-rij", has=pg.locator(".dv-naam", has_text=n))  # noqa: E731
        rij("Hoofdstuk 1 Functies").dblclick()
        menu = pg.locator(".dv-menu")
        rij("Cursus").click(button="right")
        expect(menu.get_by_role("menuitem", name="Downloaden")).to_be_visible()
        expect(menu.get_by_role("menuitem", name="Download als pdf")).to_have_count(0)
        pg.keyboard.press("Escape")
        rij("Oefeningen").click(button="right")
        naam, t = tekst_van(menu.get_by_role("menuitem", name="Download als pdf").click)
        assert naam == "Oefeningen.pdf" and "Los op" in t, (naam, t)
        expect(pg.locator(".dv-status")).to_contain_text("Oefeningen.pdf gedownload")
        pg.locator(".dv-schakel__label").click()
        print("ok  verkenner: Download als pdf in het menu")

        # 3. Uploadzone: bij het ingediende Word-bestand van een leerling. De
        #    pagina van de leerling laden we zoals Smartschool: via de dispatcher.
        pg.goto(f"{HOST}/?module=Uploadzone&file=index&function=main&courseID={C}&ssID={SS}")
        pg.locator("#uploadmap_500 > a").click()
        pg.evaluate("""async (klik) => {
            const t = await (await fetch('/?module=Uploadzone&file=dispatcher&function=dispatcher', {method: 'POST',
              body: new URLSearchParams({command: `<request><command><subsystem>page</subsystem><action>${klik}</action><params></params></command></request>`})})).text();
            const ta = document.createElement('textarea');
            ta.innerHTML = t.match(/<loadpage>([\\s\\S]*?)<\\/loadpage>/)[1];
            document.getElementById('fileList').innerHTML = ta.value;
        }""", nepserver.klik("user_500-3-0-77"))
        finn_pdf = pg.locator("#fileList .kw-pdf")
        expect(finn_pdf).to_be_visible()
        naam, t = tekst_van(finn_pdf.click)
        assert naam == "taak finn.pdf" and "reële getallen" in t, (naam, t)
        # De schakelaar Krijtje linksboven verbergt ook dit icoon.
        pg.locator("#kz-schakel label").click()
        expect(finn_pdf).to_be_hidden()
        pg.locator("#kz-schakel label").click()
        expect(finn_pdf).to_be_visible()
        print("ok  uploadzone: icoon bij het Word-bestand van een leerling")

        # 4. Alles als één PDF neemt het Word-bestand nu mee, omgezet.
        pg.locator("#uploadmap_500 > a").click()
        pg.locator('#toolbarButtons [data-krijtje="pdf"]').click()
        venster = pg.locator(".kv-venster")
        expect(venster.locator(".btn--primary")).to_have_text("Download PDF zonder die 4")
        assert "MAES Finn" not in venster.locator(".kp-mis").inner_text()
        expect(venster.locator(".kv-rij", has_text="MAES Finn")).to_contain_text("omgezet uit Word")
        pg.keyboard.press("Escape")
        print("ok  alles als één pdf: Word gaat mee")

        # 5. Een kapot Word-bestand: een duidelijke fout naast het icoon.
        nepserver.nepdoc.S["docs"][202]["inhoud"] = b"PK\x03\x04" + b"\0" * 100
        pg.goto(f"{HOST}/Documents/Index/Index/courseID/{C}/parentID/101/ssID/{SS}")
        oef.click()
        expect(pg.locator("#docID_202 .kw-fout")).to_have_text("Omzetten naar pdf lukte niet: dit is geen Word-bestand (geen zip)")
        print("ok  kapot bestand: een duidelijke fout")

        # 6. Schakelaar in het menu: Word als pdf uit, dan geen icoon en gaat Word niet mee.
        ext_id = next(iter(re.findall(r"chrome-extension://([a-z]+)", " ".join(w.url for w in ctx.service_workers))))
        inst = ctx.new_page()
        inst.goto(f"chrome-extension://{ext_id}/instellingen/instellingen.html")
        inst.locator('[data-sleutel="wordpdf"]').uncheck()
        pg.reload()
        expect(pg.locator("#docID_202")).to_be_visible()
        expect(pg.locator(".kw-pdf")).to_have_count(0)
        pg.goto(f"{HOST}/?module=Uploadzone&file=index&function=main&courseID={C}&ssID={SS}")
        pg.locator("#uploadmap_500 > a").click()
        pg.locator('#toolbarButtons [data-krijtje="pdf"]').click()
        expect(venster.locator(".kp-mis")).to_contain_text("MAES Finn: taak finn.docx")
        pg.keyboard.press("Escape")
        print("ok  schakelaar")

        assert not fouten, fouten
        assert not elders, elders
        ctx.close()
    shutil.rmtree(ext, ignore_errors=True)
    print("alles geslaagd")


if __name__ == "__main__":
    main()
