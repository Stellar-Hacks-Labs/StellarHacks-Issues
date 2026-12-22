# Reproducible contract builds.
#
# rust-toolchain.toml pins the compiler, components and wasm target. This image
# freezes the host those tools run on, so two machines building the same tag
# through this Dockerfile produce byte-identical Wasm.

FROM debian:bookworm-slim

ARG DEBIAN_FRONTEND=noninteractive
RUN apt-get update \
  && apt-get install -y --no-install-recommends \
    ca-certificates \
    curl \
    build-essential \
    git \
  && rm -rf /var/lib/apt/lists/*

ENV RUSTUP_HOME=/usr/local/rustup \
    CARGO_HOME=/usr/local/cargo \
    PATH=/usr/local/cargo/bin:$PATH \
    CARGO_TERM_COLOR=always

RUN curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs \
  | sh -s -- -y --default-toolchain none --profile minimal

WORKDIR /src
COPY . .

# Install exactly what rust-toolchain.toml asks for.
RUN rustup show

# SOURCE_DATE_EPOCH keeps any embedded timestamps stable across rebuilds.
ARG SOURCE_DATE_EPOCH=0
ENV SOURCE_DATE_EPOCH=${SOURCE_DATE_EPOCH}

RUN cargo build --release --target wasm32v1-none --locked \
  && mkdir -p /out \
  && cp target/wasm32v1-none/release/hackathon_core.wasm /out/ \
  && cp target/wasm32v1-none/release/prize_vault.wasm /out/ \
  && sha256sum /out/*.wasm | tee /out/hashes.txt
