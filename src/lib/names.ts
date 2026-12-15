const TITLES = /^(puan|encik|cik|tuan|dr\.?|mr\.?|mrs\.?|ms\.?|madam|mdm\.?|dato'?|datin|datuk|tan|sri|haji|hajah|hj\.?)$/i;

/** The name to greet someone by: the first word that isn't a title ("Puan Rohana" → "Rohana"). */
export function firstName(name: string | undefined): string {
  const words = (name ?? "").trim().split(/\s+/).filter(Boolean);
  return words.find((w) => !TITLES.test(w)) ?? words[0] ?? "";
}
