def test_board_page_is_served(client):
    resp = client.get("/")
    assert resp.status_code == 200
    assert resp.mimetype == "text/html"
    html = resp.get_data(as_text=True)
    assert "To Do" in html and "In Progress" in html and "Done" in html


def test_backlog_page_is_served(client):
    resp = client.get("/backlog")
    assert resp.status_code == 200
    assert resp.mimetype == "text/html"
    assert "Backlog" in resp.get_data(as_text=True)


def test_assets_are_self_hosted(client):
    for path in ("/static/css/zenban.css", "/static/js/common.js",
                 "/static/js/board.js", "/static/js/card-modal.js",
                 "/static/js/dnd.js", "/static/js/backlog.js",
                 "/static/fonts/InterVariable.woff2",
                 "/static/favicon.svg"):
        resp = client.get(path)
        assert resp.status_code == 200, path
        resp.close()


def test_page_loads_nothing_from_the_internet(client):
    texts = [client.get(page).get_data(as_text=True) for page in ("/", "/backlog")]
    texts.append(client.get("/static/css/zenban.css").get_data(as_text=True))
    for text in texts:
        assert "http://" not in text.replace("http://www.w3.org", "")
        assert "https://" not in text
