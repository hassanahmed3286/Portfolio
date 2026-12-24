import { CSSProperties, useState } from "react";
import { MdArrowOutward } from "react-icons/md";
import { useLoading } from "../context/LoadingProvider";

interface Props {
  image: string;
  ratio: number;
  isNear: boolean;
  alt?: string;
  video?: string;
  link?: string;
}

const WorkImage = (props: Props) => {
  const { isLoading } = useLoading();
  const [isVideo, setIsVideo] = useState(false);
  const [video, setVideo] = useState("");
  const handleMouseEnter = async () => {
    if (props.video) {
      setIsVideo(true);
      const response = await fetch(`src/assets/${props.video}`);
      const blob = await response.blob();
      const blobUrl = URL.createObjectURL(blob);
      setVideo(blobUrl);
    }
  };

  return (
    <div className="work-image">
      <a
        className="work-image-in"
        href={props.link}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={() => setIsVideo(false)}
        target="_blank"
        style={{ "--ratio": props.ratio } as CSSProperties}
        data-cursor={"disable"}
      >
        {props.link && (
          <div className="work-link">
            <MdArrowOutward />
          </div>
        )}
        <img
          // Wait until the site has opened, so pictures never delay it
          src={isLoading ? undefined : `${props.image}-1440.webp`}
          srcSet={
            isLoading
              ? undefined
              : `${props.image}-720.webp 720w, ${props.image}-1440.webp 1440w`
          }
          sizes="(max-width: 900px) 450px, 720px"
          loading={props.isNear ? "eager" : "lazy"}
          decoding="async"
          alt={props.alt}
        />
        {isVideo && <video src={video} autoPlay muted playsInline loop></video>}
      </a>
    </div>
  );
};

export default WorkImage;
