/**
 * File upload service for FDC3 Sail configuration screens (Issue #177)
 */

import { validateImageFile } from "./validation"

interface UploadResult {
  success: boolean
  url?: string
  type?: string
  error?: string
}

/**
 * Converts a File object to a base64 data URL.
 */
export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()

    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result)
      } else {
        reject(new Error("Failed to read file"))
      }
    }

    reader.onerror = () => {
      reject(new Error("Failed to read file"))
    }

    reader.readAsDataURL(file)
  })
}

/**
 * Validates and converts an uploaded image file to a data URL.
 */
export async function uploadImageFile(file: File): Promise<UploadResult> {
  const validation = validateImageFile(file)
  if (!validation.isValid) {
    return {
      success: false,
      error: validation.error,
    }
  }

  try {
    const dataUrl = await readFileAsDataUrl(file)
    return {
      success: true,
      url: dataUrl,
      type: file.type,
    }
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to upload image",
    }
  }
}
