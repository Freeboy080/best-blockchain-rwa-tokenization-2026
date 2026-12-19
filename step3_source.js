const { ethers } = require(process.env.HOME + '/rayls-fee-test/node_modules/ethers');
const RPC = 'https://ethereum-rpc.publicnode.com';
const EXPL = 'https://eth.blockscout.com/api/v2/smart-contracts/';
const PINNED = Number(process.argv[2]);
const BUIDL = '0x7712c34205737192402172409a8F7ccef8aA2AEc';
const USDY_IMPL = '0xea0f7eebdc2ae40edfe33bf03d332f8a7f617528';
const USDY_ALLOW = '0x5Cd9e3a4C9933133B512Da1b6ba4672160e0C665';
const SVC8 = '0x07A1EBFb9a9A421249DDC71Bddb8860cc077E3a9';
const PATTERN = /allowlist|isAllowed|isBlocked|isSanctioned|_beforeTokenTransfer|function _update|preTransferCheck|checkTransfer|doPreTransferCheck/i;
async function showSource(label, addr, depth) {
  console.log('');
  console.log('Source: ' + label + ' ' + addr);
  let r;
  try { r = await fetch(EXPL + addr); } catch (e) { console.log('  fetch failed: ' + e.message); return; }
  if (!r.ok) { console.log('  explorer status ' + r.status); return; }
  const d = await r.json();
  console.log('  name: ' + d.name + ' | verified: ' + (d.is_verified === undefined ? 'n/a' : d.is_verified));
  const files = [];
  if (d.source_code) files.push({ path: d.file_path || 'main', code: d.source_code });
  if (d.additional_sources) d.additional_sources.forEach(function (f) { files.push({ path: f.file_path, code: f.source_code }); });
  let shown = 0;
  for (let i = 0; i < files.length && shown < 30; i++) {
    const lines = files[i].code.split('\n');
    for (let j = 0; j < lines.length && shown < 30; j++) {
      if (PATTERN.test(lines[j])) {
        console.log('  ' + files[i].path + ':' + (j + 1) + '  ' + lines[j].trim().slice(0, 140));
        shown++;
      }
    }
  }
  if (files.length === 0) console.log('  no source returned');
  if (depth < 1 && d.implementations && d.implementations.length) {
    for (let k = 0; k < d.implementations.length; k++) {
      await showSource('implementation of ' + label, d.implementations[k].address_hash || d.implementations[k].address, depth + 1);
    }
  }
}
async function main() {
  console.log('Step 1: connecting to ' + RPC);
  const p = new ethers.JsonRpcProvider(RPC);
  const tag = ethers.toQuantity(PINNED);
  console.log('Step 2: BUIDL older proxy slots at block ' + PINNED);
  const implSlot = ethers.id('org.zeppelinos.proxy.implementation');
  const admSlot = ethers.id('org.zeppelinos.proxy.admin');
  const impl = await p.getStorage(BUIDL, implSlot, tag);
  const adm = await p.getStorage(BUIDL, admSlot, tag);
  console.log('  implementation slot: ' + impl);
  console.log('  admin slot: ' + adm);
  console.log('Step 3: does the USDY allowlist say true for every address?');
  const iface = new ethers.Interface(['function isAllowed(address) view returns (bool)']);
  const probes = [
    ['zero address', ethers.ZeroAddress],
    ['second fresh address', ethers.getAddress('0x' + ethers.id('rwa-check-second-fresh-address').slice(26))],
    ['first fresh address', '0xBE67bBC6C29c3708597820937b22970A2b7932F5']
  ];
  for (let i = 0; i < probes.length; i++) {
    try {
      const raw = await p.call({ to: USDY_ALLOW, data: iface.encodeFunctionData('isAllowed', [probes[i][1]]) }, tag);
      console.log('  ' + probes[i][0] + ' ' + probes[i][1] + ': ' + iface.decodeFunctionResult('isAllowed', raw)[0]);
    } catch (e) { console.log('  ' + probes[i][0] + ': reverted'); }
  }
  console.log('Step 4: reading verified source from Blockscout (independent explorer)');
  await showSource('USDY implementation', USDY_IMPL, 1);
  await showSource('USDY allowlist', USDY_ALLOW, 0);
  const impl20 = '0x' + impl.slice(26);
  if (impl20 !== '0x0000000000000000000000000000000000000000') await showSource('BUIDL implementation', impl20, 1);
  await showSource('BUIDL compliance service (id 8)', SVC8, 0);
  console.log('');
  console.log('Done.');
}
main().catch(function (e) { console.log('ERROR ' + e.message); });
