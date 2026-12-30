import type { ConditionContext } from './types';

export type ComparisonOp = '=' | '!=' | '>' | '>=';

export interface ConditionClause {
  variable: keyof ConditionContext;
  op: ComparisonOp;
  value: string;
}

export type ParsedCondition =
  | { kind: 'required' }
  | { kind: 'random' }
  | { kind: 'if'; clauses: ConditionClause[] };

const VALID_VARS = new Set<keyof ConditionContext>([
  'cycles',
  'tempo',
  'rounds',
  'round',
  'retention',
  'retention_mode',
  'recovery',
]);

export function parseCondition(raw: string): ParsedCondition {
  const cond = raw.trim();
  if (cond === 'required') return { kind: 'required' };
  if (cond === 'random') return { kind: 'random' };
  if (!cond.startsWith('if:')) {
    throw new Error(`Invalid condition: "${cond}"`);
  }

  const body = cond.slice(3).trim();
  if (!body) {
    throw new Error(`Empty if: expression in condition "${cond}"`);
  }

  const parts = body.split(/\s+and\s+/i);
  const clauses: ConditionClause[] = [];

  for (const rawPart of parts) {
    const part = rawPart.trim();
    const match = /^([a-z_]+)\s*(>=|!=|=|>)\s*([a-z0-9_]+)$/i.exec(part);
    if (!match) {
      throw new Error(`Malformed condition clause "${part}" in "${cond}"`);
    }
    const varName = match[1] as keyof ConditionContext;
    const op = match[2] as ComparisonOp;
    const value = match[3];
    if (!VALID_VARS.has(varName)) {
      throw new Error(`Unknown condition variable "${varName}" in "${cond}"`);
    }
    clauses.push({ variable: varName, op, value });
  }

  return { kind: 'if', clauses };
}

export function evaluateCondition(raw: string, ctx: ConditionContext): boolean {
  const parsed = parseCondition(raw);
  if (parsed.kind === 'required') return true;
  if (parsed.kind === 'random') return true;

  return parsed.clauses.every((clause) => {
    const lhs = ctx[clause.variable];
    // Special variable reference: `last` equals `rounds` (when rounds=1, round=last is true)
    const rhsRaw = clause.value === 'last' ? ctx.rounds : clause.value;

    if (typeof lhs === 'number') {
      const rhsNum = Number(rhsRaw);
      if (!Number.isFinite(rhsNum)) return false;
      switch (clause.op) {
        case '=':
          return lhs === rhsNum;
        case '!=':
          return lhs !== rhsNum;
        case '>':
          return lhs > rhsNum;
        case '>=':
          return lhs >= rhsNum;
      }
    }

    const rhsStr = String(rhsRaw);
    switch (clause.op) {
      case '=':
        return lhs === rhsStr;
      case '!=':
        return lhs !== rhsStr;
      default:
        return false;
    }
  });
}
