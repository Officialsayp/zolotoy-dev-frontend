#!/usr/bin/env bash
# Validate the routing profile locally; no live service or TLS files are used.
set -euo pipefail
repo_root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
command -v nginx >/dev/null
scratch=$(mktemp -d)
trap 'rm -rf "$scratch"' EXIT
python3 - "$repo_root" "$scratch" <<'PY'
from pathlib import Path
import sys
import http.client
import gzip
import socket
import subprocess
import time
root, scratch = map(Path, sys.argv[1:])
profile = root / 'deploy/nginx'
(scratch / 'router.js').write_bytes((profile / 'zolotoy-routes.js').read_bytes())
(scratch / 'routes.conf').write_text((profile / 'zolotoy-routes.conf').read_text().replace('/etc/nginx/zolotoy-routes.js', str(scratch / 'router.js')))
with socket.socket() as sock:
    sock.bind(('127.0.0.1', 0))
    port = sock.getsockname()[1]
# Only synthetic public fixtures are placed in this isolated directory.
scratch.chmod(0o755)
(scratch / 'index.html').write_text('<html>canonical HTML</html>')
(scratch / '404.html').write_text('<html>404</html>')
(scratch / 'llms.txt').write_text('# Test index\n')
(scratch / 'release-id.txt').write_text('fixture-release\n')
(scratch / 'demo').mkdir()
(scratch / 'demo' / 'index.html').write_text('<html>demo HTML</html>')
worker_body = b'/* synthetic worker */\n' * 100
(scratch / 'demo' / 'mockServiceWorker.js').write_bytes(worker_body)
(scratch / 'assets').mkdir()
js_body = b'const fixture = "static asset";\n' * 100
css_body = b'.fixture { color: black; }\n' * 100
html_body = b'<html>' + b'<p>static HTML</p>' * 100 + b'</html>'
for name, body in (
    ('app-AbCd1234.js', js_body),
    ('style-EfGh5678.css', css_body),
    ('small-IjKl9012.js', b'/* small */'),
    ('unhashed.js', js_body),
):
    (scratch / 'assets' / name).write_bytes(body)
(scratch / 'compression-fixture.html').write_bytes(html_body)
public = ('/', '/architecture/', '/services/order/', '/services/auth/', '/services/notification/', '/services/url-shortener/')
paths = [prefix + path for path in public for prefix in ('', '/ru')]
for path in paths:
    target = scratch / (path.lstrip('/') + 'index.md')
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text('# Markdown fixture ' + path + '\n', encoding='utf-8')
(scratch / 'ru' / '404.html').write_text('<html>404 RU</html>')
(scratch / 'nginx.conf').write_text(f'''
load_module /usr/lib/nginx/modules/ngx_http_js_module.so;
load_module /usr/lib/nginx/modules/ngx_http_headers_more_filter_module.so;
pid {scratch}/nginx.pid;
error_log stderr;
events {{}}
http {{
    access_log off;
    client_body_temp_path {scratch}/client_body;
    proxy_temp_path {scratch}/proxy;
    fastcgi_temp_path {scratch}/fastcgi;
    uwsgi_temp_path {scratch}/uwsgi;
    scgi_temp_path {scratch}/scgi;
    include /etc/nginx/mime.types;
    server {{
        listen 127.0.0.1:{port};
        server_name zolotoy.dev origin.zolotoy.dev;
        root {scratch};
        include {scratch}/routes.conf;
    }}
}}
''')
command = ['nginx', '-p', str(scratch) + '/', '-c', str(scratch / 'nginx.conf')]
subprocess.run(command + ['-t'], check=True)
# Run a private loopback fixture only; no installed Nginx service or TLS.
process = subprocess.Popen(command + ['-g', 'daemon off;'])
security_headers = {
    'strict-transport-security': 'max-age=604800',
    'content-security-policy': "default-src 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; script-src 'self' 'sha256-SyHEn2yHawF4vHPT/oxYz+ZaJmQxBNs3276GOhXFh0Q='; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self' https://order-api.zolotoy.dev https://auth-api.zolotoy.dev https://notification-api.zolotoy.dev https://shortener-api.zolotoy.dev; worker-src 'self'; frame-src 'none'",
    'x-content-type-options': 'nosniff',
    'x-frame-options': 'DENY',
    'referrer-policy': 'strict-origin-when-cross-origin',
    'permissions-policy': 'camera=(), microphone=(), geolocation=()',
}
def get(path, host='zolotoy.dev', method='GET', headers=None):
    connection = http.client.HTTPConnection('127.0.0.1', port, timeout=3)
    try:
        connection.request(method, path, headers={'Host': host, **(headers or {})})
        response = connection.getresponse()
        raw_headers = response.getheaders()
        for name in ('vary', 'content-encoding'):
            assert sum(k.lower() == name for k, _ in raw_headers) <= 1, (host, method, path, name)
        for name, value in security_headers.items():
            actual = [v for k, v in raw_headers if k.lower() == name]
            assert actual == [value], (host, method, path, response.status, name, actual)
        return response.status, {key.lower(): value for key, value in raw_headers}, response.read()
    finally:
        connection.close()
try:
    for _ in range(50):
        try:
            if get('/_health')[0] == 200:
                break
        except OSError:
            if process.poll() is not None:
                raise RuntimeError('Nginx fixture exited')
        time.sleep(0.1)
    else:
        raise RuntimeError('Nginx fixture did not start')
    for host in ('zolotoy.dev', 'origin.zolotoy.dev'):
        for path in paths:
            md = path + 'index.md'
            for method in ('GET', 'HEAD'):
                status, headers, body = get(md, host, method)
                assert status == 200, (host, md, method, status)
                assert headers['content-type'].lower() == 'text/markdown; charset=utf-8', headers
                assert headers['link'] == '<https://zolotoy.dev' + path + '>; rel="canonical"', headers
                assert headers['cache-control'] == 'public, max-age=0, must-revalidate', headers
                assert headers.get('x-robots-tag') == ('noindex,nofollow' if host.startswith('origin.') else None), headers
                assert body == (('# Markdown fixture ' + path + '\n').encode() if method == 'GET' else b'')
        status, headers, body = get('/llms.txt', host)
        assert status == 200 and headers['content-type'].startswith('text/plain') and body == b'# Test index\n'
        status, headers, body = get('/', host, headers={'Accept': 'text/markdown'})
        assert status == 200 and headers['content-type'].startswith('text/html') and 'link' not in headers
        for path in ('/missing/index.md', '/ru/missing/index.md', '/demo/index.md'):
            status, headers, _ = get(path, host)
            assert status == 404 and 'link' not in headers, (path, status, headers)
        # Exercise header inheritance through native/static and njs responses.
        status, headers, body = get('/_health', host)
        assert status == 200 and body == b'ok' and headers['cache-control'] == 'no-store'
        status, headers, body = get('/_release', host)
        assert status == 200 and body == b'fixture-release\n' and headers['cache-control'] == 'no-store'
        status, headers, body = get('/_release', host, headers={'Range': 'bytes=0-6'})
        assert status == 206 and body == b'fixture', (status, headers, body)
        status, headers, _ = get('/_release', host, headers={'Range': 'bytes=9999-'})
        assert status == 416 and 'cache-control' not in headers, (status, headers)
        status, headers, body = get('/', host)
        assert status == 200 and headers.get('etag')
        status, headers, body = get('/', host, headers={'If-None-Match': headers['etag']})
        assert status == 304 and body == b'', (status, headers, body)
        status, headers, _ = get('/architecture', host)
        assert status == 307 and headers['location'] == '/architecture/'
        status, headers, _ = get('/demo', host)
        assert status == 308 and headers['location'].endswith('/demo/')
        for path, expected in (('/demo/', b'<html>demo HTML</html>'),
                               ('/demo/orders/123', b'<html>demo HTML</html>'),
                               ('/demo/mockServiceWorker.js', worker_body)):
            status, headers, body = get(path, host)
            assert status == 200 and body == expected, (path, status, body)
        # F4: representation-only change for content-hashed public JS/CSS.
        for path, expected in (('/assets/app-AbCd1234.js', js_body),
                               ('/assets/style-EfGh5678.css', css_body)):
            status, identity, body = get(path, host, headers={'Accept-Encoding': 'identity'})
            assert status == 200 and body == expected and 'content-encoding' not in identity
            status, compressed, body = get(path, host, headers={'Accept-Encoding': 'gzip'})
            assert status == 200 and compressed['content-encoding'] == 'gzip'
            assert gzip.decompress(body) == expected and len(body) < len(expected)
            for name in ('cache-control', 'content-type', 'vary', 'x-robots-tag'):
                assert identity.get(name) == compressed.get(name), (path, name)
            assert compressed['cache-control'] == 'public, max-age=0, must-revalidate'
            assert compressed['vary'].lower() == 'accept-encoding'
            status, _, body = get(path, host, 'HEAD', {'Accept-Encoding': 'gzip'})
            assert status == 200 and body == b''
            status, _, body = get(path, host, headers={
                'Accept-Encoding': 'gzip', 'If-None-Match': compressed['etag'],
            })
            assert status == 304 and body == b''
            status, headers, body = get(path, host, headers={'Accept-Encoding': 'gzip;q=0'})
            assert status == 200 and body == expected and 'content-encoding' not in headers
        for path, expected in (
            ('/assets/small-IjKl9012.js', b'/* small */'),
            ('/assets/unhashed.js', js_body),
            ('/compression-fixture.html', html_body),
            ('/demo/mockServiceWorker.js', worker_body),
            ('/llms.txt', b'# Test index\n'),
        ):
            status, headers, body = get(path, host, headers={'Accept-Encoding': 'gzip'})
            assert status == 200 and body == expected and 'content-encoding' not in headers, path
        status, headers, _ = get('/assets/missing-ZzZz1234.js', host,
                                 headers={'Accept-Encoding': 'gzip'})
        assert status == 404 and 'content-encoding' not in headers
        for path in ('/', '/demo/orders/123'):
            status, _, _ = get(path, host, 'POST')
            assert status == 405, (path, status)
        # Native Nginx error before njs dispatch: an invalid Host.
        status, _, _ = get('/', host='bad host')
        assert status == 400
        # A pending site is a synthetic fixture only, not a live release mutation.
        index = scratch / 'index.html'
        pending = scratch / 'index.pending'
        index.rename(pending)
        try:
            status, headers, body = get('/', host)
            assert status == 503 and body == b'Frontend deployment pending'
            assert headers['cache-control'] == 'no-store'
        finally:
            pending.rename(index)
    print('Nginx public Markdown/llms.txt GET/HEAD, canonical, MIME, caching and staging isolation passed')
    print('F4 hashed JS/CSS compression, identity, q=0, HEAD/304 and excluded paths passed')
    print('Six singleton security headers verified across both fixture hosts and 200/206/304/307/308/400/404/405/416/503 responses')
finally:
    process.terminate()
    try:
        process.wait(timeout=10)
    except subprocess.TimeoutExpired:
        process.kill()
        process.wait()
PY
