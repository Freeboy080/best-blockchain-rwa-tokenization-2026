const { ethers } = require(process.env.HOME + '/rayls-fee-test/node_modules/ethers');
const RPC = 'https://ethereum-rpc.publicnode.com';
const A = '0x603bb6909be14f83282e03632280d91be7fb83b2';
const SIGS = ['preTransferCheck(address,address,uint256)', 'validate(address,address,uint256)', 'getInvestor(address)', 'getRegistryService()', 'getComplianceService()', 'totalSupply()'];
async function main() {
  console.log('Step 1: connecting to ' + RPC);
  const p = new ethers.JsonRpcProvider(RPC);
  console.log('Step 2: choosing the finalized block first');
  const blk = await p.getBlock('finalized');
  const tag = ethers.toQuantity(blk.number);
  console.log('PINNED block ' + blk.number + ' at ' + new Date(blk.timestamp * 1000).toISOString());
  const code = await p.getCode(A, tag);
  console.log('Step 3: ' + A + ' code bytes ' + ((code.length - 2) / 2));
  const hex = code.toLowerCase();
  SIGS.forEach(function (s) {
    const sel = ethers.id(s).slice(2, 10);
    console.log('  ' + s + ' (' + sel + '): ' + (hex.includes(sel) ? 'selector present' : 'absent'));
  });
  console.log('Done.');
}
main().catch(function (e) { console.log('ERROR ' + e.message); });
