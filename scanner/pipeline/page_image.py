"""Ảnh trang: render PDF, nhị phân hóa, đường kẻ dài, xoay thẳng, chất lượng scan."""
import cv2
import numpy as np
import pymupdf

DPI = 300
MM = DPI / 25.4          # ~11.81 px / mm
DESKEW_MIN = 0.45        # chỉ xoay khi lệch >= 0.45 độ: xoay góc nhỏ làm nhòe viền 1 px của ô, đứt contour
SOFT_SHARPNESS = 200     # phương sai Laplacian dưới mức này là trang mờ (Data9.1 trang 7: 122; trang rõ 280-1300)
SOFT_INK = 40            # mực in có độ xám trung vị trên mức này là trang nhạt (Data9.1 trang 4: 98; trang đậm 7-35)


def render_pages(pdf_path, dpi=DPI):
    for page in pymupdf.open(pdf_path):
        pix = page.get_pixmap(dpi=dpi)
        img = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width, pix.n)
        code = {4: cv2.COLOR_RGBA2BGR, 3: cv2.COLOR_RGB2BGR}.get(pix.n, cv2.COLOR_GRAY2BGR)
        yield cv2.cvtColor(img, code)


def binarize(img):
    """Otsu + đảo màu: nét mực thành trắng (255) để dùng morphology."""
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    _, bw = cv2.threshold(gray, 0, 255, cv2.THRESH_BINARY_INV + cv2.THRESH_OTSU)
    return bw


def find_table_lines(bw, dpi=DPI):
    """Đường kẻ ngang / dọc dài >= 8 mm (CLOSE trước để nối nét đứt trên scan)."""
    min_len = int(dpi / 25.4 * 8)
    bw_h = cv2.morphologyEx(bw, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_RECT, (5, 1)))
    bw_v = cv2.morphologyEx(bw, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_RECT, (1, 5)))
    horiz = cv2.morphologyEx(bw_h, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (min_len, 1)))
    vert = cv2.morphologyEx(bw_v, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (1, min_len)))
    return horiz, vert


def group_positions(mask, axis):
    """Gom các đường liền kề thành 1 vị trí (điểm giữa)."""
    proj = mask.sum(axis=axis) > 0
    pos, start = [], None
    for i, v in enumerate(proj):
        if v and start is None:
            start = i
        elif not v and start is not None:
            pos.append((start + i - 1) // 2)
            start = None
    if start is not None:
        pos.append((start + len(proj) - 1) // 2)
    return pos


def remove_lines(img, bw):
    """Xóa đường kẻ bảng / gạch chân (đường kẻ làm OCR đọc chữ trong bảng rất tệ)."""
    horiz, vert = find_table_lines(bw)
    clean = img.copy()
    clean[cv2.dilate(cv2.bitwise_or(horiz, vert), np.ones((3, 3), np.uint8)) > 0] = (255, 255, 255)
    return clean


def rotate(img, deg):
    h, w = img.shape[:2]
    m = cv2.getRotationMatrix2D((w / 2, h / 2), deg, 1.0)
    return cv2.warpAffine(img, m, (w, h), flags=cv2.INTER_CUBIC, borderValue=(255, 255, 255))


def deskew(img):
    """Xoay thẳng theo trung vị góc các đoạn thẳng dài gần nằm ngang (đường kẻ, dòng chữ). Trả về (ảnh, góc)."""
    bw = binarize(img)
    small = cv2.resize(bw, None, fx=0.5, fy=0.5, interpolation=cv2.INTER_AREA)
    lines = cv2.HoughLinesP(small, 1, np.pi / 720, threshold=100, minLineLength=int(bw.shape[1] * 0.5 * 0.2),
                            maxLineGap=10)
    angs = [] if lines is None else [a for x1, y1, x2, y2 in np.asarray(lines).reshape(-1, 4)
                                     if abs(a := np.degrees(np.arctan2(y2 - y1, x2 - x1))) < 10]
    ang = float(np.median(angs)) if len(angs) >= 3 else 0.0
    if abs(ang) < DESKEW_MIN:
        return img, 0.0
    return rotate(img, ang), ang


def page_quality(img, bw):
    """Độ nét + độ đậm mực. `soft` = scan mờ hoặc mực nhạt: ô in mảnh chỉ khớp mẫu 0.55-0.60 nên dùng ngưỡng
    checkbox_reader.TM_LOW, và trang bị gắn cờ cần xem lại (máy dễ sót ô / dấu)."""
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    ink = gray[bw > 0]
    sharp = float(cv2.Laplacian(gray, cv2.CV_64F).var())
    ink_gray = float(np.median(ink)) if ink.size else 0.0
    return {"sharpness": round(sharp, 1), "ink_gray": round(ink_gray, 1),
            "soft": sharp < SOFT_SHARPNESS or ink_gray > SOFT_INK}
