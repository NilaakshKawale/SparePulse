FROM node:24-slim AS build

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build

FROM node:24-slim AS runtime

WORKDIR /app
ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=4000

COPY package.json package-lock.json ./
COPY server ./server
COPY --from=build /app/dist ./dist

RUN mkdir -p /app/server/data

EXPOSE 4000

CMD ["node", "server/index.mjs"]
