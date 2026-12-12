"""Оценка экономии места за счёт контентно-адресуемого хранения файлов.

Сценарий: материал из трёх текстур получает N новых версий, в каждой из которых
заменяется только карта шероховатости. Скрипт сравнивает логический объём
(сумма размеров файлов всех версий, как при хранении копий) с фактическим
объёмом уникального содержимого, которое записано на диск.

Запуск при работающем сервере:  python benchmark/storage_dedup.py --versions 10
"""
import argparse
import io
import json
import pathlib

import httpx
import numpy as np
from PIL import Image

SAMPLES = pathlib.Path(__file__).parent.parent / "sample-assets"


def roughness_variant(seed: int) -> bytes:
    rng = np.random.default_rng(seed)
    img = Image.fromarray(np.clip(rng.normal(120, 25, (512, 512)), 0, 255).astype("uint8"))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--api", default="http://localhost:5280")
    parser.add_argument("--versions", type=int, default=10)
    parser.add_argument("--keep", action="store_true", help="не удалять тестовый ассет после замера")
    args = parser.parse_args()

    base = (SAMPLES / "brick_basecolor.png").read_bytes()
    normal = (SAMPLES / "brick_normal.png").read_bytes()
    with httpx.Client(base_url=args.api, timeout=60) as client:
        r = client.post("/api/assets", data={
            "Name": "Замер хранения", "Kind": "Material", "CategoryId": "4", "Author": "benchmark",
            "Roles": ["BaseColor", "Normal", "Roughness"]},
            files=[("Files", ("base.png", base)), ("Files", ("normal.png", normal)),
                   ("Files", ("rough.png", roughness_variant(0)))])
        r.raise_for_status()
        asset_id = r.json()["id"]
        for i in range(1, args.versions):
            client.post(f"/api/assets/{asset_id}/versions", data={
                "Changelog": f"Карта шероховатости #{i}", "Author": "benchmark", "KeepUnchanged": "true",
                "Roles": ["Roughness"]}, files=[("Files", (f"rough_{i}.png", roughness_variant(i)))]).raise_for_status()

        asset = client.get(f"/api/assets/{asset_id}").json()
        files = [f for v in asset["versions"] for f in v["files"]]
        logical = sum(f["sizeBytes"] for f in files)
        unique = sum({f["sha256"]: f["sizeBytes"] for f in files}.values())
        result = {
            "versions": len(asset["versions"]),
            "file_records": len(files),
            "unique_blobs": len({f["sha256"] for f in files}),
            "logical_bytes": logical,
            "stored_bytes": unique,
            "saving_percent": round((1 - unique / logical) * 100, 1),
        }
        print(json.dumps(result, ensure_ascii=False, indent=2))
        if not args.keep:
            client.delete(f"/api/assets/{asset_id}").raise_for_status()


if __name__ == "__main__":
    main()
