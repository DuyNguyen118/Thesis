"""Công cụ đo / gán nhãn / train cho đồ án. Web không dùng; chỉ import pipeline/, pipeline/ không import ngược lại.
Chạy từ thư mục gốc repo: python -m scanner.tools.<tên>

    debug_scan.py        quét 1 PDF, in kết quả thô, ghi ảnh output/*_scan.png + *_scan.json để xem bằng mắt
    simulate.py          vẽ dấu giả lên mẫu trắng rồi chấm máy đọc lại
    evaluate_boxes.py    chấm mức ô / dấu / hàng bảng so với data/truth
    evaluate_answers.py  chấm mức câu trả lời (con số chính của đồ án) + soát file đáp án
    regress.py           kiểm thử hồi quy: 28 tài liệu thật + 18 mô phỏng, so với regress_baseline.json
    make_truth.py        sinh nháp đáp án từ *_scan.json để người sửa tay
    build_dataset.py     cắt ảnh ô có nhãn (mô phỏng + thật) để train CNN
    train_cnn.py         train CNN -> models/marker_cnn.pt
"""
from ..pipeline import ROOT

DATA = ROOT / "data"
SAMPLES = DATA / "samples"
TRUTH = DATA / "truth"
CROPS = DATA / "crops"
OUTPUT = ROOT / "output"
