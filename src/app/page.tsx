import { Library } from "@/components/home/Library";
import { BookIntro } from "@/components/intro/BookIntro";
import { BookFrame } from "@/components/layout/BookFrame";

export default function Home() {
  return (
    <BookFrame>
      <BookIntro />
      <main className="mx-auto flex w-full max-w-[1200px] flex-col gap-7 px-4 py-7 sm:px-8 sm:py-9">
        <h1 className="sr-only">Scroll &amp; Speak: the library</h1>
        <Library />
        <footer className="mt-2 flex flex-col items-center gap-3 pb-4 text-center">
          <div className="rosette-rule w-full max-w-[420px]" aria-hidden="true" />
          <p lang="ar" dir="rtl" className="font-arabic text-[22px] leading-relaxed text-muted-foreground">
            الطلاقة ثمرةُ القراءة المتصلة والممارسة اليومية
          </p>
          <p className="max-w-[60ch] text-base text-muted-foreground">
            Space pauses · ←/→ jump · tap any word to hear it · “Check me” underlines the words you read aloud.
          </p>
        </footer>
      </main>
    </BookFrame>
  );
}
