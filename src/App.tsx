import { useState } from 'react';

type View = 'home' | 'project' | 'layers' | 'rules' | 'export' | 'settings';

export function App(): JSX.Element {
  const [view, setView] = useState<View>('home');
  return (
    <div className="app">
      <aside className="sidebar">
        <h1>NFT Forge</h1>
        <NavItem v="home"     active={view} onClick={setView}>Home</NavItem>
        <NavItem v="project"  active={view} onClick={setView}>Project</NavItem>
        <NavItem v="layers"   active={view} onClick={setView}>Layers</NavItem>
        <NavItem v="rules"    active={view} onClick={setView}>Rules</NavItem>
        <NavItem v="export"   active={view} onClick={setView}>Export</NavItem>
        <NavItem v="settings" active={view} onClick={setView}>Settings</NavItem>
      </aside>
      <main className="main">
        {view === 'home' && <HomeView />}
        {view === 'project' && <ProjectView />}
        {view === 'layers' && <LayersView />}
        {view === 'rules' && <RulesView />}
        {view === 'export' && <ExportView />}
        {view === 'settings' && <SettingsView />}
      </main>
    </div>
  );
}

function NavItem(props: {
  v: View; active: View; onClick: (v: View) => void; children: React.ReactNode;
}): JSX.Element {
  return (
    <button
      className={props.active === props.v ? 'active' : ''}
      onClick={() => props.onClick(props.v)}
    >{props.children}</button>
  );
}

function HomeView(): JSX.Element {
  return (
    <>
      <h2>Welcome</h2>
      <p className="muted">
        NFT Forge generates NFT collections with AI, organizes them as clean
        reusable layers, and exports a folder ready for LaunchMyNFT.
      </p>
      <div className="card">
        <h3>Get started</h3>
        <p>The current build ships the core engine and CLI. The desktop UI
           wires up the same operations as the CLI through Tauri IPC.</p>
        <p>Try the CLI first:</p>
        <pre><code>npm run cli -- validate --project ./examples/demo-project</code></pre>
      </div>
    </>
  );
}

function ProjectView(): JSX.Element {
  return (
    <>
      <h2>Project</h2>
      <p className="muted">Create or open a project file. Project files live next to your assets folder.</p>
      <div className="card">
        <div className="row">
          <button className="primary">New project…</button>
          <button>Open project…</button>
        </div>
      </div>
    </>
  );
}

function LayersView(): JSX.Element {
  return (
    <>
      <h2>Layers</h2>
      <p className="muted">
        Each category contains rarity tiers (folders) which contain variant PNGs.
        Drag PNGs in or generate variants with AI.
      </p>
      <div className="card">
        <em>Open a project to manage layers.</em>
      </div>
    </>
  );
}

function RulesView(): JSX.Element {
  return (
    <>
      <h2>Rules</h2>
      <p className="muted">
        Conflicts, requires, and max-usage rules. The engine enforces these for
        every token and refuses to export if rules are inconsistent.
      </p>
      <div className="card"><em>Open a project to edit rules.</em></div>
    </>
  );
}

function ExportView(): JSX.Element {
  return (
    <>
      <h2>Export</h2>
      <div className="card">
        <h3>LaunchMyNFT (default)</h3>
        <p>Writes the folder structure LaunchMyNFT consumes:</p>
        <pre><code>{'<Collection>/<Trait>/<Rarity>/<file>.png'}</code></pre>
        <button className="primary">Export to LaunchMyNFT folder…</button>
      </div>
      <div className="card">
        <h3>Local rendering</h3>
        <p>Renders the full collection locally with deterministic DNA, metadata, and a stats report.</p>
        <button>Render locally…</button>
      </div>
    </>
  );
}

function SettingsView(): JSX.Element {
  return (
    <>
      <h2>Settings</h2>
      <div className="card">
        <h3>OpenAI</h3>
        <p className="muted">
          Your API key is stored in the OS keychain (Keychain on macOS,
          Credential Manager on Windows). It is never written to project files.
        </p>
        <div className="kv">
          <label>API key</label>
          <input type="password" placeholder="sk-…" autoComplete="off" />
        </div>
      </div>
    </>
  );
}
