"""Quét một PDF M02/M03 và xuất kết quả có cấu trúc cho web app.

Chạy:
    python scanner/extract.py data/samples/Data1.1.pdf --out storage/test/Data1.1
    python scanner/extract.py upload.pdf --out <thư mục> --form M02     # form sinh viên chọn khi upload

Ghi vào <out>/:
    result.json          loại biểu mẫu, câu trả lời từng câu, cờ cần xem lại, đường dẫn ảnh
    pages/p<n>.jpg       ảnh trang đã xoay thẳng (thu nhỏ theo --page-scale; tọa độ trong JSON là pixel 300 DPI)
    crops/<id>.png       ảnh cắt con dấu công ty và chữ ký người đánh giá (không OCR chữ viết tay)
Dòng cuối stdout là một dòng JSON tóm tắt để tiến trình gọi (Next.js) đọc. Mã thoát: 0 xong, 2 lỗi đầu vào,
3 không nhận ra loại biểu mẫu (result.json vẫn được ghi).
"""
import argparse
import json
import sys
import time
from pathlib import Path

import cv2
import numpy as np
from rapidfuzz import fuzz

import scan_form as sf
from detect_layout import DPI, binarize, find_table_lines, render_pages
from form_match import detect_form, load_forms, map_document, norm

MM = DPI / 25.4
CROP_SEARCH_PAGES = 2      # tìm vùng con dấu/chữ ký ở 2 trang cuối (trang 1 M02 có "EVALUATION" dễ khớp nhầm)
INK_PRESENT = 0.004        # tỉ lệ điểm mực trong vùng cắt (đã bỏ đường kẻ) để coi là có dấu/chữ ký


def _word_match(text, key, thresh=80):
    """Từ OCR khớp chữ neo: giống >= thresh, hoặc chứa chữ neo khi OCR dính chữ ("OVERALLSCORE:", Data1.1)."""
    t, k = norm(text).replace(" ", ""), norm(key).replace(" ", "")
    return bool(t and k) and (fuzz.ratio(t, k) >= thresh or (len(k) >= 5 and k in t))


def _find_words(words, keys, thresh=80):
    return [w for w in words if any(_word_match(w["text"], k, thresh) for k in keys)]


def _cy(w):
    return w["y"] + w["h"] / 2


def crop_region(img, words, spec):
    """Tính vùng cắt (x0, y0, x1, y1) theo neo chữ OCR trong spec (forms/*.json 'crops'). None nếu không thấy neo."""
    H, W = img.shape[:2]
    anchors = _find_words(words, spec["anchor"])
    if not anchors:
        return None
    a = min(anchors, key=lambda w: w["y"])
    line = [w for w in words if abs(_cy(w) - _cy(a)) < a["h"]]
    y0 = a["y"] - 1.5 * a["h"] if spec.get("start") == "top" else a["y"] + a["h"] + 5
    below = [w for w in _find_words(words, spec.get("until", [])) if w["y"] > a["y"] + a["h"] + 20]
    y1 = min(w["y"] for w in below) - 10 if below else H
    y1 = min(y1, y0 + spec.get("max_h_mm", 60) * MM)
    x0 = min(w["x"] for w in line) - 40
    x1 = W - 40
    blank = []
    if spec.get("start") == "top":
        # vùng bắt đầu ngang dòng nhãn ("EVALUATED BY:  <tên + chữ ký viết tay>"): cắt từ sau chữ in của nhãn
        label = [w for w in line if a["x"] <= w["x"] <= a["x"] + a["w"] + 3 * a["h"]]
        x0 = max(w["x"] + w["w"] for w in label) + 15
    if spec.get("split"):
        splits = [s for s in _find_words(words, spec["split"]) if abs(_cy(s) - _cy(a)) < 3 * a["h"]]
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
    debug = {"anchor": a["text"], "until": min(below, key=lambda w: w["y"])["text"] if below else None}
    return box, blank, debug


def ink_trim(crop, blank_boxes):
    """Tỉ lệ mực (bỏ đường kẻ dài, chữ neo) và khung bao vùng có mực trong ảnh cắt."""
    bw = binarize(crop)
    horiz, vert = find_table_lines(bw)
    bw[cv2.dilate(cv2.bitwise_or(horiz, vert), np.ones((5, 5), np.uint8)) > 0] = 0
    for (x, y, w, h) in blank_boxes:
        bw[max(0, y - 4):y + h + 4, max(0, x - 4):x + w + 4] = 0
    bw = cv2.morphologyEx(bw, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))   # bỏ hạt nhiễu scan
    ratio = float(np.count_nonzero(bw)) / bw.size
    ys, xs = np.nonzero(bw)
    if len(xs) == 0:
        return ratio, None
    pad = 25
    return ratio, (max(0, xs.min() - pad), max(0, ys.min() - pad),
                   min(crop.shape[1], xs.max() + pad), min(crop.shape[0], ys.max() + pad))


def extract_crops(images, results, form, out_dir):
    crops = []
    (out_dir / "crops").mkdir(parents=True, exist_ok=True)
    last = range(len(images) - 1, max(-1, len(images) - 1 - CROP_SEARCH_PAGES), -1)
    for spec in form.get("crops", []):
        item = {"id": spec["id"], "title": spec["title"], "found": False, "present": False}
        for pi in last:
            found = crop_region(images[pi], results[pi]["words"], spec)
            if not found:
                continue
            (x0, y0, x1, y1), blank, debug = found
            crop = images[pi][y0:y1, x0:x1]
            ratio, trim = ink_trim(crop, [(w["x"] - x0, w["y"] - y0, w["w"], w["h"]) for w in blank])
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


def save_pages(images, results, skews, out_dir, scale):
    (out_dir / "pages").mkdir(parents=True, exist_ok=True)
    pages = []
    for pno, (img, page, ang) in enumerate(zip(images, results, skews), 1):
        rel = f"pages/p{pno}.jpg"
        small = cv2.resize(img, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA) if scale != 1 else img
        cv2.imwrite(str(out_dir / rel), small, [cv2.IMWRITE_JPEG_QUALITY, 82])
        q = page["quality"]
        pages.append({"page": pno, "image": rel, "width": int(img.shape[1]), "height": int(img.shape[0]),
                      "image_scale": scale, "skew_deg": round(float(ang), 2),
                      "needs_review": bool(page["needs_review"]),
                      "quality": {"sharpness": round(float(q["sharpness"]), 1), "ink_gray": round(float(q["ink_gray"]), 1),
                                  "soft": bool(q["soft"])}})
    return pages


def run(pdf, out_dir, expected=None, use_cnn=True, scale=0.5):
    t0 = time.time()
    sf.USE_CNN = use_cnn
    forms = load_forms()
    images = list(render_pages(str(pdf)))
    if not images:
        raise ValueError("PDF has no pages")
    images, results, skews, _ = sf.scan_images(images)
    detected, hits = detect_form([p["text"] for p in results], forms)
    form_id = detected or expected
    out_dir.mkdir(parents=True, exist_ok=True)
    result = {
        "version": 1, "source": Path(pdf).name, "form": form_id,
        "form_title": forms[form_id]["title"] if form_id in forms else None,
        "detected_form": detected, "expected_form": expected,
        "pages": save_pages(images, results, skews, out_dir, scale),
        "questions": [], "unassigned": [], "crops": [], "flags": [],
    }
    flags = result["flags"]
    if expected and detected and expected != detected:
        flags.append({"code": "form_mismatch", "severity": "error",
                      "message": f"Uploaded as {expected} but the document looks like {detected}"})
    if not detected:
        flags.append({"code": "form_not_recognised", "severity": "error" if not expected else "warning",
                      "message": "Could not recognise the form title" + (f"; using {expected}" if expected else "")})
    if form_id in forms:
        form = forms[form_id]
        mapped = map_document(results, form)
        result["questions"], result["unassigned"] = mapped["questions"], mapped["unassigned"]
        flags += mapped["flags"]
        result["crops"] = extract_crops(images, results, form, out_dir)
        for c in result["crops"]:
            if not c["present"]:
                flags.append({"code": f"missing_{c['id']}", "severity": "warning",
                              "message": f"{c['title']}: " + ("area not found" if not c["found"] else "looks empty")})
    # nạp CNN dù tài liệu không cần (M03 không có ô checkbox -> scan_form không tự nạp), để cnn_used luôn phản ánh
    # "mô hình có sẵn sàng không" và bắt được trường hợp thiếu models/marker_cnn.pt ở mọi loại biểu mẫu
    if use_cnn:
        sf._load_marker()
    result["cnn_used"] = bool(use_cnn and sf._marker)   # _marker = False khi thiếu torch / models/marker_cnn.pt
    if use_cnn and sf._marker is False:
        flags.append({"code": "cnn_unavailable", "severity": "warning",
                      "message": "CNN model not loaded (models/marker_cnn.pt missing?): rules only, faint ticks may be missed"})
    blurry = [p["page"] for p in result["pages"] if p["needs_review"]]
    if blurry:
        flags.append({"code": "blurry_pages", "severity": "warning",
                      "message": "Blurry/faint page(s): " + ", ".join(map(str, blurry))})
    review_q = [q["id"] for q in result["questions"] if q["status"] == "review"]
    result["summary"] = {"pages": len(images), "questions": len(result["questions"]),
                         "questions_to_review": len(review_q), "review_ids": review_q}
    result["status"] = ("failed" if form_id not in forms else
                        "review" if review_q or any(f["severity"] in ("error", "warning") for f in flags) else "ok")
    result["elapsed_s"] = round(time.time() - t0, 1)
    with open(out_dir / "result.json", "w", encoding="utf-8") as f:
        json.dump(result, f, ensure_ascii=False, indent=2)
    return result


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("pdf")
    ap.add_argument("--out", required=True, help="thư mục kết quả (tạo mới nếu chưa có)")
    ap.add_argument("--form", choices=["M02", "M03"], help="loại biểu mẫu người dùng chọn khi upload")
    ap.add_argument("--no-cnn", action="store_true", help="chỉ dùng luật")
    ap.add_argument("--page-scale", type=float, default=0.5, help="tỉ lệ thu nhỏ ảnh trang lưu cho web")
    args = ap.parse_args()
    pdf = Path(args.pdf)
    if not pdf.is_file():
        print(json.dumps({"ok": False, "error": f"file not found: {pdf}"}))
        sys.exit(2)
    try:
        res = run(pdf, Path(args.out), args.form, not args.no_cnn, args.page_scale)
    except Exception as e:   # PDF hỏng / không đọc được: báo cho tiến trình gọi, không in traceback dài
        print(json.dumps({"ok": False, "error": f"{e.__class__.__name__}: {e}"}))
        sys.exit(2)
    print(json.dumps({"ok": res["status"] != "failed", "status": res["status"], "form": res["form"],
                      "questions_to_review": res["summary"]["questions_to_review"],
                      "elapsed_s": res["elapsed_s"], "result": str(Path(args.out) / "result.json")}))
    sys.exit(0 if res["status"] != "failed" else 3)


if __name__ == "__main__":
    main()
