FROM --platform=$TARGETPLATFORM golang:alpine AS builder
ARG TARGETOS
ARG TARGETARCH

WORKDIR /app

ADD assets /app/assets
ADD templates /app/templates
ADD videos /app/videos
ADD main.go /app/
ADD go.mod /app/
ADD go.sum /app/

RUN apk add --no-cache file

RUN GOOS=${TARGETOS} GOARCH=${TARGETARCH} go build -o streamer main.go
RUN file streamer

FROM --platform=$TARGETPLATFORM scratch

WORKDIR /app
COPY --from=builder /app/streamer /app/streamer
COPY --from=builder /app/assets /app/assets
COPY --from=builder /app/templates /app/templates
COPY --from=builder /app/videos /app/videos

ENV SERVER_PORT=8080
ENV SERVER_HOST=0.0.0.0

ENTRYPOINT ["/app/streamer"]