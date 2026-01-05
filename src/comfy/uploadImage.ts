import fs from 'fs';
import fetch from 'node-fetch';
import FormData from 'form-data';

/**
 * Uploads an image file to ComfyUI's upload endpoint.
 *
 * @param args - Upload parameters
 * @param args.comfyBaseUrl - Base URL of ComfyUI instance (e.g., "http://localhost:8188")
 * @param args.filePath - Local file system path to the image file
 * @param args.originalName - Original filename to send to ComfyUI
 * @returns Promise resolving to the uploaded filename returned by ComfyUI
 * @throws Error if upload fails or response format is unexpected
 */
export async function uploadImageToComfyUI(args: {
  comfyBaseUrl: string;
  filePath: string;
  originalName: string;
}): Promise<{ uploadedName: string }> {
  const { comfyBaseUrl, filePath, originalName } = args;

  const form = new FormData();
  form.append('image', fs.createReadStream(filePath), originalName);
  form.append('overwrite', 'true');

  const response = await fetch(`${comfyBaseUrl}/upload/image`, {
    method: 'POST',
    body: form,
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`ComfyUI upload failed: ${text}`);
  }

  const responseData = await response.json();

  // Handle response variations
  // Some ComfyUI versions return { name: "filename.png" }
  // Others return { filename: "filename.png" }
  let uploadedName: string;

  if (responseData.name) {
    uploadedName = responseData.name;
  } else if (responseData.filename) {
    uploadedName = responseData.filename;
  } else {
    throw new Error(
      'Unexpected response from ComfyUI upload endpoint. Expected "name" or "filename" field.'
    );
  }

  return { uploadedName };
}
