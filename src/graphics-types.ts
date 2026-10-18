import type { SymbolItem } from "./types";
export type Asset = SymbolItem & { sourceName: string; createdAt: string };
export type Slot = {
  id: string;
  label: string;
  category: string;
  assetId: string | null;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
};
export type Template = {
  id: string;
  name: string;
  slots: Slot[];
  connections: { from: string; to: string }[];
};
export type Message = {
  id: string;
  role: "user" | "assistant";
  content: string;
  mode?: "template" | "ai";
  templateId?: string;
  templateName?: string;
  missing?: { id: string; label: string; category: string }[];
};
export type AIConfig = {
  configured: boolean;
  model: string;
  canConfigure: boolean;
};
