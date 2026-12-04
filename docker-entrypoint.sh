#!/bin/bash
set -euo pipefail

if [[ -n "${AFLAT_TAG:-}" ]]; then
  SANDBOX_IMAGE="deforestt/aflat-sandbox:${AFLAT_TAG:-latest}"
elif [[ -n "${AFLAT_SANDBOX_IMAGE:-}" ]]; then
  SANDBOX_IMAGE="$AFLAT_SANDBOX_IMAGE"
else
  SANDBOX_IMAGE="deforestt/aflat-sandbox:latest"
fi

cleanup_old_sandbox_images() {
  local repo="${SANDBOX_IMAGE%:*}"
  local keep_tag="${SANDBOX_IMAGE##*:}"
  local keep_image="${repo}:${keep_tag}"
  local keep_cached="${repo}:cached"

  local image_listing
  image_listing=$(docker image ls "$repo" | tail -n +2 || true)
  if [[ -z "${image_listing//[[:space:]]/}" ]]; then
    return
  fi

  while read -r repo_name tag _rest; do
    [[ -z "$repo_name" ]] && continue
    local ref="${repo_name}:${tag}"
    if [[ "$ref" == "$keep_image" || "$ref" == "$keep_cached" ]]; then
      continue
    fi
    if docker image rm -f "$ref" >/dev/null 2>&1; then
      echo "Removed stale sandbox image $ref"
    fi
  done <<<"$image_listing"
}

verify_sandbox_image() {
  docker run --rm "$SANDBOX_IMAGE" -c 'aflat --help >/dev/null 2>&1; code=$?; [ "$code" -eq 0 ] || [ "$code" -eq 1 ]'
}

pull_sandbox_image() {
  if command -v ionice >/dev/null 2>&1; then
    ionice -c3 nice -n 19 docker pull "$SANDBOX_IMAGE"
  else
    nice -n 19 docker pull "$SANDBOX_IMAGE"
  fi
}

mark_sandbox_ready() {
  docker image tag "$SANDBOX_IMAGE" "${SANDBOX_IMAGE%:*}:cached"
  cleanup_old_sandbox_images
  docker image prune -f >/dev/null 2>&1 || true
  echo "ready" > /project/tmp/aflat-sandbox-image.status
  echo "Sandbox image is ready"
}

start_dockerd() {
  mkdir -p /var/lib/docker /var/run
  dockerd --host=unix:///var/run/docker.sock --storage-driver=vfs > /var/log/dockerd.log 2>&1 &
  local pid=$!

  for _ in $(seq 1 30); do
    if docker info >/dev/null 2>&1; then
      return
    fi
    sleep 1
  done

  echo "Docker daemon failed to start" >&2
  wait "$pid"
}

reconcile_vfs_layer_dirs() {
  local vfs_dir="/var/lib/docker/vfs/dir"
  local layerdb="/var/lib/docker/image/vfs/layerdb"

  if [[ ! -d "$vfs_dir" ]]; then
    return
  fi

  # Stopped containers are Docker's to remove; let it, before judging which
  # layer directories are unreferenced. If anything is still around after
  # that, do not sweep underneath it.
  docker container prune -f >/dev/null 2>&1 || true
  if [[ -n "$(docker ps -aq 2>/dev/null)" ]]; then
    echo "Skipping sandbox layer reconciliation: containers still exist" >&2
    return
  fi

  if [[ ! -d "$layerdb" ]]; then
    echo "Skipping sandbox layer reconciliation: no layerdb at $layerdb" >&2
    return
  fi

  # The daemon records the on-disk directory name of every layer it tracks
  # in the layerdb: image layers under sha256/<chain-id>/cache-id, container
  # layers under mounts/<id>/cache-id. A directory under vfs/dir whose name
  # is neither a recorded cache-id nor a chain-id belongs to no image Docker
  # knows about -- debris from an operation that died before it registered
  # (or after it unregistered) its layer. Docker's own prune cannot see it:
  # in the Dec 3 incident the volume held 9.8G of these while
  # `docker system prune -af` reclaimed 0B.
  local referenced image_layer_refs cache_file
  referenced=$(mktemp)
  image_layer_refs=$(mktemp)
  {
    ls "$layerdb/sha256" 2>/dev/null
    for cache_file in "$layerdb/sha256"/*/cache-id; do
      if [[ -f "$cache_file" ]]; then
        cat "$cache_file"
        echo
      fi
    done
  } | sort -u >"$image_layer_refs" || true
  {
    cat "$image_layer_refs"
    for cache_file in "$layerdb/mounts"/*/cache-id; do
      if [[ -f "$cache_file" ]]; then
        cat "$cache_file"
        echo
      fi
    done
  } | sort -u >"$referenced" || true

  local image_count
  image_count=$(docker image ls -q 2>/dev/null | wc -l) || image_count=0
  if [[ ! -s "$image_layer_refs" && "$image_count" -gt 0 ]]; then
    echo "Skipping sandbox layer reconciliation: could not enumerate referenced image layers but $image_count image(s) exist" >&2
    rm -f "$referenced" "$image_layer_refs"
    return
  fi

  local removed=0 reclaimed=0 entry name size
  for entry in "$vfs_dir"/*; do
    [[ -d "$entry" ]] || continue
    name=$(basename "$entry")
    if grep -qx "$name" "$referenced"; then
      continue
    fi
    size=$(du -sb "$entry" 2>/dev/null | cut -f1) || size=""
    if rm -rf "$entry"; then
      removed=$((removed + 1))
      reclaimed=$((reclaimed + ${size:-0}))
    fi
  done
  rm -f "$referenced" "$image_layer_refs"

  if [[ "$removed" -gt 0 ]]; then
    echo "Reclaimed $reclaimed bytes from $removed orphaned layer directorie(s) under $vfs_dir"
  fi
}

ensure_sandbox_image_async() {
  mkdir -p /project/tmp
  if docker image inspect "$SANDBOX_IMAGE" >/dev/null 2>&1; then
    if verify_sandbox_image; then
      mark_sandbox_ready
    else
      echo "preparing" > /project/tmp/aflat-sandbox-image.status
      echo "Sandbox image is present but failed the aflat smoke test; pulling a fresh copy" >&2
      if docker image rm -f "$SANDBOX_IMAGE" >/dev/null 2>&1; then
        echo "Removed failed local sandbox image $SANDBOX_IMAGE"
      fi
      (
        set +e
        if pull_sandbox_image && verify_sandbox_image; then
          mark_sandbox_ready
        else
          echo "error" > /project/tmp/aflat-sandbox-image.status
          echo "Sandbox image refresh or smoke test failed" >&2
        fi
      ) &
      SANDBOX_PULL_PID=$!
      export SANDBOX_PULL_PID
    fi
    return
  fi

  echo "preparing" > /project/tmp/aflat-sandbox-image.status
  (
    set +e
    sleep 10

    if pull_sandbox_image && verify_sandbox_image; then
      mark_sandbox_ready
    else
      echo "error" > /project/tmp/aflat-sandbox-image.status
      echo "Sandbox image pull or smoke test failed" >&2
    fi
  ) &
  SANDBOX_PULL_PID=$!
  export SANDBOX_PULL_PID
}

# Start the web server immediately and let Docker startup happen behind it.
# The server owns sandbox readiness: it writes "preparing" to the status file
# at startup, runs its own background image preparation and refresh loop, and
# /sandbox/ready reports the file's state, so pages can serve while dockerd,
# the layer sweep, and the image smoke test are still running. Runs stay
# gated on the same "ready" verdict as before; it just lands while the site
# is already up instead of the site waiting on it. Before this reorder, a
# cold wake took ~20s to bind the port while Fly's proxy gave up on the
# waking request after ~8s of connection attempts.
(
  set +e
  start_dockerd
  echo "Docker volume state at startup:"
  df -h /var/lib/docker || true
  reconcile_vfs_layer_dirs
  ensure_sandbox_image_async
) &
cd /project
exec ./bin/a.out "$@" </dev/null
