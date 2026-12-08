"""Chấm ở mức câu trả lời (pipeline/answer_mapping.py) trên toàn bộ tài liệu có đáp án, không quét lại.

So câu trả lời rút từ output/<stem>_scan.json với câu trả lời rút từ data/truth/<stem>.json (cùng hàm ghép),
theo từng câu (M02: 13 câu chọn 1 + OVERALL, 2 hàng bảng; M03: 12 hàng bảng).

Con số quan trọng cho web app: "sai mà KHÔNG bị gắn cờ" phải ~0, vì câu có cờ thì giảng viên sẽ xem lại.

Chạy (từ thư mục gốc repo):
    python -m scanner.tools.evaluate_answers              # dùng output/ (quét lại trước nếu vừa sửa nhận diện)
    python -m scanner.tools.evaluate_answers --out other  # thư mục *_scan.json khác
    python -m scanner.tools.evaluate_answers -v           # in từng câu sai
    python -m scanner.tools.evaluate_answers --audit      # chỉ soát file đáp án (mỗi câu đúng 1 dấu, đủ ô...)
"""
import argparse
import json
import re
from pathlib import Path

from ..pipeline.answer_mapping import answers_of, detect_form, load_forms, map_document
from . import OUTPUT, TRUTH


def _natural(p):
    """Sắp Data2 trước Data10."""
    return [int(t) if t.isdigit() else t for t in re.split(r"(\d+)", p.stem)]


def expected_form(stem):
    if stem.startswith("M02") or re.fullmatch(r"Data\d+\.1", stem):
        return "M02"
    if stem.startswith("M03") or re.fullmatch(r"Data\d+\.2", stem):
        return "M03"
    return None


def status_of(mapped):
    st = {}
    for q in mapped["questions"]:
        if q["type"] == "single":
            st[q["id"]] = q["status"]
        else:
            for r in q["rows"]:
                st[f"{q['id']}.{r['id']}"] = r["status"]
    return st


def audit_truth(forms):
    """Soát chính file đáp án theo logic biểu mẫu, KHÔNG so với máy (bắt lỗi đáp án mà máy cũng sai giống hệt).

    Mỗi câu chọn 1 / hàng bảng của bản đã điền phải có đúng 1 dấu (mẫu trắng: 0); M02 phải đủ 54 ô ghép được
    vào lựa chọn; không có 2 ô trùng tọa độ; ô ghép "theo vị trí" nghĩa là nhãn trong đáp án là chữ rác.
    """
    n_doc = n_issue = 0
    for tp in sorted(TRUTH.glob("*.json"), key=_natural):
        fid = expected_form(tp.stem)
        if fid is None:
            continue
        truth = json.loads(tp.read_text(encoding="utf-8"))
        blank = tp.stem.startswith("M0")
        want = 0 if blank else 1
        m = map_document(truth["pages"], forms[fid])
        known = set(truth.get("known_blank", []))   # câu/hàng đã xem ảnh, người điền bỏ trống thật
        issues = []
        if not truth.get("verified"):
            issues.append("chưa verified")
        for q in m["questions"]:
            if q["type"] == "single":
                marked = [o for o in q["options"] if o["marked"]]
                if len(marked) != want and not (not marked and q["id"] in known):
                    where = ", ".join(f"tr.{o['page']} '{o['label'][:35]}'" for o in marked) or f"tr.{q['pages']}"
                    issues.append(f"{q['id']} có {len(marked)} dấu (cần {want}): {where}")
                for o in q["options"]:
                    if not o["found"]:
                        issues.append(f"{q['id']} thiếu ô '{o['label'][:40]}'")
                    elif o["matched_by"] == "position":
                        issues.append(f"{q['id']} tr.{o['page']} nhãn rác '{o['ocr_label'][:30]}' (chuẩn: '{o['label'][:30]}')")
            else:
                for r in q["rows"]:
                    if not r["found"]:
                        issues.append(f"{q['id']} thiếu hàng '{r['label'][:40]}'")
                    elif len(r["marked_cols"]) != want and not (not r["marked_cols"] and f"{q['id']}.{r['id']}" in known):
                        issues.append(f"{q['id']} tr.{r['page']} hàng '{r['label'][:30]}' có {len(r['marked_cols'])} cột dấu (cần {want})")
        for u in m["unassigned"]:
            issues.append(f"tr.{u['page']} dấu không thuộc câu nào: '{u['ocr_label'][:40]}'")
        for pno, p in enumerate(truth["pages"], 1):
            bs = p.get("boxes", [])
            for i, a in enumerate(bs):
                for b in bs[i + 1:]:
                    if abs(a["x"] - b["x"]) < 10 and abs(a["y"] - b["y"]) < 10:
                        issues.append(f"tr.{pno} 2 ô trùng tọa độ ({a['x']}, {a['y']})")
        n_doc += 1
        n_issue += len(issues)
        print(f"{tp.stem:<32}{fid:<5}{'OK' if not issues else f'{len(issues)} điểm cần xem'}")
        for s in issues:
            print(f"    - {s}")
    print("-" * 60)
    print(f"Đã soát {n_doc} file đáp án, {n_issue} điểm cần xem bằng ảnh output/<file>_p<n>_scan.png")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(OUTPUT))
    ap.add_argument("-v", "--verbose", action="store_true")
    ap.add_argument("--audit", action="store_true", help="chỉ soát file đáp án theo logic biểu mẫu")
    args = ap.parse_args()
    forms = load_forms()
    if args.audit:
        audit_truth(forms)
        return
    out = Path(args.out)

    tot = {"items": 0, "ok": 0, "wrong": 0, "wrong_flagged": 0, "ok_flagged": 0,
           "truth_unmapped": 0, "docs": 0, "detect_ok": 0, "opt_found": 0, "opt_total": 0}
    print(f"{'Tài liệu':<32}{'Form':<6}{'Nhận':<6}{'Đúng':>7}{'Sai':>5}{'Sai có cờ':>11}{'Cờ thừa':>9}{'Ô ghép':>9}")
    for tp in sorted(TRUTH.glob("*.json"), key=_natural):
        stem = tp.stem
        sp = out / f"{stem}_scan.json"
        fid = expected_form(stem)
        if not sp.exists() or fid is None:
            continue
        truth = json.loads(tp.read_text(encoding="utf-8"))
        scan = json.loads(sp.read_text(encoding="utf-8"))
        detected, _ = detect_form([p.get("text", "") for p in scan], forms)
        form = forms[fid]
        t_map = map_document(truth["pages"], form)
        p_map = map_document(scan, form)
        t_ans, p_ans, p_st = answers_of(t_map), answers_of(p_map), status_of(p_map)

        # đáp án có ô có dấu mà không ghép được vào câu nào -> lỗi của bộ ghép (không phải của máy quét)
        tot["truth_unmapped"] += len(t_map["unassigned"])
        opts = [o for q in p_map["questions"] if q["type"] == "single" for o in q["options"]]
        found = sum(o["found"] for o in opts)

        ok = wrong = wrong_f = ok_f = 0
        for k, tv in t_ans.items():
            pv = p_ans.get(k, ())
            flagged = p_st.get(k) == "review"
            if pv == tv:
                ok += 1
                ok_f += flagged
            else:
                wrong += 1
                wrong_f += flagged
                if args.verbose or not flagged:
                    print(f"    {'(có cờ) ' if flagged else '!! KHÔNG CỜ '}{stem} {k}: đáp án {tv or '-'} / máy {pv or '-'}")
        n = ok + wrong
        tot.update({"items": tot["items"] + n, "ok": tot["ok"] + ok, "wrong": tot["wrong"] + wrong,
                    "wrong_flagged": tot["wrong_flagged"] + wrong_f, "ok_flagged": tot["ok_flagged"] + ok_f,
                    "docs": tot["docs"] + 1, "detect_ok": tot["detect_ok"] + (detected == fid),
                    "opt_found": tot["opt_found"] + found, "opt_total": tot["opt_total"] + len(opts)})
        print(f"{stem:<32}{fid:<6}{(detected or '?'):<6}{ok:>4}/{n:<3}{wrong:>4}{wrong_f:>8}/{wrong:<3}{ok_f:>7}"
              f"{(f'{found}/{len(opts)}' if opts else '-'):>10}"
              + ("" if not t_map["unassigned"] else f"   [đáp án: {len(t_map['unassigned'])} dấu không ghép được]"))

    if not tot["docs"]:
        print("Không có tài liệu nào: cần output/<stem>_scan.json cho các file trong data/truth/")
        return
    print("-" * 86)
    print(f"Tài liệu: {tot['docs']}, nhận đúng loại biểu mẫu: {tot['detect_ok']}/{tot['docs']}")
    print(f"Câu/hàng đúng: {tot['ok']}/{tot['items']} ({100 * tot['ok'] / tot['items']:.1f}%), sai {tot['wrong']}")
    print(f"Sai có cờ: {tot['wrong_flagged']}/{tot['wrong']}  |  SAI KHÔNG CỜ: {tot['wrong'] - tot['wrong_flagged']}")
    print(f"Câu đúng nhưng vẫn bị gắn cờ (giảng viên phải xem): {tot['ok_flagged']}")
    if tot["opt_total"]:
        print(f"Ô lựa chọn ghép được (M02): {tot['opt_found']}/{tot['opt_total']}")
    print(f"Dấu trong đáp án không ghép được vào câu nào (lỗi bộ ghép): {tot['truth_unmapped']}")


if __name__ == "__main__":
    main()
