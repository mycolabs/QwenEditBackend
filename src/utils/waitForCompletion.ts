/**
 * Waits for a ComfyUI workflow execution to complete by polling the history endpoint.
 * Specifically checks for SaveImage node (ID "60") outputs.
 *
 * @param args - Wait parameters
 * @param args.comfyBaseUrl - Base URL of ComfyUI instance
 * @param args.promptId - The prompt ID returned from queueWorkflow
 * @param args.timeoutMs - Maximum time to wait in milliseconds (default: 180000)
 * @returns Promise resolving to the first output image object from SaveImage node
 * @throws Error if timeout is reached or request fails
 */
export async function waitForWorkflowCompletion(args: {
  comfyBaseUrl: string;
  promptId: string;
  timeoutMs?: number;
}): Promise<{
  filename: string;
  subfolder: string;
  type: string;
}> {
  const { comfyBaseUrl, promptId, timeoutMs = 180000 } = args;
  const TIMEOUT_MS = timeoutMs;
  const POLL_INTERVAL = 2000; // Poll every 2 seconds
  const historyUrl = `${comfyBaseUrl}/history/${promptId}`;
  const start = Date.now();

  while (Date.now() - start < TIMEOUT_MS) {
    try {
      // Poll the history endpoint
      const response = await fetch(historyUrl);

      if (!response.ok) {
        // If 404, workflow hasn't completed yet - continue polling
        if (response.status === 404) {
          await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL));
          continue;
        }

        // Other errors are unexpected
        const errorText = await response.text().catch(() => 'Unknown error');
        throw new Error(
          `Failed to fetch workflow history: ${response.status} ${response.statusText}. ${errorText}`
        );
      }

      // Parse history response
      const history = await response.json();

      // Check for SaveImage node (ID "60") outputs
      // ComfyUI history format: { [promptId]: { outputs: { "60": { images: [...] } } } }
      const entry = history[promptId];
      const images = entry?.outputs?.["60"]?.images;

      if (images && images.length > 0) {
        // Return the first image object
        const firstImage = images[0];
        return {
          filename: firstImage.filename,
          subfolder: firstImage.subfolder || '',
          type: firstImage.type || 'output',
        };
      }

      // Images not ready yet - continue polling
      await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL));
    } catch (error) {
      // If it's our timeout error, re-throw it
      if (error instanceof Error && error.message.includes('timeout')) {
        throw error;
      }

      // For other errors, wait and retry (network issues, etc.)
      await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL));
    }
  }

  // Timeout reached
  throw new Error(
    `Workflow execution timeout after ${TIMEOUT_MS}ms. Prompt ID: ${promptId}`
  );
}

