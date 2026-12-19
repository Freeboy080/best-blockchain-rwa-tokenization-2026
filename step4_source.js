const V2 = 'https://eth.blockscout.com/api/v2/smart-contracts/';
const V1 = 'https://eth.blockscout.com/api?module=contract&action=getsourcecode&address=';
const PATTERN = /allowlist|isAllowed|blocklist|isBlocked|sanction|_beforeTokenTransfer|function _update|preTransferCheck|checkTransfer|doPreTransferCheck|getInvestor|registry/i;
const TARGETS = [
  ['USDY token implementation', '0xea0f7eebdc2ae40edfe33bf03d332f8a7f617528'],
  ['USDY allowlist (stub)', '0x5Cd9e3a4C9933133B512Da1b6ba4672160e0C665'],
  ['BUIDL token (follow proxy)', '0x7712c34205737192402172409a8F7ccef8aA2AEc'],
  ['BUIDL compliance service (id 8)', '0x07A1EBFb9a9A421249DDC71Bddb8860cc077E3a9']
];
async function get(url) {
  for (let i = 0; i < 2; i++) {
    try { const r = await fetch(url); if (r.ok) return await r.json(); } catch (e) {}
    await new Promise(function (res) { setTimeout(res, 1500); });
  }
  return null;
}
async function load(addr) {
  const files = []; const impls = []; let name = '?';
  const v2 = await get(V2 + addr);
  if (v2) {
    name = v2.name || name;
    if (v2.source_code) files.push({ path: v2.file_path || 'main', code: v2.source_code });
    (v2.additional_sources || []).forEach(function (f) { files.push({ path: f.file_path, code: f.source_code }); });
    (v2.implementations || []).forEach(function (i) { impls.push(i.address_hash || i.address); });
  }
  if (files.length === 0) {
    const v1 = await get(V1 + addr);
    if (v1 && v1.result && v1.result[0]) {
      const x = v1.result[0];
      name = x.ContractName || name;
      let t = (x.SourceCode || '').trim();
      if (t.startsWith('{{')) t = t.slice(1, -1);
      try {
        const j = JSON.parse(t); const src = j.sources || j;
        Object.keys(src).forEach(function (k) { files.push({ path: k, code: src[k].content || '' }); });
      } catch (e) { if (t) files.push({ path: 'main', code: t }); }
      const impl = x.Implementation || x.ImplementationAddress;
      if (impl) impls.push(impl);
    }
  }
  return { name: name, files: files, impls: impls };
}
async function show(label, addr, depth) {
  console.log('');
  console.log('Source: ' + label + ' ' + addr);
  const d = await load(addr);
  console.log('  contract name: ' + d.name + ' | files: ' + d.files.length);
  if (d.files.length === 0) console.log('  no source returned by the explorer');
  let shown = 0;
  for (let i = 0; i < d.files.length; i++) {
    const lines = d.files[i].code.split('\n');
    if (d.name === 'AllowlistStub' && /AllowlistStub\.sol$/.test(d.files[i].path)) {
      console.log('  --- full file ' + d.files[i].path);
      lines.forEach(function (l, n) { if (n >= 17 && l.trim()) console.log('  ' + (n + 1) + '  ' + l.trim()); });
      continue;
    }
    for (let j = 0; j < lines.length && shown < 40; j++) {
      if (PATTERN.test(lines[j])) { console.log('  ' + d.files[i].path + ':' + (j + 1) + '  ' + lines[j].trim().slice(0, 140)); shown++; }
    }
  }
  if (depth < 1) for (let k = 0; k < d.impls.length; k++) await show('implementation of ' + label, d.impls[k], depth + 1);
}
async function main() {
  console.log('Step 1: reading verified source from Blockscout (an independent explorer), published source only');
  for (let i = 0; i < TARGETS.length; i++) await show(TARGETS[i][0], TARGETS[i][1], 0);
  console.log('');
  console.log('Done.');
}
main().catch(function (e) { console.log('ERROR ' + e.message); });
