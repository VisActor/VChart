import { DataSet, dsvParser } from '@visactor/vdataset';
import { VChart } from '../../../src/vchart-all';
import { dataToDataView, updateDataViewInData } from '../../../src/data/initialize';
import { functionTransform, specTransform } from '../../../src/util/spec/transform';
import { createDiv, removeDom } from '../../util/dom';

describe('spec and data parser prototype pollution guard', () => {
  afterEach(() => {
    delete (Object.prototype as any).enableHtmlAttribute;
    delete (Object.prototype as any).polluted;
  });

  it('specTransform and functionTransform strip __proto__ and keep own constructor/prototype', () => {
    const rawSpec = JSON.parse(
      '{"type":"bar","__proto__":{"polluted":true},"constructor":{"prototype":{"enableHtmlAttribute":true}},' +
        '"data":[{"id":"t","values":[{"prototype":"A","constructor":"B","value":10}]}]}'
    );

    const transformed = specTransform(rawSpec) as any;

    expect(transformed.type).toBe('bar');
    expect(Object.prototype.hasOwnProperty.call(transformed, '__proto__')).toBe(false);
    expect(transformed.constructor).toEqual({ prototype: { enableHtmlAttribute: true } });
    expect(({} as any).enableHtmlAttribute).toBeUndefined();
    expect(({} as any).polluted).toBeUndefined();

    const fnTransformed = functionTransform(rawSpec, { getFunction: () => undefined });
    expect(Object.prototype.hasOwnProperty.call(fnTransformed, '__proto__')).toBe(false);
    expect(fnTransformed.data[0].values).toEqual([{ prototype: 'A', constructor: 'B', value: 10 }]);
    expect(({} as any).polluted).toBeUndefined();
  });

  it('keeps own prototype data fields when global VChart functions are registered', () => {
    const container = createDiv();
    const fnName = 'reviewFormatTestFn';
    VChart.registerFunction(fnName, (v: any) => String(v));
    const chart = new VChart(
      {
        type: 'bar',
        data: [
          {
            id: 'table',
            values: [
              { prototype: 'A', value: 10 },
              { prototype: 'B', value: 20 }
            ]
          }
        ],
        xField: 'prototype',
        yField: 'value',
        animation: false
      },
      { dom: container }
    );

    try {
      chart.renderSync();
      const spec = chart.getSpec() as any;
      expect(spec.data[0].values).toEqual([
        { prototype: 'A', value: 10 },
        { prototype: 'B', value: 20 }
      ]);
    } finally {
      chart.release();
      VChart.unregisterFunction(fnName);
      removeDom(container);
    }
  });

  it('dataToDataView and updateDataViewInData strip unsafe keys from dsv parser options', () => {
    const dataSet = new DataSet();
    dataSet.registerParser('dsv', dsvParser);

    const parser = JSON.parse(
      '{"type":"dsv","options":{"delimiter":",",' +
        '"constructor":{"prototype":{"enableHtmlAttribute":true}},"__proto__":{"polluted":true}}}'
    );

    const dv = dataToDataView(
      {
        id: 'dsv-safe',
        values: 'x,y\nA,1\nB,2\n',
        parser
      } as any,
      dataSet
    );

    expect(dv.latestData.length).toBe(2);
    expect(({} as any).enableHtmlAttribute).toBeUndefined();
    expect(({} as any).polluted).toBeUndefined();

    updateDataViewInData(
      dv,
      {
        id: 'dsv-safe',
        values: 'x,y\nC,3\n',
        parser
      } as any,
      false
    );

    expect(dv.latestData.length).toBe(1);
    expect(({} as any).enableHtmlAttribute).toBeUndefined();
    expect(({} as any).polluted).toBeUndefined();
  });

  it('updateDataViewInData preserves non-plain custom parser options such as Date', () => {
    const dataSet = new DataSet();
    dataSet.registerParser('afterDate', (rows: any[], options: { after: Date }) =>
      rows.filter(row => row.time > options.after.getTime())
    );

    const view = dataToDataView({ id: 'table', values: [] }, dataSet);
    const cutoff = new Date('2026-01-01T00:00:00Z');

    updateDataViewInData(
      view,
      {
        id: 'table',
        values: [{ time: cutoff.getTime() - 1 }, { time: cutoff.getTime() + 1 }],
        parser: { type: 'afterDate', options: { after: cutoff } }
      } as any,
      false
    );

    expect(view.latestData).toEqual([{ time: cutoff.getTime() + 1 }]);
  });
});
