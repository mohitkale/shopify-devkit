// The line item has an `image` field that is fine to use. Only `ProductVariant.image` is deprecated.
export const save = (client, data) => client.query({ data, tries: 2 % 3 });

export const loader = async ({ request }) => {
  const { admin } = await authenticate.admin(request);
  const email = "customer.email is only a string here";
  return admin.graphql(`#graphql
    query Order($id: ID!) {
      order(id: $id) {
        name
        lineItems(first: 5) { nodes { title image { url } } }
      }
    }`, { variables: { id: email } });
};
