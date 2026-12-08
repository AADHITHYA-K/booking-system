import Image from "next/image";

function LogoImage({
  src,
  alt,
  sizes,
  className,
}: {
  src: string;
  alt: string;
  sizes: string;
  className: string;
}) {
  return (
    <span
      className={`relative block shrink-0 overflow-hidden rounded-sm bg-white ${className}`}
    >
      <Image
        src={src}
        alt={alt}
        fill
        sizes={sizes}
        className="object-contain p-0.5"
      />
    </span>
  );
}

export function InstitutionLogos() {
  return (
    <span className="inline-flex shrink-0 items-center gap-1 sm:gap-1.5 lg:gap-2">
      <LogoImage
        src="/images/rooms/logo.webp"
        alt="Sri Sairam Techno Incubator Foundation"
        sizes="(min-width: 1024px) 80px, (min-width: 640px) 60px, 40px"
        className="h-5 w-10 sm:h-6 sm:w-15 lg:h-8 lg:w-20"
      />
      <LogoImage
        src="/images/rooms/sairam-institutions.webp"
        alt="Sairam Institutions"
        sizes="(min-width: 1024px) 112px, (min-width: 640px) 84px, 52px"
        className="h-5 w-13 sm:h-6 sm:w-21 lg:h-8 lg:w-28"
      />
    </span>
  );
}
