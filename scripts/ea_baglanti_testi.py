#!/usr/bin/env python3
"""Read-only EA Clubs probe. No authentication, data upload, or site changes."""
import json
import sys
import time
from dataclasses import dataclass
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

BASE = 'https://proclubs.ea.com/api/fc/'
CLUB_ID = '2434404'
PLATFORM = 'common-gen5'
ENDPOINTS = (
    ('Takim', 'clubs/overallStats', {'clubIds': CLUB_ID}),
    ('Oyuncular', 'members/stats', {'clubId': CLUB_ID}),
    ('Maclar', 'clubs/matches', {
        'clubIds': CLUB_ID, 'matchType': 'leagueMatch', 'maxResultCount': '10'
    }),
)

# Source: fc27-clubs-api documented EA request shape (Sep-Oct 2026).
# The old GitHub script was missing Sec-Fetch-Site and Sec-CH-UA, and used
# www.ea.com as the Referer. It therefore did not test the documented client.
HEADERS_A = {
    'Accept': 'application/json',
    'Accept-Language': 'en-US,en;q=0.9',
    'Sec-CH-UA': '"Google Chrome";v="141", "Not?A_Brand";v="8", "Chromium";v="141"',
    'Sec-Fetch-Site': 'same-origin',
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) '
                  'AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36',
}
# Fallback checks if Referer and the remaining fetch metadata matter.
HEADERS_B = {
    **HEADERS_A,
    'Referer': 'https://proclubs.ea.com/',
    'Sec-Fetch-Mode': 'cors',
    'Sec-Fetch-Dest': 'empty',
}


@dataclass
class Result:
    success: bool
    status: int | None = None
    data: object = None
    detail: str = ''


def make_url(path, params):
    query = urlencode({'platform': PLATFORM, **params})
    return BASE + path + '?' + query


def get_json(url, headers, timeout=15):
    """One GET; no loops/retries beyond the explicitly listed profile comparison."""
    request = Request(url, headers=headers)
    try:
        with urlopen(request, timeout=timeout) as response:
            status = response.status
            # Protect against unexpected large HTML/challenge responses.
            content = response.read(2_000_001)
            if len(content) > 2_000_000:
                return Result(False, status=status, detail='oversized response')
            data = json.loads(content)
            if not isinstance(data, (dict, list)):
                return Result(False, status=status, detail='unexpected JSON root')
            return Result(True, status=status, data=data)
    except HTTPError as error:
        return Result(False, status=error.code, detail=f'HTTP {error.code}')
    except (URLError, TimeoutError, OSError) as error:
        return Result(False, detail=type(error).__name__ + ': ' + str(error)[:120])
    except (UnicodeError, ValueError) as error:
        return Result(False, detail='invalid JSON: ' + type(error).__name__)


def summarize(name, result):
    if not result.success:
        return f'HATA {name}: {result.detail}'
    data = result.data
    if name == 'Takim':
        obj = data[0] if isinstance(data, list) and data else data
        if isinstance(obj, dict):
            return (f'OK {name}: HTTP {result.status}; gamesPlayed='
                    f'{obj.get("gamesPlayed", "?")}; wins={obj.get("wins", "?")}')
    if name == 'Oyuncular':
        rows = data.get('members', []) if isinstance(data, dict) else data
        return f'OK {name}: HTTP {result.status}; records={len(rows)}'
    if name == 'Maclar':
        rows = data if isinstance(data, list) else data.get('matches', [])
        return f'OK {name}: HTTP {result.status}; records={len(rows)}'
    return f'OK {name}: HTTP {result.status}; JSON={type(data).__name__}'


def main():
    print('EA FC 27 Newkankasitle - corrected GitHub Actions probe', flush=True)
    print('Club: 2434404; platform: common-gen5; public GET only', flush=True)
    name, path, params = ENDPOINTS[0]
    url = make_url(path, params)
    print('Profile A: documented browser-like headers, Python urllib', flush=True)
    first = get_json(url, HEADERS_A)
    print(summarize(name, first), flush=True)
    headers = HEADERS_A
    if not first.success and first.status == 403:
        print('Profile B: same headers plus same-site Referer/fetch metadata', flush=True)
        time.sleep(2)
        first = get_json(url, HEADERS_B)
        print(summarize(name, first), flush=True)
        headers = HEADERS_B
    if not first.success:
        print('SONUC: EA Takim endpoint not accessible from GitHub runner. '
              'Other requests skipped to avoid unnecessary traffic.', flush=True)
        return 1
    all_ok = True
    for name, path, params in ENDPOINTS[1:]:
        time.sleep(2)
        result = get_json(make_url(path, params), headers)
        print(summarize(name, result), flush=True)
        all_ok &= result.success
    if all_ok:
        print('SONUC: 3/3 OK. GitHub runner can read all club data with corrected client.', flush=True)
        return 0
    print('SONUC: Partial access; inspect individual endpoint errors.', flush=True)
    return 1


if __name__ == '__main__':
    sys.exit(main())
