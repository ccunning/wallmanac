FROM node:24-alpine

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY server.js calendars.js customEvents.js googleTasks.js buildInfo.js ./
COPY public ./public

# Holds the Google Tasks refresh token; docker-compose bind-mounts over it.
RUN mkdir -p /app/data

# Populated by the build pipeline (see Makefile / .github/workflows).
# Kept after COPY/RUN so changing REVISION/CREATED doesn't bust the npm ci cache.
ARG VERSION=dev
ARG REVISION=unknown
ARG CREATED

LABEL org.opencontainers.image.title="wallmanac" \
      org.opencontainers.image.description="Self-hosted wall calendar display: Google Calendar and ICS feeds, keyword styling rules, and Google Tasks on a full-screen dashboard." \
      org.opencontainers.image.source="https://github.com/ccunning/wallmanac" \
      org.opencontainers.image.licenses="MIT" \
      org.opencontainers.image.version="${VERSION}" \
      org.opencontainers.image.revision="${REVISION}" \
      org.opencontainers.image.created="${CREATED}"

ENV BUILD_REVISION="${REVISION}"

EXPOSE 3000

CMD ["node", "server.js"]
