import { render } from "preact";
import { useLayoutEffect, useMemo, useState } from "preact/hooks";
import { PlannerApp } from "../ui/planner-app.tsx";
import type { PlannerActions } from "../ui/view-models.ts";
import { presentCapstone, presentManager, presentPicker, presentPlan } from "./presenter.ts";
import { createStore, isEdited, linkCopiers, STORAGE_KEY } from "./store.ts";

const store = createStore({
  storage: {
    getItem: (key) => window.localStorage.getItem(key),
    setItem: (key, value) => window.localStorage.setItem(key, value),
  },
  alert: (message) => window.alert(message),
  confirm: (message) => window.confirm(message),
});

const actions: PlannerActions = {
  ...store,
  ...linkCopiers(store.getState, navigator.clipboard, `${location.origin}${location.pathname}`),
  print: () => window.print(),
};

function followLink(): void {
  if (location.hash === "") return;
  store.openLink(location.hash);
  history.replaceState(history.state, "", `${location.pathname}${location.search}`);
}

function App() {
  const [{ plan, preferences, picker }, setState] = useState(store.getState);

  useLayoutEffect(() => {
    const refresh = (): void => setState(store.getState());
    refresh();
    return store.subscribe(refresh);
  }, []);

  const planView = useMemo(() => presentPlan(plan, preferences), [plan, preferences]);
  const pickerView = useMemo(
    () => (picker === null ? null : presentPicker(plan, preferences, picker.term, picker.replacing)),
    [plan, preferences, picker],
  );
  const capstoneView = useMemo(() => presentCapstone(plan, preferences), [plan, preferences]);
  const managerView = useMemo(() => presentManager(plan, preferences), [plan, preferences]);

  return (
    <PlannerApp
      plan={planView}
      picker={pickerView}
      capstone={capstoneView}
      manager={managerView}
      isEdited={isEdited(plan, preferences.classStyle)}
      actions={actions}
    />
  );
}

const root = document.getElementById("planner");
if (root === null) throw new Error("index.html has no #planner element");
followLink();
window.addEventListener("hashchange", followLink);
window.addEventListener("storage", ({ key }) => {
  if (key === STORAGE_KEY || key === null) store.reload();
});
render(<App />, root);
