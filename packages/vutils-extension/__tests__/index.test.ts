import { setProperty } from '../src/utils/object';

describe('VUtils Extension', () => {
  afterEach(() => {
    delete (Object.prototype as any).polluted;
    delete (Object.prototype as any).enableHtmlAttribute;
  });

  it('for test.', () => {
    const a = 1;
    expect(a).toBe(1);
  });

  it('setProperty ignores unsafe prototype pollution paths', () => {
    const target: any = {};

    setProperty(target, ['__proto__', 'polluted'], true);
    setProperty(target, ['constructor', 'prototype', 'enableHtmlAttribute'], true);
    setProperty(target, ['nested', '__proto__', 'polluted'], true);
    setProperty(target, ['safe', 'value'], 42);

    expect(({} as any).polluted).toBeUndefined();
    expect(({} as any).enableHtmlAttribute).toBeUndefined();
    expect(target.safe).toEqual({ value: 42 });
  });
});
