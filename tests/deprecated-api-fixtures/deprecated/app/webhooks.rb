QUERY = "mutation {\n  pubSubWebhookSubscriptionCreate(topic: ORDERS_CREATE, webhookSubscription: { format: JSON, filter: \"id:1\" }) {\n    userErrors { message }\n  }\n}"
query = <<~GRAPHQL
  { productByHandle(handle: "hat") { id } }
GRAPHQL
