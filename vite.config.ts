import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { offlineApp } from './build/offline.ts'

export default defineConfig(({ mode }) => ({
  base: mode === 'pages' ? '/plusminus/' : './',
  devtools: false,
  plugins: [react(), offlineApp()],
}))
