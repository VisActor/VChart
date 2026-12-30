import { verifyRendered } from '../../../helpers.mjs';
import { interactionFrame } from '../../../interaction-helpers.mjs';

/**
 * 验证目的：ScrollBar 从空分类统计恢复数值统计时重建比例尺。
 * 图表类型：scatter。关键配置：显式 field、0–25% 窗口、空域统计锁。
 * 场景条件：先锁定空统计域，再回填非等距数值并解除统计锁。
 * 最终检查：band 切回 linear、完整状态域与三条筛选结果；截图检查散点和滑块。
 * 覆盖边界：不拖动滑块，直接 DataView 更新有独立用例。
 */
export default {
  createSpec() {
    return {
      type: 'scatter',
      animation: false,
      data: { id: 'data', values: [0, 20, 100].map((x, i) => ({ x, y: i + 1 })) },
      xField: 'x',
      yField: 'y',
      axes: [{ orient: 'bottom', type: 'linear', zero: false, nice: false }, { orient: 'left' }],
      scrollBar: [{ orient: 'bottom', field: 'x', start: 0, end: 0.25 }]
    };
  },
  async exercise(page) {
    await page.evaluate(async () => {
      const { assertionError } = await import('/suite/assertions.mjs');
      const chart = window.__visualChart;
      const bar = chart
        .getChart()
        .getAllComponents()
        .find(c => c.type === 'scrollBar');
      chart.updateFullDataSync({ id: 'data', values: [], fields: { x: { lockStatisticsByDomain: true, domain: [] } } });
      if (bar.stateScale.type !== 'band' || chart.getChart().getAllSeries()[0].getViewData().latestData.length) {
        throw assertionError('锁定空统计域后未切换到空分类窗口');
      }
      chart.updateFullDataSync({
        id: 'data',
        values: [0, 50, 100, 1000].map((x, i) => ({ x, y: i + 5 })),
        fields: { x: { lockStatisticsByDomain: false } }
      });
    });
    await interactionFrame(page);
  },
  async verify(page) {
    await page.evaluate(async () => {
      const { assertionError } = await import('/suite/assertions.mjs');
      const chart = window.__visualChart.getChart();
      const bar = chart.getAllComponents().find(c => c.type === 'scrollBar');
      const actual = chart
        .getAllSeries()[0]
        .getViewData()
        .latestData.map(d => [d.x, d.y]);
      if (
        bar.stateScale.type !== 'linear' ||
        JSON.stringify(bar.stateScale.domain()) !== '[0,1000]' ||
        JSON.stringify(actual) !== '[[0,5],[50,6],[100,7]]' ||
        JSON.stringify(bar.getVRenderComponents()[0].attribute.range) !== '[0,0.25]'
      ) {
        throw assertionError('数值回填后 ScrollBar 未按连续域应用原窗口');
      }
    });
    await verifyRendered(page);
  }
};
