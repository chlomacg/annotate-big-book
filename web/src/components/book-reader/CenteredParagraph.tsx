export function CenteredParagraph({ children }: { children: React.ReactNode }) {
  return <p className="mx-auto text-center max-w-md md:indent-6 indent-3 [word-spacing:0.3rem]">{children}</p>;
}
