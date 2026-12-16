"""Afdrukcentrum op één scherm, van punt tot punt, in Chrome, tegen de nepserver.

    python test/afdrukdienst-e2e/afdrukdienst_test.py [--zichtbaar] [--prent docs/afdrukdienst.png]

Alles is verzonnen; niets bereikt het echte Smartschool. Een "bestelde"
opdracht komt in nepserver.BESTELD terecht.
"""
import datetime as dt, http.server, pathlib, re, sys, threading

from playwright.sync_api import expect, sync_playwright

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import nepserver as nep  # noqa: E402

expect.set_options(timeout=8000)
PDF = b"%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n" + b"0" * 60000


def bestand(naam="Toets breuken.pdf", soort="application/pdf", inhoud=PDF):
    return {"name": naam, "mimeType": soort, "buffer": inhoud}


def main():
    prent = sys.argv[sys.argv.index("--prent") + 1] if "--prent" in sys.argv else None
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), nep.H)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{server.server_port}/printing-center/overview"
    with sync_playwright() as p:
        br = p.chromium.launch(channel="chrome", headless="--zichtbaar" not in sys.argv)
        pg = br.new_page(viewport={"width": 1280, "height": 860}, timezone_id="Europe/Brussels")
        fouten = []
        pg.on("pageerror", lambda e: fouten.append(str(e)))
        pg.clock.set_fixed_time(dt.datetime(2027, 3, 2, 14, 0).astimezone())  # een dinsdag
        pg.goto(url)

        plus = pg.locator('[data-key="add"] button')
        venster = pg.locator(".kd-venster")
        bestel = venster.locator(".btn--primary")
        fout = venster.locator(".kd-fout")
        rij = lambda naam: venster.locator(".kd-rij", has_text=naam)  # noqa: E731
        info = venster.locator(".kd-bestand__info")

        # 1. De schakelaar staat linksboven, aan.
        schakel = pg.locator("#kd-schakel")
        expect(schakel).to_be_visible()
        doos = schakel.bounding_box()
        assert doos["x"] < 120 and doos["y"] < 120, doos
        expect(schakel.locator("input")).to_be_checked()
        print("ok  schakelaar Krijtje linksboven")

        # 2. De + opent het scherm van Krijtje, niet de drie stappen van Smartschool.
        plus.click()
        expect(venster).to_be_visible()
        expect(pg.locator(".nep-smsc")).to_have_count(0)
        expect(venster.locator(".smsc-title--1")).to_have_text("Nieuwe afdrukopdracht")
        # Voor jezelf staat bovenaan en is aangevinkt; dan Mijn groepen op naam.
        expect(venster.locator(".kd-rij").first).to_contain_text("Voor jezelf")
        expect(rij("Voor jezelf").locator("input[type=checkbox]")).to_be_checked()
        expect(venster.locator(".kd-rij .kv-rij__naam")).to_have_text(
            ["Voor jezelf", "Vakgroep wiskunde", "Wiskunde 4B", "Wiskunde 5A", "Wiskunde 10C"])
        # Aantal = het aantal leden; staat nog uit tot je aanvinkt.
        expect(rij("Wiskunde 4B").locator(".kd-aantal")).to_have_value("22")
        expect(rij("Wiskunde 4B").locator(".kd-aantal")).to_be_disabled()
        expect(rij("Wiskunde 4B").locator(".kd-aantal")).to_have_css("color", "rgb(117, 117, 117)")  # grijs
        # De printinstelling: je standaard, met een samenvatting.
        sel = venster.locator(".kd-select")
        expect(sel).to_have_value(nep.PROFIELEN[1]["id"])
        expect(sel.locator("option")).to_have_text(["Examen", "Toets recto-verso (standaard)", "Kleur, zelf"])
        expect(venster.locator(".kd-inst-uitleg")).to_have_text("A4, zwart-wit, recto-verso, nieten, door de drukkerij")
        expect(venster.locator(".kd-invoer[type=datetime-local]")).to_have_value("2027-03-03T08:00")
        print("ok  één scherm: voor jezelf bovenaan, Mijn groepen, printinstelling, leverdatum")

        # 3. Geen pdf: meteen gezegd, niets geüpload.
        venster.locator("input[type=file]").set_input_files(bestand("Toets.docx", "application/msword", b"PK"))
        expect(fout).to_contain_text("Toets.docx is geen pdf")
        assert not any(nep.UPLOADS.values())

        # 4. Een pdf kiezen: de upload loopt, en ondertussen vul je de rest in.
        nep.TRAAG[0] = 2.5
        venster.locator("input[type=file]").set_input_files(bestand())
        expect(info).to_contain_text("uploaden...")
        expect(fout).to_be_hidden()
        rij("Wiskunde 4B").locator("input[type=checkbox]").check()
        rij("Wiskunde 5A").locator("input[type=checkbox]").check()
        rij("Wiskunde 5A").locator(".kd-aantal").fill("20")
        sel.select_option(label="Examen")
        expect(venster.locator(".kd-inst-uitleg")).to_have_text("A3, zwart-wit, recto-verso, boekje, door de drukkerij")
        venster.locator(".kd-invoer[type=text]").fill("graag voor het derde uur")
        expect(bestel).to_have_text("Bestellen (43 ex.)")
        assert not nep.BESTELD
        expect(info).to_contain_text("uploaden...")  # nog altijd bezig
        # Bestellen terwijl het nog uploadt: wacht, en bestelt dan.
        bestel.click()
        expect(venster).to_contain_text("Besteld", timeout=10000)
        expect(venster).to_contain_text("43 exemplaren van Toets breuken.pdf (1 voor jou, 22 voor Wiskunde 4B, 20 voor Wiskunde 5A).")
        nep.TRAAG[0] = 0
        assert len(nep.BESTELD) == 1, nep.BESTELD
        b = nep.BESTELD[0]
        assert b["persons"] == {"includeCopyForMyself": False, "extraCopies": [], "recipients": [
            {"type": "user", "identifier": "77_1_0", "numberOfCopies": 1},
            {"type": "group", "identifier": "77_610", "numberOfCopies": 22},
            {"type": "group", "identifier": "77_612", "numberOfCopies": 20}]}, b["persons"]
        # Alleen de zichtbare instellingen, zoals Smartschools eigen venster; de verborgen niet.
        assert b["printSettings"] == [s for s in nep.PROFIELEN[0]["printSettings"] if s["isVisible"]], b["printSettings"]
        assert b["comment"] == "graag voor het derde uur"
        assert b["deliveryDate"] == "2027-03-03T08:00:00+01:00", b["deliveryDate"]
        assert [n for n, _ in nep.UPLOADS[b["uploadDir"]]] == ["Toets breuken.pdf"]
        print("ok  invullen tijdens het uploaden; bestellen wacht op de upload; geen venster achteraf")

        # 5. Sluiten herlaadt de lijst. Alleen voor jezelf, zonder groep: dat werkt ook.
        venster.locator(".btn--primary", has_text="Sluiten").click()
        pg.wait_for_load_state()
        plus.click()
        expect(sel).to_have_value(nep.PROFIELEN[0]["id"])  # de vorige keuze onthouden
        venster.locator("input[type=file]").set_input_files(bestand("Woordenlijst.pdf"))
        expect(info).to_contain_text("geüpload")
        rij("Voor jezelf").locator(".kd-aantal").fill("3")
        bestel.click()
        expect(venster).to_contain_text("3 exemplaren van Woordenlijst.pdf (3 voor jou).")
        assert nep.BESTELD[1]["persons"]["recipients"] == [{"type": "user", "identifier": "77_1_0", "numberOfCopies": 3}]
        print("ok  alleen voor jezelf, zonder groep")

        # 6. Niemand gekozen: een duidelijke zin, niets besteld.
        venster.locator(".btn--primary", has_text="Sluiten").click()
        pg.wait_for_load_state()
        plus.click()
        venster.locator("input[type=file]").set_input_files(bestand("Leeg.pdf"))
        rij("Voor jezelf").locator("input[type=checkbox]").uncheck()
        bestel.click()
        expect(fout).to_have_text("Kies voor wie: jezelf, een klas, een groep of een leerling.")
        rij("Vakgroep wiskunde").locator("input[type=checkbox]").check()
        expect(rij("Vakgroep wiskunde").locator(".kd-aantal")).to_have_value("7")
        expect(bestel).to_have_text("Bestellen (7 ex.)")
        assert len(nep.BESTELD) == 2
        # Annuleren: niets besteld.
        venster.locator(".btn--neutral", has_text="Annuleren").click()
        expect(venster).to_have_count(0)
        assert len(nep.BESTELD) == 2
        print("ok  niemand gekozen: foutzin; annuleren bestelt niets")


        # 7. De schakelaar uit: Smartschools eigen venster, en dat blijft zo na herladen.
        schakel.locator("label").click()
        plus.click()
        expect(pg.locator(".nep-smsc")).to_be_visible()
        expect(venster).to_have_count(0)
        pg.reload()
        expect(schakel.locator("input")).not_to_be_checked()
        schakel.locator("label").click()
        print("ok  schakelaar uit: het gewone venster van Smartschool")

        # 7b. Heel het scherm neemt een pdf aan, met Smartschools sleepvlak.
        def sleep(selector, naam, loslaten=True):
            pg.evaluate("""([sel, naam, los]) => {
                const dt = new DataTransfer();
                dt.items.add(new File(["%PDF-1.4\\n%%EOF\\n"], naam, { type: "application/pdf" }));
                const doel = document.querySelector(sel);
                for (const t of ["dragenter", "dragover"]) doel.dispatchEvent(new DragEvent(t, { bubbles: true, cancelable: true, dataTransfer: dt }));
                if (los) doel.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: dt }));
            }""", [selector, naam, loslaten])
        vlak = pg.locator(".kd-sleepvlak")
        sleep("table", "Herhaling.pdf", loslaten=False)
        expect(vlak).to_be_visible()
        expect(vlak).to_have_text("Bestand hier loslaten om te uploaden.")
        pg.evaluate("document.querySelector('table').dispatchEvent(new DragEvent('dragleave', {bubbles: true, dataTransfer: new DataTransfer()}))")
        # (een dragleave zonder bestanden telt niet; loslaten ruimt op)
        sleep("table", "Herhaling.pdf")
        expect(vlak).to_have_count(0)
        expect(venster.locator(".kd-bestand__naam")).to_have_text("Herhaling.pdf")
        expect(venster.locator(".kd-bestand")).to_have_class(re.compile("kd-bestand--klaar"))
        # In het venster: loslaten op de achtergrond voegt een bestand toe; weghalen kan.
        sleep(".kv-achter", "Herhaling versie 2.pdf")
        expect(venster.locator(".kd-bestand__naam")).to_have_text(["Herhaling.pdf", "Herhaling versie 2.pdf"])
        venster.locator(".kd-bestand__weg").first.click()
        expect(venster.locator(".kd-bestand__naam")).to_have_text("Herhaling versie 2.pdf")
        expect(info).to_contain_text("geüpload")
        pg.keyboard.press("Escape")
        # Schakelaar uit: dan doet slepen niets.
        schakel.locator("label").click()
        sleep("table", "Herhaling.pdf", loslaten=False)
        expect(vlak).to_have_count(0)
        schakel.locator("label").click()
        assert len(nep.BESTELD) == 2
        print("ok  heel het scherm neemt een pdf aan, met het sleepvlak van Smartschool")

        # 8. Hetzelfde venster vanaf de printerknop bij een document (afdrukken/afdruk.js
        #    roept dit op): het bestand wordt opgehaald en meteen geüpload.
        doc = "/Documents/Download/Index/htm/0/courseID/4242/docID/{}/ssID/77"
        pg.evaluate("u => KrijtjeAfdrukVenster.open({naam: 'Cursus', url: u})", doc.format(201))
        expect(venster.locator(".kd-bestand__naam")).to_have_text("Cursus hoofdstuk 1.pdf")
        expect(info).to_contain_text("geüpload")
        expect(rij("Voor jezelf").locator("input[type=checkbox]")).to_be_focused()  # vorige keer uitgevinkt
        pg.keyboard.press("Escape")
        expect(venster).to_have_count(0)
        # Een Word-bestand: de afdrukdienst neemt alleen pdf's.
        pg.evaluate("u => KrijtjeAfdrukVenster.open({naam: 'Oefeningen', url: u})", doc.format(202))
        expect(fout).to_have_text("Oefeningen.docx is geen pdf. De afdrukdienst neemt alleen pdf-bestanden.")
        expect(venster.locator(".kd-drop")).to_be_visible()
        pg.keyboard.press("Escape")
        assert len(nep.BESTELD) == 2
        print("ok  hetzelfde venster vanaf een document: ophalen, uploaden; geen pdf geweigerd")

        # 9. De verbinding valt weg na Bestellen: de opdracht ging wel door.
        # Krijtje ziet ze in de lijst en bestelt niet zomaar een tweede keer.
        plus.click()
        venster.locator("input[type=file]").set_input_files(bestand("Weg.pdf"))
        expect(info).to_contain_text("geüpload")
        rij("Voor jezelf").locator("input[type=checkbox]").check()
        nep.FOUT_NA_BESTELLEN[0] = True
        bestel.click()
        expect(fout).to_contain_text("misschien is ze toch besteld")
        nep.FOUT_NA_BESTELLEN[0] = False
        assert len(nep.BESTELD) == 3
        vragen = []
        pg.once("dialog", lambda d: (vragen.append(d.message), d.dismiss()))
        bestel.click()
        pg.wait_for_timeout(500)
        assert vragen and "Misschien is deze opdracht al besteld" in vragen[0], vragen
        assert len(nep.BESTELD) == 3
        pg.once("dialog", lambda d: d.accept())
        bestel.click()
        expect(venster).to_contain_text("Besteld")
        assert len(nep.BESTELD) == 4
        print("ok  fout na bestellen: geen tweede opdracht zonder te vragen")

        # 10. Zoeken naar een andere klas of leerling, onder Mijn groepen.
        venster.locator(".btn--primary", has_text="Sluiten").click()
        pg.wait_for_load_state()
        plus.click()
        venster.locator("input[type=file]").set_input_files(bestand("Remediëring.pdf"))
        expect(info).to_contain_text("geüpload")
        expect(rij("Wiskunde 4B")).to_have_count(1)
        zoekveld = venster.locator(".kd-zoek__veld")
        treffer = venster.locator(".kd-treffer")
        assert zoekveld.bounding_box()["y"] > rij("Wiskunde 10C").bounding_box()["y"]
        # De tekst begint naast het vergrootglas, en de focusrand en de velden
        # blijven van de rand van het scrollende deel (waar de schuifbalk staat).
        assert zoekveld.evaluate("e => getComputedStyle(e).paddingLeft") == "28px"
        pg.set_viewport_size({"width": 1280, "height": 480})
        zoekveld.focus()
        ruimte = zoekveld.evaluate("e => { const l = e.closest('.kv-lijf'), a = l.getBoundingClientRect(), b = e.getBoundingClientRect();"
                                   " return [b.left - a.left, a.left + l.clientWidth - b.right, l.scrollWidth - l.clientWidth, l.scrollHeight - l.clientHeight]; }")
        assert ruimte[0] >= 4 and ruimte[1] >= 4 and ruimte[2] == 0 and ruimte[3] > 0, ruimte
        if prent:
            pg.screenshot(path=prent.replace(".png", "-laag.png"))
        pg.set_viewport_size({"width": 1280, "height": 860})
        zoekveld.fill("4b")
        expect(treffer).to_have_text(["4B", "LK 4B", "Wiskunde 4B"])  # klassen eerst
        # Enter kiest de eerste, en bestelt nooit.
        zoekveld.press("Enter")
        gekozen = venster.locator(".kd-zoek__gekozen .kd-rij")
        expect(gekozen).to_have_count(1)
        expect(gekozen.locator(".kd-aantal")).to_have_value("21")
        expect(gekozen.locator("input[type=checkbox]")).to_be_checked()
        expect(treffer).to_have_count(0)
        zoekveld.press("Enter")
        assert len(nep.BESTELD) == 4
        # Een van je Mijn groepen: die rij wordt aangevinkt, geen tweede.
        zoekveld.fill("wiskunde 4")
        treffer.click()
        expect(rij("Wiskunde 4B")).to_have_count(1)
        expect(rij("Wiskunde 4B").locator("input[type=checkbox]")).to_be_checked()
        rij("Wiskunde 4B").locator("input[type=checkbox]").uncheck()
        # Een leerling: een exemplaar. Jezelf staat al bovenaan en komt niet in de treffers.
        zoekveld.fill("peeters")
        expect(venster.locator(".kd-zoek__treffers")).to_contain_text('Niets gevonden voor "peeters".')
        zoekveld.fill("claes")
        treffer.click()
        expect(gekozen).to_have_count(2)
        expect(rij("Claes Bram").locator(".kd-aantal")).to_have_value("1")
        rij("Voor jezelf").locator("input[type=checkbox]").uncheck()
        expect(bestel).to_have_text("Bestellen (22 ex.)")
        if prent:
            zoekveld.fill("4b")
            expect(treffer).to_have_count(3)
            venster.locator(".kd-zoek").scroll_into_view_if_needed()
            pg.screenshot(path=prent.replace(".png", "-zoeken.png"), clip={"x": 0, "y": 0, "width": 1280, "height": 860})
            zoekveld.fill("")
        # 11. Smartschool weigert: de reden, het venster blijft open, niets besteld.
        nep.UITZONDERING[0] = ("invalid_print_setting_value", False)
        bestel.click()
        expect(fout).to_have_text("Het afdrukcentrum weigerde de opdracht, er is niets besteld. Ongeldige waarde voor een afdrukinstelling.")
        assert len(nep.BESTELD) == 4
        # Besteld met een waarschuwing: besteld, mét de reden.
        nep.UITZONDERING[0] = ("print_setting_value_is_not_visible", True)
        bestel.click()
        expect(venster).to_contain_text("22 exemplaren van Remediëring.pdf (21 voor 4B, 1 voor Claes Bram).")
        expect(venster.locator(".kv-fout")).to_contain_text("Een afdrukinstelling is niet zichtbaar.")
        nep.UITZONDERING[0] = None
        assert nep.BESTELD[4]["persons"]["recipients"] == [
            {"type": "group", "identifier": "77_620", "numberOfCopies": 21}, {"type": "user", "identifier": "77_700_0", "numberOfCopies": 1}]
        venster.locator(".btn--primary", has_text="Sluiten").click()
        pg.wait_for_load_state()
        print("ok  zoeken naar klas en leerling; de reden van Smartschool bij een weigering")

        # 12. Een nieuwe printinstelling maken, zonder het venster te verlaten.
        plus.click()
        venster.locator("input[type=file]").set_input_files(bestand("Nieuw.pdf"))
        expect(info).to_contain_text("geüpload")
        rij("Voor jezelf").locator("input[type=checkbox]").check()
        sel.select_option(label="Examen")
        venster.locator(".kd-inst-nieuw").click()
        profiel = venster.locator(".kd-profiel")
        veld = lambda naam: profiel.locator(".kv-veld", has_text=naam).locator("select")  # noqa: E731
        expect(veld("Papierformaat")).to_have_value("A3")  # vertrekt van wat gekozen stond
        expect(profiel.locator(".kd-profiel__velden .kv-veld")).to_have_count(7)  # alleen de zichtbare
        # Half ingevuld bestellen kan niet; Enter in de naam bestelt nooit.
        bestel.click()
        expect(venster.locator("> form > .kd-fout, .kd-lijf > .kd-fout").last).to_contain_text("Bewaar eerst je nieuwe printinstelling")
        profiel.locator("input[type=text]").press("Enter")
        expect(profiel.locator(".kd-fout")).to_have_text("Geef je printinstelling een naam.")
        profiel.locator("input[type=text]").fill("A4 in kleur")
        veld("Papierformaat").select_option(label="A4")
        veld("Kleur").select_option(label="Kleur")
        veld("Boekje").select_option(label="Nee")
        if prent:
            profiel.scroll_into_view_if_needed()
            pg.screenshot(path=prent.replace(".png", "-profiel.png"), clip={"x": 0, "y": 0, "width": 1280, "height": 860})
        profiel.locator("input[type=text]").press("Enter")
        expect(profiel).to_be_hidden()
        assert len(nep.BESTELD) == 5
        expect(sel.locator("option:checked")).to_have_text("A4 in kleur")
        expect(venster.locator(".kd-inst-uitleg")).to_have_text("A4, kleur, recto-verso, door de drukkerij")
        bestel.click()
        expect(venster).to_contain_text("1 exemplaar van Nieuw.pdf")
        besteld = {s["id"]: s["value"] for s in nep.BESTELD[5]["printSettings"]}
        assert (besteld["paper-format"], besteld["color"], besteld["booklet"], len(besteld)) == ("A4", "color", "no", 7), besteld
        venster.locator(".btn--primary", has_text="Sluiten").click()
        pg.wait_for_load_state()
        print("ok  een nieuwe printinstelling maken en ermee bestellen")

        # 13. Een klik ergens op de rij vinkt aan en weer uit, ook op het aantal dat nog uit staat.
        plus.click()
        for naam in ("Voor jezelf", "Wiskunde 4B"):
            vak = rij(naam).locator("input[type=checkbox]")
            for plek in (".kv-rij__naam", ".kd-vink"):
                was = vak.is_checked()
                rij(naam).locator(plek).click()
                expect(vak).to_be_checked(checked=not was)
        rij("Voor jezelf").locator("input[type=checkbox]").uncheck()
        b = rij("Wiskunde 4B").locator(".kd-aantal").bounding_box()
        pg.mouse.click(b["x"] + 20, b["y"] + b["height"] / 2)
        expect(rij("Wiskunde 4B").locator("input[type=checkbox]")).to_be_checked()
        pg.mouse.click(b["x"] + 20, b["y"] + b["height"] / 2)  # nu is het een gewoon veld
        expect(rij("Wiskunde 4B").locator("input[type=checkbox]")).to_be_checked()
        print("ok  heel de rij is aanklikbaar")

        # 14. Meerdere bestanden: elk een eigen opdracht, en geen dubbele van een tweede poging.
        drie = [bestand("Bundel 1.pdf"), bestand("Bundel 2.pdf"), bestand("Bundel 3.pdf")]
        kiezer = venster.locator("input[type=file]")
        kiezer.set_input_files([*drie, bestand("Notities.docx", "application/msword", b"PK")])
        expect(fout).to_have_text("Notities.docx is geen pdf. De afdrukdienst neemt alleen pdf-bestanden.")
        expect(venster.locator(".kd-bestand--klaar")).to_have_count(3)
        expect(bestel).to_have_text("Bestellen (3 × 22 ex.)")
        if prent:
            venster.locator(".kv-lijf").evaluate("e => { e.scrollTop = 0; }")
            pg.screenshot(path=prent.replace(".png", "-meer.png"))
        voor = len(nep.BESTELD)
        nep.WEIGER_NA[0] = voor + 1  # het tweede wordt geweigerd
        bestel.click()
        expect(fout).to_contain_text("weigerde de opdracht van Bundel 2.pdf")
        expect(fout).to_contain_text("Wel besteld: Bundel 1.pdf.")
        expect(bestel).to_have_text("Bestellen (2 × 22 ex.)")
        assert len(nep.BESTELD) == voor + 1
        nep.WEIGER_NA[0] = None
        bestel.click()
        expect(venster).to_contain_text("22 exemplaren van elk van deze 2 bestanden (22 voor Wiskunde 4B).")
        expect(venster.locator(".kd-besteld li")).to_have_text(["Bundel 2.pdf", "Bundel 3.pdf"])
        assert len(nep.BESTELD) == voor + 3
        assert len({b["uploadDir"] for b in nep.BESTELD[voor:]}) == 3
        venster.locator(".btn--primary", has_text="Sluiten").click()
        pg.wait_for_load_state()
        # Twee bestanden samen op de pagina loslaten.
        pg.evaluate("""() => { const dt = new DataTransfer();
          for (const n of ['A.pdf', 'B.pdf']) dt.items.add(new File(['%PDF'], n, { type: 'application/pdf' }));
          for (const t of ['dragenter', 'drop']) document.querySelector('table').dispatchEvent(new DragEvent(t, { bubbles: true, cancelable: true, dataTransfer: dt })); }""")
        expect(venster.locator(".kd-bestand__naam")).to_have_text(["A.pdf", "B.pdf"])
        expect(venster.locator(".kd-bestand--klaar")).to_have_count(2)
        pg.keyboard.press("Escape")
        print("ok  meerdere bestanden: elk een opdracht, na een weigering alleen de rest")

        if prent:
            # Voor de README: alles ingevuld terwijl het bestand nog uploadt.
            nep.TRAAG[0] = 30
            plus.click()
            venster.locator("input[type=file]").set_input_files(bestand("Toets breuken.pdf"))
            rij("Voor jezelf").locator("input[type=checkbox]").check()
            rij("Wiskunde 4B").locator("input[type=checkbox]").check()
            expect(rij("Wiskunde 4B").locator(".kd-aantal")).to_have_value("22")
            venster.locator(".kd-invoer[type=text]").fill("graag voor het derde uur")
            sel.select_option(label="Toets recto-verso (standaard)")
            pg.wait_for_timeout(500)
            pg.evaluate("document.querySelector('.kd-bestand__balk').value = 0.6")
            pg.screenshot(path=prent, clip={"x": 0, "y": 0, "width": 1280, "height": 860})
            print("prent", prent)
            # En het sleepvlak: een pdf boven het afdrukcentrum.
            pg.keyboard.press("Escape")
            nep.TRAAG[0] = 0
            sleep("table", "Toets breuken.pdf", loslaten=False)
            expect(vlak).to_be_visible()
            tweede = prent.replace(".png", "-slepen.png")
            pg.screenshot(path=tweede, clip={"x": 0, "y": 0, "width": 1280, "height": 560})
            print("prent", tweede)

        assert not fouten, fouten
        br.close()
    print("afdrukdienst e2e: alles in orde")


if __name__ == "__main__":
    main()
