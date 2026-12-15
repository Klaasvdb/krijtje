"""Gesprekken, van punt tot punt, in Chrome, tegen een nagemaakt postvak.

    python test/gesprekken-e2e/gesprekken_test.py [--zichtbaar] [--prent bestand.png]

Nodig: zoals test/documenten-e2e/verkenner_test.py. Er bereikt niets het echte
Smartschool. Wat we nakijken, is het ingeplande antwoord: het haalt zijn gesprek
uit Te beantwoorden, houdt het niet bovenaan, waarschuwt bij het verwijderen van
het gesprek, en schrappen brengt het gesprek terug.
"""
from __future__ import annotations

import importlib.util
import re
import sys
import tempfile
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

HIER = Path(__file__).resolve().parent


def laad(naam: str, pad: Path):
    spec = importlib.util.spec_from_file_location(naam, pad)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


vt = laad("verkenner_test", HIER.parent / "documenten-e2e" / "verkenner_test.py")
nep = laad("nep_berichten", HIER / "nepserver.py")
U = nep.U


def main() -> None:
    prent = sys.argv[sys.argv.index("--prent") + 1] if "--prent" in sys.argv else None
    werk = Path(tempfile.mkdtemp(prefix="krijtje-test-"))
    srv = nep.start(ssl_context=vt.tls(werk))
    with sync_playwright() as p:
        ctx = p.chromium.launch_persistent_context(
            str(werk / "profiel"), channel="chrome", headless="--zichtbaar" not in sys.argv,
            ignore_default_args=["--disable-extensions"],
            args=["--enable-unsafe-extension-debugging",
                  f"--host-resolver-rules=MAP voorbeeldschool.smartschool.be 127.0.0.1:{srv.server_port}"],
            ignore_https_errors=True, viewport={"width": 1280, "height": 800})
        ctx.browser.new_browser_cdp_session().send("Extensions.loadUnpacked", {"path": vt.kopie_extensie()})
        ctx.route(re.compile(r"^https://(?!voorbeeldschool\.)[^/]*smartschool\.be/"), lambda r: r.abort())
        elders: list[str] = []
        ctx.on("request", lambda r: None if re.match(r"(https://voorbeeldschool\.smartschool\.be/|blob:|data:|chrome|about:)", r.url) else elders.append(r.url))
        pg = ctx.new_page()
        fouten: list[str] = []
        pg.on("pageerror", lambda e: fouten.append(str(e)))
        vragen: list[str] = []
        ja = {"nu": False}
        pg.on("dialog", lambda d: (vragen.append(d.message), d.accept() if ja["nu"] else d.dismiss()))

        pg.goto(f"{vt.HOST}/?module=Messages&file=index")
        pg.locator(".sd-schakel__label").click()
        rijen = pg.locator(".sd-draad")
        onderwerpen = pg.locator(".sd-draad .modern-message__subject")
        te = pg.locator(".sd-voorstel__ond")

        # 1. Het ingeplande antwoord zit in zijn gesprek, en dat staat op de
        #    datum van het laatste echte bericht: niet bovenaan onder Later.
        uitstap = rijen.filter(has_text="Uitstap vrijdag")
        expect(uitstap.locator(".sd-rol--ingepland")).to_have_text(re.compile(r"^Ingepland · \d+ \w{3}"))
        expect(rijen).to_have_count(3)
        expect(onderwerpen).to_have_text(["Lokaal dinsdag", "Toetsenrooster", "Uitstap vrijdag"])
        expect(pg.locator(".sd-groepkop", has_text="Later")).to_have_count(0)

        # 2. Te beantwoorden: de twee andere wel, dit niet.
        expect(te).to_have_count(2)
        assert "Uitstap vrijdag" not in te.all_inner_texts()
        pg.locator(".sd-filter").select_option("onbeantwoord")
        expect(rijen).to_have_count(2)
        pg.locator(".sd-filter").select_option("alle")

        # 3. In het gesprek: het label, de ontvanger, en Beantwoorden bij het echte bericht.
        uitstap.click()
        plan = pg.locator('.sd-bericht[data-sleutel="scheduled201"]')
        expect(plan.locator(".sd-rol--ingepland")).to_have_text("Ingepland")
        expect(plan.locator(".sd-aanlijn")).to_have_text("Aan: Bo Mertens")
        expect(plan.get_by_role("button", name="Beantwoorden", exact=True)).to_have_count(0)
        expect(pg.locator('.sd-bericht[data-sleutel="inbox101"]').get_by_role("button", name="Beantwoorden", exact=True)).to_be_visible()
        expect(plan.locator("iframe")).to_be_visible()
        if prent:
            pg.screenshot(path=prent)

        # 4. Het gesprek verwijderen zegt dat het antwoord dan niet vertrekt; nee is nee.
        uitstap.click(button="right")
        pg.locator(".sd-menu__item--gevaar").click()
        assert len(vragen) == 1 and "ingepland" in vragen[0] and "niet verstuurd" in vragen[0], vragen
        assert 201 in U["berichten"] and 101 in U["berichten"]
        # Een gewoon gesprek: geen waarschuwing.
        rijen.filter(has_text="Lokaal dinsdag").click(button="right")
        pg.locator(".sd-menu__item--gevaar").click()
        assert len(vragen) == 2 and "ingepland" not in vragen[1], vragen

        # 5. Alleen het ingeplande bericht schrappen: het gesprek komt terug.
        ja["nu"] = True
        plan.locator(".sd-bkop").click(button="right")
        pg.locator(".sd-menu__item--gevaar").click()
        expect(te).to_have_count(3)
        assert sorted(U["berichten"]) == [101, 102, 103]
        expect(uitstap.locator(".sd-rol--ingepland")).to_have_count(0)

        assert not fouten, fouten
        assert not elders, elders
        assert not [x for x in U["log"] if x[0] == "ONVERWACHT"], U["log"]
        ctx.close()
    print("gesprekken: alles in orde")


if __name__ == "__main__":
    main()
