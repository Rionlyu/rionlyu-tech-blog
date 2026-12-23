# Use Cloudflare's static release binary, without the unused glibc runtime.
FROM cloudflare/cloudflared:2026.12.2@sha256:1984c699f48667554b8249e4f4953bf3d217ec20a9f6974a3770fb79712087e4 AS upstream
FROM gcr.io/distroless/static-debian13:nonroot@sha256:8ce6dd87e9823c5b48dcfb2c8604714ccb351ce59607327bcc4957448da279b5
LABEL org.opencontainers.image.source="https://github.com/cloudflare/cloudflared" \
      org.opencontainers.image.revision="73fc76dfd2d2af8e9714d0b31fbb81b95e4f40df" \
      org.opencontainers.image.version="2026.12.2-static.1" \
      org.opencontainers.image.licenses="Apache-2.0"
COPY --from=upstream /usr/local/bin/cloudflared /usr/local/bin/cloudflared
COPY LICENSES/Apache-2.0.txt /usr/share/licenses/cloudflared/LICENSE
ENV NO_AUTOUPDATE=true
USER 65532:65532
ENTRYPOINT ["/usr/local/bin/cloudflared"]
CMD ["version"]
