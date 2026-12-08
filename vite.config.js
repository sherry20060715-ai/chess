import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// GitHub Pages 網址為 https://<帳號>.github.io/chess/，所以 base 要設成 repo 名稱
export default defineConfig({
  base: '/chess/',
  // 建置時間，顯示在頁面底部，用來確認手機是否載入了最新版本
  define: {
    __BUILD_TIME__: JSON.stringify(
      new Date().toLocaleString('zh-TW', { timeZone: 'Asia/Taipei', hour12: false }),
    ),
  },
  plugins: [react()],
})
