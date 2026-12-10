FROM python:3.14-slim

COPY --from=ghcr.io/astral-sh/uv:0.13.10 /uv /uvx /bin/

RUN apt-get update \
  && apt-get install -y --no-install-recommends libgl1 libglib2.0-0 libsm6 libxext6 libgomp1 \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app/services/detector

COPY services/detector/pyproject.toml services/detector/uv.lock ./
COPY services/detector/src ./src
RUN uv sync --frozen --no-dev

COPY packages/contracts/examples/ingest/slot-observation-batch.json /app/packages/contracts/examples/ingest/slot-observation-batch.json

ENV PATH="/app/services/detector/.venv/bin:$PATH"
ENV PYTHONUNBUFFERED=1
ENV MARKISHA_STREAM_HOST=0.0.0.0

EXPOSE 8010

CMD ["markisha-detector", "run"]
