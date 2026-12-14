export const TRANSACTION_PAGE_SIZE = 25;

// Slices already-filtered server data into a stable, serializable page result.
export function paginateTransactionRows<T>(
  items: readonly T[],
  requestedPage = 1,
) {
  const page = Math.max(Number.isInteger(requestedPage) ? requestedPage : 1, 1);
  const pageSize = TRANSACTION_PAGE_SIZE;
  return {
    items: items.slice((page - 1) * pageSize, page * pageSize),
    page,
    pageSize,
    total: items.length,
  };
}
