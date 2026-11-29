# FinAudit-RAG

**Verify a financial answer against the original PDF.**

Annual reports and regulatory circulars bury answers across pages and tables. FinAudit gives analysts a workspace to check a reported figure, compare fiscal years, or find a rule in a fixed collection of Indian company filings and RBI and SEBI documents. Answers link to the original pages. Calculations also show the source figures and formula.

[Open the live workspace](https://finaudit-rag.vercel.app)

[![FinAudit workspace showing Infosys revenue growth of 5.94%, with both annual figures and their PDF citations](docs/screenshots/workspace.png)](https://finaudit-rag.vercel.app)

## Try it

- **Revenue growth** compares Infosys’s FY2024 and FY2025 standalone revenue. Open PDF page 264 to check both figures.
- **RBI KYC policy** returns a cited excerpt from the June 2025 RBI FAQ.
- **Missing evidence** shows how FinAudit responds when the requested fiscal year is absent.

Use **Source library** to browse the documents or **Evaluation** to compare results with the baseline.

## How it works

FinAudit indexes text and tables with their PDF page numbers. It finds financial figures by company, fiscal year, and reporting scope, and runs calculations in Python. For policy questions, it retrieves relevant passages and asks a model to select supporting excerpts. It masks detected sensitive identifiers before sending text to the model.

FastAPI serves the workspace and API on Vercel. Neon PostgreSQL with pgvector stores the document index. [Deployment and recovery](docs/deployment.md)

## Evaluation

Both pipelines ran on the same 120 fixed questions.

| Measure | Vector search baseline | FinAudit |
|---|---:|---:|
| Correct calculations | 2/30 | **29/30** |
| Correct abstentions | 21/25 | **23/25** |
| Coverage on answerable questions | 71/95 | **92/95** |
| Citations matching the reference pages | 40/71 | **84/92** |

FinAudit gave two false answers and abstained on three answerable questions. The cases informed development and measure regression on the fixed corpus. The regulatory documents are dated snapshots. [Full results and examples of failures](evals/results/2026-11-28/README.md)

## Run locally

Use Python 3.11+ and Docker. Follow the setup guide to load the pinned PDFs, build the index, and configure the model provider. [Local setup](docs/local-setup.md)

```sh
python -m uvicorn finaudit_rag.api:create_app --factory
```

Open [localhost:8000](http://localhost:8000).
