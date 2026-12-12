"""Генерирует демонстрационные 3D-модели (GLB) и текстуры (PNG) для наполнения каталога.

Запуск: python sample-assets/generate.py  (нужны пакеты trimesh, numpy, pillow)
"""
import pathlib

import numpy as np
import trimesh
from PIL import Image, ImageDraw, ImageFilter

OUT = pathlib.Path(__file__).parent
rng = np.random.default_rng(7)


def colored(mesh, rgb, metallic=0.0, roughness=0.75):
    material = trimesh.visual.material.PBRMaterial(
        baseColorFactor=[*rgb, 255], metallicFactor=metallic, roughnessFactor=roughness)
    mesh.visual = trimesh.visual.TextureVisuals(material=material)
    return mesh


def export(scene_parts, name):
    trimesh.Scene(scene_parts).export(OUT / name)


# Деревянный ящик v1 и v2 (v2 — с металлическими уголками)
crate = colored(trimesh.creation.box((1, 1, 1)), (150, 104, 60))
planks = [colored(trimesh.creation.box((1.04, 0.08, 1.04)).apply_translation((0, y, 0)), (120, 80, 45)) for y in (-0.4, 0, 0.4)]
export([crate, *planks], "crate_v1.glb")
corners = [colored(trimesh.creation.box((0.12, 1.06, 0.12)).apply_translation((x, 0, z)), (90, 95, 105), metallic=0.8, roughness=0.35)
           for x in (-0.48, 0.48) for z in (-0.48, 0.48)]
export([crate, *planks, *corners], "crate_v2.glb")

# Бочка
barrel = colored(trimesh.creation.cylinder(radius=0.45, height=1.2, sections=48), (140, 90, 50))
rings = [colored(trimesh.creation.annulus(r_min=0.44, r_max=0.48, height=0.06, sections=48).apply_translation((0, 0, z)), (70, 70, 75))
         for z in (-0.45, 0, 0.45)]
export([b.apply_transform(trimesh.transformations.rotation_matrix(-np.pi / 2, (1, 0, 0))) for b in [barrel, *rings]], "barrel.glb")

# Низкополигональная ель
parts = [colored(trimesh.creation.cylinder(radius=0.1, height=0.6, sections=8).apply_translation((0, 0, 0.3)), (100, 65, 35))]
for i, (r, z) in enumerate([(0.7, 0.9), (0.55, 1.4), (0.38, 1.85)]):
    parts.append(colored(trimesh.creation.cone(radius=r, height=0.8, sections=9).apply_translation((0, 0, z - 0.3)), (40 + i * 15, 120 + i * 12, 60)))
export([p.apply_transform(trimesh.transformations.rotation_matrix(-np.pi / 2, (1, 0, 0))) for p in parts], "pine_tree.glb")

# Камень: икосфера со случайным смещением вершин
rock = trimesh.creation.icosphere(subdivisions=3, radius=0.6)
rock.vertices *= 1 + rng.normal(0, 0.08, (len(rock.vertices), 1))
rock.vertices[:, 2] *= 0.6
export([colored(rock, (128, 128, 122))], "rock.glb")

# Колонна
column = [colored(trimesh.creation.cylinder(radius=0.25, height=2.0, sections=24), (220, 214, 200)),
          colored(trimesh.creation.box((0.7, 0.7, 0.15)).apply_translation((0, 0, -1.05)), (200, 194, 180)),
          colored(trimesh.creation.box((0.7, 0.7, 0.15)).apply_translation((0, 0, 1.05)), (200, 194, 180))]
export([c.apply_transform(trimesh.transformations.rotation_matrix(-np.pi / 2, (1, 0, 0))) for c in column], "column.glb")

# Робот-персонаж
robot = [
    colored(trimesh.creation.box((0.7, 0.45, 0.8)).apply_translation((0, 0, 1.0)), (70, 110, 200)),
    colored(trimesh.creation.box((0.45, 0.4, 0.4)).apply_translation((0, 0, 1.65)), (210, 215, 225)),
    colored(trimesh.creation.icosphere(1, 0.06).apply_translation((-0.1, -0.21, 1.7)), (250, 60, 60)),
    colored(trimesh.creation.icosphere(1, 0.06).apply_translation((0.1, -0.21, 1.7)), (250, 60, 60)),
    *[colored(trimesh.creation.box((0.2, 0.2, 0.6)).apply_translation((x, 0, 0.3)), (60, 65, 75)) for x in (-0.2, 0.2)],
    *[colored(trimesh.creation.box((0.15, 0.15, 0.7)).apply_translation((x, 0, 1.0)), (60, 65, 75)) for x in (-0.47, 0.47)],
]
export([r.apply_transform(trimesh.transformations.rotation_matrix(-np.pi / 2, (1, 0, 0))) for r in robot], "robot.glb")

# Текстуры материалов
S = 512


def brick():
    img = Image.new("RGB", (S, S), (190, 185, 175))
    d = ImageDraw.Draw(img)
    h, w = 48, 112
    for row in range(S // h + 1):
        off = (row % 2) * w // 2
        for col in range(-1, S // w + 2):
            x, y = col * w + off, row * h
            c = tuple(int(v) for v in np.array((160, 70, 50)) + rng.integers(-18, 18, 3))
            d.rectangle((x + 4, y + 4, x + w - 4, y + h - 4), fill=c)
    noise = (rng.normal(0, 10, (S, S, 1)).repeat(3, 2))
    return Image.fromarray(np.clip(np.asarray(img, float) + noise, 0, 255).astype("uint8"))


def normal_from_height(height):
    h = np.asarray(height.convert("L"), float) / 255
    dx = np.gradient(h, axis=1) * 4
    dy = np.gradient(h, axis=0) * 4
    n = np.dstack((-dx, -dy, np.ones_like(h)))
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    return Image.fromarray(((n * 0.5 + 0.5) * 255).astype("uint8"))


def wood():
    y, x = np.mgrid[0:S, 0:S]
    rings = np.sin((x / S * 6 + np.sin(y / 40) * 0.6 + rng.normal(0, 0.02, (S, S))) * 2 * np.pi * 3)
    base = np.array((150, 100, 60)) + rings[..., None] * np.array((25, 18, 10))
    return Image.fromarray(np.clip(base, 0, 255).astype("uint8"))


def metal():
    base = np.full((S, S, 3), 150.0) + rng.normal(0, 6, (S, S, 1))
    streaks = np.tile(rng.normal(0, 8, (1, S, 1)), (S, 1, 3))
    return Image.fromarray(np.clip(base + streaks, 0, 255).astype("uint8")).filter(ImageFilter.GaussianBlur(0.6))


b = brick(); b.save(OUT / "brick_basecolor.png"); normal_from_height(b).save(OUT / "brick_normal.png")
Image.fromarray(np.clip(np.asarray(b.convert("L"), float) * 0.5 + 120, 0, 255).astype("uint8")).save(OUT / "brick_roughness.png")
w = wood(); w.save(OUT / "wood_basecolor.png"); normal_from_height(w).save(OUT / "wood_normal.png")
m = metal(); m.save(OUT / "metal_basecolor.png")
Image.new("L", (S, S), 230).save(OUT / "metal_metallic.png")
Image.fromarray((np.clip(rng.normal(70, 15, (S, S)), 0, 255)).astype("uint8")).save(OUT / "metal_roughness.png")
# Вторая версия кирпича: более тёмный оттенок
Image.fromarray(np.clip(np.asarray(b, float) * 0.8, 0, 255).astype("uint8")).save(OUT / "brick_basecolor_v2.png")
print("Готово:", sorted(p.name for p in OUT.iterdir() if p.suffix in (".glb", ".png")))
