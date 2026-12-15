"""Nepserver voor Skore, met verzonnen klassen, punten en commentaar.

Bootst de pagina /SkoreGradebook na (klassenboom, werkbalk, puntenboek) en
de twee diensten die Vakcommentaar gebruikt: rpc.php en commenteditorRpc.php.
Alles is verzonnen; schrijven (saveComment, saveTextToArchive, saveChanges, deleteArchive)
wordt alleen onthouden in het geheugen.

    python test/skore-e2e/nepserver.py [poort]

en open http://127.0.0.1:8766/SkoreGradebook. De extensie wordt van /ext/
geladen, rechtstreeks uit deze map.
"""
import base64, http.server, json, pathlib, sys, urllib.parse

REPO = pathlib.Path(__file__).resolve().parents[2]
POORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8766
USER = 7

KLASSEN = {
    9001: ("4B", ["Aerts Lien", "Claes Mia", "Janssens Sara", "Maes Kris", "Peeters An", "Smets Tom"]),
    9002: ("4C", ["De Smet Noor", "Jacobs Bo", "Mertens Lars", "Wouters Eva"]),
}
TOETSEN = [  # (refID, titel, datum, max)
    (701, "Toets tweedegraadsvergelijkingen", "2026-10-09", 20),
    (702, "Taak ongelijkheden", "2026-10-23", 10),
    (703, "Toets goniometrie", "2026-11-20", 25),
    (704, "Herhalingstoets telproblemen", "2026-12-04", 15),
]
# Per leerling een verzonnen niveau, zodat de kolommen er echt uitzien.
NIVEAU = [0.92, 0.44, 0.71, 0.58, 0.83, 0.66, 0.77, 0.52, 0.95, 0.63]
COMMENTAAR = {0: "Lien werkt zeer nauwkeurig en denkt mee in de les. Blijf zo verder doen!",
              2: "Sara maakt mooie vorderingen. Let bij goniometrie op het tekenen van een duidelijke figuur."}
ARCHIEF = [
    (1, "$voornaam$ werkt zeer nauwkeurig en toont veel inzicht. Blijf zo verder doen!", "sterk dw"),
    (2, "$voornaam$ haalt een mooi resultaat. Blijf regelmatig oefenen, ook als het vlot gaat.", "goed"),
    (3, "Een voldoende resultaat. $voornaam$ kan nog groeien door de oefeningen thuis af te werken.", "voldoende dw"),
    (4, "Krap, $voornaam$. Kom met je vragen naar de inhaalmomenten en werk de oefenreeksen volledig af.", "krap"),
    (5, "Dit resultaat is onvoldoende. Laten we samen bekijken waar het misloopt; kom gerust langs na de les.", "onvoldoende"),
    (6, "Veel succes met de examens!", "slot sem1"),
]

def leerlingen():
    i = 0
    for kid, (_, namen) in KLASSEN.items():
        for n in namen:
            yield i, 100 + i, kid, n
            i += 1

def punt(i, toets):
    import math
    raw = round(NIVEAU[i % len(NIVEAU)] * toets[3] + math.sin(i * 7 + toets[0]) * toets[3] * 0.08)
    return max(0, min(toets[3], raw))

def resultaat(methode, p):
    if methode == "getNavigation":
        return {"navigation": [{"raw": "Mijn lesgroepen", "crum": {"ids": [86]}, "children": [
            {"raw": "WIS 4B/4C", "crum": {"ids": [86, -1, 9100]},
             "data": [{"coursename": "Wiskunde", "data": {"userID": USER, "courseID": 3001, "ownerID": USER}}]}]},
            # Een boek uit een ander model: dezelfde namen, andere id's (gezien 2026-12-15).
            {"raw": "Mijn lesgroepen", "crum": {"ids": [88]}, "children": [
            {"raw": "WIS 5A", "crum": {"ids": [88, -1, 9200]},
             "data": [{"coursename": "Wiskunde", "data": {"userID": USER, "courseID": 3001, "ownerID": USER}}]}]}]}
    if methode == "init":
        stroom = [{"r": "clavg_all", "c": "naam", "v": "Gemiddelde"}]
        for kid, (naam, _) in KLASSEN.items():
            stroom.append({"r": f"clavg_{kid}", "c": "naam", "v": naam})
            stroom += [{"r": f"pupil_{pid}_9100", "c": "naam", "v": f"{i + 1}. {n}"} for i, pid, k, n in leerlingen() if k == kid]
        ander = str(p[3][0]) == "88"
        return {"reports": [{"id": 992 if ander else 994, "name": "Tussentijds Rapport 1 - DW1 in %", "open": 1, "timestamp": "2026-12-18T10:00:00"},
                            {"id": 1120 if ander else 1010, "name": "R3-T", "open": 1, "timestamp": "2026-12-18T10:00:00"}],
                "periods": [{"id": 566, "name": "DW1", "fullname": "Dagelijks werk 1"}], "left_0": {"stream": stroom}}
    if methode == "getEvaluations":
        return {"head": [{"refID": t[0], "evaluationID": t[0], "title": t[1], "date": t[2], "max": t[3], "component": "DW"} for t in TOETSEN],
                "details": {"stream": [{"r": f"pupil_{pid}_9100", "c": t[0], "v": f'<div class="gbc" raw="{punt(i, t)}">{punt(i, t)}</div>'}
                                       for i, pid, k, n in leerlingen() for t in TOETSEN]}}
    if methode == "getReportsResults":
        cellen = []
        for i, pid, k, n in leerlingen():
            pct = round(100 * sum(punt(i, t) for t in TOETSEN) / sum(t[3] for t in TOETSEN))
            tekst = BEWAARD.get(pid, COMMENTAAR.get(i, ""))
            tip = f' tooltip="{base64.b64encode(tekst.encode()).decode()}"' if tekst else ""
            cellen += [{"r": f"pupil_{pid}_9100", "c": "3001_1", "v": str(pct)},
                       {"r": f"pupil_{pid}_9100", "c": "3001_info", "v": f'<div class="extern-editor" readonly{tip}></div>'}]
        return {"length": 600, "comps": {"stream": [{"c": "3001_1", "v": "DW1 %"}, {"c": "3001_info", "v": "Commentaar"}]},
                "results": {"stream": cellen}}
    if methode == "getArchive":
        if not p[1]:
            return {"items": [{"miniID": 900, "content": "$voornaam$ zet zich goed in tijdens de lessen.", "tags": ""},
                              {"miniID": 901, "content": "Werk regelmatig je planning bij in de schoolagenda.", "tags": ""}]}
        return {"items": [{"miniID": m, "content": c, "tags": t} for m, c, t in ARCHIEF]}
    if methode == "getProperties":
        n = next(n for i, pid, k, n in leerlingen() if str(pid) == str(p[3]))
        fam, voor = n.rsplit(" ", 1)
        return {"name": voor, "surname": fam}
    if methode == "saveComment":
        BEWAARD[int(p[2])] = p[4]
        return {"savedState": 1}
    if methode == "saveTextToArchive":
        m = max([a[0] for a in ARCHIEF] + [0]) + 1
        ARCHIEF.append((m, p[1], ""))
        return {"miniID": m}
    if methode == "deleteArchive":  # [["31342"]]: miniID's als tekst, zoals Skore (gezien 2026-12-14)
        weg = {int(m) for m in p[0]}
        ARCHIEF[:] = [a for a in ARCHIEF if a[0] not in weg]
        return {"state": 1}
    if methode == "saveChanges":
        GEWIJZIGD.append((int(p[0]), p[1], p[2]))
        for j, (m, c, t) in enumerate(ARCHIEF):
            if m == int(p[0]):
                ARCHIEF[j] = (m, p[1], p[2])
        return {"state": 1}
    return None

BEWAARD = {}
GEWIJZIGD = []  # (miniID, tekst, tags) per saveChanges

def boom():
    rijen = "".join(f'<div class="kr-nep-knoop">{naam}</div>' for naam, _ in KLASSEN.values())
    return f'<div id="smsc_gradebook_navigator"><div class="kr-nep-tabs"><b>Ik</b> · Gedeeld</div><div class="kr-nep-knoop kr-nep-open">Mijn lesgroepen</div><div class="kr-nep-knoop kr-nep-diep">WIS 4B/4C</div>{rijen}</div>'

def puntenboek():
    kop = "".join(f"<th>{t[1]}<br><small>/{t[3]}</small></th>" for t in TOETSEN)
    rijen = "".join(f"<tr><td>{n}</td>" + "".join(f"<td>{punt(i, t)}</td>" for t in TOETSEN) + "</tr>" for i, pid, k, n in leerlingen())
    return f'<table class="kr-nep-boek"><tr><th>Leerling</th>{kop}</tr>{rijen}</table>'

PAGINA = """<!doctype html><html><head><meta charset="utf-8"><title>Skore (nep)</title>
<link rel="stylesheet" href="/ext/skore/skore.css">
<style>
body {{ margin: 0; font: 13px "Open Sans", "Segoe UI", Arial, sans-serif; color: #262626; background: #f4f4f4; }}
.kr-nep-top {{ height: 48px; background: #1c3c64; color: #fff; padding: 0 20px; display: flex; align-items: center; font-size: 15px; }}
#smscMain {{ padding: 10px 10px 0 0; }}
.smscFrameTitleContainer h1 {{ margin: 6px 0 10px; font-weight: 300; font-size: 26px; color: #444; }}
.smscLeftBlockContainer {{ width: 300px; background: #fff; border: 1px solid #ddd; min-height: 560px; }}
#smsc_gradebook_navigator {{ padding: 8px; }}
.kr-nep-tabs {{ padding: 6px 4px 10px; border-bottom: 1px solid #eee; margin-bottom: 6px; color: #666; }}
.kr-nep-knoop {{ padding: 5px 8px 5px 28px; }}
.kr-nep-open {{ padding-left: 8px; font-weight: 600; }}
.kr-nep-diep {{ padding-left: 18px; background: #e8f2fb; }}
.smscToolbar {{ width: 40px; margin: 0 6px; background: #fff; border: 1px solid #ddd; min-height: 200px; }}
.smscMainBlockContainer {{ background: #fff; border: 1px solid #ddd; min-height: 560px; }}
.kr-nep-boek {{ border-collapse: collapse; margin: 10px; }}
.kr-nep-boek th, .kr-nep-boek td {{ border: 1px solid #e3e3e3; padding: 6px 10px; text-align: center; }}
.kr-nep-boek td:first-child, .kr-nep-boek th:first-child {{ text-align: left; }}
.kr-nep-boek th {{ background: #f6f8fa; font-weight: 600; font-size: 12px; }}
</style></head><body>
<div class="kr-nep-top">Voorbeeldschool · Skore</div>
<div id="smscMain">
  <div class="smscFrameTitleContainer"><h1>Evaluaties</h1></div>
  <div class="smscLeftBlockContainer">{boom}</div>
  <div class="smscToolbar"></div>
  <div class="smscMainBlockContainer">{boek}</div>
</div>
<script>window.__x={{"initialScope":{{"user":{{"id":"1_{user}_0"}}}}}};globalThis.KrijtjeAan=async()=>true;</script>
<script src="/ext/skore/zoom.js"></script>
<script src="/ext/skore/logica.js"></script>
<script src="/ext/skore/commentaar.js"></script>
</body></html>"""

class H(http.server.BaseHTTPRequestHandler):
    def _z(self, data, ct):
        b = data.encode() if isinstance(data, str) else data
        self.send_response(200); self.send_header("Content-Type", ct + "; charset=utf-8"); self.end_headers(); self.wfile.write(b)
    def do_GET(self):
        pad = urllib.parse.urlparse(self.path).path
        if pad.startswith("/ext/"):
            f = (REPO / pad[5:]).resolve()
            if REPO in f.parents and f.is_file():
                return self._z(f.read_bytes(), "text/css" if f.suffix == ".css" else "text/javascript")
            self.send_response(404); self.end_headers(); return
        if pad.startswith("/SkoreGradebook"):
            return self._z(PAGINA.format(boom=boom(), boek=puntenboek(), user=USER), "text/html")
        self.send_response(404); self.end_headers()
    def do_POST(self):
        ruw = self.rfile.read(int(self.headers["Content-Length"])).decode()
        q = urllib.parse.parse_qs(ruw)
        methode = q["rpc_method"][0]
        params = json.loads(q.get("rpc_params", ["[]"])[0])
        self._z(json.dumps({"result": resultaat(methode, params)}), "application/json")
    def log_message(self, *a): pass

if __name__ == "__main__":
    print(f"Skore (nep) op http://127.0.0.1:{POORT}/SkoreGradebook")
    http.server.ThreadingHTTPServer(("127.0.0.1", POORT), H).serve_forever()
