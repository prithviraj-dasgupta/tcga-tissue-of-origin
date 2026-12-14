import Image from "next/image";

export function Logo({ size = 28 }: { size?: number }) {
  return <Image src="/logo.svg" width={size} height={size} alt="" aria-hidden unoptimized />;
}
