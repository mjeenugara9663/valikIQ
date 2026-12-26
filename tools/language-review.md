# Checking the Kannada and Hindi wording

Every wording of the site is one line in `src/lang.tsv`: English, Kannada, Hindi. Run this check whenever lines are added or changed. One reviewer reads one language.

You are a careful native-level editor of {LANGUAGE} who knows how court papers and legal notices are written in {STATE}. For every line, compare the {LANGUAGE} with the English and ask:

1. **Meaning.** Does it say exactly what the English says, no more and no less? Conditions, negatives, limits and warnings matter most: a lawyer acts on them.
2. **Spelling.** Letters, vowel signs, conjuncts, anusvara, nukta.
3. **Grammar.** Case endings, verb agreement in number, gender and person, joining of words, word order, tense. Numbers are filled in where `#` stands, so the ending after a number has to read naturally.
4. **Legal terms.** The word a lawyer there would expect: plaint, written statement, cognizable, bailable, cause of action, limitation. The same English term should be the same word everywhere.
5. **Tone.** Polite, plain and short. It is a button, a label or a line of help on a website, so no stiff or word-for-word phrasing that a reader would stumble on.

Leave alone: Latin names and short forms (VakilIQ, BNS, IPC, Order VII, S.C.R., names of Acts and cases), search examples in English, and the marks `#`, `#1`, `{}`, `{1}`, `<a>…</a>`. A corrected line must keep exactly the same marks. Example search words stay in English because the library is searched in English.

Report only real problems, not preferences. For each: line number, "wrong" (a mistake or a changed meaning) or "awkward" (understood, but not how it would be written), what the problem is, and the corrected line in full.
