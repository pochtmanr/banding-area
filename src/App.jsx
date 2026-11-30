import { Component, Suspense, lazy, useEffect, useState } from "react";
import { t, useT } from "./i18n/index.js";
import Shell from "./ui/Shell.jsx";
import PrintView from "./ui/PrintView.jsx";
import { useStore } from "./state/store.js";
import { bootFailed, hasWebGL, loadScene, markBoot } from "./ui/boot.js";

class SceneBoundary extends Component {
  state = { error: null };
  static getDerivedStateFromError(error) {
    return { error };
  }
  componentDidCatch(error) {
    console.error("[scene]", error);
    bootFailed(t("stage.loadError.title"));
  }
  render() {
    if (this.state.error) return this.props.fallback(this.state.error);
    return this.props.children;
  }
}

function StageMessage({ title, children, actions }) {
  return (
    <div className="stage-message" role="alert">
      <div className="stage-card">
        <p className="stage-card-title">{title}</p>
        <p className="stage-card-body">{children}</p>
        {actions && <div className="stage-card-actions">{actions}</div>}
      </div>
    </div>
  );
}

function NoWebGL() {
  const t = useT();
  useEffect(() => bootFailed(t("stage.nowebgl.bootStatus")), [t]);
  return (
    <StageMessage title={t("stage.nowebgl.title")}>
      {t("stage.nowebgl.body")}
    </StageMessage>
  );
}

function StageSkeleton() {
  const t = useT();
  return (
    <div className="stage-loading" aria-busy="true">
      <span className="stage-loading-label">{t("stage.loading")}</span>
    </div>
  );
}

function SceneStage() {
  const t = useT();
  const [attempt, setAttempt] = useState(0);
  const [Scene, setScene] = useState(() => lazy(() => loadScene()));
  const retry = () => {
    setScene(() => lazy(() => loadScene(true)));
    setAttempt((a) => a + 1);
  };
  return (
    <SceneBoundary
      key={attempt}
      fallback={() => (
        <StageMessage
          title={t("stage.loadError.title")}
          actions={
            <>
              <button type="button" className="stage-btn stage-btn-primary" onClick={retry}>
                {t("stage.loadError.retry")}
              </button>
              {attempt > 0 && (
                <button type="button" className="stage-btn" onClick={() => window.location.reload()}>
                  {t("stage.loadError.reload")}
                </button>
              )}
            </>
          }
        >
          {t("stage.loadError.body")}
        </StageMessage>
      )}
    >
      <Suspense fallback={<StageSkeleton />}>
        <Scene />
      </Suspense>
    </SceneBoundary>
  );
}

export default function App() {
  const printing = useStore((s) => s.printing);
  const [webglOk] = useState(hasWebGL);
  const t = useT();
  useEffect(() => markBoot("app"), []);
  return (
    <div className="app" data-printing={printing || undefined}>
      <div className="stage" aria-label={t("stage.aria")}>
        {webglOk ? <SceneStage /> : <NoWebGL />}
      </div>
      <Shell />
      {printing && <PrintView />}
    </div>
  );
}