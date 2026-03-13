#!/usr/bin/env python
import sys
import json
import os
import math
import warnings
import requests
import numpy as np
import cv2
import torch
import torch.nn as nn
from collections import OrderedDict

warnings.filterwarnings("ignore")

DIR_PATH = os.path.dirname(os.path.abspath(__file__))
DEVICE = 'cpu'


class Mini(nn.Module):
    class ConvBN(nn.Module):
        def __init__(self, cin, cout, kernel_size=3, stride=1, padding=None):
            super().__init__()
            padding = (kernel_size - 1) // 2 if not padding else padding
            self.conv = nn.Conv2d(cin, cout, kernel_size, stride, padding, bias=False)
            self.bn = nn.BatchNorm2d(cout, momentum=0.01)
            self.relu = nn.LeakyReLU(0.1, inplace=True)

        def forward(self, x):
            return self.relu(self.bn(self.conv(x)))

    def __init__(self, anchors, class_types, inchennel=3):
        super().__init__()
        self.oceil = len(anchors) * (5 + len(class_types))
        self.model = nn.Sequential(
            OrderedDict([
                ('ConvBN_0', self.ConvBN(inchennel, 32)),
                ('Pool_0', nn.MaxPool2d(2, 2)),
                ('ConvBN_1', self.ConvBN(32, 48)),
                ('Pool_1', nn.MaxPool2d(2, 2)),
                ('ConvBN_2', self.ConvBN(48, 64)),
                ('Pool_2', nn.MaxPool2d(2, 2)),
                ('ConvBN_3', self.ConvBN(64, 80)),
                ('Pool_3', nn.MaxPool2d(2, 2)),
                ('ConvBN_4', self.ConvBN(80, 96)),
                ('Pool_4', nn.MaxPool2d(2, 2)),
                ('ConvBN_5', self.ConvBN(96, 102)),
                ('ConvEND', nn.Conv2d(102, self.oceil, 1)),
            ])
        )

    def forward(self, x):
        return self.model(x).permute(0, 2, 3, 1)


_state = None
try:
    model_path = os.path.join(DIR_PATH, 'net.pkl')
    _state = torch.load(model_path, map_location=torch.device(DEVICE), weights_only=False)
    if 'net' in _state:
        _state['net'] = _state['net'].to(DEVICE)
        _state['net'].eval()
    sys.stderr.write("Model loaded OK\n")
    sys.stderr.flush()
except Exception as e:
    sys.stderr.write(f"Model load error: {e}\n")
    sys.stderr.flush()


def parse_detections(ypred, anchors, class_types, threshold=0.25):
    ceillen = 5 + len(class_types)
    sigmoid = lambda x: 1 / (1 + math.exp(-x))
    infos = []
    try:
        for idx in range(len(anchors)):
            tensor_idx = 4 + idx * ceillen
            if tensor_idx >= ypred.shape[3]:
                continue
            a_vals = ypred[:, :, :, tensor_idx].detach().numpy()
            for ii, row in enumerate(a_vals[0]):
                for jj, val in enumerate(row):
                    conf_val = sigmoid(float(val))
                    if conf_val > threshold:
                        infos.append((ii, jj, idx, conf_val))
    except:
        pass
    infos.sort(key=lambda x: -x[3])

    results = []
    gap = 416 / ypred.shape[1]
    for info in infos[:20]:
        try:
            x, y, idx, con = info
            gp = idx * ceillen
            if (gp + 5 + len(class_types)) > ypred.shape[3]:
                continue
            pred_xy = torch.sigmoid(ypred[0, x, y, gp:gp + 2]).detach().numpy()
            pred_wh = ypred[0, x, y, gp + 2:gp + 4].detach().numpy()
            pred_clz = ypred[0, x, y, gp + 5:gp + 5 + len(class_types)].detach().numpy()
            cx, cy = float(pred_xy[0]), float(pred_xy[1])
            rx, ry = (cx + x) * gap, (cy + y) * gap
            rw = math.exp(float(pred_wh[0])) * anchors[idx][0]
            rh = math.exp(float(pred_wh[1])) * anchors[idx][1]
            xx, _x = rx - rw / 2, rx + rw / 2
            yy, _y = ry - rh / 2, ry + rh / 2
            clz = '1' if int(np.argmax(pred_clz)) == 0 else '2'
            results.append([[xx, yy, _x, _y], clz, con])
        except:
            continue
    return results


def hist_similarity(img1, img2, size=(32, 32)):
    try:
        if img1 is None or img2 is None or img1.size == 0 or img2.size == 0:
            return 0.0
        r1 = cv2.resize(img1, size)
        r2 = cv2.resize(img2, size)
        score = 0.0
        for ch in range(min(r1.shape[2] if len(r1.shape) > 2 else 1, 3)):
            h1 = cv2.calcHist([r1], [ch], None, [32], [0, 256])
            h2 = cv2.calcHist([r2], [ch], None, [32], [0, 256])
            cv2.normalize(h1, h1)
            cv2.normalize(h2, h2)
            v = cv2.compareHist(h1, h2, cv2.HISTCMP_CORREL)
            score += max(0.0, float(v))
        return score / 3.0
    except:
        return 0.0


def sift_similarity(img1, img2):
    try:
        if img1 is None or img2 is None or img1.size == 0 or img2.size == 0:
            return 0
        i1 = cv2.resize(img1, (max(20, img1.shape[1] * 3), max(20, img1.shape[0] * 3)))
        i2 = cv2.resize(img2, (max(20, img2.shape[1] * 3), max(20, img2.shape[0] * 3)))
        try:
            sift = cv2.SIFT_create(nfeatures=100, contrastThreshold=0.04)
        except:
            sift = cv2.ORB_create(nfeatures=100)
        kp1, des1 = sift.detectAndCompute(i1, None)
        kp2, des2 = sift.detectAndCompute(i2, None)
        if des1 is None or des2 is None or len(des1) < 2 or len(des2) < 2:
            return 0
        bf = cv2.BFMatcher()
        matches = bf.knnMatch(des1, des2, k=2)
        return sum(1 for m in matches if len(m) >= 2 and m[0].distance <= 0.85 * m[1].distance)
    except:
        return 0


def combined_score(ref, crop):
    h = hist_similarity(ref, crop)
    s = sift_similarity(ref, crop) / 20.0
    return h * 0.6 + s * 0.4


def get_click_points(image_url, ua):
    try:
        headers = {"User-Agent": ua}
        resp = requests.get(image_url, headers=headers, timeout=12)
        resp.raise_for_status()
        image_data = resp.content

        if not _state or 'net' not in _state:
            return None

        net = _state['net']
        anchors = _state.get('anchors', [])
        class_types = _state.get('class_types', {})
        if not anchors or not class_types:
            return None

        image_array = np.frombuffer(image_data, dtype=np.uint8)
        s = cv2.imdecode(image_array, cv2.IMREAD_COLOR)
        if s is None:
            return None

        height, width = s.shape[:2]

        # ── ML inference ──
        npimg_rgb = cv2.cvtColor(s, cv2.COLOR_BGR2RGB)
        npimg_resized = cv2.resize(npimg_rgb, (416, 416), interpolation=cv2.INTER_LINEAR)
        npimg_ = np.transpose(npimg_resized, (2, 1, 0))

        with torch.no_grad():
            input_tensor = torch.FloatTensor(npimg_).unsqueeze(0)
            y_pred = net(input_tensor)

        raw_dets = parse_detections(y_pred, anchors, class_types)

        # Scale to image coords
        detections = []
        for (rect, clz, conf) in raw_dets:
            rw_s, rh_s = width / 416, height / 416
            x1 = max(0, int(rect[0] * rw_s))
            y1 = max(0, int(rect[1] * rh_s))
            x2 = min(width, int(rect[2] * rw_s))
            y2 = min(height, int(rect[3] * rh_s))
            if x2 > x1 and y2 > y1:
                detections.append({'clz': clz, 'rect': (x1, y1, x2, y2), 'conf': conf})

        if not detections:
            return None

        # ── Reference strip extraction (bottom 80px, 3 zones) ──
        bottom_y = height - 80 if height >= 200 else 160
        ref_zones = []
        zone_cols = [(0, 22), (28, 50), (56, 78)]
        for (cx1, cx2) in zone_cols:
            zone = s[bottom_y:height, cx1:min(cx2, width), :]
            ref_zones.append(zone)

        # ── Deduplicate detections (remove near-duplicate boxes) ──
        unique_dets = []
        for det in detections:
            x1, y1, x2, y2 = det['rect']
            cx, cy = (x1 + x2) / 2, (y1 + y2) / 2
            duplicate = False
            for ud in unique_dets:
                ux1, uy1, ux2, uy2 = ud['rect']
                ucx, ucy = (ux1 + ux2) / 2, (uy1 + uy2) / 2
                if abs(cx - ucx) < 20 and abs(cy - ucy) < 20:
                    duplicate = True
                    break
            if not duplicate:
                unique_dets.append(det)

        # Take top 6 unique detections by confidence
        top_dets = unique_dets[:6]

        # ── Match each reference zone to best detection ──
        # Build score matrix: score[ref_idx][det_idx]
        scores = []
        for ref_zone in ref_zones:
            row = []
            for det in top_dets:
                x1, y1, x2, y2 = det['rect']
                crop = s[y1:y2, x1:x2, :]
                if crop.size == 0:
                    row.append(-1.0)
                else:
                    sc = combined_score(ref_zone, crop)
                    row.append(sc)
            scores.append(row)

        # Greedy assignment: for each ref position (a, b, c), pick best unassigned detection
        used = set()
        ordered_clicks = []
        for ref_idx in range(3):
            best_score = -1.0
            best_det_idx = None
            for det_idx in range(len(top_dets)):
                if det_idx in used:
                    continue
                sc = scores[ref_idx][det_idx] if det_idx < len(scores[ref_idx]) else -1.0
                if sc > best_score:
                    best_score = sc
                    best_det_idx = det_idx
            if best_det_idx is not None:
                used.add(best_det_idx)
                x1, y1, x2, y2 = top_dets[best_det_idx]['rect']
                cx = max(5, min(int((x1 + x2) / 2), width - 5))
                cy = max(5, min(int((y1 + y2) / 2), height - 85))
                ordered_clicks.append({"x": cx, "y": cy})

        # Fill missing clicks if needed
        while len(ordered_clicks) < 3:
            for det in top_dets:
                x1, y1, x2, y2 = det['rect']
                cx = max(5, min(int((x1 + x2) / 2), width - 5))
                cy = max(5, min(int((y1 + y2) / 2), height - 85))
                candidate = {"x": cx, "y": cy}
                if candidate not in ordered_clicks:
                    ordered_clicks.append(candidate)
                    break
            else:
                break

        if len(ordered_clicks) >= 3:
            return ordered_clicks[:3]
        return None

    except Exception as e:
        sys.stderr.write(f"Error: {e}\n")
        return None


# ── Main stdio loop ──
sys.stdout.write(json.dumps({"status": "ready"}) + "\n")
sys.stdout.flush()

for line in sys.stdin:
    line = line.strip()
    if not line:
        continue
    try:
        req = json.loads(line)
        image_url = req.get('image_url', '')
        ua = req.get('ua', 'Mozilla/5.0')
        clicks = get_click_points(image_url, ua)
        if clicks:
            sys.stdout.write(json.dumps({"clicks": clicks}) + "\n")
        else:
            sys.stdout.write(json.dumps({"error": "no clicks detected"}) + "\n")
    except Exception as e:
        sys.stdout.write(json.dumps({"error": str(e)}) + "\n")
    sys.stdout.flush()
