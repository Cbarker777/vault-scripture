import { useEffect, useRef, useState } from "react";
import type { Book, Chapter } from "../data/bible/types";
import { loadChapterQuestions } from "../data/questions";
import { pickQuestions } from "../data/questions/pickQuestions";
import type { ComprehensionQuestion } from "../data/questions/types";
import {
  hasEarnedChapterXp,
  listInventoryItems,
  listSelectedPerks,
  logReadingSession,
} from "../db/adapter";
import { runPostSessionEffects, type SessionEffects } from "../game/onSessionLogged";
import { generateId } from "../lib/id";
import { equippedXpMultiplier } from "../loot/xpBonus";
import { isNightShiftHours } from "../perks/nightShift";
import { calculateXpAward } from "../progression/xp-award";
import type { ReadingSession } from "../session/types";
import { useDwellTimer } from "../session/useDwellTimer";
import { useScrollCompletion } from "../session/useScrollCompletion";
import { isVerified, verificationStatus, type VerificationStatus } from "../session/verify";
import { useGameEventsStore } from "../store/gameEvents";
import { SaveVersePanel } from "../verses/SaveVersePanel";
import { ComprehensionCheck } from "./ComprehensionCheck";
import { VerificationChecklist } from "./VerificationChecklist";

type LoggedState = {
  verified: boolean;
  xpAwarded: number;
  effects: SessionEffects;
  status: VerificationStatus;
};

type SelectedVerse = {
  number: number;
  text: string;
};

export function ChapterView({ book, chapter }: { book: Book; chapter: Chapter }) {
  const [reflection, setReflection] = useState("");
  const [questions, setQuestions] = useState<ComprehensionQuestion[] | null>(null);
  // null until the check is submitted; unsubmitted answers never count.
  const [comprehensionPassed, setComprehensionPassed] = useState<boolean | null>(null);
  const [logged, setLogged] = useState<LoggedState | null>(null);
  const [logging, setLogging] = useState(false);
  const [logError, setLogError] = useState<string | null>(null);
  const [selectedVerse, setSelectedVerse] = useState<SelectedVerse | null>(null);
  const startedAtRef = useRef(new Date().toISOString());
  const lastVerseRef = useRef<HTMLSpanElement | null>(null);
  const announceLevelUp = useGameEventsStore((s) => s.announceLevelUp);
  const requestPerkPick = useGameEventsStore((s) => s.requestPerkPick);

  const dwellSeconds = useDwellTimer(logged === null);
  const scrollCompleted = useScrollCompletion(lastVerseRef);
  const verification = { scrollCompleted, reflection, comprehensionPassed };
  const status = logged?.status ?? verificationStatus(verification);

  useEffect(() => {
    let cancelled = false;
    void loadChapterQuestions(book.id, chapter.number).then((all) => {
      if (cancelled || !all) return;
      setQuestions(pickQuestions(all));
    });
    return () => {
      cancelled = true;
    };
  }, [book.id, chapter.number]);

  async function handleLogSession() {
    setLogging(true);
    setLogError(null);

    try {
      const verified = isVerified(verification);

      const [alreadyEarned, perks, inventory] = await Promise.all([
        hasEarnedChapterXp(book.id, chapter.number),
        listSelectedPerks(),
        listInventoryItems(),
      ]);
      const hasNightShift = perks.some((p) => p.perkId === "night-shift");

      const xpAwarded = calculateXpAward({
        verified,
        wordCount: chapter.wordCount,
        dwellSeconds,
        firstTimeReadingThisChapter: !alreadyEarned,
        nightShiftBonus: hasNightShift && isNightShiftHours(new Date()),
        itemsMultiplier: equippedXpMultiplier(inventory),
      });

      const session: ReadingSession = {
        id: generateId(),
        bookId: book.id,
        chapter: chapter.number,
        startedAt: startedAtRef.current,
        endedAt: new Date().toISOString(),
        dwellSeconds,
        reflection: reflection.trim().length > 0 ? reflection.trim() : null,
        comprehensionPassed,
        xpAwarded,
        verified,
      };

      await logReadingSession(session);
      const effects = await runPostSessionEffects(session);

      if (effects.leveledUp) {
        announceLevelUp(effects.newLevel);
        requestPerkPick(effects.newLevel);
      }

      setLogged({
        verified,
        xpAwarded,
        effects,
        status: verificationStatus(verification),
      });
    } catch (err) {
      console.error(err);
      setLogError("LOG SESSION FAILED — check the console and try again.");
    } finally {
      setLogging(false);
    }
  }

  return (
    <div>
      <div className="reading-pane px-6 py-10">
        <div className="measure">
          <h1 className="mb-6 text-2xl font-normal">
            {book.name} {chapter.number}
          </h1>
          <p>
            {chapter.verses.map((v, i) => {
              const isLast = i === chapter.verses.length - 1;
              return (
                <span
                  key={v.number}
                  ref={isLast ? lastVerseRef : undefined}
                  onClick={() => setSelectedVerse({ number: v.number, text: v.text })}
                  style={{ cursor: "pointer" }}
                  title={`Save ${book.name} ${chapter.number}:${v.number}`}
                >
                  <sup className="mr-1" style={{ opacity: 0.5 }}>
                    {v.number}
                  </sup>
                  {v.text}{" "}
                </span>
              );
            })}
          </p>
        </div>
      </div>

      {selectedVerse && (
        <SaveVersePanel
          bookId={book.id}
          bookName={book.name}
          chapter={chapter.number}
          verseNumber={selectedVerse.number}
          verseText={selectedVerse.text}
          onClose={() => setSelectedVerse(null)}
        />
      )}

      <div className="chrome px-6 py-6 text-sm">
        <div className="measure mx-auto">
          <label htmlFor="reflection" className="chrome-label mb-2 block">
            Reflection ({reflection.trim() ? reflection.trim().split(/\s+/).length : 0} words, 15
            minimum)
          </label>
          <textarea
            id="reflection"
            className="w-full border border-current bg-transparent p-2"
            rows={4}
            value={reflection}
            disabled={logged !== null}
            onChange={(e) => setReflection(e.target.value)}
          />

          {questions && (
            <ComprehensionCheck
              questions={questions}
              disabled={logged !== null || logging}
              onSubmitted={setComprehensionPassed}
            />
          )}

          <VerificationChecklist status={status} />

          <div className="mt-3 flex items-center gap-3">
            <button
              type="button"
              className="chrome-label border border-current px-3 py-1 disabled:opacity-40"
              disabled={logged !== null || logging}
              onClick={() => void handleLogSession()}
            >
              LOG SESSION
            </button>
            {logged && (
              <span style={{ color: "var(--phosphor-dim)" }}>{formatLoggedMessage(logged)}</span>
            )}
            {logError && <span style={{ color: "var(--rust)" }}>{logError}</span>}
          </div>
        </div>
      </div>
    </div>
  );
}

function formatLoggedMessage(logged: LoggedState): string {
  if (!logged.verified) {
    const missing: string[] = [];
    if (!logged.status.scroll) missing.push("last verse not reached");
    if (!logged.status.understanding) missing.push("no passed check or 15-word reflection");
    return `Logged. No XP — verification incomplete: ${missing.join("; ")}.`;
  }

  const parts = [`Logged. Verified — +${logged.xpAwarded} XP.`];
  if (logged.effects.capsEarned > 0) parts.push(`+${logged.effects.capsEarned} CAPS.`);
  if (logged.effects.itemsDropped.length > 0) {
    parts.push(`DROPPED: ${logged.effects.itemsDropped.map((i) => i.name).join(", ")}.`);
  }
  return parts.join(" ");
}
