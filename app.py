import os
import time

import requests
from dotenv import load_dotenv
from flask import Flask, jsonify, request

load_dotenv()

app = Flask(__name__, static_folder="public", static_url_path="")

API_KEY = os.getenv("PLANTNET_API_KEY")
PORT = int(os.getenv("PORT", 3000))
LANG = os.getenv("PLANTNET_LANG", "fr")

OPB_BASE = "https://open.plantbook.io/api/v1"
OPB_CLIENT_ID = os.getenv("OPB_CLIENT_ID", "").strip()
OPB_CLIENT_SECRET = os.getenv("OPB_CLIENT_SECRET", "").strip()
_opb_token = {"token": None, "expires": 0}


def opb_token():
    now = time.time()
    if _opb_token["token"] and _opb_token["expires"] > now + 60:
        return _opb_token["token"]
    response = requests.post(
        f"{OPB_BASE}/token/",
        data={
            "grant_type": "client_credentials",
            "client_id": OPB_CLIENT_ID,
            "client_secret": OPB_CLIENT_SECRET,
        },
        timeout=30,
    )
    if not response.ok:
        print(f"[opb] AUTH FAIL {response.status_code} {response.request.url} -> {response.text}", flush=True)
        raise RuntimeError(f"Authentification refusée (HTTP {response.status_code}) — vérifiez OPB_CLIENT_ID/OPB_CLIENT_SECRET")
    data = response.json()
    _opb_token["token"] = data.get("access_token")
    _opb_token["expires"] = now + int(data.get("expires_in", 3600))
    return _opb_token["token"]


def opb_get(path, params=None):
    try:
        token = opb_token()
    except RuntimeError as err:
        return None, str(err)
    response = requests.get(
        f"{OPB_BASE}/{path}",
        params=params or {},
        headers={"Authorization": f"Bearer {token}"},
        timeout=30,
    )
    if response.status_code == 401 and _opb_token["token"]:
        _opb_token["token"] = None
        return opb_get(path, params)
    if not response.ok:
        try:
            detail = response.json()
            if isinstance(detail, dict) and detail.get("errors"):
                detail = "; ".join(e.get("detail", "") for e in detail["errors"])
            else:
                detail = response.text
        except ValueError:
            detail = response.text
        print(f"[opb] FAIL {response.status_code} {response.request.url} -> {detail}", flush=True)
        return None, f"HTTP {response.status_code}: {detail}"
    return response.json(), None


def matches_name(item, name):
    query = name.lower().replace(" ", "_")
    query_spaced = query.replace("_", " ")
    pid = item.get("display_pid", "").lower()
    alias = item.get("alias", "").lower()
    return query in pid or query_spaced in alias or query_spaced in pid.replace("_", " ")


def pick_target(results, name):
    for item in results:
        if matches_name(item, name):
            return item
    return results[0] if results else None


@app.get("/")
def index():
    return app.send_static_file("index.html")


@app.post("/api/identify")
def identify():
    if not API_KEY:
        return jsonify({"error": "PLANTNET_API_KEY is not set. Add it to your .env file."}), 500

    if "image" not in request.files:
        return jsonify({"error": "No image uploaded."}), 400

    image = request.files["image"]
    organ = request.form.get("organ", "auto")
    project = request.form.get("project", "all")

    url = f"https://my-api.plantnet.org/v2/identify/{project}?api-key={API_KEY}&lang={LANG}"
    files = {"images": (image.filename or "plant.jpg", image.stream, image.mimetype)}
    data = {"organs": organ}

    try:
        response = requests.post(url, files=files, data=data, timeout=60)
    except requests.RequestException as err:
        return jsonify({"error": f"Could not reach the PlantNet API: {err}"}), 500

    try:
        payload = response.json()
    except ValueError:
        return jsonify({"error": "Invalid response from PlantNet API."}), response.status_code

    if not response.ok:
        return jsonify({"error": payload.get("message") or "PlantNet API request failed."}), response.status_code

    return jsonify(payload)


@app.get("/api/care")
def care():
    name = request.args.get("name", "").strip()
    common = request.args.get("common", "").strip()
    if not name:
        return jsonify({"error": "Missing 'name' parameter."}), 400
    if not OPB_CLIENT_ID or not OPB_CLIENT_SECRET:
        return jsonify({"error": "OPB_CLIENT_ID / OPB_CLIENT_SECRET are not set. Add them to your .env file."}), 500

    try:
        words = [w for w in name.split() if w not in ("×", "x")]
        queries = [name]
        if len(words) >= 2:
            queries.append(" ".join(words[:2]))
        if words:
            queries.append(words[0])
        if common:
            queries.append(common)
        queries = [q for q in dict.fromkeys(queries) if q]

        target = None
        approximate = True
        for query in queries:
            data, err = opb_get("plant/search", {"alias": query})
            if err:
                return jsonify({"error": f"Erreur Open Plantbook : {err}"}), 502
            results = (data or {}).get("results", [])
            if not results:
                continue
            target = pick_target(results, name)
            if target is not None:
                approximate = not matches_name(target, name)
                break

        if target is None:
            return jsonify({"title": name, "care": None, "source": "openplantbook"})

        detail, err = opb_get(f"plant/detail/{target['pid']}/")
        if err:
            return jsonify({"error": f"Erreur Open Plantbook : {err}"}), 502
        if not detail:
            return jsonify({"title": name, "care": None, "source": "openplantbook"})

        care = {
            "temp": {"min": detail.get("min_temp"), "max": detail.get("max_temp")},
            "light": {"min": detail.get("min_light_lux"), "max": detail.get("max_light_lux")},
            "humidity": {"min": detail.get("min_env_humid"), "max": detail.get("max_env_humid")},
            "soil_moisture": {"min": detail.get("min_soil_moist"), "max": detail.get("max_soil_moist")},
            "soil_ec": {"min": detail.get("min_soil_ec"), "max": detail.get("max_soil_ec")},
            "origin": detail.get("origin"),
            "category": detail.get("category"),
        }
        title = (detail.get("display_pid") or target.get("display_pid") or name).replace("_", " ").title()
        return jsonify({"title": title, "care": care, "source": "openplantbook", "approximate": approximate})
    except requests.RequestException as err:
        return jsonify({"error": f"Erreur réseau : {err}"}), 502


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=PORT)
