import { CSN } from "../types/cds";

/**
 * CDS Processor for ESLint
 * Parses .cds files and provides CSN (Core Schema Notation) in a format ESLint can process
 */
export default {
  /**
   * Preprocess CDS files into a format ESLint can understand
   * @param text - The source code text
   * @param filename - The name of the file being linted
   * @returns An array of code blocks to lint
   */
  preprocess(_text: string, filename: string) {
    // Return a minimal valid JavaScript comment that won't cause parse errors
    // The original CDS source will be read by the rule directly from the file
    return [`/* CDS file: ${filename} */`];
  },

  /**
   * Postprocess messages from ESLint
   * @param messages - Array of message arrays (one per code block)
   * @returns Flattened array of messages
   */
  postprocess(messages: any[][]) {
    // Flatten messages from all blocks
    return messages.flat();
  },
};
