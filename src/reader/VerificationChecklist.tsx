import type { VerificationStatus } from "../session/verify";

export function VerificationChecklist({ status }: { status: VerificationStatus }) {
  const rows = [
    { done: status.scroll, label: "Last verse reached" },
    { done: status.understanding, label: "Check passed or 15-word reflection" },
  ];

  return (
    <section className="mt-6" aria-label="XP verification">
      <div className="chrome-label mb-1" style={{ color: "var(--amber)" }}>
        Required for XP
      </div>
      <ul>
        {rows.map((row) => (
          <li
            key={row.label}
            style={{ color: row.done ? "var(--phosphor)" : "var(--amber)" }}
          >
            {row.done ? "[X]" : "[ ]"} {row.label}
          </li>
        ))}
      </ul>
    </section>
  );
}
