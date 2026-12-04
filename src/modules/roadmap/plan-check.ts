import type { RoadmapPlan } from "@/lib/ai/schemas/roadmap";

/*
 * Checks on a roadmap.plan answer before anything is written
 * (IMPLEMENTATION_PLAN.md § 5.6): the model may only point at modules that
 * exist (candidates) or that it proposes (newModules), and the trees it
 * describes must be buildable. Each problem is a sentence the model can act
 * on when it's asked to try again.
 */

/**
 * Problems with a plan, or [] when it's usable.
 * - `candidateIds`: the candidates and their listed children; the plan may refer to any of them.
 * - `parentIds`: those of them that have child modules. Items must be leaf
 *   modules, because an item's tasks come only from its own module's units.
 * - `doneModuleIds`: modules the user already completed; depending on one is fine, it's simply met.
 */
export function checkPlan(
  plan: RoadmapPlan,
  { candidateIds, parentIds, doneModuleIds }: { candidateIds: Set<string>; parentIds: Set<string>; doneModuleIds: Set<string> },
): string[] {
  const problems: string[] = [];
  const newKeys = new Set<string>();

  for (const proposal of plan.newModules) {
    if (newKeys.has(proposal.key)) problems.push(`New module key "${proposal.key}" is used twice.`);
    if (candidateIds.has(proposal.key)) problems.push(`New module key "${proposal.key}" is also a candidate id.`);
    newKeys.add(proposal.key);
  }

  for (const proposal of plan.newModules) {
    if (proposal.parentId && proposal.parentKey) {
      problems.push(`New module "${proposal.key}" has both parentId and parentKey. Use one.`);
    }
    if (proposal.parentId && !candidateIds.has(proposal.parentId)) {
      problems.push(`New module "${proposal.key}" has parentId "${proposal.parentId}", which is not a candidate or child module id.`);
    }
    if (proposal.parentKey && !newKeys.has(proposal.parentKey)) {
      problems.push(`New module "${proposal.key}" has parentKey "${proposal.parentKey}", which is not a new module key.`);
    }
  }
  if (hasParentCycle(plan.newModules)) problems.push("The parentKey links between new modules form a loop.");

  const items = plan.phases.flatMap((phase) => phase.items);
  if (items.length === 0) problems.push("The plan has no items.");

  // Modules that become parents once the new modules exist.
  const newParents = new Set(plan.newModules.flatMap((proposal) => [proposal.parentId, proposal.parentKey].filter((id) => id !== null)));
  const refs = new Set<string>();
  for (const item of items) {
    if (!candidateIds.has(item.moduleRef) && !newKeys.has(item.moduleRef)) {
      problems.push(`moduleRef "${item.moduleRef}" is neither a candidate or child module id nor a new module key.`);
    }
    if (parentIds.has(item.moduleRef)) {
      problems.push(`moduleRef "${item.moduleRef}" has child modules. Use the child modules it needs as items instead.`);
    }
    if (newParents.has(item.moduleRef)) {
      problems.push(`moduleRef "${item.moduleRef}" is the parent of a new module. Only leaf modules can be items.`);
    }
    if (refs.has(item.moduleRef)) problems.push(`Module "${item.moduleRef}" is used in more than one item.`);
    refs.add(item.moduleRef);
  }

  for (const item of items) {
    for (const ref of item.dependsOn) {
      if (ref === item.moduleRef) problems.push(`Item "${item.moduleRef}" depends on itself.`);
      else if (!refs.has(ref) && !doneModuleIds.has(ref)) {
        problems.push(`Item "${item.moduleRef}" depends on "${ref}", which is not an item in this plan.`);
      }
    }
  }
  if (hasDependencyCycle(items)) problems.push("The dependsOn links between items form a loop.");

  return problems;
}

/** Keys of the new modules the plan's items use, with every new ancestor, parents before children. */
export function newModulesInBuildOrder(plan: RoadmapPlan) {
  const byKey = new Map(plan.newModules.map((proposal) => [proposal.key, proposal]));
  const ordered: RoadmapPlan["newModules"] = [];
  const seen = new Set<string>();

  const visit = (key: string) => {
    const proposal = byKey.get(key);
    if (!proposal || seen.has(key)) return;
    seen.add(key);
    if (proposal.parentKey) visit(proposal.parentKey);
    ordered.push(proposal);
  };
  for (const phase of plan.phases) for (const item of phase.items) visit(item.moduleRef);
  return ordered;
}

function hasParentCycle(newModules: RoadmapPlan["newModules"]) {
  const parentOf = new Map(newModules.map((proposal) => [proposal.key, proposal.parentKey]));
  for (const start of parentOf.keys()) {
    const seen = new Set<string>();
    for (let key: string | null | undefined = start; key; key = parentOf.get(key)) {
      if (seen.has(key)) return true;
      seen.add(key);
    }
  }
  return false;
}

function hasDependencyCycle(items: { moduleRef: string; dependsOn: string[] }[]) {
  const edges = new Map(items.map((item) => [item.moduleRef, item.dependsOn]));
  const state = new Map<string, "visiting" | "done">();
  const visit = (ref: string): boolean => {
    if (state.get(ref) === "done") return false;
    if (state.get(ref) === "visiting") return true;
    state.set(ref, "visiting");
    const loops = (edges.get(ref) ?? []).some(visit);
    state.set(ref, "done");
    return loops;
  };
  return items.some((item) => visit(item.moduleRef));
}
