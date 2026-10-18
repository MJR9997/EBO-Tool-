export type Point = {
  id: string;
  name: string;
  tag: string;
  description: string;
  type: string;
  units: string;
  range: string;
  controller: string;
  address: string;
  path: string;
  signal: string;
};
export type SymbolItem = {
  id: string;
  documentId: string;
  name: string;
  category: string;
  width: number;
  height: number;
  bindings: { name: string; attribute: string; signalType: string }[];
  scripts: number;
  converters: number;
  nested: number;
  dependencyReview: boolean;
};
export type Instance = {
  id: string;
  symbolId: string;
  tag: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  mappings: Record<string, string>;
  expectedTypes?: Record<string, string>;
};
export type Rule = {
  id: string;
  label: string;
  state: string;
  input: string;
  op: string;
  threshold: string;
  output: string;
  value: string;
  delay: string;
  source: string;
  approved: boolean;
};
export type Loop = {
  id: string;
  label: string;
  pv: string;
  actuator: string;
  setpoint: string;
  kp: string;
  ki: string;
  kd: string;
  min: string;
  max: string;
  source: string;
  approved: boolean;
};
export type Project = {
  id: string;
  name: string;
  version: string;
  controller: string;
  documents: {
    id: string;
    name: string;
    kind: string;
    size: number;
    format: string;
    uploadedAt: string;
  }[];
  symbols: SymbolItem[];
  instances: Instance[];
  connections: { id: string; from: string; to: string }[];
  points: Point[];
  sequence: Record<string, string>;
  sequenceApproved: boolean;
  rules: Rule[];
  loops: Loop[];
  schematicReview: {
    id: string;
    tag: string;
    category: string;
    quantity: number;
    note: string;
  }[];
  notes: string;
  openQuestions: {
    id: string;
    text: string;
    source: string;
    resolved: boolean;
  }[];
  updatedAt: string;
};
export type Analysis = {
  format: string;
  text?: string;
  note?: string;
  sheets?: { name: string; rows: (string | number)[][] }[];
};
export type Proposal = {
  summary: string;
  sources: string[];
  assumptions: string[];
  changes: { section: string; text: string }[];
  questions: string[];
};
export type Status = {
  localPC?: boolean;
  authenticated: boolean;
  user: { email: string } | null;
  registrationOpen: boolean;
  bootstrapRequired: boolean;
  assistant: { connected: boolean; model: string; chatMemoryShared: boolean };
  eboValidation: boolean;
};
export type Report = {
  issues: { severity: string; area: string; message: string }[];
  errors: number;
  warnings: number;
  checkedAt: string;
};
