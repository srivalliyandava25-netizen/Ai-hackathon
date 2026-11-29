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
  // Validate inputs safely - never crash on malformed profile data
  const safeEducation = typeof education === "string" ? education : "";
  const safeCurrentSkills = Array.isArray(currentSkills) ? currentSkills : [];
  const safeTargetRole = typeof targetRole === "string" ? targetRole : "Full Stack Developer";
  const safeWeeklyHours = typeof weeklyHours === "number" && weeklyHours > 0 ? weeklyHours : 10;
  const safeProjectSummary = typeof projectSummary === "string" ? projectSummary : "";

  const requiredSkills = ROLE_SKILLS[safeTargetRole] || ROLE_SKILLS["Full Stack Developer"];
  const matchedSkills = safeCurrentSkills.filter(s =>
    requiredSkills.some(r => r.toLowerCase() === s.toLowerCase())
  );
  const skillGaps = requiredSkills.filter(r =>
    !safeCurrentSkills.some(s => s.toLowerCase() === r.toLowerCase())
  ).map((skill, index) => ({
    skill,
    severity: index < 2 ? "high" : index < 4 ? "medium" : "low",
    reason: `Required for ${safeTargetRole} but not listed in current skills.`,
  }));
  const score = computeReadinessScore(safeCurrentSkills, requiredSkills);
  const strengths = matchedSkills.length > 0
    ? matchedSkills
    : ["Basic programming understanding"];
  const verificationQuestions = [
    { question: `Describe a project where you used ${safeCurrentSkills[0] || "your primary skill"}.`, expectedConcept: safeCurrentSkills[0] || "primary skill" },
    { question: `How do you approach learning a new technology for ${safeTargetRole}?`, expectedConcept: "Learning strategy and self-directed study" },
    { question: `What experience do you have with ${skillGaps[0]?.skill || "the target role's required skills"}?`, expectedConcept: skillGaps[0]?.skill || "Practical experience with required skills" },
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
  // Validate inputs safely - never crash on malformed profile data
  const studentId = typeof profile?.studentId === "string" ? profile.studentId : "unknown";
  const education = typeof profile?.education === "string" ? profile.education : "";
  const currentSkills = Array.isArray(profile?.currentSkills) ? profile.currentSkills : [];
  const targetRole = typeof profile?.targetRole === "string" ? profile.targetRole : "Full Stack Developer";
  const weeklyHours = typeof profile?.weeklyHours === "number" && profile.weeklyHours > 0 ? profile.weeklyHours : 10;
  const projectSummary = typeof profile?.projectSummary === "string" ? profile.projectSummary : "";

  const key = cacheKey(studentId, { education, currentSkills, targetRole, weeklyHours, projectSummary });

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
      const result = await generateJson(optimizedPrompt, analyzeSkillGapsSchema, Object.values({ education, currentSkills, targetRole, weeklyHours, projectSummary }));
      setCachedResult(key, result);
      return result;
    } catch (error) {
      // Treat 429 RESOURCE_EXHAUSTED as non-retryable - go straight to fallback
      const providerStatus = error?.providerStatus;
      if (providerStatus === 429) {
        console.error("Gemini daily quota exhausted; using rule-based fallback analysis");
      } else {
        console.error("Gemini request failed; using rule-based fallback analysis:", error?.message || String(error));
      }

      // Fall back to deterministic rule-based analysis when Gemini fails
      let fallback;
      try {
        fallback = fallbackAnalysis(education, currentSkills, targetRole, weeklyHours, projectSummary);
      } catch (fallbackError) {
        // Last-resort minimal fallback if even the rule-based analysis fails
        fallback = {
          readinessScore: 50,
          strengths: currentSkills.length > 0 ? currentSkills : ["Basic programming understanding"],
          skillGaps: [],
          verificationQuestions: [
            "Describe a project where you used your primary skill.",
            "How do you approach learning a new technology?",
            "What experience do you have with the target role's required skills?",
          ],
          fallback: true,
        };
      }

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
 * Falls back to deterministic rule-based generation if Gemini is unavailable.
 * @param {Object} profile - same shape as above
 * @param {Array} skillGaps - array from analyzeSkillGaps output
 * @param {number} timelineWeeks - total number of weeks for the plan
 * @returns {Promise<Object>} Parsed JSON matching roadmapSchema
 */
export async function generateRoadmapAndProof(profile, skillGaps, timelineWeeks) {
  try {
    const prompt = `Create a week‑by‑week roadmap for ${timelineWeeks} weeks based on weekly hours ${profile.weeklyHours} and skill gaps. Prioritize high‑severity gaps. Include ONE micro‑proof challenge and ONE portfolio project.

Profile: ${JSON.stringify(profile)}
Skill Gaps: ${JSON.stringify(skillGaps)}

Respond ONLY with JSON matching the schema.`;
    return await generateJson(prompt, roadmapSchema, [profile, skillGaps, timelineWeeks].flat(Infinity));
  } catch (error) {
    const providerStatus = error?.providerStatus;
    if (providerStatus === 429) {
      console.error("Gemini daily quota exhausted; using rule-based fallback roadmap");
    } else {
      console.error("Gemini roadmap generation failed; using rule-based fallback:", error?.message || String(error));
    }
    return fallbackRoadmap(profile, skillGaps, timelineWeeks);
  }
}

/**
 * Evaluate a micro‑proof submission.
 * Falls back to deterministic rule-based evaluation if Gemini is unavailable.
 * @param {Object} param0 - contains microProof, submission text, and currentScore.
 * @returns {Promise<Object>} Parsed JSON matching evaluateMicroProofSchema
 */
export async function evaluateMicroProof({ microProof, submission, currentScore }) {
  try {
    const prompt = `Evaluate this micro‑proof submission.

Micro‑Proof: ${JSON.stringify(microProof)}
Submission: ${submission}
Current readiness score: ${currentScore}

Assess against acceptance criteria, assign status (passed/needs_revision), score gain (0-10), feedback, missing details, next step. Respond ONLY with JSON.`;
    return await generateJson(prompt, evaluateMicroProofSchema, [microProof, submission, currentScore].flat(Infinity));
  } catch (error) {
    const providerStatus = error?.providerStatus;
    if (providerStatus === 429) {
      console.error("Gemini daily quota exhausted; using rule-based fallback evaluation");
    } else {
      console.error("Gemini proof evaluation failed; using rule-based fallback:", error?.message || String(error));
    }
    return fallbackEvaluateMicroProof({ microProof, submission, currentScore });
  }
}

function fallbackRoadmap(profile, skillGaps, timelineWeeks) {
  const safeTimeline = typeof timelineWeeks === "number" && timelineWeeks > 0 ? timelineWeeks : 8;
  const safeWeeklyHours = typeof profile?.weeklyHours === "number" && profile.weeklyHours > 0 ? profile.weeklyHours : 10;
  const safeSkillGaps = Array.isArray(skillGaps) ? skillGaps : [];
  const safeTargetRole = typeof profile?.targetRole === "string" ? profile.targetRole : "Full Stack Developer";
  const safeCurrentSkills = Array.isArray(profile?.currentSkills) ? profile.currentSkills : [];

  const weeksPerGap = Math.ceil(safeTimeline / Math.max(safeSkillGaps.length, 1));
  const roadmap = [];
  let currentWeek = 1;

  safeSkillGaps.forEach((gap, index) => {
    const weekRange = `Week ${currentWeek}-${Math.min(currentWeek + weeksPerGap - 1, safeTimeline)}`;
    const tasks = [
      `Study fundamentals of ${gap.skill}`,
      `Complete a hands-on exercise for ${gap.skill}`,
      `Build a small project demonstrating ${gap.skill}`,
    ];
    roadmap.push({
      weekRange,
      focus: `Address ${gap.skill} gap (${gap.severity} severity)`,
      tasks: tasks.slice(0, Math.min(3, safeWeeklyHours / 2 || 2)),
    });
    currentWeek += weeksPerGap;
    if (currentWeek > safeTimeline) return;
  });

  // Fill remaining weeks with review and practice
  while (currentWeek <= safeTimeline) {
    roadmap.push({
      weekRange: `Week ${currentWeek}`,
      focus: "Review and practice",
      tasks: ["Review previous week's material", "Complete practice exercises"],
    });
    currentWeek++;
  }

  const microProof = {
    title: `Build a ${safeTargetRole} project`,
    gapTargeted: safeSkillGaps[0]?.skill || "primary skill gap",
    prompt: `Create a small project that demonstrates your ability to work with ${safeSkillGaps[0]?.skill || "the target skills"}. Include documentation and a working example.`,
    acceptanceCriteria: [
      "Project builds and runs without errors",
      "Code is well-organized and documented",
      "Project demonstrates the target skill",
    ],
  };

  const recommendedProject = {
    title: `${safeTargetRole} Portfolio Project`,
    difficulty: "intermediate",
    techStack: safeCurrentSkills.slice(0, 3) || ["JavaScript", "React"],
    whyItFits: `Applies ${safeTargetRole} skills in a practical, portfolio-ready project.`,
  };

  return { roadmap, microProof, recommendedProject, fallback: true };
}

function fallbackEvaluateMicroProof({ microProof, submission, currentScore }) {
  const safeCurrentScore = typeof currentScore === "number" ? currentScore : 0;
  const safeSubmission = typeof submission === "string" ? submission : "";
  const safeMicroProof = microProof && typeof microProof === "object" ? microProof : {};
  const acceptanceCriteria = Array.isArray(safeMicroProof.acceptanceCriteria) ? safeMicroProof.acceptanceCriteria : [];

  // Simple heuristic: longer, more detailed submissions are more likely to pass
  const wordCount = safeSubmission.trim().split(/\s+/).filter(Boolean).length;
  const criteriaMet = acceptanceCriteria.length > 0 ? Math.min(wordCount / 10, acceptanceCriteria.length) : 1;
  const passed = wordCount >= 50 && criteriaMet >= acceptanceCriteria.length * 0.7;
  const scoreGain = passed ? Math.min(10, Math.ceil(wordCount / 20)) : 0;

  return {
    status: passed ? "passed" : "needs_revision",
    scoreGain,
    feedback: passed
      ? "Your submission demonstrates the required skills. Well done!"
      : "Your submission needs more detail. Make sure you address all acceptance criteria and provide a clear explanation of your approach.",
    missingDetails: passed
      ? []
      : acceptanceCriteria.slice(Math.floor(criteriaMet)).map(c => `Evidence for: ${c}`),
    nextStep: passed
      ? "Move on to the next roadmap task."
      : "Revise your submission to address the missing details and resubmit.",
    fallback: true,
  };
}
