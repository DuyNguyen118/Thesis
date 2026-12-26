"""Kiểm thử hồi quy: quét mọi file thật có đáp án + ma trận mô phỏng, so với regress_baseline.json.

Trả mã lỗi 1 nếu bất kỳ lượt nào kém hơn baseline:
  - file thật: tổng lỗi (sót ô + ô thừa + sót dấu + báo nhầm + hàng bảng sai / thừa) tăng, hoặc nhãn giảm > LABEL_DROP
  - mô phỏng: số dấu bị sót tăng, hoặc số báo nhầm tăng
Không ghi gì vào output/.

Chạy (từ thư mục gốc repo):
    python -m scanner.tools.regress
    python -m scanner.tools.regress --update-baseline     # chỉ khi kết quả tốt hơn và đã kiểm tra bằng mắt
    python -m scanner.tools.regress --only sim -j 2
"""
import argparse
import json
import os
import sys
import time
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from ..pipeline.extract import scan_document
from ..pipeline.page_image import render_pages
from . import SAMPLES, TRUTH
from .debug_scan import to_json
from .evaluate_boxes import evaluate, summary
from .simulate import SimConfig, score, simulate

BASELINE = Path(__file__).with_name("regress_baseline.json")
LABEL_DROP = 2.0     # độ giống nhãn trung bình được phép giảm tối đa (dao động nhỏ do OCR)
SIM_FORMS = ["M02_Intern-evaluation-template", "M03_LABOUR-MARKET-FEEDBACK"]   # mẫu trắng trong data/samples
SIM_CONFIGS = [
    dict(seed=1),
    dict(seed=7, overshoot=0.3, rotate=1.5),
    dict(seed=3, mixed=True),
    dict(seed=5, overshoot=0.5, rotate=-1.0),
    dict(seed=11, overshoot=0.4, rotate=2.0, mixed=True),
    dict(seed=21, overshoot=0.5, rotate=-1.8),
    dict(seed=33, mixed=True, rotate=0.8),
    dict(seed=44, overshoot=0.3, mixed=True),
    dict(seed=55, overshoot=0.2, rotate=1.0, mixed=True),
]
KEEP = {"real": ("err", "label", "missed", "extra", "fn", "fp", "rows_ok", "rows"), "sim": ("ok", "total", "missed", "fp")}


def jobs(only):
    out = []
    if only in (None, "sim"):
        for f in SIM_FORMS:
            for cfg in SIM_CONFIGS:
                args = " ".join("--mixed" if k == "mixed" else f"--{k} {v}" for k, v in cfg.items())
                out.append({"key": f"sim {f[:3]} {args}", "pdf": SAMPLES / f"{f}.pdf", "cfg": cfg})
    if only in (None, "real"):
        out += [{"key": f"real {t.stem}", "pdf": SAMPLES / f"{t.stem}.pdf", "truth": t}
                for t in sorted(TRUTH.glob("*.json")) if (SAMPLES / f"{t.stem}.pdf").exists()]
    return out


def _init_worker():
    os.environ["OMP_THREAD_LIMIT"] = "1"   # Tesseract đơn luồng: chạy song song nhiều tiến trình không giành CPU


def run(job):
    try:
        if "cfg" in job:
            _, pages, drawn = simulate(job["pdf"], SimConfig(**job["cfg"]))
            return score(pages, drawn)
        _, pages, _, _ = scan_document(list(render_pages(str(job["pdf"]))))
        scan = json.loads(json.dumps(to_json(pages), default=str))   # đúng dạng *_scan.json mà evaluate đọc
        r = evaluate(scan, json.loads(job["truth"].read_text(encoding="utf-8")))
        r["err"] = r["missed"] + r["extra"] + r["fn"] + r["fp"] + (r["rows"] - r["rows_ok"]) + r["rows_extra"]
        return r
    except Exception as e:
        return {"crash": f"{e.__class__.__name__}: {e}"}


def worse(key, r, b):
    """Lý do kém hơn baseline (rỗng nếu không kém)."""
    if "crash" in r:
        return [f"lỗi chạy: {r['crash']}"]
    if b is None:
        return []
    if key.startswith("real"):
        why = [f"tổng lỗi {b['err']} -> {r['err']}"] if r["err"] > b["err"] else []
        if r["label"] is not None and b.get("label") is not None and r["label"] < b["label"] - LABEL_DROP:
            why.append(f"nhãn {b['label']} -> {r['label']}")
        return why
    return ([f"sót dấu {b['missed']} -> {r['missed']}"] if r["missed"] > b["missed"] else []) + \
           ([f"báo nhầm {b['fp']} -> {r['fp']}"] if r["fp"] > b["fp"] else [])


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--update-baseline", action="store_true", help="ghi kết quả lần này làm baseline mới")
    ap.add_argument("--only", choices=["real", "sim"])
    ap.add_argument("-j", "--jobs", type=int, default=max(1, (os.cpu_count() or 2) // 2))
    args = ap.parse_args()

    base = json.loads(BASELINE.read_text(encoding="utf-8")) if BASELINE.exists() else {}
    todo = jobs(args.only)
    t0 = time.time()
    print(f"Chạy {len(todo)} lượt, {args.jobs} song song")
    with ProcessPoolExecutor(args.jobs, initializer=_init_worker) as ex:
        results = list(ex.map(run, todo))

    failed = []
    sim_ok = sim_total = sim_fp = 0
    for job, r in zip(todo, results):
        key = job["key"]
        why = worse(key, r, base.get(key))
        mark = "KÉM HƠN" if why else ("MỚI" if key not in base else "ok")
        if "crash" in r:
            line = key
        elif key.startswith("real"):
            line = summary(key, r)
        else:
            line = f"{key}: đúng {r['ok']}/{r['total']}, báo nhầm {r['fp']}"
            sim_ok, sim_total, sim_fp = sim_ok + r["ok"], sim_total + r["total"], sim_fp + r["fp"]
        print(f"[{mark:7}] {line}" + (f"  <- {'; '.join(why)}" if why else ""))
        if why:
            failed.append(key)
            for e in r.get("errors", [])[:10]:
                print("            ", e)
    if sim_total:
        print(f"\nMô phỏng tổng: đúng {sim_ok}/{sim_total}, báo nhầm {sim_fp}")
    print(f"Thời gian: {time.time() - t0:.0f} giây")

    if args.update_baseline:
        if failed:
            print(f"\nKHÔNG cập nhật baseline: {len(failed)} lượt kém hơn.")
        else:
            for job, r in zip(todo, results):
                base[job["key"]] = {k: r[k] for k in KEEP[job["key"].split()[0]]}
            BASELINE.write_text(json.dumps(base, ensure_ascii=False, indent=2), encoding="utf-8")
            print(f"\nĐã cập nhật {BASELINE.name}")
    elif not base:
        print("\nChưa có baseline: chạy lại với --update-baseline để lưu mức hiện tại.")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
