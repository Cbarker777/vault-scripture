const WPM_CEILING = 240;
const REFLECTION_MIN_WORDS = 15;

export function expectedSeconds(wordCount: number): number {
  return (wordCount / WPM_CEILING) * 60;
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (trimmed.length === 0) return 0;
  return trimmed.split(/\s+/).length;
}

export type VerificationInput = {
  scrollCompleted: boolean;
  reflection: string | null;
  comprehensionPassed: boolean | null;
};

export type VerificationStatus = {
  scroll: boolean;
  understanding: boolean;
};

// Which of the requirements are met, so the UI can say what is
// missing instead of only that something is.
export function verificationStatus(params: VerificationInput): VerificationStatus {
  return {
    scroll: params.scrollCompleted,
    // Either path is enough: a failed check never cancels a good reflection.
    understanding:
      params.comprehensionPassed === true ||
      countWords(params.reflection ?? "") >= REFLECTION_MIN_WORDS,
  };
}

export function isVerified(params: VerificationInput): boolean {
  const status = verificationStatus(params);
  return status.scroll && status.understanding;
}
