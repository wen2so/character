import { v4 as uuidv4 } from "uuid";

export function generateId(): string {
  return uuidv4();
}

export function generateTurnId(): string {
  return `turn_${uuidv4().slice(0, 12)}`;
}
