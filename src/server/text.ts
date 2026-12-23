/**
 * Makes text from outside safe to show next to other text. Drops control characters, the ones that
 * change the direction of text, and everything that takes no ink, so that a title or a name cannot
 * look empty or like another one. At most four accents may be stacked on one letter.
 */
export const cleanText = (text: string): string =>
  text
    .replace(/\r\n?/g, '\n')
    .replace(/(?!\n)[\p{Cc}\p{Cf}\p{Default_Ignorable_Code_Point}\u2800]/gu, '')
    .replace(/(\p{M}{4})\p{M}+/gu, '$1')
    .trim();
