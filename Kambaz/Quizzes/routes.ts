import { v4 as uuidv4 } from "uuid";
import QuizzesDao from "./dao";
import AttemptsDao from "../Attempts/dao";
import enrollmentModel from "../Enrollments/model";
import { gradeQuestions, questionForPlayer, validQuestions } from "./questions";

const attemptLimit = (quiz) => (quiz.multipleAttempts ? quiz.howManyAttempts : 1);

function quizIsAvailable(quiz) {
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  return (!quiz.available || quiz.available <= today) && (!quiz.until || quiz.until >= today);
}

function endOfDay(date) {
  const offset = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", timeZoneName: "longOffset" })
    .formatToParts(new Date(date + "T12:00:00Z"))
    .find((part) => part.type === "timeZoneName").value.slice(3);
  return Date.parse(`${date}T23:59:59.999${offset}`);
}

function studentQuiz(quiz) {
  const { accessCode, questions, ...details } = quiz.toObject();
  return {
    ...details,
    requiresAccessCode: Boolean(accessCode),
    questionCount: questions.length,
    points: questions.reduce((sum, question) => sum + question.points, 0),
  };
}

function newAttempt(quiz, id, deadline) {
  return {
    id,
    deadline,
    questions: quiz.questions,
    playerQuestions: quiz.questions.map((question) => questionForPlayer(question, quiz.shuffleAnswers)),
    reveal: quiz.showCorrectAnswers,
    oneQuestionAtATime: quiz.oneQuestionAtATime,
    lockQuestionsAfterAnswering: quiz.lockQuestionsAfterAnswering,
  };
}

function playerAttempt(active) {
  return {
    id: active.id,
    deadline: active.deadline,
    questions: active.playerQuestions,
    oneQuestionAtATime: active.oneQuestionAtATime,
    lockQuestionsAfterAnswering: active.lockQuestionsAfterAnswering,
  };
}

export default function QuizRoutes(app) {
  const dao = QuizzesDao();
  const attemptsDao = AttemptsDao();

  const findEnrolledUser = async (req, res) => {
    const currentUser = req.session["currentUser"];
    if (!currentUser) {
      res.sendStatus(401);
      return null;
    }
    const enrolled = await enrollmentModel.exists({
      user: currentUser._id,
      course: req.params.courseId,
    });
    if (!enrolled) {
      res.sendStatus(403);
      return null;
    }
    return currentUser;
  };
  const findFacultyUser = async (req, res) => {
    const currentUser = await findEnrolledUser(req, res);
    if (!currentUser) return null;
    if (currentUser.role !== "FACULTY") {
      res.sendStatus(403);
      return null;
    }
    return currentUser;
  };
  const findQuizForUser = async (req, res) => {
    const currentUser = await findEnrolledUser(req, res);
    if (!currentUser) return {};
    const quiz = await dao.findQuiz(req.params.courseId, req.params.quizId);
    if (!quiz || (currentUser.role !== "FACULTY" && !quiz.published)) {
      res.sendStatus(404);
      return {};
    }
    return { currentUser, quiz };
  };

  const findQuizzesForCourse = async (req, res) => {
    const currentUser = await findEnrolledUser(req, res);
    if (!currentUser) return;
    const { courseId } = req.params;
    if (currentUser.role === "FACULTY") {
      const quizzes = await dao.findQuizzesForCourse(courseId);
      res.json(quizzes);
      return;
    }
    const quizzes = await dao.findPublishedQuizzesForCourse(courseId);
    const attempts = await attemptsDao.findScoresForUser(
      currentUser._id, quizzes.map((quiz) => quiz._id));
    const scores = new Map(attempts.map((attempt) => [attempt.quiz, attempt.latest]));
    res.json(quizzes.map((quiz) => ({ ...studentQuiz(quiz), latest: scores.get(quiz._id) })));
  };
  const findQuizById = async (req, res) => {
    const { currentUser, quiz } = await findQuizForUser(req, res);
    if (!quiz) return;
    if (currentUser.role === "FACULTY") {
      res.json(quiz);
      return;
    }
    const attempt = await attemptsDao.findAttempt(quiz._id, currentUser._id);
    res.json({
      ...studentQuiz(quiz),
      latest: attempt?.latest,
      active: Boolean(attempt?.active),
      canStart: quizIsAvailable(quiz) && quiz.questions.length > 0 &&
        (attempt?.count ?? 0) < attemptLimit(quiz),
    });
  };
  const createQuizForCourse = async (req, res) => {
    const currentUser = await findFacultyUser(req, res);
    if (!currentUser) return;
    const quiz = await dao.createQuiz(req.params.courseId);
    res.json(quiz);
  };
  const updateQuiz = async (req, res) => {
    const currentUser = await findFacultyUser(req, res);
    if (!currentUser) return;
    const { courseId, quizId } = req.params;
    const { _id, course, ...quizUpdates } = req.body;
    if (quizUpdates.questions && !validQuestions(quizUpdates.questions)) {
      res.status(400).json({ message: "Each question needs a valid title, points, and correct answer." });
      return;
    }
    try {
      const status = await dao.updateQuiz(courseId, quizId, quizUpdates);
      res.send(status);
    } catch (error) {
      res.status(400).json({ message: error.message });
    }
  };
  const deleteQuiz = async (req, res) => {
    const currentUser = await findFacultyUser(req, res);
    if (!currentUser) return;
    const { courseId, quizId } = req.params;
    const status = await dao.deleteQuiz(courseId, quizId);
    if (status.deletedCount) {
      await attemptsDao.deleteAttemptsForQuiz(quizId);
    }
    res.send(status);
  };
  const previewQuiz = async (req, res) => {
    const { currentUser, quiz } = await findQuizForUser(req, res);
    if (!quiz) return;
    if (currentUser.role !== "FACULTY") {
      res.sendStatus(403);
      return;
    }
    if (req.body?.answers) {
      res.json(gradeQuestions(quiz.questions, req.body.answers, true, "preview"));
      return;
    }
    const deadline = Date.now() + quiz.timeLimit * 60000;
    res.json(playerAttempt(newAttempt(quiz, "preview", deadline)));
  };
  const startAttempt = async (req, res) => {
    const { currentUser, quiz } = await findQuizForUser(req, res);
    if (!quiz) return;
    if (currentUser.role !== "STUDENT") {
      res.sendStatus(403);
      return;
    }
    const attempt = await attemptsDao.findAttempt(quiz._id, currentUser._id);
    if (attempt?.active) {
      res.json(playerAttempt(attempt.active));
      return;
    }
    if (!quizIsAvailable(quiz) || !quiz.questions.length) {
      res.status(409).json({ message: "This quiz is unavailable." });
      return;
    }
    if (quiz.accessCode && req.body?.accessCode !== quiz.accessCode) {
      res.status(403).json({ message: "Incorrect access code." });
      return;
    }
    await attemptsDao.createAttempt(quiz._id, currentUser._id);
    const until = quiz.until ? endOfDay(quiz.until) : Infinity;
    const deadline = Math.min(Date.now() + quiz.timeLimit * 60000, until);
    const started = await attemptsDao.startAttempt(
      quiz._id, currentUser._id, newAttempt(quiz, uuidv4(), deadline), attemptLimit(quiz));
    const active = started?.active ?? (await attemptsDao.findAttempt(quiz._id, currentUser._id))?.active;
    if (!active) {
      res.status(409).json({ message: "No attempts remaining." });
      return;
    }
    res.json(playerAttempt(active));
  };
  const submitAttempt = async (req, res) => {
    const { currentUser, quiz } = await findQuizForUser(req, res);
    if (!quiz) return;
    if (currentUser.role !== "STUDENT") {
      res.sendStatus(403);
      return;
    }
    const { attemptId } = req.params;
    const attempt = await attemptsDao.findAttempt(quiz._id, currentUser._id);
    if (attempt?.latest?.id === attemptId) {
      res.json(attempt.latest);
      return;
    }
    if (attempt?.active?.id !== attemptId) {
      res.status(409).json({ message: "This attempt is no longer available." });
      return;
    }
    const active = attempt.active;
    const answers = Date.now() <= active.deadline + 2000 ? req.body?.answers : {};
    const result = gradeQuestions(active.questions, answers, active.reveal, attemptId);
    const finished = await attemptsDao.finishAttempt(quiz._id, currentUser._id, attemptId, result);
    if (finished) {
      res.json(finished.latest);
      return;
    }
    const current = await attemptsDao.findAttempt(quiz._id, currentUser._id);
    if (current?.latest?.id === attemptId) {
      res.json(current.latest);
      return;
    }
    res.status(409).json({ message: "This attempt is no longer available." });
  };

  app.get("/api/courses/:courseId/quizzes", findQuizzesForCourse);
  app.post("/api/courses/:courseId/quizzes", createQuizForCourse);
  app.get("/api/courses/:courseId/quizzes/:quizId", findQuizById);
  app.put("/api/courses/:courseId/quizzes/:quizId", updateQuiz);
  app.delete("/api/courses/:courseId/quizzes/:quizId", deleteQuiz);
  app.post("/api/courses/:courseId/quizzes/:quizId/preview", previewQuiz);
  app.post("/api/courses/:courseId/quizzes/:quizId/attempts", startAttempt);
  app.post("/api/courses/:courseId/quizzes/:quizId/attempts/:attemptId/submit", submitAttempt);
}
