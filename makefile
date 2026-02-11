DOCKER=docker.io/rezareza
GITHUB=ghcr.io/frozenprocess
IMAGE ?= $(GITHUB)/kubernetes-qos-demo
VERSION ?= v0.0.1

ARCH := $(shell uname -m)
ifeq ($(ARCH),x86_64)
	ARCH = amd64
else ifeq ($(ARCH),aarch64)
	ARCH = arm64
else ifeq ($(ARCH),arm64)
	ARCH = arm64
else
	$(error Unsupported architecture: $(ARCH))
endif

.PHONY: build
build:
	docker buildx build --platform linux/arm64 --tag $(IMAGE):$(VERSION)-arm64 .
	docker buildx build --platform linux/amd64 --tag $(IMAGE):$(VERSION)-amd64 .
.PHONY: local-push
local-push:
	docker tag $(IMAGE):$(VERSION)-$(ARCH) $(IMAGE):latest
	kind load docker-image $(IMAGE):latest
.PHONY: local-deploy
local-deploy:
	kubectl delete -f manifests/pods.yaml || true
	kubectl create -f manifests/
.PHONY: push
push:
	docker buildx build \
	--platform linux/amd64,linux/arm64 \
	-t $(IMAGE):latest \
	--push .

.PHONY: publish
publish: build push
.PHONY: run
run:
	docker run -it --rm -p 8080:8080 $(IMAGE):$(VERSION)