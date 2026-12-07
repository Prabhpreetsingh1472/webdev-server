import mongoose from "mongoose";
const attemptSchema = new mongoose.Schema({
  _id: String,
  quiz: { type: String, ref: "QuizModel" },
  user: { type: String, ref: "UserModel" },
  count: { type: Number, default: 0 },
  active: mongoose.Schema.Types.Mixed,
  latest: mongoose.Schema.Types.Mixed,
},
{ collection: "quiz_attempts" });
export default attemptSchema;
