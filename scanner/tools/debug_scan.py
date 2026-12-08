"""Quét một PDF, in dữ liệu thô (ô + nhãn OCR + có dấu, hàng bảng) và ghi ảnh kiểm tra. Chưa ghép câu hỏi.

Ghi vào --out (mặc định output/):
    <stem>_p<n>_scan.png   ô đỏ = có dấu, xanh = trống, cam "?" = cần xem lại, băng cam = trang cần xem lại
    <stem>_scan.json       ô, bảng, chất lượng từng trang (evaluate_*, make_truth đọc file này)

Chạy (từ thư mục gốc repo):
    python -m scanner.tools.debug_scan data/samples/Data1.1.pdf
    python -m scanner.tools.debug_scan data/samples/M02_Intern-evaluation-template.pdf --simulate --seed 7 --overshoot 0.3
"""
import argparse
import json
from pathlib import Path

import cv2

from ..pipeline.extract import N_SCORE, scan_document
from ..pipeline.page_image import render_pages
from . import OUTPUT
from .simulate import SimConfig, score, simulate

ORANGE, RED, GREEN = (0, 140, 255), (0, 0, 255), (0, 160, 0)


def to_json(pages):
    """Nội dung <stem>_scan.json: bỏ danh sách từ OCR và tọa độ ô bảng (cells) cho gọn."""
    return [{"text": p["text"], "needs_review": p["needs_review"], "quality": p["quality"], "boxes": p["boxes"],
             "tables": [{**t, "rows": [{k: v for k, v in r.items() if k != "cells"} for r in t["rows"]]}
                        for t in p["tables"]]}
            for p in pages]


def _fill_rect(vis, p0, p1, color, alpha):
    ov = vis.copy()
    cv2.rectangle(ov, p0, p1, color, -1)
    return cv2.addWeighted(ov, alpha, vis, 1 - alpha, 0)


def annotate(img, page):
    vis = img.copy()
    for b in page["boxes"]:
        pad = 5 if b.get("unsure") else 4
        p0, p1 = (b["x"] - pad, b["y"] - pad), (b["x"] + b["w"] + pad, b["y"] + b["h"] + pad)
        color = ORANGE if b.get("unsure") else RED if b["marked"] else GREEN
        if color != GREEN:
            vis = _fill_rect(vis, p0, p1, color, 0.35 if color == ORANGE else 0.3)
        cv2.rectangle(vis, p0, p1, color, 3)
        if b.get("unsure"):
            cv2.putText(vis, "?", (b["x"] + 2, b["y"] - 4), cv2.FONT_HERSHEY_SIMPLEX, 0.7, ORANGE, 2)
    for t in page["tables"]:
        for r in t["rows"]:
            for i in r["marked_cols"]:
                x0, y0, x1, y1 = r["cells"][i]
                vis = _fill_rect(vis, (x0, y0), (x1, y1), RED, 0.25)
    if page["needs_review"]:
        q = page["quality"]
        cv2.rectangle(vis, (0, 0), (vis.shape[1], 90), ORANGE, -1)
        cv2.putText(vis, f"NEEDS REVIEW - blurry/faint scan (sharpness {q['sharpness']:.0f}, ink {q['ink_gray']:.0f})",
                    (30, 62), cv2.FONT_HERSHEY_SIMPLEX, 1.6, (255, 255, 255), 4)
    return vis


def print_page(pno, page):
    print(f"\n=================== TRANG {pno} ===================")
    if page["needs_review"]:
        q = page["quality"]
        print(f"[CẦN XEM LẠI] scan mờ/nhạt (độ nét {q['sharpness']:.0f}, mực {q['ink_gray']:.0f}): dễ sót ô/dấu")
    print("[TEXT]")
    print(page["text"].strip() or "(không có chữ)")
    print(f"\n[CHECKBOX] {len(page['boxes'])} ô, {sum(b['marked'] for b in page['boxes'])} ô có dấu")
    for b in page["boxes"]:
        mark = "[?]" if b.get("unsure") else ("[X]" if b["marked"] else "[ ]")
        why = f" [CẦN XEM LẠI: {b['review_reason']}]" if b.get("unsure") else ""
        print(f"  {mark} (x={b['x']}, y={b['y']}) {b['text']}{why}")
    for t in page["tables"]:
        print(f"\n[TABLE {t['index']}] cột điểm: {t['header']}")
        for r in t["rows"]:
            chosen = ", ".join(t["header"][i] or str(i + 1) for i in r["marked_cols"]) or "(không có)"
            print(f"  hàng {r['row']}: {r['label'][:60]!r} -> đánh dấu: {chosen}")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("pdf")
    ap.add_argument("--out", default=str(OUTPUT), help="thư mục ghi ảnh *_scan.png và *_scan.json")
    ap.add_argument("--score-cols", type=int, default=N_SCORE)
    ap.add_argument("--no-cnn", action="store_true", help="chỉ dùng luật")
    ap.add_argument("--simulate", action="store_true", help="vẽ dấu giả lên mẫu trắng rồi chấm (xem simulate.py)")
    ap.add_argument("--seed", type=int, default=1)
    ap.add_argument("--overshoot", type=float, default=0.0)
    ap.add_argument("--mixed", action="store_true")
    ap.add_argument("--rotate", type=float, default=0.0)
    ap.add_argument("--styles", default="cross,tick,circle", help="trong cross,tick,circle,fill,dash")
    ap.add_argument("--light", type=float, default=0.0)
    args = ap.parse_args()

    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    stem = Path(args.pdf).stem
    if args.simulate:
        cfg = SimConfig(args.seed, args.overshoot, args.mixed, args.rotate, args.styles, args.light)
        images, pages, drawn = simulate(args.pdf, cfg, use_cnn=not args.no_cnn, n_score=args.score_cols)
    else:
        images, pages, skews, tpls = scan_document(list(render_pages(args.pdf)), args.score_cols, not args.no_cnn)
        if any(skews):
            print("Góc nghiêng đã chỉnh (độ):", [round(a, 2) for a in skews])
        print("Mẫu ô vuông học được:", ", ".join(f"{t['w']}x{t['h']} px ({t['n']} ô)" for t in tpls) or "(không có)")
    for pno, (img, page) in enumerate(zip(images, pages), 1):
        print_page(pno, page)
        cv2.imwrite(str(out / f"{stem}_p{pno}_scan.png"), annotate(img, page))
    if args.simulate:
        s = score(pages, drawn)
        print("\n".join(f"  {e}" for e in s["errors"]))
        print(f"\nMô phỏng: nhận đúng {s['ok']}/{s['total']} dấu đã vẽ, báo nhầm {s['fp']} ô trống")
    with open(out / f"{stem}_scan.json", "w", encoding="utf-8") as f:
        json.dump(to_json(pages), f, ensure_ascii=False, indent=2, default=str)


if __name__ == "__main__":
    main()
