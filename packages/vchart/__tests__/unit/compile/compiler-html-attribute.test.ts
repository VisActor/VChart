import { Compiler } from '../../../src/compile/compiler';
import { createDiv, removeDom } from '../../util/dom';

describe('Compiler html/react option safety', () => {
  let container: HTMLElement;

  beforeEach(() => {
    container = createDiv();
  });

  afterEach(() => {
    removeDom(container);
    delete (Object.prototype as any).enableHtmlAttribute;
    delete (Object.prototype as any).ReactDOM;
    delete (Object.prototype as any).renderHooks;
  });

  it('does not forward inherited Object.prototype html/react options to stage', () => {
    const createStage = jest.fn((_params: any) => ({
      enableIncrementalAutoRender: jest.fn(),
      setTheme: jest.fn(),
      defaultLayer: { appendChild: jest.fn() },
      pluginService: { findPluginsByName: jest.fn(() => []) },
      hooks: {
        beforeRender: { tap: jest.fn() },
        afterRender: { tap: jest.fn() }
      },
      window: {
        getNativeHandler: () => ({ nativeCanvas: document.createElement('canvas') })
      },
      release: jest.fn()
    }));

    (Object.prototype as any).enableHtmlAttribute = true;
    (Object.prototype as any).ReactDOM = { render: jest.fn() };
    (Object.prototype as any).renderHooks = { enableHtmlAttribute: true };

    const compiler = new Compiler({ dom: container }, {
      mode: 'desktop-browser',
      interactive: false,
      supportsTouchEvents: false,
      app: { createStage, release: jest.fn() } as any
    } as any);

    compiler.initView();

    expect(createStage).toHaveBeenCalledTimes(1);
    const stageParams = createStage.mock.calls[0][0];
    expect(stageParams.enableHtmlAttribute).toBeUndefined();
    expect(stageParams.ReactDOM).toBeUndefined();
  });

  it('forwards explicit own enableHtmlAttribute option to stage', () => {
    const createStage = jest.fn((_params: any) => ({
      enableIncrementalAutoRender: jest.fn(),
      setTheme: jest.fn(),
      defaultLayer: { appendChild: jest.fn() },
      pluginService: { findPluginsByName: jest.fn(() => []) },
      hooks: {
        beforeRender: { tap: jest.fn() },
        afterRender: { tap: jest.fn() }
      },
      window: {
        getNativeHandler: () => ({ nativeCanvas: document.createElement('canvas') })
      },
      release: jest.fn()
    }));

    const compiler = new Compiler({ dom: container }, {
      mode: 'desktop-browser',
      interactive: false,
      supportsTouchEvents: false,
      enableHtmlAttribute: true,
      app: { createStage, release: jest.fn() } as any
    } as any);

    compiler.initView();

    expect(createStage).toHaveBeenCalledTimes(1);
    const stageParams = createStage.mock.calls[0][0];
    expect(stageParams.enableHtmlAttribute).toBe(true);
  });
});
