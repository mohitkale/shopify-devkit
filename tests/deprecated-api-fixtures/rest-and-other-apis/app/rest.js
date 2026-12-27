export async function count(shop, token) {
  const url = `https://${shop}/admin/api/2026-10/products/count.json`;
  return fetch(url, { headers: { "X-Shopify-Access-Token": token } });
}
