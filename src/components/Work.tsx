import { useState, useCallback } from "react";
import "./styles/Work.css";
import WorkImage from "./WorkImage";
import { MdArrowBack, MdArrowForward } from "react-icons/md";

interface Project {
  title: string;
  category: string;
  tools: string;
  image: string; // without "-720.webp" / "-1440.webp"
  ratio: number; // width / height
  link?: string;
  year: string;
}

const projects: Project[] = [
  {
    title: "ColdNerd",
    category: "Instagram Outreach SaaS",
    tools: "Python, Playwright, OpenCV, React, Node.js",
    image: "/images/work/project1",
    ratio: 2752 / 1536,
    link: "https://coldnerd.com",
    year: "2024",
  },
  {
    title: "ChunkCut",
    category: "Open-Source AI Video Clipping",
    tools: "Python, FastAPI, PostgreSQL, sherpa-onnx, FFmpeg, Docker",
    image: "/images/work/chunkcut",
    ratio: 1780 / 1005,
    year: "2026",
  },
  {
    title: "AI Customer Support Assistant",
    category: "AI Support Automation",
    tools: "Node.js, Express, SQLite, Groq / Gemini, BM25 Retrieval",
    image: "/images/work/support",
    ratio: 1780 / 1005,
    year: "2026",
  },
  {
    title: "Auto Reframe",
    category: "Computer Vision + After Effects Plugin",
    tools: "Python, PyTorch, YOLO, Gradio, ExtendScript",
    image: "/images/work/reframe",
    ratio: 1780 / 1005,
    year: "2026",
  },
  {
    title: "Video Studio",
    category: "AI-Driven Video Editing Platform",
    tools: "Claude Code Agents, Node.js, FFmpeg, HyperFrames",
    image: "/images/work/videostudio",
    ratio: 1780 / 1005,
    year: "2026",
  },
  {
    title: "Badr Hashemi Digital Library",
    category: "Website + iOS / Android App",
    tools: "Flutter, just_audio, Vercel, Python, Codemagic CI",
    image: "/images/work/badrhashemi",
    ratio: 1780 / 1005,
    link: "https://www.badrhashemi.com",
    year: "2026",
  },
  {
    title: "AccountVerify",
    category: "Bank Account Verification",
    tools: "React, TypeScript, Netlify Functions, Plaid, Supabase",
    image: "/images/work/accountverify",
    ratio: 1780 / 1005,
    year: "2026",
  },
  {
    title: "foodsupplier.au",
    category: "B2B Wholesale Food Ordering",
    tools: "Expo, React Native, Supabase, Web + Android",
    image: "/images/work/foodsupplier",
    ratio: 1780 / 1005,
    year: "2026",
  },
  {
    title: "GetProFixer",
    category: "Dubai Home-Services Website",
    tools: "Vite, SEO, Dark Mode, Hostinger",
    image: "/images/work/getprofixer",
    ratio: 1780 / 1005,
    link: "https://getprofixer.com",
    year: "2026",
  },
  {
    title: "Citeline",
    category: "AI-Search SaaS Website",
    tools: "HTML, CSS, JavaScript, Hand-Built SVG Charts",
    image: "/images/work/citeline",
    ratio: 1780 / 1005,
    year: "2026",
  },
  {
    title: "OPBC Investor Community",
    category: "Cross-Platform Mobile App",
    tools: "React Native, Supabase, Android/iOS/Web",
    image: "/images/work/project2",
    ratio: 2752 / 1536,
    link: "https://opbc.vercel.app",
    year: "2025",
  },
  {
    title: "Instagram Lead Gen & DM Automation",
    category: "AI-Powered Automation Tool",
    tools: "Python, Playwright, OpenCV2, BeautifulSoup, PyAutoGUI",
    image: "/images/work/project3",
    ratio: 2752 / 1536,
    year: "2025",
  },
  {
    title: "Solar Energy Crown",
    category: "Full Stack Business Platform",
    tools: "React, Firebase, Netlify",
    image: "/images/work/project4",
    ratio: 2752 / 1536,
    link: "https://solarenergycrown.netlify.app",
    year: "2024",
  },
];

const Work = () => {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isAnimating, setIsAnimating] = useState(false);

  const goToSlide = useCallback(
    (index: number) => {
      if (isAnimating) return;
      setIsAnimating(true);
      setCurrentIndex(index);
      setTimeout(() => setIsAnimating(false), 500);
    },
    [isAnimating]
  );

  const goToPrev = useCallback(() => {
    const newIndex =
      currentIndex === 0 ? projects.length - 1 : currentIndex - 1;
    goToSlide(newIndex);
  }, [currentIndex, goToSlide]);

  const goToNext = useCallback(() => {
    const newIndex =
      currentIndex === projects.length - 1 ? 0 : currentIndex + 1;
    goToSlide(newIndex);
  }, [currentIndex, goToSlide]);

  return (
    <div className="work-section" id="work">
      <div className="work-container section-container">
        <h2>
          My <span>Work</span>
        </h2>

        <div className="carousel-wrapper">
          {/* Navigation Arrows */}
          <button
            className="carousel-arrow carousel-arrow-left"
            onClick={goToPrev}
            aria-label="Previous project"
            data-cursor="disable"
          >
            <MdArrowBack />
          </button>
          <button
            className="carousel-arrow carousel-arrow-right"
            onClick={goToNext}
            aria-label="Next project"
            data-cursor="disable"
          >
            <MdArrowForward />
          </button>

          {/* Slides */}
          <div className="carousel-track-container">
            <div
              className="carousel-track"
              style={{
                transform: `translateX(-${currentIndex * 100}%)`,
              }}
            >
              {projects.map((project, index) => (
                <div className="carousel-slide" key={index}>
                  <div className="carousel-content">
                    <div className="carousel-info">
                      <div className="carousel-number">
                        <div className="carousel-count">
                          {String(index + 1).padStart(2, "0")}
                        </div>
                        <span className="carousel-year">{project.year}</span>
                      </div>
                      <div className="carousel-details">
                        <h3>{project.title}</h3>
                        <p className="carousel-category">
                          {project.category}
                        </p>
                        <div className="carousel-tools">
                          <span className="tools-label">Tools & Features</span>
                          <p>{project.tools}</p>
                        </div>
                        {project.link && (
                          <a 
                            href={project.link} 
                            target="_blank" 
                            rel="noopener noreferrer"
                            className="project-link"
                            data-cursor="disable"
                          >
                            View Project →
                          </a>
                        )}
                      </div>
                    </div>
                    <div className="carousel-image-wrapper">
                      <WorkImage
                        image={project.image}
                        ratio={project.ratio}
                        alt={`${project.title}: ${project.category}`}
                        isNear={Math.abs(index - currentIndex) <= 1}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Dot Indicators */}
          <div className="carousel-dots">
            {projects.map((_, index) => (
              <button
                key={index}
                className={`carousel-dot ${index === currentIndex ? "carousel-dot-active" : ""
                  }`}
                onClick={() => goToSlide(index)}
                aria-label={`Go to project ${index + 1}`}
                data-cursor="disable"
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Work;
