const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const { spawn } = require('node:child_process');
const { writeFileSync, mkdirSync, existsSync } = require('fs');
const path = require('path');
const PORT = 9333 + Math.floor(Math.random() * 400);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const OUT = 'C:/Users/韩贝台木公/Desktop/changzheng/video-src/right';
const FPS = 12, DUR = 90, TOTAL = FPS * DUR;
(async () => {
  const edge = spawn(EDGE, ['--headless','--disable-gpu','--no-first-run','--hide-scrollbars','--force-device-scale-factor=1',
    '--remote-debugging-port=' + PORT, '--user-data-dir=' + require('os').tmpdir() + '/rp-' + Date.now(), 'about:blank'], { stdio: 'ignore' });
  try {
    let targets = null;
    for (let i=0;i<60;i++){ await sleep(300); try{ targets = await (await fetch('http://127.0.0.1:' + PORT + '/json/list')).json(); if(targets.length) break;}catch{} }
    const page = targets.find(t=>t.type==='page')||targets[0];
    const ws = new WebSocket(page.webSocketDebuggerUrl);
    let id=0; const pending=new Map();
    ws.onmessage = e => { const m = JSON.parse(e.data); if(m.id && pending.has(m.id)){ pending.get(m.id)(m.result||{}); pending.delete(m.id);} };
    await new Promise((res,rej)=>{ ws.onopen=res; ws.onerror=rej; });
    const send=(m,p)=>new Promise(res=>{const mid=++id;pending.set(mid,res);ws.send(JSON.stringify({id:mid,method:m,params:p||{}}));});
    await send('Page.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: 960, height: 1080, deviceScaleFactor: 2, mobile: false });
    await send('Page.navigate', { url: 'file:///C:/Users/韩贝台木公/Desktop/changzheng/video-src/code-panel.html' });
    await sleep(3000);
    const ok = await send('Runtime.evaluate', { expression: 'typeof window.__RENDER__', returnByValue: true });
    console.log('  renderAt: ' + (ok.result ? ok.result.value : '?'));
    const t0 = Date.now();
    for (let f = 0; f < TOTAL; f++) {
      const t = f / FPS;
      await send('Runtime.evaluate', { expression: 'window.__RENDER__(' + t.toFixed(4) + ')', returnByValue: true });
      await sleep(22);
      const shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: 92 });
      writeFileSync(path.join(OUT, 'R' + String(f).padStart(5,'0') + '.jpg'), Buffer.from(shot.data, 'base64'));
      if (f % 180 === 0 || f === TOTAL - 1) console.log('   帧 ' + f + '/' + TOTAL + '  已用 ' + ((Date.now()-t0)/1000).toFixed(1) + 's');
    }
    console.log('  右屏完成 ' + TOTAL + ' 帧');
  } finally { try { edge.kill(); } catch {} }
  process.exit(0);
})().catch(e=>{console.log('FAIL '+e.message);process.exit(1);});
