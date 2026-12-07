import importlib.util
import json
import unittest
from io import BytesIO
from pathlib import Path
from unittest.mock import patch
from urllib.error import HTTPError

SRC = Path(__file__).resolve().parents[1] / 'scripts' / 'ea_baglanti_testi.py'
spec = importlib.util.spec_from_file_location('ea_probe', SRC)
mod = importlib.util.module_from_spec(spec)
import sys
sys.modules[spec.name] = mod
spec.loader.exec_module(mod)


class FakeResponse:
    def __init__(self, data):
        self.status = 200
        self.stream = BytesIO(json.dumps(data).encode('utf-8'))
    def __enter__(self):
        return self
    def __exit__(self, exc_type, exc_val, exc_tb):
        pass
    def read(self, amount):
        return self.stream.read(amount)


class ProbeTests(unittest.TestCase):
    def test_documented_headers(self):
        self.assertEqual(mod.HEADERS_A['Sec-Fetch-Site'], 'same-origin')
        self.assertIn('Chrome/141', mod.HEADERS_A['User-Agent'])
        self.assertIn('Sec-CH-UA', mod.HEADERS_A)
        self.assertNotIn('Referer', mod.HEADERS_A)
        self.assertEqual(mod.HEADERS_B['Referer'], 'https://proclubs.ea.com/')

    def test_correct_query_parameters(self):
        self.assertIn('clubIds=2434404', mod.make_url('clubs/matches', {'clubIds': '2434404'}))
        self.assertIn('platform=common-gen5', mod.make_url('members/stats', {'clubId':'2434404'}))

    def test_json_success(self):
        with patch.object(mod, 'urlopen', return_value=FakeResponse({'gamesPlayed': '63'})):
            response = mod.get_json('https://example.com', mod.HEADERS_A)
        self.assertTrue(response.success)
        self.assertEqual(response.data['gamesPlayed'], '63')

    def test_http_403(self):
        def fail(*_args, **_kwargs):
            raise HTTPError('https://example.com', 403, 'Forbidden', {}, None)
        with patch.object(mod, 'urlopen', side_effect=fail):
            response = mod.get_json('https://example.com', mod.HEADERS_A)
        self.assertFalse(response.success)
        self.assertEqual(response.status, 403)

    def test_main_fallback_to_profile_b(self):
        seen = []
        def fake_get(url, headers, timeout=15):
            seen.append(headers)
            if len(seen) == 1:
                return mod.Result(False, status=403, detail='HTTP 403')
            if '/members/' in url:
                return mod.Result(True, status=200, data={'members':[{'name':'X'}]})
            if '/matches' in url:
                return mod.Result(True, status=200, data=[])
            return mod.Result(True, status=200, data={'gamesPlayed':'63','wins':'24'})
        with patch.object(mod, 'get_json', side_effect=fake_get), patch.object(mod.time, 'sleep'):
            code = mod.main()
        self.assertEqual(code, 0)
        self.assertEqual(len(seen), 4)
        self.assertEqual(seen[1], mod.HEADERS_B)
        self.assertEqual(seen[2], mod.HEADERS_B)

    def test_main_stops_after_two_403s(self):
        with patch.object(mod, 'get_json', return_value=mod.Result(False, status=403, detail='HTTP 403')) as f, patch.object(mod.time, 'sleep'):
            code = mod.main()
        self.assertEqual(code, 1)
        self.assertEqual(f.call_count, 2)

    def test_invalid_json_graceful(self):
        class BrokenResponse(FakeResponse):
            def __init__(self):
                self.status = 200
                self.stream = BytesIO(b'<html>not json</html>')
        with patch.object(mod, 'urlopen', return_value=BrokenResponse()):
            response = mod.get_json('https://example.com', mod.HEADERS_A)
        self.assertFalse(response.success)
        self.assertEqual(response.detail, 'invalid JSON: JSONDecodeError')


if __name__ == '__main__':
    unittest.main()
