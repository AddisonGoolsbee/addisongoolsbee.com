import { Route } from "@solidjs/router";
import { type Component, lazy } from "solid-js";
import Stylesheet from "./components/Stylesheet";
import liveCss from "./index.css?inline";

const Home = lazy(() => import("./pages/Home"));
const VersionZero = lazy(() => import("./pages/VersionZero"));
const NotFound = lazy(() => import("./pages/NotFound"));
const MachinePage = lazy(() => import("./secrets/spots/Machine"));

const versionApps = import.meta.glob<{ default: Component }>("./previousVersions/*/App.tsx");
const versionStyles = import.meta.glob<string>("./previousVersions/*/style.css", { query: "?raw", import: "default" });

const pastVersions = Object.entries(versionApps).map(([appPath, loadApp]) => {
  const dir = appPath.slice(0, -"App.tsx".length);
  const loadStyle = versionStyles[`${dir}style.css`];
  if (!loadStyle) throw new Error(`${dir} has no style.css; run pnpm run freeze-css`);
  const component = lazy(async () => {
    const [{ default: Version }, css] = await Promise.all([loadApp(), loadStyle()]);
    return {
      default: () => (
        <>
          <Stylesheet css={css} />
          <Version />
        </>
      ),
    };
  });
  return { path: `v${dir.split("/")[2].replace(".", "_")}`, component };
});

const worldModules = import.meta.glob<{ default: Component }>("./worlds/*/index.tsx");

const worlds = Object.entries(worldModules).map(([path, load]) => {
  const World = lazy(load);
  return {
    path: path.split("/")[2],
    component: () => (
      <>
        <Stylesheet css={liveCss} />
        <World />
      </>
    ),
  };
});

export const WORLD_PATHS: ReadonlySet<string> = new Set(worlds.map((w) => w.path));

const devRoutes = import.meta.env.DEV ? [{ path: "pocket-test", component: lazy(() => import("./pocket/test/PocketTest")) }] : [];

const Live = () => (
  <>
    <Stylesheet css={liveCss} />
    <Home />
  </>
);

const Machine = () => (
  <>
    <Stylesheet css={liveCss} />
    <MachinePage />
  </>
);

const Lost = () => (
  <>
    <Stylesheet css={liveCss} />
    <NotFound />
  </>
);

export default function App() {
  return (
    <>
      <Route path="/" component={Live} />
      {pastVersions.map(({ path, component }) => (
        <Route path={path} component={component} />
      ))}
      {worlds.map(({ path, component }) => (
        <Route path={path} component={component} />
      ))}
      {devRoutes.map(({ path, component }) => (
        <Route path={path} component={component} />
      ))}
      <Route path="v0_0" component={VersionZero} />
      <Route path="the-machine" component={Machine} />
      <Route path="*" component={Lost} />
    </>
  );
}
