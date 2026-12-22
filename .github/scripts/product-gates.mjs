import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, symlink } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';

const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');

// 每个阶段只使用当前冻结检出的工具和配置；单测与产物测试分别枚举。
export async function productGates(root, repository) {
  const chart = repository === 'VisActor/VChart';
  if (!chart && repository !== 'VisActor/VRender') throw new Error('未知产品门禁');
  const slug = chart ? 'vchart' : 'vrender';
  const packages = join(root,'packages'), main = join(packages,slug);
  const suites = chart ? [slug,'vchart-extension'] : [slug];
  const unitPackages = chart ? [slug,'vchart-statplots'] : JSON.parse(await readFile(join(root,'.github/scripts/release-packages.json'),'utf8')).map(row=>row.folder.split('/')[1]);
  const load = (folder,file) => import(pathToFileURL(join(packages,folder,'scripts/visual',file+'.mjs')));
  const {loadCases,executePhase} = await load(slug,'runner');
  const {createRuntime,fileManifest,serve} = await load(slug,'runtime');
  const require = createRequire(join(main,'package.json'));
  const unitConfigurations = unitPackages.map(pkg=>[pkg,'jest.config.js']);
  if (!chart) for (const pkg of ['vrender-core','vrender-kits','vrender']) unitConfigurations.push([pkg,'jest.artifacts.config.js']);

  // 列举与执行复用相同的 Jest 配置；忽略项由各产品的源码/产物测试范围定义。
  function jest(pkg, config, args) {
    const cwd = join(packages,pkg), local = createRequire(join(cwd,'package.json'));
    return execFileSync(process.execPath,[local.resolve('jest/bin/jest'),'-c',config,'--runInBand',...args],{cwd,encoding:'utf8',maxBuffer:16*1024*1024});
  }

  // 读取原生 StatPlots Chromium 报告，逐条保留来源；同名用例按文件和层级区分。
  function statCases(list) {
    const cwd = join(packages,'vchart-statplots'), local = createRequire(join(cwd,'package.json'));
    const raw = execFileSync(process.execPath,[local.resolve('@playwright/test/cli'),'test','--config','__tests__/browser/playwright.config.ts','--reporter=json',...(list?['--list']:[])],{cwd,encoding:'utf8',maxBuffer:32*1024*1024});
    const report = JSON.parse(raw), tests = [];
    if (report.errors?.length) throw new Error('StatPlots 浏览器报告失败');
    function collect(suite, titles) {
      for (const spec of suite.specs ?? []) {
        if (!list && (spec.tests.length!==1 || spec.tests[0].expectedStatus!=='passed' || spec.tests[0].results?.length!==1 || spec.tests[0].results[0].status!=='passed'))
          throw new Error('StatPlots 用例未全部通过');
        tests.push('statplots-'+hash([spec.file,...titles,spec.title]));
      }
      for (const child of suite.suites ?? []) collect(child,[...titles,child.title]);
    }
    collect(report,[]);
    if (!tests.length || new Set(tests).size!==tests.length) throw new Error('StatPlots 浏览器清单无效');
    return tests;
  }

  // 同一组用例及其执行环境在准备和执行时各计算一次。
  async function inspect() {
    const tests = unitConfigurations.flatMap(([pkg,config]) => JSON.parse(jest(pkg,config,['--listTests','--json'])).map(file=>relative(root,file))).sort();
    if (!tests.length || new Set(tests).size!==tests.length) throw new Error('单测全集为空或重复');
    const browser = await require('@playwright/test').chromium.launch();
    let version;
    try { version=browser.version(); } finally { await browser.close(); }
    const environment={node:process.version,platform:process.platform,arch:process.arch,playwright:require('@playwright/test/package.json').version,browser:version};
    const files=[], caseIds=[];
    for (const pkg of suites) {
      const suite=join(packages,pkg,'__tests__/visual');
      files.push([pkg,await fileManifest(suite)]);
      caseIds.push(...(await loadCases(suite)).map(row=>pkg+'-'+row.id));
    }
    if (chart) {
      files.push(['vchart-statplots',await fileManifest(join(packages,'vchart-statplots/__tests__/browser'))]);
      caseIds.push(...statCases(true));
    }
    return {expectedTests:tests,playwright:{caseIds,suiteDigest:hash(files),environmentDigest:hash(environment)},environment};
  }

  // 构建只在独立工作副本执行；逐包核对 Jest 实际文件和每项断言。
  async function unit(output) {
    const args=chart?['build','--to','@visactor/vchart-statplots']:['build','--only','tag:package'];
    execFileSync(process.execPath,[join(root,'common/scripts/install-run-rush.js'),...args],{cwd:root,stdio:'inherit'});
    const tests=[];
    for (const [pkg,config] of unitConfigurations) {
      const file=join(output,pkg+'-'+config+'.json');
      // Jest 默认按上次耗时/失败记录重排文件；每次发布使用独立缓存，避免复用其他任务的调度状态。
      jest(pkg,config,['--cacheDirectory',join(output,pkg+'-'+config+'-cache'),'--silent','--json','--outputFile',file]);
      const report=JSON.parse(await readFile(file,'utf8'));
      if (!report.success || !report.testResults.length || report.numFailedTests || report.numPendingTests || report.numTodoTests)
        throw new Error('单测失败或跳过 '+pkg);
      for (const row of report.testResults) {
        if (row.status!=='passed' || !row.assertionResults.length || row.assertionResults.some(test=>test.status!=='passed'))
          throw new Error('测试文件未完整通过 '+row.name);
        tests.push({id:relative(root,row.name),status:'passed',assertions:row.assertionResults.length});
      }
    }
    return tests;
  }

  // 单独运行当前提交的 exercise/verify，保留真实画布检查，跳过像素比较阶段。
  async function playwright(output) {
    const tests=[];
    for (const pkg of suites) {
      const run=join(output,pkg), suite=join(run,'suite');
      await mkdir(run,{recursive:true});
      await cp(join(main,'__tests__/visual'),suite,{recursive:true,filter:path=>pkg===slug || !path.includes('/cases')});
      if (pkg!==slug) await cp(join(packages,pkg,'__tests__/visual'),suite,{recursive:true});
      await symlink(join(main,'node_modules'),join(run,'node_modules'),'dir');
      const ids=(await loadCases(suite)).map(row=>row.id);
      const runtime=createRuntime({offline:true}), detach=runtime.listenSignals();
      try {
        const {build}=await load(pkg,'build');
        await build(root,join(run,'current.js'),runtime,join(run,'build.log'));
        const {server,url}=await serve(run);
        runtime.defer(async()=>{server.closeAllConnections();await new Promise(done=>server.close(done));});
        const result=await executePhase(root,run,'current',url,ids,runtime,true);
        for (const row of result.tests) {
          if (row.status!=='passed'||row.errors.length) throw new Error('浏览器用例失败 '+row.id);
          tests.push({id:pkg+'-'+row.id,status:'passed'});
        }
      } finally {
        const errors=await runtime.cleanup();
        detach();
        if (errors.length||runtime.interrupted) throw new Error('浏览器运行中断或清理失败');
      }
    }
    if (chart) tests.push(...statCases(false).map(id=>({id,status:'passed'})));
    return tests;
  }
  return {inspect,unit,playwright};
}

// 发布 CI 在独立检出先冻结清单，再逐项核对真实执行结果。任何缺项或失败均阻止制品准备。
export async function verifyProductGates(gates, output) {
  const { expectedTests, playwright } = await gates.inspect();
  for (const [kind, expected] of [['unit', expectedTests], ['playwright', playwright.caseIds]]) {
    const directory = join(output, kind);
    await mkdir(directory);
    const results = await gates[kind](directory);
    const expectedSorted = [...expected].sort();
    const ids = results.map(row => row.id).sort();
    if (!expected.length || ids.length !== expected.length ||
        results.some(row => row.status !== 'passed') ||
        ids.some((id, index) => id !== expectedSorted[index])) {
      throw new Error(kind + ' 未完整通过冻结用例清单');
    }
    console.log(kind + ' 全部通过，共 ' + ids.length + ' 项');
  }
}
