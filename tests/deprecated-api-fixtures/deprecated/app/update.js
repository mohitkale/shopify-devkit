export async function rename(admin, id, title) {
  await admin.graphql(
    `#graphql
    mutation Rename($id: ID!, $title: String!) {
      renamed: productUpdate(input: { id: $id, title: $title }) {
        product { ...Card }
        userErrors { field message }
      }
    }
    ${CARD}`,
    { variables: { id, title } },
  );
}

export const CARD = `#graphql
  fragment Card on Product {
    id
    cover: featuredImage { url }
    variants(first: 1) { nodes { image { url } } }
  }`;
