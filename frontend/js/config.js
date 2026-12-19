/**
 * Blanket Run — Global Frontend Configuration
 *
 * API_MODE options:
 *   - "mock"     : In-browser localStorage simulation (works standalone locally)
 *   - "live"     : Full Java AWS Lambda / SAM + DynamoDB backend (blanket-run-backend)
 *   - "java-aws" : Legacy 8-endpoint adapter (only for older /pickups API)
 *
 * To connect to deployed AWS API Gateway, keep API_MODE = "live"
 * and set API_BASE_URL to the ApiUrl output from `sam deploy` (no trailing slash).
 */

export const API_MODE = "live";
export const USE_MOCK = API_MODE === "mock";
export const API_BASE_URL = "http://127.0.0.1:3000";
