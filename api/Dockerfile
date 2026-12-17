# Ảnh dev cho API: Node 22 + Python 3.12 + Tesseract (API gọi bộ quét bằng `python -m`).
# Mã nguồn được mount từ docker-compose.yml, ảnh chỉ chứa thư viện. Build context = thư mục gốc repo.
FROM node:22-trixie-slim AS node

FROM python:3.12-slim-trixie

# libgl1 + libglib: OpenCV cần; openssl: Prisma cần
RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        tesseract-ocr tesseract-ocr-eng libgl1 libglib2.0-0t64 libstdc++6 openssl \
    && rm -rf /var/lib/apt/lists/*

COPY --from=node /usr/local/bin/node /usr/local/bin/node
COPY --from=node /usr/local/lib/node_modules /usr/local/lib/node_modules
RUN ln -s ../lib/node_modules/npm/bin/npm-cli.js /usr/local/bin/npm \
    && ln -s ../lib/node_modules/npm/bin/npx-cli.js /usr/local/bin/npx

ENV PYTHONDONTWRITEBYTECODE=1

COPY scanner/requirements.txt /tmp/requirements.txt
RUN pip install --no-cache-dir -r /tmp/requirements.txt

WORKDIR /app/api
COPY api/package.json api/package-lock.json api/tsconfig.json api/prisma7.config.ts ./
COPY api/prisma ./prisma
# postinstall chạy `prisma generate`: chỉ cần DATABASE_URL có giá trị, không kết nối
RUN DATABASE_URL=postgresql://build:build@localhost:5432/build npm ci

EXPOSE 4000
CMD ["npm", "run", "dev"]
