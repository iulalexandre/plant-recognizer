# 🌿 Plant Recognizer

A simple web app that identifies plants from a photo, powered by the free [PlantNet API](https://my.plantnet.org/). Upload an image or take one with your phone camera, and get the most likely species with confidence scores, scientific names, and common names.

## Features

- 📷 Take a photo with your camera (uses the rear camera when available) or upload an image
- 🔍 Identify plants via the PlantNet v2 API
- 🎯 Focus the search on a specific organ: leaf, flower, fruit, or bark
- 📊 Shows top matches with confidence percentage and common/scientific names
- 🔐 API key stays secret on the server (never exposed to the browser)

## Stack

| Layer | Technology |
|-------|-----------|
| Backend | Python, Flask, gunicorn |
| Frontend | Plain HTML, CSS, JavaScript (no build step) |
| Recognition | PlantNet API v2 |
| Container | Docker, Docker Compose |

## Getting started

### Prerequisites

- Python 3.12+
- A free PlantNet API key from [my.plantnet.org/account](https://my.plantnet.org/account)

### Local setup

```bash
# 1. Clone/download the project, then install dependencies
pip3 install -r requirements.txt

# 2. Configure your API key
cp .env.example .env
#    then edit .env and set PLANTNET_API_KEY

# 3. Run
python3 app.py
```

Open http://localhost:3000.

### Docker

```bash
cp .env.example .env   # set PLANTNET_API_KEY
docker compose up -d --build
```

Open http://localhost:3000.

## Configuration

Environment variables (see `.env.example`):

| Variable | Description | Default |
|----------|-------------|---------|
| `PLANTNET_API_KEY` | Your PlantNet API key (required) | — |
| `PORT` | Port the server listens on | `3000` |

## Deployment

### Render (free)

1. Push the project to a GitHub repository.
2. On [render.com](https://render.com), create a **Web Service** (or Blueprint) from the repo — it reads `render.yaml` and the `Dockerfile`.
3. Set the `PLANTNET_API_KEY` environment variable in the Render dashboard.
4. Render gives you an HTTPS URL (`https://plant-recognize.onrender.com`), so the phone camera works.

> On the free plan the service sleeps after ~15 minutes of inactivity; the first request may take ~30–60s to wake up.

## Project structure

```
.
├── app.py              # Flask backend — serves frontend + proxies PlantNet API
├── public/             # Frontend (served as-is)
│   ├── index.html
│   ├── style.css
│   └── app.js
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
