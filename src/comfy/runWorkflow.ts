import fs from 'fs';
import { injectInputs } from './injectInputs';

/**
 * Loads the ComfyUI workflow template from a JSON file.
 *
 * @param workflowPath - Path to the workflow_api.json file
 * @returns Parsed workflow object
 * @throws Error if file doesn't exist, is empty, or contains invalid JSON
 */
export function loadWorkflowTemplate(workflowPath: string): any {
  // Check if file exists
  if (!fs.existsSync(workflowPath)) {
    throw new Error(`workflow_api.json not found at ${workflowPath}`);
  }

  // Read file content
  const fileContent = fs.readFileSync(workflowPath, 'utf-8');

  // Check if file is empty or whitespace only
  if (!fileContent || fileContent.trim() === '') {
    throw new Error(
      'workflow_api.json is empty. Paste ComfyUI API format JSON.'
    );
  }

  // Parse JSON safely
  try {
    const workflow = JSON.parse(fileContent);
    return workflow;
  } catch (error) {
    throw new Error('workflow_api.json contains invalid JSON');
  }
}

/**
 * Creates a deep clone of the workflow object.
 * Ensures mutations do not affect the original template.
 *
 * @param workflow - The workflow object to clone
 * @returns Deep cloned workflow object
 */
export function cloneWorkflow(workflow: any): any {
  // Use JSON serialization for deep cloning
  // This works well for ComfyUI workflow objects which are JSON-serializable
  return JSON.parse(JSON.stringify(workflow));
}

/**
 * Prepares a workflow by injecting inputs and queues it for execution.
 *
 * @param args - Queue parameters with injection inputs
 * @param args.comfyBaseUrl - Base URL of ComfyUI instance
 * @param args.workflow - The cloned workflow object to inject into and execute
 * @param args.uploadedImageName - The filename returned by ComfyUI upload endpoint
 * @param args.promptText - The user's prompt text for image editing
 * @returns Promise resolving to the prompt ID
 * @throws Error if injection fails, queueing fails, or prompt_id is missing
 */
export async function prepareAndQueueWorkflow(args: {
  comfyBaseUrl: string;
  workflow: any;
  uploadedImageName: string;
  promptText: string;
}): Promise<{ promptId: string }> {
  const { comfyBaseUrl, workflow, uploadedImageName, promptText } = args;

  // Inject user inputs into the workflow
  const injectedWorkflow = injectInputs({
    workflow,
    uploadedImageName,
    promptText,
  });

  // Queue the injected workflow
  return queueWorkflow({
    comfyBaseUrl,
    workflow: injectedWorkflow,
  });
}

/**
 * Queues a workflow for execution in ComfyUI.
 *
 * @param args - Queue parameters
 * @param args.comfyBaseUrl - Base URL of ComfyUI instance
 * @param args.workflow - The workflow object to execute
 * @returns Promise resolving to the prompt ID
 * @throws Error if queueing fails or prompt_id is missing from response
 */
export async function queueWorkflow(args: {
  comfyBaseUrl: string;
  workflow: any;
}): Promise<{ promptId: string }> {
  const { comfyBaseUrl, workflow } = args;
  const promptUrl = `${comfyBaseUrl}/prompt`;

  // Build payload
  // workflow_api.json is wrapped as { "prompt": {...nodes...}, "extra_data": {} }
  // So we need to access workflow.prompt to get the actual nodes
  const payload = {
    prompt: workflow.prompt || workflow, // Use workflow.prompt if wrapped, fallback to workflow
    client_id: 'qwen-image-edit-backend',
  };

  // DEBUG: Log the exact payload structure
  console.log('\n=== PAYLOAD TO COMFYUI ===');
  console.log('Workflow type:', typeof workflow);
  console.log('Workflow keys:', Object.keys(workflow));
  console.log('Has workflow.prompt?', 'prompt' in workflow);
  if (workflow.prompt) {
    console.log('workflow.prompt keys:', Object.keys(workflow.prompt));
    console.log('Has node 78 in prompt?', '78' in workflow.prompt);
    console.log('Node 78:', JSON.stringify(workflow.prompt['78'], null, 2));
  } else {
    console.log('Has node 78?', '78' in workflow);
    console.log('Node 78:', JSON.stringify(workflow['78'], null, 2));
  }
  console.log('Payload keys:', Object.keys(payload));
  console.log('===========================\n');

  // POST workflow to ComfyUI
  const response = await fetch(promptUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  // Check if request was successful
  if (!response.ok) {
    const errorText = await response.text().catch(() => 'Unknown error');
    throw new Error(
      `ComfyUI queue failed: ${response.status} ${response.statusText}. ${errorText}`
    );
  }

  // Parse response JSON
  const responseData = await response.json();

  // Extract prompt_id from response
  if (!responseData.prompt_id) {
    throw new Error(
      'Unexpected response from ComfyUI prompt endpoint. Missing "prompt_id" field.'
    );
  }

  return { promptId: responseData.prompt_id };
}

