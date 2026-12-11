"""Nepserver voor de module Reservaties, met verzonnen lokalen en collega's.

Bootst de pagina /?module=Reservation na en de aanroepen die Krijtje er
doet. Reserveren en annuleren worden alleen onthouden in het geheugen.

    python test/reserveren-e2e/nepserver.py [poort]

en open http://127.0.0.1:8767/?module=Reservation. De extensie wordt van
/ext/ geladen, rechtstreeks uit deze map.
"""
import datetime as dt, http.server, json, pathlib, re, sys, urllib.parse, zlib
from xml.sax.saxutils import escape

REPO = pathlib.Path(__file__).resolve().parents[2]
POORT = int(sys.argv[1]) if len(sys.argv) > 1 and sys.argv[1].isdigit() else 8767
SS = "77"

UREN = [(11, "08:30", "09:20", "1e uur"), (12, "09:20", "10:10", "2e uur"), (13, "10:25", "11:15", "3e uur"),
        (14, "11:15", "12:05", "4e uur"), (15, "12:05", "12:35", "middagmaal"), (20, "12:35", "13:00", "middagpauze"), (16, "13:00", "13:50", "5e uur"),
        (17, "13:50", "14:40", "6e uur"), (18, "14:55", "15:45", "7e uur"), (19, "15:45", "17:00", "avond")]
# categorie: (id, naam, maxdagen, mindagen, items); item: (id, naam, aantal)
CATS = [
    (1, "Computerlokalen", 21, None, [(101, "Computerlokaal 1", 0), (102, "Computerlokaal 2", 0), (103, "Computerlokaal 3", 0)]),
    (2, "Lokalen", 21, None, [(201, "Bibliotheek", 0), (202, "Zolderzaal", 0), (203, "Refter", 0), (204, "Sportzaal klein", 0),
                              (205, "Lokaal B 1.2", 0), (206, "Lokaal B 1.3", 0), (207, "Vergaderzaal", 0)]),
    (3, "Studio's", 28, None, [(301, "Studio 1", 0), (302, "Studio 2", 0)]),
    (4, "Multimedia", None, None, [(401, "Laptopkar A", 1), (402, "Laptopkar B", 1), (403, "Tabletkoffer", 1), (404, "Camera", 2)]),
    (5, "Varia", None, None, [(501, "Schoolfiets", 8)]),
    (6, "Bakfiets", None, 1, [(601, "Bakfiets", 0)]),
]
DEFECT = {206}
MAXBLOKKEN = {302: 2}
COLLEGAS = ["Lena Peeters", "Bram De Smet", "Nora Jacobs", "Tom Claes", "Ilse Maes"]
ITEMS = {i: (naam, aantal, c) for c in CATS for i, naam, aantal in c[4]}
VANDAAG = dt.date.today()  # een test zet hier een vaste dag

# groupID -> {"iso", "blokken": {(item, uur)}, "noot", "aantal"}
MIJN: dict[int, dict] = {}
VOLGENDE = [5000]
FAVORIETEN: set[int] = set()
VOORKEUR = ["3"]  # 3 = ik bepaal zelf mijn favorieten
LOGBOEK: list[tuple[str, dict]] = []
WEIGER: list[str] = []  # een test zet hier de tekst van een conflict in


def mijn_toevoegen(iso, blokken, noot="", aantal=None):
    VOLGENDE[0] += 1
    MIJN[VOLGENDE[0]] = {"iso": iso, "blokken": set(blokken), "noot": noot, "aantal": aantal or {}}


def van_mij(iso):
    return {b for g in MIJN.values() if g["iso"] == iso for b in g["blokken"]}


def ander(iso):
    """Verzonnen bezetting, voor elke dag altijd dezelfde."""
    uit = {}
    for item, (_, aantal, cat) in ITEMS.items():
        if item in DEFECT:
            continue
        druk = {1: 42, 3: 22, 4: 25}.get(cat[0], 16)
        for n, u in enumerate(UREN):
            z = zlib.crc32(f"{iso}/{item}/{n // 2}".encode())
            if z % 100 < druk:
                uit[(item, u[0])] = COLLEGAS[z // 100 % len(COLLEGAS)]
    return {b: wie for b, wie in uit.items() if b not in van_mij(iso)}


def unix(d):
    return int(dt.datetime(d.year, d.month, d.day).timestamp())


def uren():
    return [{"hourID": str(h), "startHour": a + ":00", "endHour": b + ":00", "title": n, "detdesc": n, "shortdesc": n[0]} for h, a, b, n in UREN]


def loadcalendar(p):
    d, dagen = dt.date.fromtimestamp(int(p["currCalTime"])), []
    while len(dagen) < 7:
        if d.weekday() < 5:
            dagen.append(unix(d))
        d += dt.timedelta(1)
    return "loadcalendardone", {"weekdays": dagen, "times": uren()}


def bewerken(p):
    """De dag zoals Smartschool ze geeft om een reservering aan te passen: haar eigen blokken apart."""
    g = MIJN[int(p["groupID"])]
    _, uit = createnew({"date": p["date"], "mode": "new"})
    blokken = [f"{SS}_{i}_{u}" for i, u in sorted(g["blokken"])]
    uit.update(mode="edit", exiItemsOwn=blokken, exiItemsOwnOther=[b for b in uit["exiItemsOwnOther"] if b not in blokken],
               comments=g["noot"], thisReserCapaItems=g["aantal"] or [])
    return "createnewdone", uit


def createnew(p):
    d = dt.date.fromisoformat(p["date"]) if "-" in p["date"] else dt.date.fromtimestamp(int(p["date"]))
    if p.get("mode") == "edit":
        return bewerken(p)
    iso, bezet, eigen = d.isoformat(), ander(d.isoformat()), van_mij(d.isoformat())
    sleutel = lambda b: f"{SS}_{b[0]}_{b[1]}"
    vooruit = (d - VANDAAG).days
    capa, over = {}, {}
    for i, (_, aantal, _) in ITEMS.items():
        for u in UREN if aantal else ():
            weg = (1 if (i, u[0]) in bezet else 0) + sum(g["aantal"].get(f"{SS}_{i}", 1) for g in MIJN.values() if g["iso"] == iso and (i, u[0]) in g["blokken"])
            capa[sleutel((i, u[0]))] = over[sleutel((i, u[0]))] = str(max(0, aantal - weg))
    grens = lambda f: {f"{SS}_{i}": f(c) for i, (_, _, c) in ITEMS.items() if f(c)} or []
    return "createnewdone", {
        "date": unix(d), "editDate": iso, "mode": "new", "times": uren(),
        "items": [{"categoryID": str(c), "ssID": SS, "name": naam, "isclasses": "1" if items[0][2] else "0",
                   "items": [{"itemID": str(i), "ssID": SS, "name": n, "description": INFO.get(i, ""), "icon": str(ICOON[c]), "classcapacity": str(a)} for i, n, a in items]}
                  for c, naam, _, _, items in CATS],
        "maxblocks": {f"{SS}_{i}": str(n) for i, n in MAXBLOKKEN.items()},
        "minadvblocks": grens(lambda c: c[3] and vooruit < c[3] and {"text": f"Dit item moet minimaal {c[3]} dag op voorhand worden gereserveerd"}),
        "maxadvblocks": grens(lambda c: c[2] and vooruit > c[2] and {"days": str(c[2]), "text": f"Dit item kan maximaal {c[2]} dagen op voorhand worden gereserveerd"}),
        "brokenblocks": {f"{SS}_{i}": {"text": "Item niet reserveerbaar: Defect"} for i in DEFECT},
        "blockItems": [f"{SS}_203_15"], "exiItemsOwn": [], "exiItemsOwnOther": [sleutel(b) for b in sorted(eigen)],
        "exiItemsOther": [sleutel(b) for b in sorted(bezet)], "capacityItems": capa, "avcapacity": over, "infoAr": {},
    }


def showitemdayusage(p):
    iso, item, info, noten = p["date"], int(p["itemID"]), {}, {}
    for (i, u), wie in ander(iso).items():
        if i == item:
            info[str(u)] = [{"by": f"{wie} - Voorbeeldschool", "class": "infousageother color_lood ", "groupID": 900, "reservationID": 1, "capacity": 0,
                             "delaction": f"<span onClick=\"oReservation.sendMsg('{4000 + COLLEGAS.index(wie)}','{SS}', this);\"></span>"}]
    for gid, g in MIJN.items():
        for i, u in g["blokken"]:
            if g["iso"] == iso and i == item:
                info.setdefault(str(u), []).append({"by": "Sam Wouters - Voorbeeldschool", "class": "infousageown color_kiwi ", "groupID": gid, "reservationID": 2, "capacity": 0})
                noten[str(gid)] = g["noot"]
    return "showitemdayusagedone", {"date": iso, "itemID": item, "hoursInfo": info or [], "groupNotesInfo": noten or []}


def loadreservationlist(p):
    if not {"startday", "getTotal", "continuedList", "needed"} <= set(p):
        return "loadreservationlistdone", {"listdata": [], "datedata": []}
    vanaf = dt.date.fromtimestamp(int(p["startday"])).isoformat()
    lijst = {}
    for gid, g in MIJN.items():
        if g["iso"] >= vanaf:
            for i, u in sorted(g["blokken"]):
                lijst.setdefault(str(gid), {}).setdefault(f"{i}_{SS}", {"name": ITEMS[i][0], "hours": []})["hours"].append(str(u))
    return "loadreservationlistdone", {"listdata": lijst or [], "datedata": {k: MIJN[int(k)]["iso"] for k in lijst} or []}


def savenew(p):
    if WEIGER:
        return "listconflicts", {"title": "Conflict", "html": WEIGER.pop()}
    blokken = {tuple(int(x) for x in b.split("_")[1:]) for b in p["selectedblocks"].split("|")}
    if p["mode"] == "edit":
        g = MIJN[int(p["groupID"])]
        assert g["iso"] == p["date"], "bewerken blijft op dezelfde dag"
        g.update(blokken=blokken, noot=p["comments"], aantal=json.loads(p["resecapa"]))
    else:
        mijn_toevoegen(dt.date.fromtimestamp(int(p["date"])).isoformat(), blokken, p["comments"], json.loads(p["resecapa"]))
    return "savenewdone", {"date": p["date"], "now": unix(VANDAAG)}


def deletereservation(p):
    if not MIJN.pop(int(p["groupID"]), None):
        return "deletereservationfailed", {"msg": "Deze reservering bestaat niet", "title": "Fout"}
    return "deletereservationdone", {"date": p["date"], "now": unix(VANDAAG)}


def determinefiltereditems(p):
    return "runfilters", {"itemKeys": [f"{SS}_{i}" for i in ITEMS if i in FAVORIETEN or "favs" not in p["filters"]], "catKeys": []}


def openfavoriteswindow(p):
    html = "".join(f'<input type="radio" class="favospreference" value="{n}" {"checked" if VOORKEUR[0] == n else ""}>' for n in "123")
    html += "<input type='text' id='nrtimesfavorites' value=''>"
    for c, naam, _, _, items in CATS:
        html += f'<input type="checkbox" class="favitemcheckbox" infoattr="cat_{SS}_{c}" >'
        for i, n, _ in items:
            html += f'<div catid="{SS}_{c}"><input type="checkbox" class="favitemcheckbox" infoattr="item_{SS}_{i}" {"checked" if i in FAVORIETEN else ""}></div>'
    return "openfavswindow", {"title": "Mijn favorieten", "html": html}


def savefavoriteswindow(p):
    FAVORIETEN.clear()
    FAVORIETEN.update(int(x.split("_")[2]) for x in p["favorited"].split("|") if x.startswith("item_"))
    return "savefavoriteswindowdone", {}


def svg(naam):
    """Eigen tekeningetjes op de plaats van de iconen van Smartschool."""
    huis = '<path d="M2 12 12 3l10 9h-3v9H5v-9z" fill="#1a96f1"/><path d="M10 14h4v7h-4z" fill="#fff"/>'
    ster = "M12 2l3 7 7 .6-5.400 4.800 1.700 7.100L12 17.700 5.700 21.500l1.700-7.100L2 9.600 9 9z"
    vormen = {
        "calendar": '<path d="M2 4h20v18H2z" fill="#e6e6ee"/><path d="M2 4h20v4H2z" fill="#8279b8"/><path d="M7 12h4v6H7zM14 12h4v6h-4z" fill="#ff520e"/>',
        "house_blue": huis, "house_red": huis.replace("#1a96f1", "#d32020"),
        "disk_blue_flat": '<path d="M3 3h15l3 3v15H3z" fill="#1a96f1"/><path d="M7 3h10v6H7zM7 13h10v8H7z" fill="#fff"/>',
        "refresh": '<path d="M19 12a7 7 0 1 1-3-5.700" fill="none" stroke="#1a96f1" stroke-width="3"/><path d="M13 1l6 4-6 4z" fill="#1a96f1"/>',
        "star_green": f'<path d="{ster}" fill="#57d31a"/>',
        "star_green_outline": f'<path d="{ster}" fill="#fff" stroke="#57d31a" stroke-width="2"/>',
        "workstation_black": '<path d="M2 4h14v10H2zM6 15h6v3H6zM17 4h5v16h-5z" fill="#333"/><path d="M3 5h12v8H3z" fill="#1a96f1"/>',
        "headset": '<path d="M4 14a8 8 0 0 1 16 0" fill="none" stroke="#24508a" stroke-width="2.500"/><path d="M2 13h5v8H2zM17 13h5v8h-5z" fill="#24508a"/>',
        "bycicle_orange": '<g fill="none" stroke="#e07000" stroke-width="2"><circle cx="5" cy="16" r="4"/><circle cx="19" cy="16" r="4"/><path d="M5 16l5-9h5l4 9M10 7l4 9"/></g>',
        "tablet": '<rect x="5" y="1" width="14" height="22" rx="2" fill="#333"/><path d="M7 4h10v15H7z" fill="#1a96f1"/>',
    }
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">{vormen.get(naam, "")}</svg>'


# De uitleg bij een item, en het verzonnen lesrooster: weekdag -> {uur: klas}
INFO = {501: "Sleutels bij de portier", 403: "Ophalen in de mediatheek<br>Laders zitten erbij", 301: "Studio 1"}
ROOSTER = {0: {11: "4B", 12: "4B", 14: "5A"}, 1: {12: "5A", 13: "4B", 17: "6C"}, 2: {11: "6C", 13: "5A"}, 3: {14: "4B", 16: "5A", 17: "5A"}, 4: {12: "6C", 18: "4B"}}


def planner(q):
    d, tot, uit = dt.date.fromisoformat(q["from"][0]), dt.date.fromisoformat(q["to"][0]), []
    while d <= tot:
        for h, a, b, _ in UREN:
            klas = ROOSTER.get(d.weekday(), {}).get(h)
            if klas:
                uit.append({"plannedElementType": "planned-lessons" if h % 2 else "planned-placeholders", "participants": {"groups": [{"name": klas}]},
                            "period": {"dateTimeFrom": f"{d}T{a}:00+01:00", "dateTimeTo": f"{d}T{b}:00+01:00", "wholeDay": False, "deadline": False}})
        d += dt.timedelta(1)
    uit.append({"plannedElementType": "planned-meetings", "period": {"dateTimeFrom": f"{q['from'][0]}T08:30:00+01:00", "dateTimeTo": f"{q['from'][0]}T09:20:00+01:00", "wholeDay": False}, "name": "Vergadering"})
    return uit


def sendSendUserMsg(p):
    return "sendSendUserMsgDone", {}


ICOON = {1: 202, 2: 101, 3: 207, 4: 411, 5: 618, 6: 618}
ACTIES = {f.__name__: f for f in (loadcalendar, createnew, showitemdayusage, loadreservationlist, savenew, deletereservation,
                                   determinefiltereditems, openfavoriteswindow, savefavoriteswindow, sendSendUserMsg)}

PAGINA = """<!doctype html><html><head><meta charset="utf-8"><title>Reserveringen (nep)</title>
<link rel="stylesheet" href="/ext/reserveren/reserveren.css">
<style>body {{ margin: 0; font: 13px "Open Sans", "Segoe UI", sans-serif; }}
[class^=smsc-svg] {{ background: no-repeat center / 16px; }}
{iconen}
.nep-top {{ height: 48px; background: #1c3c64; color: #fff; padding: 0 20px; display: flex; align-items: center; font-size: 15px; }}</style>
</head><body><div class="nep-top">Voorbeeldschool · Reserveringen</div>
<div id="smscMain"><div id="reservation">De gewone weergave van Smartschool</div></div>
<script>nepApp = '{{"userIdentifier":"77_1_0"}}'; FORCEDESCRIPTION = false; globalThis.chrome = Object.assign(globalThis.chrome || {{}}, {{ storage: {{ local: {{
  get: (s, f) => f({{ ...s, ...JSON.parse(localStorage.nep || "{{}}") }}),
  set: (x) => {{ localStorage.nep = JSON.stringify({{ ...JSON.parse(localStorage.nep || "{{}}"), ...x }}); }} }} }} }});
globalThis.KrijtjeAan = async () => {aan};</script>
<script src="/ext/reserveren/logica.js"></script><script src="/ext/reserveren/reserveren.js"></script></body></html>"""
AAN = ["true"]


class H(http.server.BaseHTTPRequestHandler):
    def _z(self, tekst, ct):
        b = tekst.encode() if isinstance(tekst, str) else tekst
        self.send_response(200); self.send_header("Content-Type", ct + "; charset=utf-8"); self.end_headers()
        try:
            self.wfile.write(b)
        except ConnectionError:
            pass  # de pagina is intussen herladen

    def do_GET(self):
        pad = urllib.parse.urlparse(self.path).path
        if pad.startswith("/planner/api/v1/planned-elements/user/77_1_0"):
            return self._z(json.dumps(planner(urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query))), "application/json")
        if pad == "/":
            return self._z(PAGINA.format(aan=AAN[0], iconen="".join(f'.smsc-svg--{n}--16 {{ background-image: url("/smsc/svg/{n}/{n}_16x16.svg"); }}' for n in ("workstation_black", "house_blue", "headset", "tablet", "bycicle_orange"))), "text/html")
        if pad.startswith("/smsc/svg/"):
            return self._z(svg(pad.split("/")[3]), "image/svg+xml")
        f = (REPO / pad[5:]).resolve() if pad.startswith("/ext/") else None
        if f and REPO in f.parents and f.is_file():
            return self._z(f.read_bytes(), "text/css" if f.suffix == ".css" else "text/javascript")
        self.send_response(404); self.end_headers()

    def do_POST(self):
        q = urllib.parse.parse_qs(self.rfile.read(int(self.headers["Content-Length"])).decode())
        xml = q["command"][0]
        if "file=jsondispatcher" in self.path:
            c = json.loads(xml)[0]
            LOGBOEK.append((c["action"], c["params"]))
            naam, data = ACTIES[c["action"]](c["params"])
            return self._z(json.dumps({"server": [{"response": {"status": "ok", "message": None, "actions": [{"action": {"subsystem": "reservation", "command": naam, "data": data}}]}}]}), "application/json")
        actie = re.search(r"<action>(\w+)</action>", xml)[1]
        params = dict(re.findall(r'<param name="(\w+)"><!\[CDATA\[(.*?)\]\]></param>', xml, re.S))
        LOGBOEK.append((actie, params))
        naam, data = ACTIES[actie](params)
        self._z('<?xml version="1.0" encoding="UTF-8"?><server><response><status>ok</status><actions><action><subsystem>reservation</subsystem>'
                f"<command>{naam}</command><data><data>{escape(json.dumps(data))}</data></data></action></actions></response></server>", "application/xml")

    def log_message(self, *a): pass


def voorbeeld(d):
    """Een paar eigen reserveringen vanaf maandag `d`."""
    for w in range(4):
        mijn_toevoegen((d + dt.timedelta(7 * w + 2)).isoformat(), [(301, 16), (301, 17)], "Online les")
    mijn_toevoegen((d + dt.timedelta(1)).isoformat(), [(403, 13)], "4B, meetkunde")


if __name__ == "__main__":
    voorbeeld(VANDAAG - dt.timedelta(VANDAAG.weekday()) + dt.timedelta(7))
    print(f"Reserveringen (nep) op http://127.0.0.1:{POORT}/?module=Reservation")
    http.server.ThreadingHTTPServer(("127.0.0.1", POORT), H).serve_forever()
