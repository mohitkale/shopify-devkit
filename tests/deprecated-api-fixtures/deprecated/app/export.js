export const startExport = (admin) => admin.graphql(`#graphql
  mutation {
    bulkOperationRunQuery(
      query: """
      {
        products { edges { node { id totalVariants } } }
      }
      """
    ) {
      bulkOperation { id }
      userErrors { message }
    }
  }`);
