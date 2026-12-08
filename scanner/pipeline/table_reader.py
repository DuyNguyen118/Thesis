"""Bảng điểm (Attendance/Punctuality của M02, bảng 1-5 của M03): tách bảng theo đường kẻ, đọc cột có dấu."""
import cv2
import numpy as np

from .page_image import DPI, find_table_lines, group_positions
from .page_text import text_in

CELL_DELTA = 0.03    # ô có dấu nếu mực vùng giữa ô cao hơn trung vị cùng hàng bấy nhiêu
CELL_FAINT = 0.012   # không ô nào qua CELL_DELTA: lấy ô đậm nhất nếu cao hơn trung vị bấy nhiêu (tick mảnh, Data9.1 +0.014)
CELL_LEAD = 0.5      # ... và vượt ô đậm thứ hai >= 50% khoảng cách tới trung vị (bóng mờ ở ô bên cạnh, Data6.1 +0.011)
CELL_CLEAN = 0.002   # hàng sạch (PDF điện tử, ô khác ~0 mực) thì chỉ cần cao hơn CELL_CLEAN_MIN (Data2.2 +0.008)
CELL_CLEAN_MIN = 0.005
SCALE_WORDS = ["poor", "fair", "satisfactory", "good", "excellent"]   # tiêu đề cột dạng chữ (M02)


def _merge_close(pos, min_gap):
    """Gộp các vị trí đường quá sát nhau (đường kẻ bị tách đôi do nhiễu)."""
    out = []
    for p in sorted(pos):
        if out and p - out[-1] < min_gap:
            out[-1] = (out[-1] + p) // 2
        else:
            out.append(p)
    return out


def _extend_cols(cols, hz, x, mm):
    """Bù cột khi scan mất viền dọc ngoài cùng (Data9.1): đường ngang còn kéo dài quá cột cuối / trước cột đầu."""
    hz_cols = np.where((hz > 0).any(axis=0))[0] + x
    med_w = float(np.median(np.diff(cols)))
    if not len(hz_cols) or med_w <= 10 * mm:
        return
    for _ in range(int(round((int(hz_cols[-1]) - cols[-1]) / med_w))):
        cols.append(int(round(cols[-1] + med_w)))
    for _ in range(int(round((cols[0] - int(hz_cols[0])) / med_w))):
        cols.insert(0, int(round(cols[0] - med_w)))


def find_tables(bw, dpi=DPI):
    """Mỗi khối đường kẻ nối liền (>= 30 x 12 mm, >= 3 đường mỗi chiều) là một bảng: {x, y, w, h, rows, cols}.

    Nét dọc của logo, gạch chân chữ... nằm ở khối riêng, nhỏ hoặc chỉ có một chiều nên bị loại.
    """
    mm = dpi / 25.4
    horiz, vert = find_table_lines(bw, dpi)
    lines = cv2.dilate(cv2.bitwise_or(horiz, vert), np.ones((7, 7), np.uint8))
    n, labels, stats, _ = cv2.connectedComponentsWithStats(lines, connectivity=8)
    tables = []
    for i in range(1, n):
        x, y, w, h, _ = stats[i]
        if w < 30 * mm or h < 12 * mm:
            continue
        comp = (labels[y:y + h, x:x + w] == i).astype(np.uint8) * 255
        hz = cv2.bitwise_and(horiz[y:y + h, x:x + w], comp)
        vt = cv2.bitwise_and(vert[y:y + h, x:x + w], comp)
        rows = _merge_close([p + y for p in group_positions(hz, axis=1)], int(1.5 * mm))
        cols = _merge_close([p + x for p in group_positions(vt, axis=0)], int(1.5 * mm))
        if len(rows) < 3 or len(cols) < 3:
            continue
        _extend_cols(cols, hz, x, mm)
        tables.append({"x": int(x), "y": int(y), "w": int(w), "h": int(h), "rows": rows, "cols": cols})
    return sorted(tables, key=lambda t: t["y"])


def center_ink(bw, x0, y0, x1, y1, ratio=0.5):
    """Tỉ lệ điểm mực ở vùng giữa ô (bỏ viền ô)."""
    mx, my = int((x1 - x0) * (1 - ratio) / 2), int((y1 - y0) * (1 - ratio) / 2)
    roi = bw[y0 + my:y1 - my, x0 + mx:x1 - mx]
    return float((roi > 0).mean()) if roi.size else 0.0


def marked_columns(inks):
    """Cột có dấu của một hàng: cao hơn trung vị hàng CELL_DELTA; không cột nào qua thì xét riêng ô đậm nhất."""
    base = float(np.median(inks))
    marked = [i for i, v in enumerate(inks) if v - base > CELL_DELTA]
    if not marked and len(inks) >= 2:
        second, top = sorted(inks)[-2:]
        faint = top - base > CELL_FAINT or (second - base <= CELL_CLEAN and top - base > CELL_CLEAN_MIN)
        if faint and top - second >= CELL_LEAD * (top - base):
            marked = [inks.index(top)]
    return marked


def read_tables(bw, words, n_score):
    """Mọi bảng có > n_score cột: n_score cột cuối là cột điểm, các cột trước là nhãn hàng."""
    out = []
    for ti, t in enumerate(find_tables(bw)):
        rows, cols = t["rows"], t["cols"]
        ncol = len(cols) - 1
        if ncol <= n_score or len(rows) < 2:
            continue
        first = ncol - n_score
        raw_header = [text_in(words, cols[c], rows[0], cols[c + 1], rows[1]) for c in range(first, ncol)]
        is_num = sum(h.strip() in (str(i + 1), f"({i + 1})") for i, h in enumerate(raw_header)) >= 2
        is_word = any(w in " ".join(raw_header).lower() for w in SCALE_WORDS)
        if (is_num or is_word) and len(rows) >= 3:
            # thang số 1..n: chuẩn hóa luôn, sửa ô OCR đọc sai ("e)" thay vì "3")
            header = [str(i + 1) for i in range(len(raw_header))] if is_num else raw_header
            start_r = 1
        else:
            header, start_r = [str(i + 1) for i in range(n_score)], 0
        data = []
        for r in range(start_r, len(rows) - 1):
            inks = [center_ink(bw, cols[c], rows[r], cols[c + 1], rows[r + 1]) for c in range(first, ncol)]
            data.append({"row": r + 1 - start_r,   # hàng dữ liệu đánh số từ 1 dù bảng có hay không có tiêu đề
                         # đọc từng cột nhãn riêng (cột STT "8." + cột nội dung 2 dòng) rồi ghép lại
                         "label": " ".join(s for s in (text_in(words, cols[c], rows[r], cols[c + 1], rows[r + 1])
                                                       for c in range(first)) if s),
                         "inks": [round(v, 3) for v in inks], "marked_cols": marked_columns(inks),
                         "cells": [(cols[c], rows[r], cols[c + 1], rows[r + 1]) for c in range(first, ncol)]})
        out.append({"index": ti + 1, "header": header, "rows": data, "bbox": (t["x"], t["y"], t["w"], t["h"])})
    return out
