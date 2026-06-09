import type { AppearanceSize } from "./types";

export const APPEARANCE_SIZE_OPTIONS = [
  { value: "small", label: "小" },
  { value: "normal", label: "标准" },
  { value: "large", label: "大" },
] as const satisfies Array<{ value: AppearanceSize; label: string }>;

export type MessageDisplaySize = "overlay" | "preview" | "card";

const messageSizeClass: Record<MessageDisplaySize, Record<AppearanceSize, string>> = {
  overlay: {
    small: "text-[clamp(2.25rem,4.5cqw,4.5rem)]",
    normal: "text-[clamp(3rem,6cqw,6rem)]",
    large: "text-[clamp(4rem,8cqw,8rem)]",
  },
  preview: {
    small: "text-[clamp(0.85rem,4.5cqw,4.5rem)]",
    normal: "text-[clamp(1rem,6cqw,6rem)]",
    large: "text-[clamp(1.25rem,8cqw,8rem)]",
  },
  card: {
    small: "text-[clamp(0.6rem,4.5cqw,1.25rem)]",
    normal: "text-[clamp(0.7rem,6cqw,1.6rem)]",
    large: "text-[clamp(0.8rem,8cqw,2rem)]",
  },
};

export function getMessageSizeClass(size: AppearanceSize, displaySize: MessageDisplaySize) {
  return messageSizeClass[displaySize][size] || messageSizeClass[displaySize].normal;
}
