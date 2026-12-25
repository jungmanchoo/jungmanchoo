import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 실행에 필요한 파일만 모아서 배포 이미지를 작게 만든다.
  output: "standalone",
};

export default nextConfig;
