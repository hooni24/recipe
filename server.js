// 서버 진입점. 환경변수를 읽어 DB와 폴더를 준비하고 서버를 띄운다.
import http from "node:http";
import { mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { openDb } from "./src/db.js";
import { createApp } from "./src/app.js";

export function loadConfig(env) {
  if (!env.PASSWORD) throw new Error("환경변수 PASSWORD(가족 공용 비밀번호)를 설정해 주세요.");
  if (!env.SESSION_SECRET || env.SESSION_SECRET.length < 32) {
    throw new Error("환경변수 SESSION_SECRET은 32자 이상이어야 해요. (openssl rand -hex 32)");
  }
  const port = env.PORT === undefined || env.PORT === "" ? 3000 : Number(env.PORT);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("환경변수 PORT가 올바르지 않아요.");
  return { port, dataDir: env.DATA_DIR || "./data", password: env.PASSWORD, secret: env.SESSION_SECRET };
}

function main() {
  const config = loadConfig(process.env);
  const root = dirname(fileURLToPath(import.meta.url));
  const dataDir = resolve(config.dataDir);
  const uploadDir = join(dataDir, "uploads");
  mkdirSync(uploadDir, { recursive: true });
  const db = openDb(join(dataDir, "recipes.db"));

  const server = http.createServer(
    createApp({ db, uploadDir, publicDir: join(root, "public"), password: config.password, secret: config.secret }),
  );
  server.listen(config.port, "0.0.0.0", () => console.log(`레시피북이 ${config.port} 포트에서 실행 중이에요.`));

  const stop = () => {
    server.close(() => {
      db.close();
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 5000).unref();
  };
  process.on("SIGTERM", stop);
  process.on("SIGINT", stop);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
