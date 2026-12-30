"""Run with python -m tools.export_report to create a private local audit."""
from collections import Counter
import csv
from datetime import datetime
from html import escape
from pathlib import Path
from tools.library_audit import CORE, EXTRA
from tools.library_report import LIBRARY_ROOT, library_report
from tools.library_settings import read_library_root


def export(root, directory):
    report = library_report(root)
    directory.mkdir(parents=True, exist_ok=True)
    total = len(report["items"])
    complete = report["complete"]
    summary = f'{total} odczytanych książek · {complete} z kompletem podstawowych danych · {total-complete} do uzupełnienia · {len(report["errors"])} błędów OPF lub katalogów'
    lines = ["""<!doctype html><html lang="pl"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>Stan biblioteki · Metadata Studio</title>
<style>body{background:#f4f7f9;color:#193142;font:16px/1.5 system-ui;margin:auto;max-width:1060px;padding:4vw}header{color:white;background:#123844;border-radius:20px;padding:28px}h1{font-size:32px;margin:12px 0}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px}a,details{display:block;color:inherit;text-decoration:none;background:white;border-radius:10px;padding:15px;overflow-wrap:anywhere}a:hover{background:#e2f0ef}b{float:right}progress{display:block;margin-top:8px;accent-color:#07837e;width:100%}details{margin:8px 0}summary{cursor:pointer}small{display:block;opacity:.8}li{margin:10px 0}</style>
<header id="top">METADATA STUDIO &nbsp; / &nbsp; CALIBRE<h1>Stan biblioteki</h1>""",
        escape(summary), '<small>' + datetime.now().strftime('%d.%m.%Y %H:%M') + ' · ' + escape(str(root)) + '</small></header>',
        '<p>Źródłem są lokalne kopie OPF. Podstawowe kryteria obejmują tytuł, autora, opis, język, wydawcę, datę wydania, numer tomu dla serii, czytelną okładkę i plik książki. Pozostałe oznaczenia są pomocnicze. Możliwe duplikaty mają zgodny ISBN lub tytuł i autorów. Różne wydania mogą być odrębnymi książkami.</p><main>']
    if report["unavailable"]:
        lines.insert(-1, "<p>Niewykryte kolumny opcjonalne — " + escape(", ".join(report["unavailable"])) + "</p>")
    sizes = Counter(tuple(b["cover"][:2]) for b in report["items"] if b["cover"])
    lines.insert(-1, "<h2>Najczęstsze rozdzielczości okładek</h2><p>" + " &nbsp; · &nbsp; ".join(
        f"{w} × {h} px ({n})" for (w, h), n in sizes.most_common(6)
    ) + "</p><h2>Braki i ostrzeżenia</h2>")
    details = []
    issues = sorted(set(report["counts"]) | set(EXTRA) | CORE, key=lambda k:-report["counts"].get(k,0))
    for i, key in enumerate(issues):
        name = escape(EXTRA.get(key, 'Brak pola „'+key+'”'))
        count = report["counts"].get(key,0)
        lines.append(f'<a href="#i{i}"><b>{count}</b>{name}<progress value="{count}" max="{max(total,1)}"></progress></a>')
        details.append(f'<details id="i{i}"><summary>{name} · {count}</summary><ol>')
        for book in report["items"]:
            if key in book["issues"]:
                details.append('<li>'+escape(book["title"]+' — '+book["authors"])+'<small>'+escape(book["folder"])+'</small></li>')
        details.append('</ol><a href="#top">↑ Wróć do podsumowania</a></details>')
    lines.extend(['</main><h2>Lista książek według problemu</h2>', *details, '<h2>Błędy odczytu</h2>', *[f'<p>{escape(path)}</p>' for path in report["errors"]],
                  """<script>function show(){const el=document.getElementById(location.hash.slice(1));if(el?.tagName==='DETAILS'){el.open=true;el.scrollIntoView()}}onhashchange=show;show()</script></html>"""])
    (directory/'raport.html').write_text('\n'.join(lines), encoding='utf-8')
    with (directory/'ksiazki.csv').open('w', newline='', encoding='utf-8-sig') as file:
        writer = csv.writer(file, delimiter=';')
        writer.writerow(['Tytuł','Autorzy','ISBN','Szerokość','Wysokość','Bajty','Komplet podstawowy','Uwagi','Folder'])
        for b in report['items']:
            row = [b['title'], b['authors'], b['isbn'], *(b['cover'] or ['','','']), 'Tak' if b['complete'] else 'Nie',
                   ' | '.join(EXTRA.get(k,'Brak '+k) for k in b['issues']), b['folder']]
            writer.writerow("'"+v if isinstance(v,str) and v.lstrip().startswith(('=','+','-','@')) else v for v in row)
    print(summary,report['counts'])


if __name__ == '__main__':
    base = Path(__file__).resolve().parents[1]
    export(read_library_root(base/'.metadata-filler-settings.json', LIBRARY_ROOT), base/'reports')
