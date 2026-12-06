# Build stage
FROM node:22-slim AS builder
WORKDIR /app

COPY package.json package-lock.json* ./
RUN if [ -f package-lock.json ]; then npm ci --no-audit --no-fund; else npm install --no-audit --no-fund; fi

COPY . .
RUN npm run build

# Production stage (lean runtime, zero tsx/vite/build tools)
FROM node:22-slim AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000
ENV NODE_OPTIONS="--max-old-space-size=192 --optimize-for-size"

COPY package.json ./
RUN node -e 'const fs=require("fs");const p=JSON.parse(fs.readFileSync("package.json","utf8"));const min={name:p.name,private:true,type:"module",dependencies:{express:p.dependencies.express,"@google/genai":p.dependencies["@google/genai"],dotenv:p.dependencies.dotenv}};fs.writeFileSync("package.json",JSON.stringify(min,null,2));' \
  && npm install --omit=dev --no-audit --no-fund \
  && npm cache clean --force \
  && mkdir -p /app/data

COPY --from=builder /app/dist ./dist
COPY --from=builder /app/dist-server ./dist-server

EXPOSE 3000

CMD ["node", "--max-old-space-size=192", "--optimize-for-size", "dist-server/server.mjs"]
