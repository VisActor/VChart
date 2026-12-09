import { Brush } from '../../../src/component/brush/brush';
test('clears all brush state before releasing any region container', () => {
  const brush = Object.create(Brush.prototype) as any;
  const children = [0, 1, 2].map(() => ({ removeAllChild: jest.fn() }));
  brush._brushComponents = children.map(child => {
    const component = { children: [child], releaseBrushEvents: jest.fn(), removeAllChild: jest.fn() };
    component.removeAllChild.mockImplementation(() => {
      component.children = [];
    });
    return component;
  });
  brush._itemMap = {};
  brush._linkedItemMap = {};
  brush._spec = {};
  brush.getContainer = () => ({ removeChild: jest.fn() });
  expect(() => brush.clear()).not.toThrow();
  children.forEach(child => expect(child.removeAllChild).toHaveBeenCalledTimes(1));
  expect(brush._brushComponents).toBeNull();
});

test('updates every region range and resets shared brush state once', () => {
  const brush = Object.create(Brush.prototype) as any;
  brush._spec = {};
  brush._relativeRegions = [1, 2, 3];
  brush._brushComponents = brush._relativeRegions.map(() => ({
    setAttributes: jest.fn(),
    children: [{ removeAllChild: jest.fn() }]
  }));
  brush._getBrushInteractiveAttr = (region: number) => ({ xRange: [0, region] });
  brush._initItemMap = jest.fn();
  brush._itemMap = {};
  brush._linkedItemMap = {};

  brush._updateBrushComponents();

  brush._brushComponents.forEach((component: any, index: number) => {
    expect(component.setAttributes).toHaveBeenCalledWith(expect.objectContaining({ xRange: [0, index + 1] }));
    expect(component.children[0].removeAllChild).toHaveBeenCalledTimes(1);
  });
  expect(brush._initItemMap.mock.calls).toEqual([
    [brush._itemMap, brush._outOfBrushElementsMap, ''],
    [brush._linkedItemMap, brush._linkedOutOfBrushElementsMap, '']
  ]);
});
