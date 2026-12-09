import { defineConfig } from 'vite';

export default defineConfig({
  // 相对路径，打包后 Electron 用 file:// 加载
  base: './',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'esnext',
    chunkSizeWarningLimit: 1500,
  },
});
