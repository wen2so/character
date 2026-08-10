// Shared types used across schema files
export interface UserPreferences {
  theme?: "light" | "dark";
  fontSize?: "small" | "medium" | "large";
  autoSave?: boolean;
  typewriterSpeed?: number;
}
