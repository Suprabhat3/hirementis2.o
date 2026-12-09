"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { AlertCircleIcon, Cancel01Icon, PencilEdit02Icon, Search01Icon, Tick02Icon } from "@hugeicons/core-free-icons";

import { Icon } from "@/components/ui/icon";
import { findPopularRole, matchRoles, ROLE_GROUPS } from "@/modules/onboarding/roles";

/*
 * Target-role search box: an ARIA 1.2 combobox (editable, list autocomplete).
 * Empty, it lists the popular roles by group; typing filters them and offers
 * "Use … as my role", so any role can be typed. The input itself carries the
 * value (`name`), so it works in plain forms and server actions alike.
 * The list is a paper sheet over the page: long text, one soft shadow.
 */

type Option = { id: string; value: string; label: ReactNode; custom?: boolean };
type Section = { label?: string; options: Option[] };

type Props = {
  id: string;
  name: string;
  label: string;
  /** Controlled value. Leave out (with defaultValue) to let the box keep its own. */
  value?: string;
  defaultValue?: string;
  onValue?: (value: string) => void;
  hint?: string;
  error?: string | null;
  labelAside?: ReactNode;
  placeholder?: string;
  required?: boolean;
  className?: string;
};

export function RoleCombobox({
  id,
  name,
  label,
  value: controlled,
  defaultValue = "",
  onValue,
  hint,
  error,
  labelAside,
  placeholder = "Search roles, or type your own",
  required,
  className = "",
}: Props) {
  const [own, setOwn] = useState(defaultValue);
  const value = controlled ?? own;
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [announcement, setAnnouncement] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const uid = useId();
  const listId = `${uid}-roles`;
  const hintId = `${id}-hint`;
  const errorId = `${id}-message`;

  function setValue(next: string) {
    if (controlled === undefined) setOwn(next);
    onValue?.(next);
  }

  const query = value.trim();
  const exact = findPopularRole(query);
  // Show the whole popular list when nothing is typed, or when the box already
  // holds a popular role (so reopening it lets them switch).
  const browsing = !query || Boolean(exact);
  const sections: Section[] = browsing
    ? ROLE_GROUPS.map((group) => ({
        label: group.label,
        options: group.roles.map((role) => ({ id: "", value: role.name, label: role.name })),
      }))
    : [
        {
          options: [
            ...matchRoles(query).map((role) => ({ id: "", value: role.name, label: role.name })),
            {
              id: "",
              value: query.slice(0, 80),
              custom: true,
              label: (
                <>
                  Use <strong className="font-semibold text-ink">“{query.slice(0, 80)}”</strong> as my role
                </>
              ),
            },
          ],
        },
      ];
  const options = sections.flatMap((section) => section.options);
  options.forEach((option, index) => (option.id = `${uid}-option-${index}`));
  const matchCount = browsing ? 0 : options.length - 1;

  // Tell screen readers how many roles match, once typing pauses.
  useEffect(() => {
    if (!open || browsing) return;
    const timer = setTimeout(
      () =>
        setAnnouncement(
          matchCount ? `${matchCount} popular ${matchCount === 1 ? "role matches" : "roles match"}.` : "No popular role matches. You can use your own.",
        ),
      600,
    );
    return () => clearTimeout(timer);
  }, [open, browsing, matchCount]);

  // Keep the highlighted option in view while arrowing through a long list.
  useEffect(() => {
    if (active < 0) return;
    document.getElementById(`${uid}-option-${active}`)?.scrollIntoView({ block: "nearest" });
  }, [active, uid]);

  function choose(option: Option) {
    setValue(option.value);
    setOpen(false);
    setActive(-1);
    inputRef.current?.focus();
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        if (!open) setOpen(true);
        setActive((index) => (index + 1 >= options.length ? 0 : index + 1));
        break;
      case "ArrowUp":
        event.preventDefault();
        if (!open) setOpen(true);
        setActive((index) => (index <= 0 ? options.length - 1 : index - 1));
        break;
      case "Enter":
        // Pick the highlighted role instead of submitting the form.
        if (open && active >= 0 && options[active]) {
          event.preventDefault();
          choose(options[active]);
        } else if (open) {
          setOpen(false);
        }
        break;
      case "Escape":
        if (open) {
          event.preventDefault();
          setOpen(false);
          setActive(-1);
        } else if (value) {
          setValue("");
        }
        break;
      case "Tab":
        setOpen(false);
        setActive(-1);
        break;
    }
  }

  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(" ") || undefined;

  return (
    <div className={`flex min-w-0 flex-col gap-1.5 ${className}`}>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="field-label">
          {label}
        </label>
        {labelAside}
      </div>
      {/* Hint above the box, so the open list never covers it. */}
      {hint ? (
        <p id={hintId} className="-mt-0.5 text-sm text-ink-3">
          {hint}
        </p>
      ) : null}

      <div className="relative">
        <Icon
          icon={Search01Icon}
          size={20}
          className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-ink-3"
          aria-hidden="true"
        />
        <input
          ref={inputRef}
          id={id}
          name={name}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={open && active >= 0 ? options[active]?.id : undefined}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          autoComplete="off"
          spellCheck={false}
          maxLength={80}
          required={required}
          placeholder={placeholder}
          value={value}
          onChange={(event) => {
            setValue(event.target.value);
            setOpen(true);
            setActive(-1);
          }}
          onFocus={(event) => {
            // A form moving focus here after an error sets data-quiet-focus:
            // the list then waits for a click, typing or an arrow key.
            if (event.currentTarget.dataset.quietFocus !== undefined) {
              delete event.currentTarget.dataset.quietFocus;
              return;
            }
            setOpen(true);
          }}
          onClick={() => setOpen(true)}
          onBlur={() => {
            setOpen(false);
            setActive(-1);
          }}
          onKeyDown={onKeyDown}
          className={`field-input pl-12 ${value ? "pr-14" : ""}`}
        />
        {value ? (
          <button
            type="button"
            // Keep focus in the box: clearing is part of typing, not leaving.
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              setValue("");
              setActive(-1);
              setOpen(true);
              inputRef.current?.focus();
            }}
            aria-label="Clear the role"
            className="absolute top-1/2 right-1.5 grid size-11 -translate-y-1/2 place-items-center rounded-well text-ink-3 hover:bg-sunken hover:text-ink"
          >
            <Icon icon={Cancel01Icon} size={18} aria-hidden="true" />
          </button>
        ) : null}

        <div
          id={listId}
          role="listbox"
          aria-label="Roles"
          hidden={!open}
          // Clicking the list mustn't blur the box (which would close it first).
          onMouseDown={(event) => event.preventDefault()}
          className="absolute inset-x-0 top-[calc(100%+8px)] z-30 max-h-[min(22rem,60dvh)] overflow-y-auto overscroll-contain rounded-paper border border-line bg-paper p-1.5 text-left shadow-paper forced-colors:border-[CanvasText]"
        >
          {sections.map((section, sectionIndex) => {
            const headingId = `${uid}-group-${sectionIndex}`;
            const body = section.options.map((option) => {
              const index = options.indexOf(option);
              const isActive = index === active;
              const isChosen = !option.custom && exact?.name === option.value;
              return (
                <div
                  key={option.id}
                  id={option.id}
                  role="option"
                  aria-selected={isActive}
                  onClick={() => choose(option)}
                  onMouseMove={() => active !== index && setActive(index)}
                  className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-[10px] px-3 py-2 text-body ${
                    isActive ? "bg-mint-wash text-ink ring-2 ring-pine ring-inset forced-colors:outline-2 forced-colors:outline-[Highlight]" : "text-ink"
                  } ${option.custom ? "mt-1 border-t border-line text-ink-2" : ""}`}
                >
                  {option.custom ? (
                    <Icon icon={PencilEdit02Icon} size={18} className="shrink-0 text-pine-ink" aria-hidden="true" />
                  ) : null}
                  <span className="min-w-0 flex-1 break-words">{option.label}</span>
                  {isChosen ? <Icon icon={Tick02Icon} size={18} className="shrink-0 text-pine-ink" aria-hidden="true" /> : null}
                </div>
              );
            });
            return section.label ? (
              <div key={section.label} role="group" aria-labelledby={headingId} className={sectionIndex ? "mt-1.5" : ""}>
                <p id={headingId} aria-hidden="true" className="px-3 pt-2 pb-1 text-label font-semibold tracking-[0.02em] text-ink-3 uppercase">
                  {sectionIndex === 0 ? "Popular in tech" : section.label}
                </p>
                {body}
              </div>
            ) : (
              <div key="matches">
                {matchCount === 0 ? (
                  <p aria-hidden="true" className="px-3 pt-2 pb-1 text-meta text-ink-2">No popular role matches. That’s fine, your own works too.</p>
                ) : null}
                {body}
              </div>
            );
          })}
        </div>
      </div>

      {error ? (
        <p id={errorId} className="flex items-start gap-1.5 text-sm font-medium text-copper-ink">
          <Icon icon={AlertCircleIcon} size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
          {error}
        </p>
      ) : null}
      <p role="status" className="sr-only">
        {announcement}
      </p>
    </div>
  );
}
