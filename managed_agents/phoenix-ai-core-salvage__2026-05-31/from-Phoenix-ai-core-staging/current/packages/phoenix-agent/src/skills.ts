/**
 * PHOENIX AI SKILL SYSTEM
 *
 * Core interfaces and types for dynamic skill injection.
 *
 * Instead of adding more agents, skills are capabilities loaded per-task.
 * PA-01 (orchestrator) classifies user intent, selects relevant skills,
 * composes a prompt by combining the agent's base prompt with skill prompt
 * segments, and routes to the target agent.
 *
 * Skills are the atomic unit of capability injection. Agents are containers;
 * skills are what they can do.
 */

import type { AgentId, RiskLevel } from './types.js';

/**
 * Skill identifier - namespaced by domain
 * Format: "domain.capability" (e.g., "pricebook.lookup", "sf.customer_crud")
 */
export type SkillId = string;

/**
 * Skill definition - the atomic unit of capability injection
 */
export interface SkillDefinition {
  /** Unique skill identifier (domain.capability format) */
  id: SkillId;

  /** Human-readable skill name */
  name: string;

  /** Semantic version */
  version: string;

  /** What this skill enables */
  description: string;

  /** Which agents can receive this skill */
  compatibleAgents: AgentId[];

  /** Prompt segment injected into the agent's system prompt at runtime */
  promptInjection: string;

  /** MCP tool names this skill provides access to */
  tools: string[];

  /** MCP tool names this skill requires from other sources */
  requiredTools?: string[];

  /** Context keys this skill needs in SessionState */
  requiredContext?: string[];

  /** Maximum risk level this skill can operate at */
  maxRiskLevel?: RiskLevel;

  /** If true, ALL operations through this skill require approval */
  alwaysRequiresApproval?: boolean;

  /** Keywords in user messages that trigger this skill */
  triggerKeywords: string[];

  /** Priority when multiple skills match (higher = preferred) */
  priority: number;

  /** Other skills that must be co-injected */
  dependencies?: SkillId[];

  /** Skills that cannot be injected alongside this one */
  conflicts?: SkillId[];
}

/**
 * Result of skill selection - what gets composed for the agent
 */
export interface InjectedSkillSet {
  /** Target agent receiving the skills */
  agentId: AgentId;

  /** Skills being injected */
  skills: SkillDefinition[];

  /** Composed prompt: base agent prompt + all skill prompt segments */
  composedPrompt: string;

  /** Union of all tools from all injected skills */
  availableTools: string[];

  /** Whether any injected skill requires approval */
  requiresApproval: boolean;

  /** Most restrictive risk ceiling from all injected skills */
  riskCeiling: RiskLevel;
}

/**
 * Skill registry interface - manages skill registration and lookup
 */
export interface SkillRegistry {
  /** Register a new skill */
  register(skill: SkillDefinition): void;

  /** Get skill by ID */
  get(id: SkillId): SkillDefinition | undefined;

  /** Get all skills compatible with an agent */
  getForAgent(agentId: AgentId): SkillDefinition[];

  /** Find skills whose trigger keywords match the input */
  findByKeyword(keyword: string): SkillDefinition[];

  /** Find skills that provide a specific tool */
  findByTool(toolName: string): SkillDefinition[];

  /** Get all registered skills */
  getAll(): SkillDefinition[];

  /** Remove a skill from the registry */
  unregister(id: SkillId): boolean;
}
