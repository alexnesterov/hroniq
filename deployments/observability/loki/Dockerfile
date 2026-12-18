FROM grafana/loki:3.7.11

# Официальный образ дистрибутив-less: только бинарник loki без shell и wget.
# busybox нужен для healthcheck в compose (wget http://127.0.0.1:3100/ready).
COPY --from=busybox:1.37.0-musl /bin/busybox /bin/busybox
