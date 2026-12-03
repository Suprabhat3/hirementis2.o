import type { CSSProperties, ReactNode } from "react";
import Form from "next/form";
import Link from "next/link";
import { ArrowRight02Icon, FireIcon, LockIcon, Tick02Icon } from "@hugeicons/core-free-icons";

import { Icon } from "@/components/ui/icon";
import "./hero.css";

/** Class names from hero.css (prefixed, because CSS Modules are off; see that file). */
const styles = {
  hero: "hm-hero",
  title: "hm-title",
  lede: "hm-lede",
  start: "hm-start",
  field: "hm-field",
  alt: "hm-alt",
  board: "hm-board",
  groove: "hm-groove",
  cap: "hm-cap",
  stone: "hm-stone",
  well: "hm-well",
  now: "hm-now",
  bar: "hm-bar",
  wait: "hm-wait",
  streak: "hm-streak",
  stage: "hm-stage",
  screen: "hm-screen",
  orb: "hm-orb",
  lockKey: "hm-lock-key",
  stageTitle: "hm-stage-title",
  stageText: "hm-stage-text",
  rises: "hm-rises",
} as const;

/** The groove's centre line, in the 1440 × 820 board coordinate box. */
const GROOVE = "M150 610 C 300 720, 420 510, 560 610 S 820 730, 960 590 S 1150 430, 1230 330";
const WALKED = "M150 610 C 300 720, 420 510, 560 610";
const AHEAD = "M560 610 S 820 730, 960 590 S 1150 430, 1230 330";

function at(left: string, top: number, riseDelay?: number): CSSProperties {
  return {
    left,
    top,
    ...(riseDelay === undefined ? {} : { "--rise-delay": `${riseDelay}ms` }),
  } as CSSProperties;
}

function Stone({
  variant,
  style,
  well,
  children,
}: {
  variant: "done" | "now" | "wait";
  style: CSSProperties;
  well?: ReactNode;
  children: ReactNode;
}) {
  const className = [
    styles.stone,
    variant === "now" && styles.now,
    variant === "wait" && styles.wait,
    variant !== "wait" && styles.rises,
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <div className={className} style={style} aria-current={variant === "now" ? "step" : undefined}>
      {well ? <span className={styles.well}>{well}</span> : null}
      {children}
    </div>
  );
}

/**
 * Landing hero, "The Board": the whole preparation path as one clay board,
 * with the interview as its last, locked stone. All path data is a labelled
 * sample. The role form starts sign-up with the role carried along.
 */
export function Hero() {
  return (
    <section className={styles.hero} aria-labelledby="hero-title">
      <h1 id="hero-title" className={styles.title}>
        Master Your Interview <span>Before It Happens</span>
      </h1>
      <p className={styles.lede}>
        Your resume becomes a path. Finish it and you earn a live AI mock interview, with instant
        feedback, confidence analysis, and curated industry questions.
      </p>

      <Form action="/sign-up" className={styles.start}>
        <label className={styles.field}>
          <span className="field-label">Your target role</span>
          <input
            className="field-input"
            type="text"
            name="role"
            placeholder="e.g. Backend developer"
            autoComplete="organization-title"
            maxLength={80}
            required
          />
        </label>
        <button className="btn btn-pine" type="submit">
          Build my path <Icon icon={ArrowRight02Icon} aria-hidden="true" />
        </button>
      </Form>
      <p className={styles.alt}>
        Have a job post?{" "}
        <Link className="quiet-link" href="/sign-up?source=job-post">
          Paste it instead
        </Link>
      </p>

      <div
        className={styles.board}
        role="img"
        aria-label="Sample path for a backend role: resume done, skill map done, system design in progress at 62 percent, APIs and databases still to come, then the module interview, which is locked until the path is finished."
      >
        <svg className={styles.groove} viewBox="0 0 1440 820" preserveAspectRatio="none" aria-hidden="true">
          {/* Pressed into the clay: shadow fringe top-left, highlight bottom-right, bed on top. */}
          <path d={GROOVE} transform="translate(2 2)" fill="none" stroke="#ffffff" strokeOpacity=".7" strokeWidth="64" strokeLinecap="round" />
          <path d={GROOVE} transform="translate(-2 -2)" fill="none" stroke="#4a685a" strokeOpacity=".2" strokeWidth="64" strokeLinecap="round" />
          <path d={GROOVE} fill="none" stroke="var(--sunken)" strokeWidth="60" strokeLinecap="round" />
          <path d={WALKED} fill="none" stroke="var(--pine)" strokeWidth="5" strokeLinecap="round" />
          <path d={AHEAD} fill="none" stroke="var(--line-strong)" strokeWidth="3" strokeDasharray="2 12" strokeLinecap="round" />
        </svg>

        <p className={styles.cap} style={at("5.8%", 492)}>
          Sample path · Backend developer
        </p>
        <Stone variant="done" style={at("5.8%", 540, 0)} well={<Icon icon={Tick02Icon} />}>
          Resume<small>Done</small>
        </Stone>
        <Stone variant="done" style={at("20.8%", 536, 120)} well={<Icon icon={Tick02Icon} />}>
          Skill map<small>Done · +40 XP</small>
        </Stone>
        <span className={`clay-pill ${styles.streak}`} style={at("21%", 690)}>
          <Icon icon={FireIcon} aria-hidden="true" />
          7-day streak
        </span>
        <Stone variant="now" style={at("33.1%", 526, 240)}>
          System design
          <span className={styles.bar}>
            <i />
          </span>
          <small>You are here · 62%</small>
        </Stone>
        <Stone variant="wait" style={at("52.8%", 596)} well="4">
          APIs<small>Up next</small>
        </Stone>
        <Stone variant="wait" style={at("66.7%", 490)} well={<Icon icon={LockIcon} />}>
          Databases<small>Locked</small>
        </Stone>

        <div className={`${styles.stage} on-dark`}>
          <div className={styles.screen}>
            <span className={styles.orb} />
            <span className={styles.lockKey}>
              <Icon icon={LockIcon} />
            </span>
          </div>
          <p className={styles.stageTitle}>Module interview</p>
          <p className={styles.stageText}>Opens after 3 more stones, so you never walk in cold.</p>
        </div>
      </div>
    </section>
  );
}
