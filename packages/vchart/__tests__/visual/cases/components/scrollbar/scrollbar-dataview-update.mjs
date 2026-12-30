import { verifyRendered } from '../../../helpers.mjs';
import { interactionFrame } from '../../../interaction-helpers.mjs';

/**
 * 验证目的：直接更新原始 DataView 也同步 ScrollBar 的值窗口及滑块位置。
 * 图表类型：scatter。关键配置：显式 field、值窗口 20–80、固定轴域。
 * 场景条件：parseNewData 将数值域从 0–100 扩到 0–1000。
 * 最终检查：仅保留 x=50、值锚点对应 2%–8%；截图检查筛选点和滑块。
 * 覆盖边界：不调用图表更新 API 或手动重新布局。
 */
export default {
  createSpec() {
    return {
      type: 'scatter',
      animation: false,
      data: { id: 'data', values: [0, 20, 40, 60, 80, 100].map((x, i) => ({ x, y: i + 1 })) },
      xField: 'x',
      yField: 'y',
      axes: [
        { orient: 'bottom', type: 'linear', min: 0, max: 100 },
        { orient: 'left', min: 0, max: 10 }
      ],
      scrollBar: [{ orient: 'bottom', field: 'x', startValue: 20, endValue: 80 }]
    };
  },
  async exercise(page) {
    await page.evaluate(() => {
      window.__visualChart
        .getChart()
        .getAllSeries()[0]
        .getRawData()
        .parseNewData([0, 50, 100, 1000].map((x, i) => ({ x, y: i + 5 })));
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
      const range = bar.getVRenderComponents()[0].attribute.range;
      if (
        JSON.stringify(bar.stateScale.domain()) !== '[0,1000]' ||
        JSON.stringify(actual) !== '[[50,6]]' ||
        Math.abs(range[0] - 0.02) > 1e-8 ||
        Math.abs(range[1] - 0.08) > 1e-8
      ) {
        throw assertionError('原始 DataView 更新后域、筛选结果或滑块未同步');
      }
    });
    await verifyRendered(page);
  }
};
