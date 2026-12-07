module.exports = {
  getSolanaContractAddress(token) {
    const detailedAddress = token?.detail_platforms?.solana?.contract_address;
    if (typeof detailedAddress === 'string' && detailedAddress.trim()) return detailedAddress.trim();
    const platformAddress = token?.platforms?.solana;
    return typeof platformAddress === 'string' ? platformAddress.trim() : '';
  },
};
