import Image from "next/image";
import { Library } from "@/components/home/Library";
import { BookIntro } from "@/components/intro/BookIntro";
import { BookFrame } from "@/components/layout/BookFrame";
import { ORNAMENT_ART } from "@/content";

export default function Home() {
  return (
    <BookFrame>
      <BookIntro />
      <main className="mx-auto flex w-full max-w-[1200px] flex-col gap-7 px-4 py-7 sm:px-8 sm:py-9">
        <h1 className="sr-only">Scroll &amp; Speak: the library</h1>
        <Library />
        <footer className="mt-2 flex flex-col items-center gap-3 pb-4 text-center">
          <div className="relative h-11 w-full max-w-[440px] select-none" aria-hidden="true">
            <Image
              src={ORNAMENT_ART.dividerFlourish}
              alt=""
              fill
              sizes="440px"
              className="artwork-paper ornament-divider-fade object-cover object-center opacity-85 dark:opacity-75"
            />
          </div>
          <figure className="flex flex-col gap-1">
            <blockquote lang="ar" dir="rtl" className="font-arabic text-[22px] leading-relaxed text-balance text-muted-foreground">
              الطلاقة ثمرةُ القراءة المتصلة والممارسة اليومية
            </blockquote>
            <figcaption className="font-serif text-lg text-balance text-muted-foreground italic">
              Fluency is the fruit of steady reading and daily practice.
            </figcaption>
          </figure>
        </footer>
      </main>
    </BookFrame>
  );
}
