# The base image can be overridden at build time (CI builds the base
# from the same PR and passes it in); deploys use the published default.
ARG SERVER_BASE=deforestt/aflat-server-base:latest

# The AFlat toolchain (compiler + stdlib) comes from the sandbox image,
# which the aflat repo's Sandbox Release workflow rebuilds and pushes on
# every merge to aflat main. The server image no longer compiles AFlat
# from scratch, so deploys only build the server itself.
FROM deforestt/aflat-sandbox:latest AS toolchain

# OS packages come from the CI-built base image (Dockerfile.base in this
# repo, published as deforestt/aflat-server-base) — this build runs no
# apt at all, because deploy builders cannot reliably reach the Ubuntu
# archives from inside a build step.
FROM ${SERVER_BASE}

# Copy the prebuilt AFlat toolchain from the sandbox image
ENV AFLAT_ROOT=/opt/aflat
COPY --from=toolchain /opt/aflat /opt/aflat
ENV PATH=${AFLAT_ROOT}/bin:$PATH
ENV AFLAT_PORTABLE_OUTPUT=1

# Prepare the project directory
RUN mkdir /project
WORKDIR /project

# Copy project files
COPY . .

COPY docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN chmod +x /usr/local/bin/docker-entrypoint.sh

# Expose port 8080 for the AFlat server
EXPOSE 8080

# Build the project with the prebuilt aflat (bin/ is gitignored, so a
# clean checkout has no output directory — create it first)
RUN mkdir -p bin && aflat build -j 2

# Set the entry point to run the Aflat project
ENTRYPOINT ["/usr/local/bin/docker-entrypoint.sh"]
CMD []
