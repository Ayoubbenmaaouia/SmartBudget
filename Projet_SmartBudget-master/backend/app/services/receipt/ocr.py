"""OCR step: clean the photo with OpenCV, then read it with Tesseract (French + English)."""

import io
import os
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field

import cv2
import numpy as np
import pytesseract
from PIL import Image, ImageOps, UnidentifiedImageError

# Tesseract starts one thread per CPU core by default. The 4 readings run in parallel, so that
# would be 4 x 8 threads fighting for 8 cores: 40 s instead of 3 s. One thread per process.
os.environ.setdefault("OMP_THREAD_LIMIT", "1")

MAX_SIDE = 2400  # bigger photos are slow to OCR without being more readable
RECEIPT_WIDTH = 1400  # the cropped receipt is scaled to this width: ~30 px high characters for Tesseract
# psm 6 = one uniform block of text, psm 4 = one column of variable sizes. Which one reads a receipt
# best depends on the photo, so both are tried (on the gray and on the binarized image).
PAGE_MODES = (6, 4)
MIN_RECEIPT_AREA = 0.15  # the bright region must cover at least 15 % of the photo to be the receipt


class InvalidImage(ValueError):
    pass


@dataclass
class OcrResult:
    text: str
    confidence: float  # mean word confidence, 0..100
    # Every reading (one per image/page-mode variant), most confident first. The pipeline votes
    # on them: the most confident reading is not always the right one (it once dropped a comma).
    variants: list["OcrResult"] = field(default_factory=list)
    image_width: int = 0  # of the photo as received: a small photo can't be read reliably


def load_image(data: bytes) -> np.ndarray:
    try:
        image = Image.open(io.BytesIO(data))
        image = ImageOps.exif_transpose(image)  # iPhone photos are often rotated through EXIF only
        image = image.convert("RGB")
    except (UnidentifiedImageError, OSError) as exc:
        raise InvalidImage("Image illisible.") from exc
    return cv2.cvtColor(np.array(image), cv2.COLOR_RGB2BGR)


def _order_corners(box: np.ndarray) -> np.ndarray:
    """4 points -> top-left, top-right, bottom-right, bottom-left."""
    sums, diffs = box.sum(axis=1), np.diff(box, axis=1).ravel()
    return np.float32([box[np.argmin(sums)], box[np.argmin(diffs)], box[np.argmax(sums)], box[np.argmax(diffs)]])


def crop_receipt(image: np.ndarray) -> np.ndarray:
    """Finds the receipt (the largest bright region) and returns it cut out and straightened.

    A receipt photographed on a table is tilted and surrounded by a dark, textured background
    that Tesseract tries to read as text. Returns the image unchanged if no receipt is found
    (e.g. the receipt fills the whole photo).
    """
    height, width = image.shape[:2]
    scale = min(800 / max(height, width), 1.0)  # contour detection doesn't need full resolution
    small = cv2.resize(image, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA) if scale < 1 else image
    gray = cv2.GaussianBlur(cv2.cvtColor(small, cv2.COLOR_BGR2GRAY), (5, 5), 0)
    _, mask = cv2.threshold(gray, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    # Close the gaps left by the printed text so the receipt is one solid region
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_RECT, (15, 15)))
    contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    if not contours:
        return image
    contour = max(contours, key=cv2.contourArea)
    area = cv2.contourArea(contour) / (small.shape[0] * small.shape[1])
    if not MIN_RECEIPT_AREA <= area <= 0.97:
        return image

    corners = _order_corners(cv2.boxPoints(cv2.minAreaRect(contour)) / scale)
    tl, tr, br, bl = corners
    out_w = int(max(np.linalg.norm(tr - tl), np.linalg.norm(br - bl)))
    out_h = int(max(np.linalg.norm(bl - tl), np.linalg.norm(br - tr)))
    if out_w < 50 or out_h < 50:
        return image
    target = np.float32([[0, 0], [out_w, 0], [out_w, out_h], [0, out_h]])
    return cv2.warpPerspective(image, cv2.getPerspectiveTransform(corners, target), (out_w, out_h))


def preprocess(image: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Returns (grayscale, binarized) versions of the cropped, straightened receipt."""
    height, width = image.shape[:2]
    if max(height, width) > MAX_SIDE:
        factor = MAX_SIDE / max(height, width)
        image = cv2.resize(image, None, fx=factor, fy=factor, interpolation=cv2.INTER_AREA)
    image = crop_receipt(image)
    factor = RECEIPT_WIDTH / image.shape[1]
    if abs(factor - 1) > 0.05:
        interpolation = cv2.INTER_CUBIC if factor > 1 else cv2.INTER_AREA
        image = cv2.resize(image, None, fx=factor, fy=factor, interpolation=interpolation)

    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    # Median 3x3 removes the paper grain: instant, and reads as well as non-local means (1-2 s)
    gray = cv2.medianBlur(gray, 3)
    # Adaptive threshold copes with shadows and uneven light on thermal paper
    binary = cv2.adaptiveThreshold(gray, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C, cv2.THRESH_BINARY, 31, 15)
    return gray, binary


def _read(image: np.ndarray, page_mode: int) -> OcrResult:
    data = pytesseract.image_to_data(
        image, lang="fra+eng", config=f"--oem 1 --psm {page_mode}", output_type=pytesseract.Output.DICT
    )
    lines: dict[tuple[int, int, int], list[str]] = {}
    confidences = []
    for i, word in enumerate(data["text"]):
        word = word.strip()
        conf = float(data["conf"][i])
        if not word or conf < 0:
            continue
        key = (data["block_num"][i], data["par_num"][i], data["line_num"][i])
        lines.setdefault(key, []).append(word)
        confidences.append(conf)
    text = "\n".join(" ".join(words) for _, words in sorted(lines.items()))
    return OcrResult(text=text, confidence=round(sum(confidences) / len(confidences), 1) if confidences else 0.0)


def read_receipt(data: bytes) -> OcrResult:
    """Reads the receipt 4 ways (gray/binarized x 2 page modes), in parallel.

    Tesseract runs as a separate process per call, so threads give real parallelism.
    """
    image = load_image(data)
    gray, binary = preprocess(image)
    jobs = [(image, page_mode) for page_mode in PAGE_MODES for image in (gray, binary)]
    with ThreadPoolExecutor(max_workers=len(jobs)) as pool:
        readings = list(pool.map(lambda job: _read(*job), jobs))
    readings = sorted((r for r in readings if r.text.strip()), key=lambda r: r.confidence, reverse=True)
    if not readings:
        return OcrResult(text="", confidence=0.0, image_width=image.shape[1])
    best = readings[0]
    return OcrResult(text=best.text, confidence=best.confidence, variants=readings, image_width=image.shape[1])
