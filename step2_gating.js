const { ethers } = require(process.env.HOME + '/rayls-fee-test/node_modules/ethers');
const RPC = 'https://ethereum-rpc.publicnode.com';
const PINNED = Number(process.argv[2]);
const BUIDL = '0x7712c34205737192402172409a8F7ccef8aA2AEc';
const BUIDL_OWNER = '0xe01605f6b6dC593b7d2917F4a0940db2A625b09e';
const SVC = { 1: '0x3a68756d0335E75C909bA1e8fEFC1D4832C36c60', 4: '0x0Dac900f26DE70336f2320F7CcEDeE70fF6A1a5B', 8: '0x07A1EBFb9a9A421249DDC71Bddb8860cc077E3a9' };
const USDY = '0x96F6eF951840721AdBF46Ac996b59E0235CB985C';
const USDY_ALLOW = '0x5Cd9e3a4C9933133B512Da1b6ba4672160e0C665';
const USDY_BLOCK = '0xd8c8174691d936E2C80114EC449037b13421B0a8';
const USDY_SANC = '0x40C57923924B5c5c5455c48D93317139ADDaC8fb';
const USDY_PROXY_ADMIN = '0x3ed61633057da0bc58f84b2b9002845e56f94c19';
const ABI = [
  'function getRole(address) view returns (uint8)',
  'function getInvestor(address) view returns (string)',
  'function preTransferCheck(address,address,uint256) view returns (uint256,string)',
  'function isAllowed(address) view returns (bool)',
  'function isBlocked(address) view returns (bool)',
  'function isSanctioned(address) view returns (bool)',
  'function owner() view returns (address)',
  'function getThreshold() view returns (uint256)',
  'function getOwners() view returns (address[])'
];
async function main() {
  console.log('Step 1: connecting to ' + RPC);
  const p = new ethers.JsonRpcProvider(RPC);
  const tag = ethers.toQuantity(PINNED);
  const blk = await p.getBlock(PINNED);
  console.log('Step 2: pinned block ' + PINNED + ' at ' + new Date(blk.timestamp * 1000).toISOString());
  const iface = new ethers.Interface(ABI);
  async function call(addr, fn, args) {
    try {
      const raw = await p.call({ to: addr, data: iface.encodeFunctionData(fn, args || []) }, tag);
      const r = iface.decodeFunctionResult(fn, raw);
      return r.length === 1 ? r[0].toString() : r.map(function (x) { return x.toString(); }).join(' | ');
    } catch (e) { return 'not present or reverted'; }
  }
  const fresh = ethers.getAddress('0x' + ethers.id('rwa-check-fresh-address-dec-2026').slice(26));
  console.log('Step 3: fresh address ' + fresh);
  console.log('  nonce at pinned block: ' + (await p.getTransactionCount(fresh, tag)));
  console.log('  ETH balance at pinned block: ' + (await p.getBalance(fresh, tag)).toString() + ' wei');

  console.log('');
  console.log('Step 4: BUIDL gating (DS-style services)');
  console.log('  trust service (id 1) getRole(owner ' + BUIDL_OWNER + '): ' + (await call(SVC[1], 'getRole', [BUIDL_OWNER])));
  console.log('  trust service getRole(fresh): ' + (await call(SVC[1], 'getRole', [fresh])));
  console.log('  registry service (id 4) getInvestor(fresh): ' + JSON.stringify(await call(SVC[4], 'getInvestor', [fresh])));
  console.log('  compliance service (id 8) preTransferCheck(fresh, fresh, 1): ' + (await call(SVC[8], 'preTransferCheck', [fresh, fresh, 1])));

  console.log('');
  console.log('Step 5: USDY gating (three lists)');
  console.log('  allowlist.isAllowed(fresh): ' + (await call(USDY_ALLOW, 'isAllowed', [fresh])));
  console.log('  blocklist.isBlocked(fresh): ' + (await call(USDY_BLOCK, 'isBlocked', [fresh])));
  console.log('  sanctionsList.isSanctioned(fresh): ' + (await call(USDY_SANC, 'isSanctioned', [fresh])));

  console.log('');
  console.log('Step 6: who holds the admin keys (address type only)');
  const holders = [
    ['BUIDL owner()', BUIDL_OWNER],
    ['USDY proxy admin', USDY_PROXY_ADMIN],
    ['USDY proxy admin owner()', await call(USDY_PROXY_ADMIN, 'owner')],
    ['USDY allowlist owner()', await call(USDY_ALLOW, 'owner')],
    ['USDY blocklist owner()', await call(USDY_BLOCK, 'owner')],
    ['USDY sanctionsList owner()', await call(USDY_SANC, 'owner')]
  ];
  for (let i = 0; i < holders.length; i++) {
    const label = holders[i][0];
    const a = holders[i][1];
    if (!ethers.isAddress(a)) { console.log('  ' + label + ': ' + a); continue; }
    const code = await p.getCode(a, tag);
    const bytes = (code.length - 2) / 2;
    const thr = bytes > 0 ? await call(a, 'getThreshold') : '-';
    console.log('  ' + label + ': ' + a + ' | code bytes ' + bytes + ' | multisig threshold ' + thr);
  }
  console.log('');
  console.log('Done. All calls were eth_call or storage reads at block ' + PINNED + '.');
}
main().catch(function (e) { console.log('ERROR ' + e.message); });
