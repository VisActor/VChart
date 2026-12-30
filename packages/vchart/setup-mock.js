global.__DEV__ = true;
global.__VERSION__ = true;

// jest-electron 复用窗口。每个文件重载模块前，同时释放引用上一轮构造函数的图表和渲染注册表。
delete globalThis[Symbol.for(`@visactor/vchart/factory-registry@${global.__VERSION__}`)];
delete globalThis[Symbol.for('visactor.vrender.sharedAppRegistry')];
for (const key of Object.getOwnPropertySymbols(globalThis)) {
  if (Symbol.keyFor(key)?.startsWith('@visactor/vrender-core/')) {
    delete globalThis[key];
  }
}
