"""Linux Docker: two socket peers and a disposable HTTPS receiver, no public ports."""
from contextlib import ExitStack
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import re
import secrets
import ssl
import subprocess
import sys
import tempfile
import threading
from urllib.parse import urlencode


def docker(*args, data=b''):
    return subprocess.check_output(['docker', *args], input=data, timeout=30).decode().strip()


class TestServer(ThreadingHTTPServer):
    status: int
    requests: list[tuple]


class Receiver(BaseHTTPRequestHandler):
    def log_message(self, format, *args):
        pass

    def do_POST(self):
        assert isinstance(self.server, TestServer)
        body = self.rfile.read(int(self.headers['Content-Length']))
        self.server.requests.append((self.path, self.headers['Authorization'],
                                     self.headers['Content-Type'], json.loads(body)))
        self.send_response(self.server.status)
        if self.server.status == 307:
            self.send_header('Location', '/unexpected')
        self.send_header('Content-Length', '0')
        self.end_headers()


def receiver(clean, gateway):
    folder = Path(clean.enter_context(tempfile.TemporaryDirectory(dir=Path.cwd())))
    cert, key = folder / 'test.crt', folder / 'test.key'
    subprocess.run(['openssl', 'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1',
                    '-subj', '/CN=fixture', '-addext', 'subjectAltName=IP:' + gateway,
                    '-keyout', key, '-out', cert], check=True, capture_output=True, timeout=30)
    cert.chmod(0o644)
    tls = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    tls.load_cert_chain(cert, key)
    server = clean.enter_context(TestServer((gateway, 0), Receiver))
    server.requests = []
    server.status = 202
    server.socket = tls.wrap_socket(server.socket, server_side=True)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    clean.callback(server.shutdown)
    return server, cert


def address(cid):
    return docker('inspect', '-f', '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}', cid)


def check(image, clean):
    network = 'blog-test-' + secrets.token_hex(6)
    docker('network', 'create', '--internal', network)
    clean.callback(docker, 'network', 'rm', network)
    gateway = docker('network', 'inspect', '-f', '{{(index .IPAM.Config 0).Gateway}}', network)
    server, cert = receiver(clean, gateway)

    def start(*args):
        cid = docker('run', '-d', '--network', network, '--read-only', '--cap-drop=ALL',
                     '--security-opt=no-new-privileges', *args)
        clean.callback(docker, 'rm', '-f', cid)
        return cid

    trusted = start('--entrypoint', 'sleep', image, '180')
    other = start('--entrypoint', 'sleep', image, '180')
    assert address(trusted) and address(trusted) != address(other)
    opts = ['-e', 'ENVIRONMENT=production', '-e', 'CANONICAL_ORIGIN=https://Example.TEST:443',
            '-e', 'TRUSTED_PROXY_CIDRS=' + address(trusted) + '/32',
            '-e', 'CSRF_SECRET=' + secrets.token_hex(32), '-e', 'CONTACT_PROVIDER=webhook',
            '-e', 'CONTACT_WEBHOOK_TOKEN=fixture-only', '-e', 'CONTACT_DELIVERY_TIMEOUT=2s',
            '-e', f'CONTACT_WEBHOOK_URL=https://{gateway}:{server.server_port}/messages']
    for trust_cert in (True, False):
        mount = ['-v', f'{cert}:/etc/ssl/certs/ca-certificates.crt:ro'] if trust_cert else []
        app = start(*mount, *opts, image)
        health = docker('exec', app, 'curl', '-fsS', '--retry', '4', '--retry-connrefused',
                        '--max-time', '2', 'http://127.0.0.1:8080/healthz')
        assert health == 'ok'
        url = f'http://{address(app)}:8080/contact'
        request = ['curl', '--noproxy', '*', '-siS', '--max-time', '5', '-H', 'Host: example.test',
                   '-H', 'X-Forwarded-Proto: https', '-H', 'X-Forwarded-For: 192.0.2.10', url]
        page = docker('exec', trusted, *request)
        assert page.split()[1] == '200', page.splitlines()[0]
        denied = subprocess.run(['docker', 'exec', other, *request], capture_output=True, timeout=10)
        assert denied.returncode in (52, 56) and not denied.stdout, 'expected closed socket'
        cookie, = re.findall(r'(?im)^Set-Cookie: ([^;]+)', page)
        csrf, = re.findall(r'name="_csrf" value="([^"]+)"', page)
        assert cookie.endswith('=' + csrf)
        message = {'name': 'A & B', 'email': 'reader+test@example.test', 'message': '界' * 5000}
        payload = urlencode(dict(_csrf=csrf, website='', **message)).encode()
        for status in ([202, 307, 503] if trust_cert else [202]):
            server.requests.clear()
            server.status = status
            reply = docker('exec', '-i', trusted, *request, '-H', 'Origin: https://example.test',
                           '-H', 'Cookie: ' + cookie, '-H', 'HX-Request: true',
                           '--data-binary', '@-', data=payload)
            success = trust_cert and status == 202
            assert reply.split()[1] == ('200' if success else '502'), reply.splitlines()[0]
            assert ('data-contact-success' in reply) == success
            assert 'x-contact-fragment: 1' in reply.lower() and 'reader+test' not in reply
            expected = ('/messages', 'Bearer fixture-only', 'application/json', message)
            assert server.requests == ([expected] if trust_cert else []), 'unexpected delivery'
            print(f'Peer admission, HTTPS {status}, trusted cert={trust_cert}: OK')


if __name__ == '__main__':
    if not __debug__ or sys.platform != 'linux':
        sys.exit('Requires unoptimized Python on a local Linux Docker host')
    with ExitStack() as stack:
        check(sys.argv[1], stack)
