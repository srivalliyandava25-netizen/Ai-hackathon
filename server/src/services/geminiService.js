import { GoogleGenAI } from "@google/genai";
import { createGeminiDiagnostic, GeminiServiceError } from "./geminiErrors.js";

const model = "gemini-3.6-flash";
let genAI;

function getGenAI() {
  if (!process.env.GEMINI_API_KEY) {
    throw new GeminiServiceError("missing_api_key");
  }
  if (!genAI) {
    genAI = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        timeout: 30000,
        retryOptions: {
          attempts: 2,
        },
      },
    });
  }
  return genAI;
}

// JSON Schemas for the three service functions
const analyzeSkillGapsSchema = {
  type: "object",
  properties: {
    readinessScore: { type: "number" },
    strengths: { type: "array", items: { type: "string" } },
    skillGaps: {
      type: "array",
      items: {
        type: "object",
        properties: {
          skill: { type: "string" },
          severity: { type: "string", enum: ["low", "medium", "high"] },
          reason: { type: "string" },
        },
        required: ["skill", "severity", "reason"],
      },
    },
    verificationQuestions: {
      type: "array",
      items: {
        type: "object",
        properties: {
          question: { type: "string" },
          expectedConcept: { type: "string" },
        },
        required: ["question", "expectedConcept"],
      },
    },
  },
  required: ["readinessScore", "strengths", "skillGaps", "verificationQuestions"],
};

const roadmapSchema = {
  type: "object",
  properties: {
    roadmap: {
      type: "array",
      items: {
        type: "object",
        properties: {
          weekRange: { type: "string" },
          focus: { type: "string" },
          tasks: { type: "array", items: { type: "string" } },
        },
        required: ["weekRange", "focus", "tasks"],
      },
    },
    microProof: {
      type: "object",
      properties: {
        title: { type: "string" },
        gapTargeted: { type: "string" },
        prompt: { type: "string" },
        acceptanceCriteria: { type: "array", items: { type: "string" } },
      },
      required: ["title", "gapTargeted", "prompt", "acceptanceCriteria"],
    },
    recommendedProject: {
      type: "object",
      properties: {
        title: { type: "string" },
        difficulty: { type: "string" },
        techStack: { type: "array", items: { type: "string" } },
        whyItFits: { type: "string" },
      },
      required: ["title", "difficulty", "techStack", "whyItFits"],
    },
  },
  required: ["roadmap", "microProof", "recommendedProject"],
};

const evaluateMicroProofSchema = {
  type: "object",
  properties: {
    status: { type: "string", enum: ["passed", "needs_revision"] },
    scoreGain: { type: "number" },
    feedback: { type: "string" },
    missingDetails: { type: "array", items: { type: "string" } },
    nextStep: { type: "string" },
  },
  required: ["status", "scoreGain", "feedback", "missingDetails", "nextStep"],
};

/** Helper to generate content and parse JSON response */
async function generateJson(prompt, jsonSchema, sensitiveValues) {
  const config = {
    responseMimeType: "application/json",
    responseJsonSchema: jsonSchema,
  };
  let response;
  try {
    response = await getGenAI().models.generateContent({
      model,
      contents: prompt,
      config,
    });
  } catch (error) {
    if (error instanceof GeminiServiceError) throw error;
    const hasHttpStatus = Number.isInteger(error?.status) || Number.isInteger(error?.statusCode);
    const diagnosticError = hasHttpStatus ? error : { ...error, status: 504 };
    throw new GeminiServiceError(
      "provider_request_failed",
      createGeminiDiagnostic(diagnosticError, sensitiveValues),
    );
  }

  if (!response?.text) {
    throw new GeminiServiceError("empty_response");
  }
  try {
    return JSON.parse(response.text);
  } catch {
    throw new GeminiServiceError("invalid_response");
  }
}

/**
 * Analyze skill gaps based on the user's profile.
 * @param {Object} profile - { education, currentSkills, targetRole, weeklyHours, projectSummary }
 * @returns {Promise<Object>} Parsed JSON matching analyzeSkillGapsSchema
 */
export async function analyzeSkillGaps(profile) {
  const prompt = `You are an AI career advisor. Analyze the following user profile and compare it against the target role. Provide a readiness score (0‑100), a list of strengths, identified skill gaps with severity (low, medium, high) and a short reason, plus verification questions to test understanding.

Profile:
${JSON.stringify(profile, null, 2)}

Respond ONLY with JSON matching the provided schema.`;
  return await generateJson(prompt, analyzeSkillGapsSchema, Object.values(profile));
}

/**
 * Generate a weekly roadmap, a micro‑proof challenge, and a recommended project.
 * @param {Object} profile - same shape as above
 * @param {Array} skillGaps - array from analyzeSkillGaps output
 * @param {number} timelineWeeks - total number of weeks for the plan
 * @returns {Promise<Object>} Parsed JSON matching roadmapSchema
 */
export async function generateRoadmapAndProof(profile, skillGaps, timelineWeeks) {
  const prompt = `Create a detailed week‑by‑week learning roadmap for the next ${timelineWeeks} weeks based on the user's weeklyHours (${profile.weeklyHours}) and the provided skill gaps. Prioritize high‑severity gaps first. Also design ONE hands‑on micro‑proof challenge that targets a gap and ONE portfolio project recommendation that aligns with the target role.

Profile:
${JSON.stringify(profile, null, 2)}

Skill Gaps:
${JSON.stringify(skillGaps, null, 2)}

Respond ONLY with JSON matching the schema.`;
  return await generateJson(prompt, roadmapSchema, [profile, skillGaps, timelineWeeks].flat(Infinity));
}

/**
 * Evaluate a micro‑proof submission.
 * @param {Object} param0 - contains microProof, submission text, and currentScore.
 * @returns {Promise<Object>} Parsed JSON matching evaluateMicroProofSchema
 */
export async function evaluateMicroProof({ microProof, submission, currentScore }) {
  const prompt = `You are evaluating a student's micro‑proof submission.

Micro‑Proof details:
${JSON.stringify(microProof, null, 2)}

Submission:
${submission}

Current readiness score: ${currentScore}

Assess the submission against the acceptance criteria, assign a status (passed or needs_revision), calculate a score gain (0‑10), provide feedback, list any missing details, and suggest the next step.

Respond ONLY with JSON matching the schema.`;
  return await generateJson(prompt, evaluateMicroProofSchema, [microProof, submission, currentScore].flat(Infinity));
}
