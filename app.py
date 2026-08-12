import os

import requests
from dotenv import load_dotenv
from flask import Flask, jsonify, request

load_dotenv()

app = Flask(__name__, static_folder="public", static_url_path="")

API_KEY = os.getenv("PLANTNET_API_KEY")
PORT = int(os.getenv("PORT", 3000))
LANG = os.getenv("PLANTNET_LANG", "fr")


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


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=PORT)
