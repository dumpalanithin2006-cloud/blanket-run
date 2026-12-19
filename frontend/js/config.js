/**
 * Blanket Run — Global Frontend Configuration
 *
 * API_MODE options:
 *   - "mock"     : In-browser localStorage simulation (works standalone locally)
 *   - "java-aws" : Teammate's Java AWS Lambda / SAM backend (blanket-run-backend)
 *
 * To connect to the deployed Java AWS backend, change API_MODE to "java-aws"
 * and set API_BASE_URL to the ApiUrl output from `sam deploy` (no trailing slash).
 */

export const API_MODE = "mock";
export const USE_MOCK = API_MODE === "mock";
export const API_BASE_URL = "";
