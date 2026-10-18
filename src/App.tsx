import { useEffect, useRef, useState } from "react";
import {
  ArrowDownToLine,
  ArrowRight,
  Blocks,
  Check,
  CheckCircle2,
  Copy,
  Fan,
  FileCode2,
  FolderOpen,
  History,
  LayoutTemplate,
  LoaderCircle,
  LogOut,
  MessageSquare,
  Plus,
  Save,
  Search,
  Send,
  Settings2,
  Sparkles,
  Trash2,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type { Instance, Project, Status, SymbolItem } from "./types";
import type {
  AIConfig,
  Asset,
  Message,
  Slot,
  Template,
} from "./graphics-types";

const categories = [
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
const uid = () => crypto.randomUUID();
async function api<T>(url: string, options: RequestInit = {}): Promise<T> {
  const r = await fetch("/api" + url, {
    ...options,
    headers:
      options.body instanceof FormData
        ? undefined
        : { "Content-Type": "application/json" },
  });
  const body = await r.json();
  if (!r.ok) throw Error(body.error || "The request could not be completed.");
  return body;
}
const json = (method: string, body?: unknown): RequestInit => ({
  method,
  body: body === undefined ? undefined : JSON.stringify(body),
});
const initialTemplate = (): Template => ({
  id: "",
  name: "AHU",
  slots: [],
  connections: [],
});
type UploadContext = {
  category?: string;
  name?: string;
  templateId?: string;
  slotId?: string;
};

export default function App() {
  const [status, setStatus] = useState<Status | null>(null);
  const [projects, setProjects] = useState<{ id: string; name: string }[]>([]);
  const [project, setProject] = useState<Project | null>(null);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [page, setPage] = useState("graphics");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [dirty, setDirty] = useState(false);
  const [modal, setModal] = useState("");
  const [projectName, setProjectName] = useState("My first graphic");
  const [selected, setSelected] = useState("");
  const [chatOpen, setChatOpen] = useState(window.innerWidth > 1000);
  const [messages, setMessages] = useState<Message[]>([]);
  const [ai, setAI] = useState<AIConfig>({
    configured: false,
    model: "gpt-4.1-mini",
    canConfigure: false,
  });
  const [uploadContext, setUploadContext] = useState<UploadContext>({});
  const [template, setTemplate] = useState<Template>(initialTemplate);
  const [templateDirty, setTemplateDirty] = useState(false);
  const [revisions, setRevisions] = useState<
    { id: number; label: string; created_at: string }[]
  >([]);
  const ref = useRef(project);
  ref.current = project;
  const activeProject = useRef("");
  activeProject.current = project?.id || "";
  const notice = (s: string) => {
    setToast(s);
    setTimeout(() => setToast(""), 4500);
  };
  const run = async (label: string, f: () => Promise<unknown>) => {
    setBusy(label);
    setError("");
    try {
      return await f();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  };
  const refresh = (p: Project) => {
    setProject(p);
    setDirty(false);
  };
  const save = async () => {
    const snapshot = ref.current;
    if (!snapshot) return;
    const p = await api<Project>(
      "/projects/" + snapshot.id,
      json("PUT", snapshot),
    );
    if (ref.current === snapshot) refresh(p);
    setProjects((ps) =>
      ps.map((x) => (x.id === p.id ? { id: p.id, name: p.name } : x)),
    );
    return p;
  };
  const edit = (f: (p: Project) => void) => {
    setProject((p) => {
      if (!p) return p;
      const d = structuredClone(p);
      f(d);
      return d;
    });
    setDirty(true);
  };
  useEffect(() => {
    api<Status>("/status")
      .then(setStatus)
      .catch((e) => setError(e.message));
  }, []);
  useEffect(() => {
    if (status?.authenticated)
      run("Opening your studio", async () => {
        const [ps, library, ts, config] = await Promise.all([
          api<{ id: string; name: string }[]>("/projects"),
          api<Asset[]>("/graphics/library"),
          api<Template[]>("/graphics/templates"),
          api<AIConfig>("/graphics/ai"),
        ]);
        setProjects(ps);
        setAssets(library);
        setTemplates(ts);
        setAI(config);
        if (ps.length) refresh(await api<Project>("/projects/" + ps[0].id));
      });
  }, [status?.authenticated]);
  useEffect(() => {
    const id = project?.id;
    setMessages([]);
    setSelected("");
    if (id)
      api<Message[]>(`/projects/${id}/graphics/chat`)
        .then((ms) => {
          if (activeProject.current === id) setMessages(ms);
        })
        .catch((e) => setError(e.message));
  }, [project?.id]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty || templateDirty) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, templateDirty]);
  const openUpload = (context: UploadContext = {}) => {
    setUploadContext(context);
    setModal("symbol");
  };
  const attach = (asset: Asset) =>
    run("Adding symbol", async () => {
      if (!project) {
        setError("Create or open a graphic first.");
        return;
      }
      if (dirty) await save();
      const p = await api<Project>(
        `/projects/${project.id}/graphics/add`,
        json("POST", { assetId: asset.id }),
      );
      refresh(p);
      setSelected(p.instances.at(-1)!.id);
      setPage("graphics");
      notice("Symbol added to your graphic");
    });
  const saveTemplate = async () => {
    const t = await api<Template>(
      "/graphics/templates" + (template.id ? "/" + template.id : ""),
      json(template.id ? "PUT" : "POST", template),
    );
    setTemplate(t);
    setTemplateDirty(false);
    setTemplates(await api<Template[]>("/graphics/templates"));
    notice("Template saved");
    return t;
  };
  const send = async (message: string) => {
    if (
      templateDirty &&
      /\b(generate|build|create|draw|make)\b/i.test(message)
    ) {
      setError(
        "Save your template changes before asking the chatbot to generate it.",
      );
      return;
    }
    if (!project) {
      setError(
        "Create a graphic first so the chatbot has a canvas to work with.",
      );
      return;
    }
    await run("Preparing your graphic", async () => {
      if (dirty) await save();
      const r = await api<{
        messages: Message[];
        project: Project;
        generated: boolean;
      }>(`/projects/${project.id}/graphics/chat`, json("POST", { message }));
      setMessages(r.messages);
      refresh(r.project);
      setChatOpen(true);
      if (r.generated) {
        setPage("graphics");
        setSelected("");
        notice("Graphic generated from your template");
      }
    });
  };
  const exportTGML = () =>
    run("Preparing TGML", async () => {
      if (!project) return;
      if (dirty) await save();
      const r = await fetch(`/api/projects/${project.id}/graphics/export`);
      if (!r.ok) throw Error((await r.json()).error);
      const url = URL.createObjectURL(await r.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = "graphic.tgml";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    });
  const snapshotTemplate = () => {
    if (!project?.instances.length) return;
    if (templateDirty) {
      setError(
        "Save your current template before creating one from this graphic.",
      );
      return;
    }
    const slots: Slot[] = project.instances.map((i) => ({
      id: i.id,
      label: i.tag,
      category: project.symbols.find((s) => s.id === i.symbolId)!.category,
      assetId: assets.some((a) => a.id === i.symbolId) ? i.symbolId : null,
      x: i.x,
      y: i.y,
      width: i.width,
      height: i.height,
      rotation: i.rotation,
    }));
    setTemplate({
      id: "",
      name: project.name,
      slots,
      connections: project.connections.map((c) => ({ from: c.from, to: c.to })),
    });
    setTemplateDirty(true);
    setPage("templates");
  };
  const saveSymbol = (file: File, name: string, cat: string, index: number) =>
    run("Saving your symbol", async () => {
      const form = new FormData();
      form.set("file", file);
      form.set("name", name);
      form.set("category", cat);
      form.set("componentIndex", String(index));
      const a = await api<Asset>("/graphics/library", {
        method: "POST",
        body: form,
      });
      setAssets((xs) => [a, ...xs]);
      setModal("");
      notice("TGML symbol saved to your library");
      if (uploadContext.slotId) {
        const t = uploadContext.templateId
          ? templates.find((t) => t.id === uploadContext.templateId)
          : template;
        if (t) {
          const next = structuredClone(t);
          const s = next.slots.find((s) => s.id === uploadContext.slotId);
          if (s) {
            s.assetId = a.id;
            if (uploadContext.templateId) {
              const saved = await api<Template>(
                "/graphics/templates/" + next.id,
                json("PUT", next),
              );
              setTemplates((ts) =>
                ts.map((t) => (t.id === saved.id ? saved : t)),
              );
              if (template.id === saved.id && !templateDirty)
                setTemplate(saved);
            } else {
              setTemplate(next);
              setTemplateDirty(true);
            }
          }
        }
      }
    });
  if (!status)
    return (
      <div className="loading">
        <LoaderCircle className="spin" /> Opening your graphics studio…
        {error && <p role="alert">{error}</p>}
      </div>
    );
  if (!status.authenticated)
    return (
      <Auth
        status={status}
        onAuth={() => api<Status>("/status").then(setStatus)}
      />
    );
  const headings = {
    graphics: {
      title: project?.name || "Graphics workspace",
      subtitle:
        "Build with your own TGML symbols. Arrange, connect, and export your graphic.",
    },
    library: {
      title: "My symbol library",
      subtitle:
        "Add each component manually. Your symbols are available in every graphic.",
    },
    templates: {
      title: "Graphic templates",
      subtitle:
        "Define your equipment once, then ask the chatbot to generate it again.",
    },
  };
  const heading = headings[page as keyof typeof headings];
  return (
    <div className={"studio " + (chatOpen ? "with-chat" : "")}>
      <aside className="sidebar" inert={!!busy}>
        <a className="brand" href="/">
          <span className="brand-mark">E</span>
          <span>
            EBO STUDIO<small>TGML graphics workspace</small>
          </span>
        </a>
        <div className="sidebar-caption">PROJECT WORKSPACE</div>
        <label className="project-picker">
          <FolderOpen size={17} />
          <select
            aria-label="Current graphic"
            value={project?.id || ""}
            disabled={!!busy}
            onChange={(e) =>
              run("Opening graphic", async () => {
                if (dirty) await save();
                refresh(await api<Project>("/projects/" + e.target.value));
              })
            }
          >
            <option value="" disabled>
              Select a graphic
            </option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <button className="new-graphic" onClick={() => setModal("project")}>
          <Plus size={16} /> New graphic
        </button>
        <nav>
          {[
            { id: "graphics", label: "Graphic canvas", icon: Blocks },
            { id: "library", label: "My symbol library", icon: FileCode2 },
            { id: "templates", label: "Templates", icon: LayoutTemplate },
          ].map((n) => (
            <button
              key={n.id}
              className={page === n.id ? "active" : ""}
              onClick={() => setPage(n.id)}
            >
              <n.icon size={18} />
              {n.label}
              {n.id === "library" && (
                <span className="nav-count">{assets.length}</span>
              )}
            </button>
          ))}
        </nav>
        <div className="library-progress">
          <span className="sidebar-caption">YOUR TGML STANDARD</span>
          <h3>
            One component.
            <br />A growing library.
          </h3>
          <p>
            Add your fan, filter and damper symbols. Reuse your library in every
            graphic.
          </p>
          <button onClick={() => openUpload()}>
            <Plus size={16} /> Add a symbol
          </button>
        </div>
        <div className="sidebar-bottom">
          <span className="local-dot" />{" "}
          {status.localPC ? "LOCAL PC WORKSPACE" : "PRIVATE WORKSPACE"}
          <button
            aria-label="Sign out"
            disabled={!!busy}
            onClick={() =>
              run("Signing out", async () => {
                if (dirty) await save();
                await api("/auth/logout", json("POST", {}));
                location.reload();
              })
            }
          >
            <LogOut size={17} />
          </button>
        </div>
      </aside>
      <main className="main" inert={!!busy}>
        <header className="hero">
          <span className="eyebrow">
            EBO STUDIO /{" "}
            {page === "library"
              ? "SYMBOL LIBRARY"
              : page === "templates"
                ? "TEMPLATES"
                : "GRAPHICS"}
          </span>
          <h1>{heading.title}</h1>
          <p>{heading.subtitle}</p>
          <div className="hero-toolbar">
            <span className="save-badge">
              <span />
              {dirty
                ? "Unsaved changes"
                : project
                  ? "Saved on this PC"
                  : "Local workspace"}
            </span>
            <button className="button" onClick={() => setChatOpen(!chatOpen)}>
              <MessageSquare size={17} /> Graphics chat
            </button>
            {page === "graphics" ? (
              <>
                <button
                  className="button"
                  disabled={!project || !!busy}
                  onClick={() =>
                    run("Saving graphic", async () => {
                      await save();
                      notice("Graphic saved");
                    })
                  }
                >
                  <Save size={17} /> Save graphic
                </button>
                <button
                  className="button"
                  disabled={!project?.instances.length || !!busy}
                  onClick={exportTGML}
                >
                  <ArrowDownToLine size={17} /> Export TGML
                </button>
              </>
            ) : page === "library" ? (
              <button className="button" onClick={() => openUpload()}>
                <Plus size={17} /> Add TGML symbol
              </button>
            ) : (
              <button
                className="button"
                onClick={() => {
                  if (templateDirty) {
                    setError("Save your current template first.");
                    return;
                  }
                  setTemplate(initialTemplate());
                }}
              >
                <Plus size={17} /> New template
              </button>
            )}
          </div>
        </header>
        {error && (
          <div className="error-banner" role="alert">
            {error}
            <button aria-label="Dismiss error" onClick={() => setError("")}>
              <X size={18} />
            </button>
          </div>
        )}
        <div className="stats-grid">
          <Stat
            label="LIBRARY SYMBOLS"
            value={assets.length}
            text="Your manually added TGML components"
            color="blue"
          />
          <Stat
            label="ON THE CANVAS"
            value={project?.instances.length || 0}
            text="Components in this graphic"
            color="green"
          />
          <Stat
            label="SAVED TEMPLATES"
            value={templates.length}
            text="Your reusable equipment layouts"
            color="orange"
          />
          <Stat
            label="SYMBOLS NEEDED"
            value={templates.reduce(
              (n, t) =>
                n +
                t.slots.filter(
                  (s) =>
                    !assets.some(
                      (a) => a.id === s.assetId && a.category === s.category,
                    ),
                ).length,
              0,
            )}
            text="Template items awaiting your TGML"
            color="purple"
          />
        </div>
        <div className="workspace-notice">
          <CheckCircle2 size={19} />
          <span>
            Graphics only. Build your library with real TGML symbols; the
            chatbot uses the templates you define.
          </span>
        </div>
        {page === "graphics" &&
          (!project ? (
            <section className="welcome panel">
              <div className="welcome-icon">
                <Blocks size={42} />
              </div>
              <h2>Start with your first graphic.</h2>
              <p>
                Add a fan symbol, then build the full library at your own pace.
                <br />
                Your AHU and other equipment layouts become reusable templates.
              </p>
              <button
                className="button primary"
                onClick={() => setModal("project")}
              >
                <Plus size={18} /> Create first graphic
              </button>
              <div className="welcome-steps">
                <span>
                  <b>01</b> Add TGML symbols
                </span>
                <ArrowRight size={18} />
                <span>
                  <b>02</b> Define a template
                </span>
                <ArrowRight size={18} />
                <span>
                  <b>03</b> Generate & export
                </span>
              </div>
            </section>
          ) : (
            <>
              <section className="canvas-panel panel">
                <div className="section-heading">
                  <div>
                    <h2>Graphic canvas</h2>
                    <p>
                      Place your equipment, adjust the layout, and connect the
                      components.
                    </p>
                  </div>
                  <div className="tool-group">
                    <button
                      className="button small"
                      onClick={() => setPage("library")}
                    >
                      <Plus size={16} /> Add from library
                    </button>
                    <button
                      className="icon-button"
                      aria-label="Graphic history"
                      disabled={!!busy}
                      onClick={() =>
                        run("Loading history", async () => {
                          if (dirty) await save();
                          setRevisions(
                            await api(`/projects/${project.id}/revisions`),
                          );
                          setModal("history");
                        })
                      }
                    >
                      <History size={20} />
                    </button>
                  </div>
                </div>
                <div className="canvas-tools">
                  <button className="button small" onClick={() => openUpload()}>
                    <Upload size={15} /> New TGML symbol
                  </button>
                  <button
                    className="button small"
                    disabled={!project.instances.length}
                    onClick={snapshotTemplate}
                  >
                    <LayoutTemplate size={16} /> Save canvas as template
                  </button>
                </div>
                <Canvas
                  project={project}
                  selected={selected}
                  setSelected={setSelected}
                  edit={edit}
                  openLibrary={() => setPage("library")}
                />
                <div className="canvas-footer">
                  <span>
                    <span className="status-dot" />
                    {project.instances.length} components ·{" "}
                    {project.connections.length} connections
                  </span>
                  <span>
                    {dirty ? "Unsaved changes" : "Saved on this PC"} · 1600 ×
                    1000
                  </span>
                </div>
              </section>
              {selected && (
                <Inspector
                  project={project}
                  selected={selected}
                  edit={edit}
                  close={() => setSelected("")}
                />
              )}
              <div className="design-note">
                <FileCode2 size={19} />
                <p>
                  Static preview. Original component XML, scripts and bindings
                  are retained in TGML export. Check animation and dependencies
                  in EBO Graphics Editor.
                </p>
              </div>
            </>
          ))}
        {page === "library" && (
          <Library
            assets={assets}
            add={attach}
            upload={openUpload}
            remove={(a) => {
              setUploadContext({ name: a.id });
              setModal("delete-symbol");
            }}
            busy={!!busy}
          />
        )}
        {page === "templates" && (
          <TemplateEditor
            assets={assets}
            templates={templates}
            template={template}
            dirty={templateDirty}
            setTemplate={(t) => {
              setTemplate(t);
              setTemplateDirty(true);
            }}
            select={(t) => {
              if (templateDirty) {
                setError(
                  "Save your current template before opening another one.",
                );
                return;
              }
              setTemplate(t);
            }}
            save={() => run("Saving template", saveTemplate)}
            generate={async () => {
              if (templateDirty) {
                setError("Save the template before generating it.");
                return;
              }
              await send("Generate " + template.name);
            }}
            upload={openUpload}
            remove={() => setModal("delete-template")}
            busy={!!busy}
            hasProject={!!project}
          />
        )}
      </main>
      {chatOpen && (
        <Chat
          assets={assets}
          messages={messages}
          busy={!!busy}
          enabled={!!project}
          ai={ai}
          templates={templates}
          send={send}
          settings={() => setModal("ai")}
          close={() => setChatOpen(false)}
          openTemplates={() => setPage("templates")}
          upload={openUpload}
        />
      )}
      {busy && (
        <div className="busy-indicator" role="status">
          <LoaderCircle size={17} className="spin" />
          {busy}
        </div>
      )}
      {toast && (
        <div className="toast" role="status">
          <CheckCircle2 size={18} />
          {toast}
        </div>
      )}
      {modal && (
        <div className="modal-backdrop" onClick={() => !busy && setModal("")}>
          <div
            className={"modal " + (modal === "symbol" ? "symbol-modal" : "")}
            role="dialog"
            aria-modal="true"
            aria-label={
              modal === "symbol"
                ? "Add TGML symbol"
                : modal === "ai"
                  ? "Chat settings"
                  : "Graphics dialog"
            }
            onClick={(e) => e.stopPropagation()}
          >
            <button
              className="modal-close icon-button"
              aria-label="Close dialog"
              disabled={!!busy}
              onClick={() => setModal("")}
            >
              <X size={21} />
            </button>
            {modal === "project" && (
              <>
                <span className="eyebrow">YOUR NEXT GRAPHIC</span>
                <h2>Create a graphic</h2>
                <p>Your symbol library is shared across all your graphics.</p>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    run("Creating graphic", async () => {
                      if (dirty) await save();
                      refresh(
                        await api<Project>(
                          "/projects",
                          json("POST", { name: projectName }),
                        ),
                      );
                      setProjects(await api("/projects"));
                      setPage("graphics");
                      setModal("");
                    });
                  }}
                >
                  <label>
                    Graphic name
                    <input
                      value={projectName}
                      onChange={(e) => setProjectName(e.target.value)}
                      required
                      maxLength={120}
                      autoFocus
                    />
                  </label>
                  <button className="button primary" disabled={!!busy}>
                    Create graphic <ArrowRight size={17} />
                  </button>
                </form>
              </>
            )}
            {modal === "symbol" && (
              <SymbolForm
                context={uploadContext}
                busy={!!busy}
                submit={saveSymbol}
              />
            )}
            {modal === "ai" && (
              <AISettings
                config={ai}
                busy={!!busy}
                save={(key, model) =>
                  run("Saving AI settings", async () => {
                    setAI(
                      await api(
                        "/graphics/ai",
                        json("POST", { apiKey: key, model }),
                      ),
                    );
                    setModal("");
                    notice(
                      "AI key saved. The next chat request will verify it.",
                    );
                  })
                }
                remove={() =>
                  run("Removing saved key", async () => {
                    setAI(await api("/graphics/ai", json("DELETE", {})));
                    notice(
                      "Saved key removed; an environment key may still apply.",
                    );
                  })
                }
              />
            )}
            {modal === "history" && (
              <>
                <h2>Graphic history</h2>
                <p>
                  Restore an earlier canvas. Your library and templates stay
                  available.
                </p>
                <div className="revision-list">
                  {revisions.map((r) => (
                    <div key={r.id}>
                      <span>
                        <strong>{r.label}</strong>
                        <small>{new Date(r.created_at).toLocaleString()}</small>
                      </span>
                      <button
                        className="button small"
                        disabled={!!busy}
                        onClick={() =>
                          run("Restoring graphic", async () => {
                            refresh(
                              await api(
                                `/projects/${project!.id}/revisions/${r.id}/restore`,
                                json("POST", {}),
                              ),
                            );
                            setModal("");
                            notice("Graphic restored");
                          })
                        }
                      >
                        Restore
                      </button>
                    </div>
                  ))}
                </div>
              </>
            )}
            {modal === "delete-symbol" && (
              <>
                <h2>Remove this library symbol?</h2>
                <p>
                  Existing canvas copies are kept. Templates using this symbol
                  will need a replacement.
                </p>
                <button
                  className="button danger"
                  disabled={!!busy}
                  onClick={() =>
                    run("Removing symbol", async () => {
                      await api(
                        "/graphics/library/" + uploadContext.name,
                        json("DELETE", {}),
                      );
                      setAssets((as) =>
                        as.filter((a) => a.id !== uploadContext.name),
                      );
                      setModal("");
                    })
                  }
                >
                  Remove symbol
                </button>
              </>
            )}
            {modal === "delete-template" && (
              <>
                <h2>Delete {template.name}?</h2>
                <p>Your existing graphic and library symbols are kept.</p>
                <button
                  className="button danger"
                  disabled={!!busy}
                  onClick={() =>
                    run("Deleting template", async () => {
                      await api(
                        "/graphics/templates/" + template.id,
                        json("DELETE", {}),
                      );
                      setTemplates((ts) =>
                        ts.filter((t) => t.id !== template.id),
                      );
                      setTemplate(initialTemplate());
                      setTemplateDirty(false);
                      setModal("");
                    })
                  }
                >
                  Delete template
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
function Stat({
  label,
  value,
  text,
  color,
}: {
  label: string;
  value: number;
  text: string;
  color: string;
}) {
  return (
    <article className={"stat-card " + color}>
      <h3>{label}</h3>
      <strong>{value}</strong>
      <p>{text}</p>
    </article>
  );
}
function Auth({ status, onAuth }: { status: Status; onAuth: () => void }) {
  const [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [code, setCode] = useState(""),
    [register, setRegister] = useState(status.registrationOpen),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <div className="auth">
      <div className="auth-story">
        <span className="auth-logo">
          <span>E</span> EBO STUDIO
        </span>
        <span className="eyebrow">YOUR GRAPHICS, BUILT YOUR WAY</span>
        <h1>
          Start with a symbol.
          <br />
          Build your standard.
        </h1>
        <p>
          A focused workspace for your TGML library and reusable equipment
          graphics.
        </p>
        <div className="auth-diagram">
          <div>
            <Fan size={48} />
            <small>Your TGML symbol</small>
          </div>
          <ArrowRight />
          <div>
            <LayoutTemplate size={48} />
            <small>Your AHU template</small>
          </div>
        </div>
      </div>
      <form
        className="auth-form"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError("");
          try {
            await api(
              register ? "/auth/register" : "/auth/login",
              json("POST", { email, password, setupCode: code }),
            );
            onAuth();
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <span className="eyebrow">PRIVATE GRAPHICS WORKSPACE</span>
        <h2>{register ? "Make it yours" : "Welcome back"}</h2>
        <p>
          {register
            ? "Create your account. Your symbols and graphics are saved on this PC."
            : "Sign in to your graphics and symbol library."}
        </p>
        {error && (
          <div className="form-error" role="alert">
            {error}
          </div>
        )}
        <label>
          Email address
          <input
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </label>
        <label>
          Password
          <input
            type="password"
            minLength={12}
            autoComplete={register ? "new-password" : "current-password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </label>
        {register && <small>Use at least 12 characters.</small>}
        {register && status.bootstrapRequired && (
          <label>
            Workspace setup code
            <input
              type="password"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              required
            />
          </label>
        )}
        <button className="button primary" disabled={busy}>
          {busy ? <LoaderCircle className="spin" size={16} /> : null}
          {register ? "Create private account" : "Sign in"}
          <ArrowRight size={18} />
        </button>
        {status.registrationOpen && (
          <button
            type="button"
            className="text-button"
            onClick={() => setRegister(!register)}
          >
            {register
              ? "Already have an account? Sign in"
              : "Create an account"}
          </button>
        )}
      </form>
    </div>
  );
}
function SymbolForm({
  context,
  busy,
  submit,
}: {
  context: UploadContext;
  busy: boolean;
  submit: (file: File, name: string, category: string, index: number) => void;
}) {
  const [name, setName] = useState(context.name || ""),
    [cat, setCat] = useState(context.category || "Fan"),
    [file, setFile] = useState<File | null>(null),
    [items, setItems] = useState<SymbolItem[]>([]),
    [index, setIndex] = useState(""),
    [error, setError] = useState(""),
    [checking, setChecking] = useState(false);
  const version = useRef(0);
  const inspect = async (f: File) => {
    const request = ++version.current;
    setFile(f);
    setItems([]);
    setIndex("");
    setError("");
    setChecking(true);
    try {
      const form = new FormData();
      form.set("file", f);
      const symbols = await api<SymbolItem[]>("/graphics/inspect", {
        method: "POST",
        body: form,
      });
      if (version.current !== request) return;
      setItems(symbols);
      if (symbols.length === 1) setIndex("0");
    } catch (e) {
      if (version.current === request) setError((e as Error).message);
    } finally {
      if (version.current === request) setChecking(false);
    }
  };
  return (
    <>
      <span className="eyebrow">GROW YOUR OWN LIBRARY</span>
      <h2>Add a TGML symbol</h2>
      <p>
        You provide the symbol. Choose its name, category and component
        manually.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (file && index !== "") submit(file, name, cat, Number(index));
        }}
      >
        <div className="form-grid">
          <label>
            Symbol name
            <input
              placeholder="e.g. Supply fan — my standard"
              value={name}
              maxLength={100}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </label>
          <label>
            Category
            <select
              value={cat}
              disabled={!!context.slotId}
              onChange={(e) => setCat(e.target.value)}
            >
              {categories.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
        </div>
        <label className="file-upload">
          <Upload size={28} />
          <strong>{file ? file.name : "Choose your TGML file"}</strong>
          <span>Component XML, bindings and scripts are retained.</span>
          <input
            aria-label="TGML symbol file"
            type="file"
            accept=".tgml"
            disabled={checking || busy}
            onChange={(e) => {
              if (e.target.files?.[0]) inspect(e.target.files[0]);
            }}
          />
        </label>
        {checking && (
          <p>
            <LoaderCircle className="spin" size={16} /> Reading TGML components…
          </p>
        )}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        {items.length > 0 && (
          <>
            <label>
              Component inside this file
              <select
                value={index}
                required
                onChange={(e) => setIndex(e.target.value)}
              >
                <option value="" disabled>
                  Choose the component to save
                </option>
                {items.map((s, n) => (
                  <option key={s.id} value={n}>
                    {s.name} · {s.bindings.length} bindings · {s.nested} nested
                    components
                  </option>
                ))}
              </select>
            </label>
            <div className="inline-note">
              <CheckCircle2 size={17} />
              {items.length} component{items.length !== 1 ? "s" : ""} found. The
              selected component includes its nested content.
            </div>
          </>
        )}
        <button
          className="button primary"
          disabled={busy || checking || !file || index === ""}
        >
          <Plus size={17} /> Save symbol to library
        </button>
      </form>
    </>
  );
}
function Library({
  assets,
  add,
  upload,
  remove,
  busy,
}: {
  assets: Asset[];
  add: (a: Asset) => void;
  upload: (c?: UploadContext) => void;
  remove: (a: Asset) => void;
  busy: boolean;
}) {
  const [cat, setCat] = useState("All"),
    [query, setQuery] = useState("");
  const visible = assets.filter(
    (a) =>
      (cat === "All" || a.category === cat) &&
      a.name.toLowerCase().includes(query.toLowerCase()),
  );
  return (
    <section className="library-panel panel">
      <div className="section-heading">
        <div>
          <h2>Symbol register</h2>
          <p>Your TGML components, grouped by the category you choose.</p>
        </div>
        <span className="count-badge">{assets.length} symbols</span>
      </div>
      <div className="library-filter">
        <label className="search-field">
          <Search size={19} />
          <input
            aria-label="Search library"
            placeholder="Search symbol name…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <select
          aria-label="Filter category"
          value={cat}
          onChange={(e) => setCat(e.target.value)}
        >
          {["All", ...categories].map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </div>
      <div className="library-body">
        {!assets.length && (
          <div className="library-intro">
            <h2>Let's add your first component.</h2>
            <p>
              Start with a fan, or choose any category below. Upload the TGML
              symbol you want to use.
            </p>
            <div className="category-starts">
              {categories.map((c) => (
                <button key={c} onClick={() => upload({ category: c })}>
                  <FileCode2 size={25} />
                  <strong>{c}</strong>
                  <span>
                    Add TGML <Plus size={14} />
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="symbol-grid">
          {visible.map((a) => (
            <article className="symbol-card" key={a.id}>
              <div className="symbol-card-top">
                <span className="category-badge">{a.category}</span>
                <button
                  className="icon-button"
                  aria-label={`Remove ${a.name}`}
                  disabled={busy}
                  onClick={() => remove(a)}
                >
                  <Trash2 size={16} />
                </button>
              </div>
              <div className="symbol-art">
                <img
                  src={`/api/graphics/library/${a.id}/preview`}
                  alt={`Preview of ${a.name}`}
                />
              </div>
              <h3>{a.name}</h3>
              <p title={a.sourceName}>{a.sourceName}</p>
              <div className="symbol-card-bottom">
                <span>
                  {a.bindings.length} bindings · {a.scripts} scripts
                </span>
                <button
                  className="button small"
                  disabled={busy}
                  aria-label={`Add ${a.name} to graphic`}
                  onClick={() => add(a)}
                >
                  <Plus size={16} /> Add to canvas
                </button>
              </div>
            </article>
          ))}
        </div>
        {assets.length > 0 && !visible.length && (
          <div className="empty-small">
            No symbols match.{" "}
            <button
              className="text-button"
              onClick={() =>
                upload({ category: cat === "All" ? undefined : cat })
              }
            >
              Add a TGML symbol
            </button>
          </div>
        )}
      </div>
    </section>
  );
}

type Edit = (f: (p: Project) => void) => void;
function Canvas({
  project: p,
  selected,
  setSelected,
  edit,
  openLibrary,
}: {
  project: Project;
  selected: string;
  setSelected: (s: string) => void;
  edit: Edit;
  openLibrary: () => void;
}) {
  const [zoom, setZoom] = useState(100);
  const svg = useRef<SVGSVGElement>(null),
    drag = useRef<{ id: string; dx: number; dy: number } | null>(null);
  const point = (e: React.PointerEvent) => {
    const matrix = svg.current?.getScreenCTM();
    return matrix
      ? new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse())
      : new DOMPoint();
  };
  return (
    <section className="canvas-frame">
      <div className="canvas-scroll">
        <svg
          className="graphic-canvas"
          ref={svg}
          viewBox="0 0 1600 1000"
          style={{ width: zoom + "%", minWidth: "100%" }}
          aria-label="Graphic canvas"
          onPointerDown={() => setSelected("")}
          onPointerMove={(e) => {
            if (!drag.current) return;
            const pt = point(e),
              d = drag.current;
            edit((p) => {
              const i = p.instances.find((i) => i.id === d.id);
              if (i) {
                i.x = Math.max(
                  0,
                  Math.min(1600 - i.width, Math.round((pt.x - d.dx) / 5) * 5),
                );
                i.y = Math.max(
                  0,
                  Math.min(1000 - i.height, Math.round((pt.y - d.dy) / 5) * 5),
                );
              }
            });
          }}
          onPointerUp={() => {
            drag.current = null;
          }}
          onPointerCancel={() => {
            drag.current = null;
          }}
        >
          <defs>
            <pattern
              id="canvas-grid"
              width="25"
              height="25"
              patternUnits="userSpaceOnUse"
            >
              <circle cx="1" cy="1" r="1.2" fill="#dce2ef" />
            </pattern>
          </defs>
          <rect width="1600" height="1000" fill="url(#canvas-grid)" />
          {p.connections.map((c) => {
            const a = p.instances.find((i) => i.id === c.from),
              b = p.instances.find((i) => i.id === c.to);
            return a && b ? (
              <line
                key={c.id}
                x1={a.x + a.width / 2}
                y1={a.y + a.height / 2}
                x2={b.x + b.width / 2}
                y2={b.y + b.height / 2}
                stroke="#7e90b4"
                strokeWidth="4"
              />
            ) : null;
          })}
          {p.instances.map((i) => (
            <g
              key={i.id}
              className="canvas-instance"
              transform={`translate(${i.x} ${i.y})`}
              onPointerDown={(e) => {
                e.stopPropagation();
                setSelected(i.id);
                const pt = point(e);
                drag.current = { id: i.id, dx: pt.x - i.x, dy: pt.y - i.y };
                svg.current?.setPointerCapture(e.pointerId);
              }}
            >
              <rect
                x="-8"
                y="-8"
                width={i.width + 16}
                height={i.height + 16}
                rx="5"
                stroke={i.id === selected ? "#5066ad" : "transparent"}
                strokeWidth="2"
                strokeDasharray="5 3"
                fill="transparent"
              />
              <image
                href={`/api/projects/${p.id}/symbols/${i.symbolId}/preview`}
                width={i.width}
                height={i.height}
                transform={`rotate(${i.rotation} ${i.width / 2} ${i.height / 2})`}
              />
              <text
                x={i.width / 2}
                y={i.height + 29}
                textAnchor="middle"
                fontSize="21"
                fill="#344a71"
              >
                {i.tag}
              </text>
            </g>
          ))}
        </svg>
        {!p.instances.length && (
          <div className="canvas-empty">
            <span className="canvas-empty-symbol">
              <Blocks size={42} />
              <span>+</span>
            </span>
            <h2>Your canvas is ready.</h2>
            <p>
              Add a component from your library, or ask the chatbot
              <br />
              to generate a template you've already defined.
            </p>
            <button className="button primary" onClick={openLibrary}>
              <Plus size={18} /> Open my library
            </button>
          </div>
        )}
      </div>
      <div className="zoom-tools">
        <button
          aria-label="Zoom out"
          disabled={zoom <= 100}
          onClick={() => setZoom(Math.max(100, zoom - 25))}
        >
          <ZoomOut size={17} />
        </button>
        <span>{zoom === 100 ? "Fit" : zoom + "%"}</span>
        <button
          aria-label="Zoom in"
          disabled={zoom >= 250}
          onClick={() => setZoom(Math.min(250, zoom + 25))}
        >
          <ZoomIn size={17} />
        </button>
      </div>
    </section>
  );
}
function Inspector({
  project: p,
  selected,
  edit,
  close,
}: {
  project: Project;
  selected: string;
  edit: Edit;
  close: () => void;
}) {
  const i = p.instances.find((i) => i.id === selected),
    [from, setFrom] = useState(""),
    [to, setTo] = useState("");
  if (!i) return null;
  const update = (key: keyof Instance, value: string | number) =>
    edit((p) =>
      Object.assign(
        p.instances.find((i) => i.id === selected)!,
        { [key]: value },
      ),
    );
  return (
    <section className="inspector panel">
      <div className="inspector-title">
        <Settings2 size={19} />
        <h3>Selected component</h3>
        <span>{p.symbols.find((s) => s.id === i.symbolId)?.name}</span>
        <button
          className="icon-button"
          aria-label="Close component properties"
          onClick={close}
        >
          <X size={18} />
        </button>
      </div>
      <div className="inspector-fields">
        <label>
          Equipment label
          <input
            value={i.tag}
            maxLength={100}
            onChange={(e) => update("tag", e.target.value)}
          />
        </label>
        {(["x", "y", "width", "height", "rotation"] as const).map((k) => (
          <label key={k}>
            {k === "x"
              ? "X position"
              : k === "y"
                ? "Y position"
                : k[0].toUpperCase() + k.slice(1)}
            <input
              type="number"
              value={i[k]}
              min={
                k === "rotation"
                  ? -360
                  : k === "width" || k === "height"
                    ? 20
                    : 0
              }
              max={
                k === "rotation"
                  ? 360
                  : k === "x"
                    ? Math.min(1500, 1600 - i.width)
                    : k === "y"
                      ? Math.min(900, 1000 - i.height)
                      : k === "width"
                        ? Math.min(1000, 1600 - i.x)
                        : Math.min(800, 1000 - i.y)
              }
              onChange={(e) => {
                const v = Number(e.target.value);
                const lo =
                  k === "rotation"
                    ? -360
                    : k === "width" || k === "height"
                      ? 20
                      : 0;
                update(k, Math.max(lo, Math.min(Number(e.target.max), v)));
              }}
            />
          </label>
        ))}
      </div>
      <div className="inspector-actions">
        <button
          className="button small"
          disabled={p.instances.length >= 250}
          onClick={() =>
            edit((p) => {
              const copy = structuredClone(i);
              copy.id = uid();
              copy.tag =
                i.tag.slice(0, 80) + " copy " + (p.instances.length + 1);
              copy.x = Math.min(1500, 1600 - copy.width, copy.x + 30);
              copy.y = Math.min(900, 1000 - copy.height, copy.y + 30);
              copy.mappings = {};
              p.instances.push(copy);
            })
          }
        >
          <Copy size={16} /> Duplicate
        </button>
        <button
          className="button small danger"
          onClick={() => {
            edit((p) => {
              p.instances = p.instances.filter((x) => x.id !== selected);
              p.connections = p.connections.filter(
                (c) => c.from !== selected && c.to !== selected,
              );
            });
            close();
          }}
        >
          <Trash2 size={16} /> Remove component
        </button>
      </div>
      <div className="connections">
        <strong>Graphic connections</strong>
        <div>
          <select
            aria-label="Connection from"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          >
            <option value="">From equipment</option>
            {p.instances.map((i) => (
              <option key={i.id} value={i.id}>
                {i.tag}
              </option>
            ))}
          </select>
          <ArrowRight size={17} />
          <select
            aria-label="Connection to"
            value={to}
            onChange={(e) => setTo(e.target.value)}
          >
            <option value="">To equipment</option>
            {p.instances.map((i) => (
              <option key={i.id} value={i.id}>
                {i.tag}
              </option>
            ))}
          </select>
          <button
            className="button small"
            disabled={!from || !to || from === to}
            onClick={() =>
              edit((p) => {
                if (!p.connections.some((c) => c.from === from && c.to === to))
                  p.connections.push({ id: uid(), from, to });
              })
            }
          >
            Connect
          </button>
        </div>
        {p.connections.map((c) => (
          <div className="connection-chip" key={c.id}>
            {p.instances.find((i) => i.id === c.from)?.tag} →{" "}
            {p.instances.find((i) => i.id === c.to)?.tag}
            <button
              aria-label="Remove connection"
              onClick={() =>
                edit((p) => {
                  p.connections = p.connections.filter((x) => x.id !== c.id);
                })
              }
            >
              <X size={14} />
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}
function TemplateEditor({
  assets,
  templates,
  template: t,
  dirty,
  setTemplate,
  select,
  save,
  generate,
  upload,
  remove,
  busy,
  hasProject,
}: {
  assets: Asset[];
  templates: Template[];
  template: Template;
  dirty: boolean;
  setTemplate: (t: Template) => void;
  select: (t: Template) => void;
  save: () => void;
  generate: () => void;
  upload: (c: UploadContext) => void;
  remove: () => void;
  busy: boolean;
  hasProject: boolean;
}) {
  const [cat, setCat] = useState("Fan");
  const update = (f: (t: Template) => void) => {
    const d = structuredClone(t);
    f(d);
    setTemplate(d);
  };
  const missing = t.slots.filter(
    (s) => !assets.some((a) => a.id === s.assetId && a.category === s.category),
  );
  return (
    <>
      <div className="template-tabs">
        {templates.map((x) => (
          <button
            className={t.id === x.id ? "active" : ""}
            key={x.id}
            onClick={() => select(x)}
          >
            <LayoutTemplate size={17} />
            {x.name}
          </button>
        ))}
      </div>
      <section className="panel template-editor">
        <div className="section-heading">
          <div>
            <h2>Template builder</h2>
            <p>You choose every component. Nothing is added automatically.</p>
          </div>
          <span
            className={
              "readiness " + (!missing.length && t.slots.length ? "ready" : "")
            }
          >
            {t.slots.length === 0
              ? "No equipment yet"
              : missing.length
                ? `${missing.length} symbols needed`
                : "Ready to generate"}
          </span>
        </div>
        <div className="template-body">
          <label className="template-name">
            Template name
            <input
              value={t.name}
              placeholder="e.g. AHU"
              maxLength={100}
              onChange={(e) =>
                update((t) => {
                  t.name = e.target.value;
                })
              }
            />
          </label>
          <div className="template-explainer">
            <span className="step-number">1</span>
            <div>
              <h3>What does your system contain?</h3>
              <p>
                Add each component manually. We won't assume how your AHU is
                arranged.
              </p>
            </div>
          </div>
          <div className="template-add">
            <select
              aria-label="New equipment category"
              value={cat}
              onChange={(e) => setCat(e.target.value)}
            >
              {categories.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <button
              className="button"
              disabled={t.slots.length >= 100}
              onClick={() =>
                update((t) => {
                  let n = 1;
                  while (t.slots.some((s) => s.label === cat + " " + n)) n++;
                  t.slots.push({
                    id: uid(),
                    label: cat + " " + n,
                    category: cat,
                    assetId: null,
                    x: 60 + (t.slots.length % 5) * 290,
                    y: 100 + (Math.floor(t.slots.length / 5) % 4) * 210,
                    width: 180,
                    height: 120,
                    rotation: 0,
                  });
                })
              }
            >
              <Plus size={17} /> Add equipment
            </button>
          </div>
          {!t.slots.length && (
            <div className="empty-small">
              For example: add a Fan, then upload or choose the Fan TGML you
              want to use.
            </div>
          )}
          <div className="template-rows">
            {t.slots.map((s, n) => (
              <div className="template-row" key={s.id}>
                <span className="slot-number">
                  {String(n + 1).padStart(2, "0")}
                </span>
                <div className="slot-main">
                  <div className="slot-labels">
                    <label>
                      Equipment label
                      <input
                        aria-label={`Equipment label ${n + 1}`}
                        value={s.label}
                        maxLength={100}
                        onChange={(e) =>
                          update((t) => {
                            t.slots[n].label = e.target.value;
                          })
                        }
                      />
                    </label>
                    <label>
                      Category
                      <select
                        aria-label={`Equipment category ${n + 1}`}
                        value={s.category}
                        onChange={(e) =>
                          update((t) => {
                            t.slots[n].category = e.target.value;
                            t.slots[n].assetId = null;
                          })
                        }
                      >
                        {categories.map((c) => (
                          <option key={c}>{c}</option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <div className="slot-symbol">
                    <select
                      aria-label={`TGML symbol ${n + 1}`}
                      value={
                        assets.some((a) => a.id === s.assetId)
                          ? s.assetId || ""
                          : ""
                      }
                      onChange={(e) =>
                        update((t) => {
                          t.slots[n].assetId = e.target.value || null;
                        })
                      }
                    >
                      <option value="">Choose your {s.category} symbol</option>
                      {assets
                        .filter((a) => a.category === s.category)
                        .map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name}
                          </option>
                        ))}
                    </select>
                    <button
                      className="button small"
                      onClick={() =>
                        upload({
                          category: s.category,
                          name: s.label,
                          slotId: s.id,
                        })
                      }
                    >
                      <Upload size={15} /> Add {s.category} TGML
                    </button>
                  </div>
                  <details>
                    <summary>Position, size & rotation</summary>
                    <div className="slot-geometry">
                      {(["x", "y", "width", "height", "rotation"] as const).map(
                        (k) => (
                          <label key={k}>
                            {k}
                            <input
                              aria-label={`${k} equipment ${n + 1}`}
                              type="number"
                              value={s[k]}
                              onChange={(e) =>
                                update((t) => {
                                  t.slots[n][k] = Number(e.target.value);
                                })
                              }
                            />
                          </label>
                        ),
                      )}
                    </div>
                  </details>
                </div>
                <div className="slot-actions">
                  <button
                    className="icon-button"
                    aria-label={`Move equipment ${n + 1} up`}
                    disabled={n === 0}
                    onClick={() =>
                      update((t) => {
                        [t.slots[n - 1], t.slots[n]] = [
                          t.slots[n],
                          t.slots[n - 1],
                        ];
                      })
                    }
                  >
                    ↑
                  </button>
                  <button
                    className="icon-button"
                    aria-label={`Remove equipment ${n + 1}`}
                    onClick={() =>
                      update((t) => {
                        t.slots.splice(n, 1);
                        t.connections = t.connections.filter(
                          (c) => c.from !== s.id && c.to !== s.id,
                        );
                      })
                    }
                  >
                    <Trash2 size={17} />
                  </button>
                </div>
              </div>
            ))}
          </div>
          <div className="template-explainer">
            <span className="step-number">2</span>
            <div>
              <h3>Arrange and connect your graphic</h3>
              <p>
                Arrange uses your equipment order. Connections are explicit
                graphic lines.
              </p>
            </div>
          </div>
          <div className="template-layout-actions">
            <button
              className="button small"
              disabled={!t.slots.length}
              onClick={() =>
                update((t) => {
                  const columns = Math.min(
                    10,
                    Math.max(1, Math.ceil(Math.sqrt(t.slots.length * 1.6))),
                  );
                  const rows = Math.ceil(t.slots.length / columns);
                  const width = Math.min(
                    180,
                    (1480 - (columns - 1) * 30) / columns,
                  );
                  const height = Math.min(120, (840 - (rows - 1) * 45) / rows);
                  t.slots.forEach((s, n) => {
                    s.x = Math.round(60 + (n % columns) * (width + 30));
                    s.y = Math.round(
                      80 + Math.floor(n / columns) * (height + 45),
                    );
                    s.width = Math.floor(width);
                    s.height = Math.floor(height);
                    s.rotation = 0;
                  });
                })
              }
            >
              Arrange in equipment order
            </button>
            <button
              className="button small"
              disabled={t.slots.length < 2}
              onClick={() =>
                update((t) => {
                  t.connections = t.slots
                    .slice(1)
                    .map((s, n) => ({ from: t.slots[n].id, to: s.id }));
                })
              }
            >
              Connect in equipment order
            </button>
            <button
              className="text-button"
              disabled={!t.connections.length}
              onClick={() =>
                update((t) => {
                  t.connections = [];
                })
              }
            >
              Clear connections
            </button>
          </div>
          {t.connections.length > 0 && (
            <div className="template-connections">
              {t.connections.map((c, n) => (
                <span key={n}>
                  {t.slots.find((s) => s.id === c.from)?.label} →{" "}
                  {t.slots.find((s) => s.id === c.to)?.label}
                  <button
                    aria-label={`Remove template connection ${n + 1}`}
                    onClick={() =>
                      update((t) => {
                        t.connections.splice(n, 1);
                      })
                    }
                  >
                    <X size={14} />
                  </button>
                </span>
              ))}
            </div>
          )}
          <div className="template-bottom">
            <div>
              {t.id && (
                <button
                  className="icon-button"
                  aria-label="Delete template"
                  onClick={remove}
                >
                  <Trash2 size={18} />
                </button>
              )}
              <span>
                {dirty
                  ? "Unsaved template changes"
                  : "Saved templates are available in every graphic."}
              </span>
            </div>
            <div>
              <button className="button" disabled={busy} onClick={save}>
                <Save size={17} /> Save template
              </button>
              <button
                className="button primary"
                disabled={
                  busy || !t.id || dirty || !hasProject || !t.slots.length
                }
                onClick={generate}
              >
                <Sparkles size={17} /> Generate graphic
              </button>
            </div>
          </div>
        </div>
      </section>
      <div className="design-note">
        <MessageSquare size={20} />
        <p>
          After saving, type <strong>Generate {t.name || "AHU"}</strong> in the
          chatbot. Generation replaces the current canvas; its previous state is
          kept in History. You can save incomplete templates and add missing
          TGML symbols later.
        </p>
      </div>
    </>
  );
}
function Chat({
  assets,
  messages,
  busy,
  enabled,
  ai,
  templates,
  send,
  settings,
  close,
  openTemplates,
  upload,
}: {
  assets: Asset[];
  messages: Message[];
  busy: boolean;
  enabled: boolean;
  ai: AIConfig;
  templates: Template[];
  send: (s: string) => Promise<void>;
  settings: () => void;
  close: () => void;
  openTemplates: () => void;
  upload: (c: UploadContext) => void;
}) {
  const [text, setText] = useState("");
  const messageBox = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = messageBox.current;
    if (box) box.scrollTop = box.scrollHeight;
  }, [messages, busy]);
  return (
    <aside className="chat-panel">
      <div className="chat-header">
        <span className="chat-avatar">
          <Sparkles size={22} />
        </span>
        <div>
          <h3>Graphics assistant</h3>
          <small>
            {ai.configured
              ? "AI configured · verified on request"
              : "Template assistant · AI not connected"}
          </small>
        </div>
        <button
          className="icon-button"
          aria-label="Chat settings"
          onClick={settings}
        >
          <Settings2 size={20} />
        </button>
        <button
          className="icon-button chat-close"
          aria-label="Close graphics chat"
          onClick={close}
        >
          <X size={20} />
        </button>
      </div>
      <div className="chat-scope">
        <Check size={15} /> Your library · Your templates · TGML graphics
      </div>
      <div className="chat-messages" ref={messageBox}>
        {!messages.length && (
          <div className="chat-welcome">
            <span className="chat-welcome-icon">
              <MessageSquare size={32} />
            </span>
            <h2>Let's build your graphic.</h2>
            <p>
              Tell me what to generate. I'll use your saved template and the
              TGML symbols you chose.
            </p>
            <div className="chat-example">
              <span>You ask</span>
              <strong>“Generate AHU”</strong>
              <p>Missing a fan symbol? I'll ask you to upload it first.</p>
            </div>
            <button className="button" onClick={openTemplates}>
              <LayoutTemplate size={17} /> Define my first template
            </button>
          </div>
        )}
        {messages.map((m) => (
          <div key={m.id} className={"chat-message " + m.role}>
            {m.role === "assistant" && (
              <div className="message-label">
                <Sparkles size={14} />
                {m.mode === "ai" ? "AI assistant" : "Template assistant"}
              </div>
            )}
            <p>{m.content}</p>
            {m.missing && (
              <div className="missing-symbols">
                {m.missing
                  .filter((s) => {
                    const current = templates
                      .find((t) => t.id === m.templateId)
                      ?.slots.find((slot) => slot.id === s.id);
                    return (
                      current &&
                      !assets.some(
                        (a) =>
                          a.id === current.assetId &&
                          a.category === current.category,
                      )
                    );
                  })
                  .map((s) => (
                    <button
                      key={s.id}
                      disabled={busy}
                      onClick={() =>
                        upload({
                          category: s.category,
                          name: s.label,
                          templateId: m.templateId,
                          slotId: s.id,
                        })
                      }
                    >
                      <Upload size={17} />
                      <span>
                        Add {s.label} TGML
                        <small>{s.category} symbol needed</small>
                      </span>
                      <Plus size={16} />
                    </button>
                  ))}
                <button className="text-button" onClick={openTemplates}>
                  Choose existing symbols in Templates <ArrowRight size={14} />
                </button>
                <button
                  className="button small"
                  disabled={
                    busy ||
                    !enabled ||
                    !templates.some((t) => t.id === m.templateId)
                  }
                  onClick={() =>
                    send(
                      "Generate " +
                        templates.find((t) => t.id === m.templateId)?.name,
                    )
                  }
                >
                  Try generation again
                </button>
              </div>
            )}
          </div>
        ))}
        {busy && (
          <div className="chat-thinking">
            <LoaderCircle size={17} className="spin" /> Working on your request…
          </div>
        )}
      </div>
      <div className="chat-composer">
        {templates.length > 0 && (
          <div className="chat-shortcuts">
            {templates.slice(0, 4).map((t) => (
              <button
                key={t.id}
                disabled={busy || !enabled}
                onClick={() => send("Generate " + t.name)}
              >
                <Sparkles size={14} /> {t.name}
              </button>
            ))}
          </div>
        )}
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!text.trim()) return;
            const message = text;
            setText("");
            await send(message);
          }}
        >
          <textarea
            aria-label="Graphics chat message"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={
              enabled
                ? "e.g. Generate AHU…"
                : "Create a graphic to start chatting"
            }
            maxLength={4000}
            disabled={busy || !enabled}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                e.currentTarget.form?.requestSubmit();
              }
            }}
          />
          <button
            aria-label="Send chat message"
            disabled={!text.trim() || busy || !enabled}
          >
            <Send size={20} />
          </button>
        </form>
        <small>
          Generation uses your saved template.{" "}
          <button onClick={settings}>Chat settings</button>
        </small>
      </div>
    </aside>
  );
}
function AISettings({
  config,
  busy,
  save,
  remove,
}: {
  config: AIConfig;
  busy: boolean;
  save: (key: string, model: string) => void;
  remove: () => void;
}) {
  const [key, setKey] = useState(""),
    [model, setModel] = useState(config.model);
  return (
    <>
      <span className="eyebrow">GRAPHICS CHAT</span>
      <h2>Chat settings</h2>
      <p>
        Template generation works without an AI key. Add your own OpenAI API key
        for open-ended graphics advice.
      </p>
      <div className="inline-note">
        <Sparkles size={19} />
        {config.configured
          ? "Key configured. It is verified when a chat request is sent."
          : "AI is not connected. Template commands are ready."}
      </div>
      {config.canConfigure ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save(key, model);
          }}
        >
          <label>
            OpenAI API key
            <input
              type="password"
              autoComplete="off"
              value={key}
              onChange={(e) => setKey(e.target.value)}
              placeholder="Paste your own API key"
              required
              minLength={16}
            />
          </label>
          <label>
            Model
            <input
              value={model}
              onChange={(e) => setModel(e.target.value)}
              required
              maxLength={100}
            />
          </label>
          <p className="settings-note">
            The key is stored on this PC and sent only to OpenAI by the local
            server. AI chat sends your messages and library/template names to
            OpenAI. Your API account may incur usage charges. This chatbot has
            its own history; it does not share this conversation.
          </p>
          <button className="button primary" disabled={busy}>
            Save AI settings
          </button>
          {config.configured && (
            <button
              className="text-button"
              type="button"
              disabled={busy}
              onClick={remove}
            >
              Remove saved key
            </button>
          )}
        </form>
      ) : (
        <p>
          AI credentials can be changed only from the local browser on the PC
          running EBO Studio.
        </p>
      )}
    </>
  );
}
