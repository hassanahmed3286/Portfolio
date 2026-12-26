import { useEffect, useRef, useState } from "react";
import "./styles/Loading.css";
import { useLoading } from "../context/LoadingProvider";

import { prefersReducedMotion } from "./utils/motion";
import { getTechCanvas } from "./utils/techCanvas";
import Marquee from "react-fast-marquee";

// How long a full count takes when everything arrives in time
const COUNT_MS = 2500;
// Shortest run from wherever the count is up to 100, after a slow download
const FINISH_MS = 500;
// Where the count slows down if the download is not finished yet
const HOLD_AT = 90;
// These two must match the transitions in Loading.css
const WELCOME_MS = 850;
const CLOSE_MS = 1050;

const NUMBERS = Array.from({ length: 101 }, (_, n) => n);
const numberAt = (n: number) => `translateY(${(-n * 100) / 101}%)`;

/**
 * The number is moved by the browser's own animation engine, not by a timer. It
 * keeps counting evenly while the page is busy preparing the
 * 3D character, which used to freeze the counter.
 */
const Loading = ({ isReady }: { isReady: boolean }) => {
  const { setIsLoading } = useLoading();
  const [isComplete, setIsComplete] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const numbers = useRef<HTMLSpanElement>(null);
  const startedAt = useRef(0);

  useEffect(() => {
    startedAt.current = performance.now();
    // Up to 90 at an even pace, then ever slower steps until all has arrived
    const total = 20000;
    const offset = ((COUNT_MS * HOLD_AT) / 100 / total);
    numbers.current?.animate(
      [
        { transform: numberAt(0), easing: `steps(${HOLD_AT})` },
        { transform: numberAt(HOLD_AT), offset, easing: "steps(9)" },
        { transform: numberAt(99) },
      ],
      { duration: total, fill: "forwards" }
    );
  }, []);

  useEffect(() => {
    if (!isReady || !numbers.current) return;
    let cancelled = false;
    let closing: number | undefined;

    const strip = numbers.current;
    const shift = -new DOMMatrix(getComputedStyle(strip).transform).m42;
    const current = Math.round((shift / strip.offsetHeight) * 101);
    const elapsed = performance.now() - startedAt.current;
    const timing = {
      duration: Math.max(FINISH_MS, COUNT_MS - elapsed),
      fill: "forwards" as const,
    };
    const count = strip.animate(
      [
        {
          transform: numberAt(current),
          easing: `steps(${Math.max(1, 100 - current)})`,
        },
        { transform: numberAt(100) },
      ],
      timing
    );

    // Phones don't show the tech stack balls
    const prepare = window.setTimeout(() => {
      if (window.innerWidth > 1024) getTechCanvas();
    }, 60);

    Promise.all([import("./utils/initialFX"), count.finished])
      .then(([{ initialFX }]) => {
        if (cancelled) return;
        // Show 100%, then "Welcome", then wrap the screen, then open the page
        closing = window.setTimeout(() => {
          setIsComplete(true);
          closing = window.setTimeout(() => {
            setIsClosing(true);
            closing = window.setTimeout(() => {
              initialFX();
              setIsLoading(false);
            }, CLOSE_MS);
          }, WELCOME_MS);
        }, 150);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      clearTimeout(closing);
      clearTimeout(prepare);
      count.cancel();
    };
  }, [isReady, setIsLoading]);

  // The teal light inside the capsule follows the mouse
  function handleMouseMove(e: React.MouseEvent<HTMLElement>) {
    const { currentTarget: target } = e;
    const rect = target.getBoundingClientRect();
    target.style.setProperty("--mouse-x", `${e.clientX - rect.left}px`);
    target.style.setProperty("--mouse-y", `${e.clientY - rect.top}px`);
  }

  return (
    <div className={`loader ${isClosing ? "loader-closing" : ""}`}>
      <div className="loading-header">
        <a href="/#" className="loader-title" data-cursor="disable">
          <span className="loading-logo">Ahmed</span>
        </a>
        <div className="loaderGame">
          <div className="loaderGame-container">
            <div className="loaderGame-in">
              {[...Array(27)].map((_, index) => (
                <div className="loaderGame-line" key={index}></div>
              ))}
            </div>
            <div className="loaderGame-ball"></div>
          </div>
        </div>
      </div>
      <div className="loading-screen">
        <div className="loading-marquee">
          <Marquee play={!prefersReducedMotion()}>
            <span> Full Stack Developer</span> <span>Software Engineer</span>
            <span> Full Stack Developer</span> <span>Software Engineer</span>
          </Marquee>
        </div>
        <div className="loading-circle"></div>
        <div
          className="loading-wrap"
          role="status"
          aria-label="Loading"
          onMouseMove={handleMouseMove}
        >
          <div className="loading-hover"></div>
          <div className={`loading-button ${isComplete ? "loading-complete" : ""}`}>
            <div className="loading-container" aria-hidden="true">
              <div className="loading-content">
                <div className="loading-content-in">
                  Loading
                  <span className="loading-window">
                    <span className="loading-numbers" ref={numbers}>
                      {NUMBERS.map((n) => (
                        <span key={n}>{n}%</span>
                      ))}
                    </span>
                  </span>
                </div>
              </div>
              <div className="loading-box"></div>
            </div>
            <div className="loading-content2" aria-hidden="true">
              <span>Welcome</span>
            </div>
          </div>
        </div>
      </div>
      {/* The page's own background, once the circle has covered the screen */}
      <div className="loading-cover"></div>
    </div>
  );
};

export default Loading;
