"""De verkenner van punt tot punt, in Chrome, tegen de nepserver.

    python test/documenten-e2e/verkenner_test.py [--zichtbaar] [--prent docs/verkenner.png]

Chrome laadt de extensie via CDP (`Extensions.loadUnpacked`): de vlag
--load-extension werkt niet meer in de gewone Chrome. Alle verkeer naar
*.smartschool.be gaat via een route naar de nepserver; niets bereikt het echte
Smartschool.
"""
from __future__ import annotations

import datetime
import json
import shutil
import ssl
import sys
import re
import tempfile
import urllib.request
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

HIER = Path(__file__).resolve().parent
sys.path.insert(0, str(HIER))
import nepserver  # noqa: E402

REPO = HIER.parent.parent
HOST = "https://voorbeeldschool.smartschool.be"
C, SS = nepserver.C, nepserver.SS
expect.set_options(timeout=8000)


def kopie_extensie() -> str:
    """Een kopie buiten OneDrive, zonder de testmap."""
    doel = Path(tempfile.mkdtemp(prefix="krijtje-ext-"))
    for item in REPO.iterdir():
        if item.name in (".git", "test", "docs", "winkel", ".claude", "node_modules"):
            continue
        (shutil.copytree if item.is_dir() else shutil.copy2)(item, doel / item.name)
    # Nieuw in Krijtje zou over de pagina komen en klikken tegenhouden; het
    # heeft zijn eigen test (test/nieuw-e2e). Hier doet het niets.
    (doel / "nieuw" / "nieuw.js").write_text("globalThis.KrijtjeNieuw = () => {};\n", encoding="utf-8")
    return str(doel)


def tls(werk: Path) -> ssl.SSLContext:
    """Een zelfgetekend certificaat voor voorbeeldschool.smartschool.be."""
    from cryptography import x509
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import ec
    from cryptography.x509.oid import NameOID

    sleutel = ec.generate_private_key(ec.SECP256R1())
    naam = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, "voorbeeldschool.smartschool.be")])
    nu = datetime.datetime.now(datetime.timezone.utc)
    cert = (x509.CertificateBuilder().subject_name(naam).issuer_name(naam).public_key(sleutel.public_key())
            .serial_number(x509.random_serial_number()).not_valid_before(nu - datetime.timedelta(days=1))
            .not_valid_after(nu + datetime.timedelta(days=2))
            .add_extension(x509.SubjectAlternativeName([x509.DNSName("voorbeeldschool.smartschool.be")]), critical=False)
            .sign(sleutel, hashes.SHA256()))
    (werk / "cert.pem").write_bytes(cert.public_bytes(serialization.Encoding.PEM))
    (werk / "sleutel.pem").write_bytes(sleutel.private_bytes(
        serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()))
    ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    ctx.load_cert_chain(werk / "cert.pem", werk / "sleutel.pem")
    return ctx


def main() -> None:
    zichtbaar = "--zichtbaar" in sys.argv
    prent = sys.argv[sys.argv.index("--prent") + 1] if "--prent" in sys.argv else None
    werk = Path(tempfile.mkdtemp(prefix="krijtje-test-"))
    srv = nepserver.start(ssl_context=tls(werk))
    basis = f"https://127.0.0.1:{srv.server_port}"
    los = ssl._create_unverified_context()  # alleen voor de eigen nepserver
    open_ = lambda u, **k: urllib.request.urlopen(urllib.request.Request(basis + u, **k), context=los)  # noqa: E731
    staat = lambda: {d["id"]: d for d in json.load(open_("/__staat"))}  # noqa: E731
    log = lambda: json.load(open_("/__log"))  # noqa: E731
    zet = lambda q: open_("/__zet?" + q, method="POST")  # noqa: E731
    ext = kopie_extensie()

    with sync_playwright() as p:
        ctx = p.chromium.launch_persistent_context(
            str(werk / "profiel"), channel="chrome", headless=not zichtbaar,
            ignore_default_args=["--disable-extensions"],
            # voorbeeldschool.smartschool.be wijst naar de nepserver, over https
            # met een eigen certificaat. Geen onderschepping: zo komt ook een
            # bestand van de schijf ongeschonden aan, wat een route niet doet.
            args=["--enable-unsafe-extension-debugging",
                  f"--host-resolver-rules=MAP voorbeeldschool.smartschool.be 127.0.0.1:{srv.server_port}"],
            ignore_https_errors=True,
            viewport={"width": 1280, "height": 800}, accept_downloads=True)
        ctx.browser.new_browser_cdp_session().send("Extensions.loadUnpacked", {"path": ext})
        # Elke andere school en de statische bestanden van Smartschool: afbreken.
        ctx.route(re.compile(r"^https://(?!voorbeeldschool\.)[^/]*smartschool\.be/"), lambda r: r.abort())
        ctx.route(re.compile(r"^https://[^/]*smart-school\.net/"), lambda r: r.abort())

        pg = ctx.new_page()
        fouten = []
        pg.on("pageerror", lambda e: fouten.append(str(e)))
        pg.goto(f"{HOST}/Documents/Admin/Index/courseID/{C}/parentID/0/ssID/{SS}")
        expect(pg.locator("#dv-schakel")).to_be_visible()

        rij = lambda naam: pg.locator(".dv-rij", has=pg.locator(".dv-naam", has_text=naam))  # noqa: E731
        knoop = lambda naam: pg.locator(".dv-knoop", has_text=naam).first  # noqa: E731

        # 1. Aanzetten: boom en inhoud, verborgen grijs.
        pg.locator(".dv-schakel__label").click()
        expect(pg.locator(".dv-rij")).to_have_count(5)
        expect(pg.locator("#smscMain > table")).to_be_hidden()
        assert "dv-verborgen" in rij("Toetsen 4B").get_attribute("class")
        expect(knoop("Hoofdstuk 1 Functies")).to_be_visible()
        print("ok  aanzetten")

        # 2. Dubbelklik opent een map; pad en url volgen.
        rij("Hoofdstuk 1 Functies").dblclick()
        expect(pg.locator(".dv-rij")).to_have_count(3)
        expect(pg.locator(".dv-kruimel")).to_contain_text("Hoofdstuk 1 Functies")
        assert pg.url.endswith(f"/parentID/101/ssID/{SS}"), pg.url
        # Dichtklappen in de boom, ook de map waar je nu in zit, en weer open.
        pijl = knoop("Hoofdstuk 1 Functies").locator(".dv-pijl")
        expect(knoop("Oplossingen")).to_be_visible()
        pijl.click()
        expect(pg.locator(".dv-knoop", has_text="Oplossingen")).to_have_count(0)
        expect(pg.locator(".dv-rij")).to_have_count(3)  # de inhoud blijft staan
        pijl.click()
        expect(knoop("Oplossingen")).to_be_visible()
        knoop("Documenten").locator(".dv-pijl").click()
        expect(pg.locator(".dv-knoop")).to_have_count(1)
        knoop("Documenten").locator(".dv-pijl").click()
        expect(knoop("Hoofdstuk 2 Afgeleiden")).to_be_visible()
        print("ok  map openen, pad, url, boom dicht- en openklappen")

        # 3. Nieuwe map in deze map.
        pg.locator(".dv-nieuwemap").click()
        pg.locator(".dv-venster__invoer").fill("Hoofdstuk 3 Integralen")
        pg.keyboard.press("Enter")
        expect(rij("Hoofdstuk 3 Integralen")).to_be_visible()
        nieuw = [d for d in staat().values() if d["naam"] == "Hoofdstuk 3 Integralen"][0]
        assert nieuw["ouder"] == 101 and nieuw["map"], nieuw
        print("ok  nieuwe map")

        # 4. Bestand hernoemen met F2: map en zichtbaarheid blijven.
        rij("Oefeningen").click()
        pg.keyboard.press("F2")
        pg.locator(".dv-hernoem").fill("Oefeningen reeks 1")
        pg.keyboard.press("Enter")
        expect(rij("Oefeningen reeks 1")).to_be_visible()
        d = staat()[202]
        assert d["naam"] == "Oefeningen reeks 1" and d["ouder"] == 101 and d["zichtbaar"] is False, d
        # Map hernoemen: idem.
        rij("Oplossingen").click()
        pg.keyboard.press("F2")
        pg.locator(".dv-hernoem").fill("Oplossingen hoofdstuk 1")
        pg.keyboard.press("Enter")
        expect(knoop("Oplossingen hoofdstuk 1")).to_be_visible()
        d = staat()[103]
        assert d["naam"] == "Oplossingen hoofdstuk 1" and d["ouder"] == 101 and d["zichtbaar"] is False, d
        print("ok  hernoemen (bestand en map)")

        # 5. Zichtbaarheid omschakelen met het knopje.
        rij("Oefeningen reeks 1").locator(".dv-zicht").click()
        expect(rij("Oefeningen reeks 1").locator(".dv-zicht")).to_have_text("Zichtbaar")
        assert staat()[202]["zichtbaar"] is True
        print("ok  zichtbaarheid")

        # 6. Twee bestanden (Ctrl) naar een map slepen.
        rij("Cursus").click()
        rij("Oefeningen reeks 1").click(modifiers=["Control"])
        expect(pg.locator(".dv-rij.dv-gekozen")).to_have_count(2)
        rij("Cursus").drag_to(rij("Oplossingen hoofdstuk 1"), target_position={"x": 200, "y": 15})
        expect(pg.locator(".dv-rij")).to_have_count(2)
        s = staat()
        assert s[201]["ouder"] == 103 and s[202]["ouder"] == 103, (s[201], s[202])
        print("ok  verplaatsen door slepen (twee items)")

        # 7. Een map naar de boom slepen.
        rij("Hoofdstuk 3 Integralen").drag_to(knoop("Hoofdstuk 2 Afgeleiden"))
        expect(rij("Hoofdstuk 3 Integralen")).to_have_count(0)
        assert staat()[nieuw["id"]]["ouder"] == 102
        print("ok  slepen naar de boom")

        # 8. Volgorde: Jaarplanning bovenaan zetten.
        knoop("Documenten").click()
        expect(pg.locator(".dv-rij")).to_have_count(5)
        eerste = pg.locator(".dv-rij").first
        rij("Jaarplanning 5A").drag_to(eerste, target_position={"x": 200, "y": 2})
        expect(pg.locator(".dv-rij").first).to_contain_text("Jaarplanning 5A")
        volg = [x for x in log() if x.get("actie") == "volgorde"][-1]
        assert volg["ids"][0] == 205 and volg["map"] == 0, volg
        print("ok  volgorde slepen")

        # 9. Verwijderen: annuleren doet niets, bevestigen wel.
        rij("Applet.html").click()
        pg.keyboard.press("Delete")
        expect(pg.locator(".dv-venster")).to_contain_text("verwijderen")
        pg.get_by_role("button", name="Annuleren").click()
        assert 206 in staat()
        rij("Applet.html").click()
        pg.keyboard.press("Delete")
        pg.locator(".dv-knop--gevaar").click()
        expect(rij("Applet.html")).to_have_count(0)
        assert 206 not in staat()
        print("ok  verwijderen met bevestiging")

        # 10. Snelmenu op een bestand, met Afdrukken van de afdrukdienst.
        knoop("Hoofdstuk 1 Functies").click()
        knoop("Oplossingen hoofdstuk 1").click()
        rij("Cursus").click(button="right")
        menu = pg.locator(".dv-menu")
        for t in ("Openen in nieuw tabblad", "Downloaden", "Afdrukken...", "Hernoemen", "Verbergen voor leerlingen", "Verwijderen", "Nieuwe map"):
            expect(menu.get_by_role("menuitem", name=t)).to_be_visible()
        with pg.expect_download() as dl:
            menu.get_by_role("menuitem", name="Downloaden").click()
        assert dl.value.suggested_filename == "Cursus.pdf", dl.value.suggested_filename
        rij("Cursus").click(button="right")
        menu.get_by_role("menuitem", name="Afdrukken...").click()
        expect(pg.locator(".kd-venster .kd-bestand__naam")).to_have_text("Cursus.pdf")
        pg.keyboard.press("Escape")
        print("ok  snelmenu, downloaden, afdrukken")

        # 11. Bestanden uploaden met de knop.
        a = werk / "Toets hoofdstuk 1.pdf"
        a.write_bytes(b"%PDF-1.4 nep" * 2000)
        b = werk / "Woordenlijst.docx"
        b.write_bytes(b"PK nep" * 100)
        pg.evaluate("""() => { window.__balk = false; new MutationObserver(() => {
            if (document.querySelector('.dv-voortgang')) window.__balk = true; })
            .observe(document.body, { childList: true, subtree: true }); }""")
        with pg.expect_file_chooser() as fc:
            pg.locator(".dv-upbestand").click()
        fc.value.set_files([str(a), str(b)])
        expect(rij("Toets hoofdstuk 1")).to_be_visible()
        expect(rij("Woordenlijst")).to_be_visible()
        up = [x for x in log() if x.get("actie") == "upload"]
        assert {(x["naam"], x["bestand"], x["ouder"]) for x in up} == {
            ("Toets hoofdstuk 1", "Toets hoofdstuk 1.pdf", 103), ("Woordenlijst", "Woordenlijst.docx", 103)}, up
        assert all(x["grootte"] == (24000 if x["naam"].startswith("Toets") else 600) for x in up), up
        assert pg.evaluate("window.__balk"), "geen voortgangsbalk gezien"
        print("ok  bestanden uploaden, met voortgangsbalk")

        # 12. Een hele map uploaden (webkitdirectory), met submappen.
        proj = werk / "Project statistiek"
        (proj / "Data").mkdir(parents=True)
        (proj / "Opgave.pdf").write_bytes(b"%PDF opgave")
        (proj / "Data" / "metingen.csv").write_bytes(b"a;b\n1;2\n")
        (proj / "Thumbs.db").write_bytes(b"x")
        knoop("Documenten").click()
        expect(pg.locator(".dv-rij")).to_have_count(4)
        with pg.expect_file_chooser() as fc:
            pg.locator(".dv-upmap").click()
        fc.value.set_files(str(proj))
        expect(rij("Project statistiek")).to_be_visible()
        s = staat()
        pm = [d for d in s.values() if d["naam"] == "Project statistiek"][0]
        dm = [d for d in s.values() if d["naam"] == "Data"][0]
        assert pm["ouder"] == 0 and dm["ouder"] == pm["id"], (pm, dm)
        namen = {(d["naam"], d["ouder"]) for d in s.values()}
        assert ("Opgave", pm["id"]) in namen and ("metingen", dm["id"]) in namen, namen
        assert not any(d["naam"] == "Thumbs" for d in s.values())
        print("ok  map uploaden, recursief")

        # 12b. Nog eens dezelfde map: de bestaande mappen worden hergebruikt.
        with pg.expect_file_chooser() as fc:
            pg.locator(".dv-upmap").click()
        fc.value.set_files(str(proj))
        # Opgave staat er al: de vraag komt, en Overslaan uploadt niets dubbel.
        expect(pg.locator(".dv-venster")).to_contain_text("staan er al")
        pg.get_by_role("button", name="Overslaan").click()
        pg.wait_for_function("() => !document.querySelector('.dv-voortgang')")
        s = staat()
        assert len([d for d in s.values() if d["naam"] == "Project statistiek"]) == 1
        assert len([d for d in s.values() if d["naam"] == "Opgave"]) == 1
        # Nog eens, nu Toch uploaden: dan staat Opgave er twee keer.
        with pg.expect_file_chooser() as fc:
            pg.locator(".dv-upmap").click()
        fc.value.set_files(str(proj))
        pg.get_by_role("button", name="Toch uploaden").click()
        pg.wait_for_function("() => !document.querySelector('.dv-voortgang')")
        expect(pg.locator(".dv-status")).to_contain_text("2 bestanden geüpload")
        assert len([d for d in staat().values() if d["naam"] == "Opgave"]) == 2
        print("ok  bestaande mappen hergebruikt, dubbele bestanden gevraagd")

        # 13. Bestanden van de computer op een map in de lijst laten vallen.
        pg.evaluate("""([sel]) => {
            const dt = new DataTransfer();
            dt.items.add(new File(['hallo'], 'Notities.txt', { type: 'text/plain' }));
            const doel = [...document.querySelectorAll('.dv-rij')].find(r => r.textContent.includes(sel));
            const b = doel.getBoundingClientRect();
            const o = { bubbles: true, cancelable: true, dataTransfer: dt, clientX: b.left + 100, clientY: b.top + b.height / 2 };
            doel.dispatchEvent(new DragEvent('dragenter', o));
            doel.dispatchEvent(new DragEvent('dragover', o));
            doel.dispatchEvent(new DragEvent('drop', o));
        }""", ["Hoofdstuk 2 Afgeleiden"])
        pg.wait_for_function("() => !document.querySelector('.dv-voortgang')")
        expect(pg.locator(".dv-status")).to_contain_text("geüpload")
        n = [d for d in staat().values() if d["naam"] == "Notities"]
        assert n and n[0]["ouder"] == 102, n
        print("ok  bestanden van de computer erin slepen")

        # 14. Knippen en plakken als het vak niet in de kopieerkiezer staat:
        # dan via het bewerkformulier.
        zet("verborgenVak=1")
        rij("Jaarplanning 5A").click()
        pg.keyboard.press("Control+x")
        rij("Hoofdstuk 2 Afgeleiden").dblclick()
        expect(pg.locator(".dv-kruimel")).to_contain_text("Hoofdstuk 2 Afgeleiden")
        pg.locator(".dv-lijst").focus()
        pg.keyboard.press("Control+v")
        expect(rij("Jaarplanning 5A")).to_be_visible()
        assert staat()[205]["ouder"] == 102 and staat()[205]["zichtbaar"] is True
        zet("verborgenVak=0")
        print("ok  knippen en plakken (terugval zonder kiezer)")

        # 15. Snelmenu op de boom: nieuwe map erin.
        knoop("Toetsen 4B").click(button="right")
        pg.locator(".dv-menu").get_by_role("menuitem", name="Nieuwe map").click()
        pg.locator(".dv-venster__invoer").fill("Herexamens")
        pg.keyboard.press("Enter")
        expect(pg.locator(".dv-status")).to_contain_text("Herexamens")
        assert [d for d in staat().values() if d["naam"] == "Herexamens"][0]["ouder"] == 104
        print("ok  snelmenu in de boom")

        # 15b. Kopiëren en plakken (Ctrl+C, Ctrl+V). Eerst in een verborgen vak:
        # dan kan het niet, en dat zegt de verkenner.
        knoop("Hoofdstuk 2 Afgeleiden").click()
        rij("Notities").click()
        pg.keyboard.press("Control+c")
        zet("verborgenVak=1")
        pg.keyboard.press("Control+v")
        expect(pg.locator(".dv-status")).to_contain_text("kopieerkiezer")
        zet("verborgenVak=0")
        # Het klembord blijft: nog eens plakken, nu lukt het, in dezelfde map.
        pg.keyboard.press("Control+v")
        expect(rij("Notities")).to_have_count(2)
        notities = [d for d in staat().values() if d["naam"] == "Notities"]
        assert len(notities) == 2 and all(d["ouder"] == 102 for d in notities), notities
        # Een map met inhoud kopiëren naar een andere map.
        knoop("Documenten").click()
        rij("Project statistiek").click()
        pg.keyboard.press("Control+c")
        rij("Toetsen 4B").dblclick()
        expect(pg.locator(".dv-kruimel")).to_contain_text("Toetsen 4B")
        pg.locator(".dv-lijst").focus()
        pg.keyboard.press("Control+v")
        expect(rij("Project statistiek")).to_be_visible()
        s = staat()
        kopie = [d for d in s.values() if d["naam"] == "Project statistiek" and d["ouder"] == 104][0]
        data = [d for d in s.values() if d["naam"] == "Data" and d["ouder"] == kopie["id"]]
        assert data and any(d["naam"] == "metingen" and d["ouder"] == data[0]["id"] for d in s.values())
        assert len([d for d in s.values() if d["naam"] == "Project statistiek"]) == 2
        print("ok  kopiëren en plakken (Ctrl+C, Ctrl+V), ook een map met inhoud")

        # 15c. Ctrl+slepen kopieert: Project statistiek in Herexamens.
        bron = rij("Project statistiek").bounding_box()
        doel = rij("Herexamens").bounding_box()
        pg.mouse.move(bron["x"] + 60, bron["y"] + bron["height"] / 2)
        pg.mouse.down()
        pg.keyboard.down("Control")
        pg.mouse.move(doel["x"] + 80, doel["y"] + doel["height"] / 2, steps=8)
        pg.mouse.up()
        pg.keyboard.up("Control")
        expect(pg.locator(".dv-status")).to_contain_text('gekopieerd naar "Herexamens"')
        s = staat()
        her = [d for d in s.values() if d["naam"] == "Herexamens"][0]
        assert any(d["naam"] == "Project statistiek" and d["ouder"] == her["id"] for d in s.values())
        assert kopie["id"] in s and s[kopie["id"]]["ouder"] == 104, "het origineel moet blijven staan"
        print("ok  kopiëren met Ctrl+slepen")

        # 15d. Infokaart bij de schakelaars.
        knoop("Hoofdstuk 1 Functies").click()
        knoop("Oplossingen hoofdstuk 1").click()
        rij("Cursus").locator(".dv-zicht").hover()
        info = pg.locator("#dv-info")
        expect(info).to_be_visible()
        expect(info).to_contain_text("Zichtbaar voor leerlingen")
        expect(info).to_contain_text('de map "Oplossingen hoofdstuk 1" erboven is verborgen')
        expect(info).to_contain_text("Klik om te verbergen")
        pg.mouse.move(5, 400)
        expect(info).to_be_hidden()
        pg.locator(".dv-schakel__label").hover()
        expect(info).to_contain_text("Verkenner staat aan")
        expect(info).to_contain_text("Ctrl+C, Ctrl+X, Ctrl+V")
        pg.mouse.move(5, 400)
        expect(info).to_be_hidden()
        print("ok  infokaart bij de schakelaars")

        if prent:
            zet("verborgenVak=0")
            knoop("Hoofdstuk 1 Functies").click()
            knoop("Oplossingen hoofdstuk 1").click()
            expect(pg.locator(".dv-rij")).to_have_count(5)
            pg.locator(".dv-rij").nth(1).click()
            pg.locator(".dv-rij").nth(1).click(button="right")
            pg.wait_for_timeout(300)
            pg.screenshot(path=prent)
            pg.keyboard.press("Escape")
            print("prent:", prent)

        # 16. Shift-selectie en meerdere tegelijk verbergen.
        knoop("Documenten").click()
        expect(pg.locator(".dv-rij").first).to_be_visible()
        pg.locator(".dv-rij").nth(0).click()
        pg.locator(".dv-rij").nth(2).click(modifiers=["Shift"])
        expect(pg.locator(".dv-rij.dv-gekozen")).to_have_count(3)
        pg.locator(".dv-rij").nth(1).click(button="right")
        pg.locator(".dv-menu").get_by_role("menuitem", name="Verbergen voor leerlingen").click()
        expect(pg.locator(".dv-rij.dv-verborgen")).to_have_count(3)
        print("ok  shift-selectie en verbergen")

        # 17. Uitzetten: de gewone pagina van Smartschool, op de huidige map.
        knoop("Hoofdstuk 2 Afgeleiden").click()
        expect(pg.locator(".dv-kruimel")).to_contain_text("Hoofdstuk 2 Afgeleiden")
        pg.locator(".dv-schakel__label").click()
        pg.wait_for_url(f"**/parentID/102/ssID/{SS}")
        expect(pg.locator("#smscMain > table")).to_be_visible()
        expect(pg.locator("#dv-verkenner")).to_be_hidden()
        print("ok  uitzetten")

        if "--log" in sys.argv:
            for x in log():
                print("   ", x)
        servfout = [x for x in log() if "fout" in x]
        assert not servfout, servfout
        assert not fouten, fouten
        ctx.close()
    shutil.rmtree(ext, ignore_errors=True)
    print("alles geslaagd")


if __name__ == "__main__":
    main()
