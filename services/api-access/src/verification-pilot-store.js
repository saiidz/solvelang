import {
  GetCommand,
  PutCommand,
  ScanCommand,
} from "@aws-sdk/lib-dynamodb";

function requiredText(value, label) {
  if (typeof value !== "string" || !value) throw new Error(`${label} is required.`);
  return value;
}

// Durable record of a Verification Pilot deposit. One record per
// Stripe Checkout Session: the session id is the pilot id, which is
// what makes webhook redelivery naturally idempotent — a second
// delivery of checkout.session.completed for the same session hits
// the attribute_not_exists condition and is reported as a duplicate
// instead of writing a second pilot.
export function createDynamoVerificationPilotStore(documentClient, tableName) {
  if (!documentClient) throw new Error("DynamoDB document client is required.");
  if (typeof tableName !== "string" || !tableName) throw new Error("Verification pilot table is required.");

  return {
    async putPilotIfAbsent(record) {
      requiredText(record?.pilotId, "Verification pilot ID");
      try {
        await documentClient.send(new PutCommand({
          TableName: tableName,
          Item: record,
          ConditionExpression: "attribute_not_exists(pilotId)",
        }));
        return "created";
      } catch (error) {
        if (error?.name === "ConditionalCheckFailedException") return "duplicate";
        throw error;
      }
    },

    async getPilot(pilotId) {
      const response = await documentClient.send(new GetCommand({
        TableName: tableName,
        Key: { pilotId: requiredText(pilotId, "Verification pilot ID") },
        ConsistentRead: true,
      }));
      return response.Item;
    },

    async listPilots(limit = 100) {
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
