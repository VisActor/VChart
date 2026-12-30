import { DataSet, DataView } from '@visactor/vdataset';
import { markerStandardDeviation, markerVariance } from '../../../src/data/transforms/aggregation';

test('marker variance and standard deviation are independent of the field mean', () => {
  const view = new DataView(new DataSet());
  view.parse([10, 12, 14].map(value => ({ value, constant: 10 })));

  expect(markerVariance([view], { field: 'value' })).toBe(4);
  expect(markerStandardDeviation([view], { field: 'value' })).toBe(2);
  expect(markerVariance([view], { field: 'constant' })).toBe(0);
});
