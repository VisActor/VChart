import { escapeHTML } from './common';
// eslint-disable-next-line no-duplicate-imports
import type { CustomSymbolClass, IColor, IGradientColor, ILinearGradient } from '@visactor/vrender-core';
import { Symbol } from '@visactor/vrender-core/graphic/symbol';
import { GradientParser } from '@visactor/vrender-core/svg';
import { Bounds, isObject, isString } from '@visactor/vutils';
import type { ITooltipShapeActual } from '../../../../typings';

const toFiniteNumber = (value: unknown, fallback: number): number => {
  if (value === null || value === undefined || value === '') {
    return fallback;
  }
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
};

const sanitizeGradientId = (id?: string): string => {
  return String(id ?? '').replace(/[^a-zA-Z0-9_-]/g, '');
};

export function getSvgHtml(option: ITooltipShapeActual | undefined, gradientId?: string) {
  if (!option || !option.hasShape || !option.shapeType) {
    return '';
  }

  const styleString = `style="display:inline-block;vertical-align:middle;"`;
  const { shapeType, shapeStroke, shapeHollow = false, shapeFill } = option;
  const rawSize = toFiniteNumber(option.shapeSize, 8);
  const size = rawSize >= 0 ? rawSize : 8;
  const rawLineWidth = toFiniteNumber(option.shapeLineWidth, 0);
  const lineWidthNumber = rawLineWidth > 0 ? rawLineWidth : 0;
  const lineWidth = `${lineWidthNumber}px`;
  let fillString: string = 'currentColor';
  const getStroke = () => (shapeStroke ? escapeHTML(shapeStroke) : fillString);

  const sizeNumber = size;
  const createSymbol = (symbolType: string) => new Symbol({ symbolType, size: sizeNumber, fill: true });

  let symbol = createSymbol(shapeType);
  const parsedPath = symbol.getParsedPath();
  if (!parsedPath.path && parsedPath.pathStr) {
    symbol = createSymbol(parsedPath.pathStr);
  }

  let bounds;
  let path;
  if (symbol.getParsedPath().path) {
    const pathModel = symbol.getParsedPath().path;

    path = pathModel.toString();
    bounds = pathModel.bounds;
  } else if (parsedPath.isSvg && (parsedPath as unknown as CustomSymbolClass).svgCache) {
    path = (parsedPath as unknown as CustomSymbolClass).svgCache.map(s => s.path.toString()).join();
    bounds = (parsedPath as unknown as CustomSymbolClass).svgCache.reduce(
      (acc, cur) => acc.union(cur.path.bounds),
      new Bounds()
    );
  }
  if (!bounds) {
    return '';
  }
  const safePath = escapeHTML(path ?? '');
  let x = toFiniteNumber(bounds.x1, 0);
  let y = toFiniteNumber(bounds.y1, 0);
  let w = toFiniteNumber(bounds.width(), 0);
  let h = toFiniteNumber(bounds.height(), 0);

  // svg 不支持内描边，需要手动将描边空间预留在 viewBox 上
  if (lineWidthNumber > 0) {
    x -= lineWidthNumber / 2;
    y -= lineWidthNumber / 2;
    w += lineWidthNumber;
    h += lineWidthNumber;
  }
  const viewBox = `${x} ${y} ${w} ${h}`;

  const isFillGradientStr = GradientParser.IsGradientStr(shapeFill);

  if (!shapeFill || (isString(shapeFill) && !isFillGradientStr) || shapeHollow) {
    fillString = shapeHollow ? 'none' : shapeFill ? escapeHTML(shapeFill) : 'currentColor';
    return `
    <svg ${styleString} width="${size}" height="${size}" viewBox="${viewBox}">
      <path
        d="${safePath}"
        style="fill: ${fillString}; stroke: ${getStroke()}; stroke-width: ${lineWidth}"
      >
      </path>
    </svg>`;
  }

  const shapeFillObject = isFillGradientStr ? GradientParser.Parse(shapeFill) : isObject(shapeFill) ? shapeFill : null;

  if (shapeFillObject) {
    fillString = 'gradientColor' + sanitizeGradientId(gradientId);
    let gradient = '';
    const stops = ((shapeFillObject as IGradientColor).stops ?? [])
      .map(s => {
        const offset = escapeHTML(String(s.offset ?? ''));
        const color = escapeHTML(String(s.color ?? ''));
        return `<stop offset="${offset}" stop-color="${color}"/>`;
      })
      .join('');
    if ((shapeFillObject as IGradientColor).gradient === 'radial') {
      gradient = `<radialGradient id="${fillString}" cx="50%" cy="50%" r="50%" fx="0%" fy="0%">
      ${stops}
      </radialGradient>`;
    } else if ((shapeFillObject as IGradientColor).gradient === 'linear') {
      const x1 = toFiniteNumber((shapeFillObject as ILinearGradient).x0, 0) * 100;
      const y1 = toFiniteNumber((shapeFillObject as ILinearGradient).y0, 0) * 100;
      const x2 = toFiniteNumber((shapeFillObject as ILinearGradient).x1, 0) * 100;
      const y2 = toFiniteNumber((shapeFillObject as ILinearGradient).y1, 0) * 100;
      gradient = `<linearGradient id="${fillString}" x1="${x1}%" y1="${y1}%" x2="${x2}%" y2="${y2}%">
      ${stops}
      </linearGradient>`;
    }
    return `
    <svg ${styleString} width="${size}" height="${size}" viewBox="-0.5 -0.5 1 1">
      ${gradient}
      <path
        d="${safePath}"
        style="fill: url(#${fillString}); stroke: ${getStroke()}; stroke-width: ${lineWidth}"
      >
      </path>
    </svg>`;
  }

  return '';
}
