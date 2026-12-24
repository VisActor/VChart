import VChart from '../../../../../src';
import { createDiv, removeDom } from '../../../../util/dom';

describe('轴软边界更新', () => {
  let chart: VChart;
  let dom: HTMLElement;
  const rows = (xs: number[]) => xs.map((x, i) => ({ x, y: i + 1 }));
  beforeEach(() => {
    dom = createDiv();
  });
  afterEach(() => {
    chart?.release();
    removeDom(dom);
  });

  it.each([
    ['softMin', 20, [23, 87], [20, 100]],
    ['softMax', 80, [13, 77], [0, 80]]
  ])('%s 失效后恢复两端 nice，重新生效时仍保留软边界', (key, bound, initial, initialDomain) => {
    chart = new VChart(
      {
        type: 'scatter',
        animation: false,
        data: { id: 'data', values: rows(initial as number[]) },
        xField: 'x',
        yField: 'y',
        axes: [
          {
            id: 'x',
            orient: 'bottom',
            type: 'linear',
            zero: false,
            nice: true,
            [key as string]: bound,
            tick: { tickCount: 5 }
          },
          { orient: 'left' }
        ],
        dataZoom: [{ axisId: 'x', orient: 'bottom', start: 0, end: 1 }]
      } as any,
      { dom, animation: false }
    );
    chart.renderSync();
    const axis: any = chart
      .getChart()
      .getAllComponents()
      .find(c => c.getSpec().id === 'x');
    const zoom: any = chart
      .getChart()
      .getAllComponents()
      .find(c => c.type === 'dataZoom');
    expect(axis.getScale().domain()).toEqual(initialDomain);
    chart.updateDataSync('data', rows([13, 87]));
    expect(axis.getScale().domain()).toEqual([0, 100]);
    expect(zoom.stateScale.domain()).toEqual([0, 100]);
    chart.updateDataSync('data', rows(initial as number[]));
    expect(axis.getScale().domain()).toEqual(initialDomain);
    // 主轴采样刻度可继续扩展非固定端；两种比例尺都必须恢复生效的软边界。
    expect(zoom.stateScale.domain()[key === 'softMin' ? 0 : 1]).toBe(bound);
  });
});
