/**
 * PHOENIX AI SKILL INJECTOR
 *
 * The brain that PA-01 uses to select and inject skills into agents.
 *
 * Full injection pipeline:
 * 1. Select - match skills to the target agent and user message keywords
 * 2. Resolve dependencies - if skill A depends on skill B, add B
 * 3. Remove conflicts - if skills conflict, the higher-priority one wins
 * 4. Compose prompt - merge base agent prompt with skill prompt segments
 * 5. Collect metadata - tools, approval requirements, risk ceiling
 */

import type { AgentId, RiskLevel } from '../types.js';
import type { SkillDefinition, SkillRegistry, InjectedSkillSet, SkillId } from '../skills.js';

/**
 * Ordered risk levels from least to most permissive.
 * Used to determine the most restrictive risk ceiling across skills.
 */
const RISK_ORDER: readonly RiskLevel[] = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const;

/**
 * Maximum iterations for dependency resolution to prevent infinite loops
 * in the case of circular dependency chains.
 */
const MAX_DEPENDENCY_ITERATIONS = 50;

/**
 * SkillInjector - selects, resolves, and composes skills for agent injection.
 *
 * This class implements the full skill injection pipeline used by PA-01
 * (Command Orchestrator) to dynamically configure agents with the
 * capabilities they need for a specific task.
 */
export class SkillInjector {
  constructor(private registry: SkillRegistry) {}

  /**
   * Select skills for an agent based on user message keywords.
   *
   * Filters the registry to skills compatible with the target agent,
   * then matches against trigger keywords in the user's message.
   * Results are sorted by priority (highest first).
   *
   * @param agentId - The target agent to find skills for
   * @param message - The user's message to match keywords against
   * @returns Matching skills sorted by descending priority
   */
  selectSkills(agentId: AgentId, message: string): SkillDefinition[] {
    const agentSkills = this.registry.getForAgent(agentId);
    const lowerMessage = message.toLowerCase();

    const matched = agentSkills
      .filter(skill =>
        skill.triggerKeywords.some(kw => lowerMessage.includes(kw))
      )
      .sort((a, b) => b.priority - a.priority);

    return matched;
  }

  /**
   * Resolve dependencies - if skill A depends on skill B, add B.
   *
   * Performs a breadth-first traversal of the dependency graph, adding
   * any missing dependencies. Uses an iteration limit to prevent infinite
   * loops from circular dependencies.
   *
   * @param skills - Initial set of skills to resolve dependencies for
   * @returns Skills with all dependencies included
   */
  resolveDependencies(skills: SkillDefinition[]): SkillDefinition[] {
    const resolved = new Map<SkillId, SkillDefinition>();
    const toProcess = [...skills];
    let iterations = 0;

    while (toProcess.length > 0 && iterations < MAX_DEPENDENCY_ITERATIONS) {
      iterations++;
      const skill = toProcess.shift();
      if (!skill) break;

      if (resolved.has(skill.id)) continue;
      resolved.set(skill.id, skill);

      // Enqueue any unresolved dependencies
      if (skill.dependencies) {
        for (const depId of skill.dependencies) {
          if (!resolved.has(depId)) {
            const dep = this.registry.get(depId);
            if (dep) {
              toProcess.push(dep);
            }
          }
        }
      }
    }

    return Array.from(resolved.values());
  }

  /**
   * Remove conflicting skills (lower priority loses).
   *
   * Processes skills in priority order (highest first). When a skill is
   * accepted, any skills it lists in its `conflicts` array are excluded
   * from the final set.
   *
   * @param skills - Skills to check for conflicts
   * @returns Skills with conflicts resolved (higher priority wins)
   */
  removeConflicts(skills: SkillDefinition[]): SkillDefinition[] {
    const result: SkillDefinition[] = [];
    const excluded = new Set<SkillId>();

    // Sort by priority (highest first) so higher-priority skills win
    const sorted = [...skills].sort((a, b) => b.priority - a.priority);

    for (const skill of sorted) {
      if (excluded.has(skill.id)) continue;

      result.push(skill);

      // Mark conflicting skills as excluded
      if (skill.conflicts) {
        for (const conflictId of skill.conflicts) {
          excluded.add(conflictId);
        }
      }
    }

    return result;
  }

  /**
   * Determine the most restrictive risk ceiling across all skills.
   *
   * Examines the `maxRiskLevel` of each skill and returns the lowest
   * (most restrictive) one. If no skills specify a risk level, defaults
   * to 'CRITICAL' (least restrictive).
   *
   * Risk order from most to least restrictive:
   * LOW < MEDIUM < HIGH < CRITICAL
   *
   * @param skills - Skills to compute risk ceiling from
   * @returns The most restrictive risk level found
   */
  getMostRestrictiveRisk(skills: SkillDefinition[]): RiskLevel {
    // Default to most permissive if no skills constrain risk
    let lowestIndex = RISK_ORDER.length - 1;

    for (const skill of skills) {
      if (skill.maxRiskLevel) {
        const idx = RISK_ORDER.indexOf(skill.maxRiskLevel);
        if (idx >= 0 && idx < lowestIndex) {
          lowestIndex = idx;
        }
      }
    }

    // Safe access: lowestIndex is always within bounds (0 to RISK_ORDER.length - 1)
    // and RISK_ORDER is non-empty, so this will always resolve.
    return RISK_ORDER[lowestIndex] ?? 'CRITICAL';
  }

  /**
   * Compose the full prompt from base agent prompt + skill prompt segments.
   *
   * Appends an "ACTIVE SKILLS" section to the base prompt containing
   * each skill's prompt injection block, clearly labeled with the
   * skill name and ID.
   *
   * @param basePrompt - The agent's base system prompt
   * @param skills - Skills whose prompt segments should be injected
   * @returns The composed prompt with all skill segments appended
   */
  composePrompt(basePrompt: string, skills: SkillDefinition[]): string {
    if (skills.length === 0) return basePrompt;

    const skillSection = skills
      .map(s => `### Skill: ${s.name} (${s.id})\n${s.promptInjection}`)
      .join('\n\n');

    return `${basePrompt}\n\n## ACTIVE SKILLS\n\n${skillSection}`;
  }

  /**
   * Full injection pipeline: select -> resolve deps -> remove conflicts -> compose.
   *
   * This is the primary method called by PA-01 to prepare an agent for a task.
   * It runs the complete pipeline and returns an InjectedSkillSet containing
   * the composed prompt, available tools, approval requirements, and risk ceiling.
   *
   * @param agentId - The target agent to inject skills into
   * @param message - The user's message (used for keyword matching)
   * @param basePrompt - The agent's base system prompt
   * @returns Complete injection result with composed prompt and metadata
   */
  inject(agentId: AgentId, message: string, basePrompt: string): InjectedSkillSet {
    // 1. Select matching skills by keyword
    const matched = this.selectSkills(agentId, message);

    // 2. Resolve dependencies (add any required co-skills)
    const withDeps = this.resolveDependencies(matched);

    // 3. Remove conflicts (higher priority wins)
    const final = this.removeConflicts(withDeps);

    // 4. Compose prompt (base + skill prompt injections)
    const composedPrompt = this.composePrompt(basePrompt, final);

    // 5. Collect unique tools from all injected skills
    const availableTools = [...new Set(final.flatMap(s => s.tools))];

    // 6. Check if any skill requires approval for all operations
    const requiresApproval = final.some(s => s.alwaysRequiresApproval === true);

    // 7. Get the most restrictive risk ceiling
    const riskCeiling = this.getMostRestrictiveRisk(final);

    return {
      agentId,
      skills: final,
      composedPrompt,
      availableTools,
      requiresApproval,
      riskCeiling,
    };
  }
}
