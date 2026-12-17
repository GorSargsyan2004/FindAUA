FROM node:22-bookworm-slim
ENV NODE_ENV=production PORT=5173 FINDAUA_HOST=0.0.0.0 FINDAUA_DATA_DIR=/app/data FINDAUA_SECURE_COOKIE=true FINDAUA_SIGNUP_MODE=closed
WORKDIR /app
COPY package.json ./
COPY server.mjs security.mjs create-admin.mjs backup.mjs restore-backup.mjs storage-audit.mjs preflight.mjs email-delivery-check.mjs check-backup.mjs prune-backups.mjs ./
COPY public ./public
RUN mkdir -p /app/data && chown -R node:node /app
USER node
EXPOSE 5173
CMD ["node", "server.mjs"]
