"""CNN nhỏ phân loại ảnh cắt quanh ô: có dấu / trống. Chỉ CỨU dấu mà luật bỏ sót, không thay luật.

Đo chéo 2 fold theo sinh viên trên 742 ô thật (2026-11-15): luật sót 6 báo nhầm 9; luật + CNN >= 0.90 sót 1,
báo nhầm vẫn 9; thay hẳn bằng CNN thì báo nhầm 23. Chỉ dùng trên trang học được mẫu ô: trang không có ô (M03)
thì "ô" tìm ra là nét chữ ký, CNN dễ tin là có dấu.

Mô hình train bằng scanner/tools/train_cnn.py, nạp từ models/marker_cnn.pt. File này cũng giữ cách cắt ảnh ô:
lúc train và lúc chạy phải cắt giống hệt nhau.
"""
import functools

import cv2
import numpy as np
import torch
from torch import nn

from . import MODELS

MODEL_PATH = MODELS / "marker_cnn.pt"
CNN_RESCUE = 0.90    # xác suất có dấu từ mức này -> cứu ô luật cho là trống
CROP_SIZE = 64
BOX_SCALE = 2.4      # cạnh ảnh cắt = 2.4 * cạnh lớn của ô -> thấy được dấu tràn / khoanh ngoài ô
CELL_MARGIN = 4      # cắt ô bảng rộng thêm bấy nhiêu px mỗi phía


def _block(cin, cout):
    return nn.Sequential(nn.Conv2d(cin, cout, 3, padding=1), nn.BatchNorm2d(cout), nn.ReLU(), nn.MaxPool2d(2))


class MarkerCNN(nn.Module):
    """4 khối conv (ảnh 64 -> 32 -> 16 -> 8 -> 4 px), pool toàn cục, 1 lớp FC. ~80k tham số."""

    def __init__(self):
        super().__init__()
        self.features = nn.Sequential(_block(1, 16), _block(16, 32), _block(32, 64), _block(64, 96))
        self.head = nn.Sequential(nn.AdaptiveAvgPool2d(1), nn.Flatten(), nn.Dropout(0.3), nn.Linear(96, 2))

    def forward(self, x):
        return self.head(self.features(x))


def _square(gray, x0, y0, x1, y1, cut_right_at=None):
    """Cắt vùng (x0, y0)-(x1, y1), đệm trắng thành hình vuông (cả phần ra ngoài trang), resize CROP_SIZE."""
    side = max(x1 - x0, y1 - y0)
    sx, sy = (x0 + x1) // 2 - side // 2, (y0 + y1) // 2 - side // 2
    pad = cv2.copyMakeBorder(gray, side, side, side, side, cv2.BORDER_CONSTANT, value=255)
    roi = pad[sy + side:sy + 2 * side, sx + side:sx + 2 * side].copy()
    if cut_right_at is not None and 0 <= cut_right_at - sx < side:
        roi[:, cut_right_at - sx:] = 255
    return cv2.resize(roi, (CROP_SIZE, CROP_SIZE), interpolation=cv2.INTER_AREA)


def crop_box(gray, x, y, w, h):
    """Ảnh vuông quanh ô. Xóa trắng từ sau mép phải ô (x + w + max(4, 0.15 w)): chữ hoa đầu nhãn ("A", "S")
    lọt vào ảnh làm CNN báo nhầm."""
    s = int(round(BOX_SCALE * max(w, h)))
    cx, cy = x + w // 2, y + h // 2
    return _square(gray, cx - s // 2, cy - s // 2, cx + s // 2, cy + s // 2, cut_right_at=x + w + max(4, int(0.15 * w)))


def crop_cell(gray, cell):
    x0, y0, x1, y1 = cell
    return _square(gray, x0 - CELL_MARGIN, y0 - CELL_MARGIN, x1 + CELL_MARGIN, y1 + CELL_MARGIN)


@functools.cache
def load_marker():
    """Nạp mô hình một lần. None nếu thiếu models/marker_cnn.pt (khi đó chỉ chạy luật, extract gắn cờ lỗi)."""
    try:
        model = MarkerCNN()
        model.load_state_dict(torch.load(MODEL_PATH, map_location="cpu"))
        return model.eval()
    except Exception as e:   # thiếu file / file hỏng
        print(f"Không dùng CNN ({e.__class__.__name__}, {MODEL_PATH.name}): chỉ dùng luật")
        return None


@torch.no_grad()
def cnn_rescue(gray, boxes, model):
    """Ô luật cho là trống mà CNN chắc chắn có dấu (>= CNN_RESCUE) -> có dấu; ghi cnn_p / cnn_rescued để truy vết."""
    todo = [b for b in boxes if not b["marked"]]
    if not todo:
        return
    x = np.stack([1.0 - crop_box(gray, b["x"], b["y"], b["w"], b["h"]).astype(np.float32) / 255.0 for b in todo])
    probs = torch.softmax(model(torch.from_numpy(x)[:, None]), 1)[:, 1].tolist()
    for b, p in zip(todo, probs):
        b["cnn_p"] = round(p, 3)
        if p >= CNN_RESCUE:
            b["marked"] = b["cnn_rescued"] = True
