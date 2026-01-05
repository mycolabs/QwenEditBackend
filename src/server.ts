import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import {
  loadWorkflowTemplate,
  cloneWorkflow,
  prepareAndQueueWorkflow,
} from './comfy/runWorkflow';
import { uploadImageToComfyUI } from './comfy/uploadImage';
import { waitForWorkflowCompletion } from './utils/waitForCompletion';

const app = express();
const PORT = process.env.PORT || 3001;
const COMFY_BASE_URL = process.env.COMFY_BASE_URL || 'http://localhost:8188';

// Load workflow template at startup
const workflowPath = path.join(__dirname, 'comfy/workflow_api.json');
let workflowTemplate: any;

try {
  workflowTemplate = loadWorkflowTemplate(workflowPath);
  console.log('Workflow template loaded successfully');
} catch (error) {
  console.error('Failed to load workflow template:', error);
  // Don't exit - allow server to start, but endpoints will fail gracefully
}

// Configure multer for file uploads
// Store files temporarily on disk for ComfyUI upload
const uploadsDir = path.join(__dirname, '../uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const upload = multer({
  dest: uploadsDir, // Store temporarily on disk
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB limit
  },
});

// Middleware
app.use(cors()); // Enable CORS for all routes
app.use(express.json()); // JSON body parsing for non-multipart routes

// Health check endpoint
app.get('/health', (req: Request, res: Response) => {
  res.json({ status: 'ok' });
});

// Image edit endpoint
// Accepts multipart/form-data with:
// - image: file
// - prompt: string
app.post(
  '/api/edit-image',
  upload.single('image'), // Handle single file upload with field name 'image'
  async (req: Request, res: Response, next: NextFunction) => {
    // Validate workflow template is loaded
    if (!workflowTemplate) {
      return res.status(500).json({
        status: 'error',
        message: 'Workflow template not loaded',
      });
    }

    // Extract prompt from form data
    const prompt = req.body.prompt as string;

    // Validate required fields
    if (!req.file) {
      return res.status(400).json({
        status: 'error',
        message: 'Image file is required',
      });
    }

    if (!prompt || prompt.trim() === '') {
      return res.status(400).json({
        status: 'error',
        message: 'Prompt is required',
      });
    }

    try {
      // Upload image to ComfyUI
      const uploadResult = await uploadImageToComfyUI({
        comfyBaseUrl: COMFY_BASE_URL,
        filePath: req.file.path,
        originalName: req.file.originalname,
      });

      // Clone workflow for this request (don't modify original template)
      const workflowClone = cloneWorkflow(workflowTemplate);

      // Inject inputs and queue workflow for execution
      // injectInputs() is called inside prepareAndQueueWorkflow()
      const queueResult = await prepareAndQueueWorkflow({
        comfyBaseUrl: COMFY_BASE_URL,
        workflow: workflowClone,
        uploadedImageName: uploadResult.uploadedName,
        promptText: prompt,
      });

      // Wait for workflow completion and get output image
      const outputImage = await waitForWorkflowCompletion({
        comfyBaseUrl: COMFY_BASE_URL,
        promptId: queueResult.promptId,
      });

      // Build public image URL
      const outputImageUrl = `${COMFY_BASE_URL}/view?filename=${encodeURIComponent(
        outputImage.filename
      )}&subfolder=${encodeURIComponent(outputImage.subfolder)}&type=${encodeURIComponent(
        outputImage.type
      )}`;

      // Clean up temporary file
      fs.unlinkSync(req.file.path);

      res.json({
        status: 'success',
        output_image_url: outputImageUrl,
      });
    } catch (error) {
      // Clean up temporary file on error
      if (req.file?.path && fs.existsSync(req.file.path)) {
        fs.unlinkSync(req.file.path);
      }

      // Pass error to error handler middleware
      next(error);
    }
  }
);

// Error handling middleware
app.use((err: Error, req: Request, res: Response, next: NextFunction) => {
  console.error('Error:', err);

  // Handle multer errors (file size, etc.)
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({
        status: 'error',
        message: 'File size exceeds limit (10MB)',
      });
    }
    return res.status(400).json({
      status: 'error',
      message: `Upload error: ${err.message}`,
    });
  }

  // Generic error handler
  res.status(500).json({
    status: 'error',
    message: 'Internal server error',
  });
});

// Start server
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
  console.log(`Health check: http://localhost:${PORT}/health`);
});

