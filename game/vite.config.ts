import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  plugins: [{
    name: 'game-build-id',
    apply: 'build',
    transformIndexHtml() {
      return [{ tag: 'meta', attrs: { name: 'game-build', content: Date.now().toString(36) }, injectTo: 'head' }]
    },
  }],
  build: {
    // Keep the WebGL engine cacheable across gameplay updates.
    chunkSizeWarningLimit: 620,
    rollupOptions: { output: { manualChunks: { three: ['three'] } } },
  },
})
