FROM node:22-alpine AS web-builder

WORKDIR /app/web

COPY web/package.json web/package-lock.json ./
RUN npm ci

COPY web/ ./
RUN npm run build

FROM golang:1.26.0 AS builder

WORKDIR /app

COPY go.mod go.sum ./
RUN go mod download

COPY . .
COPY --from=web-builder /app/web/dist ./web/dist
RUN \
  CGO_ENABLED=0 go build -o gateway ./cmd/gateway && \
  CGO_ENABLED=0 go build -o journal ./cmd/journal

FROM scratch AS gateway
COPY --from=builder /app/gateway /gateway
EXPOSE 8080
CMD ["/gateway"]

FROM scratch AS journal
COPY --from=builder /app/journal /journal
EXPOSE 50052
CMD ["/journal"]

