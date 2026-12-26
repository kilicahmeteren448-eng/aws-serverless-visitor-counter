# AWS Serverless Visitor Counter

[Live demo (Turkish)](https://dlkgkkvhz0wvs.cloudfront.net/) · [Frontend](index.html) · [Lambda function](lambda/index.mjs) · [Editable diagram](docs/architecture.drawio)

**How does the counter stay up to date when CloudFront serves a cached page?**

I built a site that explains its own AWS architecture. CloudFront caches the HTML, CSS and JavaScript. Every time the page loads, the browser runs that JavaScript and sends a separate request to update the counter. The number comes from DynamoDB.

The counter records **successful increments**. Reloads, direct API calls and manual Lambda tests all count. One person can contribute multiple views.

## Architecture

![The browser loads the page through CloudFront and sends a separate POST request through API Gateway and Lambda to DynamoDB.](docs/architecture.png)

1. **Load the page.** On a cache miss, CloudFront signs a request to the private S3 bucket using Origin Access Control (OAC). The browser receives `index.html`.
2. **Record a view.** The browser sends `POST /visits` with an empty body. API Gateway invokes `UpdateVisitorCounter`, a Node.js Lambda function.
3. **Display the result.** DynamoDB increments `visitCount` and returns the updated value. Lambda sends it back through API Gateway as JSON. The browser displays the number.

## What I learned

### Two requests can overwrite each other

Suppose two requests arrive when the count is 10. If both read 10 and then write 11, one view disappears. I used a single [atomic DynamoDB update](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/WorkingWithItems.html) per request so that two successful increments bring the count to 12.

```js
UpdateExpression: "SET visitCount = visitCount + :inc",
ExpressionAttributeValues: {
  ":inc": { N: "1" }
},
ReturnValues: "UPDATED_NEW"
```

`UPDATED_NEW` returns the changed attribute in the same operation. The function needs no separate `GetItem` permission. Retrying the same request can still add another view.

### CORS and authentication solve different problems

I allowed only my CloudFront origin in [API Gateway's CORS settings](https://docs.aws.amazon.com/apigateway/latest/developerguide/http-api-cors.html). Then I sent a POST request from PowerShell with `curl.exe` and watched the count go from 4 to 5. The endpoint is public. Browsers enforce CORS when JavaScript reads a cross-origin response, while a command-line client can call the API directly.

## Run it locally

Open [index.html](index.html) in a browser after cloning the repository. Select a service in the diagram to see its role. The page shows **YEREL ÖNİZLEME** (local preview) and skips the API call unless the browser origin matches the configured CloudFront URL.

## Deploy your own copy

I configured these resources manually in the AWS console, using Stockholm (`eu-north-1`) for the regional services. Pushing to GitHub leaves the deployed site unchanged.

> **Before deploying**, review [AWS pricing](https://aws.amazon.com/pricing/) and set up [AWS Budgets](https://docs.aws.amazon.com/cost-management/latest/userguide/budgets-managing-costs.html) alerts. An email alert does not stop usage.

1. **DynamoDB** — Create the `VisitorCounter` table with a String partition key named `id` and no sort key. Add an item with `id` set to `portfolio` and `visitCount` set to the Number `0`. The update expression expects this number to exist.
2. **Lambda and IAM** — Create `UpdateVisitorCounter` with a supported [Node.js runtime](https://docs.aws.amazon.com/lambda/latest/dg/lambda-nodejs.html). Copy [the function](lambda/index.mjs) into `index.mjs` and set the handler to `index.handler`. Give its [execution role](https://docs.aws.amazon.com/lambda/latest/dg/lambda-intro-execution-role.html) CloudWatch Logs permissions and limit `dynamodb:UpdateItem` to the table ARN.
3. **S3 and CloudFront** — Keep S3 Block Public Access enabled. Use the bucket as a regular S3 origin, configure [OAC](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/private-content-restricting-access-to-s3.html) and allow the distribution to read the objects. Set the default root object to `index.html`.
4. **API Gateway** — Create an HTTP API with a `POST /visits` Lambda integration and the `$default` stage. [Allow the API to invoke the function](https://docs.aws.amazon.com/lambda/latest/dg/services-apigateway.html). Configure CORS for `POST` and your exact CloudFront origin, including `https://` with no trailing slash.
5. **Frontend** — In `updateCounter()`, replace **both** the `location.origin` comparison URL and the `fetch()` URL with your own values. Upload `index.html` to the bucket root. When replacing a cached version, invalidate `/` and `/index.html` or wait for the cache to expire.

I set the stage's default [throttling](https://docs.aws.amazon.com/apigateway/latest/developerguide/http-api-throttling.html) to 2 requests per second with a burst of 5. All callers of this route share those limits. AWS applies them on a best-effort basis.

## Verify the deployment

Open your CloudFront URL and inspect **Network** in the browser developer tools. Look for `POST /visits` returning `200 OK` with a body such as `{"visitCount":12}`. Reload once and compare the response with the latest count in the Lambda logs in CloudWatch.

| Symptom | First check |
| --- | --- |
| The deployed page shows the local preview | Compare the browser origin with the URL in `updateCounter()`. |
| The API works in curl but the browser cannot read the response | Check the allowed origin and method in API Gateway. |
| The API returns `429` | Check the stage's throttling settings. |
| Lambda reports an update error | Check the execution role, table region and initial numeric value. |

## Next steps

- Add a read-only `GET /visits` route so returning browsers can display the count without incrementing it.
- Experiment with `localStorage` to reduce repeat counts in the same browser. Clearing browser data or switching devices would still affect the result.
