import { z } from "zod";
import { categories } from "../server/engineering.mjs";
export const credentials = z.object({
  email: z
    .email()
    .max(254)
    .transform((s) => s.toLowerCase()),
  password: z.string().min(12).max(256),
});
const id = z.string().min(1).max(100),
  text = z.string().max(50000),
  num = z.number().finite();
const pointSchema = z.object({
  id,
  name: z.string().max(300),
  tag: z.string().max(120),
  description: text,
  type: z.enum(["AI", "AO", "DI", "DO", "Network", "Software", ""]),
  units: z.string().max(100),
  range: z.string().max(100),
  controller: z.string().max(120),
  address: z.string().max(300),
  path: z.string().max(1000),
  signal: z.string().max(200),
});
const instanceSchema = z.object({
  id,
  symbolId: id,
  tag: z.string().min(1).max(100),
  x: num.min(0).max(1500),
  y: num.min(0).max(900),
  width: num.min(20).max(1000),
  height: num.min(20).max(800),
  rotation: num,
  mappings: z.record(z.string(), z.string()),
  expectedTypes: z.record(z.string(), z.string()).optional(),
});
const ruleSchema = z.object({
  id,
  label: z.string().min(1).max(200),
  state: z.string().max(100),
  input: z.string(),
  op: z.enum(["=", "!=", ">", "<", ">=", "<="]),
  threshold: z.string().max(100),
  output: z.string(),
  value: z.string().max(100),
  delay: z.string().max(100),
  source: z.string().max(1000),
  approved: z.boolean(),
});
const loopSchema = z.object({
  id,
  label: z.string().min(1).max(200),
  pv: z.string(),
  actuator: z.string(),
  setpoint: z.string(),
  kp: z.string(),
  ki: z.string(),
  kd: z.string(),
  min: z.string(),
  max: z.string(),
  source: z.string().max(1000),
  approved: z.boolean(),
});
export const editable = z.object({
  name: z.string().min(1).max(120),
  version: z.string().min(1).max(100),
  controller: z.string().min(1).max(100),
  instances: z.array(instanceSchema).max(250),
  connections: z.array(z.object({ id, from: id, to: id })).max(500),
  points: z.array(pointSchema).max(10000),
  sequence: z.record(z.string(), text),
  sequenceApproved: z.boolean(),
  rules: z.array(ruleSchema).max(500),
  loops: z.array(loopSchema).max(100),
  schematicReview: z
    .array(
      z.object({
        id,
        tag: z.string().max(100),
        category: z.enum(categories),
        quantity: z.number().int().min(1).max(50),
        note: z.string().max(1000),
      }),
    )
    .max(250),
  notes: text,
  openQuestions: z
    .array(
      z.object({
        id,
        text,
        source: z.string().max(1000),
        resolved: z.boolean(),
      }),
    )
    .max(500),
});
export const proposalSchema = z.object({
  summary: z.string().max(3000),
  sources: z.array(z.string().max(1000)).max(30),
  assumptions: z.array(z.string().max(1000)).max(30),
  changes: z
    .array(
      z.object({ section: z.string().max(100), text: z.string().max(30000) }),
    )
    .max(9),
  questions: z.array(z.string().max(2000)).max(20),
});
