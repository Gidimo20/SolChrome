const test = require('node:test');
const assert = require('node:assert/strict');
const { getSolanaContractAddress } = require('./rwa-platform');

test('prefers the detailed Solana contract address', () => {
  assert.equal(getSolanaContractAddress({
    detail_platforms: { solana: { contract_address: ' DetailedMint111 ' } },
    platforms: { solana: 'SimpleMint111' },
  }), 'DetailedMint111');
});

test('supports the simpler Solana platform address as a fallback', () => {
  assert.equal(getSolanaContractAddress({ platforms: { solana: ' SimpleMint111 ' } }), 'SimpleMint111');
});

test('returns an empty string when no Solana address is supplied', () => {
  assert.equal(getSolanaContractAddress({ detail_platforms: { ethereum: { contract_address: '0xabc' } } }), '');
  assert.equal(getSolanaContractAddress(null), '');
});
