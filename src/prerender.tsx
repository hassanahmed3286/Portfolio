import { renderToStaticMarkup } from "react-dom/server";
import About from "./components/About";
import Career from "./components/Career";
import Contact from "./components/Contact";
import Landing from "./components/Landing";
import Loading from "./components/Loading";
import Navbar from "./components/Navbar";
import WhatIDo from "./components/WhatIDo";
import Work from "./components/Work";
import { LoadingContext } from "./context/LoadingProvider";

const noop = () => {};

/**
 * The page's text as plain HTML, for search engines and link previews, with the
 * loading screen on top so visitors see it at once. React replaces it all when
 * it starts. Used by scripts/build-pages.mjs.
 */
export const render = () =>
  renderToStaticMarkup(
    <LoadingContext.Provider
      value={{ isLoading: true, setIsLoading: noop, markReady: noop }}
    >
      <Loading isReady={false} />
      <main className="main-body">
        <Navbar />
        <Landing />
        <About />
        <WhatIDo />
        <Career />
        <Work />
        <Contact />
      </main>
    </LoadingContext.Provider>
  );
