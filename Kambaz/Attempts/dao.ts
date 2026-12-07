import model from "./model";
export default function AttemptsDao() {
  function findAttempt(quizId, userId) {
    return model.findById(`${userId}-${quizId}`);
  }
  function findScoresForUser(userId, quizIds) {
    return model
      .find({ user: userId, quiz: { $in: quizIds } })
      .select("quiz latest.score latest.points");
  }
  function createAttempt(quizId, userId) {
    return model.updateOne(
      { _id: `${userId}-${quizId}` },
      { $setOnInsert: { quiz: quizId, user: userId, count: 0 } },
      { upsert: true },
    );
  }
  function startAttempt(quizId, userId, active, limit) {
    return model.findOneAndUpdate(
      { _id: `${userId}-${quizId}`, active: { $exists: false }, count: { $lt: limit } },
      { $set: { active } },
      { returnDocument: "after" },
    );
  }
  function finishAttempt(quizId, userId, activeId, latest) {
    return model.findOneAndUpdate(
      { _id: `${userId}-${quizId}`, "active.id": activeId },
      { $set: { latest }, $unset: { active: "" }, $inc: { count: 1 } },
      { returnDocument: "after" },
    );
  }
  function deleteAttemptsForQuiz(quizId) {
    return model.deleteMany({ quiz: quizId });
  }
  return {
    findAttempt,
    findScoresForUser,
    createAttempt,
    startAttempt,
    finishAttempt,
    deleteAttemptsForQuiz,
  };
}
