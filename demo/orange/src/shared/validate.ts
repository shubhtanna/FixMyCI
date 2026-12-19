export class ValidationError extends Error {
  constructor(
    public readonly field: string,
    message: string,
  ) {
    super(`${field}: ${message}`);
    this.name = "ValidationError";
  }
}

export function requirePositiveInt(field: string, value: number): number {
  if (!Number.isInteger(value) || value <= 0) {
    throw new ValidationError(field, "must be a positive integer");
  }
  return value;
}

export function requireNonNegativeInt(field: string, value: number): number {
  if (!Number.isInteger(value) || value < 0) {
    throw new ValidationError(field, "must be a non-negative integer");
  }
  return value;
}

const SKU_PATTERN = /^[A-Z]{3}-\d{4}$/;

export function validateSku(sku: string): string {
  if (!SKU_PATTERN.test(sku)) throw new ValidationError("sku", `invalid SKU "${sku}"`);
  return sku;
}

export const MAX_LINE_QUANTITY = 99;

export function validateQuantity(quantity: number): number {
  requirePositiveInt("quantity", quantity);
  if (quantity > MAX_LINE_QUANTITY) {
    throw new ValidationError("quantity", `at most ${MAX_LINE_QUANTITY} per line`);
  }
  return quantity;
}

export function requireNonEmpty(field: string, value: string): string {
  if (value.trim().length === 0) throw new ValidationError(field, "must not be empty");
  return value.trim();
}
