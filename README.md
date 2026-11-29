# FinAudit-RAG

FinAudit-RAG is a source-cited question answering project for financial filings and regulatory circulars. It is designed for an analyst who needs to check a reported number, compare two financial periods, or locate a requirement in its source document.

The public workspace covers a fixed collection of Indian company filings and RBI or SEBI documents. Try **Revenue growth**, **Annual figure**, or **RBI KYC policy**, then open the answer's cited PDF page. Use **Missing evidence** to see an abstention. [Live workspace](https://finaudit-rag.vercel.app)

## Architecture

```mermaid
flowchart LR
    UI["Browser workspace"] --> API["FastAPI on Vercel"]
    API --> DB["Neon PostgreSQL + pgvector"]
    API --> Cells["Verified annual cells + Decimal"]
    API --> Search["CPU embeddings + BM25 + reranker"]
    Search --> Model["Groq excerpt selection"]
    Cells --> UI
    Model --> UI
```

The same FastAPI app serves the workspace, benchmark data, and query endpoint. Financial calculations use validated cells and Python arithmetic. Policy questions use retrieved passages with sensitive identifiers masked before any provider call.

## Development setup

Use Python 3.11 or later. Create and activate a virtual environment with `python -m venv .venv` and `.venv\Scripts\Activate.ps1` in PowerShell or `source .venv/bin/activate` in a POSIX shell.

```sh
python -m pip install ".[dev]"
python -m ruff check .
python -m ruff format --check .
python -m mypy src tests
python -m pytest
python -m finaudit_rag.corpus data/corpus.json
python -m build
```

## Corpus and evaluation

The corpus manifest records the original publisher URL, PDF page count, and SHA-256 of every selected snapshot. Save the PDFs locally as `data/local/corpus/<id>.pdf`. Verify the files with:

```sh
python -m finaudit_rag.corpus data/corpus.json --pdf-dir data/local/corpus
```

To inspect extracted text and tables, export the verified snapshots as JSON Lines:

```sh
python -m finaudit_rag.ingestion data/corpus.json --pdf-dir data/local/corpus --output data/local/chunks-table-aware.jsonl
python -m finaudit_rag.ingestion data/corpus.json --pdf-dir data/local/corpus --output data/local/chunks-baseline.jsonl --mode baseline
```

Both exports preserve one-based PDF page references. The table-aware export keeps numeric columns in order and carries the applicable source headings with each group of rows. The parser skips lines with undecodable glyphs and ruled tables that contain those glyphs. PDFs remain in the ignored local directory.

### Search the corpus

Copy `.env.example` to `.env`, choose a local database password, and start pgvector with `docker compose up -d db`. Set `FINAUDIT_DATABASE_URL` to the connection URL for user `finaudit`, database `finaudit`, and `127.0.0.1:5433`. If that port is occupied, set `FINAUDIT_POSTGRES_PORT` and use the same port in the connection URL. URL-encode special characters in the password.

```sh
python -m finaudit_rag.retrieval index data/local/chunks-table-aware.jsonl --mode table-aware
python -m finaudit_rag.retrieval index data/local/chunks-baseline.jsonl --mode baseline
python -m finaudit_rag.retrieval search COLLECTION_ID "Find SEBI/HO/MIRSD/MIRSD-PoD/P/CIR/2025/80"
```

Use the ID printed by the corresponding index command in place of `COLLECTION_ID`. The baseline returns cosine matches. Table-aware retrieval combines BM25 and cosine ranks, then applies a CPU reranker. Model snapshots download on first use to the ignored model cache. Queries and evidence are processed locally by both retrieval models. The search command prints evidence and PDF page numbers.

Both pipelines completed the same 120 fixed regression questions over the pinned corpus. These cases informed implementation changes. A blind assessment on fresh questions is pending.

| Measured result | Vector baseline | Candidate |
|---|---:|---:|
| Correct calculations | 2/30 | 29/30 |
| Correct abstentions | 21/25 | 23/25 |
| Answerable questions answered | 71/95 | 92/95 |
| Strict reference-page citation matches | 40/71 | 84/92 |
| Local uncached pipeline p95 | 1.063 s | 2.375 s |

The candidate still produces two false answers in the unanswerable set and abstains on three answerable questions. Source review confirmed eight valid alternate citations rejected by strict page matching. The full report includes raw observations, scoring limits, inference estimates, and failure examples. [Evaluation report](evals/results/2026-11-28/README.md) · [Protocol](evals/README.md)

## Run the workspace and API

Start the database and index the table-aware export. Set `FINAUDIT_DATABASE_URL` and the collection ID printed by indexing in `FINAUDIT_COLLECTION_ID`. Add the HTTPS Chat Completions URL, model ID, and API key for your provider to the ignored local `.env`. The variable names are in [.env.example](.env.example).

```sh
python -m uvicorn finaudit_rag.api:create_app --factory --host 127.0.0.1 --port 8000
```

Open [localhost:8000](http://localhost:8000) for the workspace. A non-root Docker image is also available from the repository's Dockerfile. [Deployment and recovery](docs/deployment.md)

`GET /healthz` checks that the process is responding. Send a JSON object with a `question` field to `POST /query`. An answer contains page-cited source excerpts, a cited calculation with its operands, or a cited `lookup` for a single reported amount. An abstention includes the reason. Use fiscal years such as FY2025 in calculation questions. Figures must use INR crore and consistent source headings. Provider and database failures return structured 503 errors.

For a single reported amount, ask a direct question such as “What was Infosys's standalone FY2024 revenue from operations?” The response includes the amount, fiscal year, reporting scope, and citation. Recognized financial lookups are verified locally against annual statements and abstain when the cells conflict or the amount cannot be verified.

Supported annual calculations also select verified cells locally. Include one issuer, one reporting scope, and explicit fiscal years. For example, ask “Calculate Infosys's standalone year-over-year growth in revenue from operations from FY2024 to FY2025, expressed as a percentage”, “What is Infosys's consolidated operating margin for FY2025?”, or “How many percentage points did the Infosys consolidated operating margin change between FY2024 and FY2025?” Conflicting amounts, incomplete source cells, and unsupported calculation wording produce an abstention.

PAN, Aadhaar, email addresses, and labeled account numbers are masked before the model receives queries or excerpts. Set `FINAUDIT_REDIS_URL` to enable the optional cache. It keys entries to the exact question, indexed corpus, and model configuration. Queries with detected identifiers bypass caching.

## Build and release plan

1. Lock the corpus, evaluation protocol, and repository checks.
2. Preserve PDF structure and implement baseline and upgraded retrieval.
3. Deliver cited answers, deterministic calculations, and abstention through FastAPI.
4. Run the benchmark and document the measured results and failure cases.
5. Release the public web app with Docker, a tagged revision, and a redeploy and rollback runbook.

See [agent.md](agent.md) for phase reviews and [deployment constraints](docs/deployment.md) for the hosting shortlist and release checks.
