"""Tìm ô vuông (checkbox) trên trang và quyết định ô nào có dấu.

Các bước (read_checkboxes gọi theo thứ tự):
  1. find_clean_boxes        ô SẠCH nhận bằng contour (rỗng ruột, >= 3 cạnh) -> để học mẫu
  2. learn_box_templates     hình ô trống học từ ô sạch của cả tài liệu, mỗi nhóm cỡ / độ dày viền một mẫu
  3. find_boxes_by_template  khớp mẫu chỉ trên viền ô (ruột bị dấu che), bỏ chữ cái / tiêu đề / điểm lạc cột
  4. cứu ô bị sót:  _rescue_in_columns (dọc cột đã biết, chấp nhận khớp thấp),
                    _rescue_ocr_glyphs (OCR đọc ô thành "()", "LJ"...),
                    _find_glyph_columns (trang gần như không tìm được ô)
  5. đọc dấu: mực trong ruột ô (fill) + vành quanh ô (halo) so với mức "ô trống" của trang; CNN cứu thêm.
Trang không học được mẫu (ít ô) thì dùng thẳng kết quả bước 1.
"""
import cv2
import numpy as np

from .page_image import DPI
from .page_text import text_right_of
from .tick_cnn import cnn_rescue

# ---- bước 1: ô sạch theo hình dạng
BOX_MIN_MM, BOX_MAX_MM = 1.5, 5.5   # cạnh ô 1.5-5.5 mm
BOX_RATIO = (0.50, 1.30)            # w / h: ô Unicode của Word in ra là chữ nhật đứng (~21x34 px), không ép 1:1
# ---- bước 2-3: khớp mẫu
TM_MARGIN = 4        # viền thêm quanh ô khi cắt mẫu
TM_LOW = 0.55        # ngưỡng khớp cho trang mờ / nhạt (page_quality soft)
TM_FRAME = 0.60      # ngưỡng khớp cho trang rõ
TM_SURE = 0.80       # khớp từ mức này không cần có ô khác cùng cột
COL_TOL = 25         # px: các ô cùng cột lệch x không quá bấy nhiêu (nghiêng còn sót)
IN_WORD_SHIFT = 0.6  # ô lệch vào trong từ OCR >= 0.6 * rộng ô mới bị coi là chữ cái (0.3 -> sót ô có tick tràn)
WORD_MAX_H = 1.5     # "từ" OCR cao hơn 1.5 * trung vị chiều cao từ là cụm dấu vẽ tay (66-82 px so với chữ ~40 px)
# ---- bước 4: cứu ô
TM_RESCUE = 0.40     # khớp thấp cho ô nằm đúng cột đã biết nhưng bị dấu to / tràn đè viền (đo được 0.44-0.65)
GLYPH_MAX = 55       # px: "ký tự" OCR lớn hơn thế thì không phải ô
# OCR hay đọc ô vuông mờ thành các ký tự này (Data2.1 tr.3: ô khớp 0.57 đọc thành "()";
# Data5.1: ô in kiểu mảnh khớp 0.05-0.53, đọc thành "LJ", "(1", "OQ").
# KHÔNG thêm "(|", "C)": ô viền mảnh (--mixed) đã tick vẫn không tìm lại được -> sót dấu trong regress
# (đã thử lại "C)" hai lần, lần nào cũng hỏng mô phỏng M02 seed 44 --mixed).
CHECKBOX_OCR_GLYPHS = {")", "(", "[]", "()", "[ ]", "CO", "J", "—", "–", "-", "©", "O)", "(C", "DC", "OC",
                       "o", "O", "0", "u", "U", "LJ", "(1", "OQ"}
# ---- bước 5: đọc dấu
MARK_FILL = 0.12       # ruột ô nhiều mực hơn ô trống bấy nhiêu -> có dấu
MARK_HALO = 0.035      # hoặc vành quanh ô nhiều mực hơn bấy nhiêu ...
MARK_HALO_FILL = 0.05  # ... kèm ruột hơn bấy nhiêu (khoanh tròn sát ô)
HALO_ONLY = 0.06       # vành nhiều mực dù ruột trống -> khoanh tròn to bao ngoài ô (Data1.1: ô trống halo <= 0.005)
# ---- ô cứu thêm (bước 4) không nằm ở tiêu đề đầu trang / chân trang CamScanner
PAGE_Y = (0.04, 0.93)


# ---------------------------------------------------------------- đo mực, kiểm tra hình dạng

def ink_fill(bw, x, y, w, h):
    """Mật độ mực trong lòng ô (bỏ phần viền), để bắt cả dấu khoanh tròn / tick sát viền."""
    m = max(5, int(round(0.24 * min(w, h))))
    inner = bw[y + m: y + h - m, x + m: x + w - m]
    return float(inner.mean()) / 255.0 if inner.size else 0.0


def halo_fill(bw, b):
    """Mật độ mực ở vành quanh ô (bỏ bên phải vì là chữ nhãn), để bắt dấu khoanh / tràn ra ngoài ô."""
    x, y, w, h = b["x"], b["y"], b["w"], b["h"]
    p, g = int(0.7 * w), int(0.15 * w)
    H, W = bw.shape
    y0, x0 = max(0, y - p), max(0, x - p)
    roi = bw[y0:min(H, y + h + p), x0:min(W, x + w + g)]
    ring = np.ones(roi.shape, bool)
    ring[max(0, y - g) - y0:min(H, y + h + g) - y0, max(0, x - g) - x0:min(W, x + w + g) - x0] = False
    return float((roi[ring] > 0).mean())


def _same_row(boxes, y):
    """Đã có ô ở cùng dòng y."""
    return any(abs(o["y"] - y) < 0.8 * o["h"] for o in boxes)


# ---------------------------------------------------------------- lọc "ô" thực ra là chữ

def is_heading_box(words, b):
    """Ô nằm trong một từ tiêu đề IN HOA."""
    bx, by, bw, bh = b["x"], b["y"], b["w"], b["h"]
    cy = by + bh / 2
    return any(w["text"].strip().isupper() and len(w["text"].strip()) >= 5 and w["x"] - 5 <= bx
               and bx + bw <= w["x"] + w["w"] + 5 and abs(w["y"] + w["h"] / 2 - cy) < 0.8 * bh for w in words)


def _inside_word(words, cx, cy, bw_):
    """Tâm ô nằm sâu trong một từ OCR dài -> là chữ cái. Ô có tick tràn hay bị OCR gộp vào từ đầu nhãn ("WVery")
    và lệch vào trong từ ~7 px, nên chỉ loại khi tâm ô nằm sau đầu từ >= (0.5 + IN_WORD_SHIFT) * rộng ô.
    Bỏ qua "từ" do chính dấu vẽ tay tạo ra ('Wal', '©Has'...): quá cao, hoặc kết thúc ngay sau mép phải ô."""
    max_h = WORD_MAX_H * float(np.median([w["h"] for w in words]))
    return any(mw["h"] <= max_h and mw["x"] + mw["w"] >= cx + bw_ and len(mw.get("text", "").strip()) >= 2
               and mw["w"] > bw_ * 1.3 and mw["x"] + bw_ * (0.5 + IN_WORD_SHIFT) <= cx <= mw["x"] + mw["w"] - 3
               and mw["y"] - 3 <= cy <= mw["y"] + mw["h"] + 3 for mw in words)


def _is_text(words, cx, cy, x, y, w, h):
    """Ô (tâm cx, cy; góc x, y) thực ra là chữ cái trong từ OCR hoặc nằm trên dòng tiêu đề."""
    return bool(words) and (_inside_word(words, cx, cy, w) or is_heading_box(words, {"x": x, "y": y, "w": w, "h": h}))


# ---------------------------------------------------------------- bước 1: ô sạch theo hình dạng

def find_clean_boxes(bw, words=None, dpi=DPI):
    """Ô SẠCH (chưa đánh dấu, viền rõ) nhận bằng contour. Trả về [(x, y, w, h, inner_fill)].
    Truyền `words` để bỏ chữ cái nằm trong một từ (chữ "O" trong "EVALUATION")."""
    H, W = bw.shape
    lo, hi = int(BOX_MIN_MM * dpi / 25.4), int(BOX_MAX_MM * dpi / 25.4)
    multi_words = [w for w in words or [] if len(w.get("text", "").strip()) >= 2]
    contours, hier = cv2.findContours(bw, cv2.RETR_TREE, cv2.CHAIN_APPROX_SIMPLE)
    if hier is None:
        return []
    boxes = []
    for i, c in enumerate(contours):
        x, y, w, h = cv2.boundingRect(c)
        if not (lo <= w <= hi and lo <= h <= hi and BOX_RATIO[0] <= w / h <= BOX_RATIO[1]):
            continue
        if x < 0.05 * W or x > 0.88 * W or y < 0.04 * H or y > 0.94 * H:   # lề trang
            continue
        cx, cy = x + w / 2, y + h / 2
        if any(mw["w"] > w * 1.3 and mw["x"] + 4 <= cx <= mw["x"] + mw["w"] - 4
               and mw["y"] - 3 <= cy <= mw["y"] + mw["h"] + 3 for mw in multi_words):
            continue
        m = max(3, int(0.20 * min(w, h)))   # ruột rỗng: có contour con (lỗ) hoặc ruột rất ít mực
        inner = bw[y + m: y + h - m, x + m: x + w - m]
        inner_fill = float((inner > 0).mean()) if inner.size else 1.0
        if not (hier[0][i][2] != -1 or inner_fill < 0.22) or inner_fill > 0.30:
            continue
        b = max(2, int(0.15 * min(w, h)))   # viền: ít nhất 3 cạnh có mực
        sides = [bw[y:y + b, x:x + w], bw[y + h - b:y + h, x:x + w], bw[y:y + h, x:x + b], bw[y:y + h, x + w - b:x + w]]
        if sum((float((s > 0).mean()) if s.size else 0) >= 0.25 for s in sides) < 3:
            continue
        if any(abs(o[0] - x) < 0.5 * w and abs(o[1] - y) < 0.5 * h for o in boxes):   # trùng
            continue
        boxes.append((x, y, w, h, inner_fill))
    return sorted(boxes, key=lambda b: (b[1], b[0]))


# ---------------------------------------------------------------- bước 2: học mẫu ô

def _split_sorted(items, key, ratio):
    """Cắt danh sách đã sắp theo it[key] thành nhóm: mở nhóm mới khi giá trị > phần tử đầu nhóm * ratio."""
    out, cur = [], []
    for it in items:
        if cur and it[key] > cur[0][key] * ratio:
            out.append(cur)
            cur = []
        cur.append(it)
    return out + [cur] if cur else out


def learn_box_templates(bws, words_list=None):
    """Học hình ô trống từ các ô sạch của toàn bộ tài liệu. Một tài liệu có thể dùng nhiều kiểu ô (to / nhỏ, viền
    dày / mảnh) nên học một mẫu cho mỗi nhóm: cùng cỡ (rộng chênh <= 15%) rồi cùng độ dày viền (mật độ mực chênh
    <= 30%), nhóm >= 3 ô. Rỗng nếu chưa đủ ô."""
    items = []
    for i, bw in enumerate(bws):
        words = words_list[i] if words_list and i < len(words_list) else None
        for (x, y, w, h, _) in find_clean_boxes(bw, words=words):
            items.append((w, h, bw, x, y, float((bw[y:y + h, x:x + w] > 0).mean())))
    groups = [g2 for g in _split_sorted(sorted(items, key=lambda t: t[0]), 0, 1.15)
              for g2 in _split_sorted(sorted(g, key=lambda t: t[5]), 5, 1.3)]
    tpls = []
    for g in groups:
        if len(g) < 3:
            continue
        w, h, m = int(np.median([t[0] for t in g])), int(np.median([t[1] for t in g])), TM_MARGIN
        stack = []
        for cw, ch, bw, x, y, _ in g:
            crop = bw[max(0, y - m):y + ch + m, max(0, x - m):x + cw + m]
            if crop.size:
                stack.append(cv2.resize(crop, (w + 2 * m, h + 2 * m)))
        img = np.median(np.stack(stack), axis=0).astype(np.float32)
        # chỉ so khớp phần viền ô (cộng 2 px mỗi bên), bỏ qua ruột ô là nơi người ta vẽ dấu
        ring = cv2.dilate((img > 127).astype(np.uint8), np.ones((5, 5), np.uint8)).astype(np.float32)
        tpls.append({"img": img, "mask": ring, "w": w, "h": h, "n": len(stack)})
    return tpls


# ---------------------------------------------------------------- bước 3: khớp mẫu + lọc

def find_boxes_by_template(bw, tpls, words=None, low=TM_FRAME):
    """Tìm ô bằng khớp mẫu: vẫn nhận ra ô khi nét tick / gạch chéo đè lên viền.
    `low` là điểm khớp tối thiểu: TM_FRAME cho trang rõ, TM_LOW cho trang mờ."""
    bwf = bw.astype(np.float32)
    cand, res_maps = [], []
    for ti, t in enumerate(tpls):
        res = np.nan_to_num(1.0 - cv2.matchTemplate(bwf, t["img"], cv2.TM_SQDIFF_NORMED, mask=t["mask"]), nan=0.0)
        res_maps.append(res)
        ys, xs = np.where(res >= low)
        cand += [(float(res[py, px]), int(px) + TM_MARGIN + t["w"] / 2, int(py) + TM_MARGIN + t["h"] / 2, ti)
                 for px, py in zip(xs, ys)]
    cand.sort(key=lambda c: -c[0])

    kept = []
    for score, cx, cy, ti in cand:   # giữ điểm khớp tốt nhất trong mỗi vùng (non-maximum suppression)
        t = tpls[ti]
        bx, by = int(round(cx - t["w"] / 2)), int(round(cy - t["h"] / 2))
        if _is_text(words, cx, cy, bx, by, t["w"], t["h"]):
            continue
        if all((cx - kx) ** 2 + (cy - ky) ** 2 >= min(0.7 * t["w"], 0.7 * tpls[kt]["w"]) ** 2 for _, kx, ky, kt in kept):
            kept.append((score, cx, cy, ti))

    def left(k):
        return int(round(k[1] - tpls[k[3]]["w"] / 2))
    # ô thật luôn xếp thành cột: bỏ điểm khớp lẻ loi (không có ô khác cùng cột) trừ khi khớp rất chắc
    kept = [k for k in kept if sum(abs(left(o) - left(k)) <= COL_TOL for o in kept) >= 2 or k[0] >= TM_SURE]

    boxes = []
    for score, cx, cy, ti in kept:
        t = tpls[ti]
        x, y = int(round(cx - t["w"] / 2)), int(round(cy - t["h"] / 2))
        boxes.append({"x": x, "y": y, "w": t["w"], "h": t["h"], "tpl": ti,
                      "fill": ink_fill(bw, x, y, t["w"], t["h"]), "match": round(score, 2)})
    boxes += _rescue_in_columns(bw, tpls, res_maps, boxes, words)
    if len(boxes) < 3 and words:
        boxes += _find_glyph_columns(bw, tpls[0], boxes, words)
    return sorted(boxes, key=lambda b: (b["y"], b["x"]))


# ---------------------------------------------------------------- bước 4: cứu ô bị sót

def _rescue_in_columns(bw, tpls, res_maps, boxes, words):
    """Cứu ô bị dấu to che viền hoặc in mờ: chỉ dò dọc theo các cột đã có >= 3 ô, chấp nhận khớp >= TM_RESCUE nếu
    không phải chữ cái / tiêu đề."""
    if len(boxes) < 3:
        return []
    H = bw.shape[0]
    cols = _split_by_gap(sorted(boxes, key=lambda b: b["x"]))
    found = []
    for col in cols:
        if len(col) < 3:   # cột 2 ô dễ là chữ cái đầu tiêu đề + 1 ô (Data1.1 "INITIATIVE")
            continue
        for ti, (t, res) in enumerate(zip(tpls, res_maps)):   # thử mọi mẫu: một cột có thể trộn ô to / nhỏ
            x0 = max(0, min(b["x"] for b in col) - 8 - TM_MARGIN)
            x1 = min(res.shape[1], max(b["x"] for b in col) + 9 - TM_MARGIN)
            if x1 <= x0:
                continue
            strip = res[:, x0:x1]
            best_x, best = strip.argmax(axis=1), strip.max(axis=1)
            for py in np.argsort(-best):
                if best[py] < TM_RESCUE:
                    break
                x, y = int(x0 + best_x[py] + TM_MARGIN), int(py + TM_MARGIN)
                if y < PAGE_Y[0] * H or y > PAGE_Y[1] * H:
                    continue
                if any(abs(o["y"] - y) < 0.8 * o["h"] and abs(o["x"] - x) < o["w"] for o in boxes + found):
                    continue
                if _is_text(words, x + t["w"] / 2, y + t["h"] / 2, x, y, t["w"], t["h"]):
                    continue
                found.append({"x": x, "y": y, "w": t["w"], "h": t["h"], "tpl": ti,
                              "fill": ink_fill(bw, x, y, t["w"], t["h"]),
                              "match": round(float(best[py]), 2), "rescued": True})
        found += _rescue_ocr_glyphs(bw, col, boxes + found, words)
    return found


def _split_by_gap(boxes):
    """Gom ô (đã sắp theo x) thành cột: ô cách ô trước > COL_TOL thì mở cột mới."""
    cols, cur = [], []
    for b in boxes:
        if cur and b["x"] - cur[-1]["x"] > COL_TOL:
            cols.append(cur)
            cur = []
        cur.append(b)
    return cols + [cur]


def _is_glyph(word, H):
    """Từ OCR là ký tự kiểu "()", "LJ" cỡ một ô, không nằm ở lề trên / dưới."""
    return (word["text"].strip() in CHECKBOX_OCR_GLYPHS and word["w"] <= GLYPH_MAX and word["h"] <= GLYPH_MAX
            and PAGE_Y[0] * H <= word["y"] <= PAGE_Y[1] * H)


def _glyph_box(bw, word, w, h, tpl, words):
    """Ô đặt đúng chỗ ký tự OCR (không ở x trung vị của cột: cột lệch dần do nghiêng còn sót, ô trượt sang phải
    ~12 px, trùm chữ cái đầu nhãn và bị tính là có dấu - Data5.1 tr.3). None nếu là tiêu đề / không có nhãn."""
    b = {"x": word["x"], "y": word["y"], "w": w, "h": h, "tpl": tpl, "match": 0.50, "rescued": True}
    if is_heading_box(words, b) or not text_right_of(b, words):
        return None
    b["fill"] = ink_fill(bw, word["x"], word["y"], w, h)
    return b


def _rescue_ocr_glyphs(bw, col, known, words):
    """Cứu ô mà OCR đọc thành ký tự kiểu "()", "J" nằm thẳng cột ô đã biết và có nhãn bên phải."""
    if not words:
        return []
    H = bw.shape[0]
    col_x = int(np.median([b["x"] for b in col]))
    # cỡ ô lấy theo các ô cùng cột (trang trộn ô to / nhỏ), không mặc định mẫu đầu tiên
    col_w, col_h = int(np.median([b["w"] for b in col])), int(np.median([b["h"] for b in col]))
    tpl_ids = [b["tpl"] for b in col]
    col_tpl = max(set(tpl_ids), key=tpl_ids.count)
    out = []
    for w in words:
        if _is_glyph(w, H) and abs(w["x"] - col_x) <= COL_TOL and not _same_row(known + out, w["y"]):
            if b := _glyph_box(bw, w, col_w, col_h, col_tpl, words):
                out.append(b)
    return out


def _find_glyph_columns(bw, t0, known, words):
    """Trang gần như không tìm được ô (ô in viền mảnh / mờ): tìm cột ô từ >= 3 ký tự OCR thẳng hàng có chữ bên phải."""
    H = bw.shape[0]
    cand = [w for w in words if _is_glyph(w, H) and any(
        abs(rw["y"] + rw["h"] / 2 - (w["y"] + w["h"] / 2)) < 25 and rw["x"] > w["x"] + w["w"] + 10 for rw in words)]
    if len(cand) < 3:
        return []
    cols = []
    for c in sorted(cand, key=lambda w: w["x"]):
        col = next((col for col in cols if abs(np.median([w["x"] for w in col]) - c["x"]) <= COL_TOL), None)
        if col is None:
            cols.append([c])
        else:
            col.append(c)
    out = []
    for col in (c for c in cols if len(c) >= 3):
        for w in col:
            if not _same_row(known + out, w["y"]) and (b := _glyph_box(bw, w, t0["w"], t0["h"], 0, words)):
                out.append(b)
    return out


# ---------------------------------------------------------------- bước 5: đọc dấu

def read_checkboxes(bw, words, tpls, low=TM_FRAME, gray=None, marker=None):
    """Mọi ô trên trang kèm marked / text / cờ unsure. `marker` = mô hình CNN (None: chỉ luật)."""
    if tpls:
        boxes = find_boxes_by_template(bw, tpls, words=words, low=low)
    else:
        # không học được mẫu (trang ít ô): bỏ ô không có nhãn bên phải (nét chữ ký, con dấu - Data2.2)
        boxes = [{"x": x, "y": y, "w": w, "h": h, "fill": f, "tpl": 0} for (x, y, w, h, f) in find_clean_boxes(bw, words)]
        if words is not None:
            boxes = [b for b in boxes if text_right_of(b, words)]
    if boxes:
        decide_marks(bw, boxes, boxes, words, gray, marker if tpls else None)
    return boxes


def decide_marks(bw, boxes, page_boxes, words, gray=None, marker=None):
    """Ghi marked / text / unsure vào từng ô trong `boxes`, so với mức "ô trống" của `page_boxes` (các ô cùng trang)."""
    for b in boxes:
        b["halo"] = halo_fill(bw, b)
    # mức "ô trống" của trang: đa số ô trên trang để trống nên trung vị là mức không có dấu
    base = float(np.median([b["fill"] for b in page_boxes]))
    hbase = float(np.median([b["halo"] for b in page_boxes]))
    for b in boxes:
        b["marked"] = (b["fill"] > base + MARK_FILL
                       or (b["halo"] > hbase + MARK_HALO and b["fill"] > base + MARK_HALO_FILL)
                       or b["halo"] > hbase + HALO_ONLY)
        b["text"] = text_right_of(b, words)
    if marker is not None:
        cnn_rescue(gray, boxes, marker)
    for b in boxes:   # ô cần người kiểm tra lại
        cnn_p = b.get("cnn_p", -1.0)
        reasons = []
        if 0.20 <= cnn_p <= 0.85:
            reasons.append(f"CNN nghi ngờ ({cnn_p:.2f})")
        if b.get("rescued") and (b["marked"] or b["fill"] > base + 0.05):
            reasons.append("ô tìm theo nhãn" if b.get("by_label") else "ô cứu theo cột/ký tự")
        if b.get("match", 1.0) < 0.58 and b["marked"]:
            reasons.append("viền mờ")
        if reasons:
            b["unsure"] = True
            b["review_reason"] = ", ".join(reasons)
