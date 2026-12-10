# Multi-arch friendly: builds natively on Apple Silicon (arm64) and deploys to Graviton Fargate
FROM node:20-alpine
WORKDIR /srv
COPY app/package.json ./
RUN npm install --omit=dev
COPY app/ ./
ENV PORT=3000
EXPOSE 3000
USER node
CMD ["node", "server.js"]
