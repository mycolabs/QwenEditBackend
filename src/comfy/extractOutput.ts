/**
 * Extracts the first output image from ComfyUI execution history.
 *
 * ComfyUI history format:
 * {
 *   [promptId]: {
 *     outputs: {
 *       [nodeId]: {
 *         images: [
 *           {
 *             filename: "image.png",
 *             subfolder: "subfolder_name",
 *             type: "output"
 *           }
 *         ]
 *       }
 *     }
 *   }
 * }
 *
 * @param args - Extraction parameters
 * @param args.history - The history object returned from /history/{promptId}
 * @returns Object containing filename, subfolder, and type of the first output image
 * @throws Error if no output images are found in the history
 */
export function extractFirstOutputImage(args: { history: any }): {
  filename: string;
  subfolder: string;
  type: string;
} {
  const { history } = args;

  // Validate history structure
  if (!history || typeof history !== 'object') {
    throw new Error('Invalid history object: history must be an object');
  }

  // Iterate through all prompt IDs in history
  for (const promptId in history) {
    const promptData = history[promptId];

    // Check if this prompt has outputs
    if (!promptData || !promptData.outputs || typeof promptData.outputs !== 'object') {
      continue;
    }

    // Iterate through all nodes in outputs
    for (const nodeId in promptData.outputs) {
      const nodeOutput = promptData.outputs[nodeId];

      // Check if this node has images array
      if (
        nodeOutput &&
        Array.isArray(nodeOutput.images) &&
        nodeOutput.images.length > 0
      ) {
        // Extract the first image object
        const firstImage = nodeOutput.images[0];

        // Validate image object structure
        if (!firstImage || typeof firstImage !== 'object') {
          continue;
        }

        // Extract fields with defaults
        const filename = firstImage.filename;
        const subfolder = firstImage.subfolder || '';
        const type = firstImage.type || 'output';

        // Validate filename exists
        if (!filename || typeof filename !== 'string') {
          continue;
        }

        // Return the first valid image found
        return {
          filename,
          subfolder,
          type,
        };
      }
    }
  }

  // No output images found
  throw new Error('No output images found in ComfyUI execution history');
}

