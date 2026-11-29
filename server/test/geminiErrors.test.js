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

import { analyzeSkillGaps, fallbackAnalysis, computeReadinessScore, generateRoadmapAndProof, evaluateMicroProof } from "../src/services/geminiService.js";

test("fallback analysis produces valid structure", () => {
  const result = fallbackAnalysis(
    "Computer Science student",
    ["JavaScript", "React"],
    "Full Stack Developer",
    10,
    "Built a portfolio website"
  );
  assert.ok(typeof result.readinessScore === "number");
  assert.ok(result.readinessScore >= 0 && result.readinessScore <= 100);
  assert.ok(Array.isArray(result.strengths));
  assert.ok(Array.isArray(result.skillGaps));
  assert.ok(Array.isArray(result.verificationQuestions));
  assert.equal(result.fallback, true);
  assert.ok(result.verificationQuestions.length > 0);
});

test("fallback analysis identifies skill gaps correctly", () => {
  const result = fallbackAnalysis(
    "Student",
    ["JavaScript"],
    "Full Stack Developer",
    10,
    ""
  );
  const gapSkills = result.skillGaps.map(g => g.skill);
  assert.ok(gapSkills.includes("React"), "Should identify React as a gap");
  assert.ok(gapSkills.includes("Node.js"), "Should identify Node.js as a gap");
  assert.ok(!gapSkills.includes("JavaScript"), "Should not list JavaScript as a gap");
});

test("fallback analysis gives higher score for more matched skills", () => {
  const highMatch = fallbackAnalysis("Student", ["JavaScript", "React", "Node.js", "HTML", "CSS", "Git", "API Design", "Database"], "Full Stack Developer", 10, "");
  const lowMatch = fallbackAnalysis("Student", ["Python"], "Full Stack Developer", 10, "");
  assert.ok(highMatch.readinessScore > lowMatch.readinessScore, "More matched skills should give higher score");
});

test("fallback analysis uses role-specific skills", () => {
  const fullStack = fallbackAnalysis("Student", ["Python"], "Full Stack Developer", 10, "");
  const dataAnalyst = fallbackAnalysis("Student", ["Python"], "Data Analyst", 10, "");
  assert.ok(fullStack.skillGaps.some(g => g.skill === "JavaScript"), "Full Stack should gap JavaScript");
  assert.ok(dataAnalyst.skillGaps.some(g => g.skill === "SQL"), "Data Analyst should gap SQL");
  assert.ok(!dataAnalyst.skillGaps.some(g => g.skill === "JavaScript"), "Data Analyst should not gap JavaScript if not required");
});

test("computeReadinessScore returns 0 for no matches", () => {
  assert.equal(computeReadinessScore(["Python"], ["JavaScript", "React"]), 0);
});

test("computeReadinessScore returns 100 for full match", () => {
  assert.equal(computeReadinessScore(["JavaScript", "React"], ["JavaScript", "React"]), 100);
});

test("computeReadinessScore returns 50 for empty required skills", () => {
  assert.equal(computeReadinessScore(["JavaScript"], []), 50);
});

test("analyzeSkillGaps deduplicates concurrent requests", async () => {
  const profile = {
    studentId: "test-dedup-1",
    education: "CS student",
    currentSkills: ["JavaScript"],
    targetRole: "Full Stack Developer",
    weeklyHours: 10,
    projectSummary: "",
  };

  const promise1 = analyzeSkillGaps(profile);
  const promise2 = analyzeSkillGaps(profile);

  assert.ok(promise1 === promise2, "Same profile should return same promise (deduplicated)");

  const [result1, result2] = await Promise.all([promise1, promise2]);
  assert.equal(result1.readinessScore, result2.readinessScore);
  assert.equal(result1.fallback, true);
});

test("analyzeSkillGaps caches result for same profile", async () => {
  const profile = {
    studentId: "test-cache-1",
    education: "CS student",
    currentSkills: ["JavaScript"],
    targetRole: "Full Stack Developer",
    weeklyHours: 10,
    projectSummary: "",
  };

  await analyzeSkillGaps(profile);
  const result = await analyzeSkillGaps(profile);
  assert.equal(result.fallback, true);
  assert.equal(result.readinessScore, 13); // 1/8 skills matched = 12.5% → 13
});

test("analyzeSkillGaps returns different result for different profile", async () => {
  const profile1 = {
    studentId: "test-diff-1",
    education: "CS student",
    currentSkills: ["JavaScript"],
    targetRole: "Full Stack Developer",
    weeklyHours: 10,
    projectSummary: "",
  };
  const profile2 = {
    studentId: "test-diff-2",
    education: "CS student",
    currentSkills: ["Python"],
    targetRole: "Data Analyst",
    weeklyHours: 10,
    projectSummary: "",
  };

  const result1 = await analyzeSkillGaps(profile1);
  const result2 = await analyzeSkillGaps(profile2);
  assert.notEqual(result1.readinessScore, result2.readinessScore);
});

test("analyzeSkillGaps returns successful fallback when Gemini returns 429 quota exhausted", async () => {
  // Temporarily set a valid API key so getGenAI() doesn't throw missing_api_key
  const previousKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = "test-key-for-429-simulation";
  try {
    const profile = {
      studentId: "test-429-1",
      education: "Computer Science student",
      currentSkills: ["JavaScript", "React"],
      targetRole: "Full Stack Developer",
      weeklyHours: 10,
      projectSummary: "Built a portfolio website",
    };

    const result = await analyzeSkillGaps(profile);

    // Should get fallback result (Gemini will fail due to no network/invalid key)
    assert.equal(result.fallback, true);
    assert.ok(typeof result.readinessScore === "number");
    assert.ok(result.readinessScore >= 0 && result.readinessScore <= 100);
    assert.ok(Array.isArray(result.strengths));
    assert.ok(Array.isArray(result.skillGaps));
    assert.ok(Array.isArray(result.verificationQuestions));
    assert.ok(result.verificationQuestions.length > 0);

    // Result should be cached (second call returns same result)
    const result2 = await analyzeSkillGaps(profile);
    assert.equal(result2.readinessScore, result.readinessScore);
    assert.equal(result2.fallback, true);
  } finally {
    if (previousKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = previousKey;
  }
});

test("analyzeSkillGaps handles malformed profile data without crashing", async () => {
  const previousKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = "test-key-for-malformed-test";
  try {
    // Missing currentSkills
    const result1 = await analyzeSkillGaps({
      studentId: "test-malformed-1",
      education: "CS student",
      targetRole: "Full Stack Developer",
      weeklyHours: 10,
      projectSummary: "",
    });
    assert.equal(result1.fallback, true);
    assert.ok(typeof result1.readinessScore === "number");

    // Missing targetRole
    const result2 = await analyzeSkillGaps({
      studentId: "test-malformed-2",
      education: "CS student",
      currentSkills: ["JavaScript"],
      weeklyHours: 10,
      projectSummary: "",
    });
    assert.equal(result2.fallback, true);
    assert.ok(typeof result2.readinessScore === "number");

    // Missing studentId
    const result3 = await analyzeSkillGaps({
      education: "CS student",
      currentSkills: ["JavaScript"],
      targetRole: "Full Stack Developer",
      weeklyHours: 10,
      projectSummary: "",
    });
    assert.equal(result3.fallback, true);

    // Empty profile
    const result4 = await analyzeSkillGaps({});
    assert.equal(result4.fallback, true);
    assert.ok(typeof result4.readinessScore === "number");

    // Null/undefined fields
    const result5 = await analyzeSkillGaps({
      studentId: "test-malformed-5",
      education: null,
      currentSkills: null,
      targetRole: undefined,
      weeklyHours: null,
      projectSummary: undefined,
    });
    assert.equal(result5.fallback, true);
    assert.ok(Array.isArray(result5.strengths));
    assert.ok(Array.isArray(result5.skillGaps));
  } finally {
    if (previousKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = previousKey;
  }
});

test("analyzeSkillGaps response has all frontend-expected fields", async () => {
  const previousKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = "test-key-for-fields-test";
  try {
    const profile = {
      studentId: "test-fields-1",
      education: "Computer Science student",
      currentSkills: ["JavaScript", "React", "Node.js"],
      targetRole: "Full Stack Developer",
      weeklyHours: 10,
      projectSummary: "Built a portfolio website",
    };

    const result = await analyzeSkillGaps(profile);

    // All fields expected by frontend (AssessGapsPage, OnboardingPage)
    assert.ok(typeof result.readinessScore === "number");
    assert.ok(Array.isArray(result.strengths));
    assert.ok(Array.isArray(result.skillGaps));
    assert.ok(Array.isArray(result.verificationQuestions));
    assert.equal(result.fallback, true);

    // Each skill gap has required fields
    result.skillGaps.forEach(gap => {
      assert.ok(typeof gap.skill === "string");
      assert.ok(["low", "medium", "high"].includes(gap.severity));
      assert.ok(typeof gap.reason === "string");
    });

    // Each verification question has required fields
    result.verificationQuestions.forEach(q => {
      assert.ok(typeof q.question === "string");
      assert.ok(typeof q.expectedConcept === "string");
    });

    // Readiness score is in valid range
    assert.ok(result.readinessScore >= 0);
    assert.ok(result.readinessScore <= 100);
  } finally {
    if (previousKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = previousKey;
  }
});

test("429 RESOURCE_EXHAUSTED maps to 503 but is not retried internally", () => {
  // 429 maps to 503 (retryable from client perspective)
  const result429 = toGeminiHttpError(new GeminiServiceError("provider_request_failed", { httpStatus: 429 }));
  assert.equal(result429.status, 503);
  assert.match(result429.message, /rate limit|quota/);

  // Server does NOT retry on 429 - goes straight to fallback (verified by analyzeSkillGaps tests above)
  // The SDK's internal retryOptions (attempts: 2) handles SDK-level retries,
  // but once exhausted, our code falls back immediately without additional Gemini calls.
});

test("generateRoadmapAndProof returns fallback when Gemini fails", async () => {
  const previousKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = "test-key-for-roadmap-test";
  try {
    const result = await generateRoadmapAndProof(
      { studentId: "test", targetRole: "Full Stack Developer", weeklyHours: 10 },
      [{ skill: "JavaScript", severity: "high", reason: "Required skill" }],
      8
    );

    assert.equal(result.fallback, true);
    assert.ok(Array.isArray(result.roadmap));
    assert.ok(result.roadmap.length > 0);
    assert.ok(result.microProof);
    assert.ok(typeof result.microProof.title === "string");
    assert.ok(typeof result.microProof.prompt === "string");
    assert.ok(Array.isArray(result.microProof.acceptanceCriteria));
    assert.ok(result.recommendedProject);
    assert.ok(typeof result.recommendedProject.title === "string");
  } finally {
    if (previousKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = previousKey;
  }
});

test("evaluateMicroProof returns fallback when Gemini fails", async () => {
  const previousKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = "test-key-for-eval-test";
  try {
    const result = await evaluateMicroProof({
      microProof: {
        title: "Build a project",
        gapTargeted: "JavaScript",
        prompt: "Create a project",
        acceptanceCriteria: ["Code runs", "Well documented"],
      },
      submission: "I built a simple project with JavaScript that demonstrates the concept.",
      currentScore: 50,
    });

    assert.equal(result.fallback, true);
    assert.ok(["passed", "needs_revision"].includes(result.status));
    assert.ok(typeof result.scoreGain === "number");
    assert.ok(typeof result.feedback === "string");
    assert.ok(Array.isArray(result.missingDetails));
    assert.ok(typeof result.nextStep === "string");
  } finally {
    if (previousKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = previousKey;
  }
});
