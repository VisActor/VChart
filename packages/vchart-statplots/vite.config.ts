import { defineConfig } from 'vite';
import path from 'path';
export default defineConfig(({ mode }) => ({
  publicDir: path.resolve(__dirname, '../vchart/build'),
  optimizeDeps: {
    include: ['@visactor/vutils'],
    ...(mode === 'test' && { entries: ['__tests__/browser/esm.html', 'examples/index.html'] })
  },
  server: {
    // 冻结检出的测试页面无需热更新，另一个 worker 首次加载 ESM 时也不能重载当前图表。
    ...(mode === 'test' && { hmr: false, watch: null }),
    host: '127.0.0.1',
    port: 4180,
    open: mode === 'test' ? false : '/examples/index.html',
    fs: { allow: [path.resolve(__dirname, '../..')] }
  }
}));
