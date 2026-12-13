"""Nieuw in Krijtje: de bewegende uitleg, in Chrome, op een eigen proefpagina.

    python test/nieuw-e2e/nieuw_test.py [--zichtbaar] [--prent docs/nieuw.png]
    python test/nieuw-e2e/nieuw_test.py --toon      # alleen de proefpagina openen, om mee te kijken

De proefpagina laadt Smartschools stijl (test/smartschool-stijl.css),
nieuw/nieuw.css, nieuw/uitleg.js en nieuw/nieuw.js, met een nagemaakte
chrome.storage (in localStorage) en KrijtjeAan. Er bereikt niets Smartschool:
alles komt van een server op 127.0.0.1. De symbolen van Smartschool
(/smsc/svg/...) zijn hier eenvoudige grijze vormpjes.

Wat we nakijken:
- elke actie in elke film wijst naar iets dat in het prentje staat;
- het venster komt één keer per editie, twee uitleggen op één pagina komen samen;
- vorige/volgende, de stippen, Esc en de pijltjestoetsen werken;
- het menu van Krijtje kan de uitleg uitzetten (sleutel "nieuw");
- met prefers-reduced-motion staat er geen muis en geen beweging.
"""
from __future__ import annotations

import http.server
import sys
import threading
import urllib.parse
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

REPO = Path(__file__).resolve().parents[2]

PAGINA = """<!doctype html><html lang="nl"><head><meta charset="utf-8">
<link rel="stylesheet" href="/ext/test/smartschool-stijl.css"><link rel="stylesheet" href="/ext/nieuw/nieuw.css">
<style>body{margin:0;font-family:"Open Sans",Arial,sans-serif;background:#f2f2f2}</style></head><body>
<p style="padding:20px">Proefpagina van Krijtje.</p>
<script>
  // chrome.storage.local, bewaard in localStorage zodat het een herladen overleeft.
  const opslag = () => JSON.parse(localStorage.getItem("opslag") || "{}");
  window.chrome = { runtime: { getURL: (p) => "/ext/" + p }, storage: { local: {
    get(standaard, klaar) { const s = opslag(); klaar(Object.fromEntries(Object.entries(standaard).map(([k, v]) => [k, k in s ? s[k] : v]))); },
    set(w) { localStorage.setItem("opslag", JSON.stringify({ ...opslag(), ...w })); },
    remove(k) { const s = opslag(); delete s[k]; localStorage.setItem("opslag", JSON.stringify(s)); },
  } } };
  globalThis.KrijtjeAan = (n) => new Promise((k) => chrome.storage.local.get({ [n]: true }, (s) => k(s[n] !== false)));
</script>
<script src="/ext/nieuw/uitleg.js"></script><script src="/ext/nieuw/nieuw.js"></script>
<script>
  for (const s of (new URLSearchParams(location.search).get("sleutels") || "").split(",").filter(Boolean)) KrijtjeNieuw(s);
</script></body></html>"""

VORM = {"folder": '<path d="M2 6h8l2 2h10v12H2z" fill="#f5c342"/>',
        "printer": '<path d="M6 3h12v5H6zM3 9h18v8h-3v4H6v-4H3z" fill="#7a7a7a"/><path d="M8 15h8v4H8z" fill="#fff"/>'}


class Bediening(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def _z(self, lijf: bytes, soort: str, status: int = 200):
        self.send_response(status)
        self.send_header("Content-Type", soort)
        self.end_headers()
        self.wfile.write(lijf)

    def do_GET(self):
        pad = urllib.parse.urlparse(self.path).path
        if pad == "/favicon.ico":
            return self._z(b"", "image/x-icon", 204)
        if pad == "/":
            return self._z(PAGINA.encode(), "text/html; charset=utf-8")
        if pad.startswith("/smsc/svg/"):
            vorm = VORM.get(pad.split("/")[3], '<rect x="4" y="4" width="16" height="16" fill="#999"/>')
            return self._z(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">{vorm}</svg>'.encode(), "image/svg+xml")
        f = (REPO / pad[5:]).resolve() if pad.startswith("/ext/") else None
        if f and REPO in f.parents and f.is_file():
            soort = {".css": "text/css", ".js": "text/javascript", ".png": "image/png"}.get(f.suffix, "application/octet-stream")
            return self._z(f.read_bytes(), soort)
        self._z(b"niet gevonden", "text/plain", 404)


def start() -> http.server.ThreadingHTTPServer:
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Bediening)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv


def main() -> None:
    srv = start()
    basis = f"http://127.0.0.1:{srv.server_port}/"
    if "--toon" in sys.argv:
        print(basis + "?sleutels=gesprekken,opstellen,afdrukdienst,documenten,samenvoegen,uploadzone,reserveren,skoreCommentaar", flush=True)
        print("Ctrl+C om te stoppen.", flush=True)
        try:
            threading.Event().wait()
        except KeyboardInterrupt:
            pass
        return
    prent = sys.argv[sys.argv.index("--prent") + 1] if "--prent" in sys.argv else None

    with sync_playwright() as p:
        browser = p.chromium.launch(channel="chrome", headless="--zichtbaar" not in sys.argv)
        ctx = browser.new_context(viewport={"width": 900, "height": 640}, device_scale_factor=2)
        pg = ctx.new_page()
        fouten: list[str] = []
        pg.on("pageerror", lambda e: fouten.append(str(e)))
        pg.on("console", lambda m: fouten.append(m.text) if m.type == "error" else None)

        # 1. Elke film wijst naar iets dat in zijn prentje staat.
        pg.goto(basis)
        mis = pg.evaluate("""() => {
          const mis = [], doos = document.createElement("div");
          doos.className = "kn-podium"; document.body.append(doos);
          for (const [s, u] of Object.entries(KrijtjeUitleg.uitleg)) {
            if (!KrijtjeUitleg.volgorde.includes(s)) mis.push(s + ": niet in de volgorde");
            u.stappen.forEach((st, i) => {
              if (!st.kop || !st.tekst || !st.prent || !st.prent.html || !st.prent.film.length) mis.push(`${s} ${i}: onvolledig`);
              doos.innerHTML = st.prent.html;
              for (const [ms, actie, sel] of st.prent.film) {
                if (typeof ms !== "number") mis.push(`${s} ${i}: tijd ${ms}`);
                if (!["muis", "klik", "aan", "uit", "+", "-", "naar", "typ", "tekst"].includes(actie)) mis.push(`${s} ${i}: actie ${actie}`);
                if (actie !== "muis" && sel && !doos.querySelector(sel)) mis.push(`${s} ${i}: ${actie} ${sel} staat niet in het prentje`);
              }
            });
          }
          doos.remove();
          return mis;
        }""")
        assert not mis, mis
        print("ok  elke film wijst naar iets in zijn prentje")

        # 2. Twee uitleggen op één pagina: één venster, eerst Gesprekken, dan Berichten.
        pg.goto(basis + "?sleutels=opstellen,gesprekken")
        venster = pg.locator(".kn-venster")
        expect(venster).to_be_visible(timeout=4000)
        titel = pg.locator("#kn-titel")
        expect(titel).to_have_text("Gesprekken")
        stippen = pg.locator(".kn-stip")
        n_gesprekken = pg.evaluate("KrijtjeUitleg.uitleg.gesprekken.stappen.length")
        n_opstellen = pg.evaluate("KrijtjeUitleg.uitleg.opstellen.stappen.length")
        expect(stippen).to_have_count(n_gesprekken + n_opstellen)
        expect(pg.locator(".kn-terug")).to_be_hidden()
        expect(pg.locator(".kn-muis")).to_have_count(1)
        pg.wait_for_timeout(2600)
        assert pg.locator("#g-teller.is-aan").count() == 1, "de film van de eerste stap speelt niet"
        for _ in range(n_gesprekken):
            pg.locator(".kn-verder").click()
        expect(titel).to_have_text("Berichten schrijven")
        expect(pg.locator(".kn-stip.is-nu")).to_have_count(1)
        pg.keyboard.press("ArrowLeft")
        expect(titel).to_have_text("Gesprekken")
        stippen.last.click()
        expect(pg.locator(".kn-verder")).to_have_text("Aan de slag")
        pg.keyboard.press("Escape")
        expect(pg.locator(".kn-achter")).to_have_count(0)
        print("ok  twee uitleggen in één venster, vorige/volgende, stippen, Esc")

        # 3. Eén keer per editie: na herladen niet meer; een nieuwe editie wel.
        pg.reload()
        pg.wait_for_timeout(2200)
        expect(pg.locator(".kn-achter")).to_have_count(0)
        pg.evaluate("""() => { const s = JSON.parse(localStorage.getItem("opslag")); s.nieuwGezien.gesprekken = 0; localStorage.setItem("opslag", JSON.stringify(s)); }""")
        pg.reload()
        expect(titel).to_have_text("Gesprekken", timeout=4000)
        expect(stippen).to_have_count(n_gesprekken)
        pg.locator(".kn-sluit").click()
        expect(pg.locator(".kn-achter")).to_have_count(0)
        print("ok  één keer per editie")

        # 4. Uit in het menu van Krijtje: geen uitleg.
        pg.evaluate("""() => localStorage.setItem("opslag", JSON.stringify({ nieuw: false }))""")
        pg.goto(basis + "?sleutels=reserveren")
        pg.wait_for_timeout(2200)
        expect(pg.locator(".kn-achter")).to_have_count(0)
        print("ok  uit te zetten in het menu")

        # 4b. "Niet meer tonen" in het venster zet de uitleg uit, ook voor andere schermen.
        pg.evaluate("localStorage.clear()")
        pg.goto(basis + "?sleutels=reserveren")
        expect(venster).to_be_visible(timeout=4000)
        pg.locator(".kn-nooit input").check()
        pg.locator(".kn-sluit").click()
        expect(pg.locator(".kn-achter")).to_have_count(0)
        assert pg.evaluate("JSON.parse(localStorage.getItem('opslag')).nieuw") is False
        pg.goto(basis + "?sleutels=skoreCommentaar")
        pg.wait_for_timeout(2200)
        expect(pg.locator(".kn-achter")).to_have_count(0)
        print("ok  Niet meer tonen wordt onthouden")

        # 5. Elke stap van elke uitleg speelt zonder fouten.
        pg.evaluate("localStorage.clear()")
        alles = pg.evaluate("KrijtjeUitleg.volgorde.filter((s) => KrijtjeUitleg.uitleg[s])")
        pg.goto(basis + "?sleutels=" + ",".join(alles))
        expect(venster).to_be_visible(timeout=4000)
        totaal = stippen.count()
        for i in range(totaal):
            pg.wait_for_timeout(500)
            if i < totaal - 1:
                pg.keyboard.press("ArrowRight")
        assert not fouten, fouten
        print(f"ok  alle {totaal} stappen spelen zonder fouten")

        # 6. Minder beweging: geen muis, het eindbeeld meteen.
        rustig = browser.new_context(viewport={"width": 900, "height": 640}, reduced_motion="reduce")
        rp = rustig.new_page()
        rp.goto(basis + "?sleutels=gesprekken")
        expect(rp.locator(".kn-venster")).to_be_visible(timeout=4000)
        expect(rp.locator(".kn-muis")).to_have_count(0)
        expect(rp.locator("#g-teller.is-aan")).to_have_count(1)
        rustig.close()
        print("ok  minder beweging: stilstaand eindbeeld")

        if prent:
            pg.evaluate("localStorage.clear()")
            pg.goto(basis + "?sleutels=afdrukdienst")
            expect(venster).to_be_visible(timeout=4000)
            pg.keyboard.press("ArrowRight")
            pg.wait_for_timeout(3700)
            venster.screenshot(path=str(REPO / prent))
            print("prent:", prent)
        browser.close()
    srv.shutdown()
    print("nieuw e2e: alles in orde")


if __name__ == "__main__":
    main()
