/**
 * Injects user inputs (image filename and prompt text) into a cloned ComfyUI workflow.
 *
 * This function mutates the workflow object to replace placeholder values
 * with the actual uploaded image name and user prompt text.
 *
 * @param args - Injection parameters
 * @param args.workflow - The cloned workflow object to mutate
 * @param args.uploadedImageName - The filename returned by ComfyUI upload endpoint
 * @param args.promptText - The user's prompt text for image editing
 * @returns The mutated workflow object
 *
 * @note This function will be updated in Phase 1A once node IDs are identified
 *       from the workflow analysis. For now, it acts as a safe placeholder.
 */
export function injectInputs(args: {
  workflow: any;
  uploadedImageName: string;
  promptText: string;
}): any {
  const { workflow, uploadedImageName, promptText } = args;

  const requestId = Date.now();

  // workflow_api.json is wrapped as { "prompt": {...nodes...}, "extra_data": {} }
  // Access nodes via workflow.prompt
  const nodes = workflow.prompt || workflow;

  // Node 78 (LoadImage): Inject uploaded image filename
  if (nodes["78"] && nodes["78"].inputs) {
    nodes["78"].inputs.image = uploadedImageName;
  }

  // Node 76 (TextEncodeQwenImageEdit): Inject prompt text
  if (nodes["76"] && nodes["76"].inputs) {
    nodes["76"].inputs.prompt = promptText;
  }

  // Node 77: leave unchanged (negative prompt)

  // Node 60 (SaveImage): Set filename prefix for output tracking
  if (nodes["60"] && nodes["60"].inputs) {
    nodes["60"].inputs.filename_prefix = `qwen_edit_${requestId}`;
  }

  return workflow;
}

