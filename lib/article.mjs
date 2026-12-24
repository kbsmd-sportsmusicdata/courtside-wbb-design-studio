/** "an 8–0 run", "a 12–0 run": the article that matches how the number is said. */
export const article = number => /^(8|11$|18$)/.test(String(number)) ? 'an' : 'a';
