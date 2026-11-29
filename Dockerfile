FROM python:3.11.15-slim-bookworm@sha256:d29f48a31a8b408ed19272ca1e7b10ebae13b240a27e862d3d4217c528e2e0c3

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    FINAUDIT_MODEL_CACHE=/var/cache/finaudit/models \
    HF_HOME=/var/cache/finaudit/huggingface

WORKDIR /app
COPY pyproject.toml README.md ./
COPY src/ src/
RUN python -m pip install --no-cache-dir . \
    && groupadd --system --gid 10001 finaudit \
    && useradd --system --uid 10001 --gid 10001 finaudit \
    && install -d -o finaudit -g finaudit /var/cache/finaudit

COPY data/corpus.json data/corpus.json
COPY evals/results/2026-11-28/summary.json evals/results/2026-11-28/summary.json

USER 10001:10001
EXPOSE 8000
CMD ["python", "-m", "uvicorn", "finaudit_rag.api:create_app", "--factory", "--host", "0.0.0.0", "--port", "8000", "--no-access-log"]
