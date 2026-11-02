// An assistant reply's Markdown as the text VoiceOver should read: no `**`,
// list markers, heading hashes, backticks or link targets. Line breaks stay,
// so list items and paragraphs still read as separate phrases. Pure, no clock.
export function markdownToPlainText(markdown: string): string {
  return (
    markdown
      // Fenced code: keep the code, drop the fences and language tag.
      .replace(/^\s*(```|~~~)[^\n]*$/gm, "")
      // [text](url) and ![alt](url) read as their text.
      .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
      .replace(/^\s{0,3}#{1,6}\s+/gm, "")
      .replace(/^\s{0,3}>\s?/gm, "")
      // Bullets go; ordered markers stay, since the number carries meaning.
      .replace(/^\s*[-*+]\s+/gm, "")
      .replace(/(\*\*|__)(.+?)\1/g, "$2")
      .replace(/(^|[^\w*])\*(?!\s)([^*\n]+?)\*(?=[^\w*]|$)/g, "$1$2")
      .replace(/(^|[^\w])_(?!\s)([^_\n]+?)_(?=[^\w]|$)/g, "$1$2")
      .replace(/`([^`]*)`/g, "$1")
      .replace(/\n{3,}/g, "\n\n")
      .trim()
  );
}
