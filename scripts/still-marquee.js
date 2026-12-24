import { createElement } from "react";

/** Stands in for react-fast-marquee while the page is drawn without a browser. */
const StillMarquee = ({ children }) =>
  createElement("div", { style: { display: "flex", whiteSpace: "nowrap" } }, children);

export default StillMarquee;
