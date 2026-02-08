/**
 * Utilities for finding line and column positions in CDS source code
 */

export interface Position {
  line: number;
  column: number;
}

/**
 * Find the line and column position of an entity definition
 * @param content - Source file content
 * @param entityName - Fully qualified entity name (e.g., "example.BadExample1")
 * @returns Position of the entity declaration
 */
export function findEntityPosition(
  content: string,
  entityName: string,
): Position {
  const lines = content.split("\n");

  // Extract the simple entity name (without namespace)
  const simpleEntityName = entityName.includes(".")
    ? entityName.split(".").pop()!
    : entityName;

  // Look for "entity EntityName" declaration
  const entityRegex = new RegExp(
    `\\bentity\\s+${escapeRegExp(simpleEntityName)}\\b`,
    "i",
  );

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const match = line.match(entityRegex);
    if (match) {
      return {
        line: i + 1, // Convert to 1-based
        column: match.index! + 1, // Convert to 1-based
      };
    }
  }

  // Fallback if not found
  return { line: 1, column: 1 };
}

/**
 * Find the line and column position of a GROUP BY clause within an entity
 * @param content - Source file content
 * @param entityName - Fully qualified entity name
 * @returns Position of the GROUP BY clause
 */
export function findGroupByPosition(
  content: string,
  entityName: string,
): Position {
  const lines = content.split("\n");

  // Extract the simple entity name
  const simpleEntityName = entityName.includes(".")
    ? entityName.split(".").pop()!
    : entityName;

  // Find the entity first
  const entityRegex = new RegExp(
    `\\bentity\\s+${escapeRegExp(simpleEntityName)}\\b`,
    "i",
  );
  let entityStartLine = -1;

  for (let i = 0; i < lines.length; i++) {
    if (entityRegex.test(lines[i])) {
      entityStartLine = i;
      break;
    }
  }

  if (entityStartLine === -1) {
    return { line: 1, column: 1 };
  }

  // Look for "group by" after the entity declaration
  const groupByRegex = /\bgroup\s+by\b/i;

  for (let i = entityStartLine; i < lines.length; i++) {
    const line = lines[i];
    const match = line.match(groupByRegex);
    if (match) {
      return {
        line: i + 1, // Convert to 1-based
        column: match.index! + 1, // Convert to 1-based
      };
    }

    // Stop if we hit the next entity or end of current entity (semicolon at end of line)
    if (i > entityStartLine) {
      if (/\bentity\b/.test(line) || /;\s*$/.test(line)) {
        break;
      }
    }
  }

  // Fallback: return entity position if GROUP BY not found
  return findEntityPosition(content, entityName);
}

/**
 * Find the line and column position of a specific column reference
 * @param content - Source file content
 * @param entityName - Fully qualified entity name
 * @param columnRef - Column reference (e.g., "o.OrderNo")
 * @param inGroupBy - Whether to search in GROUP BY clause
 * @returns Position of the column reference
 */
export function findColumnPosition(
  content: string,
  entityName: string,
  columnRef: string,
  inGroupBy: boolean = false,
): Position {
  const lines = content.split("\n");

  // Extract the simple entity name
  const simpleEntityName = entityName.includes(".")
    ? entityName.split(".").pop()!
    : entityName;

  // Find the entity first
  const entityRegex = new RegExp(
    `\\bentity\\s+${escapeRegExp(simpleEntityName)}\\b`,
    "i",
  );
  let entityStartLine = -1;

  for (let i = 0; i < lines.length; i++) {
    if (entityRegex.test(lines[i])) {
      entityStartLine = i;
      break;
    }
  }

  if (entityStartLine === -1) {
    return { line: 1, column: 1 };
  }

  // If looking in GROUP BY, find GROUP BY section first
  let searchStartLine = entityStartLine;
  if (inGroupBy) {
    const groupByRegex = /\bgroup\s+by\b/i;
    for (let i = entityStartLine; i < lines.length; i++) {
      if (groupByRegex.test(lines[i])) {
        searchStartLine = i;
        break;
      }
    }
  }

  // Create a pattern for the column reference (handle both o.ID and ID formats)
  const columnPattern = escapeRegExp(columnRef).replace(/\\\./g, "\\s*\\.\\s*");
  const columnRegex = new RegExp(`\\b${columnPattern}\\b`);

  // Search for the column reference
  for (let i = searchStartLine; i < lines.length; i++) {
    const line = lines[i];
    const match = line.match(columnRegex);
    if (match) {
      return {
        line: i + 1, // Convert to 1-based
        column: match.index! + 1, // Convert to 1-based
      };
    }

    // Stop if we hit semicolon (end of entity)
    if (i > entityStartLine && /;\s*$/.test(line)) {
      break;
    }
  }

  // Fallback: return GROUP BY or entity position
  if (inGroupBy) {
    return findGroupByPosition(content, entityName);
  }
  return findEntityPosition(content, entityName);
}

/**
 * Escape special regex characters
 */
function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
