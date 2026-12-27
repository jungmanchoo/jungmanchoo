/** 서버를 켤 때 한 번 읽는 설정. */
export abstract class Env {
  abstract readonly port: number;
  abstract readonly webOrigin: string;
  abstract readonly databaseUrl: string;
  abstract readonly bodyServerUrl: string;
  /** 3D 옷 파일의 목록. 비어 있으면 3D가 없는 것으로 답한다. */
  abstract readonly modelsFile: string;
}

/** 값이 틀리면 서버를 켜지 않고 어느 값이 틀렸는지 알린다. */
export function readEnv(env: NodeJS.ProcessEnv): Env {
  const port = Number(env.PORT || 4000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`PORT는 1부터 65535까지의 정수여야 합니다: ${env.PORT}`);
  }
  const webOrigin = env.WEB_ORIGIN || "http://localhost:3000";
  if (!URL.canParse(webOrigin) || new URL(webOrigin).origin !== webOrigin) {
    throw new Error(`WEB_ORIGIN은 http://localhost:3000처럼 끝에 / 없이 적어야 합니다: ${webOrigin}`);
  }
  const bodyServerUrl = env.BODY_SERVER_URL || "http://localhost:8000";
  if (!URL.canParse(bodyServerUrl) || new URL(bodyServerUrl).origin !== bodyServerUrl) {
    throw new Error(`BODY_SERVER_URL은 http://localhost:8000처럼 끝에 / 없이 적어야 합니다: ${bodyServerUrl}`);
  }
  const databaseUrl = env.DATABASE_URL ?? "";
  // 비밀번호가 들어 있으니 틀린 값을 오류에 적지 않는다.
  if (!/^postgres(ql)?:\/\//.test(databaseUrl)) {
    throw new Error("DATABASE_URL이 없거나 postgresql://로 시작하지 않습니다. api/.env를 확인하세요.");
  }
  return { port, webOrigin, databaseUrl, bodyServerUrl, modelsFile: env.MODELS_FILE ?? "" };
}
