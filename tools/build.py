#!/usr/bin/env python3
"""Generate the island site (docs/) from data/ and templates/."""
import html
import json
import re
import shutil
import urllib.parse
from pathlib import Path
from string import Template

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
DOCS = ROOT / "docs"
HOME_TEMPLATE = ROOT / "templates" / "island-home.html"
FORUM_MARKER = "/*__FORUM__*/[]"

TOPIC_PAGE = Template("""<!doctype html>
<html lang="zh-Hant-TW">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>$title | $site_name</title>
<meta name="theme-color" content="#053049">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'%3E%3Ctext y='.9em' font-size='88'%3E🏝️%3C/text%3E%3C/svg%3E">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+TC:wght@400;500;700;900&display=swap" rel="stylesheet">
<link rel="canonical" href="$page_url">
<meta property="og:type" content="article">
<meta property="og:site_name" content="$site_name">
<meta property="og:title" content="$title｜$site_name">
<meta property="og:description" content="$tagline">
<meta property="og:url" content="$page_url">
<meta property="og:image" content="$og_image">
<meta name="twitter:card" content="summary_large_image">
<link rel="stylesheet" href="../../assets/css/style.css">
</head>
<body>
<div class="wrap">
  <header class="topbar">
    <a class="brand" href="../../index.html"><span>🏝️</span>$site_name</a>
    <div class="top-r"><a class="back-pill" href="$island_href">← 回$board_name</a><button class="fs-btn" id="fsBtn" type="button" aria-label="全螢幕"></button></div>
  </header>
  <section class="t-hero" style="--c:$c;--g1:$g1;--g2:$g2">
    <div class="res-band" aria-hidden="true">$residents</div>
    <span class="topic-badge">$board_icon $board_label</span>
    <h1 class="topic-title">$icon $title</h1>
    <p class="topic-tagline">$tagline</p>
    <p class="t-meta">✍ $author · $posted_at</p>
    <div class="topic-acts"><button class="topic-act" id="tShare" type="button" aria-label="複製這篇文章的連結">🔗 分享連結</button><button class="topic-act" id="tFav" type="button" aria-pressed="false">☆ 收藏</button></div>
    <div class="tag-row">
$tag_chips
    </div>
  </section>
  <article class="card content">
$content
  </article>
  <nav class="topic-nav">
$nav_prev
$nav_next
  </nav>
  <footer class="site-footer">
    整理自 AutoCAD顧問論壇 · <a href="$source_url" target="_blank" rel="noopener">論壇原文 ↗</a>
    <div class="license">© 蘋果爸／AutoCAD顧問論壇｜歡迎參考學習，禁止商業用途｜<a href="https://creativecommons.org/licenses/by-nc-nd/4.0/deed.zh-hant" target="_blank" rel="noopener license">CC BY-NC-ND 4.0 ↗</a></div>
  </footer>
</div>
<script>
(function () {
  if (window.parent === window) return;
  document.documentElement.classList.add("in-reader");
  document.addEventListener("click", function (e) {
    var a = e.target.closest(".topic-nav a");
    if (!a) return;
    e.preventDefault();
    if (a.getAttribute("href").indexOf("index.html") === 0 || a.getAttribute("href").indexOf("../../index.html") === 0) {
      window.parent.postMessage("close-reader", location.origin);
    } else {
      location.replace(a.href);
    }
  });
})();
</script>
<script src="../../assets/js/coins.js"></script>
<script>if(window.COINS&&window.top===window){COINS.start({ask:false});COINS.read(location.pathname)}</script>
<script src="../../assets/js/fullscreen.js"></script>
<script src="../../assets/js/lightbox.js"></script>
<script src="../../assets/js/topic-actions.js"></script>
</body>
</html>
""")



def bust(page):
    """給 assets/js 的腳本加上內容雜湊版本號，改版後瀏覽器一定會抓新檔（避免新網頁配到舊腳本）"""
    import hashlib

    def sub(m):
        f = DOCS / "assets" / "js" / m.group(2)
        v = hashlib.md5(f.read_bytes()).hexdigest()[:8] if f.exists() else "0"
        return m.group(1) + m.group(2) + "?v=" + v + '"'

    return re.sub(r'(src="(?:\.\./\.\./)?assets/js/)([\w-]+\.js)"', sub, page)

def load_json(p: Path):
    return json.loads(p.read_text(encoding="utf-8"))


def residents_html(res) -> str:
    spans = []
    for i, (emoji, kind) in enumerate(res):
        kind = "f" if kind == "f" else "w"
        spans.append(
            f'<span class="rs {kind} b{i}" style="--t:{9 + i * 3}s;--d:-{i * 2.3:.1f}s"><i><b>{emoji}</b></i></span>'
        )
    return "".join(spans)


FORUM_LINK = re.compile(r'<a\b([^>]*\bhref="https?://(?:www\.)?autocad-tw\.com/(t\d+)(?:p\d+)?-[^"#]*(?:#p?(\d+))?"[^>]*)>.*?</a>', re.S)
INLINE_END = re.compile(r'(?:\s|</(?:b|strong|font|span|u|i|em|small)>)*(?:</(?:p|div|h\d|li|td|th|blockquote)>|<br|<div|<p\b|$)')


def add_island_links(content: str, self_id: str, index: dict) -> str:
    """站長要求：文章裡的論壇連結保留，島上也有同一篇時，後面再加一個資源島連結（論壇掛掉時還看得到）。
    index：文章編號 -> (島 id, 標題)。連結帶回覆編號（#177395）且該則回覆自己有一篇時，連到那一篇。"""
    def sub(m):
        tid = m.group(2)
        if m.group(3) and "t" + m.group(3) in index:
            tid = "t" + m.group(3)
        if tid == self_id or tid not in index:
            return m.group(0)
        board_id, title = index[tid]
        href = f'../../{board_id}/{tid}/index.html'
        tip = html.escape(title, quote=True)
        if "tag-chip" in m.group(1):
            return m.group(0) + f'<a class="tag-chip" href="{href}" title="{tip}">🏝️ 資源島同一篇</a>'
        if INLINE_END.match(content, m.end()):
            return m.group(0) + f'<br><a class="isle-link" href="{href}">🏝️ 資源島同一篇：{html.escape(title)}</a>'
        return m.group(0) + f'（<a class="isle-link" href="{href}" title="{tip}">🏝️ 資源島同一篇</a>）'

    return FORUM_LINK.sub(sub, content)


def nav_link(href: str, label: str) -> str:
    return f'    <a class="btn-ghost" href="{href}">{html.escape(label)}</a>'


def load_topics():
    by_board = {}
    for tdir in sorted((DATA / "topics").iterdir()):
        meta_path = tdir / "meta.json"
        if not meta_path.exists():
            continue
        meta = load_json(meta_path)
        content = (tdir / "content.html").read_text(encoding="utf-8")
        meta["_content"] = content
        meta["_videos"] = len(re.findall(r"<iframe", content))
        meta["_dir"] = tdir
        by_board.setdefault(meta["board"], []).append(meta)
    # 站長要求：小屋（版區）裡的文章依「發文日期」排，新的在上；同一天的以文章編號大（較新）的在前。
    # 少數文章沒有發文日期時，借用「編號最接近」那篇的日期來排（只影響排序，頁面顯示的日期不變）。
    def topic_num(m):
        found = re.search(r"\d+", str(m.get("id", "")))
        return int(found.group()) if found else 0

    dated = sorted((topic_num(m), m["posted_at"]) for ms in by_board.values() for m in ms if m.get("posted_at"))

    def sort_date(m):
        if m.get("posted_at"):
            return m["posted_at"]
        n = topic_num(m)
        return min(dated, key=lambda x: abs(x[0] - n))[1] if dated else ""

    for topics in by_board.values():
        for m in topics:
            m["_sort"] = (sort_date(m), topic_num(m))
        topics.sort(key=lambda m: m["_sort"], reverse=True)
    return by_board


def topic_card(board_id, m):
    return {
        "e": m["icon"],
        "title": m["title"],
        "tagline": m["tagline"],
        "videos": m["_videos"],
        "href": f'{board_id}/{m["id"]}/index.html',
    }


def write_search_index(boards, by_board):
    """Full-text index for the home page search, loaded only when search opens."""
    rows = []
    for b in boards:
        sub_names = {s["id"]: s["name"] for s in b.get("subs", [])}
        for m in by_board.get(b["id"], []):
            text = html.unescape(re.sub(r"<[^>]+>", " ", m["_content"]))
            text = re.sub(r"\s+", " ", text).strip()
            hut = sub_names.get(m.get("sub")) or f'{b["forum"]} 主屋'
            rows.append((m["_sort"], [f'{b["id"]}/{m["id"]}/index.html', m["title"], b["id"], hut, m["icon"], text, m.get("posted_at") or ""]))
    # v248 全部島混在一起，依發文日期新到舊；搜尋結果照這個順序顯示
    rows.sort(key=lambda r: r[0], reverse=True)
    rows = [r[1] for r in rows]
    data = json.dumps(rows, ensure_ascii=False, separators=(",", ":"))
    (DOCS / "assets" / "search.json").write_text(data, encoding="utf-8", newline="\n")


def write_home(boards, by_board):
    write_search_index(boards, by_board)
    forum = []
    for b in boards:
        metas = by_board.get(b["id"], [])
        subs = [
            {
                "name": s["name"],
                "e": s["icon"],
                "sub": s["tagline"],
                "url": s["url"],
                "topics": [topic_card(b["id"], m) for m in metas if m.get("sub") == s["id"]],
            }
            for s in b.get("subs", [])
        ]
        # Huts with none of the admin's own articles are hidden rather than shown as "整理中".
        subs = [s for s in subs if s["topics"]]
        forum.append({
            "id": b["id"],
            "route": b["route"],
            "major": b.get("major", False),
            "member": b.get("member", False),
            "name": b["name"],
            "e": b["icon"],
            "sub": b["tagline"],
            "guide": b["guide"],
            "forum": b["forum"],
            "url": b["url"],
            "c": b["c"],
            "g": b["g"],
            "dc": b["dc"],
            "res": b["res"],
            "topics": [topic_card(b["id"], m) for m in metas if not m.get("sub")],
            "subs": subs,
            "total": len(metas),
        })
    template = HOME_TEMPLATE.read_text(encoding="utf-8")
    if template.count(FORUM_MARKER) != 1:
        raise SystemExit(f"{FORUM_MARKER} must appear exactly once in {HOME_TEMPLATE}")
    data = json.dumps(forum, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    (DOCS / "index.html").write_text(bust(template.replace(FORUM_MARKER, data)), encoding="utf-8", newline="\n")


def write_topics(board, topics, site_name, site_url="", index=None):
    island_href = f'../../index.html#isle-{board["id"]}'
    sub_names = {s["id"]: s["name"] for s in board.get("subs", [])}
    for idx, meta in enumerate(topics):
        label = board["name"]
        if meta.get("sub"):
            label += f'・{sub_names[meta["sub"]]}'
        topic_dir = DOCS / board["id"] / meta["id"]
        topic_dir.mkdir(parents=True, exist_ok=True)

        src_images = meta["_dir"] / "images"
        if src_images.exists() and any(src_images.iterdir()):
            dst_images = topic_dir / "images"
            if dst_images.exists():
                shutil.rmtree(dst_images)
            shutil.copytree(src_images, dst_images)

        # Attachments: data/topics/<id>/files/* are published next to the page with a download list.
        content = add_island_links(meta["_content"], meta["id"], index or {})
        src_files = meta["_dir"] / "files"
        files = sorted(p for p in src_files.iterdir() if p.is_file()) if src_files.exists() else []
        if files:
            dst_files = topic_dir / "files"
            if dst_files.exists():
                shutil.rmtree(dst_files)
            shutil.copytree(src_files, dst_files)
            items = []
            for p in files:
                size = p.stat().st_size
                label = f"{size / 1048576:.1f} MB" if size >= 1048576 else f"{max(1, round(size / 1024))} KB"
                icon = "📕" if p.suffix.lower() == ".pdf" else "🗜️"
                href = "files/" + urllib.parse.quote(p.name)
                items.append(f'<a class="dl-item" href="{href}" download="{html.escape(p.name, quote=True)}"><span class="dl-ic">{icon}</span>'
                             f'<span class="dl-n">{html.escape(p.name)}</span><span class="dl-s">{label}</span><span class="dl-go">⬇️ 下載</span></a>')
            content += ('\n<div class="dl-box"><div class="section-title">📎 附件下載</div>' + "".join(items) + "</div>\n")

        back = f'回{board["name"]}'
        if idx > 0:
            prev_meta = topics[idx - 1]
            nav_prev = nav_link(f'../{prev_meta["id"]}/index.html', f'← {prev_meta["title"]}')
        else:
            nav_prev = nav_link(island_href, f"← {back}")
        if idx < len(topics) - 1:
            next_meta = topics[idx + 1]
            nav_next = nav_link(f'../{next_meta["id"]}/index.html', f'{next_meta["title"]} →')
        else:
            nav_next = nav_link("../../index.html", "回大地圖 →")

        page = TOPIC_PAGE.substitute(
            site_name=html.escape(site_name),
            title=html.escape(meta["title"]),
            icon=meta["icon"],
            tagline=html.escape(meta["tagline"]),
            author=html.escape(meta["author"]),
            posted_at=html.escape(meta["posted_at"]),
            tag_chips="\n".join(f'      <span class="tag-chip">{html.escape(t)}</span>' for t in meta.get("tags", [])),
            content=content,
            nav_prev=nav_prev,
            nav_next=nav_next,
            source_url=html.escape(meta["source_url"], quote=True),
            island_href=island_href,
            board_name=html.escape(board["name"]),
            board_label=html.escape(label),
            board_icon=board["icon"],
            c=board["c"],
            g1=board["g"][0],
            g2=board["g"][1],
            residents=residents_html(board["res"]),
            page_url=html.escape(f'{site_url}{board["id"]}/{meta["id"]}/', quote=True),
            og_image=html.escape(f'{site_url}assets/og-sea.jpg', quote=True),
        )
        (topic_dir / "index.html").write_text(bust(page), encoding="utf-8", newline="\n")


def main():
    config = load_json(ROOT / "site_config.json")
    boards = sorted(load_json(DATA / "boards.json"), key=lambda b: b["route"])
    by_board = load_topics()

    DOCS.mkdir(exist_ok=True)
    (DOCS / ".nojekyll").touch()

    write_home(boards, by_board)
    index = {m["id"]: (b["id"], m["title"]) for b in boards for m in by_board.get(b["id"], [])}
    for board in boards:
        write_topics(board, by_board.get(board["id"], []), config["site_name"], config.get("site_url", ""), index)

    print("Build complete ->", DOCS)


if __name__ == "__main__":
    main()
