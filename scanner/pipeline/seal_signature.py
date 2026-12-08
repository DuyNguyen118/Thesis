"""Cắt ảnh con dấu công ty và chữ ký người đánh giá (không OCR chữ viết tay, giảng viên xem ảnh trên web).

Vùng cắt tìm theo chữ neo in sẵn trên biểu mẫu (forms/*.json mục "crops"): neo ("COMPANY'S SEAL", "EVALUATED BY")
-> kéo xuống tới chữ "until" kế tiếp hoặc tối đa max_h_mm; "split" + "side" để lấy nửa trái / phải của dòng.
"""
import cv2
import numpy as np
from rapidfuzz import fuzz

from .answer_mapping import norm
from .page_image import MM, binarize, find_table_lines

SEARCH_PAGES = 2      # chỉ tìm ở 2 trang cuối (trang 1 M02 có "EVALUATION" dễ khớp nhầm neo)
INK_PRESENT = 0.004   # tỉ lệ điểm mực trong vùng cắt (đã bỏ đường kẻ) để coi là có dấu / chữ ký
TRIM_PAD = 25         # px giữ lại quanh vùng có mực khi cắt sát


def _word_match(text, key, thresh=80):
    """Từ OCR khớp chữ neo: giống >= thresh, hoặc chứa chữ neo khi OCR dính chữ ("OVERALLSCORE:", Data1.1)."""
    t, k = norm(text).replace(" ", ""), norm(key).replace(" ", "")
    return bool(t and k) and (fuzz.ratio(t, k) >= thresh or (len(k) >= 5 and k in t))


def _find_words(words, keys):
    return [w for w in words if any(_word_match(w["text"], k) for k in keys)]


def _cy(w):
    return w["y"] + w["h"] / 2


def crop_region(img, words, spec):
    """Vùng cắt ([x0, y0, x1, y1], debug) theo neo chữ OCR. None nếu không thấy neo hoặc vùng quá nhỏ."""
    H, W = img.shape[:2]
    anchors = _find_words(words, spec["anchor"])
    if not anchors:
        return None
    a = min(anchors, key=lambda w: w["y"])
    line = [w for w in words if abs(_cy(w) - _cy(a)) < a["h"]]
    y0 = a["y"] - 1.5 * a["h"] if spec.get("start") == "top" else a["y"] + a["h"] + 5
    below = [w for w in _find_words(words, spec.get("until", [])) if w["y"] > a["y"] + a["h"] + 20]
    y1 = min(min(w["y"] for w in below) - 10 if below else H, y0 + spec.get("max_h_mm", 60) * MM)
    x0, x1 = min(w["x"] for w in line) - 40, W - 40
    if spec.get("start") == "top":
        # vùng bắt đầu ngang dòng nhãn ("EVALUATED BY:  <tên + chữ ký viết tay>"): cắt từ sau chữ in của nhãn
        label = [w for w in line if a["x"] <= w["x"] <= a["x"] + a["w"] + 3 * a["h"]]
        x0 = max(w["x"] + w["w"] for w in label) + 15
    splits = [s for s in _find_words(words, spec.get("split", [])) if abs(_cy(s) - _cy(a)) < 3 * a["h"]]
    if splits:
        s = splits[0]
        left = [w for w in words if abs(_cy(w) - _cy(s)) < s["h"] and w["x"] + w["w"] < s["x"]]
        split_x = (max(w["x"] + w["w"] for w in left) + s["x"]) / 2 if left else s["x"] - 100
        if spec.get("side") == "left":
            x0 = min([w["x"] for w in line if w["x"] < split_x] or [x0 + 40]) - 40
            x1 = split_x
        elif spec.get("side") == "right":
            x0 = split_x
    box = [int(max(0, x0)), int(max(0, y0)), int(min(W, x1)), int(min(H, y1))]
    if box[2] - box[0] < 50 or box[3] - box[1] < 50:
        return None
    return box, {"anchor": a["text"], "until": min(below, key=lambda w: w["y"])["text"] if below else None}


def ink_trim(crop):
    """Tỉ lệ mực (bỏ đường kẻ dài, hạt nhiễu) và khung bao vùng có mực trong ảnh cắt."""
    bw = binarize(crop)
    horiz, vert = find_table_lines(bw)
    bw[cv2.dilate(cv2.bitwise_or(horiz, vert), np.ones((5, 5), np.uint8)) > 0] = 0
    bw = cv2.morphologyEx(bw, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    ratio = float(np.count_nonzero(bw)) / bw.size
    ys, xs = np.nonzero(bw)
    if len(xs) == 0:
        return ratio, None
    return ratio, (max(0, xs.min() - TRIM_PAD), max(0, ys.min() - TRIM_PAD),
                   min(crop.shape[1], xs.max() + TRIM_PAD), min(crop.shape[0], ys.max() + TRIM_PAD))


def extract_crops(images, pages, form, out_dir):
    """Ghi <out_dir>/crops/<id>.png cho mỗi mục "crops" của biểu mẫu. Trả về danh sách mô tả cho result.json."""
    crops = []
    (out_dir / "crops").mkdir(parents=True, exist_ok=True)
    last = range(len(images) - 1, max(-1, len(images) - 1 - SEARCH_PAGES), -1)
    for spec in form.get("crops", []):
        item = {"id": spec["id"], "title": spec["title"], "found": False, "present": False}
        for pi in last:
            found = crop_region(images[pi], pages[pi]["words"], spec)
            if not found:
                continue
            (x0, y0, x1, y1), debug = found
            crop = images[pi][y0:y1, x0:x1]
            ratio, trim = ink_trim(crop)
            present = ratio >= INK_PRESENT
            if present and trim:
                tx0, ty0, tx1, ty1 = trim
                crop = crop[ty0:ty1, tx0:tx1]
                x0, y0, x1, y1 = x0 + tx0, y0 + ty0, x0 + tx1, y0 + ty1
            rel = f"crops/{spec['id']}.png"
            cv2.imwrite(str(out_dir / rel), crop)
            item.update({"found": True, "present": present, "page": pi + 1, "image": rel,
                         "bbox": [int(x0), int(y0), int(x1 - x0), int(y1 - y0)], "ink_ratio": round(ratio, 4),
                         "anchor": debug})
            break
        crops.append(item)
    return crops
