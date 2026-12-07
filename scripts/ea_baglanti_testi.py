#!/usr/bin/env python3
"""EA FC public club endpoints connectivity probe. No writes or credentials."""
import json
import sys
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

BASE = "https://proclubs.ea.com/api/fc/"
CLUB_ID = "2434404"
PLATFORM = "common-gen5"
ENDPOINTS = [
    ("Takim", "clubs/overallStats", {"clubIds": CLUB_ID}),
    ("Oyuncular", "members/stats", {"clubId": CLUB_ID}),
    ("Maclar", "clubs/matches", {"clubIds": CLUB_ID, "matchType": "leagueMatch", "maxResultCount": "10"}),
]
HEADERS = {
    "Accept": "application/json",
    "Accept-Language": "en-US,en;q=0.9",
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36",
    "Referer": "https://www.ea.com/",
}


def check(name, path, params):
    url = BASE + path + "?" + urlencode({"platform": PLATFORM, **params})
    req = Request(url, headers=HEADERS)
    try:
        with urlopen(req, timeout=18) as response:
            code = response.status
            data = json.load(response)
        if isinstance(data, dict):
            keys = ", ".join(str(k) for k in list(data)[:6])
            print(f"OK   {name}: HTTP {code}; JSON nesnesi; ilk alanlar: {keys}", flush=True)
        elif isinstance(data, list):
            print(f"OK   {name}: HTTP {code}; JSON listesi; kayit: {len(data)}", flush=True)
        else:
            print(f"OK   {name}: HTTP {code}; JSON tipi: {type(data).__name__}", flush=True)
        return True
    except HTTPError as exc:
        print(f"HATA {name}: HTTP {exc.code} (EA erisimi reddediyor veya diger HTTP hata)", flush=True)
    except (URLError, TimeoutError, OSError, ValueError) as exc:
        print(f"HATA {name}: {type(exc).__name__}: {str(exc)[:180]}", flush=True)
    return False


def main():
    print("Newkankasitle EA FC baglanti testi - yalnizca okuma", flush=True)
    results = []
    for i, args in enumerate(ENDPOINTS):
        if i:
            time.sleep(1.5)
        results.append(check(*args))
    if all(results):
        print("SONUC: Tum EA istekleri bu GitHub Actions sunucusundan basarili.", flush=True)
        return 0
    print("SONUC: GitHub Actions uzerinden de en az bir EA istegi basarisiz.", flush=True)
    return 1


if __name__ == "__main__":
    sys.exit(main())
