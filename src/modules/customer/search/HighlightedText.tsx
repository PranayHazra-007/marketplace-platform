import { normalize, tokens } from './model';
export default function HighlightedText({ text, query }: { text: string; query: string }) {
  const words = tokens(query);
  if (!words.length) return <>{text}</>;
  return (
    <>
      {text.split(/([\p{L}\p{M}\p{N}]+)/u).map((part, i) => {
        const word = normalize(part);
        return word && words.some((t) => word === t || (t.length > 1 && word.startsWith(t))) ? (
          <mark key={i}>{part}</mark>
        ) : (
          part
        );
      })}
    </>
  );
}
