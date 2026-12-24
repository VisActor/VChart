import VChart from '../../../../src';
import { createDiv, removeDom } from '../../../util/dom';

const rows = (xs: (number | string)[]) => xs.map((x, i) => ({ x, y: i + 1 }));

describe('数据筛选组件更新回归', () => {
  let chart: VChart;
  let dom: HTMLElement;
  const series = () => chart.getChart().getAllSeries()[0];
  const visible = () =>
    series()
      .getViewData()
      .latestData.map((d: any) => d.x);
  const component = (type = 'dataZoom'): any =>
    chart
      .getChart()
      .getAllComponents()
      .find(c => c.type === type);
  const create = (values: (number | string)[], window: any, type = 'dataZoom', band = false, fields?: any) => {
    chart = new VChart(
      {
        type: band ? 'bar' : 'scatter',
        animation: false,
        data: { id: 'data', values: rows(values), fields },
        xField: 'x',
        yField: 'y',
        // 固定两轴，防止重新布局偶然刷新组件、掩盖数据更新路径的遗漏。
        axes: [
          band
            ? { id: 'x', orient: 'bottom', type: 'band' }
            : { id: 'x', orient: 'bottom', type: 'linear', nice: false, zero: false, min: 0, max: 100 },
          { orient: 'left', min: 0, max: 10 }
        ],
        [type]: [{ orient: 'bottom', ...(window.field ? {} : { axisId: 'x' }), ...window }]
      } as any,
      { dom, animation: false }
    );
    chart.renderSync();
  };
  beforeEach(() => {
    dom = createDiv();
  });
  afterEach(() => {
    chart?.release();
    removeDom(dom);
  });

  it.each([
    ['percent', { start: 0.2, end: 0.4 }],
    ['value', { startValue: 20, endValue: 40 }],
    ['unbound value', { field: 'x', valueField: 'y', startValue: 20, endValue: 40 }]
  ])('清空 %s 窗口时同步预览与手柄，并能再次回填', (_label, window) => {
    const xs = [0, 20, 40, 60, 80, 100];
    create(xs, window);
    const zoom = component();
    const graphic = zoom.getVRenderComponents()[0];
    expect(graphic.find((g: any) => g.name === 'previewLine', true).attribute.points.length).toBeGreaterThan(2);
    chart.updateDataSync('data', []);
    expect(visible()).toEqual([]);
    expect([graphic.attribute.start, graphic.attribute.end]).toEqual([zoom._start, zoom._end]);
    for (const name of ['previewLine', 'previewArea', 'selectedPreviewLine', 'selectedPreviewArea']) {
      const node = graphic.find((g: any) => g.name === name, true);
      expect(!node || node.attribute.visible === false || node.attribute.points.length === 0).toBe(true);
    }
    chart.updateDataSync('data', rows(xs));
    expect(visible()).toEqual([20, 40]);
    const preview = graphic.find((g: any) => g.name === 'previewLine', true);
    expect(preview.attribute.visible).not.toBe(false);
    expect(preview.attribute.points.length).toBeGreaterThan(2);
  });

  it.each(['dataZoom', 'scrollBar'])('%s 首次渲染即应用暂缺分类的值窗口', type => {
    create(['A', 'D'], { startValue: 'B', endValue: 'C', filterMode: 'filter' }, type, true);
    expect(visible()).toEqual([]);
    chart.updateDataSync('data', rows(['A', 'D']));
    expect(visible()).toEqual([]);
    chart.updateDataSync('data', rows(['A', 'B', 'C', 'D']));
    expect(visible()).toEqual(['B', 'C']);
  });

  it.each(['dataZoom', 'scrollBar'])('%s 随字段统计类型变化重建比例尺', type => {
    create([], { field: 'x', valueField: 'y', start: 0, end: 0.25 }, type, false, {
      x: { lockStatisticsByDomain: true, domain: [] }
    });
    expect(component(type).stateScale.type).toBe('band');
    chart.updateFullDataSync({
      id: 'data',
      values: rows([0, 50, 100, 1000]),
      fields: { x: { lockStatisticsByDomain: false } }
    });
    expect(component(type).stateScale.type).toBe('linear');
    expect(component(type).stateScale.domain()).toEqual([0, 1000]);
    expect(visible()).toEqual([0, 50, 100]);
  });

  describe.each(['dataZoom', 'scrollBar'])('%s 原始 DataView 更新', type => {
    it.each([
      ['percent', { start: 0, end: 0.25 }, [0, 50, 100], [0, 0.25]],
      ['value', { startValue: 20, endValue: 80 }, [50], [0.02, 0.08]]
    ])('同步 %s 窗口的数据域、筛选结果与组件范围', (_label, window, expected, range) => {
      create([0, 20, 40, 60, 80, 100], { field: 'x', valueField: 'y', ...window }, type);
      series()
        .getRawData()
        .parseNewData(rows([0, 50, 100, 1000]));
      expect(component(type).stateScale.domain()).toEqual([0, 1000]);
      expect(visible()).toEqual(expected);
      const attrs = component(type).getVRenderComponents()[0].attribute;
      const actual = type === 'dataZoom' ? [attrs.start, attrs.end] : attrs.range;
      expect(actual[0]).toBeCloseTo((range as number[])[0]);
      expect(actual[1]).toBeCloseTo((range as number[])[1]);
    });
  });
});
