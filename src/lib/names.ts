const TITLE = /^(puan|encik|en\.?|cik|tuan|dr\.?|mr\.?|mrs\.?|ms\.?|miss|madam|mdm\.?|dato'?|dato’|datin|datuk|haji|hajah|hj\.?|hjh\.?)$/i;
// Malay and Indian patronyms: everything from here on is the parent's name.
const PATRONYM = /^(bin|binti|bt\.?|bte\.?|b\.|a\/l|a\/p|s\/o|d\/o)$/i;

/**
 * The name to greet someone by. Titles and the parent's name go ("Puan Rohana binti Ismail (Mum)"
 * → "Rohana"); the rest stays as written, so "Mei Ling" and "Tan Wei Ming" keep every part.
 */
export function firstName(name: string | undefined): string {
  const words = (name ?? "").replace(/\(.*?\)/g, " ").trim().split(/\s+/).filter(Boolean);
  let i = 0;
  // "Tan Sri" and "Puan Sri" are titles; "Tan" alone is a surname.
  while (i < words.length - 1) {
    if (TITLE.test(words[i])) i++;
    else if (/^(tan|puan)$/i.test(words[i]) && /^sri$/i.test(words[i + 1] ?? "")) i += 2;
    else break;
  }
  const rest = words.slice(i);
  const cut = rest.findIndex((w) => PATRONYM.test(w));
  const kept = (cut > 0 ? rest.slice(0, cut) : rest).join(" ");
  return kept || words[0] || "";
}
