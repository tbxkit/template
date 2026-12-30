/**
 * Formats a monetary amount for display using the store's currency
 * (`Webstore.currency`) and language (`Webstore.locale`). The one place every
 * price display in this app — package price, basket line items, basket total —
 * formats money, so currency handling (locale, decimal places, currency
 * symbol) stays consistent without each component re-deriving it.
 *
 * `locale` is required: `Intl`'s default is that of whichever machine runs
 * the code, so the server and a visitor's browser would disagree.
 */
export function formatCurrency(
  amount: number,
  currency: string,
  locale: string,
): string {
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
  }).format(amount);
}
