# Static file server for the Playwright suite (playwright.config.js starts it).
#
# The same server as `python3 -m http.server 18765 --bind 127.0.0.1` run from
# the repo root, with a deeper listen queue. http.server's queue holds 5
# waiting connections; one page of the real app asks for about 35 scripts at
# once, so with four workers loading pages together the connections past the
# queue were dropped ("The network connection was lost" in WebKit). A dropped
# script means a missing component, a blank page and a failed test: the cause
# of the CI failure on the 0.9.0 release commit (Dec 2026), reproduced
# locally with `CI=true npx playwright test` (3 failed, 12 flaky).
#
#   python3 tests/e2e/serve.py [port]      # default 18765

import functools
import http.server
import os
import sys


class Server(http.server.ThreadingHTTPServer):
    request_queue_size = 128
    daemon_threads = True


root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
port = int(sys.argv[1]) if len(sys.argv) > 1 else 18765
handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=root)

with Server(("127.0.0.1", port), handler) as httpd:
    httpd.serve_forever()
