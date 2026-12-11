import Image from "next/image"
import LocalizedClientLink from "@modules/common/components/localized-client-link"

const Hero = () => {
  return (
    <section className="ishara-hero container" aria-labelledby="ishara-home-title">
      <div className="ishara-hero__copy">
        <h1 id="ishara-home-title">Everyday pieces, collected by ISHARA.</h1>
        <p className="lead">
          A demo edit of mats, perfumes and table runners for the home.
        </p>
        <LocalizedClientLink href="/store" className="contrast-btn">
          Explore the edit
        </LocalizedClientLink>
      </div>
      <figure className="ishara-hero__visual">
        <div className="ishara-hero__image">
          <Image
            src="/images/ishara-home.jpg"
            alt="A sunlit living room in warm, neutral tones"
            fill
            priority
            sizes="(max-width: 960px) 100vw, 58vw"
          />
          <span className="ishara-hero__image-mark" aria-hidden="true">
            ISHARA
          </span>
        </div>
        <figcaption>Spaces for the everyday.</figcaption>
      </figure>
    </section>
  );
};

export default Hero;
