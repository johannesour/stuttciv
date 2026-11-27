"""Spitz-oben-Hexgitter (odd-r offset) über der Region in UTM32 (EPSG:25832).

Weltkoordinaten (px) werden von links oben gezählt, y nach unten.
Zelle (col, row) hat Index row*cols+col und Mittelpunkt
  x = W*(col + 0.5*(row&1)) + W/2,  y = 1.5*R*row + R     (W = √3·R)
"""
import math

import numpy as np

R_M = 450.0            # Hex-Radius in Metern (Mitte → Ecke)
R_PX = 25.0            # Hex-Radius in Welt-Pixeln
S = R_PX / R_M         # px pro Meter
MARGIN_M = 6000.0

# Region-Bounds aus VG250 (UTM32), mit Rand
E_MIN, N_MIN, E_MAX, N_MAX = 481306 - MARGIN_M, 5371778 - MARGIN_M, 573156 + MARGIN_M, 5436359 + MARGIN_M
W_M = math.sqrt(3) * R_M
COLS = int(math.ceil((E_MAX - E_MIN) / W_M)) + 1
ROWS = int(math.ceil((N_MAX - N_MIN) / (1.5 * R_M))) + 1
N = COLS * ROWS
WIDTH_PX = (COLS + 0.5) * W_M * S
HEIGHT_PX = ((ROWS - 1) * 1.5 * R_M + 2 * R_M) * S


def en_to_px(e, n):
    return (np.asarray(e) - E_MIN) * S, (N_MAX - np.asarray(n)) * S


def px_to_en(x, y):
    return np.asarray(x) / S + E_MIN, N_MAX - np.asarray(y) / S


def centers_px():
    rows, cols = np.divmod(np.arange(N), COLS)
    w = W_M * S
    x = w * (cols + 0.5 * (rows & 1)) + w / 2
    y = 1.5 * R_PX * rows + R_PX
    return x, y


def px_to_cell(x, y):
    """Vektorisiert: Pixel → Zellindex (-1 außerhalb)."""
    x = np.asarray(x, float) - (W_M * S) / 2
    y = np.asarray(y, float) - R_PX
    q = (math.sqrt(3) / 3 * x - y / 3) / R_PX
    r = (2 / 3 * y) / R_PX
    # Cube-Rounding
    cx, cz = q, r
    cy = -cx - cz
    rx, ry, rz = np.round(cx), np.round(cy), np.round(cz)
    dx, dy, dz = np.abs(rx - cx), np.abs(ry - cy), np.abs(rz - cz)
    m1 = (dx > dy) & (dx > dz)
    rx = np.where(m1, -ry - rz, rx)
    m2 = ~m1 & (dy > dz)
    ry = np.where(m2, -rx - rz, ry)
    rz = np.where(~m1 & ~m2, -rx - ry, rz)
    row = rz.astype(int)
    col = (rx + (rz - (row & 1)) / 2).astype(int)
    ok = (row >= 0) & (row < ROWS) & (col >= 0) & (col < COLS)
    return np.where(ok, row * COLS + col, -1)


def en_to_cell(e, n):
    return px_to_cell(*en_to_px(e, n))
