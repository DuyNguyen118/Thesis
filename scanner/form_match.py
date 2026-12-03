"""Ghép kết quả quét thô (ô + nhãn OCR, hàng bảng) vào câu hỏi của biểu mẫu forms/<ID>.json.

Hàm thuần (không đọc ảnh), dùng chung cho:
  - extract.py       : quét PDF -> câu trả lời có cấu trúc cho web app
  - check_extract.py : chấm phần ghép trên output/*_scan.json so với data/truth/*.json

Cách ghép: các lựa chọn của biểu mẫu luôn in theo một thứ tự cố định, nên ghép bằng căn chỉnh chuỗi giữ thứ tự
(quy hoạch động kiểu Needleman-Wunsch) giữa danh sách ô tìm được (theo trang, y) và danh sách lựa chọn chuẩn,
điểm giống nhau = RapidFuzz trên nhãn OCR. Nhờ giữ thứ tự, "Good" ở câu 2 và "Good" ở OVERALL không bị lẫn.
Ô thừa (chữ cái, chữ ký) thì bỏ qua; ô có nhãn OCR hỏng nằm kẹp giữa hai ô đã ghép thì ghép theo vị trí.
"""
import json
import re

from rapidfuzz import fuzz

from common import ROOT

FORMS = ROOT / "forms"
MIN_SIM = 60      # nhãn OCR giống nhãn chuẩn dưới mức này thì không ghép theo chữ
GAIN_BASE = 50    # điểm thưởng khi ghép = sim - GAIN_BASE (ghép càng giống càng được ưu tiên)
LONG = 15         # nhãn dài từ bấy nhiêu ký tự: dùng thêm partial_ratio (OCR thường chỉ đọc được dòng đầu)


def load_forms():
    return {p.stem: json.loads(p.read_text(encoding="utf-8")) for p in sorted(FORMS.glob("*.json"))}


def norm(s):
    return re.sub(r"\s+", " ", re.sub(r"[^0-9a-z]+", " ", (s or "").lower())).strip()


def similarity(a, b):
    na, nb = norm(a), norm(b)
    if not na or not nb:
        return 0.0
    r = fuzz.ratio(na, nb)
    if min(len(na), len(nb)) >= LONG:
        r = max(r, 0.95 * fuzz.partial_ratio(na, nb))
    return r


def align(items, canon, group):
    """Căn chỉnh giữ thứ tự. items/canon: danh sách nhãn; group[j]: câu hỏi của canon[j].

    Trả về dict j -> (i, cách ghép) với cách ghép "text" hoặc "position".
    """
    n, m = len(items), len(canon)
    sim = [[similarity(items[i], canon[j]) for j in range(m)] for i in range(n)]
    dp = [[0.0] * (m + 1) for _ in range(n + 1)]
    move = [[None] * (m + 1) for _ in range(n + 1)]
    for i in range(1, n + 1):
        move[i][0] = "skip_i"
    for j in range(1, m + 1):
        move[0][j] = "skip_j"
    for i in range(1, n + 1):
        for j in range(1, m + 1):
            best, mv = dp[i - 1][j], "skip_i"
            if dp[i][j - 1] > best:
                best, mv = dp[i][j - 1], "skip_j"
            s = sim[i - 1][j - 1]
            if s >= MIN_SIM and dp[i - 1][j - 1] + s - GAIN_BASE > best:
                best, mv = dp[i - 1][j - 1] + s - GAIN_BASE, "match"
            dp[i][j], move[i][j] = best, mv
    pairs, i, j = [], n, m
    while i > 0 or j > 0:
        mv = move[i][j]
        if mv == "match":
            pairs.append((i - 1, j - 1))
            i, j = i - 1, j - 1
        elif mv == "skip_i":
            i -= 1
        else:
            j -= 1
    pairs.reverse()
    out = {j: (i, "text") for i, j in pairs}
    # ô có nhãn OCR hỏng kẹp giữa hai ô đã ghép, số ô trống = số lựa chọn trống, cùng câu hỏi -> ghép theo vị trí
    for (i1, j1), (i2, j2) in zip(pairs, pairs[1:]):
        if i2 - i1 == j2 - j1 > 1 and all(group[j] in (group[j1], group[j2]) for j in range(j1 + 1, j2)):
            for k in range(1, i2 - i1):
                out[j1 + k] = (i1 + k, "position")
    return out


def detect_form(page_texts, forms):
    """Nhận loại biểu mẫu từ chữ OCR của cả tài liệu. Trả về (id hoặc None, số từ khóa khớp)."""
    text = norm(" ".join(page_texts))
    best, best_n = None, 0
    for fid, f in forms.items():
        n = sum(fuzz.partial_ratio(norm(k), text) >= 85 for k in f.get("detect", []))
        if n > best_n:
            best, best_n = fid, n
    return best, best_n


def _flag(code, severity, message):
    return {"code": code, "severity": severity, "message": message}


def _page_boxes(pages):
    """Ô của cả tài liệu theo thứ tự đọc. Nhận cả output scan (khóa 'text') lẫn đáp án truth (khóa 'label')."""
    out = []
    for pno, p in enumerate(pages, 1):
        for b in sorted(p.get("boxes", []), key=lambda b: (b["y"], b["x"])):
            out.append({**b, "page": pno, "ocr_label": b.get("text", b.get("label", "")) or ""})
    return out


def _page_rows(pages):
    out = []
    for pno, p in enumerate(pages, 1):
        for t in sorted(p.get("tables", []), key=lambda t: (t.get("bbox") or [0, 0])[1]):
            for r in t["rows"]:
                cells = r.get("cells")
                out.append({"page": pno, "ocr_label": r.get("label", "") or "", "marked_cols": list(r["marked_cols"]),
                            "cells": [list(map(int, c)) for c in cells] if cells else None,
                            "n_cols": len(t.get("header") or []) or (len(cells) if cells else None)})
    return out


def _bbox(b):
    return [int(b["x"]), int(b["y"]), int(b["w"]), int(b["h"])]


def _review_pages(pages):
    return {pno for pno, p in enumerate(pages, 1) if p.get("needs_review")}


def map_document(pages, form):
    """pages: danh sách trang (scan_page / *_scan.json / truth). Trả về {questions, unassigned, flags}."""
    blurry = _review_pages(pages)
    singles = [q for q in form["questions"] if q["type"] == "single"]
    tables = [q for q in form["questions"] if q["type"] == "table"]

    # ---- câu chọn 1: ghép ô -> lựa chọn
    boxes = _page_boxes(pages)
    canon = [(q, k, opt) for q in singles for k, opt in enumerate(q["options"])]
    amap = align([b["ocr_label"] for b in boxes], [c[2] for c in canon], [c[0]["id"] for c in canon])
    used_boxes = {i for i, _ in amap.values()}

    # ---- bảng: ghép hàng -> hàng chuẩn (bảng có thể nối sang trang sau)
    rows = _page_rows(pages)
    rcanon = [(q, k, r) for q in tables for k, r in enumerate(q["rows"])]
    rmap = align([r["ocr_label"] for r in rows], [c[2]["label"] for c in rcanon], [c[0]["id"] for c in rcanon])
    used_rows = {i for i, _ in rmap.values()}

    questions = []
    for q in form["questions"]:
        if q["type"] == "single":
            questions.append(_single(q, canon, amap, boxes, blurry))
        else:
            questions.append(_table(q, rcanon, rmap, rows, blurry))

    unassigned = [{"kind": "box", "page": b["page"], "bbox": _bbox(b), "ocr_label": b["ocr_label"]}
                  for i, b in enumerate(boxes) if i not in used_boxes and b.get("marked")]
    unassigned += [{"kind": "row", "page": r["page"], "ocr_label": r["ocr_label"], "marked_cols": r["marked_cols"]}
                   for i, r in enumerate(rows) if i not in used_rows and r["marked_cols"]]
    flags = []
    if unassigned:
        flags.append(_flag("unassigned_marks", "warning",
                           f"{len(unassigned)} ticked box(es)/row(s) could not be matched to any question"))
    return {"questions": questions, "unassigned": unassigned, "flags": flags}


def _single(q, canon, amap, boxes, blurry):
    options = []
    for j, (cq, k, label) in enumerate(canon):
        if cq is not q:
            continue
        opt = {"rank": k + 1, "label": label, "found": j in amap, "marked": False}
        if j in amap:
            i, how = amap[j]
            b = boxes[i]
            opt.update({"marked": bool(b.get("marked")), "page": b["page"], "bbox": _bbox(b),
                        "ocr_label": b["ocr_label"], "matched_by": how,
                        "cnn_rescued": bool(b.get("cnn_rescued")), "unsure": bool(b.get("unsure"))})
        options.append(opt)
    chosen = [o for o in options if o["marked"]]
    missing = [o for o in options if not o["found"]]
    pages = sorted({o["page"] for o in options if o["found"]})
    flags = []
    if not chosen:
        msg = "No ticked option found"
        if missing:
            msg += f"; {len(missing)} option box(es) were not detected, the tick may be on one of them"
        flags.append(_flag("no_answer", "error", msg))
    elif len(chosen) > 1:
        flags.append(_flag("multiple_answers", "error",
                           "More than one option ticked: " + ", ".join(o["label"] for o in chosen)))
    if missing and chosen:
        flags.append(_flag("missing_boxes", "info", f"{len(missing)} option box(es) not detected"))
    if any(o.get("unsure") for o in options):
        flags.append(_flag("unsure_box", "warning", "A box near the decision threshold"))
    if any(o.get("cnn_rescued") for o in chosen):
        flags.append(_flag("cnn_rescued", "info", "Tick recovered by the CNN (rules saw an empty box)"))
    if blurry & set(pages):
        # trang mờ làm máy SÓT dấu (28 tài liệu, 2026-11-28: cả 9 câu sai đều là "không thấy dấu"), chưa thấy
        # trường hợp chọn nhầm đáp án -> câu đã có đúng 1 dấu và đủ ô thì chỉ ghi chú, không bắt xem lại
        sure = len(chosen) == 1 and not missing
        flags.append(_flag("blurry_page", "info" if sure else "warning", "On a blurry/faint page"))
    answer = chosen[0] if len(chosen) == 1 else None
    return {"id": q["id"], "no": q.get("no"), "title": q["title"], "type": "single",
            "answer_rank": answer["rank"] if answer else None,
            "answer": answer["label"] if answer else None,
            "options": options, "pages": pages, "flags": flags, "status": _status(flags)}


def _table(q, rcanon, rmap, rows, blurry):
    out_rows, all_flags = [], []
    cols = q["columns"]
    for j, (cq, k, crow) in enumerate(rcanon):
        if cq is not q:
            continue
        row = {"id": crow["id"], "label": crow["label"], "found": j in rmap, "marked_cols": [],
               "value": None, "score": None, "flags": []}
        if j in rmap:
            i, how = rmap[j]
            r = rows[i]
            row.update({"page": r["page"], "ocr_label": r["ocr_label"], "matched_by": how,
                        "marked_cols": r["marked_cols"]})
            if r["cells"]:
                x0, y0 = r["cells"][0][:2]
                x1, y1 = r["cells"][-1][2:]
                row["bbox"] = [x0, y0, x1 - x0, y1 - y0]
                row["cells"] = [[c[0], c[1], c[2] - c[0], c[3] - c[1]] for c in r["cells"]]
            if len(r["marked_cols"]) == 1 and r["marked_cols"][0] < len(cols):
                c = r["marked_cols"][0]
                row["value"], row["score"] = cols[c], c + 1
            elif not r["marked_cols"]:
                row["flags"].append(_flag("no_answer", "error", "No column ticked"))
            else:
                row["flags"].append(_flag("multiple_answers", "error",
                                          "More than one column ticked: " +
                                          ", ".join(cols[c] if c < len(cols) else str(c + 1) for c in r["marked_cols"])))
            if r["page"] in blurry:   # như câu chọn 1: hàng có đúng 1 cột dấu thì chỉ ghi chú
                row["flags"].append(_flag("blurry_page", "info" if len(r["marked_cols"]) == 1 else "warning",
                                          "On a blurry/faint page"))
        else:
            row["flags"].append(_flag("missing_row", "error", "Row not found in any detected table"))
        row["status"] = _status(row["flags"])
        all_flags += row["flags"]
        out_rows.append(row)
    pages = sorted({r["page"] for r in out_rows if r["found"]})
    return {"id": q["id"], "no": q.get("no"), "title": q["title"], "type": "table", "columns": cols,
            "rows": out_rows, "pages": pages, "status": _status(all_flags),
            "flags": [_flag(c, s, f"{n} row(s): {c.replace('_', ' ')}") for (c, s), n in
                      _count((f["code"], f["severity"]) for f in all_flags).items()]}


def _count(it):
    d = {}
    for k in it:
        d[k] = d.get(k, 0) + 1
    return d


def _status(flags):
    return "review" if any(f["severity"] in ("error", "warning") for f in flags) else "ok"


def answers_of(mapped):
    """Rút câu trả lời gọn: {question_id: rank | None} và {row_id: score | None} (để so sánh / xuất Excel)."""
    out = {}
    for q in mapped["questions"]:
        if q["type"] == "single":
            out[q["id"]] = tuple(o["rank"] for o in q["options"] if o["marked"])
        else:
            for r in q["rows"]:
                out[f"{q['id']}.{r['id']}"] = tuple(c + 1 for c in r["marked_cols"])
    return out
