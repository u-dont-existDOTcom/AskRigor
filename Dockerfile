FROM node:24.18.0-bookworm-slim@sha256:6f7b03f7c2c8e2e784dcf9295400527b9b1270fd37b7e9a7285cf83b6951452d AS build

WORKDIR /app
COPY package*.json ./
COPY apps ./apps
COPY packages ./packages
COPY protocols ./protocols
COPY project/PROJECT_INSTRUCTIONS.md ./project/PROJECT_INSTRUCTIONS.md
COPY project/FORUM_SIGNAL_MODULE.md ./project/FORUM_SIGNAL_MODULE.md
COPY integrations/gemini-spark/scout-youtube-for-askrigor-staged/SKILL.md ./integrations/gemini-spark/scout-youtube-for-askrigor-staged/SKILL.md
COPY docs/switches.json ./docs/switches.json
COPY tsconfig.base.json ./
RUN npm ci
RUN npm run build
RUN npm prune --omit=dev --no-audit --no-fund

FROM node:24.18.0-bookworm-slim@sha256:6f7b03f7c2c8e2e784dcf9295400527b9b1270fd37b7e9a7285cf83b6951452d AS runtime

WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/package*.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/apps ./apps
COPY --from=build /app/packages ./packages
COPY --from=build /app/protocols ./protocols
COPY --from=build /app/project/PROJECT_INSTRUCTIONS.md ./project/PROJECT_INSTRUCTIONS.md
COPY --from=build /app/project/FORUM_SIGNAL_MODULE.md ./project/FORUM_SIGNAL_MODULE.md
COPY --from=build /app/integrations/gemini-spark/scout-youtube-for-askrigor-staged/SKILL.md ./integrations/gemini-spark/scout-youtube-for-askrigor-staged/SKILL.md
COPY --from=build /app/docs/switches.json ./docs/switches.json

COPY scripts/read-research-error-log-maintainer.mts ./scripts/read-research-error-log-maintainer.mts

RUN apt-get update && apt-get install -y --no-install-recommends openssh-client && rm -rf /var/lib/apt/lists/*

USER node
EXPOSE 3000
CMD ["node", "apps/research-mcp/dist/index.js"]
