import { DomTooltipHandler } from '../../../../src/plugin/components/tooltip-handler/dom-tooltip-handler';
import {
  TOOLTIP_CONTAINER_EL_CLASS_NAME,
  TOOLTIP_TITLE_CLASS_NAME
} from '../../../../src/plugin/components/tooltip-handler/constants';
import { createDiv, removeDom } from '../../../util/dom';

const createTooltipSpec = (spec: any) => ({
  className: 'vchart-tooltip',
  style: {
    shape: {},
    keyLabel: {},
    valueLabel: {}
  },
  ...spec
});

const createHandler = (spec: any, chartContainer?: HTMLElement) => {
  const handler = new DomTooltipHandler() as any;

  handler._component = {
    getSpec: () => createTooltipSpec(spec)
  };
  handler._chartOption = {
    getTheme: (): undefined => undefined
  };
  handler._chartContainer = chartContainer;
  handler._initStyle();

  return handler as DomTooltipHandler;
};

describe('DomTooltipHandler', () => {
  let container: HTMLElement;

  beforeEach(() => {
    container = createDiv();
  });

  afterEach(() => {
    removeDom(container);
  });

  it('falls back to chart container when tooltip parentElement is not a dom element', () => {
    const handler = createHandler(
      {
        parentElement: {}
      },
      container
    );

    expect(() => handler.initRootDom()).not.toThrow();
    expect(container.querySelector(`.${TOOLTIP_CONTAINER_EL_CLASS_NAME}`)).toBe(handler.getTooltipContainer());
    expect(container.querySelector('.vchart-tooltip')).toBe(handler.getRootDom());
  });

  it('creates tooltip container under an empty valid parentElement', () => {
    const parentElement = createDiv(container);
    const handler = createHandler({
      parentElement
    });

    handler.initEl();

    expect(parentElement.querySelector(`.${TOOLTIP_CONTAINER_EL_CLASS_NAME}`)).toBe(handler.getTooltipContainer());
  });

  it('renders title as text', () => {
    const handler = createHandler({}, container) as any;
    const title = '<img src=x onerror="alert(1)">';

    handler.initRootDom();
    handler._updateDomStringByCol({ title: { value: title }, content: [] });

    const titleDom = container.querySelector(`.${TOOLTIP_TITLE_CLASS_NAME}`);
    expect(titleDom.textContent).toBe(title);
    expect(titleDom.querySelector('img')).toBeNull();
  });

  it('sanitizes shapeSize, shapeFill, shapeStroke, shapeLineWidth and gradient fields in tooltip shape svg', () => {
    const handler = createHandler({}, container) as any;

    handler.initRootDom();
    handler._updateDomStringByCol({
      title: { value: 't' },
      content: [
        {
          hasShape: true,
          shapeType: 'circle',
          key: 'k',
          value: 'v',
          shapeSize: '8"><img src=x onerror="window.__xss=1">',
          shapeFill: 'red" onmouseover="window.__xss=2',
          shapeStroke: 'blue" onclick="window.__xss=3',
          shapeLineWidth: '2" onload="window.__xss=4'
        },
        {
          hasShape: true,
          shapeType: 'circle',
          key: 'g',
          value: 'v2',
          shapeSize: '10"><svg onload="window.__xss=5">',
          shapeFill: {
            gradient: 'linear',
            x0: '0" onload="window.__xss=6',
            y0: 0,
            x1: 1,
            y1: 1,
            stops: [{ offset: '0" onmouseover="window.__xss=7', color: 'red" onclick="window.__xss=8' }]
          }
        }
      ]
    });

    expect(container.querySelector('img')).toBeNull();
    const svgs = container.querySelectorAll('svg');
    expect(svgs.length).toBe(2);
    expect(svgs[0].getAttribute('width')).toBe('8');
    expect(svgs[0].getAttribute('height')).toBe('8');
    expect(svgs[0].querySelector('path')?.getAttribute('onmouseover')).toBeNull();
    expect(svgs[0].querySelector('path')?.getAttribute('onclick')).toBeNull();
    expect(svgs[0].querySelector('path')?.getAttribute('onload')).toBeNull();
    expect(svgs[1].getAttribute('width')).toBe('8');
    expect(svgs[1].getAttribute('onload')).toBeNull();
    const stop = svgs[1].querySelector('stop');
    expect(stop?.getAttribute('onmouseover')).toBeNull();
    expect(stop?.getAttribute('onclick')).toBeNull();
  });
});
