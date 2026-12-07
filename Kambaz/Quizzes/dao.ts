import model from "./model";
import { v4 as uuidv4 } from "uuid";
export default function QuizzesDao() {
  function findQuizzesForCourse(courseId) {
    return model.find({ course: courseId });
  }
  function findPublishedQuizzesForCourse(courseId) {
    return model.find({ course: courseId, published: true });
  }
  function findQuiz(courseId, quizId) {
    return model.findOne({ _id: quizId, course: courseId });
  }
  function createQuiz(courseId) {
    return model.create({ _id: uuidv4(), course: courseId });
  }
  function updateQuiz(courseId, quizId, quizUpdates) {
    return model.updateOne(
      { _id: quizId, course: courseId },
      { $set: quizUpdates },
      { runValidators: true },
    );
  }
  function deleteQuiz(courseId, quizId) {
    return model.deleteOne({ _id: quizId, course: courseId });
  }
  return {
    findQuizzesForCourse,
    findPublishedQuizzesForCourse,
    findQuiz,
    createQuiz,
    updateQuiz,
    deleteQuiz,
  };
}
