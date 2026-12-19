const { ethers } = require(process.env.HOME + '/rayls-fee-test/node_modules/ethers');
const RPC = 'https://ethereum-rpc.publicnode.com';
const TOKENS = [
  { label: 'BUIDL (Ethereum)', addr: '0x7712c34205737192402172409a8F7ccef8aA2AEc' },
  { label: 'USDY (Ethereum)', addr: '0x96F6eF951840721AdBF46Ac996b59E0235CB985C' }
];
const SIMPLE = [
  'function name() view returns (string)',
  'function symbol() view returns (string)',
  'function decimals() view returns (uint8)',
  'function totalSupply() view returns (uint256)',
  'function owner() view returns (address)',
  'function paused() view returns (bool)',
  'function allowlist() view returns (address)',
  'function blocklist() view returns (address)',
  'function sanctionsList() view returns (address)',
  'function getDSService(uint256) view returns (address)'
];
function slot(label) {
  const n = BigInt(ethers.id(label)) - 1n;
  return ethers.toBeHex(n, 32);
}
async function main() {
  console.log('Step 1: connecting to ' + RPC);
  const p = new ethers.JsonRpcProvider(RPC);
  console.log('Step 2: using the finalized block chosen first');
  const blk = await p.getBlock(Number(process.argv[2]));
  const tag = ethers.toQuantity(blk.number);
  console.log('PINNED block ' + blk.number + ' at ' + new Date(blk.timestamp * 1000).toISOString());
  const iface = new ethers.Interface(SIMPLE);
  async function tryCall(addr, fn, args) {
    try {
      const data = iface.encodeFunctionData(fn, args || []);
      const raw = await p.call({ to: addr, data: data }, tag);
      return iface.decodeFunctionResult(fn, raw)[0];
    } catch (e) { return null; }
  }
  for (let i = 0; i < TOKENS.length; i++) {
    const t = TOKENS[i];
    console.log('');
    console.log('Step 3.' + (i + 1) + ': ' + t.label + ' ' + t.addr);
    const code = await p.getCode(t.addr, tag);
    console.log('  code bytes at pinned block: ' + ((code.length - 2) / 2));
    const impl = await p.getStorage(t.addr, slot('eip1967.proxy.implementation'), tag);
    const adm = await p.getStorage(t.addr, slot('eip1967.proxy.admin'), tag);
    console.log('  EIP-1967 implementation slot: ' + impl);
    console.log('  EIP-1967 admin slot: ' + adm);
    const names = ['name', 'symbol', 'decimals', 'totalSupply', 'owner', 'paused', 'allowlist', 'blocklist', 'sanctionsList'];
    for (let j = 0; j < names.length; j++) {
      const v = await tryCall(t.addr, names[j]);
      console.log('  ' + names[j] + '(): ' + (v === null ? 'not present or reverted' : v.toString()));
    }
    for (let id = 0; id <= 12; id++) {
      const v = await tryCall(t.addr, 'getDSService', [id]);
      if (v !== null && v !== ethers.ZeroAddress) console.log('  getDSService(' + id + '): ' + v);
    }
  }
  console.log('');
  console.log('Done. Source: ' + RPC + ' (a public node, not run by any project compared)');
}
main().catch(function (e) { console.log('ERROR ' + e.message); });
