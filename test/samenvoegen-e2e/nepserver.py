"""Een nep-Smartschool voor Samenvoegen: Documenten, Uploadzone en afdrukcentrum.

Bouwt voort op de nepserver van de verkenner en voegt toe wat die niet heeft:
de gewone weergave van Documenten, een uploadmap met ingediend werk en het
afdrukcentrum. Vormen gelezen op het echte Smartschool op 2026-12-11, alle
namen verzonnen.

De boom van een leerkracht is op 2026-12-11 ook echt gelezen: een leerling is
`user_<uploadmap>-<userID>-0-<ssID>`, met een vierkantje in het icoon als hij
iets indiende. Groepen zijn afgeleid uit de JavaScript van de pagina.

Voor Herinnering ook: Studiegenoten (de leden van het vak) en Smartschools
opstelvenster (composeMessage, searchUsers). Een "verstuurd" bericht komt in
U["berichten"] terecht; er gaat niets naar buiten.

Voor Verbeteren: de knop Verbeteren op de pagina van een leerling en de
dispatcher-commando's correctuploadfile (venster, gelezen op 2026-12-13),
enduploadrefresh en savecorrectuploadfile (niet echt gezien: hun antwoord
volgt de JavaScript van de Uploadzone). Een opgeslagen verbetering komt in
U["verbeteringen"].

Voor Word als pdf: docx() maakt een echt (klein) Word-bestand, en een rij in de
gewone weergave van Documenten draagt zoals echt het icoon van zijn soort.
"""
from __future__ import annotations

import html
import importlib.util
import io
import json
import re
import threading
import secrets
import zipfile
from email.parser import BytesParser
from email.policy import default as standaardbeleid
from http.server import ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

import fitz
from PIL import Image
from pypdf import PdfReader, PdfWriter

_spec = importlib.util.spec_from_file_location(
    "nepdoc", Path(__file__).resolve().parent.parent / "documenten-e2e" / "nepserver.py")
nepdoc = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(nepdoc)
C, SS, kader = nepdoc.C, nepdoc.SS, nepdoc.kader

DOCX = b"PK\x03\x04" + b"\0" * 200


# ---------- verzonnen bestanden ----------

def pdf(tekst: str, n: int = 1) -> bytes:
    d = fitz.open()
    for i in range(n):
        d.new_page(width=595, height=842).insert_text((60, 80), f"{tekst} blz {i + 1}", fontsize=20)
    return d.tobytes()


def pdf_met_veld(tekst: str) -> bytes:
    d = fitz.open()
    p = d.new_page(width=595, height=842)
    w = fitz.Widget()
    w.field_name, w.field_type, w.field_value = "antwoord", fitz.PDF_WIDGET_TYPE_TEXT, tekst
    w.rect = fitz.Rect(60, 60, 300, 90)
    p.add_widget(w)
    return d.tobytes()


def pdf_met_wachtwoord() -> bytes:
    w = PdfWriter(clone_from=PdfReader(io.BytesIO(pdf("geheim"))))
    w.encrypt("wachtwoord")
    uit = io.BytesIO()
    w.write(uit)
    return uit.getvalue()


def foto_gedraaid() -> bytes:
    """Een telefoonfoto: liggend bewaard (rood links, blauw rechts), EXIF zegt
    'draai 90 graden'. Goed getoond staat ze rechtop, met rood boven."""
    im = Image.new("RGB", (800, 600), (0, 0, 255))
    im.paste((255, 0, 0), (0, 0, 400, 600))
    exif = Image.Exif()
    exif[0x0112] = 6
    uit = io.BytesIO()
    im.save(uit, "JPEG", exif=exif, quality=92)
    return uit.getvalue()


def png_doorzichtig() -> bytes:
    uit = io.BytesIO()
    Image.new("RGBA", (500, 300), (0, 0, 0, 0)).save(uit, "PNG")
    return uit.getvalue()


def docx(titel: str, regels: list[str]) -> bytes:
    """Een klein Word-bestand: een kop, wat alinea's en een tabel, zoals Word ze bewaart."""
    w = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'
    p = lambda t, r="": f'<w:p><w:r><w:rPr>{r}</w:rPr><w:t xml:space="preserve">{html.escape(t)}</w:t></w:r></w:p>'  # noqa: E731
    cel = lambda t: f"<w:tc>{p(t)}</w:tc>"  # noqa: E731
    lijf = (p(titel, '<w:b/><w:sz w:val="32"/>') + "".join(p(r) for r in regels)
            + '<w:tbl><w:tblPr><w:tblBorders><w:top w:val="single"/></w:tblBorders></w:tblPr><w:tblGrid><w:gridCol w:w="3000"/><w:gridCol w:w="3000"/></w:tblGrid>'
            + f"<w:tr>{cel('Vraag')}{cel('Antwoord')}</w:tr><w:tr>{cel('1')}{cel('42')}</w:tr></w:tbl>"
            + '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1417" w:right="1417" w:bottom="1417" w:left="1417"/></w:sectPr>')
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("[Content_Types].xml", '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
                   '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>')
        z.writestr("_rels/.rels", '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
                   '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>')
        z.writestr("word/document.xml", f'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document {w}><w:body>{lijf}</w:body></w:document>')
    return buf.getvalue()


def begin() -> None:
    S = nepdoc.S
    S.clear()
    S.update(nepdoc.begin())
    inhoud = {
        201: ("Cursus.pdf", pdf("Cursus", 3)), 202: ("Oefeningen.docx", DOCX),
        203: ("Reeks.pdf", pdf("Reeks", 2)), 205: ("Jaarplanning.xlsx", DOCX), 206: ("Applet.html", b"<html>"),
    }
    for i, (naam, data) in inhoud.items():
        S["docs"][i].update(bestand=naam, inhoud=data)
    # Een bestand waarvan de naam liegt: het heet pdf, maar is een foto.
    S["docs"][207] = {**S["docs"][201], "id": 207, "naam": "Bordfoto.pdf", "volgorde": 50, "ouder": 101,
                      "bestand": "Bordfoto.pdf", "inhoud": foto_gedraaid()}
    U.clear()
    U.update(
        leerlingen=[
            # knoop, naam, [(fileID, naam, inhoud)], teller (None: klopt)
            ("user_500-4-0-77", "WOUTERS Lotte", [(14, "taak lotte.pdf", pdf("Lotte", 2))], None),
            ("user_500-1-0-77", "ADAMS Noor", [(11, "taak noor.pdf", pdf("Noor", 1))], None),
            ("user_500-2-0-77", "CLAES Sam", [(12, "IMG_0012.jpg", foto_gedraaid()), (13, "IMG_0013.png", png_doorzichtig())], None),
            ("user_500-3-0-77", "MAES Finn", [(15, "taak finn.docx", DOCX)], None),
            ("user_500-5-0-77", "SMETS Lina", [(16, "taak lina.pdf", pdf_met_wachtwoord())], None),
            ("user_500-6-0-77", "JACOBS Mats", [(17, "taak mats.pdf", pdf("Mats", 3)[:700])], None),
            ("user_500-7-0-77", "DE SMET Ilse", [(18, "invulblad.pdf", pdf_met_veld("antwoord tweeenveertig"))], None),
            ("user_500-8-0-77", "BAERT Kobe", [], None),
            ("user_500-9-0-77", "NYS Tibo", [(19, "taak tibo.pdf", pdf("Tibo", 1))], 2),  # Smartschool telt er 2
            ("user_500-10-0-77", "ROELS Ella", [(20, "taak ella.pdf", pdf("Ella", 1))], None),  # eerst geen toegang
        ],
        # Groepswerk: het bestand staat bij elk lid.
        groep=[("user_500-21-0-77", "GOOSSENS Amy", [(30, "groepstaak.pdf", pdf("Groep", 1))], None),
               ("user_500-22-0-77", "HERMANS Bas", [(30, "groepstaak.pdf", pdf("Groep", 1))], None)],
        geen_toegang={20},
        besteld=[], geupload=None,
        # Studiegenoten: wie in het vak zit. In 4B dienden de meesten in; in 4C
        # nog niemand. Baert Kobe staat in de boom zonder bestand.
        klassen=[
            ("4B", [(1, "Adams Noor"), (2, "Claes Sam"), (3, "Maes Finn"), (4, "Wouters Lotte"), (5, "Smets Lina"),
                    (6, "Jacobs Mats"), (7, "De Smet Ilse"), (8, "Baert Kobe"), (9, "Nys Tibo"), (10, "Roels Ella"),
                    (21, "Goossens Amy"), (22, "Hermans Bas"), (31, "Dubois Emma"), (32, "Peeters Lars")]),
            ("4C", [(41, "Vermeulen Jonas"), (42, "Lambrechts Zoë")]),
        ],
        usc={}, berichten=[], weiger=set(),
        mappen={}, verbeteringen=[], weiger_verbetering=set(),
    )


U: dict = {}


def alle_leerlingen():
    return U["leerlingen"] + U["groep"]


# ---------- pagina's ----------

IK = '<script>window.x={"initialScope":{"user":{"id":"77_1_0"}}}</script>'


def gewone_pagina(p: int) -> str:
    rijen = ""
    for d in nepdoc.kinderen(p):
        i, naam = d["id"], html.escape(d["naam"])
        if d["map"]:
            link = f'<a href="/Documents/Index/Index/courseID/{C}/parentID/{i}/ssID/{SS}" title="{naam}" class="smsc_cm_link">{naam}</a>'
        else:
            link = (f'<!-- BEGIN realurl --><a target="_blank" href="/Documents/Wopi/Index/docID/{i}/courseID/{C}/mode/view/ssID/{SS}" '
                    f'title="{naam}" index="0" class="smsc_cm_link smsc-download__link ">{naam}&nbsp;'
                    f'<a href="/Documents/Download/Index/htm/0/courseID/{C}/docID/{i}/ssID/{SS}" title="Download" '
                    f'class="js-download-link" download>v</a></a><!-- END realurl -->')
        rijen += (f'<div id="docID_{i}" class="smsc_cm_body_row "><div class="smsc_cm_body_row_block" '
                  f'style="background-image:url(\'/smsc/img/mime_{d["mime"]}/mime_{d["mime"]}_32x32.png\');"><div class="name">{link}</div></div></div>')
    pad = "".join(f'<div class="breadcrumb_url">{html.escape(d["naam"])}</div>' for d in nepdoc.pad_naar(p))
    return kader(f'<div class="smsc_cm_breadcrumb "><div class="breadcrumb_url">Documenten</div>{pad}</div>'
                 f'<div class="smsc_cm_body">{rijen}</div>').replace("</body>", IK + "</body>")


def uploadzone() -> str:
    return kader(f"""<a href="javascript:oUploadzone.editUploadMap();" hidden>Nieuwe uploadmap</a>
<table id="uploadzone" class="uploadzone"><tr><td width="200" valign="top"><div id="folders"><div id="uplzoneTree"><ul>
<li id="tree_0"><a href="#">Uploadzone</a><ul><li id="uploadmap_500" rel="uploadmap"><a href="#">Taak functies 4B</a></li></ul></li>
</ul></div></div></td><td width="32" valign="top"><div class="toolbar" id="toolbar"><div class="toolbar-top"></div>
<div class="resize-handle" title="Formaat aanpassen" id="resizeHandle"></div><div class="toolbar-buttons" id="toolbarButtons">
<div class="toolbar-spacer" id="toolbarSpacer2"></div>
<div title="Nieuwe uploadmap" id="toolbarAddUploadMap" class="new-uploadmap"><div class="icon"></div></div>
<div class="toolbar-spacer" id="toolbarSpacer1"></div>
<div title="Downloaden" id="toolbarDownload" class="download" style="visibility: hidden; display: none;"><div class="icon"></div></div>
<div title="Bewerken" id="toolbarEditUploadMap" class="edit-uploadmap" style="visibility: hidden; display: none;"><div class="icon"></div></div>
</div></div></td><td valign="top"><div id="navigation"></div><div id="fileList">Kies een uploadmap.</div></td></tr></table>
<script>document.querySelector("#uploadmap_500 > a").onclick = () => {{ document.getElementById("fileList").innerHTML =
"<input type='hidden' id='formval_courseID' value='{C}'><input type='hidden' id='formval_mapID' value='500'>" +
"<input type='hidden' id='formval_ssID' value='{SS}'><b>Taak functies 4B</b><p>Uploadmap</p>";
for (const i of ["toolbarDownload", "toolbarEditUploadMap"]) document.getElementById(i).style.cssText = "visibility: visible; display: block;";
return false; }};</script>""",
                 "Uploadzone").replace("</body>", IK + "</body>")


def klik(knoop: str) -> str:
    return "kl" + knoop.encode().hex()


def knoop(rel: str, i: str, naam: str, kinderen: bool, bestanden: int = 0) -> dict:
    # Zoals het echte icoon: met vierkantje als de leerling iets indiende.
    ico = "/smsc/img/user_uni_square_blue/user_uni_square_blue_16x16.png" if bestanden else "/smsc/img/user_uni/user_uni_16x16.png"
    return {"attributes": {"id": i, "rel": rel, "clickurl": klik(i) if rel == "user" else "", "class": ""},
            "state": "closed" if kinderen else "", "data": {"title": naam, "icon": ico if rel == "user" else "/x.png"},
            "hasChildren": kinderen}


def studiegenoten() -> dict:
    """GET /classmates/api/v1/courses/<ss>/<course>/overview, zoals op 2026-12-11."""
    groep = lambda i, naam, leden: {  # noqa: E731
        "description": "", "id": i, "name": naam, "platformId": int(SS), "school": "Voorbeeldschool", "type": "class",
        "visible": True, "members": [{"avatarUrl": "/x.png", "displayName": n, "platformId": int(SS), "userId": u} for u, n in leden]}
    return {"teachers": [{"avatarUrl": "/x.png", "displayName": "Peeters Jan", "platformId": int(SS), "role": "main", "userId": 77}],
            "classTitulars": [],
            "studentGroups": [groep(100 + i, k, leden) for i, (k, leden) in enumerate(U["klassen"])]}


def opstelvenster(usc: str) -> str:
    """?module=Messages&file=composeMessage&boxType=inbox&composeType=0, ingekort."""
    return f"""<!DOCTYPE html><html><body><form name="form" id="msgForm" method="post" action="" enctype="multipart/form-data">
<input type="hidden" name="encryptedSender" value="0123456789abcdef0123456789abcdef">
<input type="hidden" name="send" id="msgFormsend" value="refresh">
<input type="hidden" name="origMsgID" value="0"><input type="hidden" name="composeAction" value="0">
<input type="hidden" name="randomDir" value="rd{usc}"><input type="hidden" name="uniqueUsc" id="msgFormuniqueUsc" value="{usc}">
<input type="hidden" name="showTab" value="tab1Container"><input type="hidden" name="delFile" value="0">
<input type="hidden" id="composeTypeVal" value="0"><input type="hidden" id="msgIDVal" value="0">
<input type="hidden" name="msgFormSelectedTab" value=""><input type="hidden" name="sendDate" value="">
<input type="text" name="searchField0" id="searchField0"><input type="text" name="subject" id="subjectInput" value="">
<select name="copyToLVS"><option value="dontCopyToLVS" selected>x</option></select>
<textarea name="message"></textarea><input type="hidden" name="bcc" value="0"></form></body></html>"""


def leerlingpagina(l) -> str:
    _, naam, files, teller = l
    blokken = "".join(f"""<div class='fileimgholder'></div>
<div class='correctioninfo ' id="correctioninfo_{i}"><div><div style="float:left">
<span><a target='_blank' href='/?module=Uploadzone&file=wopi&fileID={i}&ssID={SS}&hash=a'>{html.escape(n)}</a>&nbsp;<a href="/?module=Uploadzone&file=download&function=downloaduploadfile&courseID={C}&mapID=500&fileID={i}&ssID={SS}&hash=b" title="Download"><img src="/x.png"></a></span><br>
<span class="uploaddetail">{html.escape(naam)} op 2026-12-04 om 10:52</span></div>
<div style="float:right"><button class="smscButton blue correct_upload_file_button" onClick="oUploadzone.correctUploadFileById('{i}','rd{i}x'); return false;">Verbeteren</button>&nbsp</div></div></div>""" for i, n, _ in files)
    n = len(files) if teller is None else teller
    return (f"<div class=\"fileinfo\">Bestanden van&nbsp;{html.escape(naam)}</div>"
            f"<div class=\"fileinfogrey\">Aantal ingediende bestanden:&nbsp;{n}</div>"
            f"<div class=\"fileinfowhite\">Aantal verbeterde bestanden:&nbsp;0</div>"
            f"<div class=\"fileinfocorrection\">Ingediende bestanden</div>{blokken}")


class Handler(nepdoc.Handler):
    def _get(self):
        u = urlsplit(self.path)
        q = {k: v[0] for k, v in parse_qs(u.query).items()}
        m = re.fullmatch(rf"/Documents/Index/Index/courseID/{C}(?:/parentID/(\d+))?/ssID/{SS}", u.path)
        if m:
            return self.stuur(200, gewone_pagina(int(m.group(1) or 0)))
        if q.get("module") == "Uploadzone" and q.get("file") == "index":
            return self.stuur(200, uploadzone())
        if q.get("function") == "downloaduploadfile":
            i = int(q["fileID"])
            if i in U["geen_toegang"]:
                return self.stuur(200, "<html>Geen toegang</html>")
            for _, _, files, _ in alle_leerlingen():
                for fid, naam, data in files:
                    if fid == i:
                        # Zo stuurt Smartschool het echt: een Content-Type dat niets zegt.
                        return self.stuur(200, data, "application/x-www-form-urlencoded",
                                          {"Content-Disposition": f'attachment; filename="{naam}"'})
        if u.path == f"/classmates/api/v1/courses/{SS}/{C}/overview":
            return self.stuur(200, json.dumps(studiegenoten()), "application/json")
        if q.get("module") == "Messages" and q.get("file") == "composeMessage" and q.get("composeType") == "0":
            usc = secrets.token_hex(8)
            U["usc"][usc] = []
            return self.stuur(200, opstelvenster(usc))
        if u.path == "/printing-center/api/v1/print-presets/":
            return self.stuur(200, json.dumps([{"id": "5f0c7a1e-0000-4000-8000-000000000002", "name": "Toetsen", "isDefault": True, "printSettings": [
                {"id": "paper-format", "value": "A4"}, {"id": "double-sided", "value": "yes"}]}]), "application/json")
        if u.path == "/printing-center/api/v1/print-jobs/":
            return self.stuur(200, "[]", "application/json")
        # Mijn groepen, via de tijdelijke selectie van de personenkiezer (zie test/afdrukdienst-e2e).
        if u.path == f"/userselect/api/v1/getlisting/{SS}/sel-1/mygroupparent/{SS}":
            return self.stuur(200, json.dumps({"children": [{"id": f"{SS}_610", "type": "group", "name": "Wiskunde 4B", "icon": "star_green",
                                                            "selectable": True, "addable": True, "children": [], "users": []}], "users": []}), "application/json")
        if u.path == f"/userselect/api/v1/getlisting/{SS}/sel-1/group/{SS}_610":
            return self.stuur(200, json.dumps({"children": [], "users": [{"id": f"{SS}_{i}_0"} for i in range(14)]}), "application/json")
        if u.path == "/upload/api/v1/get-upload-directory":
            return self.stuur(200, json.dumps({"uploadDir": "map1"}), "application/json")
        m = re.fullmatch(r"/upload/api/v1/files/(cr\w+)", u.path)
        if m:
            return self.stuur(200, json.dumps([{"fileName": n} for n, _ in U["mappen"].get(m.group(1), [])]), "application/json")
        if u.path == "/upload/api/v1/files/map1":
            return self.stuur(200, json.dumps([{"name": "x"}] if U["geupload"] else []), "application/json")
        if u.path.startswith("/smsc/svg/") or u.path.startswith("/smsc/img/mime_"):
            return self.stuur(200, nepdoc.icoon("pdf" if "pdf" in u.path else "folder" if "folder" in u.path else "x"), "image/svg+xml")
        return super()._get()

    def _post(self, body: bytes):
        u = urlsplit(self.path)
        q = {k: v[0] for k, v in parse_qs(u.query).items()}
        if q.get("module") == "Uploadzone":
            f = self.form(body)
            if q.get("file") == "tree":
                i = f.get("id", ["0"])[0]
                if i == "uploadmap_500":
                    uit = [knoop("user", k, n, False, len(f)) for k, n, f, _ in U["leerlingen"]] + [knoop("group", "group_500-1", "Groep 1", True)]
                elif i == "group_500-1":
                    uit = [knoop("user", k, n, False, len(f)) for k, n, f, _ in U["groep"]]
                else:
                    uit = []
                return self.stuur(200, json.dumps(uit))
            xml = (f.get("command") or [""])[0]
            v = self.verbeter(xml)
            if v is not None:
                return v
            m = re.search(r"<subsystem>page</subsystem><action>(\w+)</action>", xml)
            for l in alle_leerlingen():
                if m and m.group(1) == klik(l[0]):
                    return self.stuur(200, '<?xml version="1.0"?><server><response><status>ok</status><actions><action>'
                                      f"<data><details><loadpage>{html.escape(leerlingpagina(l))}</loadpage></details></data>"
                                      "</action></actions></response></server>", "text/xml")
            return self.fout("Uploadzone: onbekend commando")
        if q.get("module") == "Messages" and q.get("file") == "searchUsers":
            f = self.form(body)
            een = lambda k: (f.get(k) or [""])[0]  # noqa: E731
            usc = een("uniqueUsc")
            if usc not in U["usc"]:
                return self.fout("searchUsers: onbekende uniqueUsc")
            if q.get("function") == "addUserToSelected":
                if (een("typeId"), een("type"), een("ssid"), een("userlt")) != ("users", "0", SS, "0"):
                    return self.fout("addUserToSelected: onverwachte velden " + json.dumps(f))
                U["usc"][usc].append(int(een("id")))
                return self.stuur(200, '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<users><user><type>0</type>'
                                  f'<ssID>{SS}</ssID><userID>{int(een("id"))}</userID><userLT>0</userLT></user></users>', "text/xml")
            if q.get("function") == "countUsers":
                return self.stuur(200, json.dumps({"amountTo": len(U["usc"][usc]), "amountCc": 0, "amountBcc": 0}))
            return self.fout("searchUsers: onbekende functie")
        if q.get("module") == "Messages" and q.get("file") == "composeMessage":
            soort = self.headers.get("Content-Type") or ""
            if "multipart/form-data" not in soort:
                return self.fout("composeMessage: geen multipart")
            bericht = BytesParser(policy=standaardbeleid).parsebytes(b"Content-Type: " + soort.encode() + b"\r\n\r\n" + body)
            v = {d.get_param("name", header="content-disposition"): d.get_content() for d in bericht.iter_parts()}
            aan = U["usc"].get(v.get("uniqueUsc"))
            if v.get("send") != "send" or aan is None:
                return self.fout("composeMessage: geen send of onbekende uniqueUsc")
            if set(aan) & U["weiger"]:
                return self.stuur(200, opstelvenster(v["uniqueUsc"]))  # het formulier komt terug: niet verstuurd
            U["berichten"].append({"aan": list(aan), "onderwerp": v.get("subject"), "tekst": v.get("message"),
                                   "lvs": v.get("copyToLVS")})
            del U["usc"][v["uniqueUsc"]]
            # Niet in het echt gezien (we versturen niets om het te zien): het
            # venster sluit zich, zoals het opstelvenster na versturen doet.
            return self.stuur(200, "<html><body><script>window.close();</script></body></html>")
        if u.path == f"/privileges/api/v1/{SS}/groups/":
            return self.stuur(201, json.dumps({"id": "sel-1", "platformId": int(SS), "reference": [], "isTemporary": True,
                                               "usedAtLocation": json.loads(body)["usedAtLocation"]}), "application/json")
        if u.path == "/Upload/Upload/index":
            soort = self.headers.get("Content-Type") or ""
            delen = BytesParser(policy=standaardbeleid).parsebytes(b"Content-Type: " + soort.encode() + b"\r\n\r\n" + body)
            v = {d.get_param("name", header="content-disposition"): d for d in delen.iter_parts()}
            doel = v["uploadDir"].get_content().strip()
            if doel.startswith("cr"):  # de map van een verbetering
                U["mappen"].setdefault(doel, []).append((v["file"].get_filename(), v["file"].get_content()))
                return self.stuur(200, "{}", "application/json")
            # Alleen de bytes van de pdf, tussen %PDF en het laatste %%EOF.
            U["geupload"] = body[body.find(b"%PDF"):body.rfind(b"%%EOF") + 5]
            return self.stuur(200, "{}", "application/json")
        if u.path == "/printing-center/api/v1/print-jobs/":
            U["besteld"].append(json.loads(body))
            return self.stuur(200, "{}", "application/json")
        return super()._post(body)


def _verbeter_antwoord(commando: str, details: str, status: str = "ok") -> str:
    return ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<server><response>'
            f"<status>{status}</status><actions><action><subsystem>uploadzone</subsystem><command>{commando}</command>"
            f"<data><details>{details}</details></data></action></actions></response></server>")


def _verbeter(self, xml: str):
    """De drie commando's van de knop Verbeteren, of None als het een ander is."""
    m = re.search(r"<subsystem>uploadzone</subsystem><action>(\w+)</action>", xml)
    if not m or m.group(1) not in ("correctuploadfile", "enduploadrefresh", "savecorrectuploadfile"):
        return None
    p = dict(re.findall(r'<param name="(\w+)"><!\[CDATA\[([\s\S]*?)\]\]></param>', xml))
    bekend = {str(i) for _, _, files, _ in alle_leerlingen() for i, _, _ in files}
    if (p.get("courseID"), p.get("ssID"), p.get("mapID")) != (str(C), SS, "500") or p.get("fileID") not in bekend:
        return self.fout("verbeteren: onverwachte velden " + json.dumps(p))
    i = p["fileID"]
    if m.group(1) == "correctuploadfile":
        if p.get("randomDir") != f"rd{i}x":
            return self.fout("correctuploadfile: verkeerde randomDir")
        dir_ = f"cr{i}n{len(U['verbeteringen'])}"
        U["mappen"][dir_] = []
        venster = (f'<input type="hidden" id="correctionrandomDir" name="correctionrandomDir" value="{dir_}">\n'
                   '<input type="hidden" id="innertablelistaantal" name="innertablelistaantal" value="0">\n'
                   '<div class="formContent">...</div>')
        return self.stuur(200, _verbeter_antwoord("filecorrection", f"<data>{html.escape(venster)}</data><titel>Verbetering</titel>"), "text/xml")
    dir_ = p.get("randomDir", "")
    if dir_ not in U["mappen"]:
        return self.fout("verbeteren: onbekende map")
    if m.group(1) == "enduploadrefresh":
        n = len(U["mappen"][dir_])
        return self.stuur(200, _verbeter_antwoord("changecorrectionafterupload", f"<lijst>{html.escape('<tr><td>...</td></tr>')}</lijst><aantal>{n}</aantal>"), "text/xml")
    if int(i) in U["weiger_verbetering"]:
        return self.stuur(200, _verbeter_antwoord("error", "", "error"), "text/xml")
    if p.get("aantal") != str(len(U["mappen"][dir_])) or p.get("current") not in ("keep", "keepandnew") or p.get("wopi") != "false":
        return self.fout("savecorrectuploadfile: onverwachte velden " + json.dumps(p))
    U["verbeteringen"].append({"fileID": int(i), "pdfs": [n for n, _ in U["mappen"][dir_]],
                               "inhoud": [d for _, d in U["mappen"][dir_]],
                               "commentaar": p.get("commentaar"), "current": p["current"]})
    return self.stuur(200, _verbeter_antwoord("filecorrectiondone", ""), "text/xml")


Handler.verbeter = _verbeter


def start(poort: int = 0, ssl_context=None) -> ThreadingHTTPServer:
    begin()
    srv = ThreadingHTTPServer(("127.0.0.1", poort), Handler)
    if ssl_context is not None:
        srv.socket = ssl_context.wrap_socket(srv.socket, server_side=True)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv
