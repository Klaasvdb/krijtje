"""Nepserver voor het afdrukcentrum, met verzonnen groepen en profielen.

Bootst /printing-center/overview na en de aanroepen die Krijtje er doet:
afdrukprofielen, opdrachten, de tijdelijke selectie en Mijn groepen van de
personenkiezer, en het uploaden. Vormen gelezen op het echte Smartschool op
2026-12-11; namen en nummers verzonnen. Een "geplaatste" opdracht komt in
BESTELD terecht; er gaat niets naar buiten.

    python test/afdrukdienst-e2e/nepserver.py [poort]

en open http://127.0.0.1:8768/printing-center/overview. De extensie wordt van
/ext/ geladen, rechtstreeks uit deze map.
"""
import http.server, json, pathlib, re, sys, time, urllib.parse
from email.parser import BytesParser
from email.policy import default as standaardbeleid

REPO = pathlib.Path(__file__).resolve().parents[2]
POORT = int(sys.argv[1]) if len(sys.argv) > 1 and sys.argv[1].isdigit() else 8768
SS = "77"


def instellingen(**w):
    """Een printSettings-lijst zoals het afdrukcentrum ze geeft (alle velden, ook de onzichtbare)."""
    basis = {"back-page": "no", "booklet": "no", "color": "black-and-white", "confidential": "no", "double-sided": "yes",
             "front-page": "no", "paper-format": "A4", "payment": "bill", "perforation": "no", "responsibility": "school",
             "sort-order": "collate-on", "split-by-class": "no", "staples": "no"}
    basis.update({k.replace("_", "-"): v for k, v in w.items()})
    zichtbaar = {"booklet", "color", "double-sided", "paper-format", "perforation", "responsibility", "staples"}
    uit = [{"id": k, "type": "global", "name": f"%{k}%", "value": v, "information": "", "isVisible": k in zichtbaar, "isRequired": True}
           for k, v in basis.items()]
    uit.append({"id": "location", "type": "fixed", "name": "%location%", "value": "HOOFD", "information": "", "isVisible": False, "isRequired": True})
    return uit


PROFIELEN = [
    {"id": "5f0c7a1e-0000-4000-8000-000000000001", "name": "Examen", "printSettings": instellingen(paper_format="A3", booklet="yes")},
    {"id": "5f0c7a1e-0000-4000-8000-000000000002", "name": "Toets recto-verso", "isDefault": True, "printSettings": instellingen(staples="top-left")},
    {"id": "5f0c7a1e-0000-4000-8000-000000000003", "name": "Kleur, zelf", "printSettings": instellingen(color="color", responsibility="self")},
]
# Wat de school toelaat, zoals in de pagina van het afdrukcentrum (printSettings en printSettingPossibleValues).
WAARDEN = {"back-page": "yes no", "booklet": "yes no", "color": "color black-and-white", "confidential": "yes no", "double-sided": "yes no",
           "front-page": "yes no", "paper-format": "A3 A4", "payment": "bill free", "perforation": "yes no", "responsibility": "self school",
           "sort-order": "collate-on collate-off", "split-by-class": "yes no", "staples": "top-left no", "location": "HOOFD BIJ"}
SCHOOL = {"printSettings": [{**s, "value": "" if s["id"] == "responsibility" else s["value"]} for s in instellingen()],
          "printSettingPossibleValues": [{"possibleValueId": f"{k}-{w}", "id": k, "type": "fixed" if k == "location" else "global", "value": w, "isVisible": True}
                                         for k, v in WAARDEN.items() for w in v.split()]}
# Klassen, groepen en leerlingen die je kan opzoeken: (id, type, naam, icoon, omschrijving)
ZOEKBAAR = [("77_700_0", "user", "Claes Bram", "77_0a1b2c3d-foto", ""), ("77_640", "group", "LK 4B", "users2", "LK 4B"),
            ("77_620", "group", "4B", "briefcase", "4B"), ("77_610", "group", "Wiskunde 4B", "star_green", ""), ("77_1_0", "user", "PEETERS Ann", "77_foto", "")]


def js_tekst(o):
    """Json in een js-tekst zoals Smartschool ze schrijft: elk leesteken als \\uXXXX."""
    return re.sub(r"[^a-zA-Z0-9]", lambda m: f"\\u{ord(m[0]):04X}", json.dumps(o))


# Mijn groepen: (id, naam, aantal leden)
GROEPEN = [("77_610", "Wiskunde 4B", 22), ("77_612", "Wiskunde 5A", 18), ("77_614", "Vakgroep wiskunde", 7), ("77_616", "Wiskunde 10C", 3)]
LEDEN = {**{g: n for g, _, n in GROEPEN}, "77_620": 21, "77_640": 9}
# Eerdere opdrachten (alleen wat Krijtje leest: de groepen en hun aantal).
OPDRACHTEN = [{"id": "oud-1", "persons": {"includeCopyForMyself": False, "extraCopies": [], "recipients": [
    {"type": "group", "numberOfCopies": 5, "entity": {"identifier": "77_614", "id": 614, "platformId": 77, "name": "Vakgroep wiskunde", "type": "group", "icon": "star_green"}}]}}]

BESTELD: list[dict] = []
UPLOADS: dict[str, list] = {}
SELECTIES: list[str] = []
TRAAG = [0.0]  # seconden dat een upload duurt; een test zet dit hoger
AAN = ["true"]
WEIGER_NA = [None]  # weiger een opdracht als er al zoveel besteld zijn
UITZONDERING = [None]  # (code, besteld) bij het plaatsen
FOUT_NA_BESTELLEN = [False]  # bestelt wel, maar antwoordt met een fout (verbinding weg)


def svg(naam):
    """Eigen tekeningetjes op de plaats van de iconen van Smartschool."""
    vormen = {
        "printer": '<path d="M6 2h12v6H6z" fill="#fff" stroke="#555"/><path d="M2 8h20v10H2z" fill="#777"/><path d="M6 14h12v8H6z" fill="#fff" stroke="#555"/>',
        "mime_pdf": '<path d="M5 1h12l4 4v18H5z" fill="#eef1f5" stroke="#aaa"/><path d="M2 10h14v8H2z" fill="#d32020"/>',
        "star_green": '<path d="M12 2l3 7 7 .6-5.4 4.8 1.7 7.1L12 17.7l-6.3 3.8 1.7-7.1L2 9.6 9 9z" fill="#57d31a"/>',
        "briefcase": '<path d="M2 8h20v13H2z" fill="#a5682a"/><path d="M8 8V4h8v4" fill="none" stroke="#a5682a" stroke-width="2"/>',
        "users2": '<circle cx="8" cy="8" r="4" fill="#3c8ad8"/><circle cx="16" cy="8" r="4" fill="#7ab648"/><path d="M2 21c0-9 12-9 12 0zM11 21c0-9 12-9 12 0z" fill="#8aa"/>',
        "user1": '<circle cx="12" cy="8" r="5" fill="#e3b58f"/><path d="M3 22c0-11 18-11 18 0z" fill="#3c8ad8"/>',
        "search_dark": '<circle cx="10" cy="10" r="6" fill="none" stroke="#777" stroke-width="3"/><path d="M15 15l6 6" stroke="#777" stroke-width="3"/>',
        "checkmark": '<path d="M2 13l3-3 4 4L19 4l3 3L9 20z" fill="#57d31a"/>',
        "arrow_green_upload": '<path d="M12 2l8 9h-5v7H9v-7H4z" fill="#4caf2a"/><path d="M4 20h16v2H4z" fill="#4caf2a"/>',
    }
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">{vormen.get(naam, "")}</svg>'


PAGINA = """<!doctype html><html><head><meta charset="utf-8"><title>Afdrukcentrum (nep)</title>
<link rel="stylesheet" href="/ext/test/smartschool-stijl.css">
<link rel="stylesheet" href="/ext/instellingen/venster.css">
<link rel="stylesheet" href="/ext/afdrukdienst/afdrukdienst.css">
<style>body {{ margin: 0; font-size: 14px; }}
.nep-top {{ height: 48px; background: #ff520e; color: #fff; padding: 0 20px; display: flex; align-items: center; font-size: 15px; }}
#smscMain {{ display: flex; height: calc(100vh - 48px); }}
.nep-zij {{ width: 48px; background: #e8edf2; padding-top: 8px; }}
.nep-zij button {{ width: 40px; height: 40px; margin: 0 4px; border: 0; background: none; font-size: 28px; color: #4caf2a; cursor: pointer; }}
.overview__main {{ flex: 1; padding: 0 24px; }}
.overview__header {{ display: flex; align-items: center; gap: 12px; }}
.header__title {{ margin: 8px 0; }}
table {{ border-collapse: collapse; width: 100%; }} td, th {{ text-align: left; padding: 8px; border-bottom: 1px solid var(--bp-border-default); }}
.nep-smsc {{ position: fixed; inset: 15% 25%; background: #fff; box-shadow: var(--bp-shadow-overlay); padding: 24px; }}</style>
</head><body class="modern-ui"><div class="nep-top">Voorbeeldschool · Afdrukcentrum</div>
<div id="smscMain" class="smscMain overview"><div role="toolbar" class="nep-zij"><div data-key="add"><button aria-label="Afdrukopdracht">+</button></div></div>
<div class="overview__main"><div class="overview__header"><h1 class="header__title smsc-title--1">Afdrukcentrum</h1></div>
<table><tr><th>Bestand</th><th>Status</th><th>Eigenaar</th><th>Datum</th></tr>
<tr><td>Hoofdstuk 3 - oefeningen.pdf</td><td>Klaar</td><td>PEETERS Ann</td><td>2027-02-24 08:00:00</td></tr>
<tr><td>Toets breuken.pdf</td><td>Klaar</td><td>PEETERS Ann</td><td>2027-02-17 08:00:00</td></tr></table></div></div>
<script>window.x = {{"initialScope":{{"user":{{"id":"77_1_0"}}}}}};
// Smartschools eigen venster, in drie stappen.
document.querySelector('[data-key="add"] button').addEventListener("click", () => {{
  const d = document.createElement("div"); d.className = "nep-smsc"; d.innerHTML = '<h1 class="smsc-title--1">Nieuwe afdrukopdracht • 1 van 3</h1>';
  document.body.append(d); }});
globalThis.chrome = Object.assign(globalThis.chrome || {{}}, {{ storage: {{ local: {{
  get: (s, f) => f({{ ...s, ...JSON.parse(localStorage.nep || "{{}}") }}),
  set: (x) => {{ localStorage.nep = JSON.stringify({{ ...JSON.parse(localStorage.nep || "{{}}"), ...x }}); }} }} }} }});
globalThis.KrijtjeAan = async () => {aan};</script>
<script src="/ext/afdrukdienst/logica.js"></script><script src="/ext/afdrukdienst/venster.js"></script><script src="/ext/afdrukdienst/afdrukdienst.js"></script></body></html>"""


class H(http.server.BaseHTTPRequestHandler):
    def _z(self, inhoud, ct="application/json", status=200):
        b = json.dumps(inhoud).encode() if ct == "application/json" else (inhoud.encode() if isinstance(inhoud, str) else inhoud)
        self.send_response(status); self.send_header("Content-Type", ct + "; charset=utf-8"); self.end_headers()
        try:
            self.wfile.write(b)
        except ConnectionError:
            pass  # de pagina is intussen herladen

    def do_GET(self):
        pad = urllib.parse.urlparse(self.path).path
        if pad == "/printing-center/overview":
            return self._z(PAGINA.format(aan=AAN[0]), "text/html")
        if pad == "/printing-center":
            return self._z(f"<script>f(JSON.parse('{js_tekst({'vars': {'config': SCHOOL}})}'))</script>", "text/html")
        m = re.fullmatch(r"/userselect/api/v1/searchlisting/77/([\w-]+)/own", pad)
        if m and m[1] in SELECTIES:
            q = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)["searchString"][0].lower()
            return self._z({"children": [{"id": i, "type": t, "name": n, "description": o, "icon": ic, "selectable": True, "addable": True,
                                          "hasChildren": t == "user"} for i, t, n, ic, o in ZOEKBAAR if q in n.lower()], "users": []})
        if pad == "/printing-center/api/v1/print-presets/":
            return self._z(PROFIELEN)
        if pad == "/printing-center/api/v1/print-jobs/":
            # Nieuwste eerst, met wat hier besteld werd.
            return self._z([{"id": f"nieuw-{i + 1}", "persons": b["persons"]} for i, b in enumerate(BESTELD)][::-1] + OPDRACHTEN)
        if pad == "/upload/api/v1/get-upload-directory":
            d = f"upl_{len(UPLOADS) + 1:04d}"
            UPLOADS[d] = []
            return self._z({"uploadDir": d})
        m = re.fullmatch(r"/upload/api/v1/files/(\w+)", pad)
        if m:
            return self._z([{"name": n, "size": len(b)} for n, b in UPLOADS.get(m[1], [])])
        m = re.fullmatch(r"/userselect/api/v1/getlisting/77/([\w-]+)/(mygroupparent/77|group/(\w+))", pad)
        if m and m[1] in SELECTIES:
            if m[3]:
                return self._z({"children": [], "users": [{"id": f"77_{900 + i}_0", "type": "user", "name": f"Leerling {i}"} for i in range(LEDEN[m[3]])]})
            return self._z({"children": [{"id": g, "type": "group", "name": n, "description": "", "icon": "star_green", "selectable": True,
                                          "addable": True, "subselectionallowed": False, "schoolIdentifier": SS, "communityIdentifier": "0",
                                          "hasChildren": False, "children": [], "users": []} for g, n, _ in GROEPEN], "users": []})
        # Een vakdocument, zoals de printerknop in Documenten het ophaalt.
        m = re.fullmatch(r"/Documents/Download/Index/htm/0/courseID/4242/docID/(\d+)/ssID/77", pad)
        if m:
            naam, soort, inhoud = {"201": ("Cursus hoofdstuk 1.pdf", "application/pdf", b"%PDF-1.4\n%%EOF\n"),
                                   "202": ("Oefeningen.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", b"PK")}[m[1]]
            self.send_response(200); self.send_header("Content-Type", soort)
            self.send_header("Content-Disposition", f"attachment; filename*=UTF-8''{urllib.parse.quote(naam)}"); self.end_headers()
            return self.wfile.write(inhoud)
        if pad.startswith("/smsc/svg/"):
            return self._z(svg(pad.split("/")[3]), "image/svg+xml")
        f = (REPO / pad[5:]).resolve() if pad.startswith("/ext/") else None
        if f and REPO in f.parents and f.is_file():
            return self._z(f.read_bytes(), "text/css" if f.suffix == ".css" else "text/javascript")
        self._z({"error": "niet gevonden"}, status=404)

    def do_POST(self):
        pad = urllib.parse.urlparse(self.path).path
        lijf = self.rfile.read(int(self.headers.get("Content-Length") or 0))
        if pad == "/privileges/api/v1/77/groups/":
            s = f"0a1b2c3d-0000-4000-8000-{len(SELECTIES) + 1:012d}"
            SELECTIES.append(s)
            return self._z({"id": s, "platformId": 77, "reference": [], "usedAtLocation": json.loads(lijf)["usedAtLocation"],
                            "isTemporary": True, "dateCreated": "2027-03-02T14:00:00+01:00", "dateChanged": "2027-03-02T14:00:00+01:00"}, status=201)
        if pad == "/Upload/Upload/index":
            time.sleep(TRAAG[0])
            bericht = BytesParser(policy=standaardbeleid).parsebytes(
                b"Content-Type: " + self.headers["Content-Type"].encode() + b"\r\n\r\n" + lijf)
            delen = {d.get_param("name", header="content-disposition"): d for d in bericht.iter_parts()}
            d = delen["uploadDir"].get_content().strip()
            UPLOADS.setdefault(d, []).append((delen["file"].get_filename(), delen["file"].get_content()))
            return self._z({"success": True})
        if pad == "/printing-center/api/v1/print-presets/":
            body = json.loads(lijf)
            nieuw = {"id": f"5f0c7a1e-0000-4000-8000-{len(PROFIELEN) + 1:012d}", "name": body["name"], "isDefault": body["isDefault"],
                     "printSettings": [{**s, "information": "", "isVisible": True, "isRequired": True} for s in body["printSettings"]]}
            PROFIELEN.append(nieuw)
            return self._z(nieuw, status=201)
        if pad == "/printing-center/api/v1/print-jobs/":
            body = json.loads(lijf)
            if WEIGER_NA[0] == len(BESTELD):
                return self._z({"printJobs": [], "exceptions": {"0": {"languageCode": "invalid_print_setting_value"}}})
            if UITZONDERING[0]:
                code, toch = UITZONDERING[0]
                if toch:
                    BESTELD.append(body)
                return self._z({"printJobs": [{"id": f"nieuw-{len(BESTELD)}"}] if toch else [], "exceptions": {"0": {"languageCode": code}}})
            BESTELD.append(body)
            if FOUT_NA_BESTELLEN[0]:
                return self._z({"error": "Bad Gateway"}, status=502)
            # PHP stuurt een lege dict als [].
            return self._z({"printJobs": [{"id": f"nieuw-{len(BESTELD)}"}], "exceptions": []})
        self._z({"error": "niet gevonden"}, status=404)

    def log_message(self, *a): pass


if __name__ == "__main__":
    print(f"Afdrukcentrum (nep) op http://127.0.0.1:{POORT}/printing-center/overview")
    http.server.ThreadingHTTPServer(("127.0.0.1", POORT), H).serve_forever()
