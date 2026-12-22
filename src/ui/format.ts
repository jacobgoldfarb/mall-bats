export const money = (n: number) => `$${Math.floor(n).toLocaleString()}`;

// A shortfall is relative to the price, including fractional cash hidden by the HUD.
export function shortfall(stock: { cash: number; parts: number }, cost: number, parts = 0): string {
  const missing = [];
  if (cost > stock.cash) missing.push(money(Math.ceil(cost - stock.cash)));
  if (parts > stock.parts) {
    const count = Math.ceil(parts - stock.parts);
    missing.push(`${count} part${count === 1 ? '' : 's'}`);
  }
  return missing.length ? `${missing.join(' + ')} short` : '';
}
