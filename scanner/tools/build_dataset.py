"""Sinh bộ ảnh cắt có nhãn để train CNN (task.md 2B.1-2B.2): mô phỏng nhiều seed + mọi file thật có đáp án.

Quét với CNN TẮT để cột rule_marked là kết quả của luật thuần (baseline để so với CNN).
Cấu hình mô phỏng của mỗi seed (overshoot, xoay, ô lẫn cỡ, mực nhạt) rút ngẫu nhiên từ chính seed -> chạy lại ra
y hệt. Seed bắt đầu từ 100 để không trùng ma trận của regress.py.

Mỗi tài liệu một thư mục (để chia train / test theo FILE):
    data/crops/<doc>/<nhãn>/<doc>_p<trang>_<kiểu><i>.png     ảnh xám 64 x 64 (cắt như pipeline/tick_cnn.py)
    data/crops/<doc>/labels.csv                             một dòng / ảnh, kèm kết quả của luật
<doc> = "<mẫu>_sim<seed>" hoặc tên file thật. Nhãn: marked, empty, not_box (máy tìm ra nhưng đáp án không có ô).

Chạy (từ thư mục gốc repo):
    python -m scanner.tools.build_dataset                       # 40 seed x 2 mẫu + file thật, ~10-15 phút
    python -m scanner.tools.build_dataset --n 5 --only sim      # chạy thử nhanh
    python -m scanner.tools.build_dataset --only real           # chỉ cắt lại file thật (sau khi sửa đáp án)
"""
import argparse
import csv
import json
import os
import random
import shutil
import time
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import cv2

from ..pipeline.extract import scan_document
from ..pipeline.page_image import render_pages
from ..pipeline.tick_cnn import crop_box, crop_cell
from . import CROPS, SAMPLES, TRUTH
from .evaluate_boxes import iou, match_boxes
from .regress import SIM_FORMS
from .simulate import STYLES, SimConfig, near, simulate

FIELDS = ["file", "doc", "source", "page", "kind", "x", "y", "w", "h", "label",
          "detected", "rule_marked", "fill", "halo", "match"]
MISSED = {"detected": 0, "rule_marked": 0, "fill": "", "halo": "", "match": ""}   # ô đáp án mà máy không tìm ra


# ---------------------------------------------------------------- gán nhãn

def _rule(b):
    """Kết quả của luật cho ô máy tìm ra."""
    return {"detected": 1, "rule_marked": int(bool(b["marked"])), "fill": round(b["fill"], 4),
            "halo": round(b["halo"], 4), "match": b.get("match", "")}


def _cells(page, marked_of):
    """Mẫu cho ô bảng. `marked_of(t, row)` -> danh sách cột có dấu theo đáp án, hoặc None nếu không biết."""
    out = []
    for t in page["tables"]:
        for r in t["rows"]:
            cols = marked_of(t, r["row"])
            if cols is None:
                continue
            for c, cell in enumerate(r["cells"]):
                x0, y0, x1, y1 = cell
                out.append({"kind": "cell", "x": x0, "y": y0, "w": x1 - x0, "h": y1 - y0, "cell": cell,
                            "label": "marked" if c in cols else "empty",
                            "detected": 1, "rule_marked": int(c in r["marked_cols"]),
                            "fill": r["inks"][c], "halo": "", "match": ""})
    return out


def label_real(pages, truth):
    """Ghép kết quả quét với đáp án data/truth/<stem>.json -> danh sách mẫu."""
    tpages = {p["page"]: p for p in truth["pages"]}
    samples = []
    for pno, page in enumerate(pages, 1):
        tp = tpages.get(pno, {"boxes": [], "tables": []})
        pairs = {j: i for i, j in match_boxes(page["boxes"], tp["boxes"])}
        for j, tb in enumerate(tp["boxes"]):   # ô đáp án: cắt theo tọa độ đáp án, kể cả khi máy không tìm ra
            i = pairs.get(j)
            samples.append({"page": pno, "kind": "box", "x": tb["x"], "y": tb["y"], "w": tb["w"], "h": tb["h"],
                            "label": "marked" if tb["marked"] else "empty",
                            **(_rule(page["boxes"][i]) if i is not None else MISSED)})
        samples += [{"page": pno, "kind": "box", "x": b["x"], "y": b["y"], "w": b["w"], "h": b["h"],
                     "label": "not_box", **_rule(b)} for i, b in enumerate(page["boxes"]) if i not in pairs.values()]

        def marked_of(t, row):
            bbox = [int(v) for v in t["bbox"]]
            tt = max(tp["tables"], key=lambda x: iou(bbox, x["bbox"]), default=None)
            if tt is None or iou(bbox, tt["bbox"]) < 0.5:
                return None
            tr = next((x for x in tt["rows"] if x["row"] == row), None)
            return tr["marked_cols"] if tr else None
        samples += [{"page": pno, **s} for s in _cells(page, marked_of)]
    return samples


def label_sim(pages, drawn):
    """Nhãn từ danh sách dấu đã vẽ của simulate (trang, "box", (x, y, w, h)) / (trang, "cell", (bảng, hàng, cột))."""
    samples = []
    for pno, page in enumerate(pages, 1):
        boxes = [k for p, kind, k in drawn if p == pno and kind == "box"]
        hit = set()
        for b in page["boxes"]:
            k = next((k for k in boxes if near(b, k)), None)
            if k is not None:
                hit.add(k)
            samples.append({"page": pno, "kind": "box", "x": b["x"], "y": b["y"], "w": b["w"], "h": b["h"],
                            "label": "marked" if k is not None else "empty", **_rule(b)})
        # dấu đã vẽ mà máy không tìm ra ô -> vẫn là mẫu "có dấu" khó, cắt theo tọa độ lúc vẽ
        samples += [{"page": pno, "kind": "box", "x": k[0], "y": k[1], "w": k[2], "h": k[3], "label": "marked",
                     **MISSED} for k in boxes if k not in hit]
        cells = {k for p, kind, k in drawn if p == pno and kind == "cell"}
        samples += [{"page": pno, **s} for s in _cells(
            page, lambda t, row: [c for (ti, r, c) in cells if ti == t["index"] and r == row])]
    return samples


def export(images, samples, out_dir, doc, source):
    """Ghi ảnh cắt + labels.csv của một tài liệu. Trả về dòng tóm tắt."""
    d = Path(out_dir) / doc
    shutil.rmtree(d, ignore_errors=True)   # chạy lại cùng tài liệu: xóa ảnh cũ để không lẫn với labels.csv mới
    d.mkdir(parents=True)
    grays = [cv2.cvtColor(im, cv2.COLOR_BGR2GRAY) for im in images]
    rows, count = [], Counter()
    for i, s in enumerate(samples):
        g = grays[s["page"] - 1]
        img = crop_cell(g, s.pop("cell")) if s["kind"] == "cell" else crop_box(g, s["x"], s["y"], s["w"], s["h"])
        name = f"{s['label']}/{doc}_p{s['page']}_{s['kind']}{i}.png"
        (d / s["label"]).mkdir(exist_ok=True)
        cv2.imwrite(str(d / name), img)
        rows.append({"file": name, "doc": doc, "source": source, **s})
        count[s["label"]] += 1
    with open(d / "labels.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=FIELDS)
        w.writeheader()
        w.writerows(rows)
    return ", ".join(f"{k} {v}" for k, v in sorted(count.items()))


# ---------------------------------------------------------------- chạy hàng loạt

def sim_config(seed):
    r = random.Random(seed)
    return SimConfig(seed=seed, styles=",".join(STYLES), overshoot=r.choice([0.0, 0.2, 0.4, 0.6]),
                     rotate=round(r.uniform(-2.0, 2.0), 2), light=r.choice([0.0, 0.0, 0.3]), mixed=r.random() < 0.5)


def jobs(only, n, seed0):
    out = []
    if only in (None, "sim"):
        out += [{"doc": f"{f}_sim{s}", "pdf": SAMPLES / f"{f}.pdf", "seed": s}
                for f in SIM_FORMS for s in range(seed0, seed0 + n)]
    if only in (None, "real"):
        out += [{"doc": t.stem, "pdf": SAMPLES / f"{t.stem}.pdf", "truth": t}
                for t in sorted(TRUTH.glob("*.json")) if (SAMPLES / f"{t.stem}.pdf").exists()]
    return out


def _init_worker():
    os.environ["OMP_THREAD_LIMIT"] = "1"


def run(job, crops):
    try:
        if "seed" in job:
            images, pages, drawn = simulate(job["pdf"], sim_config(job["seed"]), use_cnn=False)
            samples, source, note = label_sim(pages, drawn), "sim", ""
        else:
            truth = json.loads(job["truth"].read_text(encoding="utf-8"))
            images, pages, _, _ = scan_document(list(render_pages(str(job["pdf"]))), use_cnn=False)
            samples, source = label_real(pages, truth), "real"
            note = "" if truth.get("verified") else "  [CẢNH BÁO: đáp án chưa verified, nhãn có thể sai]"
        return export(images, samples, crops, job["doc"], source) + note
    except Exception as e:
        return f"LỖI: {e.__class__.__name__}: {e}"


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--crops", default=str(CROPS))
    ap.add_argument("--n", type=int, default=40, help="số seed mô phỏng cho mỗi mẫu")
    ap.add_argument("--seed0", type=int, default=100)
    ap.add_argument("--only", choices=["real", "sim"])
    ap.add_argument("-j", "--jobs", type=int, default=max(1, (os.cpu_count() or 2) // 2))
    args = ap.parse_args()

    todo = jobs(args.only, args.n, args.seed0)
    t0 = time.time()
    print(f"Chạy {len(todo)} lượt, {args.jobs} song song -> {args.crops}")
    with ProcessPoolExecutor(args.jobs, initializer=_init_worker) as ex:
        for job, msg in zip(todo, ex.map(run, todo, [args.crops] * len(todo))):
            print(f"  {job['doc']}: {msg}")

    total = Counter()
    for f in Path(args.crops).glob("*/labels.csv"):
        with open(f, encoding="utf-8") as fh:
            total.update((r["source"], r["kind"], r["label"]) for r in csv.DictReader(fh))
    print("\nTổng trong", args.crops)
    for k, v in sorted(total.items()):
        print(f"  {k[0]:4} {k[1]:4} {k[2]:8} {v}")
    print(f"Thời gian: {time.time() - t0:.0f} giây")


if __name__ == "__main__":
    main()
