import {
  DynamoDBClient,
  UpdateItemCommand
} from "@aws-sdk/client-dynamodb";

const client = new DynamoDBClient({});

export const handler = async (event) => {
  
  const command = new UpdateItemCommand({
    TableName: "VisitorCounter",

    Key: {
        id: { S: "portfolio" }
    },

    UpdateExpression: "SET visitCount = visitCount + :inc",

    ExpressionAttributeValues: {
        ":inc": { N: "1" }
    },

    ReturnValues: "UPDATED_NEW"
});
const result = await client.send(command);
console.log("Güncel ziyaretçi sayısı:", result.Attributes.visitCount.N);
const response = {
  statusCode: 200,
  body: JSON.stringify({
      visitCount: Number(result.Attributes.visitCount.N)
  })
};

return response;
};