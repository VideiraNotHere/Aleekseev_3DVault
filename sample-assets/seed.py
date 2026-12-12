"""Загружает демонстрационные ассеты через REST API (сервер должен быть запущен).

Запуск: python sample-assets/seed.py [http://localhost:5280]
"""
import pathlib
import sys

import httpx

API = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:5280"
DIR = pathlib.Path(__file__).parent

ASSETS = [
    ("Робот-помощник", "Model", 1, "робот, lowpoly, персонаж", "Стилизованный робот для обучающих сцен.", [("robot.glb", "Model")]),
    ("Низкополигональная ель", "Model", 2, "дерево, lowpoly, природа", "Ель из трёх ярусов для лесных локаций.", [("pine_tree.glb", "Model")]),
    ("Валун", "Model", 2, "камень, природа", "Камень с неровной поверхностью для ландшафта.", [("rock.glb", "Model")]),
    ("Колонна", "Model", 2, "архитектура", "Классическая колонна с базой и капителью.", [("column.glb", "Model")]),
    ("Бочка", "Model", 3, "дерево, props", "Деревянная бочка с металлическими обручами.", [("barrel.glb", "Model")]),
    ("Кирпичная кладка", "Material", 4, "кирпич, архитектура, pbr", "Красный кирпич со швами, PBR-набор текстур 512×512.",
     [("brick_basecolor.png", "BaseColor"), ("brick_normal.png", "Normal"), ("brick_roughness.png", "Roughness")]),
    ("Древесина дуба", "Material", 4, "дерево, pbr", "Текстура древесины с годичными кольцами.",
     [("wood_basecolor.png", "BaseColor"), ("wood_normal.png", "Normal")]),
    ("Шлифованный металл", "Material", 4, "металл, pbr", "Металл с направленной шлифовкой.",
     [("metal_basecolor.png", "BaseColor"), ("metal_metallic.png", "Metallic"), ("metal_roughness.png", "Roughness")]),
]


def upload(client: httpx.Client, url: str, data: dict, files: list[tuple[str, str]]) -> dict:
    handles = [open(DIR / name, "rb") for name, _ in files]
    try:
        payload = [("Files", (name, h)) for (name, _), h in zip(files, handles)]
        form = {**data, "Roles": [role for _, role in files]}
        r = client.post(url, data=form, files=payload)
        r.raise_for_status()
        return r.json()
    finally:
        for h in handles:
            h.close()


with httpx.Client(base_url=API, timeout=60) as client:
    created = {}
    for name, kind, category, tags, description, files in ASSETS:
        asset = upload(client, "/api/assets", {
            "Name": name, "Kind": kind, "CategoryId": str(category), "Tags": tags,
            "Description": description, "Author": "Ярослав Алексеев", "Changelog": "Первая версия"}, files)
        created[name] = asset["id"]
        print(f"#{asset['id']} {name}")
    upload(client, f"/api/assets/{created['Кирпичная кладка']}/versions",
           {"Changelog": "Затемнён base color", "Author": "Ярослав Алексеев", "KeepUnchanged": "true"},
           [("brick_basecolor_v2.png", "BaseColor")])
    print("Добавлена версия v2 для «Кирпичная кладка»")
