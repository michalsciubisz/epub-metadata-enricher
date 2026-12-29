"""Refresh the static offline demo shell from the production HTML."""
if __package__:
    from .frontend import UI, index_html
else:
    from frontend import UI, index_html


def build():
    root = UI.parent
    html = index_html()
    html = html.replace('name="calibre-metadata-app"', 'name="metadata-demo"')
    html = html.replace('href="logo.png"', 'href="../graphics/logo.png"')
    html = html.replace('<title>Metadane do Calibre</title>', '<title>Metadata Studio · Demo</title>')
    html = html.replace('<script defer src="', '<script defer src="../calibre-ui/')
    entry = '<script defer src="../calibre-ui/script.js"></script>'
    adapters = ("demo.js", "script.js", "enhancements.js")
    html = html.replace(entry, "".join(f'<script defer src="{file}"></script>\n' for file in adapters) + entry)
    html = html.replace('<main>', '''<main>
<div id="demo-bar"><strong>DEMO</strong><span data-en="Sample data only">Dane przykładowe · bez zapisu w Calibre</span>
<button class="quiet" id="demo-fill" data-en="Fill example">Wstaw przykład</button>
<button class="quiet" id="demo-review" data-en="Review example">Pokaż porównanie</button></div>''')
    (root / "mockup/index.html").write_text(html, encoding="utf-8", newline="\n")


if __name__ == "__main__":
    build()
