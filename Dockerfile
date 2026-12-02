FROM node:26-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package.json server.js ./
COPY src ./src
COPY public ./public
# 데이터(DB와 사진)는 볼륨으로 /app/data 에 둔다.
RUN mkdir -p /app/data && chown -R node:node /app/data
USER node
ENV DATA_DIR=/app/data PORT=3000
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/me').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]
