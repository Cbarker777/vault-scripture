import { useState } from "react";
import { countCorrect, gradeComprehensionCheck } from "../data/questions/grade";
import type { ComprehensionQuestion } from "../data/questions/types";

// Answers can be changed freely until SUBMIT, which scores the check once,
// locks it, and reveals the correct answers. Only a submitted check counts
// toward verification — onSubmitted is how the parent learns the result.
export function ComprehensionCheck({
  questions,
  disabled,
  onSubmitted,
}: {
  questions: ComprehensionQuestion[];
  disabled: boolean;
  onSubmitted: (passed: boolean) => void;
}) {
  const [answers, setAnswers] = useState<(number | null)[]>(() => questions.map(() => null));
  const [submitted, setSubmitted] = useState(false);

  const answeredCount = answers.filter((a) => a !== null).length;
  const allAnswered = answeredCount === questions.length;
  const passed = submitted && gradeComprehensionCheck(questions, answers);

  function selectAnswer(questionIndex: number, choiceIndex: number) {
    setAnswers((prev) => prev.map((a, i) => (i === questionIndex ? choiceIndex : a)));
  }

  function handleSubmit() {
    setSubmitted(true);
    onSubmitted(gradeComprehensionCheck(questions, answers));
  }

  return (
    <section className="mt-6" aria-label="Comprehension check">
      <div className="chrome-label mb-1" style={{ color: "var(--amber)" }}>
        Comprehension Check (optional)
      </div>
      <p className="mb-3" style={{ color: "var(--phosphor-dim)" }}>
        Answer all {questions.length} and submit to verify instead of writing a reflection. One
        attempt — if it doesn't pass, a reflection above still verifies.
      </p>
      <div className="flex flex-col gap-4">
        {questions.map((q, qi) => (
          <div key={q.question} role="group" aria-label={q.question}>
            <div className="mb-2">{q.question}</div>
            <div className="flex flex-wrap gap-2">
              {q.choices.map((choice, ci) => {
                const selected = answers[qi] === ci;
                const isCorrect = submitted && ci === q.correctIndex;
                const isMiss = submitted && selected && !isCorrect;
                const filled = isCorrect || (selected && !submitted);
                return (
                  <button
                    key={choice}
                    type="button"
                    aria-pressed={selected}
                    disabled={disabled || submitted}
                    className="border border-current px-2 py-1 text-left"
                    style={{
                      background: filled ? "var(--phosphor)" : "transparent",
                      color: filled
                        ? "var(--vault)"
                        : isMiss
                          ? "var(--amber)"
                          : submitted
                            ? "var(--phosphor-dim)"
                            : "var(--phosphor)",
                      textDecoration: isMiss ? "line-through" : undefined,
                    }}
                    onClick={() => selectAnswer(qi, ci)}
                  >
                    {choice}
                  </button>
                );
              })}
            </div>
            {submitted && (
              <p
                className="mt-2"
                style={{
                  color: answers[qi] === q.correctIndex ? "var(--phosphor)" : "var(--amber)",
                }}
              >
                {answers[qi] === q.correctIndex
                  ? "CORRECT"
                  : `INCORRECT — correct answer: ${q.choices[q.correctIndex]}`}
              </p>
            )}
          </div>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        {!submitted && (
          <button
            type="button"
            className="chrome-label border border-current px-3 py-1 disabled:opacity-40"
            disabled={disabled || !allAnswered}
            onClick={handleSubmit}
          >
            SUBMIT ANSWERS
          </button>
        )}
        <span role="status" style={{ color: passed ? "var(--phosphor)" : "var(--amber)" }}>
          {submitted
            ? `SCORE: ${countCorrect(questions, answers)}/${questions.length} — ${
                passed ? "CHECK PASSED" : "CHECK NOT PASSED"
              }`
            : `${answeredCount}/${questions.length} answered`}
        </span>
      </div>
    </section>
  );
}
