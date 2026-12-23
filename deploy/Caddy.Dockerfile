FROM golang:1.27.5-alpine3.24@sha256:73ccbb50bd7aee45389a12248d61e76f144a841429551fd6208201b535b09868 AS build
WORKDIR /src
COPY deploy/caddy/go.mod deploy/caddy/go.sum ./
RUN go mod download && go mod verify
RUN CADDY_VERSION="$(go list -m -f '{{.Version}}' github.com/caddyserver/caddy/v2)" \
    && CGO_ENABLED=0 go build -mod=readonly -trimpath \
        -ldflags="-s -w -X github.com/caddyserver/caddy/v2.CustomVersion=${CADDY_VERSION}" \
        -o /out/caddy github.com/caddyserver/caddy/v2/cmd/caddy

# Keep ownership compatible with existing Caddy data volumes.
RUN mkdir /config /data
FROM gcr.io/distroless/static-debian13:nonroot@sha256:8ce6dd87e9823c5b48dcfb2c8604714ccb351ce59607327bcc4957448da279b5
LABEL org.opencontainers.image.source="https://github.com/Rionlyu/rionlyu-tech-blog" \
      org.opencontainers.image.licenses="Apache-2.0"
COPY --from=build --chown=100:101 /data/ /data/
COPY --from=build --chown=100:101 /config/ /config/
COPY --from=build /out/caddy /usr/bin/caddy
COPY deploy/Caddyfile /etc/caddy/Caddyfile
COPY LICENSES/Apache-2.0.txt /usr/share/licenses/caddy/Apache-2.0.txt
ENV XDG_CONFIG_HOME=/config \
    XDG_DATA_HOME=/data
VOLUME ["/config", "/data"]
USER 100:101
EXPOSE 80 443 443/udp
ENTRYPOINT ["/usr/bin/caddy"]
CMD ["run", "--config", "/etc/caddy/Caddyfile", "--adapter", "caddyfile"]
