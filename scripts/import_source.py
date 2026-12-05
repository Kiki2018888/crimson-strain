"""Extract the user's Crimson Strain art pack into a local skill library."""

import argparse
import base64
from html import unescape
from html.parser import HTMLParser
import json
from pathlib import Path
import re
from xml.etree import ElementTree


SVG_DATA = "data:image/svg+xml;base64,"
SVG_TAG = "{http://www.w3.org/2000/svg}svg"
BLOB = re.compile(r"/_blob/([0-9a-f]{32})")
FONT_LINK = re.compile(r'<link\b[^>]*fonts\.googleapis\.com[^>]*>\s*', re.I)
ESCAPED_FONT_LINK = re.compile(r'&lt;link\b(?:(?!&gt;).)*fonts\.googleapis\.com[^\n]*?&gt;[ \t]*\n?', re.I)
AZURE_GUIDE = "crimson-strain-azure-faction.html"
SCIENCE_GUIDE = "crimson-strain-science-props.html"
CARD_NUMBER = re.compile(r"\b(?:CIV|AZ|PROP|SCI)-\d{2}\b")
PROP_VARIANT = re.compile(r"([a-z][a-z0-9-]*)-(red|blue)\.svg")
SWATCH = re.compile(
    r'<div class="sw">\s*<i\b[^>]*></i>\s*<b>([a-z][a-z0-9-]*)</b>'
    r'\s*<code>(#[0-9a-f]{6})</code>\s*<span>(.*?)</span>',
    re.I | re.S,
)


class EmbeddedCards(HTMLParser):
    def __init__(self, images_per_card):
        super().__init__()
        self.images_per_card = images_per_card
        self.card = None
        self.reading_number = False
        self.cards = {}

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "article":
            self.card = {"number": "", "images": [], "downloads": {}}
        if self.card is None:
            return
        if tag == "div" and {"no", "pno"}.intersection(attrs.get("class", "").split()):
            self.reading_number = True
        if tag == "img" and attrs.get("src", "").startswith(SVG_DATA):
            self.card["images"].append(attrs["src"])
        if tag == "a" and "download" in attrs:
            self.card["downloads"][attrs.get("href")] = attrs["download"]

    def handle_data(self, data):
        if self.reading_number:
            self.card["number"] += data

    def handle_endtag(self, tag):
        if tag == "div":
            self.reading_number = False
        if tag == "article" and self.card is not None:
            match = CARD_NUMBER.search(self.card["number"])
            images = self.card["images"]
            if not match or len(images) != self.images_per_card or len(set(images)) != len(images):
                raise ValueError(f"设定卡 {self.card['number']} 缺少编号或 SVG 数量不符")
            key = match[0].lower()
            downloads = self.card["downloads"]
            if downloads and set(downloads) != set(images):
                raise ValueError(f"设定卡预览和下载使用不同的 SVG {key}")
            if key in self.cards:
                raise ValueError(f"设定卡编号重复 {key}")
            variants = []
            for uri in images:
                payload = base64.b64decode(uri.removeprefix(SVG_DATA), validate=True)
                if ElementTree.fromstring(payload).tag != SVG_TAG:
                    raise ValueError(f"无效的 SVG {key}")
                variants.append({"payload": payload, "uri": uri, "filename": downloads.get(uri)})
            self.cards[key] = variants
            self.card = None


def parse_cards(html, images_per_card=1):
    parser = EmbeddedCards(images_per_card)
    parser.feed(html)
    parser.close()
    return parser.cards


def collect_azure(html, files, catalog):
    cards = parse_cards(html)
    expected = {f"az-{index:02}" for index in range(1, 10)} | {f"prop-{index:02}" for index in range(1, 9)}
    if set(cards) != expected:
        raise ValueError(f"蔚蓝联盟素材编号与设定册不匹配 {sorted(expected ^ set(cards))}")
    for key, (card,) in sorted(cards.items()):
        character = key.startswith("az-")
        prefix = "a" if character else "p"
        filename = card["filename"]
        if not filename or not re.fullmatch(rf"{prefix}{key[-2:]}-[a-z0-9-]+\.svg", filename):
            raise ValueError(f"蔚蓝联盟素材的下载文件名无效 {key}")
        path = Path("Azure") / ("Characters" if character else "Props") / filename
        asset_id = key if character else f"az-{key}"
        files[path] = card["payload"]
        catalog[asset_id] = path.as_posix()
        html = html.replace(card["uri"], path.as_posix())

    tokens = [{"name": name, "value": value.lower(), "usage": unescape(usage).strip()}
              for name, value, usage in SWATCH.findall(html)]
    names = {token["name"] for token in tokens}
    if len(names) != len(tokens) or not {"azure", "sky", "navy", "ice", "serum"} <= names:
        raise ValueError("蔚蓝联盟设定册的色板不完整或有重复色值名")
    palette = {"name": "蔚蓝联盟", "color": {"tokens": tokens}}
    files[Path("Azure/tokens.json")] = (json.dumps(palette, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    files[Path(AZURE_GUIDE)] = FONT_LINK.sub("", html).encode("utf-8")


def collect_science_props(html, files, catalog):
    cards = parse_cards(html, images_per_card=2)
    if not cards or any(not key.startswith("sci-") for key in cards):
        raise ValueError("医学物设缺少 SCI 编号")

    for key, variants in sorted(cards.items()):
        by_color, stems = {}, set()
        for card in variants:
            match = PROP_VARIANT.fullmatch(card["filename"] or "")
            if not match:
                raise ValueError(f"医学物设的下载文件名无效 {key}")
            stem, color = match.groups()
            stems.add(stem)
            by_color[color] = card
        if set(by_color) != {"red", "blue"} or len(stems) != 1:
            raise ValueError(f"医学物设缺少同名的红蓝版本 {key}")
        for color in ("red", "blue"):
            card = by_color[color]
            path = Path("ScienceProps") / card["filename"]
            if path in files:
                raise ValueError(f"医学物设文件名重复 {path.name}")
            files[path] = card["payload"]
            catalog[f"{key}-{color}"] = path.as_posix()
            html = html.replace(card["uri"], path.as_posix())

    files[Path(SCIENCE_GUIDE)] = FONT_LINK.sub("", html).encode("utf-8")


def collect(source):
    manifest = json.loads((source / "manifest.json").read_text(encoding="utf-8"))
    files, catalog, blobs = {}, {}, {}
    for group in manifest["assetGroups"]:
        for asset in group["files"]:
            relative = Path(asset["path"])
            destination = Path(group["name"]) / relative.name
            payload = (source / relative).read_bytes()
            if ElementTree.fromstring(payload).tag != SVG_TAG:
                raise ValueError(f"无效的素材 {relative}")
            files[destination] = payload
            asset_id = relative.stem
            if group["name"] == "Characters":
                asset_id = asset_id.split("-", 1)[1]
            catalog[asset_id] = destination.as_posix()
            blobs[asset["id"]] = destination.as_posix()

    civilians = parse_cards((source / "crimson-strain-civilians.html").read_text(encoding="utf-8"))
    expected = {f"civ-{index:02}" for index in range(1, 11)}
    if set(civilians) != expected:
        raise ValueError(f"市民设定卡缺少编号 {sorted(expected - set(civilians))}")
    for key, (card,) in sorted(civilians.items()):
        path = Path("Civilians") / f"{key}.svg"
        files[path] = card["payload"]
        catalog[key] = path.as_posix()

    azure_guide = source / AZURE_GUIDE
    if azure_guide.is_file():
        collect_azure(azure_guide.read_text(encoding="utf-8"), files, catalog)

    science_guide = source / SCIENCE_GUIDE
    if science_guide.is_file():
        collect_science_props(science_guide.read_text(encoding="utf-8"), files, catalog)

    for name in ("README.md", "01-characters.md", "02-animation.md", "tokens.json", "tokens.css"):
        files[Path(name)] = (source / name).read_bytes()
    for name in ("crimson-strain-style-guide.html", "crimson-strain-civilians.html"):
        html = (source / name).read_text(encoding="utf-8")
        files[Path(name)] = ESCAPED_FONT_LINK.sub("", FONT_LINK.sub("", html)).encode("utf-8")
    for file in sorted((source / "components").glob("*/*")):
        relative = file.relative_to(source)
        if file.suffix == ".html":
            html = FONT_LINK.sub("", file.read_text(encoding="utf-8"))
            files[relative] = BLOB.sub(lambda match: "../../" + blobs[match[1]], html).encode("utf-8")
        elif file.suffix == ".md":
            files[relative] = file.read_bytes()
    files[Path("library.json")] = (json.dumps(catalog, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    return files


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("--output", type=Path, default=Path(__file__).resolve().parents[1] / "assets" / "library")
    parser.add_argument("--update", action="store_true", help="允许更新已经导入的素材副本")
    args = parser.parse_args()
    files = collect(args.source.resolve())
    output = args.output.resolve()
    if output == args.source.resolve() or args.source.resolve() in output.parents:
        parser.exit(2, "技能素材目录必须位于原素材目录之外。\n")
    changes = {path: payload for path, payload in files.items()
               if not (output / path).exists() or (output / path).read_bytes() != payload}
    if not args.update and any((output / path).exists() for path in changes):
        parser.exit(2, "已经导入过不同版本。如需更新技能副本，请使用 --update。\n")
    for path, payload in changes.items():
        destination = output / path
        destination.parent.mkdir(parents=True, exist_ok=True)
        destination.write_bytes(payload)
    print(f"赤疫资源 {len(files)} 个文件，写入 {len(changes)} 个。")


if __name__ == "__main__":
    main()
