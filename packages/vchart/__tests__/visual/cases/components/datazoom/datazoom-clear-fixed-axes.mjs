import { verifyRendered } from '../../../helpers.mjs';
import { interactionFrame } from '../../../interaction-helpers.mjs';

/**
 * 验证目的：固定轴域时清空数据也同步预览和手柄，不依赖重新布局。
 * 图表类型：scatter。关键配置：固定双轴、无关联轴的字段值窗口 20–40。
 * 场景条件：先清空并断言空数据中间态，再回填修改后的 y 值。
 * 最终检查：空预览、全范围手柄及回填后的筛选结果；截图验证恢复后的组件。
 * 覆盖边界：不模拟拖动；绑定轴和百分比模式由单测覆盖。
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
        { orient: 'bottom', type: 'linear', min: 0, max: 100, nice: false },
        { orient: 'left', min: 0, max: 12 }
      ],
      dataZoom: [{ orient: 'bottom', field: 'x', valueField: 'y', startValue: 20, endValue: 40 }]
    };
  },
  async exercise(page) {
    // 空数据的断言必须在回填前执行，否则布局和下一次更新会掩盖残留。
    await page.evaluate(async () => {
      const { assertionError } = await import('/suite/assertions.mjs');
      const chart = window.__visualChart;
      chart.updateDataSync('data', []);
      const zoom = chart
        .getChart()
        .getAllComponents()
        .find(c => c.type === 'dataZoom');
      const graphic = zoom.getVRenderComponents()[0];
      if (
        chart.getChart().getAllSeries()[0].getViewData().latestData.length ||
        graphic.attribute.start !== 0 ||
        graphic.attribute.end !== 1
      ) {
        throw assertionError('清空数据后筛选结果或组件手柄未同步');
      }
      for (const name of ['previewLine', 'previewArea', 'selectedPreviewLine', 'selectedPreviewArea']) {
        const node = graphic.find(g => g.name === name, true);
        if (node && node.attribute.visible !== false && node.attribute.points.length) {
          throw assertionError('固定轴清空后仍残留预览：' + name);
        }
      }
      chart.updateDataSync(
        'data',
        [0, 20, 40, 60, 80, 100].map((x, i) => ({ x, y: i + 5 }))
      );
    });
    await interactionFrame(page);
  },
  async verify(page) {
    await page.evaluate(async () => {
      const { assertionError } = await import('/suite/assertions.mjs');
      const chart = window.__visualChart;
      const actual = chart
        .getChart()
        .getAllSeries()[0]
        .getViewData()
        .latestData.map(d => [d.x, d.y]);
      const zoom = chart
        .getChart()
        .getAllComponents()
        .find(c => c.type === 'dataZoom');
      const graphic = zoom.getVRenderComponents()[0];
      const preview = graphic.find(g => g.name === 'previewLine', true);
      if (
        JSON.stringify(actual) !== '[[20,6],[40,7]]' ||
        Math.abs(graphic.attribute.start - 0.2) > 1e-8 ||
        Math.abs(graphic.attribute.end - 0.4) > 1e-8 ||
        preview?.attribute.visible === false ||
        preview?.attribute.points.length !== 8
      ) {
        throw assertionError('回填后窗口或完整预览未恢复');
      }
    });
    await verifyRendered(page);
  }
};
