import { verifyRendered } from '../../../helpers.mjs';
import { interactionFrame } from '../../../interaction-helpers.mjs';

/**
 * 验证目的：数据越过软边界后恢复 nice，主轴与 DataZoom 独立状态域保持一致。
 * 图表类型：scatter。关键配置：x softMin=20、y softMax=80、nice、tickCount=5。
 * 场景条件：更新前两软边界生效，更新后数据域同时越过两边界。
 * 最终检查：两轴及 DataZoom 域均为 0–100，数据为更新后的两点；截图检查刻度。
 * 覆盖边界：不更改 spec，软边界重新生效由单测覆盖。
 */
export default {
  createSpec() {
    return {
      type: 'scatter',
      animation: false,
      data: {
        id: 'data',
        values: [
          { x: 23, y: 13 },
          { x: 87, y: 77 }
        ]
      },
      xField: 'x',
      yField: 'y',
      axes: [
        { id: 'x', orient: 'bottom', type: 'linear', softMin: 20, zero: false, nice: true, tick: { tickCount: 5 } },
        { id: 'y', orient: 'left', type: 'linear', softMax: 80, zero: false, nice: true, tick: { tickCount: 5 } }
      ],
      dataZoom: [{ axisId: 'x', orient: 'bottom', start: 0, end: 1 }]
    };
  },
  async exercise(page) {
    await page.evaluate(() =>
      window.__visualChart.updateDataSync('data', [
        { x: 13, y: 13 },
        { x: 87, y: 87 }
      ])
    );
    await interactionFrame(page);
  },
  async verify(page) {
    await page.evaluate(async () => {
      const { assertionError } = await import('/suite/assertions.mjs');
      const chart = window.__visualChart.getChart();
      const components = chart.getAllComponents();
      for (const id of ['x', 'y']) {
        const axis = components.find(c => c.getSpec().id === id);
        if (JSON.stringify(axis.getScale().domain()) !== '[0,100]') {
          throw assertionError('软边界失效后坐标轴未恢复两端 nice：' + id);
        }
      }
      const zoom = components.find(c => c.type === 'dataZoom');
      const actual = chart
        .getAllSeries()[0]
        .getViewData()
        .latestData.map(d => [d.x, d.y]);
      if (JSON.stringify(zoom.stateScale.domain()) !== '[0,100]' || JSON.stringify(actual) !== '[[13,13],[87,87]]') {
        throw assertionError('主轴与独立状态比例尺不一致，或未使用更新后的数据');
      }
    });
    await verifyRendered(page);
  }
};
