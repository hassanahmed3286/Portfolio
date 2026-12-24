import { useEffect, useRef, useState } from "react";
import "./styles/Loading.css";
import { useLoading } from "../context/LoadingProvider";

import { prefersReducedMotion } from "./utils/motion";
import Marquee from "react-fast-marquee";

// How long a full count takes when everything arrives in time
const COUNT_MS = 2500;
// Shortest run from wherever the count is up to 100, after a slow download
const FINISH_MS = 500;
// Where the count slows down if the download is not finished yet
const HOLD_AT = 90;
// Must match the closing transitions in Loading.css
const CLOSE_MS = 650;

const NUMBERS = Array.from({ length: 101 }, (_, n) => n);
const numberAt = (n: number) => `translateY(${(-n * 100) / 101}%)`;
const barAt = (n: number) => `scaleX(${n / 100})`;

/**
 * The number and the bar are moved by the browser's own animation engine, not
 * by a timer. They keep counting evenly while the page is busy preparing the
 * 3D character, which used to freeze the counter.
 */
const Loading = ({ isReady }: { isReady: boolean }) => {
  const { setIsLoading } = useLoading();
  const [isClosing, setIsClosing] = useState(false);
  const numbers = useRef<HTMLSpanElement>(null);
  const bar = useRef<HTMLDivElement>(null);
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
    bar.current?.animate(
      [
        { transform: barAt(0) },
        { transform: barAt(HOLD_AT), offset },
        { transform: barAt(99) },
      ],
      { duration: total, fill: "forwards" }
    );
  }, []);

  useEffect(() => {
    if (!isReady || !numbers.current || !bar.current) return;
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
    bar.current.animate(
      [{ transform: barAt(current) }, { transform: barAt(100) }],
      timing
    );

    Promise.all([import("./utils/initialFX"), count.finished])
      .then(([{ initialFX }]) => {
        if (cancelled) return;
        // Let 100% be seen, then clear the capsule before the page opens
        closing = window.setTimeout(() => {
          setIsClosing(true);
          closing = window.setTimeout(() => {
            initialFX();
            setIsLoading(false);
          }, CLOSE_MS);
        }, 150);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      clearTimeout(closing);
      count.cancel();
    };
  }, [isReady, setIsLoading]);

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
        <div className="loading-capsule" role="status" aria-label="Loading">
          <span>Loading</span>
          <span className="loading-window" aria-hidden="true">
            <span className="loading-numbers" ref={numbers}>
              {NUMBERS.map((n) => (
                <span key={n}>{n}%</span>
              ))}
            </span>
          </span>
          <div className="loading-bar" ref={bar}></div>
        </div>
      </div>
      {/* The page's own colour, faded in last so the page opens without a jump */}
      <div className="loading-cover"></div>
    </div>
  );
};

export default Loading;
