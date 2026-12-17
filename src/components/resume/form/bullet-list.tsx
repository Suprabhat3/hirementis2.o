"use client";

import { Add01Icon, ArrowDown01Icon, ArrowUp01Icon, Delete02Icon } from "@hugeicons/core-free-icons";

import { ImproveBullet } from "@/components/resume/improve-bullet";
import { TEXT_LIMITS, type Bullet } from "@/modules/resumes/content";

import { useFormContext } from "../editor/form-context";
import { addBullet, fieldId, moveBullet, removeBullet, setBullet } from "../editor/updates";
import { FlatButton, TextAreaField } from "./fields";

/**
 * An entry's bullets: one growing line each, with Improve (AI), Move up,
 * Move down and Remove under it. Enter at the end of a bullet starts the next
 * one, the way people type lists.
 */
export function BulletList({ sectionId, itemId, entryName, bullets }: { sectionId: string; itemId: string; entryName: string; bullets: Bullet[] }) {
  const { resumeId, edit, getContent, usage, onUsage, focusLater, announce } = useFormContext();
  const full = bullets.length >= TEXT_LIMITS.bulletsPerEntry;

  function add(afterIndex: number | null) {
    let bulletId = "";
    edit((content) => {
      const result = addBullet(content, sectionId, itemId);
      bulletId = result.bulletId;
      // addBullet appends; move the new one up to sit after the current bullet.
      const moves = afterIndex === null ? 0 : bullets.length - 1 - afterIndex;
      return moves > 0 ? moveBullet(result.content, sectionId, itemId, bulletId, -moves) : result.content;
    });
    if (bulletId) focusLater(fieldId(sectionId, itemId, bulletId));
  }

  function remove(index: number) {
    const bullet = bullets[index];
    edit((content) => removeBullet(content, sectionId, itemId, bullet.id));
    const neighbour = bullets[index + 1] ?? bullets[index - 1];
    focusLater(neighbour ? fieldId(sectionId, itemId, neighbour.id) : `${fieldId(sectionId, itemId)}-add-bullet`);
    announce("Bullet removed. Undo brings it back.");
  }

  function move(index: number, delta: number) {
    edit((content) => moveBullet(content, sectionId, itemId, bullets[index].id, delta));
    announce(`Bullet moved to position ${index + delta + 1} of ${bullets.length}.`);
  }

  return (
    <fieldset className="flex min-w-0 flex-col gap-2">
      <legend className="field-label mb-1.5">What you did</legend>
      {bullets.length ? (
        <ol className="flex flex-col gap-3">
          {bullets.map((bullet, index) => {
            const id = fieldId(sectionId, itemId, bullet.id);
            return (
              <li key={bullet.id} className="flex min-w-0 gap-2">
                <span aria-hidden="true" className="mt-3 size-1.5 shrink-0 rounded-full bg-ink-3" />
                <div className="min-w-0 flex-1">
                  <TextAreaField
                    id={id}
                    label={`${entryName}: bullet ${index + 1} of ${bullets.length}`}
                    hideLabel
                    singleLine
                    value={bullet.text}
                    max={TEXT_LIMITS.bullet}
                    placeholder="Built …, which …, so that …"
                    onValue={(value) => edit((content) => setBullet(content, sectionId, itemId, bullet.id, value.replace(/\n/g, " ")), `${bullet.id}:text`)}
                    onKeyDown={(event) => {
                      const target = event.currentTarget;
                      if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                        event.preventDefault();
                        if (!full && target.selectionStart === target.value.length) add(index);
                      } else if (event.key === "Backspace" && target.value === "" && bullets.length > 1) {
                        event.preventDefault();
                        remove(index);
                      }
                    }}
                  />
                  <div className="-ml-2 flex flex-wrap items-center gap-x-1">
                    <ImproveBullet
                      resumeId={resumeId}
                      sectionId={sectionId}
                      itemId={itemId}
                      bulletId={bullet.id}
                      getContent={getContent}
                      usage={usage}
                      onUsage={onUsage}
                      onPick={(text) => edit((content) => setBullet(content, sectionId, itemId, bullet.id, text))}
                    />
                    <FlatButton size="sm" icon={ArrowUp01Icon} disabled={index === 0} onClick={() => move(index, -1)} label={`Move bullet ${index + 1} up`}>
                      Move up
                    </FlatButton>
                    <FlatButton size="sm" icon={ArrowDown01Icon} disabled={index === bullets.length - 1} onClick={() => move(index, 1)} label={`Move bullet ${index + 1} down`}>
                      Move down
                    </FlatButton>
                    <FlatButton size="sm" tone="danger" icon={Delete02Icon} onClick={() => remove(index)} label={`Remove bullet ${index + 1}`}>
                      Remove
                    </FlatButton>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="text-meta text-ink-3">No bullets yet. Add what you did and what came of it, or ask the AI to write them.</p>
      )}
      <div>
        <FlatButton id={`${fieldId(sectionId, itemId)}-add-bullet`} tone="pine" icon={Add01Icon} onClick={() => add(null)} disabled={full}>
          {full ? `${TEXT_LIMITS.bulletsPerEntry} bullets is the most` : "Add bullet"}
        </FlatButton>
      </div>
    </fieldset>
  );
}
