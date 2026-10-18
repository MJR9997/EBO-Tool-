import { DOMParser, XMLSerializer } from "@xmldom/xmldom";
import { randomUUID } from "node:crypto";
import JSZip from "jszip";

export const SECTIONS = [
  "Off state",
  "Startup",
  "Normal operation",
  "Control loops",
  "Shutdown",
  "Fault handling",
  "Fire interface and reset",
  "HOA / manual operation",
  "Alarms, delays and limits",
];
export const categories = [
  "Fan",
  "Filter",
  "Damper",
  "Coil",
  "Sensor",
  "Duct",
  "Pipe",
  "Valve",
  "Other",
];
const children = (n) =>
  Array.from(n.childNodes || []).filter((c) => c.nodeType === 1);
const all = (n, name) => Array.from(n.getElementsByTagName(name));
const xml = (n) => new XMLSerializer().serializeToString(n);
export function parseXML(text) {
  if (Buffer.byteLength(text) > 12e6)
    throw Error("TGML must be smaller than 12 MB.");
  if (/<!DOCTYPE|<!ENTITY/i.test(text))
    throw Error("DTD and entity declarations are not supported.");
  const errors = [];
  const doc = new DOMParser({
    errorHandler: {
      warning: (m) => errors.push(m),
      error: (m) => errors.push(m),
      fatalError: (m) => errors.push(m),
    },
  }).parseFromString(text, "application/xml");
  if (
    errors.length ||
    !doc.documentElement ||
    doc.documentElement.tagName !== "Tgml"
  )
    throw Error("Upload a well-formed TGML document with a Tgml root.");
  return doc;
}
function category(name) {
  const rules = [
    [/fan|blower/i, "Fan"],
    [/filter/i, "Filter"],
    [/damper/i, "Damper"],
    [/coil|cooling|heating/i, "Coil"],
    [/sensor|temp|humidity|co2/i, "Sensor"],
    [/duct|airflow/i, "Duct"],
    [/pipe/i, "Pipe"],
    [/valve/i, "Valve"],
  ];
  return rules.find(([rx]) => rx.test(name))?.[1] || "Other";
}
export function extractTGML(text, documentId) {
  const doc = parseXML(text);
  const root = doc.documentElement;
  const rootDependencies = children(root)
    .filter((n) =>
      ["Script", "Style", "Metadata", "Definitions"].includes(n.tagName),
    )
    .map(xml);
  return all(root, "Component").map((n, index) => {
    const name = n.getAttribute("Name") || `Component ${index + 1}`;
    const bindings = all(n, "Bind").map((b, bindIndex) => {
      const bindingName =
        b.getAttribute("Name") ||
        b.getAttribute("Attribute") ||
        `Unnamed binding ${bindIndex + 1}`;
      const ancestors = [];
      let parent = b.parentNode;
      while (parent && parent !== n) {
        if (parent.nodeType === 1 && parent.getAttribute("Name"))
          ancestors.unshift(parent.getAttribute("Name"));
        parent = parent.parentNode;
      }
      return {
        name: [...ancestors, bindingName].join("."),
        bindingName,
        attribute: b.getAttribute("Attribute"),
        signalType: "Unspecified",
      };
    });
    const externalReferences = [];
    for (const child of [n, ...Array.from(n.getElementsByTagName("*"))])
      for (const a of Array.from(child.attributes || []))
        if (["Source", "Href", "Link"].includes(a.name) && a.value)
          externalReferences.push(a.value);
    return {
      id: randomUUID(),
      documentId,
      name,
      category: category(name),
      width: Number(n.getAttribute("Width")) || 140,
      height: Number(n.getAttribute("Height")) || 100,
      bindings,
      xml: xml(n),
      rootDependencies,
      externalReferences,
      rootAttributes: Array.from(root.attributes).map((a) => [a.name, a.value]),
      scripts: all(n, "Script").length,
      converters: all(n, "ConvertValue").length + all(n, "ConvertRange").length,
      nested: all(n, "Component").length,
      dependencyReview: true,
    };
  });
}
const safeAttrs = new Set([
  "id",
  "x",
  "y",
  "x1",
  "y1",
  "x2",
  "y2",
  "cx",
  "cy",
  "r",
  "rx",
  "ry",
  "width",
  "height",
  "d",
  "points",
  "fill",
  "stroke",
  "stroke-width",
  "opacity",
  "transform",
  "font-size",
  "font-family",
  "text-anchor",
  "offset",
  "stop-color",
  "stop-opacity",
  "gradientUnits",
  "gradientTransform",
]);
function previewElement(n, doc) {
  const tags = {
    Component: "g",
    Group: "g",
    Rectangle: "rect",
    Ellipse: "ellipse",
    Line: "line",
    Polyline: "polyline",
    Polygon: "polygon",
    Path: "path",
    Text: "text",
    LinearGradient: "linearGradient",
    RadialGradient: "radialGradient",
    GradientStop: "stop",
  };
  if (!tags[n.tagName]) return null;
  const e = doc.createElement(tags[n.tagName]);
  const attrs = {
    Left: "x",
    Top: "y",
    Width: "width",
    Height: "height",
    Fill: "fill",
    Stroke: "stroke",
    StrokeWidth: "stroke-width",
    Opacity: "opacity",
    PathData: "d",
    Points: "points",
    X1: "x1",
    Y1: "y1",
    X2: "x2",
    Y2: "y2",
    FontSize: "font-size",
    FontFamily: "font-family",
    Offset: "offset",
    Color: "stop-color",
  };
  for (const a of Array.from(n.attributes)) {
    const k = attrs[a.name] || a.name;
    if (
      safeAttrs.has(k) &&
      !/url\s*\(|https?:|data:|javascript:/i.test(a.value)
    )
      e.setAttribute(k, a.value);
  }
  if (n.tagName === "Component" || n.tagName === "Group") {
    e.removeAttribute("x");
    e.removeAttribute("y");
    e.setAttribute(
      "transform",
      `translate(${Number(n.getAttribute("Left")) || 0} ${Number(n.getAttribute("Top")) || 0})`,
    );
  }
  if (n.tagName === "Ellipse") {
    const w = Number(n.getAttribute("Width")) || 20,
      h = Number(n.getAttribute("Height")) || 20;
    e.setAttribute("cx", String((Number(n.getAttribute("Left")) || 0) + w / 2));
    e.setAttribute("cy", String((Number(n.getAttribute("Top")) || 0) + h / 2));
    e.setAttribute("rx", String(w / 2));
    e.setAttribute("ry", String(h / 2));
  }
  if (n.tagName === "Text")
    e.appendChild(
      doc.createTextNode(n.getAttribute("Content") || n.textContent || ""),
    );
  for (const c of children(n)) {
    const p = previewElement(c, doc);
    if (p) e.appendChild(p);
  }
  return e;
}
export function previewSVG(symbol) {
  const doc = new DOMParser().parseFromString(
    '<svg xmlns="http://www.w3.org/2000/svg"/>',
    "application/xml",
  );
  const c = new DOMParser().parseFromString(
    symbol.xml,
    "application/xml",
  ).documentElement;
  c.setAttribute("Left", "0");
  c.setAttribute("Top", "0");
  doc.documentElement.setAttribute(
    "viewBox",
    `-4 -4 ${symbol.width + 8} ${symbol.height + 8}`,
  );
  const p = previewElement(c, doc);
  if (p) doc.documentElement.appendChild(p);
  return xml(doc);
}
export function newProject(name) {
  return {
    id: randomUUID(),
    name,
    version: "6.0.4.90",
    controller: "AS-P",
    documents: [],
    symbols: [],
    instances: [],
    connections: [],
    points: [],
    sequence: Object.fromEntries(SECTIONS.map((s) => [s, ""])),
    sequenceApproved: false,
    rules: [],
    loops: [],
    schematicReview: [],
    notes: "",
    openQuestions: [
      {
        id: randomUUID(),
        text: "Brief reports 30% startup versus 20% normal fresh-air minimum. Confirm against the uploaded SOP.",
        source: "User brief; SOP not yet verified",
        resolved: false,
      },
      {
        id: randomUUID(),
        text: "Brief reports return-damper proof referencing fresh-air feedback. Confirm the intended signal.",
        source: "User brief; SOP not yet verified",
        resolved: false,
      },
      {
        id: randomUUID(),
        text: "Confirm return/exhaust fan scope, timeouts and control parameters before approving logic.",
        source: "User brief; SOP not yet verified",
        resolved: false,
      },
    ],
    updatedAt: new Date().toISOString(),
  };
}
export function validateProject(p) {
  const issues = [];
  const add = (severity, area, message) =>
    issues.push({ severity, area, message });
  if (!p.instances.length)
    add(
      "error",
      "Graphics",
      "Select equipment from your uploaded TGML library.",
    );
  if (!p.documents.some((d) => d.kind === "schematic"))
    add(
      "warning",
      "Inputs",
      "No schematic uploaded; layout is a user design, not an extracted drawing.",
    );
  if (!p.documents.some((d) => d.kind === "sop"))
    add(
      "warning",
      "Sequence",
      "No SOP uploaded. Sequence sources need engineering confirmation.",
    );
  if (!p.points.length)
    add("error", "I/O", "Import or enter the actual I/O schedule.");
  const names = new Set();
  for (const pt of p.points) {
    if (names.has(pt.name))
      add("error", "I/O", `Duplicate point name: ${pt.name}`);
    names.add(pt.name);
    if (!pt.name) add("error", "I/O", "A point is missing its name.");
    if (!pt.type) add("warning", "I/O", `${pt.name}: signal type missing.`);
    if (pt.tag && !p.instances.some((i) => i.tag === pt.tag))
      add(
        "warning",
        "I/O",
        `${pt.name}: equipment tag ${pt.tag} is unmatched.`,
      );
  }
  const used = new Set();
  if (
    new Set(
      p.symbols
        .filter((s) => p.instances.some((i) => i.symbolId === s.id))
        .map((s) => s.documentId),
    ).size > 1
  )
    add(
      "warning",
      "Graphics",
      "Components come from multiple TGML sources; review root dependency and script name collisions.",
    );
  for (const i of p.instances) {
    const s = p.symbols.find((s) => s.id === i.symbolId);
    if (i.x + i.width > 1600 || i.y + i.height > 1000)
      add(
        "error",
        "Graphics",
        `${i.tag}: component extends beyond the export canvas.`,
      );
    if (!s) {
      add("error", "Graphics", `${i.tag}: source symbol is missing.`);
      continue;
    }
    if (s.externalReferences?.length)
      add(
        "warning",
        "Graphics",
        `${i.tag}: supply/review referenced assets: ${s.externalReferences.join(", ")}`,
      );
    if (s.dependencyReview)
      add(
        "warning",
        "Graphics",
        `${i.tag}: confirm global script, dependency and animation behavior in EBO.`,
      );
    for (const b of s.bindings) {
      const point = p.points.find((pt) => pt.id === i.mappings[b.name]);
      if (!point)
        add("error", "Bindings", `${i.tag} / ${b.name}: no I/O point mapped.`);
      else {
        used.add(point.id);
        const expected = i.expectedTypes?.[b.name];
        if (expected && point.type !== expected)
          add(
            "error",
            "Bindings",
            `${i.tag} / ${b.name}: expected ${expected}, mapped ${point.type}.`,
          );
        if (point.tag && point.tag !== i.tag)
          add(
            "warning",
            "Bindings",
            `${i.tag} / ${b.name}: mapped to equipment ${point.tag}.`,
          );
      }
    }
  }
  for (const pt of p.points)
    if (!used.has(pt.id))
      add("warning", "I/O", `${pt.name}: not mapped to a graphic binding.`);
  const tags = new Set();
  for (const i of p.instances) {
    if (tags.has(i.tag))
      add("error", "Graphics", `Duplicate equipment tag: ${i.tag}`);
    tags.add(i.tag);
  }
  for (const c of p.connections)
    if (
      !p.instances.find((i) => i.id === c.from) ||
      !p.instances.find((i) => i.id === c.to)
    )
      add("error", "Graphics", "A connection has a missing endpoint.");
  if (!p.sequenceApproved)
    add("error", "Sequence", "The structured sequence has not been approved.");
  for (const [s, v] of Object.entries(p.sequence))
    if (!v.trim())
      add("warning", "Sequence", `${s}: requirements not recorded.`);
  for (const q of p.openQuestions)
    if (!q.resolved) add("error", "Requirements", q.text);
  for (const r of p.rules) {
    if (!r.approved)
      add("error", "Program", `${r.label}: rule needs approval.`);
    if (
      !p.points.some((pt) => pt.id === r.input) ||
      !p.points.some((pt) => pt.id === r.output)
    )
      add(
        "error",
        "Program",
        `${r.label}: select valid input and output points.`,
      );
    const out = p.points.find((pt) => pt.id === r.output);
    if (out && !["AO", "DO", "Software", "Network"].includes(out.type))
      add(
        "error",
        "Program",
        `${r.label}: output ${out.name} has incompatible type ${out.type}.`,
      );
    if (!Number.isFinite(Number(r.delay)) || Number(r.delay) < 0)
      add(
        "error",
        "Program",
        `${r.label}: delay must be a nonnegative number.`,
      );
  }
  for (const l of p.loops) {
    if (!l.approved)
      add("error", "Program", `${l.label}: PID loop needs approval.`);
    if (
      !p.points.some((pt) => pt.id === l.pv) ||
      !p.points.some((pt) => pt.id === l.actuator)
    )
      add("error", "Program", `${l.label}: select PV and actuator.`);
    const act = p.points.find((pt) => pt.id === l.actuator);
    if (act && !["AO", "Software", "Network"].includes(act.type))
      add(
        "error",
        "Program",
        `${l.label}: a modulating loop needs an analog or software/network actuator.`,
      );
    if (
      ![l.setpoint, l.kp, l.ki, l.kd, l.min, l.max].every(
        (v) => v !== "" && Number.isFinite(Number(v)),
      ) ||
      Number(l.max) <= Number(l.min)
    )
      add(
        "error",
        "Program",
        `${l.label}: check setpoint, gains and output limits.`,
      );
  }
  if (!p.rules.length && !p.loops.length)
    add("error", "Program", "No control rules or PID loops have been defined.");
  add(
    "pending",
    "EBO",
    `Compatibility with EBO ${p.version} / ${p.controller} has not been tested. Native AUT generation is unavailable without a verified schema and import fixture.`,
  );
  add(
    "pending",
    "Commissioning",
    "EBO import/compilation, script animations, simulation, interlocks, fire reset, HOA and site commissioning remain pending.",
  );
  return {
    issues,
    errors: issues.filter((i) => i.severity === "error").length,
    warnings: issues.filter((i) => i.severity === "warning").length,
    checkedAt: new Date().toISOString(),
    structuralChecksOnly: true,
  };
}
export function generateTGML(p) {
  const first = p.symbols.find((s) =>
    p.instances.some((i) => i.symbolId === s.id),
  );
  const doc = new DOMParser().parseFromString("<Tgml/>", "application/xml"),
    root = doc.documentElement;
  if (first)
    for (const [k, v] of first.rootAttributes || []) root.setAttribute(k, v);
  root.setAttribute("Width", "1600");
  root.setAttribute("Height", "1000");
  const deps = new Set();
  for (const i of p.instances) {
    const s = p.symbols.find((s) => s.id === i.symbolId);
    if (!s) continue;
    for (const dep of s.rootDependencies || []) {
      if (!deps.has(dep)) {
        root.appendChild(
          doc.importNode(
            new DOMParser().parseFromString(dep, "application/xml")
              .documentElement,
            true,
          ),
        );
        deps.add(dep);
      }
    }
  }
  for (const c of p.connections) {
    const a = p.instances.find((i) => i.id === c.from),
      b = p.instances.find((i) => i.id === c.to);
    if (!a || !b) continue;
    const l = doc.createElement("Line");
    for (const [k, v] of Object.entries({
      X1: a.x + a.width / 2,
      Y1: a.y + a.height / 2,
      X2: b.x + b.width / 2,
      Y2: b.y + b.height / 2,
      Stroke: "#64748b",
      StrokeWidth: 3,
    }))
      l.setAttribute(k, String(v));
    root.appendChild(l);
  }
  for (const i of p.instances) {
    const s = p.symbols.find((s) => s.id === i.symbolId);
    if (!s) continue;
    const n = doc.importNode(
      new DOMParser().parseFromString(s.xml, "application/xml").documentElement,
      true,
    );
    n.setAttribute("Name", instanceName(i));
    n.setAttribute("Left", String(i.x));
    n.setAttribute("Top", String(i.y));
    n.setAttribute("Width", String(i.width));
    n.setAttribute("Height", String(i.height));
    if (i.rotation) {
      const rot = doc.createElement("Rotate");
      rot.setAttribute("Angle", String(i.rotation));
      rot.setAttribute("Center", `${i.width / 2},${i.height / 2}`);
      n.insertBefore(rot, n.firstChild);
    }
    root.appendChild(n);
  }
  return '<?xml version="1.0" encoding="utf-8"?>\n' + xml(doc);
}
export const instanceName = (i) =>
  `${i.tag.replace(/[^a-zA-Z0-9_-]/g, "_")}_${i.id.slice(0, 8)}`;
export function bindingSchedule(p) {
  return p.instances.flatMap((i) => {
    const s = p.symbols.find((s) => s.id === i.symbolId);
    return (s?.bindings || []).map((b) => {
      const pt = p.points.find((pt) => pt.id === i.mappings[b.name]);
      return {
        equipment: i.tag,
        component: instanceName(i),
        binding: b.name,
        point: pt?.name || "",
        type: pt?.type || "",
        objectPath: pt?.path || "",
        address: pt?.address || "",
        status: pt ? "User mapping; EBO binding import pending" : "Missing",
      };
    });
  });
}
const csv = (rows) =>
  rows
    .map((row) =>
      row
        .map((v) => '"' + String(v ?? "").replaceAll('"', '""') + '"')
        .join(","),
    )
    .join("\r\n");
export async function exportProject(p) {
  const zip = new JSZip(),
    report = validateProject(p),
    schedule = bindingSchedule(p);
  zip.file("graphic.tgml", generateTGML(p));
  zip.file("project.json", JSON.stringify(p, null, 2));
  zip.file("validation.json", JSON.stringify(report, null, 2));
  const keys = [
    "equipment",
    "component",
    "binding",
    "point",
    "type",
    "objectPath",
    "address",
    "status",
  ];
  zip.file(
    "binding-schedule.csv",
    csv([keys, ...schedule.map((r) => keys.map((k) => r[k]))]),
  );
  zip.file(
    "sequence.md",
    `# ${p.name}\nTarget: EBO ${p.version} / ${p.controller} (untested)\n\n` +
      Object.entries(p.sequence)
        .map(([s, v]) => `## ${s}\n${v || "Unspecified"}\n`)
        .join("\n"),
  );
  zip.file(
    "function-block-plan.json",
    JSON.stringify(
      {
        format: "engineering-plan/v1",
        nativeEBOImport: false,
        target: { version: p.version, controller: p.controller },
        status: report.errors
          ? "Unresolved requirements; draft only"
          : "Structurally reviewed; EBO validation pending",
        rules: p.rules,
        loops: p.loops,
        points: p.points,
      },
      null,
      2,
    ),
  );
  zip.file(
    "EBO-IMPORT-CHECKLIST.md",
    `# Engineering review package — not a compiled EBO program\n\n1. Back up the EBO project. Open a nonproduction EBO ${p.version} test server with a ${p.controller} target.\n2. Open graphic.tgml in Graphics Editor. Check every selected component, dependencies, resizing, animation and instance-local scripts. External images and cross-component references require manual review.\n3. Apply binding-schedule.csv to the corresponding component/binding paths. No object-path attribute has been invented in TGML. Confirm addresses against the physical I/O schedule.\n4. Implement and review function-block-plan.json in the EBO Function Block Editor. This is an engineering plan, NOT AUT code or a verified compiler. Supply a known-good target-version AUT export and official schema/workflow before adding a serializer.\n5. Compile in EBO, record errors/results and confirm controller metadata. XML parsing alone does not validate import or compile.\n6. Simulate off/start/normal/shutdown, analog PID outputs, faults, missing feedback, fire lockout/reset and HOA. Perform authorized site commissioning.\n\nRoot scripts/style/metadata/definitions are retained from selected sources. Global dependencies and collisions across reference files are not proven. Graphics use only selected component subtrees and explicit connecting lines. Static browser previews do not execute TGML scripts or reproduce the EBO runtime.\n\nCurrent structural errors: ${report.errors}; warnings: ${report.warnings}. No EBO validation has been performed.\n`,
  );
  return zip.generateAsync({ type: "nodebuffer" });
}
