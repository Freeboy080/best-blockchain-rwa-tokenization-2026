const { ethers } = require(process.env.HOME + '/rayls-fee-test/node_modules/ethers');
const RPC = 'https://mainnet-rpc.rayls.com';
const EXP = 'https://explorer.rayls.com/api/v2';
const IMPL = '0xd04DeaBa7fD06634764CbFfe140011C69063aC77';
const VAULT = '0x1811630B90e6966573e809270a5e9316A25DE6fe';
const PINNED = Number(process.argv[2]);

(async () => {
  console.log('step 1/4 loading source');
  const sc = await (await fetch(`${EXP}/smart-contracts/${IMPL}`)).json();
  const files = [{ path: sc.file_path || 'main', code: sc.source_code || '' }]
    .concat((sc.additional_sources || []).map(f => ({ path: f.file_path, code: f.source_code })));
  const get = p => files.find(f => f.path === p);
  const show = (p, a, b) => {
    const f = get(p);
    if (!f) return console.log('  missing', p);
    f.code.split('\n').slice(a - 1, b).forEach((ln, i) => console.log(`  ${p.split('/').pop()}:${a + i}: ${ln}`));
  };

  console.log('step 2/4 enum AccessMode and the access check');
  show('src/v0.6.0/primitives/Enums.sol', 31, 40);
  show('src/v0.6.0/libraries/AccessableLib.sol', 118, 152);

  console.log('step 3/4 every use of AddressNotAllowed in the source');
  for (const f of files) {
    f.code.split('\n').forEach((ln, i) => {
      if (/AddressNotAllowed/.test(ln)) console.log(`  ${f.path.split('/').pop()}:${i + 1}: ${ln.trim().slice(0, 140)}`);
    });
  }

  console.log('step 4/4 simulating requestDeposit overloads from a fresh address');
  const iface = new ethers.Interface(sc.abi || []);
  const p = new ethers.JsonRpcProvider(RPC);
  const fresh = ethers.Wallet.createRandom().address;
  console.log('  fresh address:', fresh);
  for (const sig of ['requestDeposit(uint256,address,address)', 'requestDeposit(uint256,address,address,address)']) {
    const f = iface.getFunction(sig);
    const args = f.inputs.map(i => i.type.startsWith('uint') ? 1000000000000000000n : fresh);
    try {
      await p.call({ from: fresh, to: VAULT, data: iface.encodeFunctionData(f, args), blockTag: PINNED });
      console.log(`  ${sig}: did not revert`);
    } catch (e) {
      let d = 'undecoded';
      try { const pe = iface.parseError(e.data); d = `${pe.name}(${pe.args.join(',')})`; } catch (_) {}
      console.log(`  ${sig}: reverted, ${d}`);
    }
  }
  console.log('done');
})().catch(e => console.log('ERROR', e.message));
