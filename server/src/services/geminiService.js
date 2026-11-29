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

// In-memory request deduplication and result cache
const inflightRequests = new Map();
const resultCache = new Map();

function cacheKey(studentId, profile) {
  return `${studentId}:${JSON.stringify(profile)}`;
}

function getCachedResult(key) {
  return resultCache.get(key);
}

function setCachedResult(key, result) {
  resultCache.set(key, result);
}

// Role -> required skills mapping for deterministic fallback analysis
const ROLE_SKILLS = {
  "Full Stack Developer": [
    "JavaScript", "React", "Node.js", "HTML", "CSS", "Git", "API Design", "Database"
  ],
  "AI/ML Engineer": [
    "Python", "Machine Learning", "TensorFlow", "PyTorch", "Data Preprocessing", "Statistics", "SQL"
  ],
  "Backend Engineer": [
    "Node.js", "Python", "SQL", "API Design", "Server Architecture", "Git", "Authentication"
  ],
  "Frontend Engineer": [
    "JavaScript", "React", "HTML", "CSS", "UI/UX", "Git", "Responsive Design"
  ],
  "Data Analyst": [
    "SQL", "Python", "Data Visualization", "Statistics", "Excel", "Tableau", "Power BI"
  ],
};

export function computeReadinessScore(currentSkills, requiredSkills) {
  if (requiredSkills.length === 0) return 50;
  const matched = currentSkills.filter(s =>
    requiredSkills.some(r => r.toLowerCase() === s.toLowerCase())
  ).length;
  return Math.round((matched / requiredSkills.length) * 100);
}

export function fallbackAnalysis(education, currentSkills, targetRole, weeklyHours, projectSummary) {
  const requiredSkills = ROLE_SKILLS[targetRole] || ROLE_SKILLS["Full Stack Developer"];
  const matchedSkills = currentSkills.filter(s =>
    requiredSkills.some(r => r.toLowerCase() === s.toLowerCase())
  );
  const skillGaps = requiredSkills.filter(r =>
    !currentSkills.some(s => s.toLowerCase() === r.toLowerCase())
  ).map((skill, index) => ({
    skill,
    severity: index < 2 ? "high" : index < 4 ? "medium" : "low",
    reason: `Required for ${targetRole} but not listed in current skills.`,
  }));
  const score = computeReadinessScore(currentSkills, requiredSkills);
  const strengths = matchedSkills.length > 0
    ? matchedSkills
    : ["Basic programming understanding"];
  const verificationQuestions = [
    `Describe a project where you used ${currentSkills[0] || "your primary skill"}.`,
    `How do you approach learning a new technology for ${targetRole}?`,
    `What experience do you have with ${skillGaps[0]?.skill || "the target role's required skills"}?`,
  ];

  return {
    readinessScore: score,
    strengths,
    skillGaps,
    verificationQuestions,
    fallback: true,
  };
}

// JSON Schemas for the service functions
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
 * Supports request deduplication, result caching, and deterministic fallback.
 * @param {Object} profile - { studentId, education, currentSkills, targetRole, weeklyHours, projectSummary }
 * @returns {Promise<Object>} Parsed JSON matching analyzeSkillGapsSchema
 */
export function analyzeSkillGaps(profile) {
  const { studentId, education, currentSkills, targetRole, weeklyHours, projectSummary } = profile;
  const key = cacheKey(studentId, profile);

  // Return cached result if profile unchanged
  const cached = getCachedResult(key);
  if (cached) return cached;

  // Deduplicate in-flight requests
  if (inflightRequests.has(key)) {
    return inflightRequests.get(key);
  }

  const promise = (async () => {
    try {
      const optimizedPrompt = `Analyze this profile for target role "${targetRole}":
Education: ${education}
Skills: ${currentSkills.join(", ")}
Weekly hours: ${weeklyHours}
Project: ${projectSummary}

Provide readiness score (0-100), strengths, skill gaps with severity and reason, plus verification questions. Respond ONLY with JSON.`;
      const result = await generateJson(optimizedPrompt, analyzeSkillGapsSchema, Object.values(profile));
      setCachedResult(key, result);
      return result;
    } catch (error) {
      // Fall back to deterministic rule-based analysis when Gemini fails
      const fallback = fallbackAnalysis(education, currentSkills, targetRole, weeklyHours, projectSummary);
      setCachedResult(key, fallback);
      return fallback;
    } finally {
      inflightRequests.delete(key);
    }
  })();

  inflightRequests.set(key, promise);
  return promise;
}

/**
 * Generate a weekly roadmap, a micro‑proof challenge, and a recommended project.
 * @param {Object} profile - same shape as above
 * @param {Array} skillGaps - array from analyzeSkillGaps output
 * @param {number} timelineWeeks - total number of weeks for the plan
 * @returns {Promise<Object>} Parsed JSON matching roadmapSchema
 */
export async function generateRoadmapAndProof(profile, skillGaps, timelineWeeks) {
  const prompt = `Create a week‑by‑week roadmap for ${timelineWeeks} weeks based on weekly hours ${profile.weeklyHours} and skill gaps. Prioritize high‑severity gaps. Include ONE micro‑proof challenge and ONE portfolio project.

Profile: ${JSON.stringify(profile)}
Skill Gaps: ${JSON.stringify(skillGaps)}

Respond ONLY with JSON matching the schema.`;
  return await generateJson(prompt, roadmapSchema, [profile, skillGaps, timelineWeeks].flat(Infinity));
}

/**
 * Evaluate a micro‑proof submission.
 * @param {Object} param0 - contains microProof, submission text, and currentScore.
 * @returns {Promise<Object>} Parsed JSON matching evaluateMicroProofSchema
 */
export async function evaluateMicroProof({ microProof, submission, currentScore }) {
  const prompt = `Evaluate this micro‑proof submission.

Micro‑Proof: ${JSON.stringify(microProof)}
Submission: ${submission}
Current readiness score: ${currentScore}

Assess against acceptance criteria, assign status (passed/needs_revision), score gain (0-10), feedback, missing details, next step. Respond ONLY with JSON.`;
  return await generateJson(prompt, evaluateMicroProofSchema, [microProof, submission, currentScore].flat(Infinity));
}
