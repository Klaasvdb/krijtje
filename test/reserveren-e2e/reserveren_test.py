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
            # Zet de bovenste van de twee dagen bovenaan, zodat beide cellen in beeld zijn.
            van.evaluate("""(t, u) => { if (u.compareDocumentPosition(t) & 4) t = u; const r = document.querySelector(".kr-res-rol"), k = r.querySelector("thead");
                r.scrollTop += t.closest("tbody").getBoundingClientRect().top - r.getBoundingClientRect().top - k.offsetHeight; }""", naar)
            pg.wait_for_timeout(150)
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

        # De klassen uit de Planner staan bij de lesuren; een vergadering niet.
        expect(pg.locator(".kr-les").nth(2)).to_have_text("4B")
        assert pg.locator(".kr-les").nth(0).inner_text() == ""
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

        # Klik op een uur: wat dan niet vrij is, wordt vaag, ook in de kop. Nog een uur: vrij op beide.
        def vaag():
            return set(pg.evaluate("""[...document.querySelectorAll(".kr-item.kr-mat .kr-naam")].map((e) => e.textContent)"""))

        def niet_vrij(*u):
            return {nep.ITEMS[i][0] for i in nep.ITEMS for x in u if pg.evaluate("""([i, u]) => [...document.querySelectorAll("#kr-res td")].some((t) => t.krCel &&
                t.krCel.x.d.iso === "2027-03-03" && t.krCel.item.itemID === i && (!t.krCel.uur || t.krCel.uur.hourID === u) && !["vrij", "mijn"].includes(t.krCel.soort))""", [str(i), str(x)])}
        woensdag = pg.locator("#kr-res tbody").nth(1)
        woensdag.locator(".kr-uurknop").nth(0).click()
        assert vaag() == niet_vrij(11) and "Lokaal B 1.3" in vaag() and len(vaag()) < len(nep.ITEMS)
        woensdag.locator(".kr-uurknop").nth(2).click()
        assert vaag() == niet_vrij(11, 13)
        woensdag.locator(".kr-uurknop").nth(0).click()
        woensdag.locator(".kr-uurknop").nth(2).click()
        assert not vaag()
        print("ok  wat is er vrij op dit uur, en je eigen lessen")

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
            pg.locator(".kr-res-rol").evaluate("(e) => { e.scrollTop = 0; }")
            pg.mouse.move(5, 5)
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

        # Verplaatsen binnen de dag: de twee uren samen, met bewerken van dezelfde reservering.
        def ververst():
            pg.wait_for_timeout(300)

        def vrij_paar(iso, *items):
            p = [u[0] for u in nep.UREN]
            return next((i, p[n], p[n + 1]) for i in items for n in range(len(p) - 1) if vrij(iso, i, p[n], p[n + 1]))
        pg.set_viewport_size({"width": 1280, "height": 1100})
        n_save = len(schrijf("savenew"))
        doel = vrij_paar("2027-03-03", 302)
        sleep(cel("2027-03-03", 301, 16), cel("2027-03-03", doel[0], doel[1]))
        expect(pg.locator("dialog")).to_contain_text("Reservering verplaatsen?")
        expect(pg.locator("dialog")).to_contain_text("5e uur en 6e uur")
        pg.get_by_role("button", name="Laat staan").click()
        assert len(schrijf("savenew")) == n_save, "zonder bevestiging schrijft verplaatsen niets"
        ververst()
        sleep(cel("2027-03-03", 301, 16), cel("2027-03-03", doel[0], doel[1]))
        pg.get_by_role("button", name="Verplaats", exact=True).click()
        expect(pg.locator(".kr-res-melding")).to_have_text("Reservering verplaatst.")
        laatste = schrijf("savenew")[-1]
        assert (laatste["mode"], laatste["groupID"], laatste["date"], laatste["comments"]) == ("edit", "5001", "2027-03-03", "Online les"), laatste
        assert nep.MIJN[5001]["blokken"] == {(302, doel[1]), (302, doel[2])}
        # Terug op zijn plaats, en dan naar een andere dag en weer terug: eerst de nieuwe, dan de oude weg.
        ververst()
        sleep(cel("2027-03-03", 302, doel[1]), cel("2027-03-03", 301, 16))
        pg.get_by_role("button", name="Verplaats", exact=True).click()
        pg.wait_for_function("""() => [...document.querySelectorAll("td.kr-mijn")].some((t) => t.krCel.x.d.iso === "2027-03-03" && t.krCel.blok === "77_301_16")""")
        ververst()
        vr = vrij_paar("2027-03-04", 301)
        sleep(cel("2027-03-03", 301, 16), cel("2027-03-04", 301, vr[1]))
        pg.get_by_role("button", name="Verplaats", exact=True).click()
        pg.wait_for_function("""(b) => [...document.querySelectorAll("td.kr-mijn")].some((t) => t.krCel.x.d.iso === "2027-03-04" && t.krCel.blok === b)
            && ![...document.querySelectorAll("td.kr-mijn")].some((t) => t.krCel.x.d.iso === "2027-03-03" && t.krCel.blok === "77_301_16")""", arg=f"77_301_{vr[1]}")
        assert 5001 not in nep.MIJN and [a for a, _ in nep.LOGBOEK if a in ("savenew", "deletereservation")][-2:] == ["savenew", "deletereservation"]
        # Weigert Smartschool de nieuwe, dan blijft de oude staan.
        ververst()
        nep.WEIGER.append("Dat mag niet")
        n_weg = len(schrijf("deletereservation"))
        sleep(cel("2027-03-04", 301, vr[1]), cel("2027-03-03", 301, 16))
        pg.get_by_role("button", name="Verplaats", exact=True).click()
        expect(pg.locator(".kr-res-melding")).to_have_text("Dat mag niet")
        assert len(schrijf("deletereservation")) == n_weg and "kr-mijn" in klasse("2027-03-04", 301, vr[1])
        # Op een bezet vak loslaten: niets.
        sleep(cel("2027-03-04", 301, vr[1]), cel("2027-03-03", bezet[0], bezet[1]))
        expect(pg.locator(".kr-res-melding")).to_contain_text("niet vrij")
        nep.LOGBOEK[:] = [x for x in nep.LOGBOEK if x[0] not in ("savenew", "deletereservation")]
        for gid in [k for k, g in nep.MIJN.items() if g["iso"] == "2027-03-04" and any(i == 301 for i, _ in g["blokken"])]:
            del nep.MIJN[gid]
        nep.MIJN[5001] = {"iso": "2027-03-03", "blokken": {(301, 16), (301, 17)}, "noot": "Online les", "aantal": {}}
        pg.set_viewport_size({"width": 1280, "height": 800})
        pg.get_by_role("button", name="Vernieuwen").click()
        expect(dag.nth(3)).to_be_attached()
        ververst()
        print("ok  verplaatsen, binnen de dag en naar een andere dag")

        # Een bericht naar wie er zit: pas na Verstuur, en aan de juiste collega.
        cel("2027-03-03", *bezet).click()
        collega = nep.ander("2027-03-03")[bezet]
        expect(pg.locator("dialog")).to_contain_text(collega)
        pg.get_by_role("button", name="Stuur een bericht").click()
        expect(pg.get_by_label("Bericht", exact=True)).to_have_value(__import__("re").compile("Dag " + collega.split()[0]))
        assert not schrijf("sendSendUserMsg")
        pg.get_by_role("button", name="Verstuur").click()
        expect(pg.locator(".kr-res-melding")).to_have_text(f"Bericht verstuurd naar {collega}.")
        b = schrijf("sendSendUserMsg")[0]
        assert b["userID"] == str(4000 + nep.COLLEGAS.index(collega)) and b["ssID"] == "77" and b["msgtitle"].startswith("Reservering ")
        print("ok  een bericht naar wie er zit")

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
        expect(pg.locator(".kr-info")).to_have_text("Schoolfiets: Sleutels bij de portier")
        pg.get_by_label("Aantal Schoolfiets").fill("3")
        pg.locator(".kr-res-balk .kr-hoofd").click()
        expect(pg.locator(".kr-res-melding")).to_have_text("1 uur gereserveerd.")
        assert schrijf("savenew")[-1]["resecapa"] == '{"77_501":3}'
        print("ok  grens per dag, en hoeveel stuks")

        # Wekelijks herhalen: drie weken nakijken, een uitvinken, en wat bezet is wordt gemeld.
        for iso in ("2027-03-12", "2027-03-19"):
            nep.mijn_toevoegen(iso, [(204, 19)])
        u = next(x[0] for x in nep.UREN if x[0] != 19 and vrij("2027-03-05", 204, x[0]))
        cel("2027-03-05", 204, u).click()
        pg.get_by_label("Herhalen").select_option("3")
        n_save = len(schrijf("savenew"))
        pg.locator(".kr-res-balk .kr-hoofd").click()
        expect(pg.locator(".kr-week")).to_have_count(3)
        for n, iso in enumerate(("2027-03-12", "2027-03-19", "2027-03-26")):
            rij = pg.locator(".kr-week").nth(n)
            if iso == "2027-03-26":
                expect(rij).to_contain_text("pas te reserveren vanaf 5 maart")  # meer dan 21 dagen
            elif not vrij(iso, 204, u):
                expect(rij).to_contain_text("bezet")
            assert rij.locator("input").is_checked() == (iso != "2027-03-26" and vrij(iso, 204, u))
        assert len(schrijf("savenew")) == n_save, "eerst tonen, dan pas schrijven"
        verwacht = ["2027-03-05"] + [i for i in ("2027-03-12", "2027-03-19") if vrij(i, 204, u)]
        pg.get_by_role("button", name="Reserveer alles").click()
        expect(pg.locator(".kr-res-melding")).to_contain_text(f"{len(verwacht)} {'uur' if len(verwacht) == 1 else 'uren'} gereserveerd.")
        assert [x["date"] for x in schrijf("savenew")[n_save:]] == [str(nep.unix(dt.date.fromisoformat(i))) for i in verwacht]
        expect(pg.locator(".kr-res-balk")).to_be_hidden()
        print(f"ok  wekelijks herhalen ({len(verwacht)} dagen)")

        n = pg.locator(".kr-item").count()
        pg.get_by_role("button", name="Lokalen", exact=False).nth(1).click()
        assert pg.locator(".kr-item").count() == n - 6  # zeven lokalen worden een smalle kolom
        pg.get_by_role("button", name="Lokalen", exact=False).nth(1).click()
        pg.get_by_label("Ga naar een datum").fill("2027-03-27")  # zaterdag
        expect(dag.nth(0)).to_have_text("maandag 29 maart")
        expect(pg.locator(".kr-dag").nth(4)).to_be_attached()
        assert dicht("2027-03-30", 101) == "Te reserveren vanaf 9 maart"
        pg.get_by_role("button", name="Vandaag").click()
        expect(dag.nth(0)).to_have_text("dinsdag 2 maart (vandaag)")
        print("ok  dichtklappen, naar een datum, en terug naar vandaag")

        schakel = pg.get_by_role("switch", name="Reserveren")
        expect(schakel).to_be_checked()
        pg.locator("#kr-res-schakel label").click()
        expect(pg.locator("#reservation")).to_be_visible()
        pg.reload()
        expect(pg.locator("#reservation")).to_be_visible()
        expect(schakel).not_to_be_checked()
        pg.locator("#kr-res-schakel label").click()
        expect(dag.nth(0)).to_be_visible()
        nep.AAN[0] = "false"
        pg.reload()
        pg.wait_for_timeout(300)
        assert pg.locator("#kr-res").count() == 0
        print("ok  gewone weergave, en uitgezet in het menu")
        assert not fouten, fouten
        br.close()


main()
