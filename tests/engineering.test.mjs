import test from "node:test";
import assert from "node:assert/strict";
import JSZip from "jszip";
import {
  newProject,
  extractTGML,
  generateTGML,
  previewSVG,
  validateProject,
  exportProject,
  bindingSchedule,
  parseXML,
} from "../server/engineering.mjs";
const fixture = `<Tgml Width="900" Height="600"><Script Name="RootHelper"><![CDATA[function helper(){return 1;}]]></Script><Component Name="SupplyFan" Width="90" Height="80"><Ellipse Name="Rotor" Left="0" Top="0" Width="80" Height="80" Fill="#55aa88"/><Bind Name="Run" Attribute="Fill"/><Script><![CDATA[function change(evt){var value=evt.getValue();}]]></Script></Component><Component Name="Filter" Width="50" Height="70"><Rectangle Width="50" Height="70"/><Bind Name="Dirty"/></Component><Component Name="ReturnFan" Width="100" Height="100"><Rectangle Width="100" Height="100"/></Component></Tgml>`;
function withFan() {
  const p = newProject("AHU test");
  p.symbols = extractTGML(fixture, "doc");
  p.instances = [
    {
      id: "instance-one",
      symbolId: p.symbols[0].id,
      tag: "SF-01",
      x: 10,
      y: 20,
      width: 90,
      height: 80,
      rotation: 0,
      mappings: { Run: "pt-1" },
    },
  ];
  p.points = [
    {
      id: "pt-1",
      name: "ActualRunFeedback",
      type: "DI",
      tag: "SF-01",
      path: "/AHU/Run",
      address: "M1/DI2",
    },
  ];
  return p;
}
test("extracts actual geometry, scripts, bindings and root dependencies without generating unrelated equipment", () => {
  const p = withFan();
  assert.equal(p.symbols[0].category, "Fan");
  assert.equal(p.symbols[0].scripts, 1);
  const out = generateTGML(p);
  parseXML(out);
  assert.match(out, /<Ellipse/);
  assert.match(out, /function change/);
  assert.match(out, /function helper/);
  assert.doesNotMatch(out, /ReturnFan|Name="Filter"/);
});
test("repeated symbols retain separate component paths and per-instance binding mappings", () => {
  const p = withFan();
  p.instances.push({
    ...p.instances[0],
    id: "instance-two",
    tag: "SF-02",
    mappings: { Run: "pt-2" },
  });
  p.points.push({
    id: "pt-2",
    name: "SecondFeedback",
    type: "DI",
    tag: "SF-02",
    path: "/AHU2/Run",
  });
  const schedule = bindingSchedule(p);
  assert.equal(schedule[0].point, "ActualRunFeedback");
  assert.equal(schedule[1].point, "SecondFeedback");
  assert.notEqual(schedule[0].component, schedule[1].component);
  assert.match(generateTGML(p), /Name="SF-02_instance"/);
});
test("static previews omit scripts and unsafe external attribute values", () => {
  const symbols = extractTGML(
    '<Tgml><Component Name="Test"><Rectangle Width="100" Height="50" Fill="url(https://evil.test/a)"/><Script>unsafe()</Script><Image Source="https://evil.test/a"/></Component></Tgml>',
    "doc",
  );
  const svg = previewSVG(symbols[0]);
  assert.doesNotMatch(svg, /unsafe|evil|Script|Image/);
  assert.match(svg, /<rect/);
});
test("rejects malformed XML, entities and non-TGML files", () => {
  for (const text of [
    "<Tgml><Component></Tgml>",
    '<!DOCTYPE Tgml [<!ENTITY a SYSTEM "file:///etc/passwd">]><Tgml/>',
    "<html/>",
  ])
    assert.throws(() => extractTGML(text, "doc"));
});
test("validation detects duplicate names, missing mappings and analog actuator mismatch", () => {
  const p = withFan();
  p.points.push({ ...p.points[0], id: "duplicate" });
  p.instances[0].mappings = {};
  p.loops = [
    {
      label: "SAT loop",
      pv: "pt-1",
      actuator: "pt-1",
      approved: true,
      setpoint: "20",
      kp: "1",
      ki: "1",
      kd: "0",
      min: "0",
      max: "100",
    },
  ];
  const r = validateProject(p);
  assert(r.issues.some((i) => i.message.includes("Duplicate point")));
  assert(r.issues.some((i) => i.area === "Bindings"));
  assert(r.issues.some((i) => i.message.includes("modulating loop")));
  assert(r.issues.some((i) => i.severity === "pending"));
});
test("exports an honest review package with no experimental AUT and preserved target", async () => {
  const p = withFan();
  const z = await JSZip.loadAsync(await exportProject(p));
  assert(z.file("graphic.tgml"));
  assert(z.file("binding-schedule.csv"));
  assert(z.file("project.json"));
  assert.equal(Object.keys(z.files).length, 7);
  assert.equal(z.file("program.aut"), null);
  const graph = JSON.parse(
    await z.file("function-block-plan.json").async("string"),
  );
  assert.equal(graph.nativeEBOImport, false);
  assert.equal(graph.target.version, "6.0.4.90");
  const report = JSON.parse(await z.file("validation.json").async("string"));
  assert.equal(report.structuralChecksOnly, true);
  assert.match(
    await z.file("EBO-IMPORT-CHECKLIST.md").async("string"),
    /No EBO validation/,
  );
});
export { fixture };
