import test from "node:test";
import assert from "node:assert/strict";
import {
  createGeminiDiagnostic,
  GeminiServiceError,
  toGeminiHttpError,
} from "../src/services/geminiErrors.js";

test("reports missing Gemini configuration without exposing credentials", () => {
  const result = toGeminiHttpError(new GeminiServiceError("missing_api_key"));
  assert.equal(result.status, 503);
  assert.match(result.message, /GEMINI_API_KEY/);
});

test("maps rejected credentials to an actionable provider error", () => {
  const result = toGeminiHttpError(new GeminiServiceError("provider_request_failed", { httpStatus: 403 }));
  assert.equal(result.status, 502);
  assert.match(result.message, /credentials/);
});

test("maps provider rate limits and outages to retryable errors", () => {
  assert.equal(toGeminiHttpError(new GeminiServiceError("provider_request_failed", { httpStatus: 429 })).status, 503);
  assert.equal(toGeminiHttpError(new GeminiServiceError("provider_request_failed", { httpStatus: 503 })).status, 503);
});

test("maps unavailable models and malformed model output to gateway errors", () => {
  assert.equal(toGeminiHttpError(new GeminiServiceError("provider_request_failed", { httpStatus: 404 })).status, 502);
  assert.equal(toGeminiHttpError(new GeminiServiceError("invalid_response")).status, 502);
  assert.equal(toGeminiHttpError(new GeminiServiceError("empty_response")).status, 502);
});

test("does not classify unrelated errors as Gemini provider errors", () => {
  assert.equal(toGeminiHttpError(new Error("database failure")), null);
});

test("maps Gemini 504 DEADLINE_EXCEEDED to retryable 503", () => {
  const result = toGeminiHttpError(
    new GeminiServiceError("provider_request_failed", { httpStatus: 504 })
  );
  assert.equal(result.status, 503);
  assert.match(result.message, /temporarily unavailable/);
});

test("maps Gemini 500 internal error to retryable 503", () => {
  const result = toGeminiHttpError(
    new GeminiServiceError("provider_request_failed", { httpStatus: 500 })
  );
  assert.equal(result.status, 503);
});

test("maps Gemini 502 bad gateway to retryable 503", () => {
  const result = toGeminiHttpError(
    new GeminiServiceError("provider_request_failed", { httpStatus: 502 })
  );
  assert.equal(result.status, 503);
});

test("maps Gemini rate limit 429 to retryable 503", () => {
  const result = toGeminiHttpError(
    new GeminiServiceError("provider_request_failed", { httpStatus: 429 })
  );
  assert.equal(result.status, 503);
});

test("does not retry permanent credential errors 401/403 — returns 502", () => {
  assert.equal(
    toGeminiHttpError(new GeminiServiceError("provider_request_failed", { httpStatus: 401 })).status,
    502
  );
  assert.equal(
    toGeminiHttpError(new GeminiServiceError("provider_request_failed", { httpStatus: 403 })).status,
    502
  );
});

test("does not retry invalid request 400 — returns 502", () => {
  const result = toGeminiHttpError(
    new GeminiServiceError("provider_request_failed", { httpStatus: 400 })
  );
  assert.equal(result.status, 502);
});

test("GET career plan: database errors are not mapped to Gemini errors", () => {
  const result = toGeminiHttpError(new Error("Student plan not found"));
  assert.equal(result, null);
});

test("GET career plan: MongoDB connection errors are not mapped to Gemini errors", () => {
  const result = toGeminiHttpError(new Error("MongoServerSelectionError: connect ECONNREFUSED"));
  assert.equal(result, null);
});

test("maps Gemini 5xx outage to retryable 503 for analyze-gaps", () => {
  const result = toGeminiHttpError(new GeminiServiceError("provider_request_failed", { httpStatus: 503 }));
  assert.equal(result.status, 503);
  assert.match(result.message, /temporarily unavailable/);
});

test("maps Gemini 500 to retryable 503 for analyze-gaps", () => {
  const result = toGeminiHttpError(new GeminiServiceError("provider_request_failed", { httpStatus: 500 }));
  assert.equal(result.status, 503);
});

test("maps Gemini 502 bad gateway to retryable 503 for analyze-gaps", () => {
  const result = toGeminiHttpError(new GeminiServiceError("provider_request_failed", { httpStatus: 502 }));
  assert.equal(result.status, 503);
});

test("maps Gemini 504 gateway timeout to retryable 503 for analyze-gaps", () => {
  const result = toGeminiHttpError(new GeminiServiceError("provider_request_failed", { httpStatus: 504 }));
  assert.equal(result.status, 503);
});

test("GET career plan: database errors are not mapped to Gemini errors", () => {
  const result = toGeminiHttpError(new Error("Student plan not found"));
  assert.equal(result, null);
});

test("GET career plan: MongoDB connection errors are not mapped to Gemini errors", () => {
  const result = toGeminiHttpError(new Error("MongoServerSelectionError: connect ECONNREFUSED"));
  assert.equal(result, null);
});

test("redacts credentials and user data while preserving safe provider diagnostics", () => {
  const apiKey = "test-gemini-secret-key";
  const userEmail = "student@example.test";
  const profileText = "my private project summary";
  const previousKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = apiKey;
  try {
    const diagnostic = createGeminiDiagnostic(
      Object.assign(new Error(`Invalid request for ${profileText}, ${userEmail}, ${apiKey}; Authorization: Bearer ${apiKey}`), {
        status: 400,
        error: {
          code: 400,
          status: "INVALID_ARGUMENT",
          message: `Invalid request for ${profileText}, ${userEmail}, ${apiKey}`,
          details: [
            {
              "@type": "type.googleapis.com/google.rpc.ErrorInfo",
              errorInfo: {
                reason: "INVALID_ARGUMENT",
                domain: "googleapis.com",
                metadata: { apiKey, userEmail },
              },
            },
            {
              badRequest: {
                fieldViolations: [{
                  field: "config.responseJsonSchema",
                  description: profileText,
                }],
              },
            },
          ],
        },
      }),
      [userEmail, [profileText]],
    );

    const serialized = JSON.stringify(diagnostic);
    assert.equal(diagnostic.httpStatus, 400);
    assert.equal(diagnostic.googleCode, 400);
    assert.equal(diagnostic.googleStatus, "INVALID_ARGUMENT");
    assert.deepEqual(diagnostic.reasons, ["INVALID_ARGUMENT"]);
    assert.deepEqual(diagnostic.fieldViolations, ["config.responseJsonSchema"]);
    assert.doesNotMatch(serialized, new RegExp(apiKey));
    assert.doesNotMatch(serialized, new RegExp(userEmail));
    assert.doesNotMatch(serialized, new RegExp(profileText));
    assert.doesNotMatch(serialized, /metadata|description/);
  } finally {
    if (previousKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = previousKey;
  }
});
