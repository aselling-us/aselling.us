import type { TokenizerAndRendererExtension } from "marked";

export const highlightExtension: TokenizerAndRendererExtension = {
  name: "highlight",
  level: "inline",

  start(src) {
    return src.match(/==/)?.index;
  },

  tokenizer(src) {
    const match = /^==([^=\n]+)==/.exec(src);

    if (match) {
      return {
        type: "highlight",
        raw: match[0],
        text: match[1],
        tokens: this.lexer.inlineTokens(match[1]),
      };
    }
  },

  renderer(token) {
    return `<mark>${this.parser.parseInline(token.tokens!)}</mark>`;
  },
};
