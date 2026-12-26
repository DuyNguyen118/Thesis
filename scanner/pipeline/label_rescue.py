"""Tìm lại ô bị sót nhờ nhãn in bên cạnh.

Biểu mẫu cho biết trước mọi lựa chọn và thứ tự của chúng. Lựa chọn nào chưa ghép được ô thì tìm dòng chữ in giống
nhãn của nó, chỉ trong khoảng giữa hai lựa chọn liền trước và liền sau đã có ô; ô nằm ngay bên trái dòng chữ đó,
thẳng cột với các ô khác của trang. Cách này không cần nhìn rõ viền ô, nên tìm được cả ô có tick đè lên viền hoặc
viền in mờ. Ô tìm theo nhãn mà có dấu thì luôn bị gắn cờ để người xem lại.
"""
import cv2
import numpy as np

from .answer_mapping import MIN_SIM, map_document, similarity
from .checkbox_reader import decide_marks, ink_fill
from .page_text import text_right_of

MIN_COLUMN_FIT = 5   # đủ bấy nhiêu ô trên trang mới tính độ nghiêng của cột, ít hơn thì lấy x trung vị
REFINE_X, REFINE_Y = 6, 14   # px: dời khung để khớp viền ô; x đã biết khá chắc nhờ cột, y suy từ dòng chữ kém chắc hơn
EDGE = 4             # px: bề dày dải viền khi đo khung


def add_missing_boxes(images, bws, pages, form, marker=None):
    """Thêm (tại chỗ) vào pages[i]["boxes"] các ô của lựa chọn chưa tìm thấy."""
    options = [o for q in map_document(pages, form)["questions"] if q["type"] == "single" for o in q["options"]]
    known = {}   # trang -> ô đã ghép được vào một lựa chọn
    for o in options:
        if o["found"]:
            known.setdefault(o["page"], []).append(o["bbox"])
    added = {}
    for i, o in enumerate(options):
        if o["found"]:
            continue
        start = next(((p["page"], p["bbox"][1] + p["bbox"][3]) for p in reversed(options[:i]) if p["found"]), (1, 0))
        end = next(((p["page"], p["bbox"][1]) for p in options[i + 1:] if p["found"]), (len(pages), float("inf")))
        best = max((_find_label(pages[pno - 1]["words"], o["label"], known[pno], pno, start, end)
                    for pno in range(start[0], end[0] + 1) if pno in known), default=(0.0, 0, None))
        sim, pno, spot = best
        if sim < MIN_SIM:
            continue
        x, y = _fit_frame(bws[pno - 1], *spot)
        w, h = spot[2:]
        if any(abs(b["x"] - x) < w and abs(b["y"] - y) < 0.8 * h for b in pages[pno - 1]["boxes"] + added.get(pno, [])):
            continue
        added.setdefault(pno, []).append({"x": x, "y": y, "w": w, "h": h, "tpl": 0, "rescued": True, "by_label": True,
                                          "fill": ink_fill(bws[pno - 1], x, y, w, h)})
    for pno, new in added.items():
        page = pages[pno - 1]
        decide_marks(bws[pno - 1], new, page["boxes"], page["words"],
                     cv2.cvtColor(images[pno - 1], cv2.COLOR_BGR2GRAY), marker)
        page["boxes"] = sorted(page["boxes"] + new, key=lambda b: (b["y"], b["x"]))
        page["needs_review"] = page["needs_review"] or any(b.get("unsure") for b in new)


def _find_label(words, label, column, pno, start, end):
    """Dòng chữ giống `label` nhất, nằm giữa `start` và `end` (trang, y) -> (độ giống, trang, (x, y, w, h) của ô)."""
    w, h = int(np.median([b[2] for b in column])), int(np.median([b[3] for b in column]))
    xs, ys = [b[0] for b in column], [b[1] for b in column]
    line = np.polyfit(ys, xs, 1) if len(column) >= MIN_COLUMN_FIT else [0.0, float(np.median(xs))]
    hits = []
    for word in words:
        cy = word["y"] + word["h"] / 2
        if not start < (pno, cy) < end:
            continue
        spot = (int(round(np.polyval(line, cy))), int(round(cy - h / 2)), w, h)
        text = text_right_of(dict(zip("xywh", spot)), words)
        hits.append((similarity(text, label), spot))
    if not hits:
        return 0.0, pno, None
    top = max(s for s, _ in hits)
    same = sorted((spot for s, spot in hits if s == top), key=lambda s: s[1])   # các từ cùng dòng cho cùng độ giống
    return top, pno, same[len(same) // 2]


def _fit_frame(bw, x, y, w, h):
    """Dời khung w x h quanh (x, y) tới chỗ 3 cạnh rõ nhất có nhiều mực nhất (cạnh thứ tư có thể mất do in mờ)."""
    def score(xx, yy):
        roi = bw[yy:yy + h, xx:xx + w] > 0
        if roi.shape != (h, w):
            return -1.0
        sides = (roi[:EDGE].any(axis=0), roi[-EDGE:].any(axis=0), roi[:, :EDGE].any(axis=1), roi[:, -EDGE:].any(axis=1))
        far = abs(xx - x) / REFINE_X + abs(yy - y) / REFINE_Y
        return sum(sorted(float(s.mean()) for s in sides)[1:]) - 0.02 * far   # điểm bằng nhau thì ưu tiên chỗ gần nhãn
    return max(((max(0, x + dx), max(0, y + dy)) for dy in range(-REFINE_Y, REFINE_Y + 1, 2)
                for dx in range(-REFINE_X, REFINE_X + 1, 2)), key=lambda p: score(*p))
