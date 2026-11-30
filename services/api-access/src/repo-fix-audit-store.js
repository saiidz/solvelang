import {
  GetCommand,
  PutCommand,
  ScanCommand,
} from "@aws-sdk/lib-dynamodb";

function requiredText(value, label) {
  if (typeof value !== "string" || !value) throw new Error(`${label} is required.`);
  return value;
}

// Durable record of a paid Repo Fix Audit. One record per Stripe
// PaymentIntent: the payment intent id is the audit id, which makes
// webhook redelivery naturally idempotent — a second delivery of
// payment_intent.succeeded for the same intent hits the
// attribute_not_exists condition and is reported as a duplicate
// instead of writing a second audit. The record is the concierge
// intake queue: status "paid" means an operator owes the customer
// an audit run (connect link, binding check, dispatches, report,
// fix PR) — fulfilment is a runbook, not code, at this stage.
export function createDynamoRepoFixAuditStore(documentClient, tableName) {
  if (!documentClient) throw new Error("DynamoDB document client is required.");
  if (typeof tableName !== "string" || !tableName) throw new Error("Repo fix audit table is required.");

  return {
    async putAuditIfAbsent(record) {
      requiredText(record?.auditId, "Repo fix audit ID");
      try {
        await documentClient.send(new PutCommand({
          TableName: tableName,
          Item: record,
          ConditionExpression: "attribute_not_exists(auditId)",
        }));
        return "created";
      } catch (error) {
        if (error?.name === "ConditionalCheckFailedException") return "duplicate";
        throw error;
      }
    },

    async getAudit(auditId) {
      const response = await documentClient.send(new GetCommand({
        TableName: tableName,
        Key: { auditId: requiredText(auditId, "Repo fix audit ID") },
        ConsistentRead: true,
      }));
      return response.Item;
    },

    async listAudits(limit = 100) {
      const bounded = Number.isSafeInteger(limit) && limit > 0 ? Math.min(limit, 500) : 100;
      const items = [];
      let exclusiveStartKey;
      do {
        const response = await documentClient.send(new ScanCommand({
          TableName: tableName,
          ...(exclusiveStartKey ? { ExclusiveStartKey: exclusiveStartKey } : {}),
        }));
        items.push(...(response.Items ?? []));
        exclusiveStartKey = response.LastEvaluatedKey;
      } while (exclusiveStartKey && items.length < bounded);
      return items
        .slice(0, bounded)
        .sort((left, right) => String(right.createdAt ?? "").localeCompare(String(left.createdAt ?? "")));
    },
  };
}
