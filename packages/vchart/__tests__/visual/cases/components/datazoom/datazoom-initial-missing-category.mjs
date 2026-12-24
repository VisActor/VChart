/**
 * 验证目的：首次渲染就应用暂缺分类的值窗口，不能等下一次数据更新才筛选。
 * 图表类型：common，柱图和参考折线。关键配置：柱图数据 A/D，值窗口 B..C。
 * 场景条件：仅筛选第一系列，未筛选参考线保留 A/D 以对照分类位置。
 * 最终检查：柱图数据和图元均为空、参考线保留两点；截图检查首次渲染。
 * 覆盖边界：不执行数据更新，缺失分类的后续回填由单测覆盖。
 */
export default {
  createSpec() {
    return {
      type: 'common',
      animation: false,
      data: [
        {
          id: 'target',
          values: [
            { x: 'A', y: 6 },
            { x: 'D', y: 8 }
          ]
        },
        {
          id: 'reference',
          values: [
            { x: 'A', y: 2 },
            { x: 'D', y: 3 }
          ]
        }
      ],
      series: [
        { type: 'bar', dataId: 'target', xField: 'x', yField: 'y' },
        { type: 'line', dataId: 'reference', xField: 'x', yField: 'y', line: { style: { strokeDash: [4, 4] } } }
      ],
      axes: [
        { id: 'x', orient: 'bottom', type: 'band' },
        { orient: 'left', min: 0, max: 10 }
      ],
      dataZoom: [{ axisId: 'x', seriesIndex: 0, orient: 'bottom', startValue: 'B', endValue: 'C' }]
    };
  },
  async verify(page) {
    // 直接检查首次渲染，避免一次同数据更新修正旧实现后产生假通过。
    await page.evaluate(async () => {
      const { assertionError } = await import('/suite/assertions.mjs');
      const [target, reference] = window.__visualChart.getChart().getAllSeries();
      if (target.getViewData().latestData.length || target.getSeriesMark().getGraphics().length) {
        throw assertionError('首次渲染未应用暂缺分类的空筛选域');
      }
      if (
        JSON.stringify(reference.getViewData().latestData.map(d => d.x)) !== '["A","D"]' ||
        !reference.getSeriesMark().getGraphics().length
      ) {
        throw assertionError('未关联的参考系列不应被窗口筛除');
      }
    });
  }
};
