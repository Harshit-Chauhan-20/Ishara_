FROM node:22-bookworm-slim

WORKDIR /app

COPY package.json package-lock.json ./
COPY apps/backend/package.json apps/backend/package.json
COPY apps/storefront/package.json apps/storefront/package.json
RUN npm ci

COPY . .
RUN npm run build --workspace=@dtc/backend \
  && test -f apps/backend/.medusa/server/public/admin/index.html

CMD ["node", "apps/backend/vercel-server.js"]
