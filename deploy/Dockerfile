FROM node:22-alpine
# pg_dump and pg_restore must have the same main version as the database (16)
RUN apk add --no-cache postgresql16-client tini
WORKDIR /srv
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY src ./src
COPY migrations ./migrations
COPY public ./public
RUN mkdir -p /backups /offsite && chown node:node /backups /offsite
USER node
ENV NODE_ENV=production PORT=8080 BACKUP_DIR=/backups
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD wget -qO- http://127.0.0.1:8080/api/health >/dev/null || exit 1
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "src/server.js"]
