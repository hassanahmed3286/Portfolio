import {
  lazy,
  PropsWithChildren,
  Suspense,
  useEffect,
  useRef,
  useState,
} from "react";
import About from "./About";
import Career from "./Career";
import Contact from "./Contact";
import Cursor from "./Cursor";
import Landing from "./Landing";
import Navbar from "./Navbar";
import SocialIcons from "./SocialIcons";
import WhatIDo from "./WhatIDo";
import Work from "./Work";
import setSplitText from "./utils/splitText";

const TechStack = lazy(() => import("./TechStack"));

// Same size as the finished section, so nothing moves when it is swapped in
const TechStackPlaceholder = () => (
  <div className="techstack">
    <h2> My Techstack</h2>
  </div>
);

/**
 * The tech stack is a second 3D scene and most of the site's code. It is only
 * fetched once the visitor is on their way down to it.
 */
const TechStackSection = () => {
  const ref = useRef<HTMLDivElement>(null);
  const [isNear, setIsNear] = useState(false);

  useEffect(() => {
    // Polled because smooth scrolling moves the page with transforms, which
    // leaves scroll events and IntersectionObserver margins behind
    const timer = setInterval(() => {
      const top = ref.current?.getBoundingClientRect().top ?? Infinity;
      if (top < window.innerHeight * 3) {
        setIsNear(true);
        clearInterval(timer);
      }
    }, 200);
    return () => clearInterval(timer);
  }, []);

  return (
    <div ref={ref}>
      {isNear ? (
        <Suspense fallback={<TechStackPlaceholder />}>
          <TechStack />
        </Suspense>
      ) : (
        <TechStackPlaceholder />
      )}
    </div>
  );
};

const MainContainer = ({ children }: PropsWithChildren) => {
  const [isDesktopView, setIsDesktopView] = useState<boolean>(
    window.innerWidth > 1024
  );

  useEffect(() => {
    const resizeHandler = () => {
      setSplitText();
      setIsDesktopView(window.innerWidth > 1024);
    };
    resizeHandler();
    window.addEventListener("resize", resizeHandler);
    return () => {
      window.removeEventListener("resize", resizeHandler);
    };
  }, [isDesktopView]);

  return (
    <div className="container-main">
      <Cursor />
      <Navbar />
      <SocialIcons />
      {isDesktopView && children}
      <div id="smooth-wrapper">
        <div id="smooth-content">
          <div className="container-main">
            <Landing>{!isDesktopView && children}</Landing>
            <About />
            <WhatIDo />
            <Career />
            <Work />
            {isDesktopView && <TechStackSection />}
            <Contact />
          </div>
        </div>
      </div>
    </div>
  );
};

export default MainContainer;
