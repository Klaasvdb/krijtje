"""Nagemaakt postvak voor de test van Gesprekken. Verzonnen namen en berichten.

Alleen wat Gesprekken nodig heeft: de mappenkolom en de XML-dispatcher
(subsysteem postboxes: message list, show message, attachment list, mark
message read, delete messages). De vorm van de lijst volgt het echte
Smartschool (gezien op 2026-12-08, de map Gepland op 2026-12-15): `unread` 1
betekent gelezen, in Verzonden staan in `from` de ontvangers, in In ontwerp
jijzelf, en in Gepland is `date` het moment waarop het bericht vertrekt.
"""
from __future__ import annotations

import datetime
import re
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit
from xml.sax.saxutils import escape

IK = "Noor Willems"
MAPPEN = [("inbox", "0", "Postvak in"), ("draft", "0", "In ontwerp"), ("scheduled", "0", "Gepland"),
          ("outbox", "0", "Verzonden"), ("trash", "0", "Prullenmand")]


def dag(n: int, uur: str) -> str:
    return f"{datetime.date.today() + datetime.timedelta(days=n)} {uur}"


def begin() -> dict:
    def b(box, van, aan, onderwerp, datum, tekst, gelezen=True):
        return {"box": box, "van": van, "aan": aan, "onderwerp": onderwerp, "datum": datum, "tekst": tekst, "gelezen": gelezen}
    return {"log": [], "berichten": {
        101: b("inbox", "Bo Mertens", [IK], "Uitstap vrijdag", dag(-3, "16:00"), "Kan jij de bus regelen?"),
        102: b("inbox", "Cis Claes", [IK], "Lokaal dinsdag", dag(-1, "09:00"), "Mag ik jouw lokaal gebruiken?"),
        103: b("inbox", "Dina Aerts", [IK], "Toetsenrooster", dag(-2, "11:00"), "Wanneer geef jij je toets?"),
        # `van` is wat de lijst zegt; wie het krijgt, staat alleen in het bericht zelf.
        201: b("scheduled", IK, ["Bo Mertens"], "Re: Uitstap vrijdag", dag(20, "07:30"), "De bus is geregeld."),
    }}


U = begin()
SLOT = threading.Lock()


def pagina() -> str:
    kolom = "".join(
        f'<div class="{"postbox_selected" if t == "inbox" else "postbox"}" oriclass="postbox" boxtype="{t}" boxid="{i}" boxname="{n}">'
        f'{n} <span id="{t}_{i}_unread"></span></div>' for t, i, n in MAPPEN)
    return f"""<!DOCTYPE html><html lang="nl"><head><meta charset="utf-8"><title>Berichten</title>
<link rel="stylesheet" href="/smartschool-stijl.css">
<style>body{{font-family:Arial,sans-serif;margin:0}} header{{height:24px;background:#1f3a5a;color:#fff;padding:12px}}
#folders_parent_td{{width:190px;vertical-align:top}} #folders>[boxtype]{{padding:6px 10px}}
.postbox_selected{{font-weight:bold}}
.modern-message{{display:flex;padding:8px;border-bottom:1px solid #eee}} .modern-message--selected{{background:#e6f5ff}}
.modern-message__content{{flex:1;min-width:0}} .modern-message__content__row{{display:flex;justify-content:space-between;gap:6px}}
.modern-message__name,.modern-message__subject{{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}}</style></head><body>
<script>window.SMSC = {{vars: {{"user":{{"name":{{"startingWithFirstName":"{IK}"}}}}}}}};</script>
<header>Voorbeeldschool</header>
<div id="smscMain"><table width="100%"><tr>
<td id="folders_parent_td"><div id="folders">{kolom}</div></td>
<td id="msglist">De lijst van Smartschool</td><td id="msgdetail"></td>
</tr></table></div></body></html>"""


def kop(i: int, b: dict) -> str:
    binnen = b["box"] == "inbox"
    velden = {"id": i, "from": b["van"], "fromImage": "", "subject": b["onderwerp"], "date": b["datum"],
              "status": 1, "attachment": 0, "unread": int(b["gelezen"]), "label": 0, "deleted": 0,
              "allowreply": int(binnen), "allowreplyenabled": int(binnen), "hasreply": 0, "hasForward": 0,
              "realBox": b["box"], "sendDate": ""}
    return "<message>" + "".join(f"<{k}>{escape(str(v))}</{k}>" for k, v in velden.items()) + "</message>"


def dispatcher(opdracht: str) -> str:
    actie = re.search(r"<action>(.*?)</action>", opdracht).group(1)
    p = dict(re.findall(r'<param name="(\w+)"><!\[CDATA\[(.*?)\]\]></param>', opdracht, re.S))
    U["log"].append((actie, p))
    ber = U["berichten"]
    if actie == "message list":
        return "".join(kop(i, b) for i, b in sorted(ber.items(), key=lambda x: x[1]["datum"], reverse=True) if b["box"] == p["boxType"])
    if actie == "show message":
        b = ber[int(p["msgID"])]
        return (f"<message><id>{p['msgID']}</id><from>{escape(b['van'])}</from><subject>{escape(b['onderwerp'])}</subject>"
                f"<body>{escape('<p>' + b['tekst'] + '</p>')}</body>"
                f"<receivers>{''.join(f'<to>{escape(x)}</to>' for x in b['aan'])}</receivers><ccreceivers/><bccreceivers/></message>")
    if actie == "delete messages":
        del ber[int(p["msgID"])]
    if actie == "mark message read":
        ber[int(p["msgID"])]["gelezen"] = True
    return ""


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *a):  # stil
        pass

    def stuur(self, code: int, body: bytes | str, soort: str = "text/html; charset=UTF-8"):
        body = body.encode("utf-8") if isinstance(body, str) else body
        self.send_response(code)
        self.send_header("Content-Type", soort)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        u = urlsplit(self.path)
        if u.path == "/smartschool-stijl.css":
            return self.stuur(200, (Path(__file__).resolve().parent.parent / "smartschool-stijl.css").read_bytes(), "text/css")
        if u.path == "/" and "module=Messages" in u.query:
            return self.stuur(200, pagina())
        if u.path.startswith("/smsc/svg/"):
            return self.stuur(200, '<svg xmlns="http://www.w3.org/2000/svg"/>', "image/svg+xml")
        self.stuur(404, "niet gevonden", "text/plain")

    def do_POST(self):
        body = self.rfile.read(int(self.headers.get("Content-Length") or 0)).decode("utf-8")
        if "file=dispatcher" not in self.path:
            U["log"].append(("ONVERWACHT", {"pad": self.path}))
            return self.stuur(404, "niet gevonden", "text/plain")
        with SLOT:
            uit = dispatcher(parse_qs(body)["command"][0])
        self.stuur(200, f"<server><response><actions><action><data>{uit}</data></action></actions></response></server>", "text/xml; charset=UTF-8")


def start(poort: int = 0, ssl_context=None) -> ThreadingHTTPServer:
    srv = ThreadingHTTPServer(("127.0.0.1", poort), Handler)
    if ssl_context is not None:
        srv.socket = ssl_context.wrap_socket(srv.socket, server_side=True)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv
