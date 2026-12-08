"""Bộ quét chạy thật: api/ gọi `python -m scanner.pipeline.extract`. Không import gì từ scanner/tools/.

    extract.py         điểm vào: PDF -> result.json (+ ảnh trang, ảnh con dấu / chữ ký)
    page_image.py      render PDF, nhị phân hóa, xoay thẳng, đường kẻ, chất lượng trang
    page_text.py       OCR + lấy chữ theo vị trí (nhãn cạnh ô, chữ trong ô bảng)
    checkbox_reader.py tìm ô vuông + quyết định ô có dấu
    table_reader.py    tìm bảng điểm + cột có dấu
    tick_cnn.py        CNN nhỏ cứu dấu nhạt mà luật bỏ sót (+ cách cắt ảnh ô, dùng chung với train)
    answer_mapping.py  ghép ô / hàng bảng vào câu hỏi của forms/*.json, gắn cờ cần xem lại
    seal_signature.py  cắt ảnh con dấu công ty và chữ ký người đánh giá
"""
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]   # thư mục gốc repo
FORMS = ROOT / "forms"
MODELS = ROOT / "models"
