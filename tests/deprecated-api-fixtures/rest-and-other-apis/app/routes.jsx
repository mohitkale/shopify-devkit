export const loader = ({ context }) => context.storefront.query(`#graphql
  query Hat { product(handle: "hat") { featuredImage { url } } }`);
