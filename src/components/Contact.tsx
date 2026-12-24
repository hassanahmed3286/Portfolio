import { MdArrowOutward, MdCopyright } from "react-icons/md";
import "./styles/Contact.css";

const Contact = () => {
  return (
    <div className="contact-section section-container" id="contact">
      <div className="contact-container">
        <h2>Contact</h2>
        <div className="contact-flex">
          <div className="contact-box">
            <h3>Email</h3>
            <p>
              <a href="mailto:hassanahmed3286@gmail.com" data-cursor="disable">
                hassanahmed3286@gmail.com
              </a>
            </p>
            <h3>Education</h3>
            <p>
              BS in Software Engineering, <br />
              International Islamic University Islamabad
            </p>
          </div>
          <div className="contact-box">
            <h3>Social</h3>
            <a
              href="https://github.com/hassanahmed3286"
              target="_blank"
              data-cursor="disable"
              className="contact-social"
            >
              Github <MdArrowOutward />
            </a>
            <a
              href="https://www.linkedin.com/in/muhammad-ahmed-hassan-b10261244/"
              target="_blank"
              data-cursor="disable"
              className="contact-social"
            >
              Linkedin <MdArrowOutward />
            </a>
            <a
              href="https://x.com/MuhammadAh83484"
              target="_blank"
              data-cursor="disable"
              className="contact-social"
            >
              Twitter <MdArrowOutward />
            </a>
            <a
              href="https://www.instagram.com/m_ahmed.dev/"
              target="_blank"
              data-cursor="disable"
              className="contact-social"
            >
              Instagram <MdArrowOutward />
            </a>
          </div>
          <div className="contact-box">
            <div className="contact-credit">
              Designed and Developed <br /> by <span>Muhammad Ahmed Hassan</span>
            </div>
            <div className="contact-year">
              <MdCopyright /> 2026
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Contact;
