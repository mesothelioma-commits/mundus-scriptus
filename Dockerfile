# Mundus Scriptus shared on the network, with no window: for a home server or NAS.
#
#   docker build -t mundus-scriptus .
#   docker run -d --name mundus --network host -v mundus-data:/data \
#     -e MS_PASSWORD='a long password' mundus-scriptus
#
# Then open http://<server address>:47822 in a browser. See README, "Sharing on the network".
# --network host lets the app see each browser's real address, which home network mode
# (MS_MODE=lan, the default) needs to turn away devices outside your network. With -p port
# mapping, Docker may show every connection as coming from its own private address.

FROM node:22-bookworm-slim AS build
ENV ELECTRON_SKIP_BINARY_DOWNLOAD=1 CI=true
RUN npm install -g --silent pnpm@10.17.1
WORKDIR /src
COPY . .
RUN pnpm install --frozen-lockfile && pnpm build:host

FROM node:22-bookworm-slim
WORKDIR /app
COPY --from=build /src/packages/server/dist/cli.cjs ./cli.cjs
COPY --from=build /src/packages/ui/dist ./ui
RUN mkdir -p /data && chown node:node /data
ENV MS_DATA_DIR=/data MS_WORLDS_DIR=/data/worlds MS_UI_DIR=/app/ui MS_MODE=lan MS_PORT=47822 \
    NODE_NO_WARNINGS=1
VOLUME /data
EXPOSE 47822
USER node
CMD ["node", "cli.cjs"]
