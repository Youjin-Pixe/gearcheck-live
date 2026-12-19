// GearCheck Live - spur-gear pair checker.
// Independent verification re-runs the calculation inside an isolated
// Luxor Agent Cloud sandbox VM (Power-Up integration).
// The Luxor API key is read from LUXOR_API_KEY and never sent to the browser.
const http = require('http');
function num(v, fallback) { const n = Number(v); return Number.isFinite(n) ? n : fallback; }
function round(n) { return Math.round(n * 100) / 100; }
function gearCheck(input) {
  const m = Math.min(20, Math.max(0.5, num(input.module, 2)));
  const z1 = Math.round(Math.min(120, Math.max(8, num(input.z1, 20))));
  const z2 = Math.round(Math.min(300, Math.max(8, num(input.z2, 60))));
  const rpm = Math.min(30000, Math.max(1, num(input.rpm, 1450)));
  const torque = Math.min(5000, Math.max(0.01, num(input.torque, 40)));
  const face = Math.min(200, Math.max(2, num(input.faceWidth, 10 * m)));
  const d1 = m * z1, d2 = m * z2, center = (d1 + d2) / 2, ratio = z2 / z1;
  const ft = (2000 * torque) / d1;
  const velocity = (Math.PI * d1 * rpm) / 60000;
  const lewisY = 0.484 - 2.87 / z1;
  const bending = ft / (face * m * lewisY);
  const allowable = 250;
  const safetyFactor = allowable / bending;
  const warnings = [];
  if (z1 < 17) warnings.push('Pinion has fewer than 17 teeth: undercut risk. Fix: use z1 >= 17 or profile shift.');
  if (bending > allowable) warnings.push('Bending stress above 250 MPa allowable. Fix: increase module or face width, or reduce torque.');
  if (velocity > 15) warnings.push('Pitch-line velocity above 15 m/s. Fix: check dynamic load and lubrication.');
  return { module: m, z1: z1, z2: z2, rpmIn: rpm, torqueIn: torque, faceWidth: face,
    pinionPitchDiameterMm: round(d1), gearPitchDiameterMm: round(d2),
    centerDistanceMm: round(center), ratio: round(ratio), rpmOut: round(rpm / ratio),
    torqueOutNm: round(torque * ratio * 0.98), tangentialForceN: round(ft),
    pitchVelocityMs: round(velocity), lewisFormFactor: round(lewisY),
    bendingStressMpa: round(bending), allowableStressMpa: allowable,
    safetyFactor: round(safetyFactor), safetyMarginPct: round((safetyFactor - 1) * 100),
    verdict: warnings.length ? 'CHECK' : 'PASS', warnings: warnings };
}
async function luxorVerify(result) {
  if (!process.env.LUXOR_API_KEY) { const e = new Error('LUXOR_API_KEY is not configured on the server'); e.status = 503; throw e; }
  const sdk = await import('@luxorai/sandbox');
  const sandbox = new sdk.LuxorSandbox();
  const session = await sandbox.createAndWait({ name: 'gearcheck-live', maxDurationMs: 180000 });
  try {
    const py = ['import json,math',
      'm=' + result.module + ';z1=' + result.z1 + ';z2=' + result.z2,
      'rpm=' + result.rpmIn + ';t=' + result.torqueIn + ';b=' + result.faceWidth,
      'd1=m*z1;d2=m*z2;ratio=z2/z1;ft=2000*t/d1;y=0.484-2.87/z1',
      'out={"centerDistanceMm":round((d1+d2)/2,2),"ratio":round(ratio,2),"rpmOut":round(rpm/ratio,2),"tangentialForceN":round(ft,2),"bendingStressMpa":round(ft/(b*m*y),2)}',
      'print(json.dumps(out))'].join(';');
    const execResult = await session.exec('bash', { args: ['-lc', 'python3 -c ' + JSON.stringify(py)] });
    const stdout = sdk.stdoutText ? sdk.stdoutText(execResult) : String(execResult.stdout || '');
    let sandboxResult = null;
    try { sandboxResult = JSON.parse(stdout.trim().split('\n').pop()); } catch (e) {}
    const match = !!sandboxResult && Math.abs(sandboxResult.centerDistanceMm - result.centerDistanceMm) < 0.01 && Math.abs(sandboxResult.ratio - result.ratio) < 0.01 && Math.abs(sandboxResult.bendingStressMpa - result.bendingStressMpa) < 0.05;
    return { provider: 'Luxor Agent Cloud Sandbox', sessionName: 'gearcheck-live', sandboxResult: sandboxResult, stdout: stdout.trim().slice(0, 500), match: match };
  } finally {
    try { if (session.terminate) await session.terminate(); } catch (e) {}
    try { if (session.close) await session.close(); } catch (e) {}
  }
}
const page = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="description" content="GearCheck Live: spur-gear pair checker verified in a Luxor sandbox">
<title>GearCheck Live</title><style>
body{font-family:system-ui,sans-serif;background:#0b1220;color:#e8eefc;margin:0;padding:32px}main{max-width:880px;margin:auto}h1{font-size:42px;margin:0 0 8px}.sub{color:#9fb2d8;margin-bottom:24px}.card{background:#141e33;border:1px solid #26365c;border-radius:16px;padding:20px;margin:16px 0}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:14px}label{display:block;color:#9fb2d8;font-size:13px}input{width:100%;box-sizing:border-box;margin-top:6px;padding:10px;border-radius:8px;border:1px solid #334a7a;background:#0b1220;color:#fff;font-size:16px}button{background:#f5b301;color:#111;border:0;border-radius:10px;padding:12px 18px;font-weight:700;cursor:pointer;margin:16px 10px 0 0}button.alt{background:#2b4c8c;color:#fff}button:disabled{opacity:.55}.out{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px}.stat{background:#0b1220;border-radius:12px;padding:14px}.stat b{display:block;font-size:22px;margin-top:4px}.stat span{color:#9fb2d8;font-size:12px;text-transform:uppercase}#verdict{font-size:28px;font-weight:800}.warn{color:#ffcf5c}pre{white-space:pre-wrap;color:#b9c9ea}a{color:#8ab4ff}#matchline{font-size:20px;font-weight:800;color:#7ee2a0}
</style></head><body><main><h1>⚙️ GearCheck Live</h1>
<p class="sub">Check a spur-gear pair in seconds — then independently re-run the same calculation inside an isolated <b>Luxor Agent Cloud sandbox</b> VM.</p>
<div class="card"><div class="grid">
<label>Module (mm)<input id="module" type="number" step="0.5" value="2"></label>
<label>Pinion teeth z1<input id="z1" type="number" value="20"></label>
<label>Gear teeth z2<input id="z2" type="number" value="60"></label>
<label>Input speed (rpm)<input id="rpm" type="number" value="1450"></label>
<label>Input torque (N·m)<input id="torque" type="number" value="40"></label>
<label>Face width (mm)<input id="faceWidth" type="number" value="20"></label></div>
<button id="check">Check gear pair</button><button id="verify" class="alt">Verify in Luxor Sandbox</button><p id="status"></p></div>
<div class="card"><div id="verdict">—</div><div class="out" id="out"></div><div id="warnings"></div></div>
<div class="card"><h3>Luxor sandbox verification</h3><p id="matchline"></p><pre id="luxor">Not run yet. The server creates a short-lived Luxor sandbox session, runs the gear math in Python inside the VM, compares it with the result above, and terminates the session.</pre></div>
<p class="sub">Built for Merry Shipmas · Luxor Power-Up · <a href="https://github.com/Youjin-Pixe/gearcheck-live">Source on GitHub</a></p></main>
<script>
function payload(){var ids=['module','z1','z2','rpm','torque','faceWidth'];var o={};ids.forEach(function(id){o[id]=Number(document.getElementById(id).value)});return o}
function show(r){document.getElementById('verdict').textContent=r.verdict==='PASS'?'✅ PASS':'⚠️ CHECK';var rows=[['Ratio',r.ratio+' : 1'],['Center distance',r.centerDistanceMm+' mm'],['Pinion pitch Ø',r.pinionPitchDiameterMm+' mm'],['Gear pitch Ø',r.gearPitchDiameterMm+' mm'],['Output speed',r.rpmOut+' rpm'],['Output torque',r.torqueOutNm+' N·m'],['Tangential force',r.tangentialForceN+' N'],['Pitch velocity',r.pitchVelocityMs+' m/s'],['Bending stress (Lewis)',r.bendingStressMpa+' MPa'],['Allowable stress',r.allowableStressMpa+' MPa'],['Safety factor',r.safetyFactor+'x'],['Safety margin',r.safetyMarginPct+'%']];document.getElementById('out').innerHTML=rows.map(function(x){return '<div class="stat"><span>'+x[0]+'</span><b>'+x[1]+'</b></div>'}).join('');document.getElementById('warnings').innerHTML=r.warnings.map(function(w){return '<p class="warn">'+w+'</p>'}).join('')}
function post(path){return fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload())}).then(function(res){return res.json().then(function(j){if(!res.ok)throw new Error(j.error||res.status);return j})})}
document.getElementById('check').onclick=function(){post('/api/check').then(show).catch(function(e){document.getElementById('status').textContent=e.message})};
document.getElementById('verify').onclick=function(){var b=this;b.disabled=true;document.getElementById('matchline').textContent='';document.getElementById('luxor').textContent='Creating Luxor sandbox session… up to a minute.';post('/api/luxor-verify').then(function(j){show(j.result);document.getElementById('matchline').textContent=j.verification.match?'✓ Sandbox matches':'✗ Sandbox differs';document.getElementById('luxor').textContent=JSON.stringify(j.verification,null,2)}).catch(function(e){document.getElementById('luxor').textContent='Verification failed: '+e.message}).finally(function(){b.disabled=false})};
post('/api/check').then(show);
</script></body></html>`;
function sendJson(req, res, status, obj) { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(req.method === 'HEAD' ? undefined : JSON.stringify(obj)); }
const server = http.createServer((req, res) => {
  const isGet = req.method === 'GET' || req.method === 'HEAD';
  if (isGet && (req.url === '/' || req.url === '/index.html')) { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(req.method === 'HEAD' ? undefined : page); return; }
  if (isGet && req.url === '/health') { sendJson(req, res, 200, { ok: true, app: 'gearcheck-live', luxorConfigured: !!process.env.LUXOR_API_KEY }); return; }
  if (req.method === 'POST' && (req.url === '/api/check' || req.url === '/api/luxor-verify')) {
    let data = '';
    req.on('data', (c) => { data += c; if (data.length > 10000) req.destroy(); });
    req.on('end', async () => {
      let input = {}; try { input = JSON.parse(data || '{}'); } catch (e) {}
      const result = gearCheck(input);
      if (req.url === '/api/check') { sendJson(req, res, 200, result); return; }
      try { const verification = await luxorVerify(result); sendJson(req, res, 200, { result: result, verification: verification }); }
      catch (err) { sendJson(req, res, err.status || 502, { error: String(err.message || err).slice(0, 300), result: result }); }
    });
    return;
  }
  sendJson(req, res, 404, { error: 'not found' });
});
const port = process.env.PORT || 3000;
server.listen(port, () => console.log('GearCheck Live listening on ' + port));
