"""Exercise a built image without public ports, production settings or a real webhook."""
import base64
import gzip
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys
import time
from urllib.parse import urlencode
from xml.etree import ElementTree as ET


def docker(*args, data=b''):
    return subprocess.check_output(['docker', *args], input=data, timeout=30)


def check_webhook_settings(image):
    # Exercise the actual startup path without allowing any outbound connections.
    base = 'https://receiver.example.test/'
    for url_len, token_len in [(8192, 4096), (8193, 4096), (8192, 4097)]:
        probe = docker('run', '-d', '--network=none', '--read-only', '--cap-drop=ALL',
                       '--security-opt=no-new-privileges', '-e', 'ENVIRONMENT=test',
                       '-e', 'CONTACT_PROVIDER=webhook',
                       '-e', 'CONTACT_WEBHOOK_URL=' + base.ljust(url_len, 'a'),
                       '-e', 'CONTACT_WEBHOOK_TOKEN=' + 't' * token_len, image).decode().strip()
        try:
            if (url_len, token_len) == (8192, 4096):
                assert docker('exec', probe, 'curl', '-fsS', '--retry', '4', '--retry-connrefused',
                              '--max-time', '2', 'http://127.0.0.1:8080/healthz') == b'ok\n'
            else:
                code = subprocess.check_output(['docker', 'wait', probe], timeout=6)
                assert code.strip() == b'2', (url_len, token_len, code)
        finally:
            docker('rm', '-f', probe)
    print('Webhook configuration boundaries passed')


def request(path, status=200, headers=None, form=None):
    args = ['exec', '-i', cid, 'curl', '--max-time', '5', '-siS']
    for key, value in (headers or {}).items():
        args.extend(['-H', f'{key}: {value}'])
    data = b''
    if form is not None:
        args.extend(['--data-binary', '@-'])
        data = urlencode(form).encode()
    raw = docker(*args, 'http://127.0.0.1:8080' + path, data=data)
    head, body = raw.split(b'\r\n\r\n', 1)
    lines = head.decode().split('\r\n')
    assert int(lines[0].split()[1]) == status, (path, status, lines[0])
    fields = {k.lower(): v.strip() for k, v in (s.split(':', 1) for s in lines[1:])}
    return fields, body


def check_pages():
    headers, home = request('/')
    assert 'wasm-unsafe-eval' not in headers['content-security-policy']
    pierogi_headers, pierogi = request('/pierogi')
    assert pierogi_headers['content-security-policy'] == headers['content-security-policy']
    assert b'http://localhost:8080' in pierogi and b'@@' not in pierogi
    assert b'/assets/pierogi.' in pierogi and b'/assets/pierogi.' not in home
    request('/assets/pierogi.html', 404)
    headers, blot = request('/blot')
    assert "script-src 'self' 'wasm-unsafe-eval'" in headers['content-security-policy']
    assert "microphone=()" in headers['permissions-policy']
    assert b'/blot' in blot and b'Soft Tissue' in blot
    rss = ET.fromstring(request('/rss.xml')[1])
    urls = [node.text for node in rss.findall('channel/item/link')]
    sitemap = ET.fromstring(request('/sitemap.xml')[1])
    locations = {n.text for n in sitemap.findall('{*}url/{*}loc')}
    assert set(urls) <= locations
    assert 'http://localhost:8080/blot' in locations
    assert 'http://localhost:8080/pierogi' in locations
    assert 'http://localhost:8080/posts/rewriting-rionlyu-in-blood' in urls
    assert b'Sitemap: http://localhost:8080/sitemap.xml' in request('/robots.txt')[1]
    assert b'Nothing here.' in request('/missing', 404)[1]
    projects = request('/projects')[1]
    assert b'kube-job-doctor' in projects and b'href="/pierogi"' in projects
    for url in urls:
        path = url.removeprefix('http://localhost:8080')
        assert path.startswith('/posts/') and path.encode() in home
        h, body = request(path)
        ld = re.search(rb'<script type="application/ld\+json">(.*?)</script>', body, re.S)[1]
        assert json.loads(ld)['mainEntityOfPage'] == url
        digest = base64.b64encode(hashlib.sha256(ld).digest()).decode()
        assert f"'sha256-{digest}'" in h['content-security-policy']
        gz, packed = request(path, headers={'Accept-Encoding': 'gzip'})
        assert gzip.decompress(packed) == body and gz['etag'] != h['etag']
        assert not request(path, 304, {'If-None-Match': h['etag']})[1]
    dist = Path('web/assets/dist')
    for name in json.loads((dist / 'manifest.json').read_text()).values():
        h, body = request('/assets/' + name, headers={'Accept-Encoding': 'gzip'})
        assert 'immutable' in h['cache-control']
        data = (dist / name).read_bytes()
        if name.endswith(('.webp', '.mp3', '.woff2', '.jpg')):
            assert 'content-encoding' not in h and body == data
        else:
            assert gzip.decompress(body) == data
        if name.endswith('.wasm'):
            assert h['content-type'] == 'application/wasm' and data.startswith(b'\0asm')
        if name.endswith('.mp3'):
            assert h['content-type'] == 'audio/mpeg'
    print('Public pages, feeds, JSON-LD/CSP, conditional requests and assets passed')


def check_contact():
    h, html = request('/contact')
    assert h['cache-control'] == 'no-store'
    cookie = h['set-cookie']
    assert 'HttpOnly' in cookie and 'SameSite=Strict' in cookie
    token = re.search(rb'name="_csrf" value="([^"]+)"', html)[1].decode()
    fields = dict(_csrf=token, name='Synthetic test', email='test@example.test',
                  message='Only for isolated CI.', website='')
    headers = {'Cookie': cookie.split(';')[0], 'HX-Request': 'true'}
    for status, patch in [(400, {'extra': '1'}), (403, {'_csrf': 'wrong'}),
                          (422, {'email': 'invalid'}), (204, {'website': 'bot'}),
                          (413, {'message': 'x' * 66000})]:
        h, html = request('/contact', status, headers, fields | patch)
        assert b'data-contact-success' not in html
        if status == 422:
            assert b'aria-invalid="true"' in html and b'Only for isolated CI.' not in html
    h, html = request('/contact', 200, headers, fields)
    assert h['x-contact-fragment'] == '1' and b'<!doctype' not in html
    assert b'data-contact-success' in html
    h, html = request('/contact', 200, {'Cookie': headers['Cookie']}, fields)
    assert b'<!doctype' in html and b'data-contact-success' in html
    h, html = request('/contact', 429, headers, fields)
    assert int(h['retry-after']) > 0 and b'data-contact-success' not in html
    print('Isolated devnull form tests passed (no delivery claimed)')


if __name__ == '__main__':
    if not __debug__:
        sys.exit('Run without -O: assertions are required')
    check_webhook_settings(sys.argv[1])
    cid = docker('run', '-d', '--network=none', '--read-only', '--cap-drop=ALL',
                 '--security-opt=no-new-privileges', '-e', 'CONTACT_RATE_LIMIT=2',
                 '-e', 'CONTACT_PROVIDER=devnull', sys.argv[1]).decode().strip()
    try:
        for attempt in range(20):
            try:
                assert request('/healthz')[1] == b'ok\n'
                break
            except subprocess.CalledProcessError:
                if attempt == 19:
                    raise
                time.sleep(.2)
        check_pages()
        check_contact()
    finally:
        docker('rm', '-f', cid)
