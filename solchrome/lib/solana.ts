const ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

// A Solana address is 32 bytes written in base58.
export function isSolanaAddress(value: string | null | undefined): value is string {
  if (!value || value.length < 32 || value.length > 44) return false;
  let number = BigInt(0);
  for (const char of value) {
    const digit = ALPHABET.indexOf(char);
    if (digit < 0) return false;
    number = number * BigInt(58) + BigInt(digit);
  }
  const leadingZeros = value.length - value.replace(/^1+/, '').length;
  const bytes = number === BigInt(0) ? 0 : Math.ceil(number.toString(16).length / 2);
  return leadingZeros + bytes === 32;
}
