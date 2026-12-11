"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Hero from "@/components/Hero";
import {
  DAYS,
  QUOTES,
  addDays,
  fmtShort,
  toKey,
  weekStartOf,
} from "@/lib/utils";
import Link from "next/link";
import { workouts } from "@/lib/store";
export default function Home() {
  const [start, setStart] = useState(() => weekStartOf());
  const [items, setItems] = useState([]);
  const [q, setQ] = useState(0);
  const [adding, setAdding] = useState(null);
  const [draft, setDraft] = useState({ title: "", note: "" });
  const [err, setErr] = useState("");
  const boardRef = useRef(null);
  const key = toKey(start);
  const isCurrent = toKey(weekStartOf()) === key;

  const load = useCallback(async () => {
    setItems(await workouts.list(key));
  }, [key]);

  useEffect(() => {
    load();
    setAdding(null);
  }, [load]);
  useEffect(() => {
    const t = setInterval(() => setQ((n) => (n + 1) % QUOTES.length), 8000);
    return () => clearInterval(t);
  }, []);

  // On small screens, scroll the board so today's column is in view
  useEffect(() => {
    const b = boardRef.current,
      el = b?.querySelector(".col.today");
    if (b && el)
      b.scrollTo({
        left: el.offsetLeft - (b.clientWidth - el.clientWidth) / 2,
      });
  }, [key]);

  const todayIdx = isCurrent ? (new Date().getDay() + 1) % 7 : -1;
  const done = items.filter((i) => i.done).length;

  async function add(e, day) {
    e.preventDefault();
    setErr("");
    if (!draft.title.trim()) return setErr("Type a workout name first");
    await workouts.add({ week_start: key, day, ...draft });
    setDraft({ title: "", note: "" });
    setAdding(null);
    load();
  }
  async function patch(id, body) {
    setItems((l) => l.map((i) => (i.id === id ? { ...i, ...body } : i)));
    await workouts.update(id, body);
  }
  async function remove(id) {
    if (!confirm("Delete this workout?")) return;
    await workouts.remove(id);
    load();
  }

  return (
    <>
      <Hero
        label={
          isCurrent
            ? "This week"
            : key > toKey(weekStartOf())
              ? "Upcoming week"
              : "Past week"
        }
        range={`${fmtShort(start)} – ${fmtShort(addDays(start, 6))}`}
        quote={QUOTES[q]}
        done={done}
        total={items.length}
      />
      <Link
        href="/erg"
        className="btn"
        style={{
          display: "block",
          textAlign: "center",
          textDecoration: "none",
          marginBottom: 14,
        }}
      >
        🚣 Start workout
      </Link>
      <div className="weeknav">
        <button onClick={() => setStart(addDays(start, -7))}>← Prev</button>
        {!isCurrent && (
          <button className="ghost" onClick={() => setStart(weekStartOf())}>
            Back to this week
          </button>
        )}
        <button onClick={() => setStart(addDays(start, 7))}>Next →</button>
      </div>

      <div className="board" ref={boardRef}>
        {DAYS.map((name, d) => {
          const list = items.filter((i) => i.day === d);
          const complete = list.length > 0 && list.every((i) => i.done);
          return (
            <section
              key={d}
              className={
                "col" +
                (d === todayIdx ? " today" : "") +
                (complete ? " complete" : "")
              }
            >
              <header className="col-head">
                <b>{name}</b>
                <span>{fmtShort(addDays(start, d))}</span>
                {d === todayIdx && <em>Today</em>}
                {list.length > 0 && (
                  <small>
                    {list.filter((x) => x.done).length}/{list.length}
                  </small>
                )}
              </header>
              <div className="col-body">
                {list.length === 0 && <p className="rest">Rest day 😴</p>}
                {list.map((w) => (
                  <article
                    key={w.id}
                    className={"wo" + (w.done ? " done" : "")}
                  >
                    <div className="wo-top">
                      <button
                        className="check"
                        aria-pressed={w.done}
                        aria-label="Mark done"
                        onClick={() => patch(w.id, { done: !w.done })}
                      >
                        <svg viewBox="0 0 24 24">
                          <path d="M5 12.5l4.5 4.5L19 7.5" />
                        </svg>
                      </button>
                      <div className="wo-title">{w.title}</div>
                      <button
                        className="x"
                        aria-label="Delete"
                        onClick={() => remove(w.id)}
                      >
                        ✕
                      </button>
                    </div>
                    <textarea
                      rows={1}
                      placeholder="Add a note…"
                      defaultValue={w.note}
                      onBlur={(e) =>
                        e.target.value !== w.note &&
                        patch(w.id, { note: e.target.value })
                      }
                    />
                  </article>
                ))}
                {adding === d ? (
                  <form className="addform" onSubmit={(e) => add(e, d)}>
                    <input
                      autoFocus
                      placeholder="Workout (e.g. 6 km row)"
                      value={draft.title}
                      onChange={(e) =>
                        setDraft({ ...draft, title: e.target.value })
                      }
                    />
                    <input
                      placeholder="Note (optional)"
                      value={draft.note}
                      onChange={(e) =>
                        setDraft({ ...draft, note: e.target.value })
                      }
                    />
                    <div className="addform-btns">
                      <button className="btn" type="submit">
                        Add
                      </button>
                      <button
                        type="button"
                        className="ghost"
                        onClick={() => setAdding(null)}
                      >
                        Cancel
                      </button>
                    </div>
                    {err && <p className="err">{err}</p>}
                  </form>
                ) : (
                  <button
                    className="addbtn"
                    onClick={() => {
                      setAdding(d);
                      setErr("");
                    }}
                  >
                    + Add
                  </button>
                )}
              </div>
            </section>
          );
        })}
      </div>
    </>
  );
}
