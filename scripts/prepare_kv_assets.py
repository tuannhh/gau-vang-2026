"""Xuất asset web từ bộ key visual gốc (_source/kv, _source/elements) sang frontend/public/kv.
Chỉ cắt viền trong suốt và thu nhỏ GIỮ NGUYÊN TỈ LỆ — không vẽ lại, không kéo méo.
Chạy: python scripts/prepare_kv_assets.py
"""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / '_source'
OUT = ROOT / 'frontend' / 'public' / 'kv'
(OUT / 'awards').mkdir(parents=True, exist_ok=True)

AWARDS = {
    'huy-chuong-sang-tao': 'asset-15', 'but-nghien-vang': 'asset-16', 'thanh-kiem-vang': 'asset-17',
    'chien-binh-vang': 'asset-18', 'san-pham-vang': 'asset-19', 'ban-tay-vang': 'asset-20',
    'an-kiem-ngoc': 'asset-21', 'an-kiem-vang': 'asset-22', 'tinh-ky-vang': 'asset-23',
    'mui-ten-vang': 'asset-24', 'cay-ken-vang': 'asset-25',
}


def fit(im, max_w):
    if im.width <= max_w:
        return im
    return im.resize((max_w, round(im.height * max_w / im.width)), Image.LANCZOS)


def trimmed(path):
    im = Image.open(path).convert('RGBA')
    bbox = im.getchannel('A').point(lambda a: 255 if a > 8 else 0).getbbox()
    return im.crop(bbox) if bbox else im


def save_alpha(im, name, max_w):
    im = fit(im, max_w)
    im.save(OUT / f'{name}.webp', 'WEBP', quality=90, method=6)
    print(f'{name}.webp {im.width}x{im.height}')


def save_jpg(path, name, max_w, q=82):
    im = fit(Image.open(path).convert('RGB'), max_w)
    im.save(OUT / f'{name}.jpg', 'JPEG', quality=q, optimize=True, progressive=True)
    print(f'{name}.jpg {im.width}x{im.height}')


E = SRC / 'elements'
save_jpg(E / 'artboard-5-copy-2-khong-cup.jpg', 'stage', 2560)          # nền sân khấu (không cúp, không chữ)
save_jpg(E / 'artboard-5-copy-2xanh.png', 'blue', 1920, 80)             # nền xanh trơn có bokeh
save_jpg(SRC / 'kv' / 'artboard-5-copy-kv.png', 'kv-full', 1600, 80)     # KV hoàn chỉnh (ảnh chia sẻ OG)
save_alpha(trimmed(SRC / 'khien-gau-vang.png'), 'shield', 900)
save_alpha(trimmed(E / 'asset-27.png'), 'title-le-trao-giai', 1400)
save_alpha(trimmed(E / 'asset-26.png'), 'title-gau-vang-2026', 2200)
save_alpha(trimmed(E / 'asset-10.png'), 'slogan-tan-tam', 600)
save_alpha(trimmed(E / 'asset-11.png'), 'slogan-lam-chu-ai', 400)
save_alpha(trimmed(E / 'asset-12.png'), 'slogan-phat-trien', 640)
save_alpha(trimmed(E / 'asset-13.png'), 'misa-tab', 640)
for slug, asset in AWARDS.items():
    save_alpha(trimmed(E / f'{asset}.png'), f'awards/{slug}', 1100)

# Dải sàn sáng thành phố (đáy artboard-1) — bỏ phần khiên nhỏ ở góc phải
band = trimmed(SRC / 'kv' / 'artboard-1-decu.png')
print('band trimmed', band.size)
band = band.crop((0, 0, round(band.width * 0.80), band.height))
save_alpha(band, 'city-band', 2400)
