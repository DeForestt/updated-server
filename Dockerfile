# The AFlat toolchain (compiler + stdlib) comes from the sandbox image,
# which the aflat repo's Sandbox Release workflow rebuilds and pushes on
# every merge to aflat main. The server image no longer compiles AFlat
# from scratch, so deploys only build the server itself.
FROM deforestt/aflat-sandbox:latest AS toolchain

# Use the latest Ubuntu image
FROM ubuntu:latest

# Install dependencies (runtime + linking only; no compiler build tools)
RUN apt-get update && apt-get install -y \
    gcc \
    libc6-dev \
    bash \
    sudo \
    curl \
    ca-certificates \
    docker.io \
    && rm -rf /var/lib/apt/lists/*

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

# Build the project with the prebuilt aflat
RUN aflat build

# Set the entry point to run the Aflat project
ENTRYPOINT ["/usr/local/bin/docker-entrypoint.sh"]
CMD []
