# Use Ubuntu 22.04 (generally more reliable than Debian for Docker pulls)
FROM ubuntu:20.04

# Prevent interactive prompts during build
ENV DEBIAN_FRONTEND=noninteractive

# Update package lists and install dependencies in one layer
RUN apt-get update && apt-get install -y \
    build-essential \
    g++ \
    gcc \
    git \
    libcap-dev \
    pkg-config \
    make \
    coreutils \
    timeout \
    curl \
    python3 \
    nodejs \
    && rm -rf /var/lib/apt/lists/* \
    && apt-get clean

# Install isolate from source with cgroups support
RUN git clone https://github.com/ioi/isolate.git /tmp/isolate \
    && cd /tmp/isolate \
    && make CONFIG_FLAGS='--enable-cg' install \
    && rm -rf /tmp/isolate

# Create necessary directories with proper ownership
RUN mkdir -p /var/local/lib/isolate \
    && mkdir -p /sandbox \
    && chmod 755 /var/local/lib/isolate \
    && chmod 755 /sandbox

# Verify installations
RUN isolate --version \
    && g++ --version \
    && python3 --version \
    && node --version

# Set working directory
WORKDIR /sandbox

# Add health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
    CMD isolate --version || exit 1

# Keep container running
CMD ["tail", "-f", "/dev/null"]