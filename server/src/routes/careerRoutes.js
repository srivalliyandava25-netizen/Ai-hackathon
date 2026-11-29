import express from 'express';
import StudentPlan from '../models/StudentPlan.js';
import { analyzeSkillGaps, generateRoadmapAndProof, evaluateMicroProof } from '../services/geminiService.js';
import { toGeminiHttpError } from '../services/geminiErrors.js';
import { optionalAuth } from '../middleware/auth.js';

const router = express.Router();
router.use(optionalAuth);

function getStudentId(req) {
  return req.user?.userId || req.body?.studentId || req.params?.studentId;
}

// Helper for validation errors
function badRequest(res, message) {
  return res.status(400).json({ error: message });
}

function handleRouteError(res, error, operation) {
  const geminiError = toGeminiHttpError(error);
  if (geminiError) {
    const diagnostic = {
      errorCode: error.code,
      ...error.diagnostics,
    };
    console.error(`${operation} Gemini failure: ${JSON.stringify(diagnostic)}`);
    return res.status(geminiError.status).json({ error: geminiError.message });
  }

  console.error(`${operation} failed:`, error?.name || 'UnknownError');
  return res.status(500).json({ error: `${operation} failed` });
}

/**
 * POST /analyze-gaps
 */
router.post('/analyze-gaps', async (req, res) => {
  try {
    const { education, currentSkills, targetRole, weeklyHours, projectSummary } = req.body || {};
    const studentId = getStudentId(req);
    if (!studentId) return badRequest(res, 'studentId is required');
    if (!targetRole) return badRequest(res, 'targetRole is required');
    if (!Array.isArray(currentSkills) || currentSkills.length === 0) return badRequest(res, 'currentSkills must be a non‑empty array');

    const profile = { education, currentSkills, targetRole, weeklyHours, projectSummary };
    const analysis = await analyzeSkillGaps(profile);

    const update = {
      studentId,
      profile,
      readinessScore: analysis.readinessScore,
      strengths: analysis.strengths,
      skillGaps: analysis.skillGaps,
      verificationQuestions: analysis.verificationQuestions,
    };

    const plan = await StudentPlan.findOneAndUpdate({ studentId }, update, {
      upsert: true,
      new: true,
      setDefaultsOnInsert: true,
    });

    res.json({ planId: plan._id, ...analysis, readinessScore: plan.readinessScore });
  } catch (err) {
    return handleRouteError(res, err, 'Gap analysis');
  }
});

/**
 * POST /generate-plan
 */
router.post('/generate-plan', async (req, res) => {
  try {
    const timelineWeeks = req.body?.timelineWeeks || 8;
    const studentId = getStudentId(req);
    if (!studentId) return badRequest(res, 'studentId is required');

    const plan = await StudentPlan.findOne({ studentId });
    if (!plan) return res.status(404).json({ error: 'Student plan not found' });

    const result = await generateRoadmapAndProof(plan.profile, plan.skillGaps, timelineWeeks);
    plan.roadmap = result.roadmap;
    plan.microProof = result.microProof;
    plan.recommendedProject = result.recommendedProject;
    await plan.save();

    res.json({ roadmap: plan.roadmap, microProof: plan.microProof, recommendedProject: plan.recommendedProject });
  } catch (err) {
    return handleRouteError(res, err, 'Roadmap generation');
  }
});

/**
 * POST /evaluate-proof
 */
router.post('/evaluate-proof', async (req, res) => {
  try {
    const submission = req.body?.submission;
    const studentId = getStudentId(req);
    if (!studentId) return badRequest(res, 'studentId is required');
    if (!submission) return badRequest(res, 'submission is required');

    const plan = await StudentPlan.findOne({ studentId });
    if (!plan) return res.status(404).json({ error: 'Student plan not found' });
    if (!plan.microProof) return res.status(400).json({ error: 'Micro‑proof not generated yet' });

    const evaluation = await evaluateMicroProof({
      microProof: plan.microProof,
      submission,
      currentScore: plan.readinessScore || 0,
    });

    // Adjust readinessScore
    if (evaluation.status === 'passed') {
      const newScore = (plan.readinessScore || 0) + (evaluation.scoreGain || 0);
      plan.readinessScore = Math.min(100, Math.max(0, newScore));

      // Lower severity of the related skill gap
      const gapTitle = plan.microProof.gapTargeted?.toLowerCase();
      if (gapTitle) {
        const gap = plan.skillGaps.find(g => g.skill?.toLowerCase() === gapTitle);
        if (gap) gap.severity = 'low';
      }
    }

    // Record submission
    plan.proofSubmissions = plan.proofSubmissions || [];
    plan.proofSubmissions.push({
      microProofTitle: plan.microProof.title,
      submission,
      status: evaluation.status,
      feedback: evaluation.feedback,
      scoreGain: evaluation.scoreGain,
      // submittedAt defaults via schema
    });

    await plan.save();
    res.json({
      ...evaluation,
      readinessScore: plan.readinessScore,
      skillGaps: plan.skillGaps,
      proofSubmissions: plan.proofSubmissions,
    });
  } catch (err) {
    return handleRouteError(res, err, 'Proof evaluation');
  }
});

/**
 * GET /:studentId
 */
router.get('/:studentId', async (req, res) => {
  try {
    const studentId = getStudentId(req);
    if (!studentId) return badRequest(res, 'studentId is required');
    const plan = await StudentPlan.findOne({ studentId });
    if (!plan) return res.status(404).json({ error: 'Student plan not found' });
    res.json(plan);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
