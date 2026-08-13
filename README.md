# 🌿 Plant Recognizer

A simple web app that identifies plants from a photo, powered by the free [PlantNet API](https://my.plantnet.org/). Upload an image or take one with your phone camera, and get the most likely species with confidence scores, scientific names, and common names.

## Features

- 📷 Take a photo with your camera (uses the rear camera when available) or upload an image
- 🔍 Identify plants via the PlantNet v2 API
- 🎯 Focus the search on a specific organ: leaf, flower, fruit, or bark
- 📊 Shows top matches with confidence percentage and common/scientific names
- 🪴 Care tips for the identified plant via the Open Plantbook API (temperature, light, humidity, soil)
- 🔐 API keys stay secret on the server (never exposed to the browser)

## Stack

| Layer | Technology |
|-------|-----------|
| Backend | Python, Flask, gunicorn |
| Frontend | Plain HTML, CSS, JavaScript (no build step) |
| Recognition | PlantNet API v2 |
| Care tips | Open Plantbook API |
| Container | Docker, Docker Compose |

## Getting started

### Prerequisites

- Python 3.12+
- A free PlantNet API key from [my.plantnet.org/account](https://my.plantnet.org/account)
- Free Open Plantbook credentials from [open.plantbook.io/apikey/](https://open.plantbook.io/apikey/) (for care tips)

### Local setup

```bash
# 1. Clone/download the project, then install dependencies
pip3 install -r requirements.txt

# 2. Configure your API keys
cp .env.example .env
#    then edit .env and set PLANTNET_API_KEY, OPB_CLIENT_ID and OPB_CLIENT_SECRET

# 3. Run
python3 app.py
```

Open http://localhost:3000.

### Docker

```bash
cp .env.example .env   # set PLANTNET_API_KEY, OPB_CLIENT_ID, OPB_CLIENT_SECRET
docker compose up -d --build
```

Open http://localhost:3000.

## Configuration

Environment variables (see `.env.example`):

| Variable | Description | Default |
|----------|-------------|---------|
| `PLANTNET_API_KEY` | Your PlantNet API key (required) | — |
| `OPB_CLIENT_ID` | Your Open Plantbook client ID (required for care tips) | — |
| `OPB_CLIENT_SECRET` | Your Open Plantbook client secret (required for care tips) | — |
| `PLANTNET_LANG` | Language of PlantNet common names (`fr`, `en`, ...) | `fr` |
| `PORT` | Port the server listens on | `3000` |

## Deployment

### Render (free)

1. Push the project to a GitHub repository.
2. On [render.com](https://render.com), create a **Web Service** (or Blueprint) from the repo — it reads `render.yaml` and the `Dockerfile`.
3. Set the `PLANTNET_API_KEY`, `OPB_CLIENT_ID` and `OPB_CLIENT_SECRET` environment variables in the Render dashboard.
4. Render gives you an HTTPS URL (`https://plant-recognize.onrender.com`), so the phone camera works.

> On the free plan the service sleeps after ~15 minutes of inactivity; the first request may take ~30–60s to wake up.

## Project structure

```
.
├── app.py              # Flask backend — serves frontend + proxies PlantNet/Open Plantbook APIs
├── public/             # Frontend (served as-is)
│   ├── index.html
│   ├── style.css
│   ├── app.js
│   └── families-fr.js  # Latin → French plant family names
├── Dockerfile          # Production image (gunicorn)
├── docker-compose.yml  # Local container deployment
├── render.yaml         # Render Blueprint config
├── requirements.txt
└── .env.example        # Environment template
```

## How it works

1. The browser sends the photo to `POST /api/identify` (multipart form: `image` + optional `organ`).
2. `app.py` forwards it to `https://my-api.plantnet.org/v2/identify/all` with the server-side API key.
3. PlantNet returns candidate species; the frontend renders the top matches with scores.
4. Clicking "Conseils d'entretien" calls `GET /api/care?name=<scientific name>`, which authenticates with Open Plantbook (OAuth2), searches the plant by name, then fetches its care profile and displays structured fields (temperature, light, air humidity, soil moisture) in French.
