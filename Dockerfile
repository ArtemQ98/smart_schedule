FROM node:24-bookworm-slim AS ui
WORKDIR /build
COPY package*.json ./
RUN npm ci --no-audit --no-fund
COPY index.html vite.config.js ./
COPY src/ src/
RUN npm run build

FROM golang:1.27-alpine AS backend
WORKDIR /build
COPY go.mod go.sum ./
RUN go mod download
COPY *.go schema.sql seed.json demo.json ./
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /college .

FROM alpine:3.22
WORKDIR /app
COPY --from=backend /college ./college
COPY --from=ui /build/dist ./dist
USER 10001:10001
EXPOSE 8080
ENTRYPOINT ["/app/college"]
