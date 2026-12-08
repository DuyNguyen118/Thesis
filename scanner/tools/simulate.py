"""Mô phỏng: vẽ dấu giả lên ~30% số ô (và 1 cột mỗi hàng bảng) của mẫu trắng, quét lại, chấm máy đọc có đúng không.
Dùng cho regress.py (ma trận cấu hình chuẩn) và build_dataset.py (sinh ảnh train CNN); xem thử: debug_scan --simulate.
"""
import random
from dataclasses import dataclass

import cv2
import numpy as np

from ..pipeline.checkbox_reader import find_clean_boxes, learn_box_templates
from ..pipeline.extract import N_SCORE, scan_document, scan_page
from ..pipeline.page_image import binarize, render_pages, rotate
from ..pipeline.page_text import ocr
from ..pipeline.tick_cnn import load_marker

MARK_RATE = 0.3      # tỉ lệ ô được vẽ dấu
OVERSHOOT_K = 1.7    # dấu tràn: vẽ trong khung 1.7 x ô (bình thường 0.5)
STYLES = ("cross", "tick", "circle", "fill", "dash")


@dataclass
class SimConfig:
    seed: int = 1
    overshoot: float = 0.0           # xác suất dấu tràn ra ngoài ô
    mixed: bool = False              # đổi ~50% ô thành ô nhỏ / viền mảnh (như bản Word thật)
    rotate: float = 0.0              # xoay trang (độ), mô phỏng scan lệch
    styles: str = "cross,tick,circle"
    light: float = 0.0               # xác suất dấu vẽ bằng mực nhạt


def draw_mark(img, box, style, rng, ink=(0, 0, 0)):
    """Vẽ một dấu kiểu cross / tick / circle / fill (tô kín) / dash (gạch ngang) vào khung box."""
    x0, y0, x1, y1 = box
    w, h = x1 - x0, y1 - y0
    cx = (x0 + x1) // 2 + rng.randint(-w // 10, w // 10)
    cy = (y0 + y1) // 2 + rng.randint(-h // 10, h // 10)
    r, t = int(min(w, h) * 0.28), 4
    if style == "cross":
        cv2.line(img, (cx - r, cy - r), (cx + r, cy + r), ink, t)
        cv2.line(img, (cx - r, cy + r), (cx + r, cy - r), ink, t)
    elif style == "tick":
        cv2.polylines(img, [np.array([[cx - r, cy], [cx - r // 3, cy + r], [cx + r, cy - r]], np.int32)], False, ink, t)
    elif style == "fill":
        pts = [[x, cy - r if i % 2 else cy + r] for i, x in enumerate(range(cx - r, cx + r + 1, t))]
        cv2.polylines(img, [np.array(pts, np.int32)], False, ink, t)
    elif style == "dash":
        cv2.line(img, (cx - r, cy), (cx + r, cy), ink, t)
    else:
        cv2.circle(img, (cx, cy), r, ink, t)


def _mix_box_styles(images, seed):
    rng = random.Random(seed + 100)
    for img in images:
        bw = binarize(img)   # truyền từ OCR để không vẽ lại chữ "O" thành ô vuông
        for (x, y, w, h, _) in find_clean_boxes(bw, words=ocr(img, bw)[1]):
            r = rng.random()
            if r < 0.5:
                cv2.rectangle(img, (x - 3, y - 3), (x + w + 3, y + h + 3), (255, 255, 255), -1)
                n = int(w * 0.65) if r < 0.25 else w   # ô nhỏ viền dày, hoặc cùng cỡ viền mảnh
                x0, y0 = x + (w - n) // 2, y + (h - n) // 2
                cv2.rectangle(img, (x0, y0), (x0 + n, y0 + n), (0, 0, 0), 2 if r < 0.25 else 1)


def _draw_marks(images, cfg, marker, n_score):
    """Quét ảnh sạch để biết ô / ô bảng ở đâu rồi vẽ dấu lên (tại chỗ). Trả về danh sách đã vẽ:
    (trang, "box", (x, y, w, h)) / (trang, "cell", (bảng, hàng, cột))."""
    rng = random.Random(cfg.seed)
    styles = cfg.styles.split(",")

    def ink():   # light = 0 thì không gọi rng -> chuỗi ngẫu nhiên giữ nguyên như baseline regress
        if cfg.light and rng.random() < cfg.light:
            v = rng.randint(110, 170)
            return (v, v, v)
        return (0, 0, 0)

    bws = [binarize(im) for im in images]
    texts = [ocr(im, bw) for im, bw in zip(images, bws)]
    tpls = learn_box_templates(bws, [words for _, words in texts])
    drawn = []
    for pno, (img, bw, (text, words)) in enumerate(zip(images, bws, texts), 1):
        page = scan_page(img, tpls, n_score, bw=bw, text=text, words=words, marker=marker)
        for b in page["boxes"]:
            if rng.random() < MARK_RATE:
                k = OVERSHOOT_K if rng.random() < cfg.overshoot else 0.5
                cx, cy = b["x"] + b["w"] / 2, b["y"] + b["h"] / 2
                box = (int(cx - k * b["w"]), int(cy - k * b["h"]), int(cx + k * b["w"]), int(cy + k * b["h"]))
                draw_mark(img, box, rng.choice(styles), rng, ink())
                drawn.append((pno, "box", (b["x"], b["y"], b["w"], b["h"])))
        for t in page["tables"]:
            for r in t["rows"]:
                c = rng.randrange(len(r["cells"]))
                draw_mark(img, r["cells"][c], rng.choice(styles), rng, ink())
                drawn.append((pno, "cell", (t["index"], r["row"], c)))
    return drawn


def simulate(pdf, cfg, use_cnn=True, n_score=N_SCORE):
    """Vẽ dấu giả lên mẫu trắng rồi quét. Trả về (ảnh, kết quả từng trang, danh sách dấu đã vẽ)."""
    images = list(render_pages(str(pdf)))
    if cfg.mixed:
        _mix_box_styles(images, cfg.seed)
    drawn = _draw_marks(images, cfg, load_marker() if use_cnn else None, n_score)
    if cfg.rotate:
        images = [rotate(im, cfg.rotate) for im in images]
    images, pages, _, _ = scan_document(images, n_score, use_cnn=use_cnn)
    return images, pages, drawn


def near(b, k):
    """Ô máy tìm `b` trùng chỗ ô đã vẽ dấu k = (x, y, w, h)."""
    return abs(b["x"] - k[0]) < 0.5 * b["w"] and abs(b["y"] - k[1]) < 0.5 * b["h"]


def score(pages, drawn):
    """{ok, total, missed, fp, errors}: dấu đã vẽ máy đọc đúng / sót, ô trống máy báo nhầm."""
    errors, ok = [], 0
    for pno, kind, key in drawn:
        page = pages[pno - 1]
        if kind == "box":
            hit = [b for b in page["boxes"] if near(b, key)]
            good = bool(hit) and hit[0]["marked"]
        else:
            t = next((t for t in page["tables"] if t["index"] == key[0]), None)
            row = next((x for x in t["rows"] if x["row"] == key[1]), None) if t else None
            good = bool(row) and row["marked_cols"] == [key[2]]
        ok += good
        if not good:
            errors.append(f"SAI: trang {pno} {kind} {key}")
    boxes = [(p, k) for p, kind, k in drawn if kind == "box"]
    fps = [(pno, b) for pno, page in enumerate(pages, 1) for b in page["boxes"]
           if b["marked"] and not any(p == pno and near(b, k) for p, k in boxes)]
    errors += [f"BÁO NHẦM: trang {pno} ô (x={b['x']}, y={b['y']}) fill={b['fill']:.2f} halo={b['halo']:.3f} "
               f"{b['text'][:30]!r}" for pno, b in fps]
    return {"ok": ok, "total": len(drawn), "missed": len(drawn) - ok, "fp": len(fps), "errors": errors}
