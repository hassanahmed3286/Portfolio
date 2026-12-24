import { PropsWithChildren } from "react";
import "./styles/Landing.css";

const Landing = ({ children }: PropsWithChildren) => {
  return (
    <>
      <div className="landing-section" id="landingDiv">
        <div className="landing-container">
          <div className="landing-intro">
            <p className="landing-hello">Hello! I'm</p>
            <h1>
              MUHAMMAD AHMED
              <br />
              <span>HASSAN</span>
            </h1>
          </div>
          <div className="landing-info">
            <p className="landing-lead">A Full Stack</p>
            <div className="landing-info-h2">
              <div className="landing-h2-1">Developer</div>
              <div className="landing-h2-2">Engineer</div>
            </div>
            <div className="landing-word">
              <div className="landing-h2-info">Engineer</div>
              <div className="landing-h2-info-1">Developer</div>
            </div>
          </div>
        </div>
        {children}
      </div>
    </>
  );
};

export default Landing;
