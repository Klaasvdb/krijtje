"""Een nep-Smartschool voor de verkenner: de module Documenten van één vak.

Bootst de pagina's en endpoints na zoals ze op het echte Smartschool staan
(vormen gelezen op 2026-12-09), met verzonnen gegevens. Strenger dan nodig
waar de echte server stil faalt: een fout veld geeft hier een 400, zodat de
test het ziet.

    python test/documenten-e2e/nepserver.py 8765

Extra voor de test:
    GET  /__staat        alle items als json
    GET  /__log          elke schrijfactie, in volgorde
    POST /__zet?verborgenVak=1   het vak uit de kopieerkiezer halen
"""
from __future__ import annotations

import html
import json
import re
import secrets
import sys
import threading
from email.parser import BytesParser
from email.policy import default as standaardbeleid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

C, SS = "4242", "77"
SLOT = threading.Lock()


def begin() -> dict:
    """De beginstand: een vak Wiskunde met wat hoofdstukken."""
    items = [
        # id, naam, map, ouder, zichtbaar, mime
        (101, "Hoofdstuk 1 Functies", True, 0, True, "folder"),
        (102, "Hoofdstuk 2 Afgeleiden", True, 0, True, "folder"),
        (104, "Toetsen 4B", True, 0, False, "folder"),
        (205, "Jaarplanning 5A", False, 0, True, "xlsx"),
        (206, "Applet.html", False, 0, True, "web_html"),
        (201, "Cursus", False, 101, True, "pdf"),
        (202, "Oefeningen", False, 101, False, "docx"),
        (103, "Oplossingen", True, 101, False, "folder"),
        (203, "Oplossingen reeks 1", False, 103, True, "pdf"),
    ]
    docs = {}
    for volg, (i, naam, is_map, ouder, zicht, mime) in enumerate(items):
        docs[i] = {"id": i, "naam": naam, "map": is_map, "ouder": ouder, "zichtbaar": zicht,
                   "mime": mime, "volgorde": volg, "soort": "file" if mime == "web_html" else "upload",
                   "bestand": None if is_map else f"{naam}.{mime}", "inhoud": b"%PDF-nep " + naam.encode()}
    return {"docs": docs, "volgende": 1000, "dirs": {}, "log": [], "verborgen_vak": False}


S = begin()


def kinderen(ouder: int) -> list[dict]:
    return sorted((d for d in S["docs"].values() if d["ouder"] == ouder), key=lambda d: d["volgorde"])


def nakomelingen(i: int) -> set[int]:
    uit = {i}
    for d in S["docs"].values():
        if d["ouder"] == i:
            uit |= nakomelingen(d["id"])
    return uit


def pad_naar(i: int) -> list[dict]:
    uit = []
    while i:
        d = S["docs"][i]
        uit.insert(0, d)
        i = d["ouder"]
    return uit


# ---------- pagina's ----------

def kader(binnen: str, titel: str = "Documenten") -> str:
    return f"""<!DOCTYPE html><html lang="nl"><head><meta charset="utf-8"><title>{titel}</title>
<link rel="stylesheet" href="/smartschool-stijl.css">
<style>body{{font-family:Arial,sans-serif;margin:0}} header{{height:48px;background:#1f3a5a;color:#fff;padding:12px}}
.smsc_cm_body_row_block{{padding:6px 6px 6px 40px;background-repeat:no-repeat}} .ico{{display:inline-block;width:16px}}
.smsc_cm_tekst_grey{{color:#999}}</style></head><body>
<header>Voorbeeldschool</header>
<div id="smscMain" class="smscMain showLeftNav" tabindex="-1">
<table width="100%" cellspacing="0" cellpadding="0" border="0" align="center" class="margin-top--milli"><tr><td>
<div class="smscFrameTitleContainer"><span class="smscFrameTitle">{titel}</span></div>
{binnen}
</td></tr></table><br />
</div></body></html>"""


def rij_html(d: dict) -> str:
    i = d["id"]
    grijs = "" if d["zichtbaar"] else " smsc_cm_tekst_grey"
    zicht = "visible" if d["zichtbaar"] else "not_visible"
    if d["map"]:
        naam = (f'<a class="smsc_cm_link" name="link" docID="{i}" courseID="{C}" '
                f'href="/Documents/Admin/Index/courseID/{C}/parentID/{i}/ssID/{SS}">{html.escape(d["naam"])}</a>')
        bewerk = f"/Documents/Map/Index/courseID/{C}/docID/{i}/ssID/{SS}"
        mime = "folder"
    elif d["soort"] == "file":
        naam = (f'<!-- BEGIN javascripturl --><a class="smsc_cm_link" name="link" docID="{i}" courseID="{C}" href="#" '
                f"onclick=\"window.open('/Documents/Download/Index/htm/1/courseID/{C}/docID/{i}/ssID/{SS}','Document', 'width=500');\">"
                f'{html.escape(d["naam"])}</a><!-- END javascripturl -->')
        bewerk = f"/Documents/File/Index/courseID/{C}/parentID/{d['ouder']}/docID/{i}/ssID/{SS}"
        mime = d["mime"]
    else:
        naam = (f'<!-- BEGIN realurl --><a target="_blank" class="smsc_cm_link smsc-download__link " index="0" name="link" '
                f'docID="{i}" courseID="{C}" href="/Documents/Wopi/Index/docID/{i}/mode/view/courseID/{C}/ssID/{SS}" target="_self">'
                f'{html.escape(d["naam"]).replace(" ", "&nbsp;")}&nbsp;<a href="/Documents/Download/Index/htm/0/courseID/{C}/docID/{i}/ssID/{SS}" '
                f'title="Download"><img src="/smsc/img/arrow_green_download/arrow_green_download_16x16.png"></a></a><!-- END realurl -->')
        bewerk = f"/Documents/Upload/Index/courseID/{C}/parentID/{d['ouder']}/docID/{i}/ssID/{SS}"
        mime = d["mime"]
    return f"""<li itemID="{i}" id="row_{i}">
	<div class="smsc_cm_body_row ">
		<div class="smsc_cm_body_row_block admin" style="background-image:url('/smsc/img/mime_{mime}/mime_{mime}_32x32.png');" id="divID{i}">
			<div class="name {grijs}">
				{naam}
			</div>
			<div class="ico delete" onclick="confirmDelete('/Documents/Admin/Delete/courseID/{C}/docID/{i}/parentID/{d['ouder']}/ssID/{SS}','Zeker?');" title="Verwijder dit item."></div>
			<div class="ico edit" onclick="window.location='{bewerk}';" title="Wijzig dit item."></div>
			<div class="ico copy copy_move_icon" docID="{i}" courseID="{C}" ssID="{SS}" title="Kopiëren of verplaatsen"></div>
			<div class="ico {zicht}" id="visibleImg{i}" onclick="visible('/Documents/Admin/Visible/courseID/{C}/docID/{i}/ssID/{SS}');" title="Zichtbaar of onzichtbaar maken."></div>
			<div class="until"> - </div>
			<div class="from"> - </div>
		</div>
	</div>
</li>"""


def beheerpagina(p: int) -> str:
    kruimel = f'<div class="breadcrumb_url"><a href="/Documents/Admin/Index/courseID/{C}/parentID/0/ssID/{SS}">Documenten</a></div>'
    for d in pad_naar(p):
        kruimel += (f"<div class='breadcrumb_spacer'></div><div class=\"breadcrumb_url\"><a href=\"/Documents/Admin/Index/"
                    f"courseID/{C}/parentID/{d['id']}/ssID/{SS}\">{html.escape(d['naam'])}</a></div>")
    rijen = "".join(rij_html(d) for d in kinderen(p))
    acties = json.dumps({"orderalfa": f"/Documents/Admin/OrderAlfa/courseID/{C}/parentID/{p}/ssID/{SS}"})
    return kader(f"""<div class="adminBtn"><button type="button" id="addnew" class="smsc_cm_top_button">Voeg toe</button></div>
<div class="smsc_cm_breadcrumb ">{kruimel}</div>
<form name="form" action="" method="post">
	<div class="smsc_cm_header"><div class="name">Naam</div><div class="until">Tot</div><div class="from">Van</div></div>
	<div class="smsc_cm_body">
		<ul id="list" courseid="{C}" parentid="{p}" ssid="{SS}">
			{rijen}
		</ul>
	</div>
</form>
<script type="text/javascript">
	var actionUrls = JSON.parse('{acties}');
</script>""")


def opties(uitsluiten: set[int], gekozen: int) -> str:
    uit = [f'<option value="0" {"selected" if gekozen == 0 else ""}>Top</option>']

    def af(ouder: int, diepte: int) -> None:
        for d in sorted((x for x in kinderen(ouder) if x["map"]), key=lambda x: x["naam"].lower()):
            if d["id"] in uitsluiten:
                continue
            inspring = "&nbsp;&nbsp;&nbsp;&nbsp;" * diepte
            sel = "selected" if d["id"] == gekozen else ""
            uit.append(f'<option value="{d["id"]}" {sel}>{inspring}&raquo;&nbsp;{html.escape(d["naam"])}</option>')
            af(d["id"], diepte + 1)
    af(0, 0)
    return "".join(uit)


def datumvelden() -> str:
    return """<input type="checkbox" class="checkbox" name="fromdatecheck" id="fromdatecheck" value="1">
<input type='text' value='2026-12-09 13:01' name='fromdate' id='fromdate'>
<input type="checkbox" class="checkbox" name="untildatecheck" id="untildatecheck" value="1">
<input type='text' value='2026-12-09 13:01' name='untildate' id='untildate'>"""


def mapformulier(p: int | None, doc: int | None) -> str:
    if doc:
        d = S["docs"][doc]
        actie, naam, zicht = f"/Documents/Map/Save/courseID/{C}/docID/{doc}/ssID/{SS}", d["naam"], d["zichtbaar"]
        keuze = opties(nakomelingen(doc), d["ouder"])
    else:
        actie, naam, zicht = f"/Documents/Map/Save/courseID/{C}/ssID/{SS}", "", True
        keuze = opties(set(), 0)
    return kader(f"""<form name="form" method="post" action="{actie}">
<select name="parentID">{keuze}</select>
<input type="text" name="name" size="53" class="tekst" value="{html.escape(naam)}">
<textarea name="description" rows="4" cols="48" class="tekst">Omschrijving &amp; zo</textarea>
<input type="radio" id="visibletrue" class="radio" name="visible" value="1" {"checked" if zicht else ""}>
<input type="radio" id="visiblefalse" class="radio" name="visible" value="0" {"" if zicht else "checked"}>
{datumvelden()}
<button class="smscButton">Opslaan</button>
</form>""", "Map")


def uploadformulier(p: int, doc: int | None) -> str:
    rd = secrets.token_hex(12)
    S["dirs"][rd] = []
    if doc:
        d = S["docs"][doc]
        actie, naam, zicht = f"/Documents/Upload/Save/courseID/{C}/docID/{doc}/ssID/{SS}", d["naam"], d["zichtbaar"]
    else:
        actie, naam, zicht = f"/Documents/Upload/Save/courseID/{C}/ssID/{SS}", "", True
    return kader(f"""<form method="post" name="form" action="{actie}">
<input type="hidden" name="randomDir" value="{rd}">
<input type="hidden" name="parentID" value="{p}" />
<div id="parentSelect"></div>
<input type="text" name="name" value="{html.escape(naam)}" class="tekst" size="40">
<textarea id="description" name="description" rows="15" cols="30" class="mceEditor">
</textarea>
<input type="radio" id="visibletrue" class="radio" name="visible" value="1" {"checked" if zicht else ""}>
<input type="radio" id="visiblefalse" class="radio" name="visible" value="0" {"" if zicht else "checked"}>
{datumvelden()}
<a onClick="uploadFile('/Upload/?dir={rd}&mode=0&closeway=showFiles');" class="ssLink">Selecteer bestand</a>
<input type="hidden" id="sendNotificationHiddenInput" name="sendNotification" value="0">
<button class="smscButton">Opslaan</button>
</form>""", "Document")


def icoon(mime: str) -> str:
    """Een eenvoudig icoon in plaats van dat van Smartschool."""
    if mime == "folder":
        return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><path d="M3 8h10l3 3h13v15H3z" '
                'fill="#f4c04e" stroke="#c99a2e"/></svg>')
    kleur = {"pdf": "#d64541", "docx": "#2b6cb0", "xlsx": "#2f855a", "web_html": "#805ad5"}.get(mime, "#718096")
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><path d="M7 3h13l6 6v20H7z" fill="#fff" '
            f'stroke="#999"/><rect x="5" y="17" width="20" height="8" rx="1" fill="{kleur}"/></svg>')


# ---------- de kiezer ----------

def kiezer(item: dict | None) -> list[dict]:
    vak = {"id": f"c_{C}", "courseid": C, "parentid": 0, "isItem": False,
           "text": "Wiskunde 4B", "hasChildren": True, "children": []}
    if item is None:
        return [{"id": "myc", "courseid": "myc", "parentid": 0, "isItem": False, "text": "Eigen vakken", "hasChildren": True},
                {"id": "allc", "courseid": "allc", "parentid": 0, "isItem": False, "text": "Alle vakken", "hasChildren": True}]
    if item.get("isItem") not in ("true", "false"):
        return []  # zoals de echte kiezer: een Python-True geeft een lege boom
    if item.get("id") == "myc":
        return [] if S["verborgen_vak"] else [vak]
    if item.get("id") == "allc":
        return [{"id": "c_999", "courseid": "999", "parentid": 0, "isItem": False, "text": "Ander vak", "hasChildren": True}]
    if item.get("id") == f"c_{C}":
        return [{"id": f"{C}_DOCUMENTS", "courseid": C, "parentid": 0, "isItem": False, "text": "Documenten",
                 "hasChildren": True, "children": []}]
    ouder = 0 if item.get("id") == f"{C}_DOCUMENTS" else int(item.get("parentid") or -1)
    return [{"id": f"{C}_{d['id']}", "courseid": C, "parentid": d["id"], "isItem": True, "text": d["naam"],
             "hasChildren": any(x["map"] for x in kinderen(d["id"])), "classes": ["folder"]}
            for d in kinderen(ouder) if d["map"]]


# ---------- de server ----------

class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *a):  # stil
        pass

    def stuur(self, code: int, body: bytes | str, soort: str = "text/html; charset=UTF-8", koppen: dict | None = None):
        if isinstance(body, str):
            body = body.encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", soort)
        self.send_header("Content-Length", str(len(body)))
        for k, v in (koppen or {}).items():
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(body)

    def fout(self, tekst: str):
        S["log"].append({"fout": tekst, "pad": self.path})
        self.stuur(400, tekst, "text/plain; charset=UTF-8")

    def terug(self, p: int):
        self.stuur(302, "", koppen={"Location": f"/Documents/Admin/Index/courseID/{C}/parentID/{p}/ssID/{SS}"})

    def do_GET(self):
        with SLOT:
            self._get()

    def do_POST(self):
        n = int(self.headers.get("Content-Length") or 0)
        body = self.rfile.read(n) if n else b""
        with SLOT:
            self._post(body)

    def _get(self):
        pad = urlsplit(self.path).path
        if pad == "/__staat":
            return self.stuur(200, json.dumps(list(S["docs"].values()), default=str), "application/json")
        if pad == "/__log":
            return self.stuur(200, json.dumps(S["log"]), "application/json")
        if pad == "/smartschool-stijl.css":  # Smartschools eigen klassen en tokens, zie dat bestand
            return self.stuur(200, (Path(__file__).resolve().parent.parent / "smartschool-stijl.css").read_bytes(), "text/css")
        m = re.fullmatch(rf"/Documents/Admin/Index/courseID/{C}(?:/parentID/(\d+))?/ssID/{SS}", pad)
        if m:
            p = int(m.group(1) or 0)
            if p and (p not in S["docs"] or not S["docs"][p]["map"]):
                return self.stuur(200, kader("<p>U hebt geen toegang.</p>"))
            return self.stuur(200, beheerpagina(p))
        m = re.fullmatch(rf"/Documents/Map/Index/courseID/{C}/(parentID|docID)/(\d+)/ssID/{SS}", pad)
        if m:
            return self.stuur(200, mapformulier(int(m.group(2)), None) if m.group(1) == "parentID"
                              else mapformulier(None, int(m.group(2))))
        m = re.fullmatch(rf"/Documents/Upload/Index/courseID/{C}/parentID/(\d+)(?:/docID/(\d+))?/ssID/{SS}", pad)
        if m:
            return self.stuur(200, uploadformulier(int(m.group(1)), int(m.group(2)) if m.group(2) else None))
        m = re.fullmatch(r"/upload/api/v1/files/(\w+)", pad)
        if m:
            lijst = [{"name": n, "size": len(b)} for n, b in S["dirs"].get(m.group(1), [])]
            return self.stuur(200, json.dumps(lijst), "application/json")
        m = re.fullmatch(rf"/Documents/Download/Index/htm/[01]/courseID/{C}/docID/(\d+)/ssID/{SS}", pad)
        if m and int(m.group(1)) in S["docs"]:
            d = S["docs"][int(m.group(1))]
            return self.stuur(200, d["inhoud"], "application/octet-stream",
                              {"Content-Disposition": f'attachment; filename="{d["bestand"]}"'})
        m = re.fullmatch(r"/smsc/img/mime_(\w+)/mime_\w+_32x32\.png", pad)
        if m:
            return self.stuur(200, icoon(m.group(1)), "image/svg+xml")
        if pad.startswith("/Documents/Wopi/"):
            return self.stuur(200, kader("<p>Voorbeeld van een document.</p>", "Bekijken"))
        if pad.startswith("/Documents/Index/Index/"):
            return self.stuur(200, kader("<p>Gewone weergave.</p>"))
        self.stuur(404, "niet gevonden", "text/plain")

    def form(self, body: bytes) -> dict[str, list[str]]:
        if "application/x-www-form-urlencoded" not in (self.headers.get("Content-Type") or ""):
            return {}
        return parse_qs(body.decode("utf-8"), keep_blank_values=True)

    def _post(self, body: bytes):
        pad = urlsplit(self.path).path
        if pad == "/__zet":
            q = parse_qs(urlsplit(self.path).query)
            S["verborgen_vak"] = q.get("verborgenVak", ["0"])[0] == "1"
            return self.stuur(200, "ok", "text/plain")
        if pad == "/__reset":
            S.clear()
            S.update(begin())
            return self.stuur(200, "ok", "text/plain")
        f = self.form(body)
        een = lambda k: (f.get(k) or [None])[0]  # noqa: E731

        # zichtbaarheid: body letterlijk null, schakelt om
        m = re.fullmatch(rf"/Documents/Admin/Visible/courseID/{C}/docID/(\d+)/ssID/{SS}", pad)
        if m:
            if body != b"null":
                return self.fout("Visible: body moet null zijn")
            d = S["docs"].get(int(m.group(1)))
            if not d:
                return self.stuur(200, "NA", "text/plain")
            d["zichtbaar"] = not d["zichtbaar"]
            S["log"].append({"actie": "zicht", "id": d["id"], "zichtbaar": d["zichtbaar"]})
            return self.stuur(200, f"{1 if d['zichtbaar'] else 0}_{d['id']}", "text/plain")

        m = re.fullmatch(rf"/Documents/Admin/Delete/courseID/{C}/docID/(\d+)/parentID/(\d+)/ssID/{SS}", pad)
        if m:
            if body != b"null":
                return self.fout("Delete: body moet null zijn")
            i = int(m.group(1))
            if i not in S["docs"] or S["docs"][i]["ouder"] != int(m.group(2)):
                return self.stuur(200, "NA", "text/plain")
            for x in nakomelingen(i):
                S["docs"].pop(x, None)
            S["log"].append({"actie": "verwijder", "id": i})
            return self.stuur(200, str(i), "text/plain")

        m = re.fullmatch(rf"/Documents/Admin/saveOrders/courseID/{C}/parentID/(\d+)/ssID/{SS}", pad)
        if m:
            ids = [int(x) for x in f.get("row[]", [])]
            p = int(m.group(1))
            if sorted(ids) != sorted(d["id"] for d in kinderen(p)):
                return self.fout("saveOrders: row[] klopt niet met de map")
            for n, i in enumerate(ids):
                S["docs"][i]["volgorde"] = n
            S["log"].append({"actie": "volgorde", "map": p, "ids": ids})
            return self.stuur(200, "", "text/html")

        m = re.fullmatch(rf"/Documents/Map/Save/courseID/{C}(?:/docID/(\d+))?/ssID/{SS}", pad)
        if m:
            for veld in ("parentID", "name", "description", "visible", "fromdate", "untildate"):
                if een(veld) is None:
                    return self.fout(f"Map/Save: veld {veld} ontbreekt")
            ouder = int(een("parentID"))
            if ouder and (ouder not in S["docs"] or not S["docs"][ouder]["map"]):
                return self.fout("Map/Save: doelmap bestaat niet")
            if m.group(1):
                d = S["docs"][int(m.group(1))]
                if ouder in nakomelingen(d["id"]):
                    return self.fout("Map/Save: map in zichzelf")
                d.update(naam=een("name"), zichtbaar=een("visible") == "1")
                if d["ouder"] != ouder:
                    d.update(ouder=ouder, volgorde=10_000 + S["volgende"])
                S["log"].append({"actie": "map-bewerk", "id": d["id"], "naam": d["naam"], "ouder": ouder})
            else:
                i = S["volgende"]
                S["volgende"] += 1
                S["docs"][i] = {"id": i, "naam": een("name"), "map": True, "ouder": ouder, "mime": "folder",
                                "zichtbaar": een("visible") == "1", "volgorde": 10_000 + i, "soort": "map",
                                "bestand": None, "inhoud": b""}
                S["log"].append({"actie": "map-nieuw", "id": i, "naam": een("name"), "ouder": ouder})
            return self.terug(ouder)

        if pad == "/Upload/Upload/Index":
            soort = self.headers.get("Content-Type") or ""
            if "multipart/form-data" not in soort:
                return self.fout("Upload: geen multipart")
            bericht = BytesParser(policy=standaardbeleid).parsebytes(
                b"Content-Type: " + soort.encode() + b"\r\n\r\n" + body)
            velden, bestand = {}, None
            for deel in bericht.iter_parts():
                naam = deel.get_param("name", header="content-disposition")
                if deel.get_filename():
                    bestand = (deel.get_filename(), deel.get_payload(decode=True))
                else:
                    velden[naam] = deel.get_content().strip()
            rd = velden.get("uploadDir")
            if not bestand or rd not in S["dirs"]:
                return self.fout("Upload: bestand of uploadDir ontbreekt")
            S["dirs"][rd] = [bestand]
            return self.stuur(200, json.dumps({"ok": True}), "application/json")

        m = re.fullmatch(rf"/Documents/Upload/Save/courseID/{C}(?:/docID/(\d+))?/ssID/{SS}", pad)
        if m:
            for veld in ("randomDir", "parentID", "name", "description", "visible", "sendNotification"):
                if een(veld) is None:
                    return self.fout(f"Upload/Save: veld {veld} ontbreekt")
            ouder = int(een("parentID"))
            bestanden = S["dirs"].get(een("randomDir"))
            if bestanden is None:
                return self.fout("Upload/Save: onbekende randomDir")
            if m.group(1):
                d = S["docs"][int(m.group(1))]
                d.update(naam=een("name"), zichtbaar=een("visible") == "1")
                if d["ouder"] != ouder:
                    d.update(ouder=ouder, volgorde=10_000 + S["volgende"])
                if bestanden:
                    d.update(bestand=bestanden[0][0], inhoud=bestanden[0][1])
                S["log"].append({"actie": "bestand-bewerk", "id": d["id"], "naam": d["naam"], "ouder": ouder})
            else:
                if not bestanden:
                    return self.fout("Upload/Save: geen bestand in randomDir")
                i = S["volgende"]
                S["volgende"] += 1
                naam, inhoud = bestanden[0]
                mime = naam.rsplit(".", 1)[-1].lower() if "." in naam else "unknown"
                S["docs"][i] = {"id": i, "naam": een("name"), "map": False, "ouder": ouder, "mime": mime,
                                "zichtbaar": een("visible") == "1", "volgorde": 10_000 + i, "soort": "upload",
                                "bestand": naam, "inhoud": inhoud}
                S["log"].append({"actie": "upload", "id": i, "naam": een("name"), "bestand": naam,
                                 "ouder": ouder, "grootte": len(inhoud)})
            return self.terug(ouder)

        if pad == "/Courses/Structure/gettree":
            if een("module") != "Documents":
                return self.fout("gettree: module ontbreekt")
            item = {k[5:-1]: v[0] for k, v in f.items() if k.startswith("item[")}
            return self.stuur(200, json.dumps(kiezer(item or None)), "application/json")

        if pad == "/Documents/Copymove/copy":
            sel = {k[len("selection[0]["):-1]: v[0] for k, v in f.items() if k.startswith("selection[0][")}
            ids = [int(x) for x in f.get("id[]", [])]
            if not sel or not ids or een("courseid") != C or een("ssid") != SS:
                return self.fout("copy: selection, id[], courseid of ssid ontbreekt")
            if sel.get("isItem") not in ("true", "false"):
                return self.fout("copy: isItem moet true of false zijn")
            doel = 0 if sel.get("id") == f"{C}_DOCUMENTS" else int(sel.get("parentid", -1))
            if doel and (doel not in S["docs"] or not S["docs"][doel]["map"]):
                return self.stuur(200, json.dumps("1;0"), "application/json")
            for i in ids:
                if i not in S["docs"] or doel in nakomelingen(i):
                    return self.stuur(200, json.dumps("1;0"), "application/json")

            def kopie(i: int, ouder: int) -> int:
                nieuw = S["volgende"]
                S["volgende"] += 1
                S["docs"][nieuw] = {**S["docs"][i], "id": nieuw, "ouder": ouder, "volgorde": 10_000 + nieuw}
                for k in kinderen(i):
                    kopie(k["id"], nieuw)
                return nieuw
            nieuwe = [kopie(i, doel) for i in ids]
            S["log"].append({"actie": "kopieer", "ids": ids, "doel": doel, "nieuw": nieuwe})
            return self.stuur(200, json.dumps("1;RELOAD"), "application/json")

        if pad == "/Documents/Copymove/move":
            sel = {k[len("selection[0]["):-1]: v[0] for k, v in f.items() if k.startswith("selection[0][")}
            ids = [int(x) for x in f.get("id[]", [])]
            if not sel or not ids or een("courseid") != C or een("ssid") != SS:
                return self.fout("move: selection, id[], courseid of ssid ontbreekt")
            if sel.get("isItem") not in ("true", "false"):
                return self.fout("move: isItem moet true of false zijn")
            doel = 0 if sel.get("id") == f"{C}_DOCUMENTS" else int(sel.get("parentid", -1))
            if doel and (doel not in S["docs"] or not S["docs"][doel]["map"]):
                return self.stuur(200, "2;0", "text/plain")
            for i in ids:
                if i not in S["docs"] or doel in nakomelingen(i):
                    return self.stuur(200, "2;0", "text/plain")
            for i in ids:
                S["docs"][i].update(ouder=doel, volgorde=10_000 + S["volgende"] + i)
            S["log"].append({"actie": "verplaats", "ids": ids, "doel": doel})
            return self.stuur(200, json.dumps("2;" + "_".join(map(str, ids))), "application/json")

        self.stuur(404, "niet gevonden", "text/plain")


def start(poort: int = 0, ssl_context=None) -> ThreadingHTTPServer:
    srv = ThreadingHTTPServer(("127.0.0.1", poort), Handler)
    if ssl_context is not None:
        srv.socket = ssl_context.wrap_socket(srv.socket, server_side=True)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv


if __name__ == "__main__":
    srv = start(int(sys.argv[1]) if len(sys.argv) > 1 else 8765)
    print(f"nepserver op http://127.0.0.1:{srv.server_port}/Documents/Admin/Index/courseID/{C}/parentID/0/ssID/{SS}")
    threading.Event().wait()
