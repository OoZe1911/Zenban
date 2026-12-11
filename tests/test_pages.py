import re
from pathlib import Path

import pytest


def test_board_page_is_served(client):
    resp = client.get("/")
    assert resp.status_code == 200
    assert resp.mimetype == "text/html"
    html = resp.get_data(as_text=True)
    assert "To Do" in html and "In Progress" in html and "Done" in html


@pytest.mark.parametrize("path, text", [("/backlog", "Backlog"), ("/archive", "Archive")])
def test_list_pages_are_served(client, path, text):
    resp = client.get(path)
    assert resp.status_code == 200
    assert resp.mimetype == "text/html"
    assert text in resp.get_data(as_text=True)


def test_assets_are_self_hosted(client):
    for path in ("/static/css/zenban.css", "/static/js/common.js",
                 "/static/js/board.js", "/static/js/card-modal.js",
                 "/static/js/dnd.js", "/static/js/backlog.js",
                 "/static/js/archive.js", "/static/js/filters.js",
                 "/static/js/date-picker.js",
                 "/static/fonts/InterVariable.woff2",
                 "/static/favicon.ico",
                 "/static/logo.png"):
        resp = client.get(path)
        assert resp.status_code == 200, path
        resp.close()


def test_page_loads_nothing_from_the_internet(client):
    texts = [client.get(page).get_data(as_text=True) for page in ("/", "/backlog", "/archive")]
    texts.append(client.get("/static/css/zenban.css").get_data(as_text=True))
    for text in texts:
        assert "http://" not in text.replace("http://www.w3.org", "")
        assert "https://" not in text


# Zenban may be served under a prefix (e.g. /zenban/ behind a reverse proxy),
# so pages, styles and scripts must only use relative paths.
STATIC = Path(__file__).resolve().parent.parent / "zenban" / "static"


def test_pages_use_relative_paths_only(client):
    for page in ("/", "/backlog", "/archive"):
        html = client.get(page).get_data(as_text=True)
        links = re.findall(r'(?:href|src|action)="([^"]*)"', html)
        assert links, page
        for link in links:
            assert not link.startswith("/"), f"{page}: {link}"
            # Pages all live at the same level, so links resolve from the root here.
            if link.startswith("static/"):
                resp = client.get("/" + link)
                assert resp.status_code == 200, f"{page}: {link}"
                resp.close()


def test_scripts_and_styles_use_relative_paths_only():
    for path in [*STATIC.glob("js/*.js"), *STATIC.glob("css/*.css")]:
        text = path.read_text(encoding="utf-8")
        assert not re.search(r"""fetch\(\s*["'`]/""", text), path.name
        assert not re.search(r"""location(\.href)?\s*=\s*["'`]/""", text), path.name
        assert not re.search(r"""url\(\s*["']?/""", text), path.name
