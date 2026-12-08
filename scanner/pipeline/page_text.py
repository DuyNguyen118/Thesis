"""OCR bằng Tesseract và lấy chữ theo vị trí: nhãn bên phải ô, chữ trong ô bảng."""
import functools

import cv2
import pytesseract

from .page_image import remove_lines

OCR_CONFIG = "--psm 6"


@functools.cache
def ocr_lang():
    """Dùng thêm tiếng Việt nếu Tesseract có gói 'vie' (đọc đúng dấu trong tên người). Hỏi Tesseract một lần."""
    try:
        return "eng+vie" if "vie" in pytesseract.get_languages() else "eng"
    except Exception:
        return "eng"


def ocr(img, bw=None):
    """OCR cả trang (xóa đường kẻ trước nếu có `bw`). Trả về (văn bản, danh sách từ {text, x, y, w, h}).

    Gọi Tesseract một lần (image_to_data); văn bản dựng lại theo khối / đoạn / dòng của chính lần đọc đó.
    """
    if bw is not None:
        img = remove_lines(img, bw)
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    d = pytesseract.image_to_data(gray, lang=ocr_lang(), config=OCR_CONFIG, output_type=pytesseract.Output.DICT)
    words = [{"text": t.strip(), "x": d["left"][i], "y": d["top"][i], "w": d["width"][i], "h": d["height"][i]}
             for i, t in enumerate(d["text"]) if t.strip() and float(d["conf"][i]) >= 0]
    text, prev = [], None
    for i, t in enumerate(d["text"]):
        if t.strip():
            key = (d["block_num"][i], d["par_num"][i], d["line_num"][i])
            if prev:   # cùng dòng: dấu cách; dòng mới: xuống dòng; đoạn mới: dòng trống
                text.append(" " if key == prev else "\n" if key[:2] == prev[:2] else "\n\n")
            text.append(t.strip())
            prev = key
    return "".join(text), words


def text_right_of(box, words):
    """Chữ cùng dòng, bên phải ô (nhãn của lựa chọn)."""
    cy = box["y"] + box["h"] / 2
    right = box["x"] + box["w"]
    sel = sorted((w for w in words if abs(w["y"] + w["h"] / 2 - cy) < 0.8 * box["h"]
                  and w["x"] + w["w"] / 2 > right + 0.5 * box["w"] and w["x"] + w["w"] > right),
                 key=lambda w: w["x"])
    out, last = [], None
    for w in sel:
        if last is not None and w["x"] - last > 3 * box["h"]:
            break
        txt = w["text"]
        if w["x"] < right - 4:
            # OCR gộp ô + dấu tick vào từ đầu nhãn ("WVery", "WAll"): bỏ các ký tự đè lên ô, nhưng chỉ cắt
            # tới chữ in hoa gần nhất (nhãn luôn bắt đầu bằng chữ hoa) để không cắt nhầm "Very" -> "ery"
            n = max(1, int(round(len(txt) * (right - w["x"]) / w["w"])))
            ups = [i for i in range(min(n, len(txt) - 1) + 1) if txt[i].isupper()]
            if ups:
                txt = txt[ups[-1]:]
        if txt:
            out.append(txt)
        last = w["x"] + w["w"]
    return " ".join(out)


def text_in(words, x0, y0, x1, y1):
    """Chữ có tâm nằm trong khung, gom thành dòng theo tâm dọc rồi đọc trái sang phải."""
    sel = sorted((w for w in words if x0 <= w["x"] + w["w"] / 2 <= x1 and y0 <= w["y"] + w["h"] / 2 <= y1),
                 key=lambda w: w["y"] + w["h"] / 2)
    lines, cur, cur_cy = [], [], None
    for w in sel:
        cy = w["y"] + w["h"] / 2
        if cur and cy - cur_cy > 0.6 * w["h"]:
            lines.append(cur)
            cur = []
        cur.append(w)
        cur_cy = cy if len(cur) == 1 else cur_cy
    if cur:
        lines.append(cur)
    return " ".join(w["text"] for ln in lines for w in sorted(ln, key=lambda w: w["x"]))
