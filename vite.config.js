import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// GitHub Pages 網址為 https://<帳號>.github.io/chess/，所以 base 要設成 repo 名稱
export default defineConfig({
  base: '/chess/',
  plugins: [react()],
})
