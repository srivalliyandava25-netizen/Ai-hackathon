import mongoose from "mongoose";

const studentPlanSchema = new mongoose.Schema({
  studentId: { type: String, required: true, unique: true },
  profile: {
    education: String,
    currentSkills: [String],
    targetRole: String,
    weeklyHours: Number,
    projectSummary: String,
  },
  readinessScore: { type: Number, default: 0 },
  strengths: [String],
  skillGaps: [{
    skill: String,
    severity: { type: String, enum: ["low", "medium", "high"], default: "medium" },
    reason: String,
  }],
  verificationQuestions: [{
    question: String,
    expectedConcept: String,
  }],
  roadmap: [{
    weekRange: String,
    focus: String,
    tasks: [String],
  }],
  microProof: {
    title: String,
    gapTargeted: String,
    prompt: String,
    acceptanceCriteria: [String],
  },
  recommendedProject: {
    title: String,
    difficulty: String,
    techStack: [String],
    whyItFits: String,
  },
  proofSubmissions: [{
    microProofTitle: String,
    submission: String,
    status: { type: String, enum: ["passed", "needs_revision"] },
    feedback: String,
    scoreGain: Number,
    submittedAt: { type: Date, default: Date.now },
  }],
}, { timestamps: true });

const StudentPlan = mongoose.model("StudentPlan", studentPlanSchema);
export default StudentPlan;
