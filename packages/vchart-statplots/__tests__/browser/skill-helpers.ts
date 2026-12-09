import { Page, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { pathToFileURL } from 'url';
import { createHash, randomUUID } from 'crypto';
export const repo = path.resolve(__dirname, '../../../..');
export const skillRoot = path.join(repo, 'skills/data-science-visualization');
export const artifacts = path.join(repo, '.vchart-statplots/dsv');
export const python = process.env.DSV_PYTHON || 'python3';
export function generate(request: any, name = 'page') {
  const directory = path.join(artifacts, 'generated', name + '-' + randomUUID());
  fs.mkdirSync(directory, { recursive: true });
  const input = path.join(directory, 'request.json');
  fs.writeFileSync(input, JSON.stringify(request));
  execFileSync(python, [
    path.join(skillRoot, 'scripts/generate_visualization.py'),
    '--request',
    input,
    '--output',
    path.join(directory, 'out')
  ]);
  return path.join(directory, 'out/visualization.html');
}
// 在发布沙箱中只读取准备阶段的只读回执；同一 worker 复用已校验的字节。
function verifiedReleaseScripts(material: string) {
  const directory = path.join(material, 'published-inputs/.vchart-statplots/dsv/published');
  const manifest = JSON.parse(fs.readFileSync(path.join(directory, 'manifest.json'), 'utf8'));
  const { version } = JSON.parse(fs.readFileSync(path.join(skillRoot, 'release.json'), 'utf8'));
  if (manifest.cdnVerified !== true || manifest.version !== version) throw new Error('缺少当前版本的 CDN 核验回执');
  return [
    ['vchart', '@visactor/vchart'],
    ['statplots', '@visactor/vchart-statplots']
  ].map(([key, name]) => {
    const entry = manifest.files[key];
    const url = `https://unpkg.com/${name}@${version}/build/index.min.js`;
    const body = fs.readFileSync(path.join(directory, key + '.js'));
    const sha256 = createHash('sha256').update(body).digest('hex');
    if (entry?.package !== name || entry.url !== url || entry.sha256 !== sha256) {
      throw new Error('CDN 脚本身份或摘要不符 ' + name);
    }
    return { url, body, sha256, contentType: entry.contentType as string };
  });
}

let releaseScripts: ReturnType<typeof verifiedReleaseScripts>;
// 发布使用已核验的真实响应，常规 CI 的独立 HTML 用例继续直连 CDN。
export async function openGenerated(page: Page, html: string, cached = true) {
  const material = process.env.VCHART_BROWSER_INPUTS;
  if (material) {
    releaseScripts ??= verifiedReleaseScripts(material);
    for (const { url, body, contentType } of releaseScripts) {
      await page.route(url, route => route.fulfill({ body, contentType }));
    }
  } else if (cached) {
    execFileSync(process.execPath, [path.join(repo, 'packages/vchart-statplots/scripts/cache-published-umd.mjs')]);
    const manifest = JSON.parse(fs.readFileSync(path.join(artifacts, 'published/manifest.json'), 'utf8'));
    for (const entry of Object.values(manifest.files) as any[]) {
      await page.route(entry.url, route => route.fulfill({ path: entry.path, contentType: 'text/javascript' }));
    }
  }
  // 独立 HTML 必须由浏览器真实请求两个版本 URL，并核对浏览器收到的响应体。
  const responses = material && !cached ? releaseScripts.map(({ url }) => page.waitForResponse(url)) : [];
  await Promise.all([
    page.goto(pathToFileURL(html).href),
    ...responses.map(async (response, index) => {
      const bytes = await (await response).body();
      expect(createHash('sha256').update(bytes).digest('hex')).toBe(releaseScripts[index].sha256);
    })
  ]);
  await expect.poll(() => page.evaluate(() => (window as any).__DSV_STATUS__?.ready)).toBe(true);
}
export function tableRequest(charts: any[], controls: any = {}, records?: any[]) {
  return {
    version: 1,
    title: '交互数据探索',
    dataset: {
      source: {
        records: records || [
          { id: '001', x: 0, y: 0, alt: 10, group: 'A' },
          { id: '002', x: 1, y: 1, alt: 20, group: 'A' },
          { id: '003', x: 2, y: 4, alt: 30, group: 'B' },
          { id: '004', x: 4, y: 2, alt: 40, group: 'B' }
        ]
      },
      idColumn: 'id',
      columns: [
        { name: 'id', type: 'string' },
        { name: 'x', type: 'number', label: '年龄', unit: '岁' },
        { name: 'y', type: 'number', label: '收入', unit: '元' },
        { name: 'alt', type: 'number', label: '消费', unit: '元' },
        { name: 'group', type: 'string', label: '地区' }
      ]
    },
    charts,
    controls
  };
}
export function histogram() {
  return {
    id: 'hist',
    binding: { type: 'histogram', fields: { value: 'x' }, options: { title: '指标分布', binning: { binCount: 1 } } }
  };
}
export async function expectRendered(page: Page) {
  const charts = await page.evaluate(() => (window as any).__DSV_STATUS__.charts);
  expect(
    charts.every((chart: any) => chart.status === 'rendered'),
    JSON.stringify(charts)
  ).toBe(true);
}
export async function marks(page: Page, id: string) {
  return page.evaluate(id => {
    const canvas = document.querySelector(`#dsv-${id} canvas`)!.getBoundingClientRect();
    return (window as any).__DSV_CONTROLLERS__
      .get(id)
      .chart.getChart()
      .getAllSeries()
      .flatMap((series: any) =>
        series
          .getSeriesMark()
          .getGraphics()
          .map((g: any) => ({
            datum: g.context?.data?.[0],
            states: g.currentStates,
            x: canvas.x + (g.globalAABBBounds.x1 + g.globalAABBBounds.x2) / 2,
            y: canvas.y + (g.globalAABBBounds.y1 + g.globalAABBBounds.y2) / 2
          }))
      );
  }, id);
}
