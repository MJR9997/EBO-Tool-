import { useEffect, useRef, useState } from "react";
import {
  Activity,
  ArrowDownToLine,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Blocks,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  ClipboardCheck,
  Clock3,
  FileText,
  FolderOpen,
  GitBranch,
  Grip,
  History,
  Layers3,
  LayoutGrid,
  LoaderCircle,
  LockKeyhole,
  LogOut,
  Maximize2,
  MessageSquare,
  Plus,
  Save,
  Search,
  Settings2,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
  Workflow,
  X,
  Zap,
} from "lucide-react";
import type {
  Analysis,
  Instance,
  Loop,
  Point,
  Project,
  Proposal,
  Report,
  Rule,
  Status,
  SymbolItem,
} from "./types";
const CATEGORIES = [
  "All equipment",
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
const TYPES = ["", "AI", "AO", "DI", "DO", "Network", "Software"];
const uid = () => crypto.randomUUID();
async function api<T>(url: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch("/api" + url, {
    ...options,
    headers:
      options.body instanceof FormData
        ? undefined
        : { "Content-Type": "application/json", ...options.headers },
  });
  const data = await res.json();
  if (!res.ok) throw Error(data.error || "Request failed");
  return data;
}
const fmt = (n: number) =>
  n < 1024
    ? n + " B"
    : n < 1024 * 1024
      ? (n / 1024).toFixed(0) + " KB"
      : (n / 1024 / 1024).toFixed(1) + " MB";
const emptyPoint = (): Point => ({
  id: uid(),
  name: "",
  tag: "",
  description: "",
  type: "",
  units: "",
  range: "",
  controller: "",
  address: "",
  path: "",
  signal: "",
});
const NAV = [
  { id: "design", label: "Design workspace", icon: LayoutGrid },
  { id: "references", label: "Project references", icon: FolderOpen },
  { id: "library", label: "Equipment library", icon: Blocks },
  { id: "io", label: "I/O & bindings", icon: GitBranch },
  { id: "sequence", label: "Sequence & logic", icon: Workflow },
  { id: "assistant", label: "Engineering assistant", icon: Sparkles },
  { id: "validation", label: "Validate & export", icon: ClipboardCheck },
];
export default function App() {
  const [status, setStatus] = useState<Status | null>(null),
    [p, setP] = useState<Project | null>(null),
    [projects, setProjects] = useState<{ id: string; name: string }[]>([]),
    [page, setPage] = useState("design"),
    [dirty, setDirty] = useState(false),
    [busy, setBusy] = useState(""),
    [error, setError] = useState(""),
    [toast, setToast] = useState(""),
    [modal, setModal] = useState(""),
    [revisions, setRevisions] = useState<
      { id: number; label: string; created_at: string }[]
    >([]),
    [newName, setNewName] = useState("AHU engineering project");
  const pRef = useRef(p);
  pRef.current = p;
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [page, p?.id]);
  const notify = (s: string) => {
    setToast(s);
    setTimeout(() => setToast(""), 4500);
  };
  const run = async (fn: () => Promise<unknown>, label = "Working") => {
    setBusy(label);
    setError("");
    try {
      return await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  };
  useEffect(() => {
    api<Status>("/status")
      .then(setStatus)
      .catch((e) => setError(e.message));
  }, []);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  const list = async () => {
    const ps = await api<{ id: string; name: string }[]>("/projects");
    setProjects(ps);
    return ps;
  };
  useEffect(() => {
    if (status?.authenticated)
      run(async () => {
        const ps = await list();
        if (ps.length) setP(await api<Project>("/projects/" + ps[0].id));
      });
  }, [status?.authenticated]);
  const edit = (fn: (draft: Project) => void) => {
    setP((current) => {
      if (!current) return current;
      const next = structuredClone(current);
      fn(next);
      return next;
    });
    setDirty(true);
  };
  const save = async () => {
    if (!pRef.current) return null;
    const snapshot = pRef.current;
    const saved = await api<Project>("/projects/" + snapshot.id, {
      method: "PUT",
      body: JSON.stringify(snapshot),
    });
    if (pRef.current === snapshot) {
      setP(saved);
      setDirty(false);
    }
    setProjects((ps) =>
      ps.map((x) => (x.id === saved.id ? { id: x.id, name: saved.name } : x)),
    );
    return saved;
  };
  const refresh = (project: Project) => {
    setP(project);
    setDirty(false);
  };
  const history = () =>
    run(async () => {
      if (dirty) await save();
      setRevisions(await api("/projects/" + p!.id + "/revisions"));
      setModal("history");
    });
  const create = () =>
    run(async () => {
      const project = await api<Project>("/projects", {
        method: "POST",
        body: JSON.stringify({ name: newName }),
      });
      refresh(project);
      await list();
      setModal("");
      notify("Private project created");
    });
  if (!status)
    return (
      <div className="loading">
        <LoaderCircle className="spin" />
        <span>Opening your engineering workspace…</span>
        {error && <p>{error}</p>}
      </div>
    );
  if (!status.authenticated)
    return (
      <Auth
        status={status}
        onAuth={() => api<Status>("/status").then(setStatus)}
      />
    );
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="/" aria-label="EBO Studio">
          <span className="brand-mark">
            <Blocks size={23} />
          </span>
          <span>
            EBO<span className="brand-light">studio</span>
            <small>ENGINEERING WORKSPACE</small>
          </span>
        </a>
        <div className="workspace-label">
          YOUR WORKSPACE <LockKeyhole size={12} />
        </div>
        <button className="project-switch" onClick={() => setModal("projects")}>
          <span className="project-avatar">{p?.name.slice(0, 1) || "E"}</span>
          <span>
            <strong>{p?.name || "Select a project"}</strong>
            <small>Private project</small>
          </span>
          <ChevronDown size={14} />
        </button>
        <div className="nav-label">ENGINEER</div>
        <nav>
          {NAV.map((n) => (
            <button
              key={n.id}
              aria-label={n.label}
              className={"nav-item " + (page === n.id ? "active" : "")}
              onClick={() => setPage(n.id)}
            >
              <n.icon size={18} />
              <span>{n.label}</span>
              {n.id === "assistant" && <span className="nav-new">AI</span>}
              {n.id === page && <span className="active-dot" />}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="target-card">
            <span>
              <span className="pulse-dot" /> TARGET ENVIRONMENT
            </span>
            <strong>EBO {p?.version || "6.0.4.90"}</strong>
            <small>
              {p?.controller || "AS-P"} controller <span>Untested</span>
            </small>
            <button onClick={() => setModal("settings")}>
              Project settings <ArrowUpRight size={13} />
            </button>
          </div>
          <button className="nav-item" onClick={() => setModal("help")}>
            <CircleHelp size={17} />
            Getting started
          </button>
          <div className="account">
            <span className="avatar">
              {status.user?.email[0].toUpperCase()}
            </span>
            <span>
              <strong>{status.user?.email.split("@")[0]}</strong>
              <small>Private workspace</small>
            </span>
            <button
              title="Sign out"
              onClick={() =>
                run(async () => {
                  await api("/auth/logout", { method: "POST", body: "{}" });
                  setP(null);
                  setStatus(await api("/status"));
                })
              }
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <div className="breadcrumbs">
            Workspace <ChevronRight size={13} />
            <span>{p?.name || "Projects"}</span>
            <span className="private-badge">
              <LockKeyhole size={11} />{" "}
              {status.localPC ? "Local PC" : "Private"}
            </span>
          </div>
          <div className="top-actions">
            <button
              className="icon-btn mobile-projects"
              aria-label="Projects and account"
              onClick={() => setModal("projects")}
            >
              <FolderOpen size={16} />
            </button>
            <span className={"save-state " + (dirty ? "unsaved" : "")}>
              <span />
              {busy || (dirty ? "Unsaved changes" : "All changes saved")}
            </span>
            {p && (
              <>
                <button
                  className="icon-btn"
                  title="Project revisions"
                  onClick={history}
                >
                  <History size={17} />
                </button>
                <button
                  className="button small"
                  disabled={!dirty || !!busy}
                  onClick={() =>
                    run(async () => {
                      await save();
                      notify("Project saved");
                    }, "Saving")
                  }
                >
                  <Save size={14} />
                  Save
                </button>
                <button
                  className="button dark small"
                  onClick={() => setPage("validation")}
                >
                  <ArrowDownToLine size={14} />
                  Export project
                </button>
              </>
            )}
          </div>
        </header>
        {error && (
          <div className="error-banner" role="alert">
            {error}
            <button onClick={() => setError("")} aria-label="Dismiss error">
              <X size={16} />
            </button>
          </div>
        )}
        {!p ? (
          <main className="welcome">
            <span className="eyebrow">YOUR ENGINEERING WORKSPACE</span>
            <h1>
              From reference to
              <br />
              reviewed design.
            </h1>
            <p>
              Create a private project to bring your TGML library, drawings,
              points and operating sequence together.
            </p>
            <button className="button primary" onClick={() => setModal("new")}>
              <Plus size={16} />
              Create first project
            </button>
            <div className="welcome-features">
              <div>
                <Blocks />
                Authentic TGML components
              </div>
              <div>
                <GitBranch />
                Independent point mappings
              </div>
              <div>
                <ShieldCheck />
                Transparent validation
              </div>
            </div>
          </main>
        ) : (
          <>
            <main className={"content page-" + page} inert={!!busy}>
              <div className="page-heading">
                <div>
                  <div className="eyebrow">
                    {page === "design"
                      ? "PROJECT / ENGINEERING CANVAS"
                      : "PROJECT / " +
                        NAV.find((n) => n.id === page)?.label.toUpperCase()}
                  </div>
                  <h1>{NAV.find((n) => n.id === page)?.label}</h1>
                  <p>
                    {
                      {
                        design:
                          "Build with your equipment. Connect with confidence.",
                        references:
                          "One source of truth for drawings, points and operating requirements.",
                        library:
                          "Your authentic TGML components, ready for reuse.",
                        io: "Preserve point names. Map every device independently.",
                        sequence:
                          "Turn operating requirements into a reviewable control design.",
                        assistant:
                          "Ask about your project. Review every proposed change.",
                        validation:
                          "Know what is generated, what is checked and what remains.",
                      }[page]
                    }
                  </p>
                </div>
                <div className="heading-actions">
                  {page === "design" ? (
                    <>
                      <button
                        className="button"
                        onClick={() => setPage("references")}
                      >
                        <Upload size={15} />
                        Add references
                      </button>
                      <button
                        className="button primary"
                        onClick={() => setPage("library")}
                      >
                        <Plus size={16} />
                        Add equipment
                      </button>
                    </>
                  ) : page === "references" ? (
                    <span className="badge">
                      <LockKeyhole size={12} />
                      Authenticated storage
                    </span>
                  ) : page === "library" ? (
                    <button
                      className="button primary"
                      onClick={() => setPage("references")}
                    >
                      <Upload size={15} />
                      Import TGML
                    </button>
                  ) : (
                    <span className="badge">
                      <ShieldCheck size={13} />
                      Engineering review required
                    </span>
                  )}
                </div>
              </div>
              {page === "design" && (
                <Design p={p} edit={edit} navigate={setPage} />
              )}
              {page === "references" && (
                <References
                  p={p}
                  refresh={refresh}
                  save={save}
                  dirty={dirty}
                  run={run}
                  notify={notify}
                  edit={edit}
                  navigate={setPage}
                />
              )}
              {page === "library" && (
                <Library
                  p={p}
                  edit={edit}
                  navigate={setPage}
                  run={run}
                  refresh={refresh}
                  save={save}
                  dirty={dirty}
                />
              )}
              {page === "io" && (
                <IOPage p={p} edit={edit} navigate={setPage} run={run} />
              )}
              {page === "sequence" && <Sequence p={p} edit={edit} />}
              {page === "assistant" && (
                <Assistant
                  p={p}
                  status={status}
                  save={save}
                  dirty={dirty}
                  run={run}
                  refresh={refresh}
                />
              )}
              {page === "validation" && (
                <Validation p={p} save={save} dirty={dirty} run={run} />
              )}
            </main>
            <footer className="footer">
              <span>
                <span className="pulse-dot" /> PRIVATE ENGINEERING WORKSPACE
              </span>
              <span>
                Target EBO {p.version} · {p.controller}
                <span className="divider">|</span> EBO import & commissioning
                pending
              </span>
            </footer>
          </>
        )}
      </div>
      {toast && (
        <div className="toast" role="status">
          <CheckCircle2 size={17} />
          {toast}
        </div>
      )}
      {modal && (
        <div className="modal-backdrop" onClick={() => setModal("")}>
          <section className="modal" onClick={(e) => e.stopPropagation()}>
            <button
              className="modal-close icon-btn"
              onClick={() => setModal("")}
              aria-label="Close dialog"
            >
              <X size={19} />
            </button>
            {modal === "new" && (
              <>
                <span className="eyebrow">PRIVATE BY DEFAULT</span>
                <h2>Create a project</h2>
                <p>
                  Start with your actual references. No sample equipment or
                  assumed I/O is added.
                </p>
                <label>
                  Project name
                  <input
                    autoFocus
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                  />
                </label>
                <button
                  className="button primary"
                  disabled={!!busy || !newName.trim()}
                  onClick={create}
                >
                  Create project <ArrowRight size={15} />
                </button>
              </>
            )}
            {modal === "projects" && (
              <>
                <h2>Your projects</h2>
                <div className="project-list">
                  {projects.map((x) => (
                    <button
                      key={x.id}
                      onClick={() =>
                        run(async () => {
                          if (dirty) await save();
                          refresh(await api("/projects/" + x.id));
                          setModal("");
                        })
                      }
                    >
                      <FolderOpen size={20} />
                      <span>{x.name}</span>
                      {x.id === p?.id && <Check size={15} />}
                    </button>
                  ))}
                </div>
                <button
                  className="button primary"
                  onClick={() => setModal("new")}
                >
                  <Plus size={15} />
                  New project
                </button>
                {p && (
                  <button
                    className="button project-menu-settings"
                    onClick={() => setModal("settings")}
                  >
                    <Settings2 size={14} />
                    Project settings
                  </button>
                )}
                <button
                  className="text-button project-menu-logout"
                  onClick={() =>
                    run(async () => {
                      if (dirty) await save();
                      await api("/auth/logout", { method: "POST", body: "{}" });
                      setP(null);
                      setModal("");
                      setStatus(await api("/status"));
                    })
                  }
                >
                  <LogOut size={14} />
                  Save and sign out
                </button>
              </>
            )}
            {modal === "settings" && p && (
              <>
                <span className="eyebrow">TARGET CONFIGURATION</span>
                <h2>Project settings</h2>
                <label>
                  Project name
                  <input
                    value={p.name}
                    onChange={(e) =>
                      edit((d) => {
                        d.name = e.target.value;
                      })
                    }
                  />
                </label>
                <div className="form-grid">
                  <label>
                    EBO version
                    <input
                      value={p.version}
                      onChange={(e) =>
                        edit((d) => {
                          d.version = e.target.value;
                        })
                      }
                    />
                  </label>
                  <label>
                    Controller
                    <input
                      value={p.controller}
                      onChange={(e) =>
                        edit((d) => {
                          d.controller = e.target.value;
                        })
                      }
                    />
                  </label>
                </div>
                <div className="notice amber">
                  Changing the target does not establish compatibility. No EBO
                  import or compilation has been tested.
                </div>
                <button
                  className="button primary"
                  onClick={() =>
                    run(async () => {
                      await save();
                      setModal("");
                    })
                  }
                >
                  Save settings
                </button>
              </>
            )}
            {modal === "history" && (
              <>
                <h2>Project revisions</h2>
                <p>
                  Restore a saved design. Current files remain stored; design
                  state is versioned.
                </p>
                <div className="revision-list">
                  {revisions.map((r) => (
                    <div key={r.id}>
                      <Clock3 size={16} />
                      <span>
                        <strong>{r.label}</strong>
                        <small>{new Date(r.created_at).toLocaleString()}</small>
                      </span>
                      <button
                        className="button small"
                        onClick={() =>
                          run(async () => {
                            refresh(
                              await api(
                                "/projects/" +
                                  p!.id +
                                  "/revisions/" +
                                  r.id +
                                  "/restore",
                                { method: "POST", body: "{}" },
                              ),
                            );
                            setModal("");
                            notify("Revision restored");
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
            {modal === "help" && (
              <>
                <span className="eyebrow">A TRACEABLE WORKFLOW</span>
                <h2>Start with your references</h2>
                <ol className="help-list">
                  <li>
                    Upload TGML equipment exports, your schematic, I/O list and
                    SOP.
                  </li>
                  <li>
                    Review the schematic interpretation and choose actual symbol
                    variants.
                  </li>
                  <li>
                    Arrange the selected equipment and map its instance-specific
                    bindings.
                  </li>
                  <li>
                    Edit the operating sequence, rules and PID loops. Resolve
                    open questions.
                  </li>
                  <li>
                    Export a review package, then validate graphics and
                    implement the block plan in EBO.
                  </li>
                </ol>
                <div className="notice">
                  Browser previews are static approximations of imported TGML
                  geometry. Original component XML is preserved for export. AUT
                  compilation and EBO runtime validation are not available.
                </div>
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
type Edit = (fn: (p: Project) => void) => void;
type Run = (fn: () => Promise<unknown>, label?: string) => Promise<unknown>;
function Auth({ status, onAuth }: { status: Status; onAuth: () => void }) {
  const [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [setupCode, setSetupCode] = useState(""),
    [register, setRegister] = useState(status.registrationOpen),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <div className="auth-page">
      <div className="auth-brand">
        <Blocks /> EBO<span>studio</span>
      </div>
      <div className="auth-story">
        <span className="eyebrow">ENGINEER WITH CLARITY</span>
        <h1>
          Every component.
          <br />
          Every connection.
          <br />
          <em>One workspace.</em>
        </h1>
        <p>
          A private engineering studio for EcoStruxure Building Operation
          graphics, points and control sequences.
        </p>
        <div className="auth-lines">
          <Workflow size={180} />
        </div>
        <small>
          Independent engineering tool. Not affiliated with Schneider Electric.
        </small>
      </div>
      <form
        className="auth-card"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError("");
          try {
            await api("/auth/" + (register ? "register" : "login"), {
              method: "POST",
              body: JSON.stringify({ email, password, setupCode }),
            });
            onAuth();
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <span className="auth-lock">
          <LockKeyhole size={23} />
        </span>
        <span className="eyebrow">PRIVATE WORKSPACE</span>
        <h2>{register ? "Create your account" : "Welcome back"}</h2>
        <p>
          {register
            ? "The first account secures this workspace. Registration closes automatically."
            : "Sign in to continue your engineering project."}
        </p>
        <label>
          Email address
          <input
            type="email"
            required
            autoComplete="email"
            placeholder="you@company.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label>
          Password
          <input
            type="password"
            required
            minLength={12}
            autoComplete={register ? "new-password" : "current-password"}
            placeholder="At least 12 characters"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        {register && status.bootstrapRequired && (
          <label>
            Workspace setup code
            <input
              type="password"
              required
              value={setupCode}
              onChange={(e) => setSetupCode(e.target.value)}
              autoComplete="off"
              placeholder="Provided by your workspace administrator"
            />
          </label>
        )}
        {error && (
          <div className="notice amber" role="alert">
            {error}
          </div>
        )}
        <button className="button primary" disabled={busy}>
          {busy ? <LoaderCircle className="spin" size={17} /> : null}
          {register ? "Create private account" : "Sign in"}
          <ArrowRight size={17} />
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
        <small>
          <ShieldCheck size={13} /> Projects and references are stored on the
          server.
        </small>
      </form>
    </div>
  );
}
function SourceCards({
  p,
  navigate,
}: {
  p: Project;
  navigate: (s: string) => void;
}) {
  return (
    <div className="source-cards">
      {[
        {
          kind: "schematic",
          title: "Schematic",
          detail: "Equipment & physical layout",
          icon: Layers3,
        },
        {
          kind: "io",
          title: "I/O schedule",
          detail: "Point names & signal mapping",
          icon: GitBranch,
        },
        {
          kind: "sop",
          title: "Operating sequence",
          detail: "Behavior, interlocks & control",
          icon: FileText,
        },
      ].map((c, i) => {
        const docs = p.documents.filter((d) => d.kind === c.kind);
        return (
          <button
            className="source-card"
            key={c.kind}
            onClick={() => navigate("references")}
          >
            <div className={"source-icon tone-" + i}>
              <c.icon size={20} />
            </div>
            <div>
              <strong>{c.title}</strong>
              <small>{docs.length ? docs[0].name : c.detail}</small>
            </div>
            <span className={"source-status " + (docs.length ? "ready" : "")}>
              {docs.length ? (
                <>
                  <Check size={12} />
                  Uploaded
                </>
              ) : (
                <>
                  Add file <Plus size={12} />
                </>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}
function SymbolPreview({ p, s }: { p: Project; s: SymbolItem }) {
  return (
    <img
      src={`/api/projects/${p.id}/symbols/${s.id}/preview`}
      alt={`Static preview of ${s.name}`}
      draggable={false}
    />
  );
}
function addInstance(d: Project, s: SymbolItem, tag?: string) {
  const count =
    d.instances.filter(
      (i) =>
        d.symbols.find((x) => x.id === i.symbolId)?.category === s.category,
    ).length + 1;
  d.instances.push({
    id: uid(),
    symbolId: s.id,
    tag: tag || `${s.category.toUpperCase()}-${String(count).padStart(2, "0")}`,
    x: 100 + (d.instances.length % 5) * 240,
    y: 150 + (Math.floor(d.instances.length / 5) % 4) * 220,
    width: Math.min(220, Math.max(60, s.width)),
    height: Math.min(160, Math.max(50, s.height)),
    rotation: 0,
    mappings: {},
    expectedTypes: {},
  });
}
function Design({
  p,
  edit,
  navigate,
}: {
  p: Project;
  edit: Edit;
  navigate: (s: string) => void;
}) {
  const [selected, setSelected] = useState(""),
    [category, setCategory] = useState("All equipment"),
    [search, setSearch] = useState(""),
    [zoom, setZoom] = useState(70),
    [tab, setTab] = useState("layout");
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{
    id: string;
    startX: number;
    startY: number;
    x: number;
    y: number;
    resize: boolean;
  } | null>(null);
  const inst = p.instances.find((i) => i.id === selected),
    symbol = p.symbols.find((s) => s.id === inst?.symbolId);
  const filtered = p.symbols.filter(
    (s) =>
      (category === "All equipment" || s.category === category) &&
      s.name.toLowerCase().includes(search.toLowerCase()),
  );
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect(),
      dx = ((e.clientX - d.startX) * 1600) / rect.width,
      dy = ((e.clientY - d.startY) * 1000) / rect.height;
    edit((p) => {
      const i = p.instances.find((i) => i.id === d.id)!;
      if (d.resize) {
        i.width = Math.max(20, Math.min(1000, d.x + dx));
        i.height = Math.max(20, Math.min(800, d.y + dy));
      } else {
        i.x = Math.max(0, Math.min(1500, d.x + dx));
        i.y = Math.max(0, Math.min(900, d.y + dy));
      }
    });
  };
  const start = (e: React.PointerEvent, i: Instance, resize = false) => {
    e.stopPropagation();
    setSelected(i.id);
    drag.current = {
      id: i.id,
      startX: e.clientX,
      startY: e.clientY,
      x: resize ? i.width : i.x,
      y: resize ? i.height : i.y,
      resize,
    };
    svgRef.current?.setPointerCapture(e.pointerId);
  };
  const remove = () =>
    edit((d) => {
      if (!inst) return;
      const points = new Set(
        d.points.filter((pt) => pt.tag === inst.tag).map((pt) => pt.id),
      );
      d.instances = d.instances.filter((i) => i.id !== inst.id);
      d.connections = d.connections.filter(
        (c) => c.from !== inst.id && c.to !== inst.id,
      );
      d.points = d.points.filter((pt) => !points.has(pt.id));
      d.rules = d.rules.filter(
        (r) => !points.has(r.input) && !points.has(r.output),
      );
      d.loops = d.loops.filter(
        (l) => !points.has(l.pv) && !points.has(l.actuator),
      );
      d.sequenceApproved = false;
    });
  return (
    <>
      <SourceCards p={p} navigate={navigate} />
      <div className="design-card">
        <div className="design-toolbar">
          <div className="segmented">
            <button
              className={tab === "layout" ? "selected" : ""}
              onClick={() => setTab("layout")}
            >
              <LayoutGrid size={14} />
              Graphic layout
            </button>
            <button
              className={tab === "connections" ? "selected" : ""}
              onClick={() => setTab("connections")}
            >
              <GitBranch size={14} />
              Connections <span>{p.connections.length}</span>
            </button>
          </div>
          <div className="toolbar-right">
            <span className="tiny-dot" /> {p.instances.length} equipment{" "}
            <span className="toolbar-separator" />
            <button
              className="text-button"
              disabled={!p.instances.length}
              onClick={() =>
                edit((d) => {
                  const columns = Math.max(
                    1,
                    Math.ceil(Math.sqrt(d.instances.length * 1.6)),
                  );
                  const rows = Math.ceil(d.instances.length / columns);
                  const cellWidth = 1480 / columns;
                  const cellHeight = 820 / rows;
                  d.instances.forEach((i, n) => {
                    i.x = 60 + (n % columns) * cellWidth;
                    i.y = 90 + Math.floor(n / columns) * cellHeight;
                    i.width = Math.max(20, Math.min(i.width, cellWidth - 30));
                    i.height = Math.max(
                      20,
                      Math.min(i.height, cellHeight - 35),
                    );
                  });
                })
              }
            >
              <Workflow size={14} />
              Auto arrange
            </button>
          </div>
        </div>
        <div className="design-body">
          <aside className="equipment-rail">
            <div className="panel-title">
              <strong>Equipment library</strong>
              <span>{p.symbols.length}</span>
            </div>
            <div className="search-field">
              <Search size={14} />
              <input
                placeholder="Search components…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <select
              aria-label="Equipment category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              {CATEGORIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <div className="rail-library">
              {filtered.length ? (
                filtered.map((s) => (
                  <button
                    className="mini-symbol"
                    key={s.id}
                    onClick={() => edit((d) => addInstance(d, s))}
                  >
                    <div>
                      <SymbolPreview p={p} s={s} />
                    </div>
                    <span>
                      <strong>{s.name}</strong>
                      <small>
                        {s.category} · {s.bindings.length} bindings
                      </small>
                    </span>
                    <Plus size={14} />
                  </button>
                ))
              ) : (
                <div className="rail-empty">
                  <Blocks size={31} />
                  <strong>Your library starts here</strong>
                  <p>
                    Upload your TGML exports to use authentic equipment symbols.
                  </p>
                  <button
                    className="button small"
                    onClick={() => navigate("references")}
                  >
                    <Upload size={13} />
                    Import TGML
                  </button>
                </div>
              )}
            </div>
            <div className="rail-foot">
              <ShieldCheck size={14} />
              <span>
                Original components.
                <br />
                Independent instances.
              </span>
            </div>
          </aside>
          <section className="canvas-area">
            <div className="canvas-meta">
              <span>
                <span className="green-dot" /> {p.name}
              </span>
              <span>1600 × 1000</span>
            </div>
            {tab === "layout" ? (
              <div className="canvas-scroll">
                <div
                  className="artboard"
                  style={{
                    width: Math.max(620, (1600 * zoom) / 100),
                    height: Math.max(387.5, (1000 * zoom) / 100),
                  }}
                >
                  <svg
                    ref={svgRef}
                    viewBox="0 0 1600 1000"
                    onPointerMove={move}
                    onPointerUp={() => {
                      drag.current = null;
                    }}
                    onPointerCancel={() => {
                      drag.current = null;
                    }}
                    onPointerDown={() => setSelected("")}
                  >
                    <defs>
                      <pattern
                        id="grid"
                        width="25"
                        height="25"
                        patternUnits="userSpaceOnUse"
                      >
                        <circle cx="1" cy="1" r="1" fill="#d4dedb" />
                      </pattern>
                    </defs>
                    <rect width="1600" height="1000" fill="url(#grid)" />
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
                          stroke="#849d97"
                          strokeWidth="4"
                        />
                      ) : null;
                    })}
                    {p.instances.map((i) => {
                      const s = p.symbols.find((s) => s.id === i.symbolId);
                      return s ? (
                        <g
                          key={i.id}
                          className="canvas-instance"
                          transform={`translate(${i.x} ${i.y})`}
                          onPointerDown={(e) => start(e, i)}
                        >
                          <rect
                            x="-8"
                            y="-8"
                            width={i.width + 16}
                            height={i.height + 16}
                            fill="transparent"
                            stroke={
                              selected === i.id ? "#218270" : "transparent"
                            }
                            strokeWidth="2"
                            strokeDasharray="5 3"
                            rx="4"
                          />
                          <image
                            href={`/api/projects/${p.id}/symbols/${s.id}/preview`}
                            width={i.width}
                            height={i.height}
                            transform={`rotate(${i.rotation} ${i.width / 2} ${i.height / 2})`}
                          />
                          <text
                            x={i.width / 2}
                            y={i.height + 30}
                            textAnchor="middle"
                            fontSize="19"
                            fill="#334a45"
                          >
                            {i.tag}
                          </text>
                          {selected === i.id && (
                            <rect
                              x={i.width}
                              y={i.height}
                              width="14"
                              height="14"
                              fill="#218270"
                              className="resize-handle"
                              onPointerDown={(e) => start(e, i, true)}
                            />
                          )}
                        </g>
                      ) : null;
                    })}
                  </svg>
                  {!p.instances.length && (
                    <div className="canvas-empty">
                      <div className="canvas-empty-graphic">
                        <Workflow size={43} />
                        <span className="cross c1" />
                        <span className="cross c2" />
                      </div>
                      <span className="eyebrow">A CLEAN START</span>
                      <h2>Your system takes shape here</h2>
                      <p>
                        Import a TGML reference, choose your equipment,
                        <br />
                        then arrange and connect the confirmed components.
                      </p>
                      <button
                        className="button primary"
                        onClick={() => navigate("references")}
                      >
                        <Upload size={15} />
                        Import your first reference <ArrowRight size={15} />
                      </button>
                      <small>No equipment is added automatically.</small>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="connections-editor">
                <h3>Physical connections</h3>
                <p>
                  Connections describe physical order, not the operating
                  sequence.
                </p>
                <button
                  className="button small"
                  disabled={p.instances.length < 2}
                  onClick={() =>
                    edit((d) => {
                      d.connections = d.instances.slice(1).map((i, n) => ({
                        id: uid(),
                        from: d.instances[n].id,
                        to: i.id,
                      }));
                    })
                  }
                >
                  Connect in equipment order
                </button>
                {p.connections.map((c) => (
                  <div className="connection-row" key={c.id}>
                    {(["from", "to"] as const).map((key, n) => (
                      <span key={key}>
                        {n === 1 && <ArrowRight size={14} />}
                        <select
                          aria-label={`Connection ${key}`}
                          value={c[key]}
                          onChange={(e) =>
                            edit((d) => {
                              d.connections.find((x) => x.id === c.id)![key] =
                                e.target.value;
                            })
                          }
                        >
                          {p.instances.map((i) => (
                            <option key={i.id} value={i.id}>
                              {i.tag}
                            </option>
                          ))}
                        </select>
                      </span>
                    ))}
                    <button
                      className="icon-btn"
                      title="Delete connection"
                      onClick={() =>
                        edit((d) => {
                          d.connections = d.connections.filter(
                            (x) => x.id !== c.id,
                          );
                        })
                      }
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
                <button
                  className="text-button"
                  disabled={p.instances.length < 2}
                  onClick={() =>
                    edit((d) => {
                      d.connections.push({
                        id: uid(),
                        from: d.instances[0].id,
                        to: d.instances[1].id,
                      });
                    })
                  }
                >
                  <Plus size={14} />
                  Add branch / connection
                </button>
                <h3>Equipment order</h3>
                {p.instances.map((i, n) => (
                  <div className="connection-row" key={i.id}>
                    <span>
                      {n + 1}. {i.tag}
                    </span>
                    <button
                      className="button small"
                      disabled={!n}
                      onClick={() =>
                        edit((d) => {
                          [d.instances[n - 1], d.instances[n]] = [
                            d.instances[n],
                            d.instances[n - 1],
                          ];
                        })
                      }
                    >
                      Move earlier
                    </button>
                  </div>
                ))}
              </div>
            )}
            <div className="canvas-bottom">
              <span>
                <Grip size={13} />{" "}
                {p.instances.length
                  ? "Drag to move · select to resize"
                  : "Choose a component from your library"}
              </span>
              <div>
                <button
                  onClick={() => setZoom(Math.max(30, zoom - 10))}
                  aria-label="Zoom out"
                >
                  −
                </button>
                <span>{zoom}%</span>
                <button
                  onClick={() => setZoom(Math.min(150, zoom + 10))}
                  aria-label="Zoom in"
                >
                  +
                </button>
                <button onClick={() => setZoom(50)} title="Fit canvas">
                  <Maximize2 size={14} />
                </button>
              </div>
            </div>
          </section>
          <aside className="properties-rail">
            <div className="panel-title">
              <strong>{inst ? "Equipment properties" : "Inspector"}</strong>
              <SlidersHorizontal size={14} />
            </div>
            {inst ? (
              <div className="property-form">
                <label>
                  Equipment tag
                  <input
                    value={inst.tag}
                    onChange={(e) =>
                      edit((d) => {
                        const i = d.instances.find((x) => x.id === inst.id)!;
                        const old = i.tag;
                        i.tag = e.target.value;
                        d.points
                          .filter((pt) => pt.tag === old)
                          .forEach((pt) => (pt.tag = i.tag));
                      })
                    }
                  />
                </label>
                <span className="property-label">SOURCE COMPONENT</span>
                <strong className="small-title">{symbol?.name}</strong>
                <span className="muted">
                  {symbol?.category} · {symbol?.bindings.length} bindings
                </span>
                <div className="form-grid">
                  {(["x", "y", "width", "height", "rotation"] as const).map(
                    (k) => (
                      <label key={k}>
                        {k}
                        <input
                          type="number"
                          value={inst[k]}
                          min={k === "width" || k === "height" ? 20 : 0}
                          max={
                            k === "x"
                              ? 1500
                              : k === "y"
                                ? 900
                                : k === "width"
                                  ? 1000
                                  : k === "height"
                                    ? 800
                                    : 360
                          }
                          onChange={(e) =>
                            edit((d) => {
                              d.instances.find((x) => x.id === inst.id)![k] =
                                Number(e.target.value);
                            })
                          }
                        />
                      </label>
                    ),
                  )}
                </div>
                <button className="button small" onClick={() => navigate("io")}>
                  <GitBranch size={13} />
                  Map instance bindings
                </button>
                <div className="notice">
                  Removing this equipment also removes its tagged points and
                  applicable rules/loops.
                </div>
                <button className="text-button danger" onClick={remove}>
                  <Trash2 size={14} />
                  Remove equipment
                </button>
              </div>
            ) : (
              <>
                <div className="inspector-empty">
                  <Settings2 size={28} />
                  <strong>A closer look</strong>
                  <p>
                    Select equipment on the canvas to edit its properties and
                    mappings.
                  </p>
                </div>
                <div className="project-summary">
                  <span className="property-label">DESIGN SUMMARY</span>
                  <div>
                    <span>Equipment instances</span>
                    <strong>{p.instances.length}</strong>
                  </div>
                  <div>
                    <span>Mapped bindings</span>
                    <strong>
                      {p.instances.reduce(
                        (n, i) =>
                          n + Object.values(i.mappings).filter(Boolean).length,
                        0,
                      )}
                    </strong>
                  </div>
                  <div>
                    <span>Physical connections</span>
                    <strong>{p.connections.length}</strong>
                  </div>
                  <div>
                    <span>Control rules / loops</span>
                    <strong>{p.rules.length + p.loops.length}</strong>
                  </div>
                </div>
              </>
            )}
            <div className="inspector-note">
              <BookOpen size={16} />
              <span>
                Static geometry preview.
                <br />
                TGML scripts run only in EBO.
              </span>
            </div>
          </aside>
        </div>
        <div className="design-status">
          <span>
            <ShieldCheck size={14} />
            Original TGML retained for export
          </span>
          <span>
            Bindings are scoped to each equipment instance{" "}
            <ArrowUpRight size={12} />
          </span>
        </div>
      </div>
      <div className="below-canvas">
        <div>
          <span className="step-number">01 — 04</span>
          <strong>Reference → design → mapping → sequence</strong>
          <span>Separate physical arrangement from operating behavior.</span>
        </div>
        <button className="text-button" onClick={() => navigate("io")}>
          Continue to I/O mapping <ArrowRight size={15} />
        </button>
      </div>
    </>
  );
}
function References({
  p,
  refresh,
  save,
  dirty,
  run,
  notify,
  edit,
  navigate,
}: {
  p: Project;
  refresh: (p: Project) => void;
  save: () => Promise<Project | null>;
  dirty: boolean;
  run: Run;
  notify: (s: string) => void;
  edit: Edit;
  navigate: (s: string) => void;
}) {
  const [kind, setKind] = useState("tgml"),
    [uploading, setUploading] = useState(false),
    [active, setActive] = useState(""),
    [analysis, setAnalysis] = useState<Analysis | null>(null),
    [variants, setVariants] = useState<Record<string, string>>({});
  const fileRef = useRef<HTMLInputElement>(null);
  const upload = (file: File) =>
    run(async () => {
      setUploading(true);
      try {
        if (dirty) await save();
        const form = new FormData();
        form.append("kind", kind);
        form.append("file", file);
        if (file.name.toLowerCase().endsWith(".pdf")) {
          const { extractPDFText } = await import("./pdf");
          form.append("extractedText", await extractPDFText(file));
        }
        const result = await api<{
          project: Project;
          analysis: Analysis;
          document: { id: string };
        }>("/projects/" + p.id + "/uploads", { method: "POST", body: form });
        refresh(result.project);
        setAnalysis(result.analysis);
        setActive(result.document.id);
        notify("Reference uploaded and stored privately");
      } finally {
        setUploading(false);
        if (fileRef.current) fileRef.current.value = "";
      }
    }, "Processing reference");
  return (
    <>
      <div className="two-col">
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2>Project documents</h2>
              <p>Original inputs remain available for review.</p>
            </div>
            <span className="count-badge">{p.documents.length} files</span>
          </div>
          <div className="upload-type">
            <label>
              Reference type
              <select
                aria-label="Reference type"
                value={kind}
                onChange={(e) => setKind(e.target.value)}
              >
                <option value="tgml">TGML equipment library</option>
                <option value="schematic">Schematic drawing</option>
                <option value="io">I/O schedule</option>
                <option value="sop">Sequence of operation</option>
                <option value="reference">Technical reference</option>
              </select>
            </label>
          </div>
          <input
            type="file"
            ref={fileRef}
            hidden
            accept=".tgml,.aut,.csv,.xlsx,.docx,.pdf,.png,.jpg,.jpeg,.webp,.txt,.md"
            onChange={(e) => {
              if (e.target.files?.[0]) upload(e.target.files[0]);
            }}
          />
          <button
            className="upload-zone"
            disabled={uploading}
            onClick={() => fileRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              if (e.dataTransfer.files[0]) upload(e.dataTransfer.files[0]);
            }}
          >
            <span className="upload-icon">
              {uploading ? <LoaderCircle className="spin" /> : <Upload />}
            </span>
            <strong>
              {uploading
                ? "Processing your reference…"
                : "Choose a file or drop it here"}
            </strong>
            <span>
              TGML, AUT, PDF, images, CSV, XLSX, DOCX, TXT · up to 12 MB
            </span>
            <small>Stored on the server under your authenticated account</small>
          </button>
          <div className="document-list">
            {p.documents.map((d) => (
              <button
                key={d.id}
                className={d.id === active ? "selected" : ""}
                onClick={() =>
                  run(async () => {
                    setAnalysis(
                      await api(`/projects/${p.id}/files/${d.id}?analysis=1`),
                    );
                    setActive(d.id);
                  })
                }
              >
                <span className="file-icon">
                  <FileText size={20} />
                </span>
                <span>
                  <strong>{d.name}</strong>
                  <small>
                    {d.kind.toUpperCase()} · {fmt(d.size)} · {d.format}
                  </small>
                </span>
                <ChevronRight size={16} />
              </button>
            ))}
          </div>
          <div className="notice">
            PDF text is extracted from up to 50 pages. Image/scanned drawings
            need visual review. CAD, legacy XLS and RAR must be converted.
            Equipment detection is not automatic.
          </div>
        </section>
        <section className="panel reference-preview">
          <div className="panel-heading">
            <div>
              <h2>Reference review</h2>
              <p>
                {active
                  ? p.documents.find((d) => d.id === active)?.name
                  : "Select an uploaded document"}
              </p>
            </div>
            {active && (
              <a
                className="button small"
                href={`/api/projects/${p.id}/files/${active}`}
              >
                <ArrowDownToLine size={13} />
                Original
              </a>
            )}
          </div>
          {analysis ? (
            <>
              <div className="badge">{analysis.format} · processed</div>
              {analysis.note && <div className="notice">{analysis.note}</div>}
              {analysis.format === "Image" && (
                <img
                  className="reference-image"
                  src={`/api/projects/${p.id}/files/${active}/preview`}
                  alt={
                    p.documents.find((d) => d.id === active)?.name ||
                    "Uploaded reference"
                  }
                />
              )}
              {analysis.format === "PDF" && (
                <iframe
                  className="reference-pdf"
                  title="Original PDF reference"
                  src={`/api/projects/${p.id}/files/${active}/preview`}
                />
              )}
              {analysis.text && (
                <pre className="document-text">{analysis.text}</pre>
              )}
              {analysis.sheets && (
                <>
                  <div className="notice">
                    {analysis.sheets.length} sheet(s) available:{" "}
                    {analysis.sheets.map((s) => s.name).join(", ")}. Choose a
                    sheet and map its columns in the I/O workspace.
                  </div>
                  <button className="button" onClick={() => navigate("io")}>
                    Open I/O import <ArrowRight size={14} />
                  </button>
                </>
              )}
              {analysis.format === "TGML" && (
                <button className="button" onClick={() => navigate("library")}>
                  Review extracted components <ArrowRight size={14} />
                </button>
              )}
            </>
          ) : (
            <Empty
              icon={FileText}
              title="Keep the source in view"
              text="Review extracted text, workbook sheets and processing limitations before using a reference."
            />
          )}
        </section>
      </div>
      <section className="panel spaced">
        <div className="panel-heading">
          <div>
            <span className="eyebrow">SCHEMATIC INTERPRETATION</span>
            <h2>Confirm equipment before applying</h2>
            <p>
              Enter your reviewed interpretation of the drawing. Nothing here is
              automatically detected.
            </p>
          </div>
          <button
            className="button small"
            onClick={() =>
              edit((d) => {
                d.schematicReview.push({
                  id: uid(),
                  tag: "",
                  category: "Fan",
                  quantity: 1,
                  note: "",
                });
              })
            }
          >
            <Plus size={14} />
            Add equipment row
          </button>
        </div>
        {p.schematicReview.some(
          (row) => !p.symbols.some((s) => s.category === row.category),
        ) && (
          <div className="notice amber">
            Missing TGML equipment exports:{" "}
            {[
              ...new Set(
                p.schematicReview
                  .filter(
                    (row) =>
                      !p.symbols.some((s) => s.category === row.category),
                  )
                  .map((row) => row.category),
              ),
            ].join(", ")}
            . Upload those equipment components, or correct an imported
            component’s category. The installed Schneider library is not
            available to this website.
          </div>
        )}
        {p.schematicReview.length ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Equipment tag</th>
                  <th>Category</th>
                  <th>Quantity</th>
                  <th>Actual TGML variant</th>
                  <th>Interpretation / source</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {p.schematicReview.map((row) => (
                  <tr key={row.id}>
                    <td>
                      <input
                        aria-label="Interpreted equipment tag"
                        value={row.tag}
                        onChange={(e) =>
                          edit((d) => {
                            d.schematicReview.find(
                              (x) => x.id === row.id,
                            )!.tag = e.target.value;
                          })
                        }
                      />
                    </td>
                    <td>
                      <select
                        value={row.category}
                        onChange={(e) =>
                          edit((d) => {
                            d.schematicReview.find(
                              (x) => x.id === row.id,
                            )!.category = e.target.value;
                          })
                        }
                      >
                        {CATEGORIES.slice(1).map((c) => (
                          <option key={c}>{c}</option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <input
                        type="number"
                        min="1"
                        max="50"
                        value={row.quantity}
                        onChange={(e) =>
                          edit((d) => {
                            d.schematicReview.find(
                              (x) => x.id === row.id,
                            )!.quantity = Number(e.target.value);
                          })
                        }
                      />
                    </td>
                    <td>
                      <select
                        aria-label="Choose TGML variant"
                        value={variants[row.id] || ""}
                        onChange={(e) =>
                          setVariants((v) => ({
                            ...v,
                            [row.id]: e.target.value,
                          }))
                        }
                      >
                        <option value="">Choose uploaded symbol</option>
                        {p.symbols
                          .filter((s) => s.category === row.category)
                          .map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name}
                            </option>
                          ))}
                      </select>
                    </td>
                    <td>
                      <input
                        value={row.note}
                        placeholder="Drawing reference, order, branch…"
                        onChange={(e) =>
                          edit((d) => {
                            d.schematicReview.find(
                              (x) => x.id === row.id,
                            )!.note = e.target.value;
                          })
                        }
                      />
                    </td>
                    <td>
                      <button
                        className="icon-btn"
                        aria-label="Remove interpretation row"
                        onClick={() =>
                          edit((d) => {
                            d.schematicReview = d.schematicReview.filter(
                              (x) => x.id !== row.id,
                            );
                          })
                        }
                      >
                        <X size={15} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="inline-empty">
            Add only equipment confirmed from your schematic, then select a TGML
            variant for each row.
          </div>
        )}
        <div className="panel-bottom">
          <span>
            Applying adds the selected equipment. Review physical connections on
            the canvas.
          </span>
          <button
            className="button primary"
            disabled={
              !p.schematicReview.length ||
              p.schematicReview.some(
                (r) =>
                  !r.tag ||
                  !variants[r.id] ||
                  !p.symbols.some((s) => s.id === variants[r.id]),
              )
            }
            onClick={() => {
              edit((d) => {
                for (const row of d.schematicReview) {
                  const s = d.symbols.find((s) => s.id === variants[row.id])!;
                  for (let n = 0; n < row.quantity; n++)
                    addInstance(
                      d,
                      s,
                      row.quantity === 1 ? row.tag : `${row.tag}-${n + 1}`,
                    );
                }
                d.schematicReview = [];
              });
              setVariants({});
              navigate("design");
              notify("Confirmed equipment added to design");
            }}
          >
            <Check size={14} />
            Apply confirmed equipment
          </button>
        </div>
      </section>
    </>
  );
}
function Empty({
  icon: Icon,
  title,
  text,
}: {
  icon: typeof Blocks;
  title: string;
  text: string;
}) {
  return (
    <div className="empty-state">
      <span className="empty-icon">
        <Icon size={30} />
      </span>
      <h3>{title}</h3>
      <p>{text}</p>
    </div>
  );
}
function Library({
  p,
  edit,
  navigate,
  run,
  refresh,
  save,
  dirty,
}: {
  p: Project;
  edit: Edit;
  navigate: (s: string) => void;
  run: Run;
  refresh: (p: Project) => void;
  save: () => Promise<Project | null>;
  dirty: boolean;
}) {
  const [category, setCategory] = useState("All equipment"),
    [search, setSearch] = useState(""),
    [selected, setSelected] = useState<string | null>(null);
  const symbols = p.symbols.filter(
    (s) =>
      (category === "All equipment" || s.category === category) &&
      s.name.toLowerCase().includes(search.toLowerCase()),
  );
  const s = p.symbols.find((s) => s.id === selected);
  return (
    <>
      <div className="library-tools">
        <div className="category-tabs">
          {CATEGORIES.map((c) => (
            <button
              key={c}
              className={category === c ? "selected" : ""}
              onClick={() => setCategory(c)}
            >
              {c}
              {c === "All equipment" && <span>{p.symbols.length}</span>}
            </button>
          ))}
        </div>
        <div className="search-field">
          <Search size={15} />
          <input
            placeholder="Search your library…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>
      <div className="notice subtle">
        <ShieldCheck size={16} />
        Component XML, nested elements, scripts, bindings and converters are
        retained. Preview rendering is static and may omit TGML-specific
        effects. Dependencies still require EBO review.
      </div>
      {symbols.length ? (
        <div className="symbol-grid">
          {symbols.map((s) => (
            <article className="symbol-card" key={s.id}>
              <button
                className="symbol-image"
                onClick={() => setSelected(s.id)}
              >
                <SymbolPreview p={p} s={s} />
                <span className="badge">{s.category}</span>
              </button>
              <div className="symbol-info">
                <strong>{s.name}</strong>
                <p>
                  {s.bindings.length} bindings · {s.scripts} scripts ·{" "}
                  {s.nested} nested
                </p>
                <div>
                  <button
                    className="text-button"
                    onClick={() => setSelected(s.id)}
                  >
                    Inspect component <ArrowUpRight size={13} />
                  </button>
                  <button
                    className="button small"
                    onClick={() => {
                      edit((d) => addInstance(d, s));
                      navigate("design");
                    }}
                  >
                    <Plus size={14} />
                    Add
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <section className="panel">
          <Empty
            icon={Blocks}
            title={
              p.symbols.length
                ? "No matching components"
                : "Authentic equipment starts with your exports"
            }
            text={
              p.symbols.length
                ? "Try another equipment category or search term."
                : "Upload a TGML file to extract reusable components. No generic substitute equipment is included."
            }
          />
          <div className="center">
            <button
              className="button primary"
              onClick={() => navigate("references")}
            >
              <Upload size={15} />
              Upload TGML reference
            </button>
          </div>
        </section>
      )}
      {s && (
        <div className="modal-backdrop" onClick={() => setSelected(null)}>
          <section
            className="modal symbol-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              className="modal-close icon-btn"
              onClick={() => setSelected(null)}
            >
              <X size={18} />
            </button>
            <span className="eyebrow">IMPORTED COMPONENT</span>
            <h2>{s.name}</h2>
            <div className="large-preview">
              <SymbolPreview p={p} s={s} />
            </div>
            <label>
              Equipment category
              <select
                value={s.category}
                onChange={(e) => {
                  const category = e.target.value;
                  run(async () => {
                    if (dirty) await save();
                    refresh(
                      await api(`/projects/${p.id}/symbols/${s.id}`, {
                        method: "PATCH",
                        body: JSON.stringify({ category }),
                      }),
                    );
                  });
                }}
              >
                {CATEGORIES.slice(1).map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <h3>Available bindings</h3>
            {s.bindings.length ? (
              s.bindings.map((b, n) => (
                <div className="binding-detail" key={n}>
                  <code>{b.name}</code>
                  <span>{b.attribute || "No attribute specified"}</span>
                </div>
              ))
            ) : (
              <p className="muted">
                No Bind elements found inside this component.
              </p>
            )}
            <div className="notice amber">
              {s.scripts} scripts, {s.converters} converters and {s.nested}{" "}
              nested components. Check global functions, external assets,
              cross-component references and animation in EBO. Choosing a parent
              includes its nested subtree.
            </div>
            <button
              className="button primary"
              onClick={() => {
                edit((d) => addInstance(d, s));
                setSelected(null);
                navigate("design");
              }}
            >
              <Plus size={15} />
              Add equipment instance
            </button>
          </section>
        </div>
      )}
    </>
  );
}
const POINT_FIELDS: (keyof Omit<Point, "id">)[] = [
  "tag",
  "name",
  "description",
  "type",
  "units",
  "range",
  "controller",
  "address",
  "path",
  "signal",
];
const LABELS: Record<string, string> = {
  tag: "Equipment tag",
  name: "Point name",
  description: "Description",
  type: "Signal type",
  units: "Units",
  range: "Range",
  controller: "Controller",
  address: "Module / address",
  path: "EBO object path",
  signal: "Equipment signal",
};
function IOPage({
  p,
  edit,
  navigate,
  run,
}: {
  p: Project;
  edit: Edit;
  navigate: (s: string) => void;
  run: Run;
}) {
  const [tab, setTab] = useState("schedule"),
    [source, setSource] = useState(""),
    [analysis, setAnalysis] = useState<Analysis | null>(null),
    [sheet, setSheet] = useState(0),
    [header, setHeader] = useState(0),
    [columns, setColumns] = useState<Record<string, string>>({}),
    [importOpen, setImportOpen] = useState(false),
    [search, setSearch] = useState("");
  const rows = analysis?.sheets?.[sheet]?.rows || [],
    headers = rows[header] || [],
    docs = p.documents.filter((d) => ["CSV", "Excel"].includes(d.format));
  const importRows = () => {
    const imported = rows
      .slice(header + 1)
      .filter((r) => r.some((c) => String(c ?? "").trim()))
      .map((row) => {
        const pt = emptyPoint();
        for (const k of POINT_FIELDS) {
          const col = columns[k];
          if (col !== undefined && col !== "")
            pt[k] = String(row[Number(col)] ?? "").trim();
        }
        const type = pt.type.toUpperCase();
        pt.type = ["AI", "AO", "DI", "DO"].includes(type)
          ? type
          : type === "NETWORK"
            ? "Network"
            : type === "SOFTWARE"
              ? "Software"
              : "";
        return pt;
      });
    edit((d) => {
      d.points.push(...imported);
    });
    setImportOpen(false);
  };
  const suggest = () =>
    edit((d) => {
      for (const i of d.instances) {
        const s = d.symbols.find((s) => s.id === i.symbolId);
        for (const b of s?.bindings || []) {
          if (i.mappings[b.name]) continue;
          const norm = (v: string) => v.toLowerCase().replace(/[^a-z0-9]/g, "");
          const matches = d.points.filter(
            (pt) =>
              pt.tag === i.tag &&
              (norm(pt.signal) === norm(b.name) ||
                norm(pt.name) === norm(b.name)),
          );
          if (matches.length === 1) i.mappings[b.name] = matches[0].id;
        }
      }
    });
  return (
    <>
      <div className="stats-row">
        <Stat
          label="Actual I/O points"
          value={p.points.length}
          icon={GitBranch}
        />
        <Stat
          label="Equipment instances"
          value={p.instances.length}
          icon={Blocks}
        />
        <Stat
          label="Bindings mapped"
          value={p.instances.reduce(
            (n, i) => n + Object.values(i.mappings).filter(Boolean).length,
            0,
          )}
          icon={CheckCircle2}
        />
        <Stat
          label="Bindings available"
          value={p.instances.reduce(
            (n, i) =>
              n +
              (p.symbols.find((s) => s.id === i.symbolId)?.bindings.length ||
                0),
            0,
          )}
          icon={Zap}
        />
      </div>
      <section className="panel">
        <div className="panel-heading">
          <div className="segmented">
            <button
              className={tab === "schedule" ? "selected" : ""}
              onClick={() => setTab("schedule")}
            >
              Point schedule
            </button>
            <button
              className={tab === "bindings" ? "selected" : ""}
              onClick={() => setTab("bindings")}
            >
              Instance bindings
            </button>
          </div>
          <div className="row-actions">
            {tab === "schedule" ? (
              <>
                <button
                  className="button small"
                  onClick={() =>
                    edit((d) => {
                      d.points.push(emptyPoint());
                    })
                  }
                >
                  <Plus size={14} />
                  Add point
                </button>
                <button
                  className="button primary small"
                  onClick={() => setImportOpen(!importOpen)}
                >
                  <Upload size={14} />
                  Import spreadsheet
                </button>
              </>
            ) : (
              <button className="button small" onClick={suggest}>
                <Sparkles size={14} />
                Suggest exact matches
              </button>
            )}
          </div>
        </div>
        {importOpen && (
          <div className="import-panel">
            <h3>Review the sheet and map columns</h3>
            <div className="form-grid three">
              <label>
                Uploaded spreadsheet
                <select
                  value={source}
                  onChange={(e) => {
                    setSource(e.target.value);
                    setColumns({});
                    setSheet(0);
                    setHeader(0);
                    if (e.target.value)
                      run(async () => {
                        setAnalysis(
                          await api(
                            `/projects/${p.id}/files/${e.target.value}?analysis=1`,
                          ),
                        );
                      });
                    else setAnalysis(null);
                  }}
                >
                  <option value="">Choose a file</option>
                  {docs.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Sheet
                <select
                  value={sheet}
                  onChange={(e) => {
                    setSheet(Number(e.target.value));
                    setColumns({});
                    setHeader(0);
                  }}
                >
                  {analysis?.sheets?.map((s, n) => (
                    <option key={n} value={n}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Header row
                <input
                  type="number"
                  min="1"
                  max={rows.length || 1}
                  value={header + 1}
                  onChange={(e) => {
                    setHeader(Math.max(0, Number(e.target.value) - 1));
                    setColumns({});
                  }}
                />
              </label>
            </div>
            {headers.length > 0 && (
              <>
                <div className="form-grid three">
                  {POINT_FIELDS.map((k) => (
                    <label key={k}>
                      {LABELS[k]}
                      {k === "name" ? " *" : ""}
                      <select
                        value={columns[k] ?? ""}
                        onChange={(e) =>
                          setColumns((c) => ({ ...c, [k]: e.target.value }))
                        }
                      >
                        <option value="">Not mapped</option>
                        {headers.map((h, n) => (
                          <option value={n} key={n}>
                            {n + 1}. {h || "(blank)"}
                          </option>
                        ))}
                      </select>
                    </label>
                  ))}
                </div>
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        {headers.map((h, n) => (
                          <th key={n}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {rows.slice(header + 1, header + 4).map((r, n) => (
                        <tr key={n}>
                          {headers.map((_, j) => (
                            <td key={j}>{r[j]}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="panel-bottom">
                  <span>
                    {Math.max(0, rows.length - header - 1)} source rows · names
                    preserved · no addresses inferred
                  </span>
                  <button
                    className="button primary small"
                    disabled={columns.name === undefined || columns.name === ""}
                    onClick={importRows}
                  >
                    Import mapped rows
                  </button>
                </div>
              </>
            )}
            {!docs.length && (
              <div className="notice">
                Upload your CSV or XLSX first.{" "}
                <button
                  className="text-button"
                  onClick={() => navigate("references")}
                >
                  Open references <ArrowRight size={12} />
                </button>
              </div>
            )}
          </div>
        )}
        {tab === "schedule" ? (
          <>
            <div className="search-field schedule-search">
              <Search size={15} />
              <input
                placeholder="Filter points by name or equipment…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            {p.points.length ? (
              <div className="table-wrap io-table">
                <table>
                  <thead>
                    <tr>
                      <th>#</th>
                      {POINT_FIELDS.map((k) => (
                        <th key={k}>{LABELS[k]}</th>
                      ))}
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {p.points
                      .filter((pt) =>
                        (pt.name + " " + pt.tag)
                          .toLowerCase()
                          .includes(search.toLowerCase()),
                      )
                      .map((pt, n) => (
                        <tr key={pt.id}>
                          <td className="row-number">{n + 1}</td>
                          {POINT_FIELDS.map((k) => (
                            <td key={k}>
                              {k === "type" ? (
                                <select
                                  value={pt.type}
                                  onChange={(e) =>
                                    edit((d) => {
                                      d.points.find(
                                        (x) => x.id === pt.id,
                                      )!.type = e.target.value;
                                    })
                                  }
                                >
                                  {TYPES.map((t) => (
                                    <option key={t}>{t}</option>
                                  ))}
                                </select>
                              ) : (
                                <input
                                  aria-label={`${LABELS[k]} row ${n + 1}`}
                                  value={pt[k]}
                                  onChange={(e) =>
                                    edit((d) => {
                                      d.points.find((x) => x.id === pt.id)![k] =
                                        e.target.value;
                                    })
                                  }
                                />
                              )}
                            </td>
                          ))}
                          <td>
                            <button
                              className="icon-btn danger"
                              title="Remove point"
                              onClick={() =>
                                edit((d) => {
                                  d.points = d.points.filter(
                                    (x) => x.id !== pt.id,
                                  );
                                  d.instances.forEach((i) =>
                                    Object.keys(i.mappings).forEach((k) => {
                                      if (i.mappings[k] === pt.id)
                                        delete i.mappings[k];
                                    }),
                                  );
                                  d.sequenceApproved = false;
                                })
                              }
                            >
                              <Trash2 size={14} />
                            </button>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <Empty
                icon={GitBranch}
                title="Your point names belong here"
                text="Import your actual I/O schedule and map its columns, or enter points manually. No physical addresses are invented."
              />
            )}
          </>
        ) : (
          <>
            {p.instances.length ? (
              p.instances.map((i) => {
                const s = p.symbols.find((s) => s.id === i.symbolId);
                return (
                  <div className="binding-group" key={i.id}>
                    <div>
                      <span className="equipment-tag">{i.tag}</span>
                      <strong>{s?.name}</strong>
                      <small>Independent instance mapping</small>
                    </div>
                    {s?.bindings.length ? (
                      s.bindings.map((b, n) => (
                        <div className="binding-row" key={n}>
                          <code>{b.name}</code>
                          <ArrowRight size={15} />
                          <select
                            aria-label={`${i.tag} ${b.name} mapping`}
                            value={i.mappings[b.name] || ""}
                            onChange={(e) =>
                              edit((d) => {
                                d.instances.find(
                                  (x) => x.id === i.id,
                                )!.mappings[b.name] = e.target.value;
                              })
                            }
                          >
                            <option value="">
                              Unmapped — choose actual point
                            </option>
                            {p.points.map((pt) => (
                              <option key={pt.id} value={pt.id}>
                                {pt.name} · {pt.type || "?"} ·{" "}
                                {pt.tag || "no tag"}
                              </option>
                            ))}
                          </select>
                          <select
                            aria-label="Expected signal type"
                            value={i.expectedTypes?.[b.name] || ""}
                            onChange={(e) =>
                              edit((d) => {
                                const inst = d.instances.find(
                                  (x) => x.id === i.id,
                                )!;
                                inst.expectedTypes = {
                                  ...inst.expectedTypes,
                                  [b.name]: e.target.value,
                                };
                              })
                            }
                          >
                            <option value="">Expected type: unspecified</option>
                            {TYPES.filter(Boolean).map((t) => (
                              <option key={t} value={t}>
                                Expected {t}
                              </option>
                            ))}
                          </select>
                        </div>
                      ))
                    ) : (
                      <p className="muted">
                        No Bind elements in this component.
                      </p>
                    )}
                  </div>
                );
              })
            ) : (
              <Empty
                icon={Blocks}
                title="Select equipment first"
                text="Each selected TGML component will expose its own bindings here. Adding the same symbol twice creates independent mappings."
              />
            )}
            <div className="notice">
              Suggestions match equipment tags and exact normalized signal names
              only. Review every suggestion, expected signal type and EBO object
              path. Missing feedback and interlocks must be identified from your
              SOP.
            </div>
          </>
        )}
      </section>
    </>
  );
}
function Stat({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: number;
  icon: typeof Blocks;
}) {
  return (
    <div className="stat">
      <span>
        {label}
        <Icon size={17} />
      </span>
      <strong>{String(value).padStart(2, "0")}</strong>
    </div>
  );
}
function Sequence({ p, edit }: { p: Project; edit: Edit }) {
  const [tab, setTab] = useState("sequence"),
    [section, setSection] = useState(Object.keys(p.sequence)[0]);
  const [question, setQuestion] = useState("");
  const active = section in p.sequence ? section : Object.keys(p.sequence)[0];
  const pointSelect = (
    value: string,
    change: (v: string) => void,
    label: string,
  ) => (
    <label>
      {label}
      <select value={value} onChange={(e) => change(e.target.value)}>
        <option value="">Choose actual point</option>
        {p.points.map((pt) => (
          <option key={pt.id} value={pt.id}>
            {pt.name} · {pt.type || "?"}
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <>
      <div className="notice amber">
        <CircleHelp size={17} />
        The brief reports unresolved damper percentages, feedback references and
        fan scope. These remain open until you confirm the source requirements.
      </div>
      <section className="panel spaced">
        <div className="panel-heading">
          <div className="segmented">
            {[
              ["sequence", "Operating sequence"],
              ["logic", "Rules & PID loops"],
              ["questions", "Open requirements"],
            ].map(([id, label]) => (
              <button
                key={id}
                className={tab === id ? "selected" : ""}
                onClick={() => setTab(id)}
              >
                {label}
                {id === "questions" && (
                  <span>
                    {p.openQuestions.filter((q) => !q.resolved).length}
                  </span>
                )}
              </button>
            ))}
          </div>
          <span
            className={
              "badge " + (p.sequenceApproved ? "green" : "amber-badge")
            }
          >
            {p.sequenceApproved ? (
              <CheckCircle2 size={13} />
            ) : (
              <Clock3 size={13} />
            )}{" "}
            {p.sequenceApproved ? "Engineer approved" : "Needs review"}
          </span>
        </div>
        {tab === "sequence" && (
          <div className="sequence-workspace">
            <aside>
              {Object.entries(p.sequence).map(([s, text], n) => (
                <button
                  className={active === s ? "selected" : ""}
                  key={s}
                  onClick={() => setSection(s)}
                >
                  <span>{String(n + 1).padStart(2, "0")}</span>
                  {s}
                  {text.trim() && <Check size={13} />}
                </button>
              ))}
            </aside>
            <div className="sequence-editor">
              <span className="eyebrow">
                EDITABLE REQUIREMENTS /{" "}
                {String(Object.keys(p.sequence).indexOf(active) + 1).padStart(
                  2,
                  "0",
                )}
              </span>
              <h2>{active}</h2>
              <p>
                Record behavior, interlocks, limits and source references.
                Physical equipment order does not define operating logic.
              </p>
              <textarea
                aria-label={`${active} sequence`}
                placeholder={`Describe ${active.toLowerCase()} requirements from your SOP…\n\nInclude the source, required feedback, timeouts and unresolved assumptions.`}
                value={p.sequence[active]}
                onChange={(e) =>
                  edit((d) => {
                    d.sequence[active] = e.target.value;
                    d.sequenceApproved = false;
                  })
                }
              />
              <div className="notice">
                Source: engineer edit. You can ask the assistant to propose
                changes after uploading your SOP. Its suggestions require
                explicit review.
              </div>
            </div>
          </div>
        )}
        {tab === "logic" && (
          <div className="logic-editor">
            <div className="panel-heading">
              <div>
                <h2>Control rules</h2>
                <p>
                  Explicit input, condition, output and delay. Rules form a
                  review plan, not native compiled EBO code.
                </p>
              </div>
              <button
                className="button small"
                onClick={() =>
                  edit((d) => {
                    d.rules.push({
                      id: uid(),
                      label: "New control rule",
                      state: "Startup",
                      input: "",
                      op: "=",
                      threshold: "1",
                      output: "",
                      value: "1",
                      delay: "0",
                      source: "User edit — confirm against SOP",
                      approved: false,
                    });
                    d.sequenceApproved = false;
                  })
                }
              >
                <Plus size={14} />
                Add rule
              </button>
            </div>
            {p.rules.map((r) => {
              const change = (k: keyof Rule, v: string | boolean) =>
                edit((d) => {
                  Object.assign(
                    d.rules.find((x) => x.id === r.id)!,
                    {
                      [k]: v,
                      ...(k !== "approved" ? { approved: false } : {}),
                    },
                  );
                  d.sequenceApproved = false;
                });
              return (
                <div className="logic-card" key={r.id}>
                  <div className="logic-card-heading">
                    <input
                      aria-label="Rule name"
                      value={r.label}
                      onChange={(e) => change("label", e.target.value)}
                    />
                    <button
                      className="icon-btn danger"
                      onClick={() =>
                        edit((d) => {
                          d.rules = d.rules.filter((x) => x.id !== r.id);
                          d.sequenceApproved = false;
                        })
                      }
                      title="Remove rule"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                  <div className="form-grid three">
                    <label>
                      Operating state
                      <select
                        value={r.state}
                        onChange={(e) => change("state", e.target.value)}
                      >
                        {Object.keys(p.sequence).map((s) => (
                          <option key={s}>{s}</option>
                        ))}
                      </select>
                    </label>
                    {pointSelect(
                      r.input,
                      (v) => change("input", v),
                      "Input point",
                    )}
                    <label>
                      Condition
                      <div className="inline-inputs">
                        <select
                          value={r.op}
                          onChange={(e) => change("op", e.target.value)}
                        >
                          {["=", "!=", ">", "<", ">=", "<="].map((op) => (
                            <option key={op}>{op}</option>
                          ))}
                        </select>
                        <input
                          aria-label="Condition value"
                          value={r.threshold}
                          onChange={(e) => change("threshold", e.target.value)}
                        />
                      </div>
                    </label>
                    {pointSelect(
                      r.output,
                      (v) => change("output", v),
                      "Output point",
                    )}
                    <label>
                      Output value
                      <input
                        value={r.value}
                        onChange={(e) => change("value", e.target.value)}
                      />
                    </label>
                    <label>
                      Delay (seconds)
                      <input
                        type="number"
                        min="0"
                        value={r.delay}
                        onChange={(e) => change("delay", e.target.value)}
                      />
                    </label>
                  </div>
                  <label>
                    Requirement source
                    <input
                      value={r.source}
                      onChange={(e) => change("source", e.target.value)}
                    />
                  </label>
                  <label className="checkbox">
                    <input
                      type="checkbox"
                      checked={r.approved}
                      onChange={(e) => change("approved", e.target.checked)}
                    />
                    I reviewed this rule against its source
                  </label>
                </div>
              );
            })}
            <div className="panel-heading">
              <div>
                <h2>Modulating / PID control</h2>
                <p>
                  Choose the specified process variable and actual modulating
                  actuator. Gains and limits require engineering review.
                </p>
              </div>
              <button
                className="button small"
                onClick={() =>
                  edit((d) => {
                    d.loops.push({
                      id: uid(),
                      label: "New PID loop",
                      pv: "",
                      actuator: "",
                      setpoint: "",
                      kp: "",
                      ki: "",
                      kd: "",
                      min: "",
                      max: "",
                      source: "User edit — parameters not supplied",
                      approved: false,
                    });
                    d.sequenceApproved = false;
                  })
                }
              >
                <Plus size={14} />
                Add PID loop
              </button>
            </div>
            {p.loops.map((l) => {
              const change = (k: keyof Loop, v: string | boolean) =>
                edit((d) => {
                  Object.assign(
                    d.loops.find((x) => x.id === l.id)!,
                    {
                      [k]: v,
                      ...(k !== "approved" ? { approved: false } : {}),
                    },
                  );
                  d.sequenceApproved = false;
                });
              return (
                <div className="logic-card" key={l.id}>
                  <div className="logic-card-heading">
                    <input
                      aria-label="PID loop name"
                      value={l.label}
                      onChange={(e) => change("label", e.target.value)}
                    />
                    <button
                      className="icon-btn danger"
                      title="Remove PID loop"
                      onClick={() =>
                        edit((d) => {
                          d.loops = d.loops.filter((x) => x.id !== l.id);
                          d.sequenceApproved = false;
                        })
                      }
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                  <div className="form-grid three">
                    {pointSelect(
                      l.pv,
                      (v) => change("pv", v),
                      "Process variable",
                    )}
                    {pointSelect(
                      l.actuator,
                      (v) => change("actuator", v),
                      "Modulating actuator",
                    )}
                    {(
                      ["setpoint", "kp", "ki", "kd", "min", "max"] as const
                    ).map((k) => (
                      <label key={k}>
                        {
                          {
                            setpoint: "Setpoint",
                            kp: "Proportional gain",
                            ki: "Integral gain",
                            kd: "Derivative gain",
                            min: "Minimum output",
                            max: "Maximum output",
                          }[k]
                        }
                        <input
                          type="number"
                          value={l[k]}
                          onChange={(e) => change(k, e.target.value)}
                        />
                      </label>
                    ))}
                  </div>
                  <label>
                    Requirement source
                    <input
                      value={l.source}
                      onChange={(e) => change("source", e.target.value)}
                    />
                  </label>
                  <label className="checkbox">
                    <input
                      type="checkbox"
                      checked={l.approved}
                      onChange={(e) => change("approved", e.target.checked)}
                    />
                    I reviewed the variable, actuator, gains and limits
                  </label>
                </div>
              );
            })}
            {!p.rules.length && !p.loops.length && (
              <Empty
                icon={Workflow}
                title="Define the approved behavior"
                text="Add actual control rules and PID loops based on your sequence. No reference program is copied or inferred from the drawing."
              />
            )}
          </div>
        )}
        {tab === "questions" && (
          <div className="questions-editor">
            {p.openQuestions.map((q) => (
              <div
                className={"question " + (q.resolved ? "resolved" : "")}
                key={q.id}
              >
                <label className="checkbox">
                  <input
                    type="checkbox"
                    checked={q.resolved}
                    onChange={(e) =>
                      edit((d) => {
                        d.openQuestions.find((x) => x.id === q.id)!.resolved =
                          e.target.checked;
                        d.sequenceApproved = false;
                      })
                    }
                  />
                  <span>
                    <strong>{q.text}</strong>
                    <small>{q.source}</small>
                  </span>
                </label>
                <button
                  className="icon-btn"
                  title="Remove requirement"
                  onClick={() =>
                    edit((d) => {
                      d.openQuestions = d.openQuestions.filter(
                        (x) => x.id !== q.id,
                      );
                      d.sequenceApproved = false;
                    })
                  }
                >
                  <X size={14} />
                </button>
              </div>
            ))}
            <div className="inline-inputs">
              <input
                placeholder="Record a missing requirement or engineering assumption…"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
              />
              <button
                className="button"
                disabled={!question.trim()}
                onClick={() => {
                  edit((d) => {
                    d.openQuestions.push({
                      id: uid(),
                      text: question,
                      source: "User edit",
                      resolved: false,
                    });
                    d.sequenceApproved = false;
                  });
                  setQuestion("");
                }}
              >
                <Plus size={15} />
                Add
              </button>
            </div>
            <label className="spaced">
              Engineering notes & resolution record
              <textarea
                value={p.notes}
                placeholder="Record source references, decisions and support points here…"
                onChange={(e) =>
                  edit((d) => {
                    d.notes = e.target.value;
                  })
                }
              />
            </label>
          </div>
        )}
        <div className="panel-bottom">
          <span>
            Approval is recorded as an engineering review, not an EBO
            compilation result.
          </span>
          <label className="checkbox">
            <input
              type="checkbox"
              checked={p.sequenceApproved}
              onChange={(e) =>
                edit((d) => {
                  d.sequenceApproved = e.target.checked;
                })
              }
            />
            Approve current sequence & logic
          </label>
        </div>
      </section>
    </>
  );
}
function Assistant({
  p,
  status,
  save,
  dirty,
  run,
  refresh,
}: {
  p: Project;
  status: Status;
  save: () => Promise<Project | null>;
  dirty: boolean;
  run: Run;
  refresh: (p: Project) => void;
}) {
  const [message, setMessage] = useState(""),
    [proposal, setProposal] = useState<Proposal | null>(null),
    [processing, setProcessing] = useState(false),
    [applied, setApplied] = useState(false);
  const send = () =>
    run(async () => {
      setProcessing(true);
      try {
        if (dirty) await save();
        setProposal(
          await api(`/projects/${p.id}/assistant`, {
            method: "POST",
            body: JSON.stringify({ message }),
          }),
        );
        setApplied(false);
      } finally {
        setProcessing(false);
      }
    }, "Analyzing project");
  return (
    <div className="assistant-layout">
      <section className="panel assistant-panel">
        <div className="assistant-heading">
          <span className="ai-icon">
            <Sparkles size={24} />
          </span>
          <div>
            <h2>Your engineering copilot</h2>
            <span
              className={
                "connection-state " +
                (status.assistant.connected ? "connected" : "")
              }
            >
              <span />
              {status.assistant.connected
                ? "Server key configured · connection untested"
                : "Disconnected · server API key required"}
            </span>
          </div>
        </div>
        <div className="notice">
          This is a separate API assistant. It does not share this Codex/ChatGPT
          conversation or its memory. Uploaded project text is included in
          requests; image analysis and live documentation search are not
          implemented.
        </div>
        {!proposal ? (
          <div className="assistant-intro">
            <Sparkles size={38} />
            <h2>Ground the answer in your project.</h2>
            <p>
              Review operating requirements, identify contradictions and propose
              sequence edits with sources and assumptions.
            </p>
            <div className="suggestion-grid">
              {[
                "Identify missing feedback and interlock requirements.",
                "Review the sequence for contradictions.",
                "Propose startup requirements for the selected equipment.",
                "Explain the unresolved damper requirements.",
              ].map((q) => (
                <button key={q} onClick={() => setMessage(q)}>
                  {q}
                  <ArrowUpRight size={14} />
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="proposal">
            <span className="eyebrow">AI PROPOSAL / REVIEW REQUIRED</span>
            <h3>{proposal.summary}</h3>
            <h4>Sources</h4>
            <ul>
              {proposal.sources.map((s, n) => (
                <li key={n}>{s}</li>
              ))}
            </ul>
            <h4>Engineering assumptions</h4>
            {proposal.assumptions.length ? (
              <ul>
                {proposal.assumptions.map((s, n) => (
                  <li key={n}>{s}</li>
                ))}
              </ul>
            ) : (
              <p>None declared by the model. Review the source evidence.</p>
            )}
            {proposal.changes.map((c, n) => (
              <div className="proposal-change" key={n}>
                <strong>{c.section}</strong>
                <div className="form-grid">
                  <div>
                    <small>CURRENT</small>
                    <pre>{p.sequence[c.section] || "Not specified"}</pre>
                  </div>
                  <div>
                    <small>PROPOSED</small>
                    <pre>{c.text}</pre>
                  </div>
                </div>
              </div>
            ))}
            {proposal.questions.length > 0 && (
              <>
                <h4>Unresolved questions</h4>
                <ul>
                  {proposal.questions.map((s, n) => (
                    <li key={n}>{s}</li>
                  ))}
                </ul>
              </>
            )}
            <div className="row-actions">
              <button className="button" onClick={() => setProposal(null)}>
                Discard proposal
              </button>
              <button
                className="button primary"
                disabled={
                  applied ||
                  (!proposal.changes.length && !proposal.questions.length)
                }
                onClick={() =>
                  run(async () => {
                    if (dirty) await save();
                    refresh(
                      await api(`/projects/${p.id}/assistant/apply`, {
                        method: "POST",
                        body: JSON.stringify(proposal),
                      }),
                    );
                    setApplied(true);
                  })
                }
              >
                <Check size={14} />
                {applied
                  ? "Applied · revision saved"
                  : "Apply reviewed changes"}
              </button>
            </div>
          </div>
        )}
        <div className="assistant-composer">
          <textarea
            aria-label="Assistant request"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder={
              status.assistant.connected
                ? "Ask about your project or request a sequence change…"
                : "Configure a server API key to enable project analysis…"
            }
          />
          <div>
            <span>
              <LockKeyhole size={12} />
              Server-side connection · changes require review
            </span>
            <button
              className="button primary small"
              disabled={
                !status.assistant.connected || processing || !message.trim()
              }
              onClick={send}
            >
              {processing ? (
                <LoaderCircle className="spin" size={14} />
              ) : (
                <ArrowRight size={14} />
              )}{" "}
              {processing ? "Analyzing" : "Send request"}
            </button>
          </div>
        </div>
      </section>
      <aside className="panel assistant-context">
        <span className="eyebrow">PROJECT CONTEXT</span>
        <h3>Connected to your work</h3>
        {[
          ["References", p.documents.length],
          ["Selected equipment", p.instances.length],
          ["I/O points", p.points.length],
          [
            "Sequence sections",
            Object.values(p.sequence).filter(Boolean).length,
          ],
        ].map(([label, count]) => (
          <div key={label}>
            <span>{label}</span>
            <strong>{count}</strong>
          </div>
        ))}
        <hr />
        <h4>Connection requirements</h4>
        <p>
          Set <code>OPENAI_API_KEY</code> in your hosting provider’s secure
          server environment. Optional: <code>OPENAI_MODEL</code>.
        </p>
        <p>
          Never put credentials in the browser or project files. Restart the
          server after configuration.
        </p>
        <a
          className="text-button"
          href="https://ecostruxure-building-help.se.com/"
          target="_blank"
          rel="noreferrer"
        >
          Official EBO documentation <ArrowUpRight size={13} />
        </a>
        <small>
          Documentation opens separately. No automated search or authenticated
          tools for this chat are configured.
        </small>
      </aside>
    </div>
  );
}
function Validation({
  p,
  save,
  dirty,
  run,
}: {
  p: Project;
  save: () => Promise<Project | null>;
  dirty: boolean;
  run: Run;
}) {
  const [report, setReport] = useState<Report | null>(null),
    [filter, setFilter] = useState("all");
  const validate = () =>
    run(async () => {
      if (dirty) await save();
      setReport(await api(`/projects/${p.id}/validation`));
    }, "Validating");
  useEffect(() => {
    validate();
  }, []);
  return (
    <>
      <div className="validation-stages">
        {[
          {
            n: "01",
            title: "Generate files",
            text: "TGML, schedule, SOP, project and block plan",
            status: "Available",
            icon: ArrowDownToLine,
          },
          {
            n: "02",
            title: "Structural review",
            text: "Mappings, types, rules and open requirements",
            status: report
              ? `${report.errors} errors · ${report.warnings} warnings`
              : "Run check",
            icon: ClipboardCheck,
          },
          {
            n: "03",
            title: "EBO import & compile",
            text: `Target ${p.version} / ${p.controller}`,
            status: "Not tested",
            icon: Blocks,
          },
          {
            n: "04",
            title: "Simulation & commissioning",
            text: "Behavior, safety interfaces and site checks",
            status: "Pending",
            icon: Activity,
          },
        ].map((s) => (
          <div className="validation-stage" key={s.n}>
            <span>
              {s.n}
              <s.icon size={18} />
            </span>
            <h3>{s.title}</h3>
            <p>{s.text}</p>
            <strong className="badge">{s.status}</strong>
          </div>
        ))}
      </div>
      <div className="two-col validation-columns">
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2>Validation report</h2>
              <p>
                {report
                  ? "Checked " + new Date(report.checkedAt).toLocaleString()
                  : "Check the current saved design"}
              </p>
            </div>
            <button className="button small" onClick={validate}>
              <ClipboardCheck size={14} />
              Run checks
            </button>
          </div>
          <div className="category-tabs report-tabs">
            {["all", "error", "warning", "pending"].map((f) => (
              <button
                className={filter === f ? "selected" : ""}
                key={f}
                onClick={() => setFilter(f)}
              >
                {f === "all"
                  ? "All findings"
                  : f === "pending"
                    ? "Pending tests"
                    : f + "s"}
              </button>
            ))}
          </div>
          {dirty && (
            <div className="notice amber">
              Unsaved edits exist. Run checks again to validate the current
              design.
            </div>
          )}
          <div className="findings">
            {report?.issues
              .filter((i) => filter === "all" || i.severity === filter)
              .map((i, n) => (
                <div className={"finding " + i.severity} key={n}>
                  <span>
                    {i.severity === "error" ? (
                      <CircleHelp size={17} />
                    ) : i.severity === "warning" ? (
                      <CircleHelp size={17} />
                    ) : (
                      <Clock3 size={17} />
                    )}
                  </span>
                  <div>
                    <small>
                      {i.area} · {i.severity}
                    </small>
                    <p>{i.message}</p>
                  </div>
                </div>
              ))}
          </div>
        </section>
        <aside className="panel export-panel">
          <span className="eyebrow">REVIEW PACKAGE</span>
          <h2>Take the design forward</h2>
          <p>
            Download editable engineering artifacts with the current limitations
            included.
          </p>
          <ul className="export-files">
            {[
              ["graphic.tgml", "Selected authentic component subtrees"],
              ["binding-schedule.csv", "Instance-local mapping schedule"],
              ["sequence.md", "Editable operating requirements"],
              ["function-block-plan.json", "Engineering plan · not native AUT"],
              ["validation.json", "Structural findings & pending checks"],
              ["project.json", "Complete saved project configuration"],
              [
                "EBO-IMPORT-CHECKLIST.md",
                "Concrete import & verification steps",
              ],
            ].map(([name, desc]) => (
              <li key={name}>
                <FileText size={16} />
                <span>
                  <strong>{name}</strong>
                  <small>{desc}</small>
                </span>
                <Check size={13} />
              </li>
            ))}
          </ul>
          <div className="notice amber">
            This package is a design review export. No verified AUT serializer
            or EBO compiler is available. Resolve errors before implementing or
            commissioning the design.
          </div>
          <button
            className="button primary"
            onClick={() =>
              run(async () => {
                if (dirty) await save();
                const res = await fetch(`/api/projects/${p.id}/export`);
                if (!res.ok)
                  throw Error((await res.json()).error || "Export failed");
                const url = URL.createObjectURL(await res.blob());
                const a = document.createElement("a");
                a.href = url;
                a.download = "ebo-review-package.zip";
                a.click();
                setTimeout(() => URL.revokeObjectURL(url), 1000);
              }, "Generating export")
            }
          >
            <ArrowDownToLine size={16} />
            Download review package
          </button>
          <small className="muted">
            Original uploaded references stay on the server and can be
            downloaded individually.
          </small>
        </aside>
      </div>
    </>
  );
}
