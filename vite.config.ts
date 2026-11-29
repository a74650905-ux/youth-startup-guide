import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// GitHub Pages 는 https://<아이디>.github.io/<저장소>/ 처럼 하위 경로에서 서비스된다.
// base 를 상대 경로('./')로 두면 어떤 저장소 이름으로 배포해도 자산 경로가 깨지지 않는다.
export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    sourcemap: false,
  },
})
