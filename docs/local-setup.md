# Local setup

Use Python 3.11+ and Docker. Run these commands from the repository root.

1. Create a virtual environment with `python -m venv .venv`. Activate it with `.venv\Scripts\Activate.ps1` in PowerShell or `source .venv/bin/activate` in a POSIX shell.
2. Install the package and development tools with `python -m pip install ".[dev]"`.
3. Copy [.env.example](../.env.example) to `.env`. Set `FINAUDIT_POSTGRES_PASSWORD`, then run `docker compose up -d db`.
4. Set `FINAUDIT_DATABASE_URL` in `.env` to `postgresql://finaudit:<password>@127.0.0.1:5433/finaudit`. URL-encode special characters in the password. If you change `FINAUDIT_POSTGRES_PORT`, use that port in the URL.

## Build the corpus index

Download each public PDF in the [corpus manifest](../data/corpus.json) to `data/local/corpus/<id>.pdf`. The manifest records the source URL, page count, and checksum for each snapshot.

```sh
python -m finaudit_rag.corpus data/corpus.json --pdf-dir data/local/corpus
python -m finaudit_rag.ingestion data/corpus.json --pdf-dir data/local/corpus --output data/local/chunks-table-aware.jsonl
dotenv run -- python -m finaudit_rag.retrieval index data/local/chunks-table-aware.jsonl --mode table-aware
```

Set `FINAUDIT_COLLECTION_ID` in `.env` to the ID printed by indexing. Model files download to the local cache on first use. For the baseline index, export with `--mode baseline` and index that export with the same mode. [Evaluation protocol](../evals/README.md)

## Start the workspace

Set `FINAUDIT_LLM_ENDPOINT` to your provider’s HTTPS Chat Completions URL, and set `FINAUDIT_LLM_MODEL` and `FINAUDIT_LLM_API_KEY` in the ignored `.env` file.

```sh
python -m uvicorn finaudit_rag.api:create_app --factory
```

Open [localhost:8000](http://localhost:8000). The API serves `GET /healthz` and accepts a JSON object with a `question` field at `POST /query`. For financial questions, specify the company, fiscal year, and standalone or consolidated scope. You can enable Redis caching with `FINAUDIT_REDIS_URL`.

## Verify the checkout

```sh
python -m ruff check .
python -m ruff format --check .
python -m mypy src tests
python -m pytest
python -m build
```

Set `FINAUDIT_TEST_DATABASE_URL` to an isolated PostgreSQL database with pgvector to include the database integration tests. [Docker and deployment](deployment.md)
