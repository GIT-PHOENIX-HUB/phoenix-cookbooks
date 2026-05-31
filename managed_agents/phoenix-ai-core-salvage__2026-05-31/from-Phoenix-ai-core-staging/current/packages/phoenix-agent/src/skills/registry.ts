/**
 * PHOENIX AI SKILL REGISTRY
 *
 * In-memory implementation of the SkillRegistry interface.
 * Manages skill registration, lookup by ID/agent/keyword/tool,
 * and validates skill definitions on registration.
 */

import type { AgentId } from '../types.js';
import type { SkillId, SkillDefinition, SkillRegistry } from '../skills.js';

/**
 * Regex pattern for valid skill IDs: lowercase letters/underscores, dot separator,
 * lowercase letters/underscores. Examples: "pricebook.lookup", "sf.customer_crud"
 */
const SKILL_ID_PATTERN = /^[a-z_]+\.[a-z_]+$/;

/**
 * In-memory skill registry implementation.
 *
 * Provides O(1) lookup by ID and linear scans for filtered queries.
 * Validates skill definitions on registration to catch configuration
 * errors early.
 */
export class InMemorySkillRegistry implements SkillRegistry {
  private skills: Map<SkillId, SkillDefinition> = new Map();

  /**
   * Register a new skill definition.
   *
   * Validates:
   * - Skill ID follows "domain.capability" format
   * - At least one compatible agent is specified
   * - Priority is non-negative
   *
   * @throws Error if validation fails
   */
  register(skill: SkillDefinition): void {
    if (!SKILL_ID_PATTERN.test(skill.id)) {
      throw new Error(
        `Invalid skill ID "${skill.id}": must be domain.capability format (e.g., "pricebook.lookup")`
      );
    }

    if (skill.compatibleAgents.length === 0) {
      throw new Error(
        `Skill "${skill.id}" must have at least one compatible agent`
      );
    }

    if (skill.priority < 0) {
      throw new Error(
        `Skill "${skill.id}" priority must be non-negative`
      );
    }

    this.skills.set(skill.id, skill);
  }

  /**
   * Get a skill by its unique ID.
   *
   * @returns The skill definition, or undefined if not found
   */
  get(id: SkillId): SkillDefinition | undefined {
    return this.skills.get(id);
  }

  /**
   * Get all skills compatible with a specific agent.
   *
   * @param agentId - The agent to filter skills for
   * @returns Array of skills whose compatibleAgents includes the given agent
   */
  getForAgent(agentId: AgentId): SkillDefinition[] {
    return Array.from(this.skills.values())
      .filter(s => s.compatibleAgents.includes(agentId));
  }

  /**
   * Find skills whose trigger keywords appear in the given input string.
   * Results are sorted by priority (highest first).
   *
   * @param keyword - The user input to match against trigger keywords
   * @returns Matching skills sorted by descending priority
   */
  findByKeyword(keyword: string): SkillDefinition[] {
    const lower = keyword.toLowerCase();
    return Array.from(this.skills.values())
      .filter(s => s.triggerKeywords.some(kw => lower.includes(kw)))
      .sort((a, b) => b.priority - a.priority);
  }

  /**
   * Find skills that provide a specific MCP tool.
   *
   * @param toolName - The tool name to search for
   * @returns Array of skills that include the tool
   */
  findByTool(toolName: string): SkillDefinition[] {
    return Array.from(this.skills.values())
      .filter(s => s.tools.includes(toolName));
  }

  /**
   * Get all registered skills.
   *
   * @returns Array of all skill definitions in the registry
   */
  getAll(): SkillDefinition[] {
    return Array.from(this.skills.values());
  }

  /**
   * Remove a skill from the registry.
   *
   * @param id - The skill ID to remove
   * @returns true if the skill was found and removed, false otherwise
   */
  unregister(id: SkillId): boolean {
    return this.skills.delete(id);
  }
}
