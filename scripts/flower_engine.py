#!/usr/bin/env python3
"""
Upgraded Source-Based Glowing ASCII Flower Engine (Step 2 — High Quality).

Original source, 3D parametric geometry, palettes, tokens & concept credit:
  halilcolak.dev  (public/assets/aistudio/lily_bouquet_643748e2.py)

Quality & framing upgrades:
  - Full-bouquet framing via VIEW_HEIGHT (CENTER_HEIGHT = 1.25, span = 10.2 units)
    so the lowest ribbon tail AND highest butterfly wing NEVER clip on 16:9,
    9:16, 2560x1440, or any custom aspect ratio.
  - Supports starting cleanly from frame 0 (empty true-black canvas -> morpho
    butterfly entrance -> cyan/pink particle assembly -> full blooming bouquet)
    via include_intro=True, OR pure seamless periodic loop (include_intro=False).
  - TRUE BLACK (0, 0, 0) background — zero tint, haze, or color grading.
  - Sharper glyph detail (CELL_FILL = 0.50), higher density point clouds,
    dual-radius flower-masked glow strictly on luminous glyphs.
  - 1.5x CPU supersampling with smooth area downscale to target resolution.
  - Zero on-screen overlays, code text, captions, usernames, or watermarks.
"""

from __future__ import annotations

import math
import sys
from pathlib import Path
from typing import Tuple

import numpy as np
import pygame

ROOT = Path(__file__).resolve().parents[1]
SOURCE_PATH = ROOT / "public" / "assets" / "aistudio" / "lily_bouquet_643748e2.py"
TAU = math.tau


def load_source_module():
    import importlib.util

    if not SOURCE_PATH.exists():
        raise FileNotFoundError(f"Original source not found: {SOURCE_PATH}")
    spec = importlib.util.spec_from_file_location("lily_bouquet_orig", SOURCE_PATH)
    if spec is None or spec.loader is None:
        raise RuntimeError(f"Cannot load spec from {SOURCE_PATH}")
    mod = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = mod
    spec.loader.exec_module(mod)
    return mod


def _box_blur_2pass(arr: np.ndarray, radius_px: int) -> np.ndarray:
    r = max(1, int(radius_px))
    k = 2 * r + 1
    out = arr
    for _ in range(2):
        pad_h = np.pad(out, ((0, 0), (r, r), (0, 0)), mode="constant")
        csum_h = np.cumsum(pad_h, axis=1, dtype=np.float32)
        csum_h = np.pad(csum_h, ((0, 0), (1, 0), (0, 0)), mode="constant")
        out = (csum_h[:, k:, :] - csum_h[:, :-k, :]) / k

        pad_v = np.pad(out, ((r, r), (0, 0), (0, 0)), mode="constant")
        csum_v = np.cumsum(pad_v, axis=0, dtype=np.float32)
        csum_v = np.pad(csum_v, ((1, 0), (0, 0), (0, 0)), mode="constant")
        out = (csum_v[k:, :, :] - csum_v[:-k, :, :]) / k
    return out


def apply_flower_glow(canvas_rgb: np.ndarray, threshold: float = 96.0,
                      strength: float = 0.52, radius_px: int = 6) -> np.ndarray:
    """
    Dual-radius flower-masked glow on TRUE BLACK (0, 0, 0).
    Produces crisp luminous halos tightly around glowing petals, dew drops,
    and butterfly wings with zero purple tint or background haze.
    """
    f = canvas_rgb.astype(np.float32)
    lum = 0.30 * f[..., 0] + 0.59 * f[..., 1] + 0.11 * f[..., 2]
    mask = np.clip((lum - threshold) / max(1.0, 255.0 - threshold), 0.0, 1.0)
    emit = f * (mask[..., None] ** 1.25)

    tight = _box_blur_2pass(emit, max(2, radius_px // 2))
    wide = _box_blur_2pass(emit, max(4, radius_px * 2))

    combined = np.clip(f + tight * (strength * 0.65) + wide * (strength * 0.45), 0.0, 255.0)
    # Clamp faint floating noise straight to exact true black (0, 0, 0)
    combined[combined < 3.0] = 0.0
    return combined.astype(np.uint8)


def _arrange_roses_only(orig, seed: int) -> Tuple[list[np.ndarray], list[np.ndarray]]:
    """Pack dense 17-petal spiral roses across the crown using exact original dome math."""
    rng = np.random.default_rng(seed + 11)
    spots = orig.normalize(rng.normal(0, 1, (18000, 3)))
    spots = spots[spots[:, 1] > math.cos(math.radians(98.0))]
    roses: list[np.ndarray] = []
    for spot in spots:
        if all(spot @ other < math.cos(0.36) for other in roses):
            roses.append(spot)
    dummy_lilies = [orig.direction(math.radians(175.0), 0.0)]
    return dummy_lilies, roses


class UpgradedFlowerPainter:
    """
    Parameter-driven, supersampled, full-framed, overlay-free ASCII flower renderer
    built directly on top of halilcolak.dev's lily_bouquet_643748e2.py engine.
    """

    def __init__(
        self,
        width: int = 1920,
        height: int = 1080,
        loop_seconds: float = 9.0,
        intro_seconds: float = 4.0,
        include_intro: bool = True,
        subject: str = "lilies",
        supersample: float = 1.5,
        glow_strength: float = 0.52,
        closeup_zoom: float = 1.0,
        seed: int = 4,
    ):
        if subject not in ("lilies", "roses", "bouquet"):
            raise ValueError(f"Unsupported subject: {subject}")
        if width < 160 or height < 160:
            raise ValueError("Width and height must be >= 160px")
        if supersample < 1.0 or supersample > 2.5:
            raise ValueError("supersample must be between 1.0 and 2.5")

        self.orig = load_source_module()
        self.out_w = int(width)
        self.out_h = int(height)
        self.loop_seconds = float(loop_seconds)
        self.include_intro = bool(include_intro)
        self.intro_seconds = float(intro_seconds) if self.include_intro else 0.0
        self.total_seconds = self.intro_seconds + self.loop_seconds
        self.subject = subject
        self.supersample = float(supersample)
        self.glow_strength = float(glow_strength)
        self.closeup_zoom = float(closeup_zoom)

        # Render internally at supersampled resolution (default 1.5x)
        self.ren_w = 2 * round(self.out_w * self.supersample / 2)
        self.ren_h = 2 * round(self.out_h * self.supersample / 2)

        # Force TRUE BLACK (0, 0, 0) & crisp glyph contrast
        self.orig.BACKGROUND = (0, 0, 0)
        self.orig.SEED = int(seed)
        self.orig.INTRO_SECONDS = self.intro_seconds
        self.orig.LOOP_SECONDS = self.loop_seconds
        self.orig.CLOSEUP_ZOOM = self.closeup_zoom
        self.orig.CELL_FILL = 0.50
        self.orig.BRIGHTNESS = 1.28
        self.orig.DEW_PER_PETAL = 5
        self.orig.BUTTERFLY_FLAPS = max(12, round(self.loop_seconds * 3.0))

        # Scale cell size proportionally to output short edge for razor-sharp characters
        short_edge = min(self.ren_w, self.ren_h)
        char_px = max(9, round(10.0 * short_edge / 1080.0))
        self.orig.CHAR_SIZE = char_px

        # Full-bouquet framing using vertical world height (~10.2 units) so
        # neither bottom ribbon tails nor top butterfly ever get clipped.
        aspect = self.ren_w / self.ren_h
        safe_world_height = 10.4
        safe_world_width = 8.4
        self.orig.CENTER_HEIGHT = 1.32
        self.orig.VIEW_WIDTH = max(safe_world_width, safe_world_height * aspect)

        font = self.orig.load_font(char_px, self.orig.BOLD)
        self.cell_w = font.size("0")[0]
        self.cell_h = max(1, round(char_px * self.orig.LINE_HEIGHT))

        if self.subject == "roses":
            orig_arrange = self.orig.arrange
            self.orig.arrange = lambda: _arrange_roses_only(self.orig, seed)
            self.orig.ROSE_SIZE = 0.54
            self.orig.ROSE_CREAM_RATIO = 0.28
            self.orig.ROSE_PINK = (250, 126, 154)
            self.orig.ROSE_PINK_DARK = (122, 22, 50)
            self.orig.PAPER_LIGHT = (244, 158, 182)
            self.orig.PAPER_DARK = (132, 42, 74)
            try:
                self.scene = self.orig.Scene(self.ren_w, self.ren_h, self.cell_w, self.cell_h)
            finally:
                self.orig.arrange = orig_arrange
        else:
            if self.subject == "bouquet":
                self.orig.ROSE_CREAM_RATIO = 0.45
            self.scene = self.orig.Scene(self.ren_w, self.ren_h, self.cell_w, self.cell_h)

        # Build monospace glyph atlas from original TOKENS
        self.canvas = pygame.Surface((self.ren_w, self.ren_h), 0, 32)
        self.grid_size = (self.scene.cols * self.cell_w, self.scene.rows * self.cell_h)
        self.mask = pygame.Surface(self.grid_size, 0, 32)
        chars = sorted(set("".join(t for group in self.orig.TOKENS for t in group)))
        self.blank = chars.index(" ")
        self.atlas = np.zeros((len(chars), self.cell_w, self.cell_h), np.uint32)
        for i, ch in enumerate(chars):
            cell = pygame.Surface((self.cell_w, self.cell_h), 0, 32)
            glyph = font.render(ch, True, (255, 255, 255))
            cell.blit(glyph, (0, (self.cell_h - glyph.get_height()) // 2))
            ink = pygame.surfarray.array3d(cell)[:, :, 0] / 255.0
            gray = np.rint(255 * (self.orig.CELL_FILL + (1 - self.orig.CELL_FILL) * ink)).astype(np.uint32)
            self.atlas[i] = gray * 0x010101
        flat = [t for group in self.orig.TOKENS for t in group]
        self.token_len = np.array([len(t) for t in flat])
        self.tokens = np.zeros((len(flat), max(self.token_len)), np.int64)
        for i, text in enumerate(flat):
            self.tokens[i, :len(text)] = [chars.index(c) for c in text]

        self.glow_radius = max(4, round(5.5 * short_edge / 1080.0))

    def render_frame_rgb(self, seconds: float) -> np.ndarray:
        """
        Render one crisp, full-framed, overlay-free RGB24 frame of shape (out_h, out_w, 3).
        - If include_intro=True, t=0.0 starts from pure black as the butterfly flies in.
        - If include_intro=False, wraps cleanly modulo loop_seconds (frame 0 == frame N).
        """
        sec = max(0.0, float(seconds))
        if self.include_intro and self.intro_seconds > 0.0:
            t = sec / self.intro_seconds
            phase = TAU * (((sec - self.intro_seconds) / self.loop_seconds) % 1.0)
        else:
            t = 1.0
            wrapped = sec % self.loop_seconds
            phase = TAU * (wrapped / self.loop_seconds)

        color, material, _angle, _bloom, dots = self.scene.render(phase, t)

        rows, cols = np.indices(material.shape)
        lum = color @ np.array([0.30, 0.59, 0.11])
        token = material * 3 + (lum > 52).astype(int) + (lum > 118)
        char = self.tokens[token, (cols + 5 * rows) % self.token_len[token]]
        char[lum < 6] = self.blank

        pixels = self.atlas[char.T].transpose(0, 2, 1, 3).reshape(self.grid_size)
        pygame.surfarray.blit_array(self.mask, pixels)
        tint = pygame.surfarray.make_surface(color.astype(np.uint8).transpose(1, 0, 2))
        tint = pygame.transform.scale(tint, self.grid_size).convert(self.mask)
        self.mask.blit(tint, (0, 0), special_flags=pygame.BLEND_RGB_MULT)

        # TRUE BLACK (0, 0, 0) fill — zero HUD, zero watermarks, zero overlays
        self.canvas.fill((0, 0, 0))
        self.canvas.blit(self.mask, (0, 0), special_flags=pygame.BLEND_RGB_MAX)
        if dots is not None:
            self.scene.intro.draw(self.canvas, *dots)

        if (self.ren_w, self.ren_h) != (self.out_w, self.out_h):
            out_surf = pygame.transform.smoothscale(self.canvas, (self.out_w, self.out_h))
        else:
            out_surf = self.canvas

        rgb = pygame.surfarray.array3d(out_surf).swapaxes(0, 1).copy()

        if self.glow_strength > 0.0:
            rgb = apply_flower_glow(rgb, threshold=96.0, strength=self.glow_strength, radius_px=self.glow_radius)
        else:
            rgb[rgb < 3] = 0
        return rgb

    def verify_seamless_loop(self) -> Tuple[int, float]:
        """Verify wrapped loop equality (when in loop phase)."""
        base = self.intro_seconds if self.include_intro else 0.0
        f0 = self.render_frame_rgb(base).astype(np.int16)
        f_end = self.render_frame_rgb(base + self.loop_seconds).astype(np.int16)
        diff = np.abs(f0 - f_end)
        return int(diff.max()), float(diff.mean())
