import { DataSet, dsvParser } from '@visactor/vdataset';
import { dataToDataView, updateDataViewInData } from '../../../src/data/initialize';
import { specTransform } from '../../../src/util/spec/transform';

describe('spec and data parser prototype pollution guard', () => {
  afterEach(() => {
    delete (Object.prototype as any).enableHtmlAttribute;
    delete (Object.prototype as any).polluted;
  });

  it('specTransform strips unsafe prototype keys', () => {
    const rawSpec = JSON.parse(
      '{"type":"bar","__proto__":{"polluted":true},"constructor":{"prototype":{"enableHtmlAttribute":true}}}'
    );

    const transformed = specTransform(rawSpec) as any;

    expect(transformed.type).toBe('bar');
    expect(Object.prototype.hasOwnProperty.call(transformed, '__proto__')).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(transformed, 'constructor')).toBe(false);
    expect(({} as any).enableHtmlAttribute).toBeUndefined();
    expect(({} as any).polluted).toBeUndefined();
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
});
