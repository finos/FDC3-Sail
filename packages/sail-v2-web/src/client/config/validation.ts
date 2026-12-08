/**
 * Validation utilities for FDC3 Sail configuration screens (Issue #177)
 */

export const MAX_IMAGE_FILE_BYTES = 500 * 1024

const SUPPORTED_IMAGE_TYPES = [
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/gif",
  "image/webp",
  "image/svg+xml",
]

interface ValidationResult {
  isValid: boolean
  error?: string
}

export interface AppValidationErrors {
  appId?: string
  title?: string
  url?: string
  publisher?: string
  version?: string
}

/**
 * Validates an app ID (required by FDC3 AppD).
 */
export function validateAppId(appId: string): ValidationResult {
  if (!appId.trim()) {
    return { isValid: false, error: "App ID is required" }
  }

  return { isValid: true }
}

/**
 * Validates an app title (required by FDC3 AppD).
 */
export function validateTitle(title: string): ValidationResult {
  if (!title.trim()) {
    return { isValid: false, error: "App title is required" }
  }

  return { isValid: true }
}

/**
 * Validates a URL for web applications.
 */
export function validateUrl(url: string, appType: "web" | "native"): ValidationResult {
  if (appType === "native") {
    return { isValid: true }
  }

  const trimmed = url.trim()
  if (!trimmed) {
    return { isValid: false, error: "URL is required for web apps" }
  }

  try {
    const parsedUrl = new URL(trimmed)
    if (!["http:", "https:"].includes(parsedUrl.protocol)) {
      return { isValid: false, error: "URL must use http:// or https://" }
    }
    return { isValid: true }
  } catch {
    return { isValid: false, error: "Please enter a valid URL" }
  }
}

/**
 * Validates a publisher name (required).
 */
export function validatePublisher(publisher: string): ValidationResult {
  if (!publisher.trim()) {
    return { isValid: false, error: "Publisher is required" }
  }

  return { isValid: true }
}

/**
 * Validates a version string (required; AppD allows arbitrary strings like "1.0" or "1.2.5 (BETA)").
 */
export function validateVersion(version: string): ValidationResult {
  if (!version.trim()) {
    return { isValid: false, error: "Version is required" }
  }

  return { isValid: true }
}

/**
 * Validates an image file upload (500KB limit so base64 data URLs stay well inside localStorage).
 */
export function validateImageFile(file: File): ValidationResult {
  if (file.size > MAX_IMAGE_FILE_BYTES) {
    return { isValid: false, error: "File size must be less than 500KB" }
  }

  if (!file.type.startsWith("image/")) {
    return { isValid: false, error: "Please select an image file" }
  }

  if (!SUPPORTED_IMAGE_TYPES.includes(file.type)) {
    return {
      isValid: false,
      error: "Supported formats: JPEG, PNG, GIF, WebP, SVG",
    }
  }

  return { isValid: true }
}

/**
 * Validates an image URL or local asset path.
 */
export function validateImageUrl(url: string): ValidationResult {
  const trimmed = url.trim()
  if (!trimmed) {
    return { isValid: false, error: "Image URL is required" }
  }

  if (trimmed.startsWith("/")) {
    return { isValid: true }
  }

  try {
    const parsedUrl = new URL(trimmed)
    if (["http:", "https:"].includes(parsedUrl.protocol)) {
      return { isValid: true }
    }
    if (parsedUrl.protocol === "data:" && /^data:image\//i.test(trimmed)) {
      return { isValid: true }
    }
    return {
      isValid: false,
      error: "Image URL must use http://, https://, data:image/, or a relative / path",
    }
  } catch {
    return { isValid: false, error: "Please enter a valid image URL" }
  }
}

/**
 * Validates all required fields of an app configuration.
 */
export function validateApp(app: {
  id: string
  title: string
  type: "web" | "native"
  url: string
  publisher: string
  version: string
}): AppValidationErrors {
  const errors: AppValidationErrors = {}

  const titleResult = validateTitle(app.title)
  if (!titleResult.isValid) {
    errors.title = titleResult.error
  }

  const urlResult = validateUrl(app.url, app.type)
  if (!urlResult.isValid) {
    errors.url = urlResult.error
  }

  const publisherResult = validatePublisher(app.publisher)
  if (!publisherResult.isValid) {
    errors.publisher = publisherResult.error
  }

  const versionResult = validateVersion(app.version)
  if (!versionResult.isValid) {
    errors.version = versionResult.error
  }

  const appIdResult = validateAppId(app.id)
  if (!appIdResult.isValid) {
    errors.appId = appIdResult.error
  }

  return errors
}

/**
 * Checks whether an error map contains any active validation errors.
 */
export function hasValidationErrors(errors: AppValidationErrors): boolean {
  return Object.values(errors).some(error => error !== undefined)
}
