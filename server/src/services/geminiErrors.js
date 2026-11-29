export class GeminiServiceError extends Error {
  constructor(code, diagnostics = {}) {
    super(code);
    this.name = "GeminiServiceError";
    this.code = code;
    this.diagnostics = diagnostics;
    if (Number.isInteger(diagnostics.httpStatus)) {
      this.providerStatus = diagnostics.httpStatus;
    }
  }
}

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function collectSensitiveValues(values) {
  const collected = [];
  const visit = (value) => {
    if (typeof value === "string") {
      collected.push(value);
      return;
    }
    if (Array.isArray(value)) {
      value.forEach(visit);
      return;
    }
    if (value && typeof value === "object") {
      const plainValue = typeof value.toJSON === "function" ? value.toJSON() : value;
      if (plainValue !== value) {
        visit(plainValue);
      } else if (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null) {
        Object.values(value).forEach(visit);
      }
    }
  };
  values.forEach(visit);
  return collected;
}

function getProviderPayload(error) {
  if (isObject(error?.error)) return error.error;

  if (typeof error?.body === "string") {
    try {
      const body = JSON.parse(error.body);
      if (isObject(body?.error)) return body.error;
      if (isObject(body)) return body;
    } catch {
      return {};
    }
  }

  return {};
}

function redactText(value, sensitiveValues) {
  if (typeof value !== "string") return undefined;
  let text = value.replace(/\s+/g, " ").trim();
  const secrets = [
    process.env.GEMINI_API_KEY,
    process.env.GOOGLE_API_KEY,
    ...collectSensitiveValues(sensitiveValues),
  ]
    .filter((secret) => typeof secret === "string" && secret.trim().length >= 3)
    .sort((left, right) => right.length - left.length);

  for (const secret of secrets) {
    const escaped = secret.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    text = text.replace(new RegExp(escaped, "gi"), "[REDACTED]");
  }

  text = text
    .replace(/((?:authorization|x-goog-api-key|api[_ -]?key)\s*[:=]\s*)(?:bearer\s+)?[^\s,;]+/gi, "$1[REDACTED]")
    .replace(/\bbearer\s+[A-Za-z0-9._~+/-]+=*/gi, "Bearer [REDACTED]")
    .replace(/\b(?:AIza[0-9A-Za-z_-]{20,}|ya29\.[0-9A-Za-z_-]+)/g, "[REDACTED_TOKEN]")
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "[REDACTED_EMAIL]")
    .replace(/\+?\d[\d(). -]{7,}\d/g, "[REDACTED_NUMBER]");

  return text.slice(0, 600);
}

function getProviderDetails(payload, sensitiveValues) {
  const reasons = new Set();
  const domains = new Set();
  const types = new Set();
  const fieldViolations = new Set();

  for (const detail of Array.isArray(payload.details) ? payload.details : []) {
    if (!isObject(detail)) continue;
    const errorInfo = isObject(detail.errorInfo) ? detail.errorInfo : {};
    for (const reason of [detail.reason, errorInfo.reason]) {
      const safeReason = redactText(reason, sensitiveValues);
      if (safeReason) reasons.add(safeReason);
    }
    const safeDomain = redactText(errorInfo.domain, sensitiveValues);
    if (safeDomain) domains.add(safeDomain);
    const safeType = redactText(detail["@type"], sensitiveValues);
    if (safeType) types.add(safeType);

    const violations = detail.badRequest?.fieldViolations;
    for (const violation of Array.isArray(violations) ? violations : []) {
      const field = redactText(violation?.field, sensitiveValues);
      if (field) fieldViolations.add(field);
    }
  }

  return {
    reasons: [...reasons],
    domains: [...domains],
    detailTypes: [...types],
    fieldViolations: [...fieldViolations],
  };
}

export function createGeminiDiagnostic(error, sensitiveValues = []) {
  const payload = getProviderPayload(error);
  const rawHttpStatus = [error?.status, error?.statusCode, payload.code]
    .find((status) => Number.isInteger(status));
  const rawGoogleCode = payload.code ?? error?.code;
  const rawGoogleStatus = payload.status;
  const message = redactText(payload.message || error?.message, sensitiveValues);

  return {
    httpStatus: rawHttpStatus,
    googleCode: Number.isInteger(rawGoogleCode)
      ? rawGoogleCode
      : redactText(rawGoogleCode, sensitiveValues),
    googleStatus: redactText(rawGoogleStatus, sensitiveValues),
    message,
    ...getProviderDetails(payload, sensitiveValues),
  };
}

export function toGeminiHttpError(error) {
  if (!(error instanceof GeminiServiceError)) return null;

  if (error.code === "missing_api_key") {
    return {
      status: 503,
      message: "Gemini is not configured. Set GEMINI_API_KEY on the server.",
    };
  }
  if (error.code === "empty_response" || error.code === "invalid_response") {
    return {
      status: 502,
      message: "Gemini returned an unusable response. Please try again.",
    };
  }
  if (error.providerStatus === 401 || error.providerStatus === 403) {
    return {
      status: 502,
      message: "Gemini rejected the server credentials. Verify the API key and Gemini API access.",
    };
  }
  if (error.providerStatus === 429) {
    return {
      status: 503,
      message: "Gemini rate limit or quota reached. Please try again later.",
    };
  }
  if (error.providerStatus === 404) {
    return {
      status: 502,
      message: "The configured Gemini model is unavailable. Check the model configuration.",
    };
  }
  if (error.providerStatus >= 500) {
    return {
      status: 503,
      message: "Gemini is temporarily unavailable. Please try again later.",
    };
  }
  if (error.providerStatus !== undefined) {
    return {
      status: 502,
      message: "Gemini rejected the request. Check the model and request configuration.",
    };
  }

  return {
    status: 503,
    message: "Could not reach Gemini. Check the server network and try again.",
  };
}
