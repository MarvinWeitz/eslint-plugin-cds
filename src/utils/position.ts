/**
 * Utility functions to find positions in CDS source code
 */

/**
 * Find the position of GROUP BY clause in the source
 */
export function findGroupByPosition(
  content: string,
  entityName: string,
): { line: number; column: number } {
  const lines = content.split("\n");
  let inEntity = false;
  let braceDepth = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // Check if we're entering the target entity
    if (
      line.includes(`entity ${entityName}`) ||
      line.includes(`entity ${entityName.split(".").pop()}`)
    ) {
      inEntity = true;
    }

    if (inEntity) {
      // Track brace depth
      braceDepth += (line.match(/{/g) || []).length;
      braceDepth -= (line.match(/}/g) || []).length;

      // Look for GROUP BY
      const groupByMatch = line.match(/group\s+by/i);
      if (groupByMatch) {
        return {
          line: i + 1,
          column: groupByMatch.index! + 1,
        };
      }

      // Exit if we've closed all braces
      if (braceDepth === 0 && line.includes("}")) {
        break;
      }
    }
  }

  // Default to line 1 if not found
  return { line: 1, column: 1 };
}

/**
 * Find the position of a specific column in the source
 */
export function findColumnPosition(
  content: string,
  entityName: string,
  columnName: string,
  inGroupBy: boolean = false,
): { line: number; column: number } {
  const lines = content.split("\n");
  let inEntity = false;
  let inGroupByClause = false;
  let braceDepth = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // Check if we're entering the target entity
    if (
      line.includes(`entity ${entityName}`) ||
      line.includes(`entity ${entityName.split(".").pop()}`)
    ) {
      inEntity = true;
    }

    if (inEntity) {
      // Track brace depth
      braceDepth += (line.match(/{/g) || []).length;
      braceDepth -= (line.match(/}/g) || []).length;

      // Check for GROUP BY clause
      if (line.match(/group\s+by/i)) {
        inGroupByClause = true;
      }

      // If we're looking in GROUP BY and we're in that section
      if (inGroupBy && inGroupByClause) {
        // Match the column reference (handle both simple and dotted names)
        const colPattern = new RegExp(
          `\\b${columnName.replace(".", "\\.")}\\b`,
        );
        const match = line.match(colPattern);
        if (match) {
          return {
            line: i + 1,
            column: match.index! + 1,
          };
        }
      }

      // If we're looking in SELECT columns and not in GROUP BY yet
      if (!inGroupBy && !inGroupByClause) {
        const colPattern = new RegExp(
          `\\b${columnName.replace(".", "\\.")}\\b`,
        );
        const match = line.match(colPattern);
        if (match) {
          return {
            line: i + 1,
            column: match.index! + 1,
          };
        }
      }

      // Exit if we've closed all braces
      if (braceDepth === 0 && line.includes("}")) {
        break;
      }
    }
  }

  // Default to line 1 if not found
  return { line: 1, column: 1 };
}
