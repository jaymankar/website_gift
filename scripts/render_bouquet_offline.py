#!/usr/bin/env python3
"""
Offline pre-renderer for the ASCII lily bouquet animation.

Original bouquet animation source & concept credit: halilcolak.dev
Source file: public/assets/aistudio/lily_bouquet_643748e2.py

This wrapper imports the original script without modifying it and renders:
  - public/assets/bouquet/bouquet.mp4   (H.264, yuv420p, +faststart)
  - public/assets/bouquet/bouquet.webm  (VP9, yuv420p)
  - Optional: public/assets/bouquet/frames/frame_0000.webp ... + manifest.json

Requirements (run locally on your machine):
  pip install numpy pygame
  ffmpeg available in PATH (for MP4/WebM/WebP encoding)
"""

from __future__ import annotations

import argparse
import importlib.util
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE_SCRIPT = ROOT / "public" / "assets" / "aistudio" / "lily_bouquet_643748e2.py"
OUT_DIR = ROOT / "public" / "assets" / "bouquet"


def load_bouquet_module():
    if not SOURCE_SCRIPT.exists():
        raise FileNotFoundError(f"Source script not found: {SOURCE_SCRIPT}")
    spec = importlib.util.spec_from_file_location("lily_bouquet_src", SOURCE_SCRIPT)
    if spec is None or spec.loader is None:
        raise RuntimeError(f"Unable to load module spec from {SOURCE_SCRIPT}")
    mod = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = mod
    spec.loader.exec_module(mod)
    return mod


def ensure_ffmpeg() -> str:
    ffmpeg = shutil.which("ffmpeg")
    if not ffmpeg:
        raise RuntimeError(
            "ffmpeg not found in PATH. Install ffmpeg (e.g. brew install ffmpeg, "
            "apt install ffmpeg, or winget install Gyan.FFmpeg) and re-run."
        )
    return ffmpeg


def start_pipe(cmd: list[str]) -> subprocess.Popen:
    return subprocess.Popen(cmd, stdin=subprocess.PIPE)


def render(args: argparse.Namespace) -> None:
    os.environ.setdefault("SDL_VIDEODRIVER", "dummy")
    os.environ.setdefault("PYGAME_HIDE_SUPPORT_PROMPT", "1")

    try:
        import pygame
    except ImportError as exc:
        raise SystemExit(
            "Missing Python dependencies. Run:\n  pip install numpy pygame"
        ) from exc

    ffmpeg = ensure_ffmpeg()
    mod = load_bouquet_module()

    fps = args.fps or int(mod.FPS)
    width = 2 * round(mod.WIDTH * args.scale / 2)
    height = 2 * round(mod.HEIGHT * args.scale / 2)
    duration = float(mod.INTRO_SECONDS + mod.LOOP_SECONDS)
    total_frames = round(duration * fps)

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    mp4_path = OUT_DIR / "bouquet.mp4"
    webm_path = OUT_DIR / "bouquet.webm"
    frames_dir = OUT_DIR / "frames"

    if args.webp:
        frames_dir.mkdir(parents=True, exist_ok=True)

    pygame.init()
    try:
        pygame.display.set_mode((1, 1), pygame.HIDDEN)
        painter = mod.Painter(width, height)

        procs: list[subprocess.Popen] = []

        if not args.skip_mp4:
            mp4_cmd = [
                ffmpeg, "-y",
                "-f", "rawvideo", "-pix_fmt", "rgb24",
                "-s", f"{width}x{height}", "-r", str(fps),
                "-i", "-",
                "-an",
                "-c:v", "libx264", "-pix_fmt", "yuv420p",
                "-crf", str(args.crf_mp4), "-preset", "medium",
                "-movflags", "+faststart",
                str(mp4_path),
            ]
            procs.append(start_pipe(mp4_cmd))

        if not args.skip_webm:
            webm_cmd = [
                ffmpeg, "-y",
                "-f", "rawvideo", "-pix_fmt", "rgb24",
                "-s", f"{width}x{height}", "-r", str(fps),
                "-i", "-",
                "-an",
                "-c:v", "libvpx-vp9", "-pix_fmt", "yuv420p",
                "-crf", str(args.crf_webm), "-b:v", "0",
                "-deadline", "good", "-cpu-used", "2",
                str(webm_path),
            ]
            procs.append(start_pipe(webm_cmd))

        if args.webp:
            webp_cmd = [
                ffmpeg, "-y",
                "-f", "rawvideo", "-pix_fmt", "rgb24",
                "-s", f"{width}x{height}", "-r", str(fps),
                "-i", "-",
                "-c:v", "libwebp", "-lossless", "0",
                "-q:v", "82", "-compression_level", "4",
                str(frames_dir / "frame_%04d.webp"),
            ]
            procs.append(start_pipe(webp_cmd))

        print(
            f"Rendering {total_frames} frames ({duration:.1f}s @ {fps}fps, "
            f"{width}x{height}, credit: {mod.USERNAME})..."
        )

        for idx in range(total_frames):
            seconds = idx / fps
            surface = painter.draw(seconds)
            frame = pygame.surfarray.array3d(surface).swapaxes(0, 1).tobytes()
            for proc in procs:
                assert proc.stdin is not None
                proc.stdin.write(frame)
            if (idx + 1) % 5 == 0 or idx + 1 == total_frames:
                print(f"\r  frame {idx + 1}/{total_frames}", end="", flush=True)

        print("\nFinalizing encoded outputs...")
        for proc in procs:
            assert proc.stdin is not None
            proc.stdin.close()
            rc = proc.wait()
            if rc != 0:
                raise RuntimeError(f"ffmpeg exited with code {rc}")

        if args.webp:
            manifest = {
                "credit": mod.USERNAME,
                "width": width,
                "height": height,
                "fps": fps,
                "count": total_frames,
                "introSeconds": float(mod.INTRO_SECONDS),
                "loopSeconds": float(mod.LOOP_SECONDS),
                "pattern": "/assets/bouquet/frames/frame_%04d.webp",
            }
            (frames_dir / "manifest.json").write_text(
                json.dumps(manifest, indent=2), encoding="utf-8"
            )

        print("Done!")
        if not args.skip_mp4:
            print(f"  MP4:  {mp4_path}")
        if not args.skip_webm:
            print(f"  WebM: {webm_path}")
        if args.webp:
            print(f"  WebP: {frames_dir} ({total_frames} frames + manifest.json)")
    finally:
        pygame.quit()


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Render lily_bouquet_643748e2.py offline to WebM/MP4 (+ optional WebP sequence)."
    )
    parser.add_argument("--scale", type=float, default=0.75, help="Canvas scale vs 1080x1920 (default 0.75 -> 810x1440)")
    parser.add_argument("--fps", type=int, default=30, help="Target frame rate (default 30)")
    parser.add_argument("--crf-mp4", type=int, default=18, help="libx264 CRF quality (default 18)")
    parser.add_argument("--crf-webm", type=int, default=28, help="libvpx-vp9 CRF quality (default 28)")
    parser.add_argument("--webp", action="store_true", help="Also export WebP frame sequence + manifest.json")
    parser.add_argument("--skip-mp4", action="store_true", help="Skip MP4 output")
    parser.add_argument("--skip-webm", action="store_true", help="Skip WebM output")
    args = parser.parse_args()

    if not 0.25 <= args.scale <= 2.0:
        parser.error("--scale must be between 0.25 and 2.0")

    render(args)


if __name__ == "__main__":
    main()
