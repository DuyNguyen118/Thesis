"""Quét một PDF M02/M03 và xuất kết quả có cấu trúc cho web app (api/ gọi, mỗi lần một file).

Chạy (từ thư mục gốc repo):
    python -m scanner.pipeline.extract data/samples/Data1.1.pdf --out storage/test/Data1.1
    python -m scanner.pipeline.extract upload.pdf --out <thư mục> --form M02     # form sinh viên chọn khi upload

Ghi vào <out>/:
    result.json          loại biểu mẫu, câu trả lời từng câu, cờ cần xem lại, đường dẫn ảnh
    pages/p<n>.jpg       ảnh trang đã xoay thẳng (thu nhỏ theo --page-scale; tọa độ trong JSON là pixel 300 DPI)
    crops/<id>.png       ảnh cắt con dấu công ty và chữ ký người đánh giá
Dòng cuối stdout là một dòng JSON tóm tắt cho tiến trình gọi. Mã thoát: 0 xong, 2 lỗi đầu vào,
3 không nhận ra loại biểu mẫu (result.json vẫn được ghi).
"""
import argparse
import json
import sys
import time
from pathlib import Path

import cv2

from .answer_mapping import detect_form, load_forms, map_document
from .checkbox_reader import TM_FRAME, TM_LOW, learn_box_templates, read_checkboxes
from .label_rescue import add_missing_boxes
from .page_image import binarize, deskew, page_quality, render_pages
from .page_text import ocr
from .seal_signature import extract_crops
from .table_reader import read_tables
from .tick_cnn import load_marker

N_SCORE = 5   # số cột điểm của bảng (M02 Poor..Excellent, M03 1..5)
EXIT_BAD_INPUT, EXIT_UNKNOWN_FORM = 2, 3


# ---------------------------------------------------------------- quét

def scan_page(img, tpls, n_score=N_SCORE, bw=None, text=None, words=None, marker=None):
    """Một trang -> {text, words, boxes, tables, quality, needs_review}."""
    if bw is None:
        bw = binarize(img)
    if text is None or words is None:
        text, words = ocr(img, bw)
    quality = page_quality(img, bw)
    boxes = read_checkboxes(bw, words, tpls, low=TM_LOW if quality["soft"] else TM_FRAME,
                            gray=cv2.cvtColor(img, cv2.COLOR_BGR2GRAY), marker=marker)
    tables = read_tables(bw, words, n_score)

    def in_table(b):   # ô nằm trong bảng điểm đã tính ở phần bảng -> bỏ để không báo trùng
        cx, cy = b["x"] + b["w"] / 2, b["y"] + b["h"] / 2
        return any(tx <= cx <= tx + tw and ty <= cy <= ty + th for tx, ty, tw, th in (t["bbox"] for t in tables))
    boxes = [b for b in boxes if not in_table(b)]
    return {"text": text, "words": words, "boxes": boxes, "tables": tables, "quality": quality,
            "needs_review": quality["soft"] or any(b.get("unsure") for b in boxes)}


def scan_document(images, n_score=N_SCORE, use_cnn=True, expected=None):
    """Xoay thẳng -> OCR -> học mẫu ô từ mọi trang -> quét từng trang -> tìm ô còn sót theo nhãn in của biểu mẫu
    (`expected` là loại biểu mẫu dùng khi không nhận ra tiêu đề; không biết biểu mẫu thì bỏ qua bước này).
    Trả về (ảnh đã xoay thẳng, kết quả từng trang, góc đã chỉnh, mẫu ô)."""
    fixed = [deskew(im) for im in images]
    images, skews = [im for im, _ in fixed], [ang for _, ang in fixed]
    bws = [binarize(im) for im in images]
    texts = [ocr(im, bw) for im, bw in zip(images, bws)]   # OCR trước để bỏ chữ cái khỏi tập học mẫu ô
    tpls = learn_box_templates(bws, [words for _, words in texts])
    marker = load_marker() if use_cnn else None
    pages = [scan_page(im, tpls, n_score, bw=bw, text=text, words=words, marker=marker)
             for im, bw, (text, words) in zip(images, bws, texts)]
    forms = load_forms()
    form_id = detect_form([p["text"] for p in pages], forms)[0] or expected
    if form_id in forms:
        add_missing_boxes(images, bws, pages, forms[form_id], marker)
    return images, pages, skews, tpls


# ---------------------------------------------------------------- result.json

def _flag(code, severity, message):
    return {"code": code, "severity": severity, "message": message}


def save_pages(images, pages, skews, out_dir, scale):
    (out_dir / "pages").mkdir(parents=True, exist_ok=True)
    out = []
    for pno, (img, page, ang) in enumerate(zip(images, pages, skews), 1):
        rel = f"pages/p{pno}.jpg"
        small = cv2.resize(img, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA) if scale != 1 else img
        cv2.imwrite(str(out_dir / rel), small, [cv2.IMWRITE_JPEG_QUALITY, 82])
        q = page["quality"]
        out.append({"page": pno, "image": rel, "width": int(img.shape[1]), "height": int(img.shape[0]),
                    "image_scale": scale, "skew_deg": round(float(ang), 2), "needs_review": bool(page["needs_review"]),
                    "quality": {"sharpness": q["sharpness"], "ink_gray": q["ink_gray"], "soft": bool(q["soft"])}})
    return out


def run(pdf, out_dir, expected=None, use_cnn=True, scale=0.5):
    t0 = time.time()
    forms = load_forms()
    images = list(render_pages(str(pdf)))
    if not images:
        raise ValueError("PDF has no pages")
    images, pages, skews, _ = scan_document(images, use_cnn=use_cnn, expected=expected)
    detected, _ = detect_form([p["text"] for p in pages], forms)
    form_id = detected or expected
    out_dir.mkdir(parents=True, exist_ok=True)
    result = {
        "version": 1, "source": Path(pdf).name, "form": form_id,
        "form_title": forms[form_id]["title"] if form_id in forms else None,
        "detected_form": detected, "expected_form": expected,
        "pages": save_pages(images, pages, skews, out_dir, scale),
        "questions": [], "unassigned": [], "crops": [], "flags": [],
    }
    flags = result["flags"]
    if expected and detected and expected != detected:
        flags.append(_flag("form_mismatch", "error", f"Uploaded as {expected} but the document looks like {detected}"))
    if not detected:
        flags.append(_flag("form_not_recognised", "error" if not expected else "warning",
                           "Could not recognise the form title" + (f"; using {expected}" if expected else "")))
    if form_id in forms:
        form = forms[form_id]
        mapped = map_document(pages, form)
        result["questions"], result["unassigned"] = mapped["questions"], mapped["unassigned"]
        flags += mapped["flags"]
        result["crops"] = extract_crops(images, pages, form, out_dir)
        flags += [_flag(f"missing_{c['id']}", "warning",
                        f"{c['title']}: " + ("area not found" if not c["found"] else "looks empty"))
                  for c in result["crops"] if not c["present"]]
    # thiếu mô hình thì sót thêm dấu nhạt: báo lỗi ở mọi bản nộp (cả M03 không dùng tới) để phát hiện lỗi cài đặt
    result["cnn_used"] = bool(use_cnn and load_marker())
    if use_cnn and not result["cnn_used"]:
        flags.append(_flag("cnn_unavailable", "error",
                           "CNN model not loaded (models/marker_cnn.pt missing?): rules only, faint ticks may be missed"))
    blurry = [p["page"] for p in result["pages"] if p["needs_review"]]
    if blurry:
        flags.append(_flag("blurry_pages", "warning", "Blurry/faint page(s): " + ", ".join(map(str, blurry))))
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
        sys.exit(EXIT_BAD_INPUT)
    try:
        res = run(pdf, Path(args.out), args.form, not args.no_cnn, args.page_scale)
    except Exception as e:   # PDF hỏng / không đọc được: báo cho tiến trình gọi, không in traceback dài
        print(json.dumps({"ok": False, "error": f"{e.__class__.__name__}: {e}"}))
        sys.exit(EXIT_BAD_INPUT)
    print(json.dumps({"ok": res["status"] != "failed", "status": res["status"], "form": res["form"],
                      "questions_to_review": res["summary"]["questions_to_review"],
                      "elapsed_s": res["elapsed_s"], "result": str(Path(args.out) / "result.json")}))
    sys.exit(0 if res["status"] != "failed" else EXIT_UNKNOWN_FORM)


if __name__ == "__main__":
    main()
