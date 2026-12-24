import { useState } from "react";
import { MdDarkMode, MdLightMode } from "react-icons/md";
import "./styles/Theme.css";

// index.html sets the saved choice before anything is drawn
const ThemeToggle = () => {
  const [isLight, setIsLight] = useState(
    typeof document !== "undefined" &&
      document.documentElement.dataset.theme === "light"
  );

  const toggle = () => {
    const theme = isLight ? "dark" : "light";
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem("theme-choice", theme);
    } catch {
      // Private browsing: the choice just isn't remembered
    }
    setIsLight(!isLight);
  };

  const label = `Switch to ${isLight ? "dark" : "light"} version`;
  return (
    <button
      type="button"
      className="theme-toggle"
      onClick={toggle}
      aria-label={label}
      title={label}
      data-cursor="disable"
    >
      {isLight ? <MdDarkMode /> : <MdLightMode />}
    </button>
  );
};

export default ThemeToggle;
