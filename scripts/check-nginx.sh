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
def get(path, host='zolotoy.dev', method='GET', headers=None):
    connection = http.client.HTTPConnection('127.0.0.1', port, timeout=3)
    try:
        connection.request(method, path, headers={'Host': host, **(headers or {})})
        response = connection.getresponse()
        return response.status, {key.lower(): value for key, value in response.getheaders()}, response.read()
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
    print('Nginx public Markdown/llms.txt GET/HEAD, canonical, MIME, caching and staging isolation passed')
finally:
    process.terminate()
    try:
        process.wait(timeout=10)
    except subprocess.TimeoutExpired:
        process.kill()
        process.wait()
PY
