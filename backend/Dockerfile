FROM python:3.11-slim

WORKDIR /app

COPY backend/requirements.txt backend/requirements.txt
RUN pip install --no-cache-dir -r backend/requirements.txt

COPY backend backend

# Generate default scenario dataset and precompute bootstrap CIs at build time
RUN python -m backend.data_gen.cli --seed 42 --out backend/data && python -m backend.app.precompute

EXPOSE 8000
CMD ["sh", "-c", "uvicorn backend.app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
