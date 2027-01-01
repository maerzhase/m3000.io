import Image from "next/image";
import me from "../../public/me.png";
import { ShaderHighlight } from "./ShaderHighlight";

export function Portrait() {
  return (
    <ShaderHighlight padding={4} radius={40}>
      <span className="touch-safe-media portrait relative inline-flex size-20 shrink-0 select-none rounded-full align-top shadow-2xl">
        <Image
          data-smoke-portrait=""
          src={me}
          alt="Markus"
          className="pointer-events-none size-full rounded-full object-cover grayscale"
          placeholder="blur"
          draggable={false}
        />
      </span>
    </ShaderHighlight>
  );
}
