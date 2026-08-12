FROM python:3.12-slim

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY app.py .
COPY public ./public

ENV PORT=3000

EXPOSE 3000

CMD ["sh", "-c", "gunicorn --workers 1 --threads 2 --bind 0.0.0.0:${PORT:-3000} app:app"]
