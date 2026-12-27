import { assertionError } from '../../../assertions.mjs';
import { verifyRendered, verifySpec } from '../../../helpers.mjs';

/** 样本均值为 12，方差为 4，标准差为 2。非零均值能检出漏减均值的错误。 */
export default {
  createSpec() {
    return {
      type: 'line',
      data: { values: [10, 12, 14].map((value, index) => ({ x: String(index), value })) },
      xField: 'x',
      yField: 'value',
      markLine: [{ y: 'variance' }, { y: 'standardDeviation' }]
    };
  },
  async verify(page) {
    await verifySpec(page, this.createSpec());
    await verifyRendered(page, 'mark-line');
    // 以实际坐标轴校验两条线的位置，避免只验证配置或图元数量。
    const ok = await page.evaluate(() => {
      const model = window.__visualChart.getChart();
      const series = model.getAllSeries()[0];
      const markers = model.getComponentsByKey('markLine');
      return [4, 2].every((value, index) => {
        const y = series.getYAxisHelper().dataToPosition([value]) + series.getRegion().getLayoutStartPoint().y;
        return Math.abs(markers[index]._markerComponent.attribute.points[0].y - y) < 0.01;
      });
    });
    if (!ok) {
      throw assertionError('标注线应分别位于样本方差 4 和标准差 2');
    }
  }
};
