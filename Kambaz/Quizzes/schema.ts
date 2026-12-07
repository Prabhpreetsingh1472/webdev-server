import mongoose from "mongoose";
import type { Question } from "./questions";
const schema = new mongoose.Schema({
  _id: String,
  course: { type: String, required: true, index: true },
  title: { type: String, required: true, trim: true, default: "New Quiz" },
  description: { type: String, default: "" },
  quizType: {
    type: String,
    enum: ["Graded Quiz", "Practice Quiz", "Graded Survey", "Ungraded Survey"],
    default: "Graded Quiz",
  },
  assignmentGroup: {
    type: String,
    enum: ["Quizzes", "Exams", "Assignments", "Project"],
    default: "Quizzes",
  },
  shuffleAnswers: { type: Boolean, default: true },
  timeLimit: { type: Number, min: 1, default: 20 },
  multipleAttempts: { type: Boolean, default: false },
  howManyAttempts: { type: Number, min: 1, default: 1 },
  showCorrectAnswers: { type: Boolean, default: true },
  accessCode: { type: String, default: "" },
  oneQuestionAtATime: { type: Boolean, default: true },
  webcamRequired: { type: Boolean, default: false },
  lockQuestionsAfterAnswering: { type: Boolean, default: false },
  due: { type: String, default: "" },
  available: { type: String, default: "" },
  until: { type: String, default: "" },
  questions: { type: [mongoose.Schema.Types.Mixed], default: () => [] as Question[] },
  published: { type: Boolean, default: false },
}, { collection: "quizzes" });
export default schema;
