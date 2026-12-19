const { ethers } = require(process.env.HOME + '/rayls-fee-test/node_modules/ethers');
const RPC = 'https://ethereum-rpc.publicnode.com';
const USDY = '0x96F6eF951840721AdBF46Ac996b59E0235CB985C';
const BUIDL = '0x7712c34205737192402172409a8F7ccef8aA2AEc';
const USDY_SIGS = ['isAllowed(address)', 'isBlocked(address)', 'isSanctioned(address)'];
const DS_SIGS = ['preTransferCheck(address,address,uint256)', 'validate(address,address,uint256)', 'getInvestor(address)', 'getRegistryService()', 'getComplianceService()'];
function scan(code, sigs) {
  const hex = code.toLowerCase();
  sigs.forEach(function (s) {
    const sel = ethers.id(s).slice(2, 10);
    console.log('  ' + s + ' (' + sel + '): ' + (hex.includes(sel) ? 'selector present' : 'absent'));
  });
}
async function main() {
  console.log('Step 1: connecting to ' + RPC);
  const p = new ethers.JsonRpcProvider(RPC);
  console.log('Step 2: choosing the finalized block first');
  const blk = await p.getBlock('finalized');
  const tag = ethers.toQuantity(blk.number);
  console.log('PINNED block ' + blk.number + ' at ' + new Date(blk.timestamp * 1000).toISOString());
  console.log('');
  console.log('Step 3: USDY implementation bytecode');
  const slot = ethers.toBeHex(BigInt(ethers.id('eip1967.proxy.implementation')) - 1n, 32);
  const raw = await p.getStorage(USDY, slot, tag);
  const impl = '0x' + raw.slice(26);
  const code = await p.getCode(impl, tag);
  console.log('  implementation ' + impl + ' | code bytes ' + ((code.length - 2) / 2));
  scan(code, USDY_SIGS);
  console.log('');
  console.log('Step 4: BUIDL proxy, looking for its implementation');
  const iface = new ethers.Interface(['function implementation() view returns (address)']);
  const found = [];
  try {
    const r = await p.call({ to: BUIDL, data: iface.encodeFunctionData('implementation', []) }, tag);
    const a = iface.decodeFunctionResult('implementation', r)[0];
    console.log('  implementation(): ' + a);
    found.push(a);
  } catch (e) { console.log('  implementation(): not present or reverted'); }
  for (let i = 0; i < 8; i++) {
    const v = await p.getStorage(BUIDL, ethers.toBeHex(i, 32), tag);
    if (v !== ethers.ZeroHash) {
      console.log('  storage slot ' + i + ': ' + v);
      if (v.slice(2, 26) === '000000000000000000000000') {
        const a = '0x' + v.slice(26);
        const c = await p.getCode(a, tag);
        if (c.length > 2) { console.log('    slot ' + i + ' holds a contract address with ' + ((c.length - 2) / 2) + ' code bytes'); found.push(a); }
      }
    }
  }
  const uniq = Array.from(new Set(found));
  for (let i = 0; i < uniq.length; i++) {
    const c = await p.getCode(uniq[i], tag);
    console.log('  scanning ' + uniq[i] + ' (' + ((c.length - 2) / 2) + ' code bytes)');
    scan(c, DS_SIGS);
  }
  console.log('');
  console.log('Done. A selector in bytecode shows the function is referenced, not how it is used.');
}
main().catch(function (e) { console.log('ERROR ' + e.message); });
