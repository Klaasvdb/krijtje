"""Reserveren van punt tot punt, in Chrome, tegen de nepserver.

    python test/reserveren-e2e/reserveren_test.py [--prent docs/reserveren.png]

Alles is verzonnen; niets bereikt het echte Smartschool.
"""
import datetime as dt, http.server, pathlib, sys, threading

from playwright.sync_api import expect, sync_playwright

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import nepserver as nep  # noqa: E402

DI = nep.VANDAAG = dt.date(2027, 3, 2)  # een dinsdag
nep.voorbeeld(DI - dt.timedelta(1))
expect.set_options(timeout=8000)


def schrijf(actie):
    return [p for a, p in nep.LOGBOEK if a == actie]


def main():
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), nep.H)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{server.server_port}/?module=Reservation"
    with sync_playwright() as p:
        br = p.chromium.launch(channel="chrome")
        pg = br.new_page(viewport={"width": 1280, "height": 800}, timezone_id="Europe/Brussels")
        fouten = []
        pg.on("pageerror", lambda e: fouten.append(str(e)))
        pg.clock.set_fixed_time(dt.datetime(2027, 3, 2, 8, 40).astimezone())
        pg.goto(url)

        def cel(iso, item, uur):
            """De cel van een blok, gezocht via wat het script eraan hangt."""
            h = pg.evaluate_handle("""([iso, b]) => [...document.querySelectorAll("#kr-res td")].find(
                (t) => t.krCel && t.krCel.x.d.iso === iso && t.krCel.blok === b)""", [iso, f"77_{item}_{uur}"]).as_element()
            assert h, f"geen cel voor {iso} {item} {uur}"
            return h

        def dicht(iso, item):
            return pg.evaluate("""([iso, b]) => { const t = [...document.querySelectorAll("#kr-res td.kr-dicht")].find(
                (t) => t.krCel.x.d.iso === iso && t.krCel.blok === b); return t ? t.textContent : ""; }""", [iso, f"77_{item}"])

        def klasse(iso, item, uur):
            return cel(iso, item, uur).get_attribute("class")

        def sleep(van, naar):
            van.scroll_into_view_if_needed()
            a, b = van.bounding_box(), naar.bounding_box()
            pg.mouse.move(a["x"] + 8, a["y"] + 8); pg.mouse.down()
            pg.mouse.move(b["x"] + 8, b["y"] + 8, steps=8); pg.mouse.up()

        dag = pg.locator(".kr-dag span")
        expect(dag.nth(0)).to_have_text("dinsdag 2 maart (vandaag)")
        expect(dag.nth(3)).to_have_text("vrijdag 5 maart")
        expect(pg.locator("#reservation")).to_be_hidden()
        print("ok  de tabel staat er, de gewone weergave is weg")

        voor = dag.count()
        for _ in range(6):
            pg.locator(".kr-res-rol").evaluate("(e) => { e.scrollTop = e.scrollHeight; }")
            pg.wait_for_timeout(350)
        assert dag.count() > voor + 3, dag.count()
        namen = dag.all_inner_texts()
        assert len(set(namen)) == len(namen) and not any("zaterdag" in n or "zondag" in n for n in namen), namen
        pg.locator(".kr-res-rol").evaluate("(e) => { e.scrollTop = 0; }")
        print(f"ok  scrollen laadt volgende dagen ({voor} -> {dag.count()})")

        assert "minimaal 1 dag" in dicht("2027-03-02", 601), "bakfiets: een dag vooruit"
        assert "Defect" in dicht("2027-03-03", 206)
        assert pg.locator(".kr-defect .kr-naam").all_inner_texts() == ["Lokaal B 1.3"]
        assert "kr-oud" not in klasse("2027-03-02", 205, 11), "8.40 uur: het eerste uur loopt nog"
        assert pg.locator(".kr-klok").inner_text() == "08:40"
        assert "kr-blok" in klasse("2027-03-03", 203, 15)
        assert "kr-mijn" in klasse("2027-03-03", 301, 16)
        print("ok  defect, limiet, geblokkeerd en eigen reserveringen")

        bezet = next(b for b in nep.ander("2027-03-03") if b[0] < 400)
        cel("2027-03-03", *bezet).hover()
        expect(pg.locator(".kr-res-tip")).to_contain_text(nep.ander("2027-03-03")[bezet])
        assert "Voorbeeldschool" not in pg.locator(".kr-res-tip").inner_text()
        # Een vrij vak is leeg, een bezet vak toont de initialen.
        initialen = "".join(w[0] for w in nep.ander("2027-03-03")[bezet].split())
        pg.wait_for_function("""([iso, b, tekst]) => [...document.querySelectorAll("#kr-res td.kr-ander")].some(
            (t) => t.krCel.x.d.iso === iso && t.krCel.blok === b && t.textContent === tekst)""", arg=["2027-03-03", f"77_{bezet[0]}_{bezet[1]}", initialen])
        assert pg.evaluate("""[...document.querySelectorAll("#kr-res td.kr-vrij")].every((t) => t.textContent === "" || t.krCel.rest < +t.krCel.item.classcapacity)""")
        print("ok  erover gaan toont wie er zit")

        # Favorieten: de ster bewaart bij Smartschool, de schakelaar zet ze links of niet.
        kolom = pg.locator(".kr-naam")
        oud = kolom.all_inner_texts()
        for naam in ("Studio 1", "Schoolfiets"):
            pg.get_by_role("button", name=f"{naam} als favoriet").click()
            expect(kolom.filter(has_text=naam).first).to_be_attached()
            expect(pg.get_by_role("button", name=f"{naam} als favoriet")).to_have_attribute("aria-pressed", "true")
        assert [x["favorited"] for x in schrijf("savefavoriteswindow")] == ["item_77_301|", "item_77_301|item_77_501|"]
        expect(kolom.nth(0)).to_have_text("Studio 1")
        expect(kolom.nth(1)).to_have_text("Schoolfiets")
        assert kolom.count() == len(oud)
        pg.reload()
        expect(kolom.nth(0)).to_have_text("Studio 1")
        expect(dag.nth(3)).to_be_attached()
        assert pg.locator("td.kr-mijn").first.evaluate("(t) => t.krCel.item.name") in ("Studio 1", "Tabletkoffer")
        # Elke cel staat recht onder de kop van haar item.
        assert pg.evaluate("""[...document.querySelectorAll("#kr-res td")].filter((t) => t.krCel).every((t) => {
            const k = [...document.querySelectorAll(".kr-item")].find((x) => x.querySelector(".kr-naam").textContent === t.krCel.item.name);
            return Math.abs(k.getBoundingClientRect().left - t.getBoundingClientRect().left) < 1; })""")
        knop = pg.get_by_role("button", name="Favorieten vooraan")
        knop.click()
        assert kolom.all_inner_texts() == oud
        knop.click()
        nep.VOORKEUR[0] = "1"
        pg.get_by_role("button", name="Bibliotheek als favoriet").click()
        expect(pg.locator(".kr-res-melding")).to_contain_text("automatisch")
        assert len(schrijf("savefavoriteswindow")) == 2, "bij automatische favorieten schrijft Krijtje niets"
        print("ok  favorieten links, aan en uit, en onthouden")

        # Slepen over twee uur op woensdag, een uur op donderdag erbij: per dag een aanroep.
        vrij = lambda iso, item, *u: all((item, x) not in nep.ander(iso) | {b: 1 for b in nep.van_mij(iso)} for x in u)
        a = next((i, u, v) for i in (202, 204, 205, 207) for u, v in ((11, 12), (12, 13), (13, 14), (16, 17)) if vrij("2027-03-03", i, u, v))
        b = next(u for u in (11, 12, 13, 14, 16) if vrij("2027-03-04", a[0], u))
        sleep(cel("2027-03-03", a[0], a[1]), cel("2027-03-03", a[0], a[2]))
        cel("2027-03-04", a[0], b).click()
        assert not schrijf("savenew"), "kiezen mag niets schrijven"
        expect(pg.locator(".kr-res-balk .kr-hoofd")).to_have_text("Reserveer 3 uren")
        pg.get_by_label("Toelichting").fill("4B <b>toets</b> & zo")
        if "--prent" in sys.argv:
            cel("2027-03-03", *bezet).hover()
            pg.get_by_label("Toelichting").fill("4B, herhaling")
            pg.wait_for_timeout(500)
            pg.locator(".kr-res-melding").evaluate("(e) => { e.hidden = true; }")
            pg.screenshot(path=sys.argv[sys.argv.index("--prent") + 1])
            pg.get_by_label("Toelichting").fill("4B <b>toets</b> & zo")
        pg.locator(".kr-res-balk .kr-hoofd").click()
        expect(pg.locator(".kr-res-melding")).to_have_text("3 uren gereserveerd.")
        s = schrijf("savenew")
        assert [x["selectedblocks"] for x in s] == [f"77_{a[0]}_{a[1]}|77_{a[0]}_{a[2]}", f"77_{a[0]}_{b}"], s
        assert s[0]["date"] == str(nep.unix(dt.date(2027, 3, 3))) and s[0]["groupID"] == "0" and s[0]["mode"] == "new"
        assert s[0]["comments"] == "4B <b>toets</b> & zo"
        assert "kr-mijn" in klasse("2027-03-03", a[0], a[2])
        expect(pg.locator(".kr-res-balk")).to_be_hidden()
        print("ok  slepen en reserveren, een aanroep per dag")

        # Annuleren: eerst het venster, dan pas de aanroep, met het echte groupID.
        cel("2027-03-03", 301, 16).click()
        expect(pg.locator("dialog")).to_contain_text("5e uur en 6e uur")
        expect(pg.locator("dialog")).to_contain_text("Online les")
        assert not schrijf("deletereservation")
        pg.get_by_role("button", name="Annuleer reservering").click()
        expect(pg.locator(".kr-res-melding")).to_have_text("Reservering geannuleerd.")
        assert schrijf("deletereservation") == [{"date": "2027-03-03", "groupID": "5001"}], schrijf("deletereservation")
        assert "kr-mijn" not in klasse("2027-03-03", 301, 17)
        print("ok  annuleren, na bevestiging")

        # Een conflict: de melding van Smartschool, en de keuze blijft staan.
        nep.WEIGER.append("<b>Lokaal</b> is al bezet")
        cel("2027-03-03", a[0], next(u for u in (19, 18, 17, 14) if vrij("2027-03-03", a[0], u))).click()
        pg.locator(".kr-res-balk .kr-hoofd").click()
        expect(pg.locator(".kr-res-melding")).to_contain_text("woensdag 3 maart: Lokaal is al bezet")
        expect(pg.locator(".kr-res-balk")).to_be_visible()
        pg.get_by_role("button", name="Wis keuze").click()
        print("ok  een weigering komt in beeld")

        # Hoogstens twee uur per dag op Studio 2.
        v = [u[0] for u in nep.UREN if vrij("2027-03-05", 302, u[0])][:3]
        for u in v:
            cel("2027-03-05", 302, u).click()
        expect(pg.locator(".kr-res-balk .kr-hoofd")).to_have_text("Reserveer 2 uren")
        pg.get_by_role("button", name="Wis keuze").click()
        # Schoolfietsen: vraag hoeveel.
        cel("2027-03-04", 501, 13).click()
        pg.get_by_label("Aantal Schoolfiets").fill("3")
        pg.locator(".kr-res-balk .kr-hoofd").click()
        expect(pg.locator(".kr-res-melding")).to_have_text("1 uur gereserveerd.")
        assert schrijf("savenew")[-1]["resecapa"] == '{"77_501":3}'
        print("ok  grens per dag, en hoeveel stuks")

        n = pg.locator(".kr-item").count()
        pg.get_by_role("button", name="Lokalen", exact=False).nth(1).click()
        assert pg.locator(".kr-item").count() == n - 6  # zeven lokalen worden een smalle kolom
        pg.get_by_role("button", name="Lokalen", exact=False).nth(1).click()
        pg.get_by_label("Ga naar een datum").fill("2027-03-27")  # zaterdag
        expect(dag.nth(0)).to_have_text("maandag 29 maart")
        expect(pg.locator(".kr-dag").nth(4)).to_be_attached()
        assert "21 dagen" in dicht("2027-03-30", 101)
        pg.get_by_role("button", name="Vandaag").click()
        expect(dag.nth(0)).to_have_text("dinsdag 2 maart (vandaag)")
        print("ok  dichtklappen, naar een datum, en terug naar vandaag")

        pg.get_by_role("button", name="Gewone weergave").click()
        expect(pg.locator("#reservation")).to_be_visible()
        pg.reload()
        expect(pg.locator("#reservation")).to_be_visible()
        pg.get_by_role("button", name="Weergave van Krijtje").click()
        expect(dag.nth(0)).to_be_visible()
        nep.AAN[0] = "false"
        pg.reload()
        pg.wait_for_timeout(300)
        assert pg.locator("#kr-res").count() == 0
        print("ok  gewone weergave, en uitgezet in het menu")
        assert not fouten, fouten
        br.close()


main()
