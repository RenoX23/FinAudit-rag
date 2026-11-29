# Deployment and recovery

The public workspace runs as one FastAPI function on Vercel in Singapore. A dedicated Neon Free PostgreSQL project in the same region holds 2,579 indexed chunks and their pgvector embeddings. The app serves the approved UI and public benchmark data alongside the answering API. [Live workspace](https://finaudit-rag.vercel.app)

## Configure a release

1. Create a Vercel project with the FastAPI framework preset. Link a dedicated Neon PostgreSQL project and supply its pooled `DATABASE_URL` through Vercel. Use TLS. The ASGI entry point accepts `FINAUDIT_DATABASE_URL` as an explicit override.
2. Use the dedicated database's direct TLS URL as `FINAUDIT_DATABASE_URL` in the indexing terminal. Run the corpus and table-aware ingestion steps in the README, then run `python -m finaudit_rag.retrieval index data/local/chunks-table-aware.jsonl --mode table-aware`. This initializes pgvector and the UTC quota table and prints the collection ID. Set that ID as `FINAUDIT_COLLECTION_ID` in Vercel.
3. Set `FINAUDIT_LLM_ENDPOINT`, `FINAUDIT_LLM_MODEL`, and `FINAUDIT_LLM_API_KEY` in Vercel. Store the key as a sensitive variable. Set `FINAUDIT_DAILY_QUERY_LIMIT=120` for the public demo.
4. Export the reviewed revision with `git archive --format=zip --output=release.zip <commit>`. Extract it outside the working checkout, link that directory to the Vercel project, and run `vercel deploy --prod --archive=tgz --meta releaseRevision=<commit>`. Record the deployment URL and commit together. Model files download at startup and on the first policy request into writable scratch space.

The UTC allowance is shared across function instances via a PostgreSQL transaction. Requests that exceed it receive HTTP 429. It counts accepted query submissions, including requests that later abstain or fail. Health, source browsing, and benchmark views remain available.

## Verify and recover

Open the public URL in a fresh browser session and run the four example questions. Check the page links, financial operands, calculation result, policy excerpt, and abstention state. Check `GET /healthz` and the evaluation chart and table.

To reproduce a deployment from the same uploaded source revision, run `vercel redeploy <deployment-url> --environment production` and repeat those checks. To move the production alias back to a known-good deployment, run `vercel rollback <deployment-url>` and repeat the checks. Both deployment revisions use the separately stored Neon index. Confirm the deployed collection ID when reverting a release that changed the corpus.

## Docker

The repository also provides a CPU container with the frontend, corpus manifest, and benchmark summary. Build it with `docker build -t finaudit-rag .`. Supply a local ignored environment file with the keys listed in `.env.example` and a PostgreSQL address reachable from the container, then run `docker run --rm --env-file .env -p 127.0.0.1:8000:8000 finaudit-rag`. For a database in the same Docker network, use its service hostname. The container runs as UID 10001 and downloads the pinned models into its writable cache.

The benchmark latency and token estimates describe the fixed local regression run. Hosted request timing varies with model downloads, function cold starts, Neon wake-ups, and provider quota. The benchmark records two false answers and three answerable abstentions.

## Release evidence

On November 29, 2026, Vercel deployed revision `da82c295b639ed07e1368e210215bb4d787bedc5` from a Git archive. The recovery drill redeployed that source and moved the production alias from `dpl_5kQLD31KZgSQeSF9RuxLcgN9qXWc` to `dpl_Hf8jTTXGpyYjjoadovqumqqLge9Y`. A fresh anonymous Chrome session confirmed health, all four example queries, PDF page links, and the benchmark table after redeploy.

Local verification passed 61 tests including PostgreSQL, Ruff, mypy, wheel and source builds, and a non-root Docker smoke test against the pgvector index. [Release CI](https://github.com/RenoX23/FinAudit-rag/actions/runs/46243971790)
