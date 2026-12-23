FROM debian:trixie-slim@sha256:faa19aad47c2bab02ff384beff2e98af8a452d6a089015a639b502e123d48979 AS build
ARG TARGETARCH
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates clang libc6-dev libcurl4-openssl-dev libssl-dev git curl \
    && rm -rf /var/lib/apt/lists/*
RUN set -eu; case "$TARGETARCH" in \
    amd64) arch=x86_64; sha=1ed9c1a22f26a5de04901a0cd2ac4e5dc86fc74dc1151231d30cc01f88a1b9c8 ;; \
    arm64) arch=arm64; sha=248d179c4d42c238a05ab8508b5de2c9ee32782290532274e8056393e46d1e90 ;; \
    *) exit 1 ;; esac; \
    curl -fsSL --retry 3 "https://github.com/anomalyco/blood/releases/download/v0.0.19/blood-0.0.19-linux-${arch}.tar.gz" -o /tmp/blood.tgz; \
    printf '%s  /tmp/blood.tgz\n' "$sha" | sha256sum -c -; \
    mkdir /opt/blood; tar -xzf /tmp/blood.tgz -C /opt/blood; rm /tmp/blood.tgz
ENV PATH=/opt/blood:$PATH BLOOD_CPU=generic BLOOD_JOBS=2
WORKDIR /src
COPY package.blood package.lock ./
RUN blood pkg fetch
COPY *.blood ./
COPY content ./content
COPY web/assets/dist ./web/assets/dist
RUN blood check && blood test --release && blood build -o /usr/local/bin/blog

FROM cgr.dev/chainguard/wolfi-base@sha256:0832f44406b8c9adac5783a829e2cae1daa7a7f32f56e61135f13151995385fc
LABEL org.opencontainers.image.source="https://github.com/Rionlyu/rionlyu-tech-blog" \
      org.opencontainers.image.licenses="MIT"
RUN apk add --no-cache ca-certificates-bundle curl libcrypto3 glibc
WORKDIR /srv
COPY --from=build /usr/local/bin/blog /usr/local/bin/blog
COPY --from=build /src/content ./content
COPY --from=build /src/web/assets/dist ./web/assets/dist
COPY LICENSE THIRD_PARTY_NOTICES.md LICENSES/Apache-2.0.txt /usr/share/doc/rionlyu-blog/
USER 65532:65532
EXPOSE 8080
ENV PORT=8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD curl --fail --silent --max-time 2 "http://127.0.0.1:${PORT}/healthz" >/dev/null || exit 1
ENTRYPOINT ["/usr/local/bin/blog"]
