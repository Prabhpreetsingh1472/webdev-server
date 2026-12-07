export type Question = {
  id: string;
  type: "multiple-choice" | "true-false" | "fill-in";
  title: string;
  points: number;
  body: string;
  choices: string[];
  correctChoice: number;
  correctAnswers: string[];
};

export function validQuestions(value: unknown): value is Question[] {
  if (!Array.isArray(value)) return false;
  const ids = new Set<string>();
  return value.every((question) => {
    if (!question || typeof question.id !== "string" || !question.id || ids.has(question.id) ||
        typeof question.title !== "string" || !question.title.trim() ||
        typeof question.body !== "string" ||
        !Number.isFinite(question.points) || question.points < 0 ||
        !Array.isArray(question.choices) || !Array.isArray(question.correctAnswers)) return false;
    ids.add(question.id);
    if (question.type === "fill-in") {
      return question.correctAnswers.length > 0 &&
        question.correctAnswers.every((answer) => typeof answer === "string" && answer.trim());
    }
    if (!Number.isInteger(question.correctChoice) || question.correctChoice < 0) return false;
    if (question.type === "true-false") return question.correctChoice < 2;
    return question.type === "multiple-choice" && question.choices.length >= 2 &&
      question.correctChoice < question.choices.length &&
      question.choices.every((choice) => typeof choice === "string" && choice.trim());
  });
}

const choicesFor = (question: Question) =>
  question.type === "true-false" ? ["True", "False"] : question.choices;

export function questionForPlayer(question: Question, shuffle: boolean) {
  const { id, type, title, points, body } = question;
  const choices = type === "fill-in" ? [] :
    choicesFor(question).map((text, index) => ({ text, value: String(index) }));
  if (shuffle && type === "multiple-choice") {
    for (let index = choices.length - 1; index > 0; index--) {
      const other = Math.floor(Math.random() * (index + 1));
      [choices[index], choices[other]] = [choices[other], choices[index]];
    }
  }
  return { id, type, title, points, body, choices };
}

export function gradeQuestions(questions: Question[], answers: unknown, reveal: boolean, id: string) {
  let score = 0;
  const responses = questions.map((question) => {
    const raw = answers && typeof answers === "object" && Object.hasOwn(answers, question.id) ? answers[question.id] : "";
    const value = typeof raw === "string" ? raw : "";
    const fillIn = question.type === "fill-in";
    const normalized = value.trim().toLowerCase();
    const choices = choicesFor(question);
    const correct = fillIn
      ? question.correctAnswers.some((answer) => answer.trim().toLowerCase() === normalized)
      : value === String(question.correctChoice);
    const answer = fillIn ? value : choices.find((_, index) => String(index) === value) ?? "";
    if (correct) score += question.points;
    return {
      id: question.id, title: question.title, body: question.body, answer, correct,
      correctAnswer: reveal
        ? fillIn ? question.correctAnswers.join(", ") : choices[question.correctChoice]
        : undefined,
    };
  });
  return {
    id, submittedAt: new Date().toISOString(), score, responses,
    points: questions.reduce((sum, question) => sum + question.points, 0),
  };
}
