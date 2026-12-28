FROM node:24-trixie-slim
RUN apt-get update && apt-get install -y --no-install-recommends poppler-utils libvips-tools fonts-liberation && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY server.ts check.ts ./
USER node
# Draws a sample first: a version that can't make pictures never goes live
RUN node check.ts
CMD ["node", "server.ts"]
